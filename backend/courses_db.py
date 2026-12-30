"""
SQLite-хранилище пользовательских образовательных программ,
комментариев к шагам и рейтингов. Все запросы параметризованы.
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

COURSES_DB_PATH = Path(__file__).parent / "spriq_courses.db"


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_courses_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(COURSES_DB_PATH), timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_courses_db() -> None:
    with get_courses_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS custom_courses (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                author TEXT NOT NULL,
                author_user_id INTEGER,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                level TEXT NOT NULL,
                accent TEXT NOT NULL DEFAULT '#0891b2',
                modules_json TEXT NOT NULL,
                keywords_json TEXT NOT NULL DEFAULT '[]',
                learners_count INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS course_comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                course_id TEXT NOT NULL,
                step_id TEXT,
                author TEXT NOT NULL,
                user_id INTEGER,
                text TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (course_id) REFERENCES custom_courses(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_comments_course ON course_comments(course_id);

            CREATE TABLE IF NOT EXISTS course_ratings (
                course_id TEXT NOT NULL,
                user_id INTEGER NOT NULL,
                rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
                updated_at TEXT NOT NULL,
                PRIMARY KEY (course_id, user_id),
                FOREIGN KEY (course_id) REFERENCES custom_courses(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS cloud_map_snapshots (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                version INTEGER NOT NULL,
                built_at TEXT NOT NULL,
                next_rebuild_at TEXT NOT NULL,
                trigger_source TEXT NOT NULL,
                triggered_by TEXT,
                snapshot_json TEXT NOT NULL
            );
            """
        )
        # Мягкая миграция: добавляем колонку keywords_json, если база создана ранее
        cols = {
            str(r["name"])
            for r in conn.execute("PRAGMA table_info(custom_courses)").fetchall()
        }
        if "keywords_json" not in cols:
            conn.execute(
                "ALTER TABLE custom_courses ADD COLUMN keywords_json TEXT NOT NULL DEFAULT '[]'"
            )


def _row_to_course(conn: sqlite3.Connection, row: sqlite3.Row) -> dict[str, Any]:
    cid = str(row["id"])
    r_stats = conn.execute(
        "SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt_r FROM course_ratings WHERE course_id = ?",
        (cid,),
    ).fetchone()
    c_stats = conn.execute(
        "SELECT COUNT(*) AS cnt_c FROM course_comments WHERE course_id = ?",
        (cid,),
    ).fetchone()
    raw_kw = row["keywords_json"] if "keywords_json" in row.keys() else "[]"
    try:
        keywords = json.loads(str(raw_kw or "[]"))
        if not isinstance(keywords, list):
            keywords = []
    except Exception:
        keywords = []
    return {
        "id": cid,
        "title": str(row["title"]),
        "author": str(row["author"]),
        "authorUserId": row["author_user_id"],
        "description": str(row["description"]),
        "category": str(row["category"]),
        "level": str(row["level"]),
        "accent": str(row["accent"]),
        "modules": json.loads(str(row["modules_json"])),
        "keywords": [str(k) for k in keywords if str(k).strip()][:20],
        "learnersCount": int(row["learners_count"]),
        "updatedAt": str(row["updated_at"])[:10],
        "ratingAvg": round(float(r_stats["avg_r"]), 1) if r_stats and r_stats["avg_r"] is not None else None,
        "ratingCount": int(r_stats["cnt_r"]) if r_stats else 0,
        "commentsCount": int(c_stats["cnt_c"]) if c_stats else 0,
        "isServerBacked": True,
    }


def list_courses(search: str | None = None) -> list[dict[str, Any]]:
    with get_courses_conn() as conn:
        if search and search.strip():
            like = f"%{search.strip()}%"
            rows = conn.execute(
                """
                SELECT * FROM custom_courses
                WHERE title LIKE ? OR description LIKE ? OR author LIKE ? OR category LIKE ? OR keywords_json LIKE ?
                ORDER BY updated_at DESC
                LIMIT 100
                """,
                (like, like, like, like, like),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM custom_courses ORDER BY updated_at DESC LIMIT 100"
            ).fetchall()
        return [_row_to_course(conn, r) for r in rows]


def get_demand_map(days: int = 90) -> dict[str, Any]:
    from datetime import timedelta

    cutoff = (datetime.now(timezone.utc) - timedelta(days=max(1, min(days, 365)))).isoformat()
    with get_courses_conn() as conn:
        rows = conn.execute(
            """
            SELECT category, keywords_json, learners_count, updated_at
            FROM custom_courses
            WHERE updated_at >= ?
            """,
            (cutoff,),
        ).fetchall()
    by_category: dict[str, int] = {}
    course_counts: dict[str, int] = {}
    by_keyword: dict[str, int] = {}
    for r in rows:
        cat = str(r["category"])
        learners = max(1, int(r["learners_count"]))
        by_category[cat] = by_category.get(cat, 0) + learners
        course_counts[cat] = course_counts.get(cat, 0) + 1
        try:
            kws = json.loads(str(r["keywords_json"] or "[]"))
        except Exception:
            kws = []
        for kw in kws:
            k = str(kw).strip().lower()
            if k:
                by_keyword[k] = by_keyword.get(k, 0) + learners
    return {
        "days": days,
        "cutoff": cutoff[:10],
        "demandByCategory": by_category,
        "coursesByCategory": course_counts,
        "demandByKeyword": by_keyword,
    }


