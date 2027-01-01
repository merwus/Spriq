"""
Защищённая SQLite-база пользователей, сессий и прогресса Spriq.
- Хеширование паролей: hashlib.scrypt (memory-hard KDF) + индивидуальная соль 16 байт.
- Проверка пароля и токенов: hmac.compare_digest (constant-time).
- В БД хранятся только SHA-256 хеши сессионных токенов, никогда не raw-токены.
- Защита от перебора: блокировка аккаунта на 15 минут после 5 неудачных попыток.
- Все SQL-запросы строго параметризованы (защита от SQL-инъекций).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

DB_PATH = Path(__file__).parent / "spriq_users.db"

SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 64
SESSION_TTL_DAYS = 14
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 15
RATE_LIMIT_RETENTION_SECONDS = 3600  # longest active bucket: portfolio operations


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat()


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(DB_PATH), timeout=10)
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


def init_auth_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                password_salt TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                is_pro INTEGER NOT NULL DEFAULT 0,
                avatar_color TEXT NOT NULL DEFAULT '#0f766e',
                created_at TEXT NOT NULL,
                last_login_at TEXT,
                failed_attempts INTEGER NOT NULL DEFAULT 0,
                locked_until TEXT
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                user_agent TEXT NOT NULL DEFAULT '',
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
            CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

            CREATE TABLE IF NOT EXISTS user_progress (
                user_id INTEGER PRIMARY KEY,
                state_json TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS study_documents (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                key TEXT NOT NULL, value TEXT, bytes INTEGER NOT NULL, revision INTEGER NOT NULL,
                PRIMARY KEY (user_id, key), UNIQUE (user_id, revision)
            );

            CREATE TABLE IF NOT EXISTS rate_limits (
                bucket TEXT NOT NULL,
                client_ip TEXT NOT NULL,
                hit_at REAL NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_rate_limits_lookup
                ON rate_limits(bucket, client_ip, hit_at);
            CREATE INDEX IF NOT EXISTS idx_rate_limits_expiry ON rate_limits(hit_at);
            """
        )
        # SQLite's built-in NOCASE only folds ASCII. Persist a Python-folded
        # key for the Cyrillic logins we offer, without merging legacy accounts.
        # Non-unique deliberately: pre-migration users may differ only by case.
        conn.execute("BEGIN IMMEDIATE")
        if "username_key" not in {r["name"] for r in conn.execute("PRAGMA table_info(users)")}:
            conn.execute("ALTER TABLE users ADD COLUMN username_key TEXT")
        missing = conn.execute("SELECT id, username FROM users WHERE username_key IS NULL").fetchall()
        conn.executemany("UPDATE users SET username_key = ? WHERE id = ?",
                         ((row["username"].casefold(), row["id"]) for row in missing))
        conn.execute("CREATE INDEX IF NOT EXISTS idx_users_username_key ON users(username_key)")


def check_and_record_rate_limit(
    bucket: str,
    client_ip: str,
    limit: int,
    window_seconds: int,
) -> bool:
    """Персистентное скользящее окно rate limit в SQLite. Возвращает True, если запрос разрешён."""
    import time

    now = time.time()
    cutoff = now - window_seconds
    ip = (client_ip or "unknown")[:120]
    bkt = (bucket or "default")[:64]
    with get_conn() as conn:
        # Prune expired records across all clients, not just the current IP.
        # Otherwise a one-time visitor's IP is retained indefinitely.
        conn.execute("DELETE FROM rate_limits WHERE hit_at <= ?", (now - max(RATE_LIMIT_RETENTION_SECONDS, window_seconds),))
        # Периодически удаляем устаревшие записи
        conn.execute(
            "DELETE FROM rate_limits WHERE bucket = ? AND client_ip = ? AND hit_at <= ?",
            (bkt, ip, cutoff),
        )
        row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM rate_limits WHERE bucket = ? AND client_ip = ?",
            (bkt, ip),
        ).fetchone()
        cnt = int(row["cnt"]) if row else 0
        if cnt >= limit:
            return False
        conn.execute(
            "INSERT INTO rate_limits (bucket, client_ip, hit_at) VALUES (?, ?, ?)",
            (bkt, ip, now),
        )
        return True


