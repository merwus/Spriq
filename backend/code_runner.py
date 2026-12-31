"""Opt-in native code runner. Never executes learner code on the API host.

The only backend execution boundary is a locally installed, admin-pinned Linux
Docker image. Files are streamed as a server-created tar archive on stdin;
there are no host mounts, remote registry pulls, or request-controlled flags.
See CODE_RUNNER.md for deployment constraints and threat-model limitations.
"""
from __future__ import annotations

from dataclasses import dataclass
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import tarfile
import threading
import time
from typing import Any, Literal
import uuid

NATIVE_LANGUAGES = ("go", "rust", "cpp", "java")
PROJECT_LANGUAGES = (*NATIVE_LANGUAGES, "python", "typescript", "javascript", "sql")
MAX_FILES = 80
MAX_FILE_BYTES = 200_000
MAX_TOTAL_BYTES = 1_000_000
MAX_STDIN_BYTES = 65_536
MAX_BODY_BYTES = 2_200_000
MAX_OUTPUT_BYTES = 65_536
TIMEOUT_SECONDS = 35
MAX_PATH_LENGTH = 240
MAX_PATH_DEPTH = 16
CACHE_SECONDS = 120
ENGINE = "isolated-docker"
LANG_TOOL = {"go": "go", "rust": "rustc", "cpp": "g++", "java": "javac"}
EXTENSIONS = {"go": {".go"}, "rust": {".rs"}, "cpp": {".cpp", ".cc", ".cxx", ".c++"}, "java": {".java"}}
WINDOWS_DEVICES = {"CON", "PRN", "AUX", "NUL"} | {f"COM{i}" for i in range(1, 10)} | {f"LPT{i}" for i in range(1, 10)}
IMAGE_ID = re.compile(r"sha256:[0-9a-f]{64}\Z")
JAVA_CLASS = re.compile(r"[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*\Z")
_PATH_PART = re.compile(r"[A-Za-z0-9_.-]{1,100}\Z")
_slots = threading.BoundedSemaphore(1)
_probe_lock = threading.Lock()
_cache: tuple[tuple, float, dict[str, dict[str, Any]], list[str] | None] | None = None


class RunnerValidationError(ValueError):
    pass


class RunnerTooLarge(RunnerValidationError):
    pass


class RunnerBusy(RuntimeError):
    pass


@dataclass(frozen=True)
class SourceFile:
    path: str
    code: str


@dataclass(frozen=True)
class RunPlan:
    lang: str
    action: Literal["compile", "run"]
    files: tuple[SourceFile, ...]
    stdin: str
    script: str
    arguments: tuple[str, ...]


def _utf8_size(value: Any, label: str, limit: int) -> int:
    if type(value) is not str:
        raise RunnerValidationError(f"{label} must be a string")
    try:
        size = len(value.encode("utf-8"))
    except UnicodeEncodeError as exc:
        raise RunnerValidationError(f"{label} must be valid Unicode") from exc
    if size > limit:
        raise RunnerTooLarge(f"{label} exceeds {limit} UTF-8 bytes")
    return size


def safe_project_path(value: Any) -> str:
    if type(value) is not str or not value or len(value) > MAX_PATH_LENGTH:
        raise RunnerValidationError("Invalid project path")
    value = value.replace("\\", "/")
    parts = value.split("/")
    if len(parts) > MAX_PATH_DEPTH:
        raise RunnerValidationError("Project path is too deeply nested")
    for component in parts:
        if (not _PATH_PART.fullmatch(component) or component in {".", ".."}
                or component.endswith(".") or component.split(".", 1)[0].upper() in WINDOWS_DEVICES):
            raise RunnerValidationError("Unsafe project path or filename")
    return "/".join(parts)


