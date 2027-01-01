"""SQLite authoring repository. Private working copies and public snapshots.

All changes are atomic, revision-checked, owner-only. Existing public rows
migrate in place; anonymous legacy ownership is never granted to a later user.
"""
from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

from course_validation import CourseValidationError, validate_course, ID_RE, ASSET_RE

COURSES_DB_PATH = Path(__file__).parent / "spriq_courses.db"
HISTORY_LIMIT = 50
# Built-in IDs are stable route identities, not claimable community program IDs.
BUILT_IN_COURSE_IDS = frozenset({
    'cc_finance_life', 'cc_history_20', 'cc_js_lab', 'cc_sql_dwh', 'cc_eng_sprint_a2',
    'cc_exam_strategy', 'cc_design_ui', 'cc_productivity_focus', 'cc_health_sleep',
    'cc_history_world', 'cc_law_basics', 'cc_math_prob',
})
CLOUD_MAP_INTERVAL_DAYS = 7


class CourseConflict(ValueError):
    def __init__(self, current_revision: int, code: str = "revision_conflict"):
        self.current_revision = current_revision
        self.code = code
        super().__init__("Программа изменилась в другом сеансе. Загрузите текущую версию.")


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def _load(raw: Any, default: Any) -> Any:
    try:
        value = json.loads(raw)
        return value if type(value) is type(default) else default
    except (ValueError, TypeError):
        return default


@contextmanager
def get_courses_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(COURSES_DB_PATH), timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _content_from_row(row: sqlite3.Row) -> dict[str, Any]:
    meta = _load(row["metadata_json"], {})
    result = {
        "id": str(row["id"]), "title": str(row["title"]), "description": str(row["description"]),
        "category": str(row["category"]), "level": str(row["level"]), "accent": str(row["accent"]),
        "modules": _load(row["modules_json"], []), "keywords": _load(row["keywords_json"], []),
    }
    for key in ("objectives", "prerequisites", "audience", "estimatedMinutes"):
        if key in meta:
            result[key] = meta[key]
    return result


def _snapshot_from_row(row: sqlite3.Row) -> dict[str, Any]:
    return {**_content_from_row(row), "author": str(row["author"])}


