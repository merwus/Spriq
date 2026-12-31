r"""
Backend API для платформы Spriq.
Запуск:
  cd C:\spriq\backend
  pip install -r requirements.txt
  uvicorn main:app --reload --port 8000
"""

from __future__ import annotations

import ast
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import sqlite3

from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from auth import (
    check_rate_limit,
    clear_session_cookie,
    extract_session_token,
    get_optional_user,
    require_current_user,
    set_session_cookie,
    validate_avatar_color,
    validate_registration,
)
from auth_db import (
    create_session,
    create_user,
    find_user_for_login,
    get_user_progress,
    init_auth_db,
    is_account_locked,
    public_user,
    record_failed_login,
    record_successful_login,
    revoke_session,
    save_user_progress,
    ProgressConflict,
    update_user_profile,
    verify_password,
)
from courses_db import (
    CourseConflict,
    add_comment,
    delete_course,
    get_cloud_map_snapshot,
    get_course,
    get_demand_map,
    init_courses_db,
    list_comments,
    list_course_history,
    list_courses,
    publish_course,
    rate_course,
    rebuild_cloud_map_snapshot,
    rollback_course,
    upsert_course,
    withdraw_course,
)
from course_validation import CourseTooLarge, CourseValidationError, MAX_COURSE_BYTES, decode_course_payload
from course_assets import router as course_assets_router
from speech_routes import router as speech_router
from starlette.concurrency import run_in_threadpool
from ege_criteria import CRITERIA_RUBRICS, EGE_SUBJECTS, get_subject_meta
from ege_db import get_task_by_id, init_db, query_tasks
from ege_parser import sync_subject_sources
from oge_criteria import OGE_SUBJECTS
from scheduler import get_sync_status, run_sync_cycle, start_background_scheduler
from nlp_engine import engine

init_db()
init_auth_db()
init_courses_db()
start_background_scheduler()

app = FastAPI(
    title="Spriq API",
    description="API платформы интеллектуальных спринтов на базе Hugging Face Transformers",
    version="1.1.0",
)

app.include_router(course_assets_router)
app.include_router(speech_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
    expose_headers=["X-Speech-Locale", "X-Speech-Voice", "X-Speech-Engine", "X-Speech-Model"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response

FEEDBACK_FILE = Path(__file__).parent / "feedback.jsonl"
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 МБ
# Безопасность: выполнение произвольного кода на хосте по умолчанию ВЫКЛЮЧЕНО.
# В браузере Python исполняется безопасно через Pyodide (WebAssembly).
ALLOW_UNSAFE_LOCAL_EXEC = os.getenv("SPRIQ_ALLOW_UNSAFE_LOCAL_EXEC", "false").lower() in {
    "1",
    "true",
    "yes",
}


def _safe_relative_project_path(raw_path: str) -> Path | None:
    normalized = raw_path.replace("\\", "/").strip()
    if (
        not normalized
        or normalized.startswith("/")
        or "\x00" in normalized
        or ":" in normalized.split("/")[0]
    ):
        return None
    rel = Path(normalized)
    if rel.is_absolute():
        return None
    parts = [p for p in rel.parts if p not in ("", ".")]
    if not parts or any(p == ".." for p in parts):
        return None
    return Path(*parts)


class DefenseRequest(BaseModel):
    documentName: str = Field(..., min_length=1, max_length=200)
    text: str = Field(..., min_length=10, max_length=120_000)
    strictness: Literal["calm", "strict", "diploma"] = "strict"
    maxQuestions: int = Field(default=5, ge=2, le=8)


class FeedbackRequest(BaseModel):
    module: str
    itemId: str
    message: str = Field(default="Ошибка в задании", max_length=500)


class EgeCheckShortRequest(BaseModel):
    taskId: str
    answer: str


class EgeCheckExtendedRequest(BaseModel):
    taskId: str
    solution: str
    numericAnswer: str | None = None


class EgeSyncRequest(BaseModel):
    subject: str


class CodeGenerateRequest(BaseModel):
    lang: str
    topicTitle: str
    level: str = "Базовый"


class CodeCheckRequest(BaseModel):
    lang: str
    userCode: str
    solutionCode: str
    expectedSummary: str = ""


class CodeHintRequest(BaseModel):
    lang: str
    userCode: str
    solutionCode: str
    hintStep: int = 0
    hintNotes: list[str] = Field(default_factory=list)


class PetProjectChatRequest(BaseModel):
    lang: str
    userMessage: str = Field(..., min_length=1, max_length=2000)
    currentTitle: str = ""
    spec: dict = Field(default_factory=dict)
    history: list[dict] = Field(default_factory=list)


class ProjectFileItem(BaseModel):
    path: str
    code: str


class ProjectCompileRequest(BaseModel):
    lang: str
    files: list[ProjectFileItem]


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=28)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)
    avatarColor: str = "#0f766e"


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    username: str | None = Field(default=None, min_length=3, max_length=28)
    avatarColor: str | None = None


class ProgressSaveRequest(BaseModel):
    state: dict
    userId: int
    expectedUpdatedAt: str | None


class CourseRevisionRequest(BaseModel):
    expectedRevision: int = Field(..., ge=1, le=9007199254740991, strict=True)


class CoursePublishRequest(CourseRevisionRequest):
    visibility: Literal["public", "private"]


class CourseRollbackRequest(CourseRevisionRequest):
    targetRevision: int = Field(..., ge=1, le=9007199254740991, strict=True)