def validate_files(raw_files: Any) -> tuple[SourceFile, ...]:
    if not isinstance(raw_files, list) or not raw_files:
        raise RunnerValidationError("At least one project file is required")
    if len(raw_files) > MAX_FILES:
        raise RunnerTooLarge(f"At most {MAX_FILES} project files")
    result = []
    seen: set[str] = set()
    directory_spellings: dict[str, str] = {}
    total = 0
    for item in raw_files:
        if not isinstance(item, dict) or set(item) != {"path", "code"}:
            raise RunnerValidationError("Each project file needs only path and code")
        path = safe_project_path(item["path"])
        key = path.casefold()
        if key in seen:
            raise RunnerValidationError("Duplicate project filename (including case variants)")
        parts = path.split("/")
        for i in range(1, len(parts)):
            original = "/".join(parts[:i]); folded = original.casefold()
            if folded in seen or (folded in directory_spellings and directory_spellings[folded] != original):
                raise RunnerValidationError("File/directory or case collision in project paths")
            directory_spellings[folded] = original
        if key in directory_spellings:
            raise RunnerValidationError("File/directory conflict in project paths")
        seen.add(key)
        total += _utf8_size(item["code"], "Source file", MAX_FILE_BYTES)
        if total > MAX_TOTAL_BYTES:
            raise RunnerTooLarge(f"Total source exceeds {MAX_TOTAL_BYTES} UTF-8 bytes")
        result.append(SourceFile(path, item["code"]))
    return tuple(result)


def validate_action(action: Any) -> Literal["compile", "run"]:
    if action not in ("compile", "run"):
        raise RunnerValidationError("Action must be compile or run")
    return action


def _java_source_name(code: str) -> str:
    # Heuristic only selects a filename, never a successful assessment.
    # javac is still authoritative, and the request cannot influence flags.
    public = re.search(r"\bpublic\s+(?:(?:final|abstract|sealed|non-sealed)\s+)*(?:class|record|enum|interface)\s+([A-Za-z_$][A-Za-z0-9_$]*)", code)
    any_class = re.search(r"\b(?:class|record|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)", code)
    name = (public or any_class).group(1) if public or any_class else "Main"
    # A dollar sign is valid Java but not part of the portable filename subset.
    if not _PATH_PART.fullmatch(f"{name}.java"):
        raise RunnerValidationError("Use a Java class name with portable letters, digits or underscore")
    return name + ".java"


def single_file(lang: str, code: Any) -> tuple[SourceFile, ...]:
    if lang not in NATIVE_LANGUAGES:
        raise RunnerValidationError("Native runner supports go, rust, cpp and java")
    _utf8_size(code, "Source file", MAX_FILE_BYTES)
    if not code.strip():
        raise RunnerValidationError("Source code cannot be empty")
    path = {"go": "main.go", "rust": "main.rs", "cpp": "main.cpp"}.get(lang)
    if lang == "java":
        path = _java_source_name(code)
    return validate_files([{"path": path, "code": code}])


def _select_entry(sources: list[SourceFile], entry: Any, preferred: tuple[str, ...]) -> SourceFile:
    if entry is not None:
        entry = safe_project_path(entry)
        selected = next((f for f in sources if f.path == entry), None)
        if selected is None:
            raise RunnerValidationError("Entry file must be a submitted source file")
        return selected
    if len(sources) == 1:
        return sources[0]
    for name in preferred:
        choices = [f for f in sources if PurePosixPath(f.path).name == name]
        if len(choices) == 1:
            return choices[0]
    raise RunnerValidationError("Multiple source files: select an explicit entryPath for this project")