def hash_password(password: str, salt: bytes | None = None) -> tuple[str, str]:
    raw_salt = salt if salt is not None else os.urandom(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=raw_salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    return digest.hex(), raw_salt.hex()


def verify_password(password: str, stored_hash_hex: str, stored_salt_hex: str) -> bool:
    try:
        salt = bytes.fromhex(stored_salt_hex)
        computed_hex, _ = hash_password(password, salt=salt)
        return hmac.compare_digest(computed_hex, stored_hash_hex)
    except Exception:
        return False


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def public_user(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "username": str(row["username"]),
        "email": str(row["email"]),
        "role": str(row["role"]),
        "isPro": bool(row["is_pro"]),
        "avatarColor": str(row["avatar_color"]),
        "createdAt": str(row["created_at"]),
        "lastLoginAt": row["last_login_at"],
    }


def create_user(
    username: str,
    email: str,
    password: str,
    avatar_color: str = "#0f766e",
) -> dict[str, Any]:
    pwd_hash, pwd_salt = hash_password(password)
    now = _iso(_now_utc())
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if conn.execute("SELECT 1 FROM users WHERE username_key = ?", (username.casefold(),)).fetchone():
            raise sqlite3.IntegrityError("Username already exists")
        cur = conn.execute(
            """
            INSERT INTO users (username, username_key, email, password_hash, password_salt, avatar_color, created_at, last_login_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (username, username.casefold(), email.lower(), pwd_hash, pwd_salt, avatar_color, now, now),
        )
        user_id = int(cur.lastrowid)
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        assert row is not None
        return public_user(row)


def find_user_for_login(identifier: str) -> sqlite3.Row | None:
    ident = identifier.strip()
    with get_conn() as conn:
        # Treat registered mail addresses as such first. For legacy ambiguous
        # folded names, only the user's exact spelling or their email is safe.
        if "@" in ident:
            email_match = conn.execute("SELECT * FROM users WHERE email = ?", (ident.lower(),)).fetchone()
            if email_match is not None:
                return email_match
        rows = conn.execute("SELECT * FROM users WHERE username_key = ?", (ident.casefold(),)).fetchall()
        if len(rows) == 1:
            return rows[0]
        return next((row for row in rows if row["username"] == ident), None)


class AccountLocked(Exception):
    pass


def record_failed_login(user_id: int, current_attempts: int | None = None) -> str | None:
    # Ignore the potentially stale snapshot from before password verification.
    # Five simultaneous failures must count as five, not repeatedly overwrite one.
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT failed_attempts, locked_until FROM users WHERE id=?", (user_id,)).fetchone()
        if row is None:
            return None
        if is_account_locked(row):
            return str(row["locked_until"])
        next_attempts = int(row["failed_attempts"]) + 1
        locked_until = None
        if next_attempts >= MAX_FAILED_ATTEMPTS:
            locked_until = _iso(_now_utc() + timedelta(minutes=LOCKOUT_MINUTES))
            next_attempts = 0
        conn.execute(
            "UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?",
            (next_attempts, locked_until, user_id),
        )
        return locked_until


def record_successful_login(user_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        # A concurrent failed login may have locked this account while the
        # expensive password hash was being checked.
        current = conn.execute("SELECT locked_until FROM users WHERE id=?", (user_id,)).fetchone()
        if current is None:
            raise KeyError("User not found")
        if is_account_locked(current):
            raise AccountLocked()
        conn.execute(
            "UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = ? WHERE id = ?",
            (_iso(_now_utc()), user_id),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            raise KeyError("User not found")
        return public_user(row)


def is_account_locked(row: sqlite3.Row) -> bool:
    raw = row["locked_until"]
    if not raw:
        return False
    try:
        until = datetime.fromisoformat(str(raw))
        return until > _now_utc()
    except ValueError:
        return False


def create_session(user_id: int, user_agent: str = "") -> str:
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    now = _now_utc()
    expires = now + timedelta(days=SESSION_TTL_DAYS)
    with get_conn() as conn:
        # Чистим просроченные сессии попутно
        conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (_iso(now),))
        conn.execute(
            """
            INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent)
            VALUES (?, ?, ?, ?, ?)
            """,
            (token_hash, user_id, _iso(now), _iso(expires), user_agent[:240]),
        )
    return raw_token


def get_user_by_session_token(raw_token: str) -> dict[str, Any] | None:
    if not raw_token or not 16 <= len(raw_token) <= 128 or not raw_token.isascii():
        return None
    token_hash = _hash_token(raw_token)
    now = _iso(_now_utc())
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT u.*
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ?
            LIMIT 1
            """,
            (token_hash, now),
        ).fetchone()
        if not row:
            return None
        return public_user(row)


def revoke_session(raw_token: str) -> None:
    if not raw_token or not 16 <= len(raw_token) <= 128 or not raw_token.isascii():
        return
    token_hash = _hash_token(raw_token)
    with get_conn() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))


def update_user_profile(
    user_id: int,
    username: str | None = None,
    avatar_color: str | None = None,
) -> dict[str, Any]:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise KeyError("User not found")
        next_username = username if username is not None else str(row["username"])
        next_color = avatar_color if avatar_color is not None else str(row["avatar_color"])
        if next_username != row["username"] and conn.execute(
            "SELECT 1 FROM users WHERE username_key = ? AND id != ?", (next_username.casefold(), user_id)
        ).fetchone():
            raise sqlite3.IntegrityError("Username already exists")
        conn.execute(
            "UPDATE users SET username = ?, username_key = ?, avatar_color = ? WHERE id = ?",
            (next_username, next_username.casefold(), next_color, user_id),
        )
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        assert updated is not None
        return public_user(updated)


def get_user_progress(user_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT state_json, updated_at FROM user_progress WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        if not row:
            return None
        return {
            "state": json.loads(str(row["state_json"])),
            "updatedAt": str(row["updated_at"]),
        }


class ProgressConflict(Exception):
    pass


class InvalidProgress(ValueError):
    pass


def save_user_progress(user_id: int, state: dict[str, Any], expected_updated_at: str | None) -> str:
    now = _iso(_now_utc())
    try:
        encoded = json.dumps(state, ensure_ascii=False, allow_nan=False)
        size = len(encoded.encode("utf-8"))
    except (ValueError, UnicodeError, RecursionError, TypeError) as exc:
        raise InvalidProgress("Прогресс должен содержать корректные данные JSON.") from exc
    if size > 512_000:
        raise ValueError("Размер прогресса превышает допустимый лимит (512 КБ)")
    with get_conn() as conn:
        # Keep the read/version check and the write in the same SQLite transaction.
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT updated_at FROM user_progress WHERE user_id = ?", (user_id,)).fetchone()
        if (row["updated_at"] if row else None) != expected_updated_at:
            raise ProgressConflict()
        conn.execute(
            """
            INSERT INTO user_progress (user_id, state_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                state_json = excluded.state_json,
                updated_at = excluded.updated_at
            """,
            (user_id, encoded, now),
        )
    return now
