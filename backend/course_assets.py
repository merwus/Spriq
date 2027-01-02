"""Course media assets: bounded local uploads and snapshot-aware authorization."""
from __future__ import annotations

import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator
from uuid import uuid4

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse

from auth import check_rate_limit, get_optional_user, require_current_user
import courses_db
from speech_routes import check_origin
from storage_paths import DATA_DIR, course_asset_directory

router = APIRouter()
ASSET_DB_PATH = DATA_DIR / "spriq_assets.db"
ASSET_ROOT = course_asset_directory()
MAX_ASSET_BYTES = 25 * 1024 * 1024
MAX_OWNER_BYTES = 250 * 1024 * 1024
MAX_OWNER_FILES = 100
COURSE_ID = re.compile(r"^[A-Za-z0-9_-]{1,120}$")
ASSET_ID = re.compile(r"^[0-9a-f]{32}$")
MIME = {".pdf": "application/pdf", ".txt": "text/plain", ".md": "text/markdown",
        ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
        ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".mp4": "video/mp4",
        ".webm": "video/webm"}
ASSET_HEADERS = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
                 "Content-Security-Policy": "default-src 'none'; sandbox", "X-Frame-Options": "DENY"}


@contextmanager
def asset_connection() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(ASSET_DB_PATH), timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("""CREATE TABLE IF NOT EXISTS course_assets(
            id TEXT PRIMARY KEY, course_id TEXT NOT NULL, owner_id INTEGER NOT NULL,
            name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL
        )""")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_course_assets_owner ON course_assets(owner_id, course_id)")
        conn.commit()
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def asset_url(asset_id: str) -> str:
    return "/api/course-assets/" + asset_id



def asset_belongs_to_course(course_id: str, url: str) -> bool:
    """Validate an exact reference before storing or publishing course content."""
    prefix = "/api/course-assets/"
    if not url.startswith(prefix) or not ASSET_ID.fullmatch(url[len(prefix):]):
        return False
    asset_id = url[len(prefix):]
    with asset_connection() as conn:
        row = conn.execute("SELECT id FROM course_assets WHERE id=? AND course_id=?", (asset_id, course_id)).fetchone()
    return bool(row and (ASSET_ROOT / asset_id).is_file())

def validate_course_id(course_id: str) -> str:
    if not COURSE_ID.fullmatch(course_id):
        raise HTTPException(422, "Некорректный идентификатор курса.")
    return course_id


