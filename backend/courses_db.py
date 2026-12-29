"""
SQLite-хранилище пользовательских образовательных программ (Stepik-формат),
комментариев к шагам и рейтингов. Все запросы параметризованы.
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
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
            """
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
                WHERE title LIKE ? OR description LIKE ? OR author LIKE ? OR category LIKE ?
                ORDER BY updated_at DESC
                LIMIT 100
                """,
                (like, like, like, like),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM custom_courses ORDER BY updated_at DESC LIMIT 100"
            ).fetchall()
        return [_row_to_course(conn, r) for r in rows]


def upsert_course(course: dict[str, Any], author_user_id: int | None = None) -> dict[str, Any]:
    now = _iso_now()
    modules_json = json.dumps(course["modules"], ensure_ascii=False)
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
                (id, title, author, author_user_id, description, category, level, accent, modules_json, learners_count, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                description = excluded.description,
                category = excluded.category,
                level = excluded.level,
                accent = excluded.accent,
                modules_json = excluded.modules_json,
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