def _history(conn: sqlite3.Connection, row: sqlite3.Row, action: str) -> None:
    conn.execute(
        """INSERT OR IGNORE INTO course_versions
        (course_id, revision, created_at, action, status, visibility, content_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (row["id"], row["revision"], row["updated_at"], action, row["status"], row["visibility"],
         _json(_snapshot_from_row(row))),
    )
    # Keep a bounded, owner-only audit history; independent public snapshot is never pruned.
    conn.execute(
        """DELETE FROM course_versions WHERE course_id = ? AND revision NOT IN
           (SELECT revision FROM course_versions WHERE course_id = ? ORDER BY revision DESC LIMIT ?)""",
        (row["id"], row["id"], HISTORY_LIMIT),
    )


def init_courses_db() -> None:
    with get_courses_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS custom_courses (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL,
                author_user_id INTEGER, description TEXT NOT NULL, category TEXT NOT NULL,
                level TEXT NOT NULL, accent TEXT NOT NULL DEFAULT '#0891b2',
                modules_json TEXT NOT NULL, keywords_json TEXT NOT NULL DEFAULT '[]',
                learners_count INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL,
                metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT,
                status TEXT NOT NULL DEFAULT 'published', visibility TEXT NOT NULL DEFAULT 'public',
                revision INTEGER NOT NULL DEFAULT 1, published_snapshot_json TEXT,
                published_revision INTEGER, published_at TEXT, published_visibility TEXT
            );
            CREATE TABLE IF NOT EXISTS course_comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT, course_id TEXT NOT NULL, step_id TEXT,
                author TEXT NOT NULL, user_id INTEGER, text TEXT NOT NULL, created_at TEXT NOT NULL,
                FOREIGN KEY (course_id) REFERENCES custom_courses(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_comments_course ON course_comments(course_id);
            CREATE TABLE IF NOT EXISTS course_ratings (
                course_id TEXT NOT NULL, user_id INTEGER NOT NULL,
                rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5), updated_at TEXT NOT NULL,
                PRIMARY KEY (course_id, user_id),
                FOREIGN KEY (course_id) REFERENCES custom_courses(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS cloud_map_snapshots (
                id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL,
                built_at TEXT NOT NULL, next_rebuild_at TEXT NOT NULL, trigger_source TEXT NOT NULL,
                triggered_by TEXT, snapshot_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS course_versions (
                course_id TEXT NOT NULL, revision INTEGER NOT NULL, created_at TEXT NOT NULL,
                action TEXT NOT NULL, status TEXT NOT NULL, visibility TEXT NOT NULL,
                content_json TEXT NOT NULL, PRIMARY KEY (course_id, revision),
                FOREIGN KEY (course_id) REFERENCES custom_courses(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS course_deleted_ids (
                id TEXT PRIMARY KEY, deleted_at TEXT NOT NULL
            );
            """
        )
        conn.execute("BEGIN IMMEDIATE")
        cols = {str(r["name"]) for r in conn.execute("PRAGMA table_info(custom_courses)")}
        additions = {
            "keywords_json": "TEXT NOT NULL DEFAULT '[]'",
            "metadata_json": "TEXT NOT NULL DEFAULT '{}'",
            "created_at": "TEXT", "status": "TEXT NOT NULL DEFAULT 'published'",
            "visibility": "TEXT NOT NULL DEFAULT 'public'", "revision": "INTEGER NOT NULL DEFAULT 1",
            "published_snapshot_json": "TEXT", "published_revision": "INTEGER",
            "published_at": "TEXT", "published_visibility": "TEXT",
        }
        for name, spec in additions.items():
            if name not in cols:
                conn.execute(f"ALTER TABLE custom_courses ADD COLUMN {name} {spec}")
        conn.execute("UPDATE custom_courses SET created_at=updated_at WHERE created_at IS NULL")
        migrated = False
        for row in conn.execute("""SELECT * FROM custom_courses
            WHERE status='published' AND visibility='public' AND published_snapshot_json IS NULL""").fetchall():
            conn.execute("""UPDATE custom_courses SET published_snapshot_json=?, published_revision=revision,
                         published_at=updated_at, published_visibility='public' WHERE id=?""",
                         (_json(_snapshot_from_row(row)), row["id"]))
            _history(conn, row, "legacy_import")
            migrated = True
        conn.execute("CREATE INDEX IF NOT EXISTS idx_courses_owner ON custom_courses(author_user_id, updated_at)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_courses_public ON custom_courses(published_visibility, published_at)")
        if migrated or "published_snapshot_json" not in cols:
            _invalidate_cloud(conn)


def _owner(row: sqlite3.Row, user_id: int | None) -> bool:
    return user_id is not None and row["author_user_id"] is not None and row["author_user_id"] == user_id


def _public_content(row: sqlite3.Row) -> dict[str, Any] | None:
    if str(row["id"]) in BUILT_IN_COURSE_IDS or row["published_visibility"] != "public" or row["published_snapshot_json"] is None:
        return None
    content = _load(row["published_snapshot_json"], {})
    return content if content else None


def _steps(content: dict[str, Any]):
    modules = content.get("modules", [])
    if not isinstance(modules, list):
        return
    for module in modules:
        if isinstance(module, dict) and isinstance(module.get("steps"), list):
            yield from (step for step in module["steps"] if isinstance(step, dict))


def _published_steps(content: dict[str, Any]) -> set[str]:
    return {s["id"] for s in _steps(content) if isinstance(s.get("id"), str)}


