import ast, io, os, sys, json, traceback, contextlib, inspect

class _BoundedText(io.StringIO):
    def __init__(self, limit):
        super().__init__()
        self.limit = limit
        self.exceeded = False
    def write(self, text):
        remaining = self.limit - self.tell()
        if len(text) > remaining:
            super().write(text[:max(0, remaining)])
            self.exceeded = True
            raise RuntimeError("Превышен лимит вывода")
        return super().write(text)

_stdout = _BoundedText(16000)
_stderr = _BoundedText(8000)
_test_output = _BoundedText(8000)
_results = []
_exit_code = 0
_prev_stdin = sys.stdin
sys.stdin = io.StringIO(_spriq_stdin)
_ns = {"__name__": "__main__", "__file__": _spriq_entry}
_entry_dir = os.path.dirname(_spriq_entry)
_test_code = _spriq_test_code
_files = json.loads(_spriq_files_json)
_compiled = {}
_assert_hits = 0
def _note_assert():
    global _assert_hits
    _assert_hits += 1

class _TrackAssertions(ast.NodeTransformer):
    def visit_Assert(self, node):
        marker = ast.Expr(value=ast.Call(func=ast.Name(id="__spriq_note_assert", ctx=ast.Load()), args=[], keywords=[]))
        return [ast.copy_location(marker, node), node]

try:
    sys.path.insert(0, _spriq_root)
    sys.path.insert(0, _entry_dir)
    os.chdir(_entry_dir)
    # Check every supplied Python file, including modules the entry never imports.
    for _path in _files:
        if _path.endswith(".py"):
            _full = os.path.join(_spriq_root, _path)
            with open(_full, "r", encoding="utf-8") as _fh:
                _compiled[_full] = compile(_fh.read(), _full, "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT if _full == _spriq_entry else 0)
    if _spriq_entry not in _compiled:
        raise ValueError("Точка входа Python должна быть файлом .py")
    with contextlib.redirect_stdout(_stdout), contextlib.redirect_stderr(_stderr):
        _returned = eval(_compiled[_spriq_entry], _ns)
        if inspect.isawaitable(_returned):
            await _returned
    if _test_code.strip():
        _tree = ast.parse(_test_code, "<spriq_tests>")
        _names = [n.name for n in _tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name.startswith("test_")]
        if len(_names) > 100:
            raise ValueError("Слишком много тестов (максимум 100)")
        # Test output must not make a learner's expected stdout pass.
        with contextlib.redirect_stdout(_test_output), contextlib.redirect_stderr(_test_output):
            try:
                _tests_ns = dict(_ns)
                _tests_ns["__spriq_note_assert"] = _note_assert
                _tree = ast.fix_missing_locations(_TrackAssertions().visit(_tree))
                _tests_ret = eval(compile(_tree, "<spriq_tests>", "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT), _tests_ns)
                if inspect.isawaitable(_tests_ret):
                    await _tests_ret
            except BaseException as _test_error:
                _results.append({"name": "Проверки", "passed": False, "detail": f"{type(_test_error).__name__}: {_test_error}"[:1000]})
            else:
                for _name in _names:
                    try:
                        _ret = _tests_ns[_name]()
                        if inspect.isawaitable(_ret):
                            await _ret
                        _results.append({"name": _name, "passed": True, "detail": "OK"})
                    except BaseException as _test_error:
                        _results.append({"name": _name, "passed": False, "detail": f"{type(_test_error).__name__}: {_test_error}"[:1000]})
                if not _names:
                    _has_assert = _assert_hits > 0
                    _results.append({"name": "Проверки", "passed": _has_assert, "detail": "Assert-проверки выполнены" if _has_assert else "Автотесты не содержат assert или test_*"})
        if not all(_result["passed"] for _result in _results):
            _exit_code = 1
except SystemExit as _system_exit:
    _exit_code = 0 if _system_exit.code in (None, 0) else 1
    if _exit_code:
        try:
            _stderr.write(f"SystemExit: {_system_exit.code}")
        except RuntimeError:
            pass
except BaseException:
    _exit_code = 1
    try:
        _stderr.write(traceback.format_exc(limit=5))
    except RuntimeError:
        pass
finally:
    sys.stdin = _prev_stdin

if _test_code.strip() and not _results:
    _results.append({"name": "Автотесты", "passed": False, "detail": "Автотесты не завершены"})
    _exit_code = 1
if _stdout.exceeded or _stderr.exceeded or _test_output.exceeded:
    _exit_code = 1
    try:
        _stderr.write("\nПревышен лимит вывода")
    except RuntimeError:
        pass
json.dumps({"stdout": _stdout.getvalue(), "stderr": _stderr.getvalue(), "exitCode": _exit_code, "testResults": _results}, ensure_ascii=False)