class CourseCommentRequest(BaseModel):
    stepId: str | None = Field(default=None, max_length=80)
    author: str | None = None
    text: str = Field(..., min_length=2, max_length=1200)


class CourseRateRequest(BaseModel):
    rating: int = Field(..., ge=1, le=5, strict=True)




class NoteGenerateRequest(BaseModel):
    title: str = Field(default="Новый конспект", max_length=160)
    rawText: str = Field(default="", max_length=120_000)
    customPrompt: str = Field(default="", max_length=1200)
    style: Literal["concise", "tickets", "formulas", "qa"] = "concise"
    sourceKind: Literal["text", "image", "audio", "video", "document"] = "text"


class InterviewAnalyzeRequest(BaseModel):
    title: str = Field(default="", max_length=160)
    description: str = Field(..., min_length=10, max_length=25_000)


@app.post("/api/auth/register")
def auth_register(req: RegisterRequest, request: Request, response: Response) -> dict:
    check_rate_limit(request, "register", limit=8, window_seconds=600)
    username, email = validate_registration(req.username, req.email, req.password)
    color = validate_avatar_color(req.avatarColor)
    try:
        user = create_user(username=username, email=email, password=req.password, avatar_color=color)
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="Пользователь с таким логином или почтой уже существует.",
        )
    token = create_session(user["id"], user_agent=request.headers.get("User-Agent", ""))
    set_session_cookie(response, token)
    return {"user": user, "token": token}


@app.post("/api/auth/login")
def auth_login(req: LoginRequest, request: Request, response: Response) -> dict:
    check_rate_limit(request, "login", limit=15, window_seconds=300)
    row = find_user_for_login(req.identifier)
    # Единое сообщение об ошибке — защита от перебора логинов (user enumeration)
    if not row:
        raise HTTPException(status_code=401, detail="Неверный логин/почта или пароль.")
    if is_account_locked(row):
        raise HTTPException(
            status_code=423,
            detail="Слишком много неудачных попыток входа. Аккаунт временно заблокирован на 15 минут.",
        )
    if not verify_password(req.password, str(row["password_hash"]), str(row["password_salt"])):
        record_failed_login(int(row["id"]), int(row["failed_attempts"]))
        raise HTTPException(status_code=401, detail="Неверный логин/почта или пароль.")

    record_successful_login(int(row["id"]))
    user = public_user(row)
    token = create_session(user["id"], user_agent=request.headers.get("User-Agent", ""))
    set_session_cookie(response, token)
    return {"user": user, "token": token}


@app.post("/api/auth/logout")
def auth_logout(request: Request, response: Response) -> dict:
    token = extract_session_token(request)
    if token:
        revoke_session(token)
    clear_session_cookie(response)
    return {"ok": True}


@app.get("/api/auth/me")
def auth_me(request: Request) -> dict:
    user = get_optional_user(request)
    if not user:
        return {"authenticated": False, "user": None}
    return {"authenticated": True, "user": user}


@app.put("/api/auth/profile")
def auth_update_profile(req: ProfileUpdateRequest, request: Request) -> dict:
    user = require_current_user(request)
    color = validate_avatar_color(req.avatarColor) if req.avatarColor is not None else None
    try:
        updated = update_user_profile(user["id"], username=req.username, avatar_color=color)
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="Этот логин уже занят.")
    return {"user": updated}


@app.get("/api/user/progress")
def user_progress_get(request: Request) -> dict:
    user = require_current_user(request)
    saved = get_user_progress(user["id"])
    return {"userId": user["id"], "progress": saved}


@app.put("/api/user/progress")
def user_progress_save(req: ProgressSaveRequest, request: Request) -> dict:
    user = require_current_user(request)
    if req.userId != user["id"]:
        raise HTTPException(status_code=409, detail="Сессия аккаунта изменилась.")
    try:
        updated_at = save_user_progress(user["id"], req.state, req.expectedUpdatedAt)
    except ProgressConflict as exc:
        raise HTTPException(status_code=409, detail="Прогресс изменился в другом сеансе.") from exc
    except ValueError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    return {"ok": True, "updatedAt": updated_at}


# --- Пользовательские программы: приватное редактирование и явная публикация ---

def _course_http_error(exc: Exception) -> HTTPException:
    if isinstance(exc, CourseConflict):
        return HTTPException(status_code=409, detail={"code": exc.code, "currentRevision": exc.current_revision,
                                                      "message": str(exc)})
    if isinstance(exc, CourseTooLarge):
        return HTTPException(status_code=413, detail=str(exc))
    if isinstance(exc, CourseValidationError):
        return HTTPException(status_code=422, detail={"code": "validation_error", "path": exc.path,
                                                      "message": exc.message})
    if isinstance(exc, PermissionError):
        return HTTPException(status_code=403, detail=str(exc))
    if isinstance(exc, KeyError):
        return HTTPException(status_code=404, detail=str(exc.args[0]))
    raise exc


COURSE_ERRORS = (CourseConflict, CourseTooLarge, CourseValidationError, PermissionError, KeyError)


async def _read_course_request(request: Request) -> dict:
    header = request.headers.get("content-length")
    if header is not None:
        try:
            if int(header) > MAX_COURSE_BYTES:
                raise CourseTooLarge("Размер JSON превышает 1 МиБ.")
        except ValueError as exc:
            if isinstance(exc, CourseTooLarge):
                raise
            raise CourseValidationError("json", "Некорректный Content-Length.") from exc
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > MAX_COURSE_BYTES:
            raise CourseTooLarge("Размер JSON превышает 1 МиБ.")
        payload.extend(chunk)
    return decode_course_payload(bytes(payload))