# No request text is interpolated into shell strings. Each argument below comes
# from a validated path/class identifier or an internal constant and is passed
# as its own argv item, with an absolute /work/src/ prefix for file paths.
PREP = '''set -eu
umask 077
mkdir -p /work/src /work/bin /work/cache /work/classes
# Archive members are generated by the API; no user-supplied archive is extracted.
tar --no-same-owner --no-same-permissions -xf - -C /work
cd /work/src
'''
GO_ENV = '''export HOME=/work GOCACHE=/work/cache GOPATH=/work/gopath GOMODCACHE=/work/modules
export GOPROXY=off GOSUMDB=off GOTOOLCHAIN=local CGO_ENABLED=0 GOWORK=off GOENV=off GOTELEMETRY=off
unset GOFLAGS
'''
GO_FILES = PREP + GO_ENV + '''action="$1"; shift
export GO111MODULE=off
go build -p 2 -trimpath -o /work/bin/app "$@"
if [ "$action" = run ]; then exec /work/bin/app < /work/stdin.txt; fi
'''
GO_MODULE = PREP + GO_ENV + '''action="$1"; module="$2"; entry="$3"
export GO111MODULE=on
cd "$module"
go build -p 2 -mod=readonly -trimpath ./...
if [ "$action" = run ]; then
  cd "$entry"
  go build -p 2 -mod=readonly -trimpath -o /work/bin/app .
  exec /work/bin/app < /work/stdin.txt
fi
'''
RUST = PREP + '''action="$1"; crate="$2"; source="$3"
rustc --edition=2021 --crate-name spriq_main --crate-type "$crate" -C opt-level=0 -o /work/bin/app "$source"
if [ "$action" = run ]; then exec /work/bin/app < /work/stdin.txt; fi
'''
CPP = PREP + '''action="$1"; shift
g++ -std=c++17 -O0 -pipe -o /work/bin/app "$@"
if [ "$action" = run ]; then exec /work/bin/app < /work/stdin.txt; fi
'''
JAVA = PREP + '''action="$1"; entry="$2"; shift
# Disable executable annotation processors and external classpath injection.
unset CLASSPATH JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS _JAVA_OPTIONS
javac -J-Xmx384m -J-XX:ActiveProcessorCount=2 -encoding UTF-8 -proc:none -classpath /work/classes -d /work/classes "$@"
if [ "$action" = run ]; then exec java -Xmx384m -XX:ActiveProcessorCount=2 -cp /work/classes "$entry" < /work/stdin.txt; fi
'''


def _absolute(path: str) -> str:
    return "/work/src/" + path


def plan_run(lang: Any, files: tuple[SourceFile, ...], action: Any = "run", stdin: Any = "", entry_path: Any = None, entry_class: Any = None) -> RunPlan:
    if type(lang) is not str or lang not in NATIVE_LANGUAGES:
        raise RunnerValidationError("Unsupported native language")
    action = validate_action(action)
    # Revalidate even internal callers; no construction path can emit an unsafe tar.
    files = validate_files([{"path":f.path,"code":f.code} for f in files])
    _utf8_size(stdin, "stdin", MAX_STDIN_BYTES)
    sources = [f for f in files if PurePosixPath(f.path).suffix.lower() in EXTENSIONS[lang]]
    if not sources or not any(f.code.strip() for f in sources):
        raise RunnerValidationError("No nonempty source files for this language")
    if entry_path is not None:
        entry_path = safe_project_path(entry_path)
        if entry_path not in {f.path for f in sources}:
            raise RunnerValidationError("Entry file must be submitted source of the selected language")
    if entry_class is not None and (lang != "java" or type(entry_class) is not str or len(entry_class)>160 or not JAVA_CLASS.fullmatch(entry_class)):
        raise RunnerValidationError("Invalid Java entry class")
    if lang == "go":
        sources = [f for f in sources if not f.path.endswith("_test.go")]
        if not sources:
            raise RunnerValidationError("Submit Go source files, not only test files")
        modules = [f for f in files if PurePosixPath(f.path).name == "go.mod"]
        if len(modules)>1:
            raise RunnerValidationError("Multiple Go modules are not supported by this runner")
        if modules:
            root = PurePosixPath(modules[0].path).parent
            if any(not PurePosixPath(f.path).is_relative_to(root) for f in sources):
                raise RunnerValidationError("All Go sources must belong to the single submitted module")
            if action == "run":
                selected = _select_entry(sources, entry_path, ("main.go",))
                entry_dir = PurePosixPath(selected.path).parent
            else:
                entry_dir = root
            return RunPlan(lang, action, files, stdin, GO_MODULE, (action,_absolute(root.as_posix()),_absolute(entry_dir.as_posix())))
        if len({PurePosixPath(f.path).parent for f in sources}) != 1:
            raise RunnerValidationError("Multi-directory Go projects require one go.mod file; isolated packages may be checked separately")
        return RunPlan(lang, action, files, stdin, GO_FILES, (action,*(_absolute(f.path) for f in sources)))
    if lang == "rust":
        selected = _select_entry(sources, entry_path, ("main.rs", "lib.rs") if action=="compile" else ("main.rs",))
        crate = "lib" if action=="compile" and (PurePosixPath(selected.path).name=="lib.rs" or not re.search(r"\bfn\s+main\s*\(",selected.code)) else "bin"
        return RunPlan(lang, action, files, stdin, RUST, (action,crate,_absolute(selected.path)))
    if lang == "cpp":
        return RunPlan(lang, action, files, stdin, CPP, (action,*(_absolute(f.path) for f in sources)))
    # Java compile-only validates all submitted source files; runtime needs a class.
    selected = None
    if action=="run" and entry_class is None:
        selected = _select_entry(sources, entry_path, ("Main.java",))
        package = re.search(r"\bpackage\s+([A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*)\s*;",selected.code)
        entry_class = (package.group(1)+"." if package else "")+PurePosixPath(selected.path).stem
        if not JAVA_CLASS.fullmatch(entry_class):
            raise RunnerValidationError("Invalid Java entry class; choose a valid class name")
    return RunPlan(lang, action, files, stdin, JAVA, (action,entry_class or "Main",*(_absolute(f.path) for f in sources)))


