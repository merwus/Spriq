/**
 * Клиентская песочница Python на базе Pyodide (WebAssembly).
 * Код пользователя исполняется полностью в браузере — без риска для сервера (zero RCE),
 * с поддержкой реальных вложенных папок, импортов между файлами и автотестов.
 */

export interface PyodideProjectFile {
  path: string;
  code: string;
}

export interface PyodideRunResult {
  available: boolean;
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: 0 | 1;
  durationMs: number;
  engine: 'pyodide-wasm' | 'pyodide-unavailable';
  testResults?: Array<{ name: string; passed: boolean; detail: string }>;
}

interface PyodideLike {
  FS: {
    mkdirTree: (dir: string) => void;
    writeFile: (path: string, data: string, opts?: { encoding: string }) => void;
    rmdir?: (dir: string) => void;
    unlink?: (path: string) => void;
  };
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    get: (name: string) => unknown;
    set: (name: string, value: unknown) => void;
    delete?: (name: string) => void;
  };
}

declare global {
  interface Window {
    loadPyodide?: (opts: { indexURL: string }) => Promise<PyodideLike>;
  }
}

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.3/full/';
let pyodidePromise: Promise<PyodideLike | null> | null = null;
let loadStatus: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';

export function getPyodideStatus(): 'idle' | 'loading' | 'ready' | 'failed' {
  return loadStatus;
}

function loadScriptOnce(src: string, timeoutMs = 15000): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(false);
      return;
    }
    if (window.loadPyodide) {
      resolve(true);
      return;
    }
    const existing = document.querySelector(`script[data-spriq-pyodide="1"]`);
    if (existing) {
      const check = window.setInterval(() => {
        if (window.loadPyodide) {
          window.clearInterval(check);
          resolve(true);
        }
      }, 150);
      window.setTimeout(() => {
        window.clearInterval(check);
        resolve(Boolean(window.loadPyodide));
      }, timeoutMs);
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.spriqPyodide = '1';
    script.crossOrigin = 'anonymous';

    const timer = window.setTimeout(() => {
      resolve(false);
    }, timeoutMs);

    script.onload = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    document.head.appendChild(script);
  });
}

export async function ensurePyodideLoaded(): Promise<PyodideLike | null> {
  if (typeof window === 'undefined') return null;
  if (pyodidePromise) return pyodidePromise;

  loadStatus = 'loading';
  pyodidePromise = (async () => {
    try {
      const ok = await loadScriptOnce(`${PYODIDE_INDEX_URL}pyodide.js`);
      if (!ok || !window.loadPyodide) {
        loadStatus = 'failed';
        return null;
      }
      const py = await window.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      loadStatus = 'ready';
      return py;
    } catch {
      loadStatus = 'failed';
      return null;
    }
  })();

  const result = await pyodidePromise;
  if (!result) {
    // Разрешаем повторную попытку при восстановлении сети
    pyodidePromise = null;
  }
  return result;
}

function sanitizeVirtualPath(raw: string): string {
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = cleaned.split('/').filter((p) => p && p !== '.' && p !== '..');
  return parts.length > 0 ? parts.join('/') : 'main.py';
}