@app.get("/api/courses")
def courses_list(request: Request, response: Response, q: str | None = None,
                 scope: Literal["public", "mine", "accessible"] = "public") -> dict:
    user = require_current_user(request) if scope == "mine" else get_optional_user(request)
    response.headers["Cache-Control"] = "private, no-store"
    try:
        return {"courses": list_courses(search=q, viewer_user_id=user["id"] if user else None, scope=scope)}
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc


@app.get("/api/courses/demand-map")
def courses_demand_map(response: Response, days: int = 90) -> dict:
    response.headers["Cache-Control"] = "no-store"
    return get_demand_map(days=days)


@app.get("/api/courses/cloud-map")
def courses_cloud_map_get(response: Response, days: int = 90) -> dict:
    response.headers["Cache-Control"] = "no-store"
    return get_cloud_map_snapshot(days=days)


@app.post("/api/courses/cloud-map/rebuild")
def courses_cloud_map_rebuild(request: Request, days: int = 90) -> dict:
    user = require_current_user(request)
    if str(user.get("role", "user")) != "admin":
        raise HTTPException(
            status_code=403,
            detail="Перестраивать карту облаков вручную может только администратор проекта.",
        )
    return rebuild_cloud_map_snapshot(
        trigger_source="admin_manual",
        triggered_by=str(user.get("username") or "admin"),
        days=days,
    )


@app.get("/api/courses/{course_id}")
def courses_get(course_id: str, request: Request, response: Response) -> dict:
    user = get_optional_user(request)
    response.headers["Cache-Control"] = "private, no-store"
    try:
        return {"course": get_course(course_id, user["id"] if user else None)}
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc


@app.post("/api/courses")
async def courses_upsert(request: Request, response: Response) -> dict:
    response.headers["Cache-Control"] = "private, no-store"
    user = await run_in_threadpool(require_current_user, request)
    await run_in_threadpool(check_rate_limit, request, "courses_upsert", limit=20, window_seconds=300)
    try:
        payload = await _read_course_request(request)
        saved = await run_in_threadpool(upsert_course, payload, author_user_id=user["id"], author=user["username"])
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc
    return {"course": saved}


@app.post("/api/courses/{course_id}/publish")
def courses_publish(course_id: str, req: CoursePublishRequest, request: Request) -> dict:
    user = require_current_user(request)
    check_rate_limit(request, "courses_publish", limit=20, window_seconds=300)
    try:
        return {"course": publish_course(course_id, user["id"], req.expectedRevision, req.visibility)}
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc


@app.post("/api/courses/{course_id}/withdraw")
def courses_withdraw(course_id: str, req: CourseRevisionRequest, request: Request) -> dict:
    user = require_current_user(request)
    check_rate_limit(request, "courses_withdraw", limit=20, window_seconds=300)
    try:
        return {"course": withdraw_course(course_id, user["id"], req.expectedRevision)}
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc


@app.get("/api/courses/{course_id}/history")
def courses_history(course_id: str, request: Request, response: Response) -> dict:
    user = require_current_user(request)
    response.headers["Cache-Control"] = "private, no-store"
    try:
        return {"versions": list_course_history(course_id, user["id"])}
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc


@app.post("/api/courses/{course_id}/rollback")
def courses_rollback(course_id: str, req: CourseRollbackRequest, request: Request) -> dict:
    user = require_current_user(request)
    check_rate_limit(request, "courses_rollback", limit=20, window_seconds=300)
    try:
        return {"course": rollback_course(course_id, user["id"], req.expectedRevision, req.targetRevision)}
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc


@app.delete("/api/courses/{course_id}")
def courses_delete(course_id: str, request: Request, expectedRevision: int | None = None) -> dict:
    user = require_current_user(request)
    try:
        ok = delete_course(course_id, user["id"], expectedRevision)
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc
    if not ok:
        raise HTTPException(status_code=404, detail="Программа не найдена.")
    return {"ok": True}


@app.get("/api/courses/{course_id}/comments")
def courses_comments_list(course_id: str, request: Request, response: Response, stepId: str | None = None) -> dict:
    user = get_optional_user(request)
    response.headers["Cache-Control"] = "private, no-store"
    try:
        return {"comments": list_comments(course_id, step_id=stepId, viewer_user_id=user["id"] if user else None)}
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc


@app.post("/api/courses/{course_id}/comments")
def courses_comments_add(course_id: str, req: CourseCommentRequest, request: Request) -> dict:
    user = require_current_user(request)
    check_rate_limit(request, "courses_comment", limit=30, window_seconds=300)
    try:
        comment = add_comment(course_id, user["username"], req.text, user["id"], req.stepId)
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc
    return {"comment": comment}


@app.post("/api/courses/{course_id}/rate")
def courses_rate(course_id: str, req: CourseRateRequest, request: Request) -> dict:
    user = require_current_user(request)
    check_rate_limit(request, "courses_rate", limit=30, window_seconds=300)
    try:
        return rate_course(course_id, user["id"], req.rating)
    except COURSE_ERRORS as exc:
        raise _course_http_error(exc) from exc



