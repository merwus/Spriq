"""Optional offline llama.cpp text inference for short language practice.

No network service or model download is invoked by inference. The only HTTP
connection is to our own authenticated, randomly addressed IPv4 loopback child.
One model per host lock; no prompt/output persistence, no tools or media URLs.
"""
from __future__ import annotations

import atexit
from dataclasses import dataclass
from functools import lru_cache
import hashlib
import http.client
import json
import math
import os
from pathlib import Path
import platform
import queue
import secrets
import signal
import sys
import socket
import stat
import subprocess
import tempfile
import threading
import time
from typing import Any, Iterator

try:
    from .ai_lifetime import request_stop
except ImportError:
    from ai_lifetime import request_stop

BASE_DIR=Path(__file__).resolve().parent
AI_ROOT=BASE_DIR/"speech_runtime"/"local_ai"
MODEL_DIR=AI_ROOT/"models"
STATE_DIR=AI_ROOT/"state"
MANIFEST_PATH=BASE_DIR/"local_ai_manifest.json"
MANIFEST=json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

def _platform_id()->str:
    if platform.machine().lower() not in ("amd64","x86_64"):return "unsupported"
    if os.name=="nt":return "windows-x64"
    if sys.platform.startswith("linux") and platform.libc_ver()[0].lower()=="glibc":return "linux-x64"
    return "unsupported"

PLATFORM_ID=_platform_id()
# Preserve the existing verified Windows installation path.
RUNTIME_DIR=AI_ROOT/("runtime" if PLATFORM_ID=="windows-x64" else "runtime-linux-x64" if PLATFORM_ID=="linux-x64" else "runtime-unsupported")

def _runtime_spec()->dict:
    return MANIFEST.get("runtimes",{}).get(PLATFORM_ID,{})