CLOUD_MAP_INTERVAL_DAYS = 7

# Базовый ориентир спроса для 9 направлений Spriq (дополняется реальными данными курсов за 90 дней).
CLOUD_BASE_DEMAND: dict[str, int] = {
    "Программирование": 6840,
    "Иностранные языки": 4120,
    "Бизнес и финансы": 3480,
    "Математика и наука": 3190,
    "Подготовка к экзаменам": 2890,
    "История и гуманитарные": 1920,
    "Личная эффективность": 1460,
    "Дизайн и творчество": 1180,
    "Медицина и здоровье": 1090,
}


def _build_snapshot_payload(days: int = 90) -> dict[str, Any]:
    demand = get_demand_map(days=days)
    combined: dict[str, int] = {}
    for cat, base in CLOUD_BASE_DEMAND.items():
        combined[cat] = base + int(demand["demandByCategory"].get(cat, 0))
    for cat, val in demand["demandByCategory"].items():
        if cat not in combined:
            combined[cat] = int(val)

    ranked = sorted(combined.items(), key=lambda kv: (-kv[1], kv[0]))
    return {
        "days": days,
        "cutoff": demand["cutoff"],
        "intervalDays": CLOUD_MAP_INTERVAL_DAYS,
        "demandByCategory": demand["demandByCategory"],
        "combinedDemandByCategory": combined,
        "coursesByCategory": demand["coursesByCategory"],
        "demandByKeyword": demand["demandByKeyword"],
        "rankedCategories": [
            {"rank": i + 1, "category": cat, "demand": val}
            for i, (cat, val) in enumerate(ranked)
        ],
    }


