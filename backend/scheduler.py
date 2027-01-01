"""
Фоновый планировщик периодической синхронизации вариантов ЕГЭ и ОГЭ.
Интервал по умолчанию: раз в 12 часов (43 200 секунд).
"""

from __future__ import annotations

import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Any

from ege_parser import sync_subject_sources
from courses_db import get_cloud_map_snapshot

SYNC_INTERVAL_SECONDS = 12 * 3600  # 12 часов
CLOUD_CHECK_INTERVAL_SECONDS = 3600  # ежечасная проверка недельного срока обновления карты облаков

_lock = threading.Lock()
_sync_cycle_lock = threading.Lock()
_started = False
_state: dict[str, Any] = {
    "intervalHours": 12,
    "lastSyncAt": None,
    "nextSyncAt": None,
    "totalAddedLastRun": 0,
    "reports": [],
}


def get_sync_status() -> dict[str, Any]:
    with _lock:
        return dict(_state)


class SyncBusy(RuntimeError):
    pass


def run_subject_sync(subject: str) -> dict[str, Any]:
    # Both manual endpoints and the scheduled cycle share the same lock.
    # Concurrent requests must not build a queue of external network work.
    if not _sync_cycle_lock.acquire(blocking=False):
        raise SyncBusy()
    try:
        return sync_subject_sources(subject)
    finally:
        _sync_cycle_lock.release()


def run_sync_cycle(subjects: list[str] | None = None) -> dict[str, Any]:
    if not _sync_cycle_lock.acquire(blocking=False):
        raise SyncBusy()
    try:
        return _run_sync_cycle(subjects)
    finally:
        _sync_cycle_lock.release()


def _run_sync_cycle(subjects: list[str] | None = None) -> dict[str, Any]:
    targets = subjects or ["informatics", "russian", "math_prof", "physics", "social"]
    all_reports: list[dict[str, Any]] = []
    added = 0
    for subj in targets:
        res = sync_subject_sources(subj)
        added += int(res.get("totalAdded", 0))
        all_reports.extend(res.get("reports", []))

    now = datetime.now(timezone.utc)
    nxt = now + timedelta(seconds=SYNC_INTERVAL_SECONDS)

    with _lock:
        _state["lastSyncAt"] = now.isoformat()
        _state["nextSyncAt"] = nxt.isoformat()
        _state["totalAddedLastRun"] = added
        _state["reports"] = all_reports[:12]

    return get_sync_status()


def _loop() -> None:
    while True:
        time.sleep(SYNC_INTERVAL_SECONDS)
        try:
            run_sync_cycle()
        except Exception:
            # Even a failed/skipped scheduled run has a next scheduled check;
            # keep the previous successful synchronization result intact.
            with _lock:
                _state["nextSyncAt"] = (datetime.now(timezone.utc) + timedelta(seconds=SYNC_INTERVAL_SECONDS)).isoformat()


def _cloud_map_weekly_loop() -> None:
    while True:
        try:
            # get_cloud_map_snapshot сам перестраивает снимок ровно раз в 7 дней при наступлении срока.
            get_cloud_map_snapshot(days=90)
        except Exception:
            pass
        time.sleep(CLOUD_CHECK_INTERVAL_SECONDS)


def start_background_scheduler() -> None:
    global _started
    with _lock:
        if _started:
            return
        _started = True
        now = datetime.now(timezone.utc)
        _state["nextSyncAt"] = (now + timedelta(seconds=SYNC_INTERVAL_SECONDS)).isoformat()

    t = threading.Thread(target=_loop, daemon=True, name="spriq-exam-sync-12h")
    t.start()
    t_cloud = threading.Thread(target=_cloud_map_weekly_loop, daemon=True, name="spriq-cloud-map-weekly")
    t_cloud.start()