def make_archive(plan: RunPlan) -> bytes:
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w", format=tarfile.GNU_FORMAT) as archive:
        for name, value in [("src/"+f.path,f.code) for f in plan.files]+[("stdin.txt",plan.stdin)]:
            content=value.encode("utf-8"); item=tarfile.TarInfo(name);item.size=len(content);item.mode=0o600;item.mtime=0
            archive.addfile(item, io.BytesIO(content))
    return out.getvalue()


def _enabled() -> bool:
    return os.environ.get("SPRIQ_ISOLATED_RUNNER", "false").strip().lower() in {"1","true","yes"}


def _docker_base() -> list[str] | None:
    executable = shutil.which("docker")
    if executable is None:
        return None
    if os.name == "nt" and Path(executable).suffix.lower() != ".exe":
        return None
    if os.name == "nt":
        socket = "npipe:////./pipe/docker_engine"  # local Docker Desktop only
    else:
        # Only a local Unix socket is allowed; never use inherited remote context.
        default=f"/run/user/{os.getuid()}/docker.sock"
        raw=os.environ.get("SPRIQ_RUNNER_DOCKER_SOCKET",default)
        path=Path(raw)
        try:
            if not path.is_absolute() or not stat.S_ISSOCK(path.stat().st_mode):
                return None
        except OSError:
            return None
        socket="unix://"+str(path.resolve())
    return [str(Path(executable).absolute()),"--host",socket]


def _docker_env() -> dict[str, str]:
    # Preserve OS launcher essentials, not DOCKER_HOST/CONTEXT, credentials,
    # proxy variables, arbitrary Docker flags, or secrets from process env.
    keys={"PATH","Path","SystemRoot","SYSTEMROOT","WINDIR","HOME","USERPROFILE","APPDATA","LOCALAPPDATA","TEMP","TMP","XDG_RUNTIME_DIR"}
    return {k:v for k,v in os.environ.items() if k in keys}


def _options() -> dict[str, Any]:
    return {"creationflags": getattr(subprocess,"CREATE_NO_WINDOW",0)} if os.name=="nt" else {"start_new_session":True}