def safe_filename(value: str | None) -> str:
    name = (value or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
    if not name or Path(name).suffix.lower() not in MIME:
        raise HTTPException(415, "Допустимы PDF, TXT, MD, JPG, PNG, WebP, MP3, WAV, OGG, MP4 и WebM.")
    if len(name) > 160:
        ext = Path(name).suffix.lower()
        name = name[: 160 - len(ext)] + ext
    return name


def verified_mime(name: str, data: bytes, declared: str | None = None) -> str:
    ext = Path(name).suffix.lower()
    mime = MIME[ext]
    if ext in {".txt", ".md"}:
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise HTTPException(415, "Текстовый файл должен быть в UTF-8.") from exc
        valid = bool(text.strip()) and "\x00" not in text
    elif ext == ".pdf":
        valid = data.startswith(b"%PDF-")
    elif ext == ".png":
        valid = data.startswith(b"\x89PNG\r\n\x1a\n")
    elif ext in {".jpg", ".jpeg"}:
        valid = data.startswith(b"\xff\xd8\xff")
    elif ext == ".webp":
        valid = data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    elif ext == ".wav":
        valid = data.startswith(b"RIFF") and data[8:12] == b"WAVE"
    elif ext == ".mp3":
        valid = data.startswith(b"ID3") or (len(data) > 3 and data[0] == 0xFF and data[1] & 0xE0 == 0xE0)
    elif ext == ".ogg":
        valid = data.startswith(b"OggS")
    elif ext == ".mp4":
        valid = len(data) >= 12 and data[4:8] == b"ftyp"
        if declared == "audio/mp4":
            mime = "audio/mp4"
    elif ext == ".webm":
        valid = data.startswith(b"\x1a\x45\xdf\xa3")
        if declared == "audio/webm":
            mime = "audio/webm"
    else:
        valid = False
    if not valid:
        raise HTTPException(415, "Содержимое файла не соответствует заявленному безопасному формату.")
    return mime


def public_metadata(row: sqlite3.Row) -> dict:
    return {"id": row["id"], "courseId": row["course_id"], "url": asset_url(row["id"]),
            "name": row["name"], "mimeType": row["mime"], "size": row["size"], "createdAt": row["created_at"]}


def _reclaim_retired(conn: sqlite3.Connection, owner_id: int, candidates: set[str]) -> bool:
    # A missing course alone is not permission to erase a file. Require an
    # explicit retirement tombstone; withdrawn/private/history versions are safe.
    retired = courses_db.retired_course_ids(candidates)
    if not retired:
        return True
    complete = True
    rows = conn.execute("SELECT id,course_id FROM course_assets WHERE owner_id=?", (owner_id,)).fetchall()
    for row in rows:
        if row["course_id"] not in retired or not ASSET_ID.fullmatch(row["id"]):
            continue
        try:
            (ASSET_ROOT / row["id"]).unlink(missing_ok=True)
        except OSError:
            complete = False
            continue
        conn.execute("DELETE FROM course_assets WHERE id=? AND owner_id=?", (row["id"], owner_id))
    return complete


def purge_deleted_course_assets(course_id: str, owner_id: int) -> bool:
    """Reclaim only a user's files for a permanently and explicitly deleted course."""
    try:
        with asset_connection() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return _reclaim_retired(conn, owner_id, {course_id})
    except (OSError, sqlite3.Error):
        # The course deletion is committed. A later quota check retries the
        # orphan cleanup rather than representing files as removed prematurely.
        return False


@router.post("/api/course-assets", status_code=201)
async def upload_asset(request: Request, course_id: str = Form(...), file: UploadFile = File(...)) -> dict:
    check_origin(request)
    user = require_current_user(request)
    validate_course_id(course_id)
    if not courses_db.is_course_owner(course_id, int(user["id"])):
        raise HTTPException(404, "Сначала сохраните свой черновик на сервере.")
    check_rate_limit(request, "course_asset_upload", limit=20, window_seconds=300)
    name = safe_filename(file.filename)
    declared = file.content_type
    try:
        raw = await file.read(MAX_ASSET_BYTES + 1)
    finally:
        await file.close()
    if not raw:
        raise HTTPException(422, "Файл пуст.")
    if len(raw) > MAX_ASSET_BYTES:
        raise HTTPException(413, "Файл превышает лимит 25 МБ.")
    mime = verified_mime(name, raw, declared)
    asset_id = uuid4().hex
    ASSET_ROOT.mkdir(parents=True, exist_ok=True)
    file_path = ASSET_ROOT / asset_id
    created = datetime.now(timezone.utc).isoformat()
    created_file = False
    try:
        with asset_connection() as conn:
            conn.execute("BEGIN IMMEDIATE")
            # A course could have been permanently deleted while the upload
            # was being read. Recheck ownership under the asset write lock.
            if not courses_db.is_course_owner(course_id, int(user["id"])):
                raise HTTPException(404, "Курс не найден.")
            quota_query = "SELECT COUNT(*) AS n, COALESCE(SUM(size),0) AS bytes FROM course_assets WHERE owner_id=?"
            quota = conn.execute(quota_query, (user["id"],)).fetchone()
            if int(quota["n"]) >= MAX_OWNER_FILES or int(quota["bytes"]) + len(raw) > MAX_OWNER_BYTES:
                candidates = {r[0] for r in conn.execute("SELECT DISTINCT course_id FROM course_assets WHERE owner_id=?", (user["id"],))}
                _reclaim_retired(conn, user["id"], candidates)
                quota = conn.execute(quota_query, (user["id"],)).fetchone()
                if int(quota["n"]) >= MAX_OWNER_FILES or int(quota["bytes"]) + len(raw) > MAX_OWNER_BYTES:
                    # Retain successful reclamation even if this particular
                    # new file remains too large; no file for this upload exists.
                    conn.commit()
                    raise HTTPException(413, "Лимит хранения файлов аккаунта: 100 файлов или 250 МБ.")
            with file_path.open("xb") as target:
                created_file = True
                target.write(raw)
                target.flush()
                os.fsync(target.fileno())
            if os.name == "posix":
                # Durably publish the new filename before the catalog transaction.
                directory_fd = os.open(ASSET_ROOT, os.O_RDONLY | os.O_DIRECTORY)
                try:
                    os.fsync(directory_fd)
                finally:
                    os.close(directory_fd)
            conn.execute("INSERT INTO course_assets(id, course_id, owner_id, name, mime, size, created_at) VALUES (?,?,?,?,?,?,?)",
                         (asset_id, course_id, user["id"], name, mime, len(raw), created))
            row = conn.execute("SELECT * FROM course_assets WHERE id=?", (asset_id,)).fetchone()
            return public_metadata(row)
    except HTTPException:
        if created_file:
            file_path.unlink(missing_ok=True)
        raise
    except (OSError, sqlite3.Error) as exc:
        if created_file:
            file_path.unlink(missing_ok=True)
        raise HTTPException(503, "Файловое хранилище недоступно. Повторите попытку.") from exc


@router.get("/api/course-assets")
def list_assets(request: Request, course_id: str) -> dict:
    user = require_current_user(request)
    validate_course_id(course_id)
    if not courses_db.is_course_owner(course_id, int(user["id"])):
        raise HTTPException(404, "Курс не найден.")
    with asset_connection() as conn:
        rows = conn.execute("SELECT * FROM course_assets WHERE course_id=? AND owner_id=? ORDER BY created_at DESC",
                            (course_id, user["id"])).fetchall()
        return {"assets": [public_metadata(row) for row in rows]}


@router.get("/api/course-assets/{asset_id}")
def download_asset(asset_id: str, request: Request):
    if not ASSET_ID.fullmatch(asset_id):
        raise HTTPException(404, "Файл не найден.")
    user = get_optional_user(request)
    user_id = int(user["id"]) if user else None
    with asset_connection() as conn:
        row = conn.execute("SELECT * FROM course_assets WHERE id=?", (asset_id,)).fetchone()
    if not row or not courses_db.can_view_course_asset(str(row["course_id"]), asset_url(asset_id), user_id):
        raise HTTPException(404, "Файл не найден.")
    path = ASSET_ROOT / asset_id
    if not path.is_file():
        raise HTTPException(404, "Файл не найден.")
    disposition = "inline" if str(row["mime"]).startswith(("audio/", "video/", "image/")) else "attachment"
    return FileResponse(path, media_type=row["mime"], filename=row["name"],
                        content_disposition_type=disposition, headers=ASSET_HEADERS)