def rebuild_cloud_map_snapshot(
    trigger_source: str = "weekly_auto",
    triggered_by: str | None = None,
    days: int = 90,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    nxt = now + timedelta(days=CLOUD_MAP_INTERVAL_DAYS)
    payload = _build_snapshot_payload(days=days)
    payload_json = json.dumps(payload, ensure_ascii=False)

    with get_courses_conn() as conn:
        prev = conn.execute("SELECT version FROM cloud_map_snapshots WHERE id = 1").fetchone()
        version = (int(prev["version"]) + 1) if prev else 1
        conn.execute(
            """
            INSERT INTO cloud_map_snapshots
                (id, version, built_at, next_rebuild_at, trigger_source, triggered_by, snapshot_json)
            VALUES (1, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                version = excluded.version,
                built_at = excluded.built_at,
                next_rebuild_at = excluded.next_rebuild_at,
                trigger_source = excluded.trigger_source,
                triggered_by = excluded.triggered_by,
                snapshot_json = excluded.snapshot_json
            """,
            (version, now.isoformat(), nxt.isoformat(), trigger_source, triggered_by, payload_json),
        )

    return {
        "version": version,
        "builtAt": now.isoformat(),
        "nextRebuildAt": nxt.isoformat(),
        "triggerSource": trigger_source,
        "triggeredBy": triggered_by,
        **payload,
    }


def get_cloud_map_snapshot(days: int = 90) -> dict[str, Any]:
    with get_courses_conn() as conn:
        row = conn.execute("SELECT * FROM cloud_map_snapshots WHERE id = 1").fetchone()

    if row is None:
        return rebuild_cloud_map_snapshot(trigger_source="initial", triggered_by="system", days=days)

    now = datetime.now(timezone.utc)
    try:
        next_dt = datetime.fromisoformat(str(row["next_rebuild_at"]))
        if next_dt.tzinfo is None:
            next_dt = next_dt.replace(tzinfo=timezone.utc)
    except Exception:
        next_dt = now

    if now >= next_dt:
        return rebuild_cloud_map_snapshot(trigger_source="weekly_auto", triggered_by="system", days=days)

    try:
        payload = json.loads(str(row["snapshot_json"]))
    except Exception:
        return rebuild_cloud_map_snapshot(trigger_source="initial", triggered_by="system", days=days)

    return {
        "version": int(row["version"]),
        "builtAt": str(row["built_at"]),
        "nextRebuildAt": str(row["next_rebuild_at"]),
        "triggerSource": str(row["trigger_source"]),
        "triggeredBy": row["triggered_by"],
        **payload,
    }


def upsert_course(course: dict[str, Any], author_user_id: int | None = None) -> dict[str, Any]:
    now = _iso_now()
    modules_json = json.dumps(course["modules"], ensure_ascii=False)
    kws_clean = [str(k).strip()[:32] for k in (course.get("keywords") or []) if str(k).strip()][:20]
    keywords_json = json.dumps(kws_clean, ensure_ascii=False)
    with get_courses_conn() as conn:
        existing = conn.execute(
            "SELECT author_user_id FROM custom_courses WHERE id = ?",
            (course["id"],),
        ).fetchone()
        if existing and existing["author_user_id"] is not None and author_user_id != existing["author_user_id"]:
            raise PermissionError("Редактировать программу может только её автор.")

        conn.execute(
            """
            INSERT INTO custom_courses
                (id, title, author, author_user_id, description, category, level, accent, modules_json, keywords_json, learners_count, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                description = excluded.description,
                category = excluded.category,
                level = excluded.level,
                accent = excluded.accent,
                modules_json = excluded.modules_json,
                keywords_json = excluded.keywords_json,
                updated_at = excluded.updated_at
            """,
            (
                course["id"],
                course["title"][:140],
                course["author"][:60],
                author_user_id,
                course["description"][:1500],
                course["category"][:60],
                course["level"][:32],
                course["accent"][:16],
                modules_json,
                keywords_json,
                int(course.get("learnersCount", 1)),
                now,
            ),
        )
        row = conn.execute(
            "SELECT * FROM custom_courses WHERE id = ?", (course["id"],)
        ).fetchone()
        assert row is not None
        return _row_to_course(conn, row)


def delete_course(course_id: str, requester_user_id: int | None) -> bool:
    with get_courses_conn() as conn:
        row = conn.execute(
            "SELECT author_user_id FROM custom_courses WHERE id = ?", (course_id,)
        ).fetchone()
        if not row:
            return False
        if row["author_user_id"] is not None and row["author_user_id"] != requester_user_id:
            raise PermissionError("Удалить программу может только её автор.")
        conn.execute("DELETE FROM custom_courses WHERE id = ?", (course_id,))
        return True


def list_comments(course_id: str, step_id: str | None = None) -> list[dict[str, Any]]:
    with get_courses_conn() as conn:
        if step_id:
            rows = conn.execute(
                """
                SELECT id, course_id, step_id, author, text, created_at
                FROM course_comments
                WHERE course_id = ? AND step_id = ?
                ORDER BY created_at DESC LIMIT 100
                """,
                (course_id, step_id),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT id, course_id, step_id, author, text, created_at
                FROM course_comments
                WHERE course_id = ?
                ORDER BY created_at DESC LIMIT 100
                """,
                (course_id,),
            ).fetchall()
        return [
            {
                "id": int(r["id"]),
                "courseId": str(r["course_id"]),
                "stepId": r["step_id"],
                "author": str(r["author"]),
                "text": str(r["text"]),
                "createdAt": str(r["created_at"]),
            }
            for r in rows
        ]


def add_comment(
    course_id: str,
    author: str,
    text: str,
    user_id: int | None = None,
    step_id: str | None = None,
) -> dict[str, Any]:
    now = _iso_now()
    with get_courses_conn() as conn:
        exists = conn.execute("SELECT 1 FROM custom_courses WHERE id = ?", (course_id,)).fetchone()
        if not exists:
            raise KeyError("Курс не найден на сервере")
        cur = conn.execute(
            """
            INSERT INTO course_comments (course_id, step_id, author, user_id, text, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (course_id, step_id, author[:60], user_id, text[:1200], now),
        )
        return {
            "id": int(cur.lastrowid),
            "courseId": course_id,
            "stepId": step_id,
            "author": author[:60],
            "text": text[:1200],
            "createdAt": now,
        }


def rate_course(course_id: str, user_id: int, rating: int) -> dict[str, Any]:
    now = _iso_now()
    with get_courses_conn() as conn:
        exists = conn.execute("SELECT 1 FROM custom_courses WHERE id = ?", (course_id,)).fetchone()
        if not exists:
            raise KeyError("Курс не найден на сервере")
        conn.execute(
            """
            INSERT INTO course_ratings (course_id, user_id, rating, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(course_id, user_id) DO UPDATE SET
                rating = excluded.rating,
                updated_at = excluded.updated_at
            """,
            (course_id, user_id, rating, now),
        )
        stats = conn.execute(
            "SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt_r FROM course_ratings WHERE course_id = ?",
            (course_id,),
        ).fetchone()
        return {
            "ratingAvg": round(float(stats["avg_r"]), 1) if stats and stats["avg_r"] is not None else rating,
            "ratingCount": int(stats["cnt_r"]) if stats else 1,
        }
