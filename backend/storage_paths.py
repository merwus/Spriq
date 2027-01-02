"""Private mutable state; the checkout stays read-only in a hosted deployment."""
from __future__ import annotations

import os
from pathlib import Path

from storage_lease import maintenance_lease, private_location


def data_directory() -> Path:
    raw = os.getenv("SPRIQ_DATA_DIR")
    if raw is None:
        if os.getenv("SPRIQ_ENV", "").strip().lower() == "production":
            raise RuntimeError("Production requires an explicit persistent SPRIQ_DATA_DIR.")
        return Path(__file__).resolve().parent  # old local installations keep all their data
    path = Path(raw)
    if not raw.strip() or not path.is_absolute() or not path.is_dir():
        raise RuntimeError("SPRIQ_DATA_DIR must be an existing absolute directory outside the public web root.")
    return private_location(path)


DATA_DIR = data_directory()


def course_asset_directory() -> Path:
    raw = os.getenv("SPRIQ_COURSE_ASSET_ROOT")
    if raw is None:
        return DATA_DIR / "course_assets_storage"
    if not raw.strip() or ("SPRIQ_DATA_DIR" in os.environ and not Path(raw).is_absolute()):
        raise RuntimeError("Set SPRIQ_COURSE_ASSET_ROOT to an absolute private directory.")
    return private_location(Path(raw))


_service_lease = None


def claim_configured_data_directory() -> None:
    """Hold until process exit (includes background scheduler and AI cleanup)."""
    global _service_lease
    if "SPRIQ_DATA_DIR" in os.environ and _service_lease is None:
        lease = maintenance_lease(DATA_DIR)
        lease.__enter__()
        _service_lease = lease