@app.get("/api/health")
def health() -> dict:
    base = engine.status()
    return {
        **base,
        "localExecEnabled": ALLOW_UNSAFE_LOCAL_EXEC,
        "aiMode": "transformers" if base.get("loaded") or base.get("transformersEnabled") else "local-rules",
    }


@app.post("/api/defense/upload")
async def upload_defense_file(file: UploadFile = File(...)) -> dict:
    """
    Принимает PDF, DOCX, TXT, MD или исходный код.
    Обрабатывает строго в оперативной памяти — файл не сохраняется на диск (152-ФЗ).
    """
    raw = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Размер файла превышает 10 МБ")

    filename = file.filename or "document.txt"
    ext = Path(filename).suffix.lower()
    extracted = ""

    if ext == ".pdf":
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(raw))
            pages = [page.extract_text() or "" for page in reader.pages[:40]]
            extracted = "\n\n".join(pages).strip()
        except Exception as exc:
            raise HTTPException(
                status_code=422, detail=f"Не удалось прочитать PDF: {exc}"
            ) from exc
    elif ext == ".docx":
        try:
            from docx import Document

            doc = Document(io.BytesIO(raw))
            extracted = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        except Exception as exc:
            raise HTTPException(
                status_code=422, detail=f"Не удалось прочитать DOCX: {exc}"
            ) from exc
    else:
        extracted = raw.decode("utf-8", errors="ignore").strip()

    if not extracted:
        raise HTTPException(
            status_code=422, detail="В файле не удалось извлечь текстовое содержимое"
        )

    return {
        "documentName": filename,
        "charCount": len(extracted),
        "text": extracted[:100_000],
        "deletedFromMemory": True,
    }


@app.post("/api/defense/generate")
def generate_defense(req: DefenseRequest) -> dict:
    return engine.generate_defense_questions(
        document_name=req.documentName,
        text=req.text,
        strictness=req.strictness,
        max_questions=req.maxQuestions,
    )


@app.post("/api/feedback")
def save_feedback(req: FeedbackRequest) -> dict:
    record = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "module": req.module,
        "itemId": req.itemId,
        "message": req.message,
    }
    with FEEDBACK_FILE.open("a", encoding="utf-8") as fp:
        fp.write(json.dumps(record, ensure_ascii=False) + "\n")
    return {"ok": True}


# --- ЕГЭ: все предметы, БД ответов, парсер и проверка по критериям ФИПИ ---

def _norm_answer(value: str) -> str:
    return value.strip().lower().replace("ё", "е").replace(",", ".").replace(" ", "")


@app.get("/api/ege/subjects")
def ege_subjects() -> dict:
    return {"subjects": EGE_SUBJECTS, "ogeSubjects": OGE_SUBJECTS, "rubrics": CRITERIA_RUBRICS}


@app.get("/api/exam/sync-status")
def exam_sync_status() -> dict:
    return get_sync_status()


@app.post("/api/exam/sync")
def exam_sync_now(request: Request, req: EgeSyncRequest | None = None) -> dict:
    require_current_user(request)
    check_rate_limit(request, "exam_sync", limit=6, window_seconds=300)
    if req and req.subject:
        return sync_subject_sources(req.subject)
    return run_sync_cycle()


# --- Программирование: генерация задач, проверка и пошаговые подсказки ИИ ---

@app.post("/api/code/generate")
def code_generate(req: CodeGenerateRequest) -> dict:
    pipe = engine._ensure_gen_pipeline()
    if pipe is not None:
        try:
            prompt = (
                f"Составь короткую практическую задачу по языку {req.lang} "
                f"на тему «{req.topicTitle}» (уровень: {req.level}). "
                "Дай только условие в 2 предложениях:"
            )
            out = pipe(prompt, max_new_tokens=96, do_sample=True, temperature=0.5)
            text = str(out[0].get("generated_text", "")).strip()
            if len(text) > 20:
                return {"engine": "transformers", "model": engine.gen_model_id, "prompt": text[-320:]}
        except Exception:
            pass
    return {
        "engine": "local-nlp",
        "model": engine.gen_model_id,
        "prompt": (
            f"Практическое задание ({req.lang.upper()}, {req.level}): "
            f"реализуйте пример по теме «{req.topicTitle}», соблюдая синтаксис и идиомы языка."
        ),
    }


@app.post("/api/code/hint")
def code_hint(req: CodeHintRequest) -> dict:
    """
    Пошаговая подсказка ИИ: с каждым нажатием добавляет следующую строку
    из эталонного решения, приближая пользователя к правильному ответу.
    """
    sol_lines = [line for line in req.solutionCode.splitlines() if line.strip()]
    if not sol_lines:
        return {"nextCode": req.solutionCode, "step": 1, "totalSteps": 1, "note": "Решение готово.", "complete": True}

    step = min(len(sol_lines), max(1, req.hintStep + 1))
    revealed = sol_lines[:step]
    next_code = "\n".join(revealed)
    note = (
        req.hintNotes[step - 1]
        if step - 1 < len(req.hintNotes)
        else f"Добавлена строка {step} из {len(sol_lines)}."
    )
    return {
        "nextCode": next_code,
        "step": step,
        "totalSteps": len(sol_lines),
        "note": note,
        "complete": step >= len(sol_lines),
        "engine": "transformers" if engine._gen_loaded else "local-assistant",
    }


