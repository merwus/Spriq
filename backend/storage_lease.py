"""Filesystem helpers shared by the API and recovery CLI, independent of live settings."""
from __future__ import annotations

import os
from contextlib import contextmanager
from pathlib import Path


def private_location(path: Path) -> Path:
    resolved = path.resolve(strict=False)
    checkout = Path(__file__).resolve().parents[1]
    if any(resolved == web or web in resolved.parents for web in (checkout / "public", checkout / "dist")):
        raise RuntimeError("Private SPRIQ data cannot be located in the app's public or dist directory.")
    return resolved


@contextmanager
def maintenance_lease(root: Path):
    """Exclusive non-blocking local filesystem lock; never unlink a live lock file.

    A second process can open the same inode but can't reuse the underlying OS
    lock. On exit/crash the OS releases it; no PID guessing or stale lock expiry.
    """
    name = root / ".spriq-data.lock"
    if name.is_symlink() or getattr(name, "is_junction", lambda: False)():
        raise RuntimeError("Invalid data directory lock.")
    fd = os.open(name, os.O_RDWR | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0), 0o600)
    with os.fdopen(fd, "r+b", buffering=0) as handle:
        if os.name == "nt":
            import msvcrt
            try:
                # A Windows byte-range lock may extend beyond EOF.
                msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
            except OSError as exc:
                raise RuntimeError("Data directory is in use. Stop all backend writers before maintenance.") from exc
        else:
            import fcntl
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise RuntimeError("Data directory is in use. Stop all backend writers before maintenance.") from exc
        yield
