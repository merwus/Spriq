"""
Сервис аутентификации, валидации входных данных и защиты от перебора (rate limit).
"""

from __future__ import annotations

import os
import re
import time
from collections import defaultdict, deque
from typing import Any

from fastapi import HTTPException, Request, Response

from auth_db import SESSION_TTL_DAYS, get_user_by_session_token

SESSION_COOKIE_NAME = "spriq_session"
COOKIE_SECURE = os.getenv("SPRIQ_COOKIE_SECURE", "false").lower() in {"1", "true", "yes"}

USERNAME_RE = re.compile(r"^[A-Za-zА-Яа-яЁё0-9_-]{3,28}$")
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,24}$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")

# Простое in-memory окно rate limit по (bucket, client_ip)
_rate_buckets: dict[tuple[str, str], deque[float]] = defaultdict(deque)


def check_rate_limit(request: Request, bucket: str, limit: int, window_seconds: int) -> None:
    client_ip = request.client.host if request.client else "unknown"
    key = (bucket, client_ip)
    now = time.monotonic()
    q = _rate_buckets[key]
    while q and now - q[0] > window_seconds:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(
            status_code=429,
            detail="Слишком много попыток. Повторите через несколько минут.",
        )
    q.append(now)


def validate_registration(username: str, email: str, password: str) -> tuple[str, str]:
    u = username.strip()
    e = email.strip().lower()
    if not USERNAME_RE.match(u):
        raise HTTPException(
            status_code=422,
            detail="Логин должен содержать 3–28 символов (буквы, цифры, _ или -).",
        )
    if len(e) > 160 or not EMAIL_RE.match(e):
        raise HTTPException(status_code=422, detail="Укажите корректный адрес электронной почты.")
    if len(password) < 8 or len(password) > 128:
        raise HTTPException(
            status_code=422,
            detail="Пароль должен содержать от 8 до 128 символов.",
        )
    if password.lower() in {u.lower(), e.split("@")[0], "password", "12345678", "qwerty123"}:
        raise HTTPException(status_code=422, detail="Выберите более надёжный пароль.")
    return u, e


def validate_avatar_color(color: str) -> str:
    if not HEX_COLOR_RE.match(color.strip()):
        return "#0f766e"
    return color.strip()


def extract_session_token(request: Request) -> str | None:
    cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    return None


def set_session_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=raw_token,
        max_age=SESSION_TTL_DAYS * 86400,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/", samesite="lax")


def get_optional_user(request: Request) -> dict[str, Any] | None:
    token = extract_session_token(request)
    if not token:
        return None
    return get_user_by_session_token(token)


def require_current_user(request: Request) -> dict[str, Any]:
    user = get_optional_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Требуется вход в аккаунт.")
    return user