@app.post("/api/code/check")
def code_check(req: CodeCheckRequest) -> dict:
    user_norm = "".join(req.userCode.split()).lower()
    sol_norm = "".join(req.solutionCode.split()).lower()
    passed = bool(user_norm) and (user_norm == sol_norm or sol_norm in user_norm)
    return {
        "passed": passed,
        "engine": "transformers" if engine._gen_loaded else "local-checker",
        "feedback": (
            f"Отлично! Решение принято. {req.expectedSummary}".strip()
            if passed
            else "Код пока не совпадает с ожидаемым решением. Используйте кнопку «Подсказка», чтобы получить следующий шаг."
        ),
    }


@app.post("/api/code/pet-chat")
def code_pet_chat(req: PetProjectChatRequest) -> dict:
    """
    Уточняющий чат с ИИ (Hugging Face Transformers) для проектирования
    пользовательского целевого пет-проекта, адаптации теории и генерации кода.
    """
    pipe = engine._ensure_gen_pipeline()
    if pipe is not None:
        spec_json = json.dumps(req.spec, ensure_ascii=False)[:800]
        prompt = (
            f"Ты — наставник по архитектуре на языке {req.lang}. "
            f"Проект: {req.currentTitle}. Текущие детали: {spec_json}. "
            f"Последнее сообщение ученика: {req.userMessage}. "
            "Коротко подтверди, что учёл информацию, и задай ОДИН конкретный уточняющий вопрос "
            "по архитектуре, хранению данных, интерфейсу или фокусу теории/кода (до 3 предложений на русском)."
        )
        try:
            out = pipe(prompt, max_new_tokens=160, do_sample=False)
            text = (out[0].get("generated_text") or "").strip()
            if prompt in text:
                text = text.replace(prompt, "").strip()
            if len(text) > 20:
                return {"reply": text[:520], "engine": "transformers"}
        except Exception:
            pass
    # Если веса модели ещё не загружены, клиент использует свой структурированный диалог
    return {"reply": "", "engine": "local-architect"}


@app.post("/api/project/compile")
def project_compile(req: ProjectCompileRequest, request: Request) -> dict:
    """
    Безопасно проверяет файлы проекта с сохранением вложенной структуры каталогов.
    Произвольный запуск кода на хост-машине отключён по умолчанию (защита от RCE):
    выполняется AST/синтаксическая проверка, а запуск Python происходит в браузере (Pyodide WASM).
    """
    require_current_user(request)
    check_rate_limit(request, "project_compile", limit=15, window_seconds=60)
    t0 = time.perf_counter()
    if not req.files:
        return {
            "status": "error",
            "engine": "backend",
            "durationMs": 0,
            "stdout": "",
            "stderr": "Нет сохранённых файлов для проверки.",
            "symbols": [],
        }

    if len(req.files) > 80:
        raise HTTPException(status_code=413, detail="Слишком много файлов в одном запросе (макс. 80).")

    symbols: list[str] = []
    for f in req.files:
        if len(f.code) > 200_000:
            raise HTTPException(status_code=413, detail=f"Файл {f.path} превышает 200 КБ.")
        for m in re.findall(
            r"\b(?:def|class|func|fn|struct|interface|type|record)\s+([A-Za-z_][A-Za-z0-9_]*)",
            f.code,
        ):
            if m not in symbols:
                symbols.append(m)

    stdout_parts: list[str] = []
    stderr_parts: list[str] = []
    status = "ok"
    engine_label = f"static-check:{req.lang}"

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp).resolve()
        written_paths: list[tuple[Path, Path]] = []
        for f in req.files:
            rel = _safe_relative_project_path(f.path)
            if rel is None:
                status = "error"
                stderr_parts.append(f"[Security] Недопустимый путь файла: {f.path}")
                continue
            fp = (tmp_path / rel).resolve()
            if not fp.is_relative_to(tmp_path):
                status = "error"
                stderr_parts.append(f"[Security] Выход за пределы каталога проекта: {f.path}")
                continue
            fp.parent.mkdir(parents=True, exist_ok=True)
            fp.write_text(f.code, encoding="utf-8")
            written_paths.append((rel, fp))

        if req.lang == "python":
            engine_label = "python-ast"
            import_links: list[str] = []
            for rel, fp in written_paths:
                src = fp.read_text(encoding="utf-8")
                try:
                    tree = ast.parse(src, filename=rel.as_posix())
                    imports = 0
                    for node in ast.walk(tree):
                        if isinstance(node, (ast.Import, ast.ImportFrom)):
                            imports += 1
                    stdout_parts.append(
                        f"[OK] {rel.as_posix()}: AST корректен (импортов: {imports})"
                    )
                    if imports:
                        import_links.append(f"{rel.as_posix()}: {imports} имп.")
                except SyntaxError as exc:
                    status = "error"
                    stderr_parts.append(
                        f"[SyntaxError] {rel.as_posix()}:{exc.lineno}: {exc.msg}"
                    )

            if status == "ok" and written_paths:
                if ALLOW_UNSAFE_LOCAL_EXEC:
                    engine_label = "python-runtime-opt-in"
                    _, last_fp = written_paths[-1]
                    minimal_env = {
                        "PATH": os.environ.get("PATH", ""),
                        "PYTHONDONTWRITEBYTECODE": "1",
                        "PYTHONNOUSERSITE": "1",
                    }
                    try:
                        proc = subprocess.run(
                            [sys.executable, "-I", str(last_fp)],
                            capture_output=True,
                            text=True,
                            timeout=4,
                            cwd=str(tmp_path),
                            env=minimal_env,
                        )
                        if proc.stdout.strip():
                            stdout_parts.append(
                                "\n--- Вывод программы ---\n" + proc.stdout.strip()
                            )
                        if proc.stderr.strip():
                            stderr_parts.append(proc.stderr.strip())
                            status = "warn" if proc.returncode == 0 else "error"
                    except subprocess.TimeoutExpired:
                        status = "warn"
                        stderr_parts.append("Выполнение остановлено по таймауту (4 сек).")
                else:
                    stdout_parts.append(
                        "\n[Безопасный режим] Серверный запуск кода отключён. "
                        "Используйте встроенный запуск Python в браузере (Pyodide WebAssembly) "
                        "во вкладке «Продукт»."
                    )
        else:
            tool_map = {
                "go": ("go", ["go", "vet"]),
                "rust": ("rustc", ["rustc", "--edition=2021", "--error-format=short"]),
                "cpp": ("g++", ["g++", "-std=c++17", "-fsyntax-only"]),
                "java": ("javac", ["javac"]),
                "typescript": ("tsc", ["tsc", "--noEmit"]),
            }
            tool_info = tool_map.get(req.lang)
            if ALLOW_UNSAFE_LOCAL_EXEC and tool_info and shutil.which(tool_info[0]):
                engine_label = f"compiler:{tool_info[0]}"
                rel, target = written_paths[-1]
                try:
                    cmd = [*tool_info[1], str(target)]
                    proc = subprocess.run(
                        cmd,
                        capture_output=True,
                        text=True,
                        timeout=6,
                        cwd=str(tmp_path),
                        env={"PATH": os.environ.get("PATH", "")},
                    )
                    if proc.returncode == 0:
                        stdout_parts.append(
                            f"[OK] {tool_info[0]} успешно проверил {rel.as_posix()}"
                        )
                    else:
                        status = "error"
                        stderr_parts.append((proc.stderr or proc.stdout).strip()[:1200])
                except subprocess.TimeoutExpired:
                    status = "warn"
                    stderr_parts.append(f"Компилятор {tool_info[0]} превысил таймаут.")
            else:
                engine_label = "static-analyzer"
                status = "warn"
                stdout_parts.append(
                    f"Структурная проверка файлов завершена (файлов: {len(written_paths)}, сохранена вложенность каталогов)."
                )
                for rel, _ in written_paths[:12]:
                    stdout_parts.append(f"  • {rel.as_posix()}")
                stderr_parts.append(
                    "Серверный вызов внешнего компилятора отключён политикой безопасности "
                    "(для TS/SQL используйте встроенный браузерный раннер)."
                )

    duration_ms = int((time.perf_counter() - t0) * 1000)
    return {
        "status": status,
        "engine": engine_label,
        "durationMs": duration_ms,
        "stdout": "\n".join(stdout_parts),
        "stderr": "\n".join(stderr_parts),
        "symbols": symbols[:24],
    }


