"""Private Linux exec wrapper: kill the verified model if its API parent dies.
No shell, no request-controlled executable; invoked only by local_ai.py.
"""
from __future__ import annotations

import ctypes
import os
from pathlib import Path
import resource
import signal
import sys


def main() -> int:
    if not sys.platform.startswith("linux") or len(sys.argv)<4:return 2
    try:parent=int(sys.argv[1])
    except ValueError:return 2
    expected=(Path(__file__).resolve().parent/"speech_runtime"/"local_ai"/"runtime-linux-x64"/"llama-server").resolve()
    binary=Path(sys.argv[2])
    if not binary.is_absolute() or binary.resolve()!=expected or not expected.is_file():return 2
    # Popen created a dedicated process group; ensure parent identity before
    # and immediately after arming the asynchronous death signal.
    if os.getppid()!=parent:return 3
    try:
        libc=ctypes.CDLL("libc.so.6",use_errno=True)
        libc.prctl.argtypes=[ctypes.c_int,ctypes.c_ulong,ctypes.c_ulong,ctypes.c_ulong,ctypes.c_ulong]
        libc.prctl.restype=ctypes.c_int
        if libc.prctl(1,signal.SIGKILL,0,0,0)!=0:return 3 # PR_SET_PDEATHSIG
        if os.getppid()!=parent:return 3
        resource.setrlimit(resource.RLIMIT_CORE,(0,0))
        os.execve(str(expected),[str(expected),*sys.argv[3:]],os.environ.copy())
    except (OSError,ValueError):return 3
    return 3


if __name__=="__main__":raise SystemExit(main())