@dataclass
class ProcessResult:
    code: int | None
    stdout: bytes
    stderr: bytes
    timed_out: bool=False
    truncated: bool=False
    error: bool=False


def _bounded_process(command: list[str], payload: bytes, timeout: float, on_stop=None) -> ProcessResult:
    """Drain both pipes concurrently with one combined memory/output bound."""
    try:
        process=subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=_docker_env(),shell=False,**_options())
    except OSError:
        return ProcessResult(None,b"",b"",error=True)
    buffer=[bytearray(),bytearray()]; lock=threading.Lock(); overflow=threading.Event()
    def drain(index, pipe):
        try:
            while True:
                block=pipe.read1(8192) if hasattr(pipe,"read1") else pipe.read(8192)
                if not block: break
                with lock:
                    remaining=MAX_OUTPUT_BYTES-len(buffer[0])-len(buffer[1]);buffer[index].extend(block[:max(0,remaining)])
                    if len(block)>remaining: overflow.set()
                if overflow.is_set(): break
        except (OSError,ValueError):
            pass
        finally:
            try: pipe.close()
            except OSError: pass
    def write():
        try:
            process.stdin.write(payload);process.stdin.close()
        except (BrokenPipeError,OSError,ValueError):
            pass
    threads=[threading.Thread(target=drain,args=(0,process.stdout),daemon=True),threading.Thread(target=drain,args=(1,process.stderr),daemon=True),threading.Thread(target=write,daemon=True)]
    for thread in threads: thread.start()
    deadline=time.monotonic()+timeout; timed_out=False
    while process.poll() is None:
        if overflow.is_set(): break
        if time.monotonic()>=deadline:
            timed_out=True;break
        time.sleep(0.025)
    if process.poll() is None:
        # Stop the actual isolated container, not just its attached CLI client.
        if on_stop is not None:
            on_stop()
        try: process.kill()
        except OSError: pass
    try: process.wait(timeout=2)
    except (subprocess.TimeoutExpired,OSError):
        try: process.kill()
        except OSError: pass
    for thread in threads[:2]: thread.join(timeout=1)
    # A process can exit before the drain thread records overflow.
    with lock:
        return ProcessResult(process.returncode, bytes(buffer[0]), bytes(buffer[1]), timed_out, overflow.is_set())


def _container_flags(base: list[str], name: str) -> list[str]:
    return [*base,"run","--rm","--name",name,"--label","com.spriq.runner=1","--pull=never","--interactive",
            "--network=none","--read-only","--cap-drop=ALL","--security-opt=no-new-privileges",
            "--user=65534:65534","--ipc=none","--pids-limit=128","--cpus=1.5","--memory=1024m","--memory-swap=1024m",
            "--ulimit=nofile=256:256","--ulimit=fsize=67108864:67108864","--ulimit=core=0:0",
            "--tmpfs=/work:rw,exec,nosuid,nodev,size=384m,mode=1777","--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=32m,mode=1777",
            "--log-driver=none","--no-healthcheck","--stop-timeout=1","--workdir=/work","--env=HOME=/work","--env=LANG=C.UTF-8"]


def _remove_container(base: list[str], name: str) -> None:
    # Only the random name allocated for this request, never prune other containers.
    _bounded_process([*base,"rm","-f",name],b"",4)


def _run_container(base: list[str], image: str, command: list[str], payload: bytes, timeout: float) -> ProcessResult:
    if not IMAGE_ID.fullmatch(image):
        raise RunnerValidationError("Runner image must be an administrator-pinned local image ID")
    name="spriq-run-"+uuid.uuid4().hex
    args=[*_container_flags(base,name),"--entrypoint=/usr/bin/timeout",image,"--kill-after=1s",f"{max(2,int(timeout)-2)}s",*command]
    try:
        return _bounded_process(args,payload,timeout,on_stop=lambda:_remove_container(base,name))
    finally:
        # Covers startup errors, cancellation, timeout, and daemon/CLI races.
        _remove_container(base,name)