@app.get("/api/ege/tasks")
def ege_tasks(subject: str | None = None, number: int | None = None, part: int | None = None) -> dict:
    tasks = query_tasks(subject=subject, task_number=number, part=part)
    # Не отдаём правильные ответы на клиент до проверки — только метаданные
    public_tasks = [{k: v for k, v in t.items() if k not in ("correctAnswer", "numericAnswer")} for t in tasks]
    return {"tasks": public_tasks, "total": len(public_tasks)}


@app.post("/api/ege/check-short")
def ege_check_short(req: EgeCheckShortRequest) -> dict:
    task = get_task_by_id(req.taskId)
    if not task:
        raise HTTPException(status_code=404, detail="Задание не найдено в базе данных")
    expected = str(task.get("correctAnswer") or "")
    correct = bool(expected) and _norm_answer(req.answer) == _norm_answer(expected)
    return {
        "correct": correct,
        "expectedAnswer": expected,
        "points": task["maxPoints"] if correct else 0,
        "maxPoints": task["maxPoints"],
        "explanation": task["solutionText"],
        "sourceName": task["sourceName"],
        "sourceUrl": task["sourceUrl"],
    }


@app.post("/api/ege/check-extended")
def ege_check_extended(req: EgeCheckExtendedRequest) -> dict:
    task = get_task_by_id(req.taskId)
    if not task:
        raise HTTPException(status_code=404, detail="Задание не найдено в базе данных")
    criteria_key = task.get("criteriaKey") or "general_extended"
    rubric = CRITERIA_RUBRICS.get(criteria_key, CRITERIA_RUBRICS["general_extended"])
    result = engine.evaluate_ege_extended(
        subject=task["subject"],
        task_prompt=task["prompt"],
        criteria_key=criteria_key,
        rubric=rubric,
        user_solution=req.solution,
        user_numeric=req.numericAnswer,
        expected_numeric=task.get("numericAnswer"),
    )
    return {
        **result,
        "expectedNumeric": task.get("numericAnswer"),
        "referenceSolution": task["solutionText"],
        "sourceName": task["sourceName"],
        "sourceUrl": task["sourceUrl"],
    }


@app.post("/api/ege/sync")
def ege_sync(req: EgeSyncRequest, request: Request) -> dict:
    require_current_user(request)
    check_rate_limit(request, "exam_sync", limit=6, window_seconds=300)
    if not get_subject_meta(req.subject):
        raise HTTPException(status_code=404, detail="Неизвестный предмет ЕГЭ")
    return sync_subject_sources(req.subject)