PROFILES=MANIFEST["profiles"]
DEFAULT_PROFILE="quality"
CONTEXT_TOKENS=int(MANIFEST["contextTokens"])
MAX_OUTPUT_TOKENS=256
MAX_MESSAGES=24
MAX_MESSAGE_CHARS=4000
MAX_MESSAGE_BYTES=12000
MAX_INPUT_CHARS=9000
MAX_INPUT_BYTES=24000
MAX_SSE_LINE=65536
MAX_SSE_BYTES=262144
MAX_OUTPUT_CHARS=8000
STARTUP_SECONDS=60
GENERATION_SECONDS=45
REQUEST_SECONDS=75
def _cpu_threads() -> int:
    """CPU affinity alone can substantially overstate a container's CPU budget."""
    configured = os.environ.get("SPRIQ_AI_THREADS", "4")
    if configured not in {"1", "2", "3", "4"}:
        raise ValueError("SPRIQ_AI_THREADS must be an integer from 1 through 4")
    limits = [int(configured), os.cpu_count() or 1]
    if hasattr(os, "sched_getaffinity"):
        limits.append(len(os.sched_getaffinity(0)))
    if sys.platform.startswith("linux"):
        try:
            quota, period = Path("/sys/fs/cgroup/cpu.max").read_text().split()
            if quota != "max" and int(quota) > 0 and int(period) > 0:
                limits.append(max(1, int(quota) // int(period)))
        except (OSError, ValueError):
            for folder in ("cpu", "cpu,cpuacct"):
                root = Path("/sys/fs/cgroup") / folder
                try:
                    quota = int((root / "cpu.cfs_quota_us").read_text())
                    period = int((root / "cpu.cfs_period_us").read_text())
                    if quota > 0 and period > 0:
                        limits.append(max(1, quota // period))
                    break
                except (OSError, ValueError):
                    continue
    return max(1, min(limits))


THREADS=_cpu_threads()
IDLE_SECONDS=120
RUNTIME_MARKER=".spriq-runtime.json"
ENGINE="llama.cpp"

class LocalAIUnavailable(RuntimeError): pass
class LocalAIBusy(RuntimeError): pass
class LocalAIError(RuntimeError): pass
class _Cancelled(Exception): pass

# Large pinned weights are hashed once per file identity, even if a status
# probe and a cold generation arrive together (lru_cache alone is not single-flight).
_digest_lock=threading.Lock()
_operation=threading.Lock()
_state=threading.RLock()
_server: _Server | None=None
_idle_timer: threading.Timer | None=None


def _profile_name(profile:Any)->str:
    if type(profile) is not str or profile not in PROFILES:
        raise ValueError("Unsupported local AI profile")
    return profile


def _cancelled(cancel_event:Any)->bool:
    return cancel_event is not None and cancel_event.is_set()


def _check_cancel(cancel_event:Any)->None:
    if _cancelled(cancel_event): raise _Cancelled()


def _valid_platform()->bool:
    return bool(_runtime_spec())


def _memory()->tuple[int,int] | None:
    """Return total/free physical bytes without probing user processes."""
    if sys.platform.startswith("linux"):
        try:
            vals={}
            for line in Path("/proc/meminfo").read_text().splitlines():
                k,_,v=line.partition(":")
                if k in ("MemTotal","MemAvailable"):vals[k]=int(v.split()[0])*1024
            total,free=vals["MemTotal"],vals["MemAvailable"]
            # Honor a cgroup memory ceiling on VPS/container. Inactive file
            # cache is reclaimable, but preserve a conservative free estimate.
            for limit_path,used_path,stats_path in (("/sys/fs/cgroup/memory.max","/sys/fs/cgroup/memory.current","/sys/fs/cgroup/memory.stat"),("/sys/fs/cgroup/memory/memory.limit_in_bytes","/sys/fs/cgroup/memory/memory.usage_in_bytes","/sys/fs/cgroup/memory/memory.stat")):
                try:
                    cap=int(Path(limit_path).read_text().strip());used=int(Path(used_path).read_text().strip())
                    if 0<cap<total:
                        reclaim=0
                        for line in Path(stats_path).read_text().splitlines():
                            key,value=line.split()[:2]
                            if key in ("inactive_file","total_inactive_file"):reclaim=max(reclaim,int(value))
                        total=cap;free=min(free,max(0,cap-used+reclaim))
                    break
                except (OSError,ValueError,IndexError):continue
            return total,free
        except (OSError,ValueError,KeyError):return None
    if os.name!="nt": return None
    try:
        import ctypes as c
        class Memory(c.Structure):
            _fields_=[("length",c.c_ulong),("load",c.c_ulong),*( (n,c.c_ulonglong) for n in ("total_phys","avail_phys","total_page","avail_page","total_virtual","avail_virtual","avail_extended"))]
        data=Memory();data.length=c.sizeof(data)
        kernel=c.WinDLL("kernel32",use_last_error=True)
        kernel.GlobalMemoryStatusEx.argtypes=[c.POINTER(Memory)];kernel.GlobalMemoryStatusEx.restype=c.c_int
        if kernel.GlobalMemoryStatusEx(c.byref(data)):
            return int(data.total_phys),int(data.avail_phys)
    except (OSError,ValueError,AttributeError): pass
    return None


def _under_root(path:Path,root:Path)->bool:
    try:
        base=root.resolve(strict=True)
        resolved=path.resolve(strict=True)
        if not base.is_relative_to(BASE_DIR.resolve()) or not resolved.is_relative_to(base):return False
        # No symlink/reparse point in the managed runtime path, including roots.
        for part in (path,*path.parents):
            if part==BASE_DIR.parent:break
            info=part.lstat()
            if stat.S_ISLNK(info.st_mode) or getattr(info,"st_file_attributes",0)&getattr(stat,"FILE_ATTRIBUTE_REPARSE_POINT",0x400):return False
            if part==BASE_DIR:break
        return True
    except (OSError,ValueError):return False


def _sample(path:Path,size:int)->str:
    h=hashlib.sha256()
    with path.open("rb") as stream:
        for offset in sorted({0,max(0,size//2-2048),max(0,size-4096)}):
            stream.seek(offset);h.update(stream.read(4096))
    return h.hexdigest()


@lru_cache(maxsize=256)
def _hash_matches(path:str,size:int,mtime:int,ctime:int,sample:str,digest:str)->bool:
    del mtime,ctime,sample
    try:
        with open(path,"rb") as stream:
            return hashlib.file_digest(stream,"sha256").hexdigest()==digest
    except OSError:return False


def _verified(path:Path,root:Path,spec:dict)->bool:
    try:
        before=path.stat()
        if not _under_root(path,root) or not path.is_file() or before.st_size!=spec["size"]:return False
        sampled=_sample(path,before.st_size)
        with _digest_lock:
            ok=_hash_matches(str(path.resolve()),before.st_size,before.st_mtime_ns,before.st_ctime_ns,sampled,spec["sha256"])
        after=path.stat()
        return ok and before.st_size==after.st_size and before.st_mtime_ns==after.st_mtime_ns and before.st_ctime_ns==after.st_ctime_ns and sampled==_sample(path,after.st_size)
    except (OSError,KeyError,ValueError):return False


def _runtime_ready()->bool:
    if not _valid_platform():return False
    try:
        marker=RUNTIME_DIR/RUNTIME_MARKER
        if not _under_root(marker,RUNTIME_DIR) or marker.stat().st_size>8192:return False
        info=json.loads(marker.read_text(encoding="utf-8"));expected=_runtime_spec()
        if info.get("archiveSha256")!=expected["sha256"] or info.get("version")!=expected["version"]:return False
        names={spec["name"] for spec in expected["files"]}
        # Do not let an extra DLL or config file affect the verified child.
        if {p.name for p in RUNTIME_DIR.iterdir()}!=names|{RUNTIME_MARKER}:return False
        if PLATFORM_ID=="linux-x64" and not os.access(RUNTIME_DIR/expected["executable"],os.X_OK):return False
        return all(_verified(RUNTIME_DIR/spec["name"],RUNTIME_DIR,spec) for spec in expected["files"])
    except (OSError,ValueError,TypeError,AttributeError,KeyError):return False


def _readiness(profile:str,runtime:bool|None=None)->str|None:
    if not _valid_platform():return "unsupported_platform"
    if not (runtime if runtime is not None else _runtime_ready()):return "runtime_missing_or_unverified"
    spec=PROFILES[profile]
    path=MODEL_DIR/spec["filename"]
    if not _verified(path,MODEL_DIR,spec):return "model_missing_or_unverified"
    mem=_memory()
    # total RAM capability is stable; free RAM is checked again on cold start.
    if mem and mem[0]<spec["minimumRamGiB"]*1024**3*0.94:return "insufficient_total_memory"
    return None


@dataclass
class _Server:
    process:subprocess.Popen
    profile:str
    port:int
    token:str
    alias:str
    job:Any
    lock:Any
    key_path:Path|None
    ready:bool=False
    last_use:float=0


class _InstanceLock:
    """One host model across API workers; OS releases the lock on process exit."""
    def __init__(self):self.file=None
    def acquire(self):
        STATE_DIR.mkdir(parents=True,exist_ok=True)
        if not _under_root(STATE_DIR,AI_ROOT):raise LocalAIUnavailable("Local AI state directory is invalid")
        path=STATE_DIR/"engine.lock"
        if path.exists() and not _under_root(path,STATE_DIR):raise LocalAIUnavailable("Local AI state lock is invalid")
        try:
            f=path.open("a+b");f.seek(0,os.SEEK_END)
            if f.tell()==0:f.write(b"0");f.flush()
            f.seek(0)
            if os.name=="nt":
                import msvcrt
                msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(f.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
            self.file=f
        except (OSError,PermissionError) as exc:
            try:f.close()
            except (UnboundLocalError,OSError):pass
            raise LocalAIBusy("Local AI is in use by another server worker") from exc
        return self
    def close(self):
        if self.file is None:return
        f=self.file;self.file=None
        try:
            f.seek(0)
            if os.name=="nt":
                import msvcrt
                msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)
            else:
                import fcntl
                fcntl.flock(f.fileno(),fcntl.LOCK_UN)
        except OSError:pass
        finally:f.close()


class _WindowsJob:
    """Kill-on-close Job Object prevents orphan model processes on API exit."""
    def __init__(self,process:subprocess.Popen):
        self.handle=None
        if os.name!="nt":return
        import ctypes as c
        from ctypes import wintypes as w
        class Basic(c.Structure):
            _fields_=[("per_process",c.c_longlong),("per_job",c.c_longlong),("flags",w.DWORD),("min_work",c.c_size_t),("max_work",c.c_size_t),("active",w.DWORD),("affinity",c.c_size_t),("priority",w.DWORD),("scheduling",w.DWORD)]
        class Counters(c.Structure):
            _fields_=[(n,c.c_ulonglong) for n in ("read_ops","write_ops","other_ops","read_bytes","write_bytes","other_bytes")]
        class Extended(c.Structure):
            _fields_=[("basic",Basic),("io",Counters),("proc_mem",c.c_size_t),("job_mem",c.c_size_t),("peak_proc",c.c_size_t),("peak_job",c.c_size_t)]
        kernel=c.WinDLL("kernel32",use_last_error=True);self.kernel=kernel
        kernel.CreateJobObjectW.argtypes=[c.c_void_p,w.LPCWSTR];kernel.CreateJobObjectW.restype=w.HANDLE
        kernel.SetInformationJobObject.argtypes=[w.HANDLE,c.c_int,c.c_void_p,w.DWORD];kernel.SetInformationJobObject.restype=w.BOOL
        kernel.AssignProcessToJobObject.argtypes=[w.HANDLE,w.HANDLE];kernel.AssignProcessToJobObject.restype=w.BOOL
        kernel.OpenProcess.argtypes=[w.DWORD,w.BOOL,w.DWORD];kernel.OpenProcess.restype=w.HANDLE
        kernel.CloseHandle.argtypes=[w.HANDLE];kernel.CloseHandle.restype=w.BOOL
        h=kernel.CreateJobObjectW(None,None)
        if not h:raise LocalAIUnavailable("Could not create local AI process isolation job")
        info=Extended();info.basic.flags=0x2000|0x8;info.basic.active=1 # KILL_ON_JOB_CLOSE | ACTIVE_PROCESS_LIMIT
        proc_handle=None
        try:
            if not kernel.SetInformationJobObject(h,9,c.byref(info),c.sizeof(info)):
                raise LocalAIUnavailable("Could not configure local AI process isolation job")
            proc_handle=kernel.OpenProcess(0x0100|0x0001,False,process.pid) # SET_QUOTA | TERMINATE
            if not proc_handle or not kernel.AssignProcessToJobObject(h,proc_handle):
                raise LocalAIUnavailable("Could not attach the local AI process to its cleanup job")
            self.handle=h
        except BaseException:
            kernel.CloseHandle(h);raise
        finally:
            if proc_handle:kernel.CloseHandle(proc_handle)
    def close(self):
        if self.handle:
            handle=self.handle;self.handle=None;self.kernel.CloseHandle(handle)


def _child_env()->dict[str,str]:
    # Ignore inherited LLAMA_ARG_*, proxy/HF tokens, model paths, and tool vars.
    env={}
    for key in ("SystemRoot","SYSTEMROOT","WINDIR","windir","SYSTEMDRIVE"):
        if key in os.environ:env[key]=os.environ[key]
    if PLATFORM_ID=="linux-x64":
        env.update({"PATH":"/usr/bin:/bin","LD_LIBRARY_PATH":str(RUNTIME_DIR.resolve()),"HOME":str(STATE_DIR.resolve()),
                    "TMPDIR":str(STATE_DIR.resolve()),"XDG_CACHE_HOME":str(STATE_DIR.resolve()),"LANG":"C.UTF-8","LC_ALL":"C.UTF-8"})
    else:
        windows=os.environ.get("SystemRoot",r"C:\Windows")
        env.update({"PATH":os.pathsep.join([str(RUNTIME_DIR.resolve()),str(Path(windows)/"System32"),windows]),
                    "TEMP":str(STATE_DIR.resolve()),"TMP":str(STATE_DIR.resolve())})
    env.update({"OMP_NUM_THREADS":str(THREADS),"OPENBLAS_NUM_THREADS":str(THREADS),"MKL_NUM_THREADS":str(THREADS),"CUDA_VISIBLE_DEVICES":""})
    return env


def _server_args(profile:str,port:int,alias:str,keyfile:Path)->list[str]:
    return [str((RUNTIME_DIR/_runtime_spec()["executable"]).resolve()),"-m",str((MODEL_DIR/PROFILES[profile]["filename"]).resolve()),
            "--host","127.0.0.1","--port",str(port),"--alias",alias,"-c",str(CONTEXT_TOKENS),"-t",str(THREADS),
            "-tb",str(THREADS),"-np","1","-ngl","0","--offline","--no-webui","--no-webui-mcp-proxy","--no-slots",
            "--no-cache-prompt","--no-context-shift","--no-chat-input-special","--reasoning","off","--no-reasoning-preserve",
            "--api-key-file",str(keyfile),"--log-disable"]


def _random_port()->int:
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1",0));return sock.getsockname()[1]


def _small_http(server:_Server,path:str,method:str="GET",authorized:bool=True,body:bytes|None=None,timeout:float=1.5)->tuple[int,bytes]:
    # HTTPConnection does not use proxies or follow redirection.
    conn=http.client.HTTPConnection("127.0.0.1",server.port,timeout=timeout)
    headers={"Connection":"close","Accept":"application/json"}
    if authorized:headers["Authorization"]="Bearer "+server.token
    if body is not None:headers["Content-Type"]="application/json"
    response=None
    try:
        conn.request(method,path,body=body,headers=headers)
        response=conn.getresponse();data=response.read(32769)
        if len(data)>32768:raise LocalAIError("Invalid local AI startup response")
        return response.status,data
    finally:
        if response is not None:response.close()
        conn.close()


def _cancel_timer()->None:
    global _idle_timer
    with _state:
        if _idle_timer is not None:_idle_timer.cancel();_idle_timer=None


def _terminate_process(process:subprocess.Popen,job:Any)->None:
    # The Job Object closes first, killing only this model process and any child.
    if job is not None:
        try:job.close()
        except OSError:pass
    if process.poll() is None:
        try:
            if PLATFORM_ID=="linux-x64":os.killpg(process.pid,signal.SIGTERM)
            else:process.terminate()
        except OSError:pass
    try:process.wait(timeout=5)
    except (subprocess.TimeoutExpired,OSError):
        try:
            if PLATFORM_ID=="linux-x64":os.killpg(process.pid,signal.SIGKILL)
            else:process.kill()
            process.wait(timeout=3)
        except (subprocess.TimeoutExpired,OSError):pass


def _remove_key(path:Path|None)->None:
    if path is not None:
        try:path.unlink(missing_ok=True)
        except OSError:pass


def _stop_server()->None:
    global _server
    _cancel_timer()
    with _state:
        active=_server;_server=None
    if active is not None:
        try:_terminate_process(active.process,active.job)
        finally:_remove_key(active.key_path);active.lock.close()


def _wait_ready(server:_Server,deadline:float,cancel_event:Any)->None:
    while True:
        _check_cancel(cancel_event)
        if server.process.poll() is not None:raise LocalAIUnavailable("Local AI process could not start")
        if time.monotonic()>=deadline:raise LocalAIUnavailable("Local AI model startup timed out")
        try:
            code,_=_small_http(server,"/health")
            if code==200:
                status,raw=_small_http(server,"/v1/models")
                model_list=json.loads(raw.decode("utf-8")) if status==200 else {}
                if any(isinstance(item,dict) and item.get("id")==server.alias for item in model_list.get("data",[])):
                    # Reject a listener that does not enforce the random API key.
                    forbidden,_=_small_http(server,"/v1/chat/completions",method="POST",authorized=False,body=b"{}")
                    if forbidden not in (401,403):raise LocalAIUnavailable("Local AI authentication check failed")
                    if server.process.poll() is not None:raise LocalAIUnavailable("Local AI process exited during startup")
                    return
        except (OSError,http.client.HTTPException,ValueError,UnicodeError,TypeError,AttributeError):pass
        time.sleep(0.2)


def _ensure_server(profile:str,cancel_event:Any=None,deadline:float|None=None)->_Server:
    global _server
    if cancel_event is None:
        cancel_event=request_stop.get()
    deadline=deadline or time.monotonic()+REQUEST_SECONDS
    profile=_profile_name(profile);_check_cancel(cancel_event);_cancel_timer()
    reason=_readiness(profile)
    _check_cancel(cancel_event)
    if time.monotonic()>=deadline:
        raise LocalAIUnavailable("Local AI verification exceeded the startup budget")
    if reason is not None:
        with _state:active=_server
        if active is not None and active.profile==profile:_stop_server()
        raise LocalAIUnavailable(reason)
    with _state:active=_server
    if active is not None and active.profile==profile and active.ready and active.process.poll() is None:
        active.last_use=time.monotonic();return active
    _stop_server();_check_cancel(cancel_event)
    # Windows may account for the just-unloaded mmap during a few scheduler
    # intervals. Give memory reclamation a bounded chance before refusing a
    # user-requested profile switch; never silently select another model.
    memory_floor=int(PROFILES[profile]["size"]*0.65)+384*1024**2
    memory_deadline=min(deadline or float("inf"),time.monotonic()+6)
    while True:
        _check_cancel(cancel_event)
        mem=_memory()
        if mem is None or mem[1]>=memory_floor:break
        if time.monotonic()>=memory_deadline:raise LocalAIUnavailable("insufficient_available_memory")
        time.sleep(0.25)
    lock=_InstanceLock().acquire();server=None;process=None;job=None;key_path=None
    try:
        token=secrets.token_urlsafe(36);alias="spriq-local-"+secrets.token_hex(12);port=_random_port()
        with tempfile.NamedTemporaryFile(mode="w",encoding="ascii",prefix="key-",suffix=".txt",dir=STATE_DIR,delete=False) as key:
            key_path=Path(key.name);key.write(token+"\n")
        try:os.chmod(key_path,0o600)
        except OSError:pass
        command=_server_args(profile,port,alias,key_path)
        if PLATFORM_ID=="linux-x64":
            # The trusted wrapper arms Linux PR_SET_PDEATHSIG before exec,
            # including the parent-exited-before-setup race. No preexec_fn in
            # the multithreaded FastAPI process.
            command=[sys.executable,"-I","-B",str(BASE_DIR/"local_ai_linux_launcher.py"),str(os.getpid()),*command]
            options={"start_new_session":True}
        else:options={"creationflags":getattr(subprocess,"CREATE_NO_WINDOW",0)}
        process=subprocess.Popen(command,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                                 cwd=str(RUNTIME_DIR.resolve()),env=_child_env(),shell=False,**options)
        job=_WindowsJob(process)
        server=_Server(process,profile,port,token,alias,job,lock,key_path,last_use=time.monotonic())
        with _state:_server=server
        _wait_ready(server,min(deadline or float("inf"),time.monotonic()+STARTUP_SECONDS),cancel_event)
        _remove_key(key_path);server.key_path=None;server.ready=True;server.last_use=time.monotonic()
        return server
    except BaseException as exc:
        if server is not None:_stop_server()
        else:
            if process is not None:_terminate_process(process,job)
            _remove_key(key_path);lock.close()
        if isinstance(exc,(_Cancelled,LocalAIUnavailable,LocalAIBusy,KeyboardInterrupt,SystemExit)):raise
        raise LocalAIUnavailable("Local AI model could not start") from exc


def _schedule_idle()->None:
    global _idle_timer
    _cancel_timer()
    with _state:
        current=_server
        if current is None or not current.ready:return
        current.last_use=time.monotonic()
        def unload():
            if not _operation.acquire(blocking=False):return
            try:
                with _state:still=_server is current and time.monotonic()-current.last_use>=IDLE_SECONDS-0.05
                if still:_stop_server()
            finally:_operation.release()
        _idle_timer=threading.Timer(IDLE_SECONDS,unload);_idle_timer.daemon=True;_idle_timer.start()


class _Inventory:
    """Public installation metadata only. Never cache a request, output or busy state."""
    def __init__(self, ttl: float = 4.0):
        self.ttl=ttl
        self.lock=threading.Lock()
        self.snapshot=None

    def get(self):
        snapshot=self.snapshot
        if snapshot and time.monotonic() < snapshot[0]:
            return snapshot[1]
        if not self.lock.acquire(blocking=False):
            # No stale availability and no extra hashing/queued thread on a cold burst.
            return None
        try:
            snapshot=self.snapshot
            if snapshot and time.monotonic() < snapshot[0]:
                return snapshot[1]
            runtime=_runtime_ready()
            reasons={name:_readiness(name,runtime) for name in PROFILES}
            self.snapshot=(time.monotonic()+self.ttl,reasons)
            return reasons
        finally:
            self.lock.release()


_inventory=_Inventory()


def generation_busy() -> bool:
    # Cheap fail-fast signal; stream_chat remains the atomic admission boundary.
    return _operation.locked()


def local_ai_status()->dict[str,Any]:
    reasons=_inventory.get()
    with _state:
        active=_server;alive=active is not None and active.process.poll() is None
        active_profile=active.profile if alive else None;loaded=bool(alive and active.ready)
    profiles={}
    for name,spec in PROFILES.items():
        reason=reasons[name] if reasons is not None else "model_verification_in_progress"
        profiles[name]={"available":reason is None,"model":spec["model"],"displayName":spec["displayName"],"quantization":spec["quantization"],
                        "sizeBytes":spec["size"],"loaded":bool(loaded and active_profile==name and reason is None),"ready":bool(loaded and active_profile==name and reason is None),"reason":reason}
    default=DEFAULT_PROFILE if profiles[DEFAULT_PROFILE]["available"] or not profiles["fast"]["available"] else "fast"
    return {"available":any(p["available"] for p in profiles.values()),"engine":ENGINE,"profiles":profiles,"defaultProfile":default,
            "activeProfile":active_profile,"loading":bool(alive and not loaded),"busy":_operation.locked(),"contextTokens":CONTEXT_TOKENS,
            "checking":reasons is None,"threads":THREADS,"maxConcurrent":1,"queueLimit":0,"requestSeconds":REQUEST_SECONDS,
            "maxOutputTokens":MAX_OUTPUT_TOKENS,"offline":True,"idleUnloadSeconds":IDLE_SECONDS,"runtimeVersion":MANIFEST.get("runtimeVersion", "b13858"),"platform":PLATFORM_ID}


def warmup(profile:str=DEFAULT_PROFILE)->dict[str,Any]:
    profile=_profile_name(profile)
    if not _operation.acquire(blocking=False):raise LocalAIBusy("Local AI is busy")
    try:
        _ensure_server(profile)
        status=local_ai_status()
        if status.get("checking"):
            # Another tab is verifying the full inventory. We independently
            # checked and started this exact profile under the generation lock.
            status.update(available=True,activeProfile=profile,loading=False)
            status["profiles"][profile].update(available=True,ready=True,loaded=True,reason=None)
        return {**status,"busy":False,"ok":bool(status["profiles"][profile]["ready"]),"profile":profile,"ready":bool(status["profiles"][profile]["ready"])}
    finally:
        _schedule_idle();_operation.release()


def _validated_messages(messages:Any,max_tokens:Any,temperature:Any)->list[dict[str,str]]:
    if not isinstance(messages,list) or not 1<=len(messages)<=MAX_MESSAGES:raise ValueError("Invalid chat message count")
    if type(max_tokens) is not int or not 1<=max_tokens<=MAX_OUTPUT_TOKENS:raise ValueError("Invalid output token limit")
    if type(temperature) not in (int,float) or not math.isfinite(temperature) or not 0<=temperature<=1.2:raise ValueError("Invalid chat temperature")
    result=[];chars=0;bytes_count=0
    for i,message in enumerate(messages):
        if not isinstance(message,dict) or set(message)!={"role","content"}:raise ValueError("Invalid chat message shape")
        role=message["role"];content=message["content"]
        if role not in ("system","user","assistant") or (role=="system" and i!=0):raise ValueError("Unsupported chat role")
        if type(content) is not str or not content.strip() or len(content)>MAX_MESSAGE_CHARS:raise ValueError("Invalid chat text length")
        if any(ord(c)<32 and c not in "\n\r\t" for c in content):raise ValueError("Invalid chat text control characters")
        try:size=len(content.encode("utf-8"))
        except UnicodeError as exc:raise ValueError("Invalid chat Unicode") from exc
        if size>MAX_MESSAGE_BYTES:raise ValueError("Chat message exceeds byte limit")
        chars+=len(content);bytes_count+=size
        if chars>MAX_INPUT_CHARS or bytes_count>MAX_INPUT_BYTES:raise ValueError("Chat history exceeds bounded context")
        result.append({"role":role,"content":content})
    if result[-1]["role"]!="user":raise ValueError("Chat must end with user input")
    return result


def _queue_put(q:queue.Queue,stop:threading.Event,item:tuple[str,Any])->None:
    while not stop.is_set():
        try:q.put(item,timeout=0.1);return
        except queue.Full:pass


def _read_sse(server:_Server,messages:list[dict[str,str]],max_tokens:int,temperature:float,q:queue.Queue,stop:threading.Event,json_mode:bool=False)->None:
    # No redirect/proxy/caller-specified endpoints. Only one fixed loopback path.
    conn=http.client.HTTPConnection("127.0.0.1",server.port,timeout=GENERATION_SECONDS)
    response=None
    try:
        payload={"model":server.alias,"messages":messages,"stream":True,"temperature":temperature,"max_tokens":max_tokens,
                 "chat_template_kwargs":{"enable_thinking":False},"cache_prompt":False}
        if json_mode:payload["response_format"]={"type":"json_object"}
        conn.request("POST","/v1/chat/completions",body=json.dumps(payload,ensure_ascii=False,allow_nan=False).encode("utf-8"),
                     headers={"Authorization":"Bearer "+server.token,"Content-Type":"application/json","Accept":"text/event-stream","Connection":"close"})
        response=conn.getresponse()
        if response.status!=200 or "text/event-stream" not in response.getheader("Content-Type","").lower():
            # Never include raw server body: it may echo a private prompt.
            raise LocalAIError("Local AI rejected the bounded chat request")
        total=0
        while not stop.is_set():
            raw=response.readline(MAX_SSE_LINE+1)
            if not raw:raise LocalAIError("Local AI stream ended without completion")
            total+=len(raw)
            if len(raw)>MAX_SSE_LINE or total>MAX_SSE_BYTES:raise LocalAIError("Local AI stream exceeded its size limit")
            line=raw.strip()
            if not line.startswith(b"data:"):continue
            event=line[5:].strip()
            if event==b"[DONE]":_queue_put(q,stop,("done",None));return
            packet=json.loads(event.decode("utf-8"))
            if not isinstance(packet,dict) or packet.get("error") is not None:raise LocalAIError("Local AI generation failed")
            choices=packet.get("choices",[])
            if not isinstance(choices,list):raise LocalAIError("Malformed local AI response")
            if not choices:continue
            choice=choices[0]
            if not isinstance(choice,dict):raise LocalAIError("Malformed local AI response")
            delta=choice.get("delta",{})
            if not isinstance(delta,dict):raise LocalAIError("Malformed local AI delta")
            content=delta.get("content")
            # Ignore reasoning_content, role, tools, usage, and metadata.
            if content is None or content=="":continue
            if type(content) is not str:raise LocalAIError("Malformed local AI content")
            _queue_put(q,stop,("content",content))
    except (OSError,http.client.HTTPException,ValueError,UnicodeError,TypeError,LocalAIError) as exc:
        _queue_put(q,stop,("error",exc if isinstance(exc,LocalAIError) else LocalAIError("Local AI stream interrupted")))
    finally:
        if response is not None:response.close()
        conn.close()


def stream_chat(messages:Any,*,profile:str=DEFAULT_PROFILE,max_tokens:int=96,temperature:float=0.45,cancel_event:Any=None,json_mode:bool=False)->Iterator[str]:
    """Blocking generator; one bounded inference, yielding only visible deltas.

    Canceling/closing an unfinished generation kills the child rather than
    leave a background model decoding. The next request can cold-start again.
    """
    if type(json_mode) is not bool:raise ValueError("Invalid local AI JSON mode")
    profile=_profile_name(profile);messages=_validated_messages(messages,max_tokens,temperature)
    if _cancelled(cancel_event):return
    if not _operation.acquire(blocking=False):raise LocalAIBusy("Local AI is busy")
    started=time.monotonic();finished=False;reader=None;server=None;stop=threading.Event()
    try:
        server=_ensure_server(profile,cancel_event,started+REQUEST_SECONDS)
        _check_cancel(cancel_event)
        events:queue.Queue=queue.Queue(maxsize=32)
        reader=threading.Thread(target=_read_sse,args=(server,messages,max_tokens,float(temperature),events,stop,json_mode),name="local-ai-stream",daemon=True);reader.start()
        deadline=min(started+REQUEST_SECONDS,time.monotonic()+GENERATION_SECONDS);size=0
        while True:
            _check_cancel(cancel_event)
            if time.monotonic()>=deadline:raise LocalAIError("Local AI generation timed out")
            try:kind,data=events.get(timeout=0.1)
            except queue.Empty:
                if not reader.is_alive():raise LocalAIError("Local AI stream interrupted")
                continue
            if kind=="done":
                if not size:raise LocalAIError("Local AI returned no visible text")
                finished=True
                return
            if kind=="error":raise data
            if kind!="content":raise LocalAIError("Invalid local AI stream")
            size+=len(data)
            if size>MAX_OUTPUT_CHARS:raise LocalAIError("Local AI text exceeded output limit")
            yield data
    except _Cancelled:
        return
    finally:
        stop.set()
        if server is not None and not finished:_stop_server()
        if reader is not None:reader.join(timeout=1)
        # A failed profile switch can leave the preceding healthy model alive.
        # Its old idle timer may have fired while this operation held the slot.
        if finished or server is None:_schedule_idle()
        _operation.release()


def shutdown_local_ai()->None:
    """Explicit normal exit cleanup (also registered with atexit)."""
    _stop_server()


# Short alias for explicit command-line smoke checks.
shutdown=shutdown_local_ai
atexit.register(shutdown_local_ai)