def _row(conn: sqlite3.Connection, course_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM custom_courses WHERE id=?", (course_id,)).fetchone()
    if row is None:
        raise KeyError("Программа не найдена.")
    return row


def _owned_row(conn: sqlite3.Connection, course_id: str, user_id: int | None) -> sqlite3.Row:
    row = _row(conn, course_id)
    if not _owner(row, user_id):
        raise PermissionError("Изменить программу может только её владелец.")
    return row


def _stats(conn: sqlite3.Connection, cid: str, visible_steps: set[str] | None = None) -> dict[str, Any]:
    r = conn.execute("SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt_r FROM course_ratings WHERE course_id=?", (cid,)).fetchone()
    if visible_steps is None:
        count = conn.execute("SELECT COUNT(*) FROM course_comments WHERE course_id=?", (cid,)).fetchone()[0]
    else:
        # Count only comments belonging to still-published steps (or the course itself).
        count = sum(int(x["n"]) for x in conn.execute(
            "SELECT step_id, COUNT(*) AS n FROM course_comments WHERE course_id=? GROUP BY step_id", (cid,))
            if x["step_id"] is None or x["step_id"] in visible_steps)
    return {"ratingAvg": round(float(r["avg_r"]), 1) if r["avg_r"] is not None else None,
            "ratingCount": int(r["cnt_r"]), "commentsCount": count}


def _row_to_course(conn: sqlite3.Connection, row: sqlite3.Row, *, public_only: bool = False) -> dict[str, Any]:
    if public_only:
        content = _public_content(row)
        if content is None:
            raise KeyError("Программа не найдена.")
        rev = int(row["published_revision"])
        updated = str(row["published_at"])
        status, visibility = "published", "public"
        stats = _stats(conn, str(row["id"]), _published_steps(content))
    else:
        content = _snapshot_from_row(row)
        rev, updated = int(row["revision"]), str(row["updated_at"])
        status, visibility = str(row["status"]), str(row["visibility"])
        stats = _stats(conn, str(row["id"]))
    return {**content, **stats,
            "authorUserId": row["author_user_id"], "learnersCount": int(row["learners_count"]),
            "createdAt": str(row["published_at"] if public_only else row["created_at"]), "updatedAt": updated[:10],
            "status": status, "visibility": visibility, "revision": rev,
            "publishedRevision": row["published_revision"], "publishedAt": row["published_at"], "publishedVisibility": row["published_visibility"],
            "hasPublishedVersion": row["published_snapshot_json"] is not None,
            "isServerBacked": True, "isUserCreated": True}


def list_courses(search: str | None = None, viewer_user_id: int | None = None,
                 scope: str = "public") -> list[dict[str, Any]]:
    if scope not in {"public", "mine", "accessible"}:
        raise CourseValidationError("scope", "Неизвестный режим выборки.")
    if scope == "mine" and viewer_user_id is None:
        raise PermissionError("Требуется вход в аккаунт.")
    query = search.strip().casefold() if search else ""
    if len(query) > 160:
        raise CourseValidationError("q", "Поиск: не более 160 символов.")
    with get_courses_conn() as conn:
        if scope == "mine":
            rows = conn.execute("SELECT * FROM custom_courses WHERE author_user_id=? ORDER BY updated_at DESC,id", (viewer_user_id,))
        elif scope == "accessible" and viewer_user_id is not None:
            rows = conn.execute("""SELECT * FROM custom_courses WHERE author_user_id=? OR
                (published_visibility='public' AND published_snapshot_json IS NOT NULL)
                ORDER BY CASE WHEN author_user_id=? THEN updated_at ELSE published_at END DESC,id""",
                (viewer_user_id, viewer_user_id))
        else:
            rows = conn.execute("""SELECT * FROM custom_courses
                WHERE published_visibility='public' AND published_snapshot_json IS NOT NULL
                ORDER BY published_at DESC,id""")
        result = []
        for row in rows:
            own = scope != "public" and _owner(row, viewer_user_id)
            content = _snapshot_from_row(row) if own else _public_content(row)
            if content is None:
                continue
            if query:
                corpus = " ".join(str(content.get(key, "")) for key in ("title", "description", "author", "category", "keywords"))
                if query not in corpus.casefold():
                    continue
            result.append(_row_to_course(conn, row, public_only=not own))
            if len(result) >= 100:
                break
        return result


def get_course(course_id: str, viewer_user_id: int | None = None) -> dict[str, Any]:
    with get_courses_conn() as conn:
        row = _row(conn, course_id)
        return _row_to_course(conn, row, public_only=not _owner(row, viewer_user_id))


def is_course_owner(course_id: str, user_id: int | None) -> bool:
    if user_id is None:
        return False
    with get_courses_conn() as conn:
        row = conn.execute("SELECT author_user_id FROM custom_courses WHERE id=?", (course_id,)).fetchone()
        return row is not None and _owner(row, user_id)


def retired_course_ids(ids: set[str]) -> set[str]:
    """Only explicit permanent course deletions create retirement tombstones."""
    if not ids:
        return set()
    with get_courses_conn() as conn:
        return {r[0] for r in conn.execute(
            "SELECT id FROM course_deleted_ids WHERE id IN (" + ",".join("?" for _ in ids) + ")",
            tuple(ids),
        )}


def can_view_course_asset(course_id: str, asset_url: str, user_id: int | None) -> bool:
    if not ASSET_RE.fullmatch(asset_url):
        return False
    with get_courses_conn() as conn:
        row = conn.execute("SELECT * FROM custom_courses WHERE id=?", (course_id,)).fetchone()
        if row is None:
            return False
        if _owner(row, user_id):
            return True
        content = _public_content(row)
        if content is None:
            return False
        return any(s.get(key) == asset_url for s in _steps(content) for key in ("mediaUrl", "resourceUrl"))


def _revision(value: Any, current: int) -> None:
    if value is not None and (type(value) is not int or not 0 <= value <= 9007199254740991):
        raise CourseValidationError("expectedRevision", "Ожидается целое неотрицательное число.")
    if (current == 0 and value not in (0, None)) or (current != 0 and value != current):
        raise CourseConflict(current)


def _asset_check(course_id: str, url: str) -> bool:
    from course_assets import asset_belongs_to_course
    return asset_belongs_to_course(course_id, url)


def _write_draft(conn: sqlite3.Connection, content: dict[str, Any], author: str, owner: int,
                 previous: sqlite3.Row | None, action: str) -> sqlite3.Row:
    now = _iso_now()
    meta = {k: content[k] for k in ("objectives", "prerequisites", "audience", "estimatedMinutes") if k in content}
    values = (content["title"], author, content["description"], content["category"], content["level"],
              content["accent"], _json(content["modules"]), _json(content["keywords"]), _json(meta))
    if previous is None:
        conn.execute("""INSERT INTO custom_courses
            (id, author_user_id, title, author, description, category, level, accent, modules_json,
             keywords_json, metadata_json, learners_count, updated_at, created_at, status, visibility, revision)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'draft', 'private', 1)""",
            (content["id"], owner, *values, now, now))
    else:
        conn.execute("""UPDATE custom_courses SET title=?,author=?,description=?,category=?,level=?,
            accent=?,modules_json=?,keywords_json=?,metadata_json=?,updated_at=?,status='draft',
            visibility='private',revision=revision+1 WHERE id=? AND author_user_id=? AND revision=?""",
            (*values, now, content["id"], owner, previous["revision"]))
    row = _row(conn, content["id"])
    _history(conn, row, action)
    return row


def upsert_course(course: dict[str, Any], author_user_id: int | None = None,
                  expected_revision: int | None = None, author: str | None = None) -> dict[str, Any]:
    if author_user_id is None:
        raise PermissionError("Требуется вход в аккаунт.")
    content = validate_course(course)
    expected = course.get("expectedRevision", expected_revision)
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        previous = conn.execute("SELECT * FROM custom_courses WHERE id=?", (content["id"],)).fetchone()
        if previous is None and content["id"] in BUILT_IN_COURSE_IDS:
            raise CourseValidationError("course.id", "Идентификатор встроенного курса зарезервирован. Создайте отдельную копию.")
        if previous is not None and not _owner(previous, author_user_id):
            raise PermissionError("Изменить программу может только её владелец.")
        if previous is None and conn.execute("SELECT 1 FROM course_deleted_ids WHERE id=?", (content["id"],)).fetchone():
            raise CourseConflict(0, "id_retired")
        _revision(expected, int(previous["revision"]) if previous else 0)
        content = validate_course(content, asset_check=_asset_check)
        name = str(author if author is not None else course.get("author", "Автор"))[:60]
        row = _write_draft(conn, content, name, author_user_id, previous, "save" if previous else "create")
        return _row_to_course(conn, row)


def publish_course(course_id: str, requester_user_id: int, expected_revision: int,
                   visibility: str = "public") -> dict[str, Any]:
    if course_id in BUILT_IN_COURSE_IDS:
        raise CourseValidationError("course.id", "Встроенные курсы нельзя публиковать как программу сообщества. Создайте копию.")
    if visibility not in {"public", "private"}:
        raise CourseValidationError("visibility", "Допустимы public или private.")
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        old = _owned_row(conn, course_id, requester_user_id)
        _revision(expected_revision, int(old["revision"]))
        clean = validate_course(_content_from_row(old), publish=True, asset_check=_asset_check)
        now = _iso_now()
        rev = int(old["revision"]) + 1
        snapshot = {**clean, "author": str(old["author"])}
        conn.execute("""UPDATE custom_courses SET status='published',visibility=?,revision=?,
            updated_at=?,published_snapshot_json=?,published_revision=?,published_at=?,published_visibility=?
            WHERE id=? AND author_user_id=? AND revision=?""",
            (visibility, rev, now, _json(snapshot), rev, now, visibility, course_id, requester_user_id, old["revision"]))
        row = _row(conn, course_id)
        _history(conn, row, "publish")
        _invalidate_cloud(conn)
        return _row_to_course(conn, row)


def withdraw_course(course_id: str, requester_user_id: int, expected_revision: int) -> dict[str, Any]:
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        old = _owned_row(conn, course_id, requester_user_id)
        _revision(expected_revision, int(old["revision"]))
        conn.execute("""UPDATE custom_courses SET status='draft',visibility='private',revision=revision+1,
            updated_at=?,published_snapshot_json=NULL,published_revision=NULL,published_at=NULL,published_visibility=NULL
            WHERE id=? AND author_user_id=? AND revision=?""",
            (_iso_now(), course_id, requester_user_id, old["revision"]))
        row = _row(conn, course_id)
        _history(conn, row, "withdraw")
        _invalidate_cloud(conn)
        return _row_to_course(conn, row)


def list_course_history(course_id: str, requester_user_id: int) -> list[dict[str, Any]]:
    with get_courses_conn() as conn:
        _owned_row(conn, course_id, requester_user_id)
        return [{"revision": int(r["revision"]), "createdAt": r["created_at"], "action": r["action"],
                 "status": r["status"], "visibility": r["visibility"],
                 "title": _load(r["content_json"], {}).get("title", "")}
                for r in conn.execute("SELECT * FROM course_versions WHERE course_id=? ORDER BY revision DESC", (course_id,))]


def rollback_course(course_id: str, requester_user_id: int, expected_revision: int,
                    target_revision: int) -> dict[str, Any]:
    if type(target_revision) is not int or not 1 <= target_revision <= 9007199254740991:
        raise CourseValidationError("targetRevision", "Некорректный номер версии.")
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        old = _owned_row(conn, course_id, requester_user_id)
        _revision(expected_revision, int(old["revision"]))
        history = conn.execute("SELECT content_json FROM course_versions WHERE course_id=? AND revision=?",
                               (course_id, target_revision)).fetchone()
        if history is None:
            raise KeyError("Версия не найдена.")
        content = validate_course(_load(history["content_json"], {}), asset_check=_asset_check)
        row = _write_draft(conn, content, str(old["author"]), requester_user_id, old, "rollback")
        return _row_to_course(conn, row)


def delete_course(course_id: str, requester_user_id: int | None, expected_revision: int | None = None) -> bool:
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM custom_courses WHERE id=?", (course_id,)).fetchone()
        if row is None:
            return False
        if not _owner(row, requester_user_id):
            raise PermissionError("Удалить программу может только её владелец.")
        _revision(expected_revision, int(row["revision"]))
        # An attachment may still exist in its independent store. Never reassign
        # a deleted ID to a different owner (or a new progress/history namespace).
        conn.execute("INSERT INTO course_deleted_ids(id,deleted_at) VALUES (?,?)", (course_id, _iso_now()))
        conn.execute("DELETE FROM custom_courses WHERE id=? AND author_user_id=? AND revision=?",
                     (course_id, requester_user_id, row["revision"]))
        _invalidate_cloud(conn)
        return True


def list_comments(course_id: str, step_id: str | None = None,
                  viewer_user_id: int | None = None) -> list[dict[str, Any]]:
    with get_courses_conn() as conn:
        row = _row(conn, course_id)
        own = _owner(row, viewer_user_id)
        public = _public_content(row)
        if not own and public is None:
            raise KeyError("Программа не найдена.")
        visible = None if own else _published_steps(public)
        if step_id is not None and visible is not None and step_id not in visible:
            raise KeyError("Шаг не найден.")
        where = "course_id=?"; args: tuple = (course_id,)
        if step_id is not None:
            where += " AND step_id=?"; args += (step_id,)
        rows = conn.execute(f"""SELECT id,course_id,step_id,author,text,created_at FROM course_comments
                                WHERE {where} ORDER BY created_at DESC,id DESC""", args)
        result = []
        for r in rows:
            if visible is not None and r["step_id"] is not None and r["step_id"] not in visible:
                continue
            result.append({"id": int(r["id"]), "courseId": str(r["course_id"]), "stepId": r["step_id"],
                           "author": str(r["author"]), "text": str(r["text"]), "createdAt": str(r["created_at"])})
            if len(result) >= 100:
                break
        return result


def add_comment(course_id: str, author: str, text: str, user_id: int | None = None,
                step_id: str | None = None) -> dict[str, Any]:
    if user_id is None:
        raise PermissionError("Требуется вход в аккаунт.")
    if type(text) is not str or not 2 <= len(text.strip()) <= 1200:
        raise CourseValidationError("text", "Комментарий: 2–1200 символов.")
    text = text.strip()
    if step_id is not None and (type(step_id) is not str or not ID_RE.fullmatch(step_id)):
        raise CourseValidationError("stepId", "Недопустимый ID шага.")
    now = _iso_now()
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = _row(conn, course_id)
        public = _public_content(row)
        if public is None:
            raise KeyError("Программа не опубликована.")
        if step_id is not None and step_id not in _published_steps(public):
            raise KeyError("Шаг не опубликован.")
        cur = conn.execute("""INSERT INTO course_comments(course_id,step_id,author,user_id,text,created_at)
                             VALUES (?,?,?,?,?,?)""", (course_id, step_id, author[:60], user_id, text, now))
        return {"id": int(cur.lastrowid), "courseId": course_id, "stepId": step_id,
                "author": author[:60], "text": text, "createdAt": now}


def rate_course(course_id: str, user_id: int, rating: int) -> dict[str, Any]:
    if type(rating) is not int or not 1 <= rating <= 5:
        raise CourseValidationError("rating", "Укажите целую оценку от 1 до 5.")
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = _row(conn, course_id)
        if _public_content(row) is None:
            raise KeyError("Программа не опубликована.")
        if _owner(row, user_id):
            raise PermissionError("Оценивать собственную программу нельзя.")
        conn.execute("""INSERT INTO course_ratings(course_id,user_id,rating,updated_at) VALUES (?,?,?,?)
            ON CONFLICT(course_id,user_id) DO UPDATE SET rating=excluded.rating,updated_at=excluded.updated_at""",
            (course_id, user_id, rating, _iso_now()))
        stats = _stats(conn, course_id)
        return {"ratingAvg": stats["ratingAvg"], "ratingCount": stats["ratingCount"]}


# The reference baseline is retained for compatibility; actual demand uses ONLY
# the published snapshot, not owner-edited titles, tags or updated timestamps.
CLOUD_BASE_DEMAND = {
    "Программирование": 6840, "Иностранные языки": 4120, "Бизнес и финансы": 3480,
    "Математика и наука": 3190, "Подготовка к экзаменам": 2890, "История и гуманитарные": 1920,
    "Личная эффективность": 1460, "Дизайн и творчество": 1180, "Медицина и здоровье": 1090,
}


def _invalidate_cloud(conn: sqlite3.Connection) -> None:
    conn.execute("UPDATE cloud_map_snapshots SET next_rebuild_at=? WHERE id=1", ("1970-01-01T00:00:00+00:00",))


def _demand(conn: sqlite3.Connection, days: int) -> dict[str, Any]:
    days = max(1, min(days, 365))
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    by_category: dict[str, int] = {}
    course_counts: dict[str, int] = {}
    by_keyword: dict[str, int] = {}
    rows = conn.execute("""SELECT * FROM custom_courses WHERE published_visibility='public'
                           AND published_snapshot_json IS NOT NULL AND published_at>=?""", (cutoff,))
    for row in rows:
        snapshot = _public_content(row)
        if snapshot is None:
            continue
        category = str(snapshot.get("category", "Другое"))
        learners = max(1, int(row["learners_count"]))
        by_category[category] = by_category.get(category, 0) + learners
        course_counts[category] = course_counts.get(category, 0) + 1
        for keyword in snapshot.get("keywords", []):
            value = str(keyword).strip().lower()
            if value:
                by_keyword[value] = by_keyword.get(value, 0) + learners
    return {"days": days, "cutoff": cutoff[:10], "demandByCategory": by_category,
            "coursesByCategory": course_counts, "demandByKeyword": by_keyword}


def get_demand_map(days: int = 90) -> dict[str, Any]:
    with get_courses_conn() as conn:
        return _demand(conn, days)


def _build_snapshot_payload(conn: sqlite3.Connection, days: int) -> dict[str, Any]:
    demand = _demand(conn, days)
    combined = dict(CLOUD_BASE_DEMAND)
    for category, value in demand["demandByCategory"].items():
        combined[category] = combined.get(category, 0) + value
    ranked = sorted(combined.items(), key=lambda kv: (-kv[1], kv[0]))
    return {**demand, "intervalDays": CLOUD_MAP_INTERVAL_DAYS, "combinedDemandByCategory": combined,
            "rankedCategories": [{"rank": i+1, "category": c, "demand": v} for i,(c,v) in enumerate(ranked)]}


def _rebuild_snapshot(conn: sqlite3.Connection, trigger_source: str, triggered_by: str | None,
                      days: int) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    next_dt = now + timedelta(days=CLOUD_MAP_INTERVAL_DAYS)
    payload = _build_snapshot_payload(conn, days)
    previous = conn.execute("SELECT version FROM cloud_map_snapshots WHERE id=1").fetchone()
    version = int(previous["version"])+1 if previous else 1
    conn.execute("""INSERT INTO cloud_map_snapshots(id,version,built_at,next_rebuild_at,trigger_source,triggered_by,snapshot_json)
        VALUES (1,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,built_at=excluded.built_at,
        next_rebuild_at=excluded.next_rebuild_at,trigger_source=excluded.trigger_source,
        triggered_by=excluded.triggered_by,snapshot_json=excluded.snapshot_json""",
        (version, now.isoformat(), next_dt.isoformat(), trigger_source, triggered_by, _json(payload)))
    return {"version": version, "builtAt": now.isoformat(), "nextRebuildAt": next_dt.isoformat(),
            "triggerSource": trigger_source, "triggeredBy": triggered_by, **payload}


def rebuild_cloud_map_snapshot(trigger_source: str = "weekly_auto", triggered_by: str | None = None,
                               days: int = 90) -> dict[str, Any]:
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        return _rebuild_snapshot(conn, trigger_source, triggered_by, days)


def get_cloud_map_snapshot(days: int = 90) -> dict[str, Any]:
    # The cache and its invalidation share a single transaction with publications;
    # a concurrent rebuild cannot restore keywords withdrawn during the rebuild.
    with get_courses_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM cloud_map_snapshots WHERE id=1").fetchone()
        if row is None:
            return _rebuild_snapshot(conn, "initial", "system", days)
        payload = _load(row["snapshot_json"], {})
        try:
            next_dt = datetime.fromisoformat(str(row["next_rebuild_at"]))
            if next_dt.tzinfo is None:
                next_dt = next_dt.replace(tzinfo=timezone.utc)
        except ValueError:
            next_dt = datetime.now(timezone.utc)
        if (datetime.now(timezone.utc) >= next_dt or not payload
                or payload.get("days") != max(1, min(days, 365))):
            return _rebuild_snapshot(conn, "weekly_auto", "system", days)
        return {"version": int(row["version"]), "builtAt": str(row["built_at"]),
                "nextRebuildAt": str(row["next_rebuild_at"]), "triggerSource": str(row["trigger_source"]),
                "triggeredBy": row["triggered_by"], **payload}
