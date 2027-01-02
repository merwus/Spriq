"""
Сервис аутентификации, валидации входных данных и защиты от перебора (rate limit).
"""

from __future__ import annotations

from contextlib import contextmanager
import threading
import deployment_security
import re
import hmac
from typing import Any

from fastapi import HTTPException, Request, Response

from auth_db import SESSION_TTL_DAYS, check_and_record_rate_limit, get_user_by_session_token

# Bound simultaneous expensive password operations across login + register.
# Keep the event loop and general API threadpool available without queuing.
_password_slots = threading.BoundedSemaphore(2)


@contextmanager
def password_operation():
    if not _password_slots.acquire(blocking=False):
        raise HTTPException(503, detail="Сервис входа занят. Повторите через несколько секунд.",
                            headers={"Retry-After": "2", "Cache-Control": "no-store"})
    try:
        yield
    finally:
        _password_slots.release()


def session_response(user, token):
    # Browser authentication remains possible with only a cookie. In production
    # never copy its credential into response JSON (or JavaScript sessionStorage).
    return {"user": user} if deployment_security.CONFIG.production else {"user": user, "token": token}


USERNAME_RE = re.compile(r"^[A-Za-zА-Яа-яЁё0-9_-]{3,28}$")
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,24}$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def check_rate_limit(request: Request, bucket: str, limit: int, window_seconds: int) -> None:
    client_ip = request.client.host if request.client else "unknown"
    allowed = check_and_record_rate_limit(bucket, client_ip, limit, window_seconds)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Слишком много попыток. Повторите через несколько минут.",
            headers={"Retry-After": str(window_seconds), "Cache-Control":"no-store"},
        )


def validate_username(username: str) -> str:
    name = username.strip()
    if not USERNAME_RE.fullmatch(name):
        raise HTTPException(
            status_code=422,
            detail="Логин должен содержать 3–28 символов (буквы, цифры, _ или -).",
        )
    return name


def validate_registration(username: str, email: str, password: str) -> tuple[str, str]:
    u = validate_username(username)
    e = email.strip().lower()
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
    if not HEX_COLOR_RE.fullmatch(color.strip()):
        return "#0f766e"
    return color.strip()


def extract_session_token(request: Request) -> str | None:
    cookie_token = request.cookies.get(deployment_security.CONFIG.cookie_name)
    auth_header = request.headers.get("Authorization", "")
    bearer = auth_header[7:].strip() if auth_header[:7].lower() == "bearer " else None
    # Cookies are browser-wide, but auth hints in sessionStorage are per tab.
    # Silently preferring the cookie can operate on a different account.
    if cookie_token and bearer and not hmac.compare_digest(cookie_token.encode("utf-8"),bearer.encode("utf-8")):
        raise HTTPException(409, detail="Сессия аккаунта изменилась в другой вкладке. Войдите в аккаунт снова.",
                            headers={"Cache-Control":"no-store"})
    return cookie_token if deployment_security.CONFIG.production else (cookie_token or bearer)


def set_session_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=deployment_security.CONFIG.cookie_name,
        value=raw_token,
        max_age=SESSION_TTL_DAYS * 86400,
        httponly=True,
        samesite="lax",
        secure=deployment_security.CONFIG.secure_cookies,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=deployment_security.CONFIG.cookie_name, path="/", samesite="lax",
                           secure=deployment_security.CONFIG.secure_cookies, httponly=True)


def get_optional_user(request: Request) -> dict[str, Any] | None:
    token = extract_session_token(request)
    if not token:
        return None
    user = get_user_by_session_token(token)
    expected = request.headers.get("X-SPRIQ-Account")
    if user is not None and expected is not None and expected != str(user["id"]):
        raise HTTPException(409, detail="Сессия аккаунта изменилась в другой вкладке. Войдите в аккаунт снова.",
                            headers={"Cache-Control":"no-store"})
    return user


def require_current_user(request: Request) -> dict[str, Any]:
    user = get_optional_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Требуется вход в аккаунт.")
    return user