# --- Помощник в учёбе: Конспекты (текст / фото / аудио / видео) и Анализ вакансий ---

MAX_MEDIA_BYTES = 25 * 1024 * 1024  # 25 МБ (обрабатывается строго в ОЗУ, 152-ФЗ)


def _structure_note_markdown(
    title: str,
    raw_text: str,
    custom_prompt: str,
    style: str,
    source_kind: str,
) -> tuple[str, list[dict[str, str]]]:
    clean_lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    formulas: list[str] = []
    definitions: list[tuple[str, str]] = []
    bullets: list[str] = []

    for ln in clean_lines:
        if any(sym in ln for sym in ("=", "≈", "∑", "∫", "→", "≤", "≥")) and len(ln) <= 140:
            formulas.append(ln)
        if ("—" in ln or " - " in ln or ": " in ln) and 6 <= len(ln) <= 220:
            sep = "—" if "—" in ln else (" - " if " - " in ln else ": ")
            left, right = ln.split(sep, 1)
            left_c = left.strip(" •-*0123456789.").strip()
            right_c = right.strip()
            if 2 <= len(left_c) <= 64 and len(right_c) >= 4:
                definitions.append((left_c, right_c))
                continue
        bullets.append(ln.lstrip("•-* ").strip())

    source_labels = {
        "image": "фото доски / тетради",
        "audio": "аудиозапись лекции",
        "video": "видеозапись лекции",
        "document": "загруженный документ",
        "text": "текст лекции",
    }
    md: list[str] = [f"# {title}", "", f"> Источник: {source_labels.get(source_kind, 'текст')}"]
    if custom_prompt.strip():
        md.append(f"> Уточнение для конспекта: {custom_prompt.strip()}")
    md.append("")

    if style == "tickets":
        md.append("## Ответы по билетам / ключевым пунктам")
        for idx, b in enumerate(bullets[:12] or ["Добавьте ключевые тезисы лекции"], 1):
            md.append(f"### Билет {idx}")
            md.append(b)
            md.append("")
    elif style == "formulas":
        md.append("## Ключевые формулы и зависимости")
        if formulas:
            for f in formulas[:16]:
                md.append(f"- `{f}`")
        else:
            md.append("- Формулы в тексте не обнаружены — допишите их в этом блоке.")
        md.append("")

    if definitions:
        md.append("## Определения и термины")
        for term, desc in definitions[:18]:
            md.append(f"- **{term}** — {desc}")
        md.append("")

    if bullets:
        md.append("## Основные тезисы")
        for b in bullets[:22]:
            md.append(f"- {b}")
        md.append("")

    if style == "qa" or "вопрос" in custom_prompt.lower():
        md.append("## Вопросы для самопроверки")
        if definitions:
            for term, _ in definitions[:8]:
                md.append(f"1. Что означает понятие «{term}» и где оно применяется?")
        else:
            md.append("1. Какова главная идея разобранной темы?")
            md.append("2. Какие ограничения и краевые случаи нужно помнить?")
        md.append("")

    cards: list[dict[str, str]] = []
    for term, desc in definitions[:14]:
        cards.append({"front": f"Что такое «{term}»?", "back": desc})
    if not cards and bullets:
        for b in bullets[:6]:
            if len(b) > 18:
                short = b.split(" ", 4)
                cards.append({
                    "front": f"Продолжите тезис: {' '.join(short[:4])}…",
                    "back": b,
                })
    return "\n".join(md).strip(), cards


@app.post("/api/notes/generate")
def notes_generate(req: NoteGenerateRequest, request: Request) -> dict:
    check_rate_limit(request, "notes_gen", limit=30, window_seconds=300)
    if not req.rawText.strip():
        raise HTTPException(status_code=422, detail="Добавьте исходный текст для конспекта.")
    markdown, cards = _structure_note_markdown(
        req.title or "Конспект",
        req.rawText,
        req.customPrompt,
        req.style,
        req.sourceKind,
    )
    return {
        "markdown": markdown,
        "cards": cards,
        "engine": "local-rules",
    }