def _json_command(base: list[str], args: list[str]) -> Any:
    result=_bounded_process([*base,*args],b"",5)
    if result.code!=0 or result.truncated or result.timed_out or result.error:
        return None
    try: return json.loads(result.stdout.decode("utf-8"))
    except (UnicodeError,ValueError): return None


def _daemon_reason(base: list[str]) -> str | None:
    info=_json_command(base,["info","--format","{{json .}}"])
    if not isinstance(info,dict) or info.get("OSType")!="linux":
        return "local_linux_docker_unavailable"
    # A Linux rootful Docker daemon is deliberately not accepted. Windows
    # Docker Desktop uses a local Linux VM. Require cgroup enforcement+seccomp.
    security=" ".join(str(s) for s in info.get("SecurityOptions",[])).lower()
    if os.name=="nt":
        if "docker desktop" not in str(info.get("OperatingSystem","")).lower(): return "local_docker_desktop_required"
    elif "rootless" not in security:
        return "rootless_docker_required"
    if "seccomp" not in security or "unconfined" in security:
        return "seccomp_required"
    if not all(info.get(k) is True for k in ("MemoryLimit","SwapLimit","CpuCfsQuota","PidsLimit")):
        return "docker_resource_limits_unavailable"
    return None


def _capability(available: bool, reason: str | None) -> dict[str,Any]:
    return {"available":available,"compile":available,"run":available,"engine":ENGINE if available else "unavailable","reason":reason or ""}


def _probe_caps(requested_lang: str | None=None) -> tuple[dict[str,dict[str,Any]], list[str] | None]:
    images={lang:os.environ.get(f"SPRIQ_RUNNER_{lang.upper()}_IMAGE","").strip() for lang in NATIVE_LANGUAGES}
    key=(_enabled(),tuple(images.items()),os.environ.get("SPRIQ_RUNNER_DOCKER_SOCKET",""),os.name)
    wanted=(requested_lang,) if requested_lang is not None else NATIVE_LANGUAGES
    global _cache
    with _probe_lock:
        if _cache is not None and _cache[0]==key and time.monotonic()-_cache[1]<CACHE_SECONDS:
            caps=dict(_cache[2]);base=_cache[3]
            if all(lang in caps for lang in wanted): return caps,base
        else:
            caps={};base=None
        if not key[0]:
            caps={lang:_capability(False,"isolated_runner_disabled") for lang in NATIVE_LANGUAGES}
        else:
            base=base or _docker_base(); daemon_reason=_daemon_reason(base) if base else "docker_cli_or_local_socket_missing"
            for lang in wanted:
                if lang in caps: continue
                image=images[lang];reason=daemon_reason
                if not reason and not IMAGE_ID.fullmatch(image): reason="pinned_local_image_required"
                if reason is None:
                    manifest=_json_command(base,["image","inspect","--format","{{json .}}",image])
                    if (not isinstance(manifest,dict) or manifest.get("Id")!=image or manifest.get("Os")!="linux"
                            or not isinstance(manifest.get("Config"),dict) or manifest["Config"].get("Volumes")):
                        reason="local_image_missing_or_unsafe_volumes"
                if reason is None:
                    # No user code: confirm the trusted preinstalled image has
                    # GNU timeout/tar and the compiler under exactly these limits.
                    tool=LANG_TOOL[lang]
                    probe_script="set -eu; command -v tar >/dev/null; command -v \"$1\" >/dev/null; \"$1\" --version >/dev/null"
                    if lang=="go": probe_script="set -eu; command -v tar >/dev/null; command -v go >/dev/null; go version >/dev/null"
                    result=_run_container(base,image,["/bin/sh","-c",probe_script,"spriq-probe",tool],b"",9)
                    if result.code!=0 or result.truncated or result.timed_out or result.error: reason="compiler_or_isolation_probe_failed"
                caps[lang]=_capability(reason is None,reason)
                if reason is None: caps[lang]["imageId"]=image
        _cache=(key,time.monotonic(),caps,base)
        return caps,base