export async function runPythonInPyodide(
  code: string,
  opts?: {
    files?: PyodideProjectFile[];
    entryPath?: string;
    testCode?: string;
    timeoutMs?: number;
  },
): Promise<PyodideRunResult> {
  const t0 = performance.now();
  const py = await ensurePyodideLoaded();
  if (!py) {
    return {
      available: false,
      ok: false,
      stdout: '',
      stderr:
        'Среда Python (Pyodide WebAssembly) недоступна в офлайн-режиме или заблокирована сетью.',
      exitCode: 1,
      durationMs: Math.round(performance.now() - t0),
      engine: 'pyodide-unavailable',
    };
  }

  const runRoot = `/tmp/spriq_run_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const allFiles: PyodideProjectFile[] =
    opts?.files && opts.files.length > 0 ? opts.files : [{ path: 'main.py', code }];

  const entry = sanitizeVirtualPath(opts?.entryPath ?? allFiles[allFiles.length - 1].path);

  try {
    py.FS.mkdirTree(runRoot);
    const createdDirs = new Set<string>([runRoot]);

    for (const f of allFiles) {
      const rel = sanitizeVirtualPath(f.path);
      const fullPath = `${runRoot}/${rel}`;
      const segments = fullPath.split('/');
      segments.pop();
      let cur = '';
      for (const seg of segments) {
        if (!seg) continue;
        cur += `/${seg}`;
        if (!createdDirs.has(cur)) {
          py.FS.mkdirTree(cur);
          createdDirs.add(cur);
        }
      }
      // Автоматически создаём __init__.py в подпапках пакетов Python
      let pkg = runRoot;
      const relParts = rel.split('/');
      relParts.pop();
      for (const part of relParts) {
        pkg += `/${part}`;
        const initPath = `${pkg}/__init__.py`;
        try {
          py.FS.writeFile(initPath, '', { encoding: 'utf8' });
        } catch {
          // ignore
        }
      }
      py.FS.writeFile(fullPath, f.code, { encoding: 'utf8' });
    }

    py.globals.set('_spriq_root', runRoot);
    py.globals.set('_spriq_entry', `${runRoot}/${entry}`);
    py.globals.set('_spriq_test_code', opts?.testCode ?? '');

    const harness = `
import io, os, sys, json, traceback, runpy, contextlib, shutil

_stdout = io.StringIO()
_stderr = io.StringIO()
_exit_code = 0
_test_results = []

_added_paths = [_spriq_root]
_entry_dir = os.path.dirname(_spriq_entry)
if _entry_dir not in _added_paths:
    _added_paths.append(_entry_dir)
# Добавляем верхнеуровневую папку проекта (если файлы внутри project_slug/...)
for _name in os.listdir(_spriq_root):
    _cand = os.path.join(_spriq_root, _name)
    if os.path.isdir(_cand) and _cand not in _added_paths:
        _added_paths.append(_cand)

_orig_path = list(sys.path)
_orig_cwd = os.getcwd()
try:
    for _p in reversed(_added_paths):
        if _p not in sys.path:
            sys.path.insert(0, _p)
    os.chdir(_entry_dir if os.path.isdir(_entry_dir) else _spriq_root)

    with contextlib.redirect_stdout(_stdout), contextlib.redirect_stderr(_stderr):
        _ns = {"__name__": "__main__", "__file__": _spriq_entry}
        with open(_spriq_entry, "r", encoding="utf-8") as _fh:
            _src = _fh.read()
        exec(compile(_src, _spriq_entry, "exec"), _ns)

        if _spriq_test_code.strip():
            _tests_ns = dict(_ns)
            exec(compile(_spriq_test_code, "<spriq_tests>", "exec"), _tests_ns)
            _fn_names = sorted(k for k in _tests_ns if k.startswith("test_") and callable(_tests_ns[k]))
            if _fn_names:
                for _tname in _fn_names:
                    try:
                        _tests_ns[_tname]()
                        _test_results.append({"name": _tname, "passed": True, "detail": "OK"})
                    except AssertionError as _ae:
                        _exit_code = 1
                        _test_results.append({"name": _tname, "passed": False, "detail": str(_ae) or "AssertionError"})
                    except Exception as _te:
                        _exit_code = 1
                        _test_results.append({"name": _tname, "passed": False, "detail": f"{type(_te).__name__}: {_te}"})
            else:
                _test_results.append({"name": "checks", "passed": True, "detail": "Все assert-проверки пройдены"})
except SystemExit as _se:
    _exit_code = int(_se.code) if isinstance(_se.code, int) else (0 if _se.code in (None, "") else 1)
except SyntaxError as _syn:
    _exit_code = 1
    _stderr.write(f"SyntaxError: {_syn.msg} (строка {_syn.lineno})")
except Exception:
    _exit_code = 1
    _stderr.write(traceback.format_exc(limit=4))
finally:
    sys.path[:] = _orig_path
    try:
        os.chdir(_orig_cwd)
    except Exception:
        pass
    try:
        shutil.rmtree(_spriq_root, ignore_errors=True)
    except Exception:
        pass

json.dumps({
    "stdout": _stdout.getvalue()[:16000],
    "stderr": _stderr.getvalue()[:8000],
    "exitCode": _exit_code,
    "testResults": _test_results,
}, ensure_ascii=False)
`;

    const rawJson = String(await py.runPythonAsync(harness));
    const parsed = JSON.parse(rawJson) as {
      stdout: string;
      stderr: string;
      exitCode: 0 | 1;
      testResults: Array<{ name: string; passed: boolean; detail: string }>;
    };

    return {
      available: true,
      ok: parsed.exitCode === 0,
      stdout: parsed.stdout.trim(),
      stderr: parsed.stderr.trim(),
      exitCode: parsed.exitCode,
      durationMs: Math.round(performance.now() - t0),
      engine: 'pyodide-wasm',
      testResults: parsed.testResults,
    };
  } catch (err) {
    return {
      available: true,
      ok: false,
      stdout: '',
      stderr: err instanceof Error ? err.message : String(err),
      exitCode: 1,
      durationMs: Math.round(performance.now() - t0),
      engine: 'pyodide-wasm',
    };
  }
}