@app.post("/api/notes/from-media")
async def notes_from_media(
    request: Request,
    file: UploadFile = File(...),
    customPrompt: str = Form(default=""),
    style: str = Form(default="concise"),
    transcript: str = Form(default=""),
) -> dict:
    check_rate_limit(request, "notes_media", limit=20, window_seconds=300)
    raw = await file.read(MAX_MEDIA_BYTES + 1)
    if len(raw) > MAX_MEDIA_BYTES:
        raise HTTPException(status_code=413, detail="Размер файла превышает 25 МБ.")

    filename = file.filename or "material"
    ext = Path(filename).suffix.lower()
    size_kb = max(1, len(raw) // 1024)
    extracted = ""
    annotation = transcript.strip()
    source_kind = "document"
    engine_note = "local-rules"
    warnings: list[str] = []

    if ext in {".png", ".jpg", ".jpeg", ".webp", ".bmp"}:
        source_kind = "image"
        try:
            import pytesseract  # type: ignore
            from PIL import Image  # type: ignore

            img = Image.open(io.BytesIO(raw))
            ocr_text = pytesseract.image_to_string(img, lang="rus+eng").strip()
            if ocr_text:
                extracted = ocr_text
                engine_note = "ocr-tesseract"
            else:
                warnings.append("На изображении не удалось распознать текст автоматически.")
        except Exception:
            warnings.append(
                "Не удалось прочитать изображение через OCR. Вставьте текст или тезисы с фотографии."
            )
    elif ext in {".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac"} or (ext == ".webm" and not (file.content_type or "").startswith("video/")):
        source_kind = "audio"
        if not annotation:
            warnings.append(
                "Авторасшифровка аудиофайлов не поддерживается. Вставьте расшифровку или тезисы записи."
            )
        else:
            engine_note = "transcript-guided"
    elif ext in {".mp4", ".mov", ".mkv", ".avi", ".webm"}:
        source_kind = "video"
        if not annotation:
            warnings.append(
                "Авторасшифровка видеофайлов не поддерживается. Вставьте субтитры или тезисы лекции."
            )
        else:
            engine_note = "transcript-guided"
    elif ext in {".txt", ".md", ".csv", ".py", ".sql", ".ts", ".js"}:
        source_kind = "document"
        extracted = raw.decode("utf-8-sig", errors="replace").strip()
    elif ext == ".pdf":
        source_kind = "document"
        try:
            from pypdf import PdfReader  # type: ignore

            reader = PdfReader(io.BytesIO(raw))
            extracted = "\n".join((p.extract_text() or "") for p in reader.pages).strip()
        except Exception:
            warnings.append("Не удалось прочитать текст PDF. Проверьте файл или вставьте текст вручную.")
    elif ext == ".docx":
        source_kind = "document"
        try:
            import docx  # type: ignore

            d = docx.Document(io.BytesIO(raw))
            parts = [p.text for p in d.paragraphs if p.text.strip()]
            for table in d.tables:
                for row in table.rows:
                    parts.extend(cell.text for cell in row.cells if cell.text.strip())
            extracted = "\n".join(parts).strip()
        except Exception:
            warnings.append("Не удалось прочитать текст DOCX. Проверьте файл или вставьте текст вручную.")

    if ext == ".pdf" and not extracted and not warnings:
        warnings.append("В PDF не найден текстовый слой. Вставьте текст со скана вручную.")
    extracted = "\n".join(part for part in (extracted.strip(), annotation) if part)
    if not extracted:
        raise HTTPException(status_code=422, detail="Не удалось извлечь текст из файла. " + " ".join(warnings))

    title = Path(filename).stem.replace("_", " ").replace("-", " ").strip().capitalize() or "Конспект"
    markdown, cards = _structure_note_markdown(title, extracted, customPrompt, style, source_kind)
    return {
        "title": title,
        "sourceKind": source_kind,
        "sourceName": filename,
        "sizeKb": size_kb,
        "extractedText": extracted[:12000],
        "markdown": markdown,
        "cards": cards,
        "engine": engine_note,
        "warnings": warnings,
    }


@app.post("/api/interview/analyze")
def interview_analyze(req: InterviewAnalyzeRequest, request: Request) -> dict:
    check_rate_limit(request, "interview_analyze", limit=30, window_seconds=300)
    txt = f"{req.title} {req.description}".lower()
    skill_catalog = [
        ("python", "Python"), ("fastapi", "FastAPI"), ("django", "Django"),
        ("sql", "SQL"), ("postgresql", "PostgreSQL"), ("docker", "Docker"),
        ("kubernetes", "Kubernetes"), ("git", "Git"), ("typescript", "TypeScript"),
        ("javascript", "JavaScript"), ("react", "React"), ("golang", "Go"),
        ("rust", "Rust"), ("java", "Java"), ("c++", "C++"), ("redis", "Redis"),
        ("kafka", "Kafka"), ("a/b", "A/B-тестирование"), ("excel", "Excel"),
        ("figma", "Figma"), ("ux", "UX-исследования"), ("ui", "UI-системы"),
        ("wcag", "Доступность (WCAG)"), ("agile", "Agile / Scrum"), ("kpi", "KPI и метрики"),
        ("ltv", "Юнит-экономика (LTV/CAC)"), ("cac", "Юнит-экономика (LTV/CAC)"),
        ("rest", "REST API"), ("grpc", "gRPC"), ("ci/cd", "CI/CD"),
        ("linux", "Linux"), ("тест", "Автотестирование"), ("переговор", "Переговоры"),
        ("финанс", "Финансовый анализ"), ("маркет", "Маркетинг и воронки"),
    ]
    found: list[str] = []
    for needle, label in skill_catalog:
        matches = bool(re.search(r"(?<![a-z0-9_])" + re.escape(needle) + r"(?![a-z0-9_])", txt)) if needle.isascii() else needle in txt
        if matches and label not in found:
            found.append(label)

    if re.search(r"\b(?:lead|staff|principal)\b|тимлид|руководител", txt):
        seniority = "Lead / Staff"
    elif re.search(r"\bsenior\b|старший|ведущий", txt):
        seniority = "Senior"
    elif re.search(r"\bmiddle\b|мидл", txt):
        seniority = "Middle"
    elif re.search(r"\bjunior\b|джуниор|стаж[её]р", txt):
        seniority = "Junior / Старт"
    else:
        seniority = "Не указан в описании"

    checklist = [
        f"Подготовить 2 конкретных примера из опыта (по методу STAR) под роль «{req.title or 'целевая вакансия'}».",
        *[f"Повторить практику и типичные вопросы по навыку «{s}»." for s in found[:8]],
        "Сформулировать 3 осмысленных вопроса команде и руководителю на финал интервью.",
    ]
    return {
        "seniority": seniority,
        "skills": found,
        "checklist": checklist,
        "engine": "local-rules",
    }