def get_capabilities() -> dict[str,Any]:
    caps,_=_probe_caps()
    return {"languages":{lang:{k:v for k,v in value.items() if k!="imageId"} for lang,value in caps.items()},"timeoutMs":TIMEOUT_SECONDS*1000,
            "maxOutputBytes":MAX_OUTPUT_BYTES,"maxFileBytes":MAX_FILE_BYTES,"maxTotalBytes":MAX_TOTAL_BYTES,"maxFiles":MAX_FILES,"maxStdinBytes":MAX_STDIN_BYTES}


def unavailable_result(action: str, reason: str, stderr: str = "Native code requires a configured local isolated runner; no user code was executed.") -> dict[str,Any]:
    return {"available":False,"ok":False,"exitCode":None,"stdout":"","stderr":stderr,"durationMs":0,"engine":"unavailable",
            "reason":reason,"action":action,"timedOut":False,"truncated":False,"verified":False}


def execute_plan(plan: RunPlan) -> dict[str,Any]:
    if not _slots.acquire(blocking=False): raise RunnerBusy("Native runner is busy")
    started=time.monotonic()
    try:
        caps,base=_probe_caps(plan.lang); capability=caps[plan.lang]
        if not capability["available"] or base is None:
            return unavailable_result(plan.action,capability["reason"])
        image=capability.get("imageId", "")
        if not IMAGE_ID.fullmatch(image): return unavailable_result(plan.action,"pinned_local_image_required")
        data=make_archive(plan)
        remaining=TIMEOUT_SECONDS-(time.monotonic()-started)
        if remaining<3:
            return {**unavailable_result(plan.action,"probe_timeout","Runner initialization exceeded the request budget; retry after checking capability status."),"timedOut":True,"durationMs":round((time.monotonic()-started)*1000)}
        result=_run_container(base,image,["/bin/sh","-c",plan.script,"spriq-sh",*plan.arguments],data,remaining)
        # GNU timeout may report 124 at its own deadline; it is deliberately not success.
        timed_out=result.timed_out or result.code==124
        stdout=result.stdout.decode("utf-8",errors="replace")
        stderr=result.stderr.decode("utf-8",errors="replace")
        daemon_error=result.error or (result.code==125 and stderr.lstrip().lower().startswith(("docker:","error response from daemon")))
        truncated=result.truncated or len(stdout.encode("utf-8"))+len(stderr.encode("utf-8"))>MAX_OUTPUT_BYTES
        reason="timeout" if timed_out else "output_limit" if truncated else "runner_unavailable" if daemon_error else None if result.code==0 else "compile_or_run_failed"
        note=""
        if reason=="timeout": note="Execution exceeded the isolated runner time limit."
        elif reason=="output_limit": note="Execution stopped at the output limit."
        elif daemon_error:
            stdout=""; stderr=""; note="Local isolated runner could not start or lost connection. No successful execution was verified."
        # Respect the byte bound even after replacing invalid UTF-8 and adding a note.
        note=("\n"+note) if note and stderr else note
        remaining=MAX_OUTPUT_BYTES-len(note.encode("utf-8"))
        stdout=stdout.encode("utf-8")[:max(0,remaining)].decode("utf-8",errors="ignore")
        remaining-=len(stdout.encode("utf-8"))
        stderr=stderr.encode("utf-8")[:max(0,remaining)].decode("utf-8",errors="ignore")+note
        ok=reason is None
        return {"available":not daemon_error,"ok":ok,"exitCode":result.code if not daemon_error else None,"stdout":stdout,
                "stderr":stderr,"durationMs":round((time.monotonic()-started)*1000),"engine":ENGINE if not daemon_error else "unavailable",
                "reason":reason,"action":plan.action,"timedOut":timed_out,"truncated":truncated,"verified":ok}

    finally:
        _slots.release()
