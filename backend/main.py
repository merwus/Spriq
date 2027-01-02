r"""
Backend API для платформы Spriq.
Запуск:
  cd C:\spriq\backend
  pip install -r requirements.txt
  uvicorn main:app --reload --port 8000
"""

from __future__ import annotations

import json
import os
import re
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Literal

import sqlite3

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from request_security import APIRequestGuard, LOCAL_DEV_ORIGINS
import deployment_security
from storage_paths import DATA_DIR, claim_configured_data_directory
from pydantic import BaseModel, ConfigDict, Field

from ai_guard import inspect_request
from private_study import router as private_study_router
from learning_feedback import router as learning_feedback_router, init_learning_feedback
from auth import (
    check_rate_limit,
    clear_session_cookie,
    extract_session_token,
    get_optional_user,
    require_current_user,
    set_session_cookie,
    password_operation,
    session_response,
    validate_avatar_color,
    validate_registration,
    validate_username,
)
from auth_db import (
    create_session,
    create_user,
    find_user_for_login,
    get_user_progress,
    init_auth_db,
    is_account_locked,
    record_failed_login,
    record_successful_login,
    revoke_session,
    save_user_progress,
    ProgressConflict,
    InvalidProgress,
    AccountLocked,
    hash_password,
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
from course_assets import router as course_assets_router, purge_deleted_course_assets
from speech_routes import router as speech_router
from code_runner_routes import router as code_runner_router
from conversation_routes import router as conversation_router
from lesson_tutor import router as lesson_tutor_router
from portfolio_routes import init_portfolio_db, router as portfolio_router
from local_ai import shutdown_local_ai
from ai_lifetime import AIRequestLifetime
from study_ai import study_model_name, summarize_note, suggest_defense_questions, suggest_interview, suggest_interview_roadmap, coach_project, explain_code, generate_practice_task
from media_ai import media_status, transcribe_media, extract_image_text, MediaTooLarge, MediaInvalid, MediaUnavailable, MediaBusy, MediaError
from speech_routes import check_origin as check_local_origin
from document_text import DocumentBusy, DocumentReadError, TEXT_EXTENSIONS, extract_document
from starlette.concurrency import run_in_threadpool
from ege_criteria import CRITERIA_RUBRICS, EGE_SUBJECTS, get_subject_meta
from ege_db import get_task_by_id, init_db, query_tasks
from oge_criteria import OGE_SUBJECTS
from scheduler import SyncBusy, get_sync_status, run_subject_sync, run_sync_cycle, start_background_scheduler
from nlp_engine import engine

claim_configured_data_directory()
init_db()
init_auth_db()
init_courses_db()
init_portfolio_db()
init_learning_feedback()
start_background_scheduler()

@asynccontextmanager
async def _app_lifespan(_app: FastAPI):
    try:
        yield
    finally:
        await run_in_threadpool(shutdown_local_ai)


app = FastAPI(
    title="Spriq API",
    description="API платформы интеллектуальных спринтов с локальными речевыми и языковыми движками",
    version="1.1.0",
    docs_url=None if deployment_security.CONFIG.production else "/docs",
    redoc_url=None if deployment_security.CONFIG.production else "/redoc",
    openapi_url=None if deployment_security.CONFIG.production else "/openapi.json",
    lifespan=_app_lifespan,
)

app.include_router(private_study_router)
app.include_router(learning_feedback_router)
app.include_router(course_assets_router)
app.include_router(speech_router)
app.include_router(code_runner_router)
app.include_router(conversation_router)
app.include_router(lesson_tutor_router)
app.add_middleware(AIRequestLifetime)
app.include_router(portfolio_router)

app.add_middleware(
    CORSMiddleware,
    # Frontend/API share an origin in production; development ports are not trusted there.
    allow_origins=[] if deployment_security.CONFIG.production else sorted(LOCAL_DEV_ORIGINS),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-SPRIQ-Account"],
    expose_headers=["X-Speech-Locale", "X-Speech-Voice", "X-Speech-Engine", "X-Speech-Model"],
)


# Apply before the route reads any body, including Pydantic and multipart.
app.add_middleware(APIRequestGuard)


@app.exception_handler(RequestValidationError)
async def safe_validation_error(_request: Request, _exc: RequestValidationError):
    # The framework default includes rejected values (passwords, full vacancy,
    # notes), and invalid NaN/input Unicode could make that response a 500.
    return JSONResponse({"detail":"Проверьте заполненные поля и формат запроса."},
                        status_code=422, headers={"Cache-Control":"no-store"})


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.scope["path"].startswith("/api/"):
        response.headers.setdefault("Cache-Control", "no-store")
    if request.scope["path"].startswith(("/api/auth/", "/api/user/", "/api/portfolio/", "/api/learning-feedback/")):
        response.headers["Cache-Control"] = "private, no-store"
    return response

FEEDBACK_FILE = DATA_DIR / "feedback.jsonl"
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 МБ
# Arbitrary host code execution has been removed. Native code uses the opt-in isolated runner.


class DefenseRequest(BaseModel):
    customPrompt: str = Field(default="", max_length=1200)
    documentName: str = Field(..., min_length=1, max_length=200)
    text: str = Field(..., min_length=10, max_length=120_000)
    strictness: Literal["calm", "strict", "diploma"] = "strict"
    maxQuestions: int = Field(default=5, ge=2, le=8)


class FeedbackRequest(BaseModel):
    module: str = Field(..., max_length=80)
    itemId: str = Field(..., max_length=200)
    message: str = Field(default="Ошибка в задании", max_length=500)


class EgeCheckShortRequest(BaseModel):
    taskId: str = Field(..., min_length=1, max_length=200)
    answer: str = Field(..., max_length=5000)


class EgeCheckExtendedRequest(BaseModel):
    taskId: str = Field(..., min_length=1, max_length=200)
    solution: str = Field(..., max_length=120_000)
    numericAnswer: str | None = Field(default=None, max_length=5000)


class EgeSyncRequest(BaseModel):
    subject: str


class CodeGenerateRequest(BaseModel):
    lang: Literal["python", "sql", "typescript", "go", "rust", "cpp", "java"]
    topicTitle: str = Field(..., min_length=1, max_length=160)
    level: str = Field(default="Базовый", max_length=60)


class CodeMentorRequest(BaseModel):
    lang: Literal["python", "sql", "typescript", "go", "rust", "cpp", "java"]
    topicTitle: str = Field(..., min_length=1, max_length=160)
    taskPrompt: str = Field(..., min_length=1, max_length=1200)
    userCode: str = Field(default="", max_length=1800)
    question: str = Field(default="", max_length=500)


class CodeHintRequest(BaseModel):
    lang: str
    userCode: str = Field(default="", max_length=120_000)
    solutionCode: str = Field(default="", max_length=120_000)
    hintStep: int = Field(default=0, ge=0, le=120_000)
    hintNotes: list[str] = Field(default_factory=list, max_length=1000)


class PetProjectChatRequest(BaseModel):
    lang: Literal["python", "sql", "typescript", "go", "rust", "cpp", "java"]
    userMessage: str = Field(..., min_length=1, max_length=2000)
    currentTitle: str = Field(default="", max_length=160)
    spec: dict[str, str] = Field(default_factory=dict, max_length=6)
    history: list[dict] = Field(default_factory=list, max_length=13)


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


class InterviewRoadmapCandidate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(..., min_length=1, max_length=120, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$")
    title: str = Field(..., min_length=1, max_length=160)
    focus: str = Field(default="", max_length=280)
    courses: list[Annotated[str, Field(min_length=1, max_length=240)]] = Field(default_factory=list, max_length=8)
    questions: list[Annotated[str, Field(min_length=1, max_length=240)]] = Field(default_factory=list, max_length=8)


class InterviewAnalyzeRequest(BaseModel):
    title: str = Field(default="", max_length=160)
    description: str = Field(..., min_length=10, max_length=25_000)
    roadmapCandidates: list[InterviewRoadmapCandidate] | None = Field(default=None, min_length=1, max_length=12)


@app.post("/api/auth/register")
def auth_register(req: RegisterRequest, request: Request, response: Response) -> dict:
    check_rate_limit(request, "register", limit=8, window_seconds=600)
    username, email = validate_registration(req.username, req.email, req.password)
    color = validate_avatar_color(req.avatarColor)
    try:
        with password_operation():
            user = create_user(username=username, email=email, password=req.password, avatar_color=color)
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="Пользователь с таким логином или почтой уже существует.",
        )
    token = create_session(user["id"], user_agent=request.headers.get("User-Agent", ""))
    set_session_cookie(response, token)
    return session_response(user, token)


@app.post("/api/auth/login")
def auth_login(req: LoginRequest, request: Request, response: Response) -> dict:
    check_rate_limit(request, "login", limit=15, window_seconds=300)
    row = find_user_for_login(req.identifier)
    # Единое сообщение об ошибке — защита от перебора логинов (user enumeration)
    if not row:
        # Comparable work to a known username, avoiding immediate existence signal.
        with password_operation():
            hash_password(req.password)
        raise HTTPException(status_code=401, detail="Неверный логин/почта или пароль.")
    if is_account_locked(row):
        raise HTTPException(
            status_code=423,
            detail="Слишком много неудачных попыток входа. Аккаунт временно заблокирован на 15 минут.",
        )
    with password_operation():
        valid_password = verify_password(req.password, str(row["password_hash"]), str(row["password_salt"]))
    if not valid_password:
        record_failed_login(int(row["id"]))
        raise HTTPException(status_code=401, detail="Неверный логин/почта или пароль.")

    try:
        user = record_successful_login(int(row["id"]))
    except AccountLocked as exc:
        raise HTTPException(423, detail="Слишком много неудачных попыток входа. Аккаунт временно заблокирован на 15 минут.") from exc
    token = create_session(user["id"], user_agent=request.headers.get("User-Agent", ""))
    set_session_cookie(response, token)
    return session_response(user, token)


@app.post("/api/auth/logout")
def auth_logout(request: Request, response: Response) -> dict:
    token = extract_session_token(request)
    if token:
        get_optional_user(request)  # validate account binding before revoking anything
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
    name = validate_username(req.username) if req.username is not None else None
    color = validate_avatar_color(req.avatarColor) if req.avatarColor is not None else None
    try:
        updated = update_user_profile(user["id"], username=name, avatar_color=color)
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
    except InvalidProgress as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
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
    cleanup = purge_deleted_course_assets(course_id, user["id"])
    return {"ok": True, "assetsCleanupPending": not cleanup}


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



@app.api_route("/healthz", methods=["GET", "HEAD"], include_in_schema=False)
async def liveness():
    """Private proxy/container probe; never inspects SQLite, user or model state."""
    return JSONResponse({"status": "ok"}, headers={"Cache-Control": "no-store"})


@app.get("/api/health")
def health() -> dict:
    base = engine.status()
    return {
        **base,
        "localExecEnabled": False,
        "aiMode": "local-optional",
        "conversationStatusUrl": "/api/conversation/status",
        "mediaStatusUrl": "/api/notes/media-status",
    }


@app.post("/api/defense/upload")
async def upload_defense_file(request: Request, file: UploadFile = File(...)) -> dict:
    """Extract study material; do not retain the upload in application storage."""
    await run_in_threadpool(check_rate_limit, request, "defense_upload", limit=20, window_seconds=300)
    filename = (file.filename or "document.txt").replace("\\", "/").split("/")[-1][:200] or "document.txt"
    try:
        raw = await file.read(MAX_UPLOAD_BYTES + 1)
    finally:
        await file.close()
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, detail="Размер файла превышает 10 МБ.")
    try:
        document = await run_in_threadpool(
            extract_document, raw, Path(filename).suffix.lower(), max_pages=40, max_chars=100_000,
        )
    except DocumentBusy as exc:
        raise HTTPException(429, detail=str(exc), headers={"Retry-After":"5"}) from exc
    except DocumentReadError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    if not document.text:
        raise HTTPException(422, detail="В файле не удалось извлечь текст. " + " ".join(document.warnings))
    return {
        "documentName": filename, "charCount": len(document.text), "text": document.text,
        "truncated": document.truncated, "warnings": document.warnings,
        "deletedFromMemory": True,  # Historical client field; uploaded files are not retained.
    }


@app.post("/api/defense/generate")
def generate_defense(req: DefenseRequest, request: Request) -> dict:
    check_local_origin(request)
    check_rate_limit(request, "defense_gen", limit=12, window_seconds=300)
    inspect_request("defense", req.model_dump())
    result = engine.generate_defense_questions(
        document_name=req.documentName, text=req.text,
        strictness=req.strictness, max_questions=req.maxQuestions,
    )
    # The existing scored quiz remains independent. These are additional grounded
    # open questions for rehearsal, never invented grades or actual exam scores.
    questions = suggest_defense_questions(req.documentName, req.text, req.strictness, req.maxQuestions)
    if questions:
        result.update(aiQuestions=questions, aiEngine="local-ai", aiModel=questions[0].get("model"))
    else:
        result.update(aiQuestions=[], aiReason="Локальные вопросы по правилам доступны; ИИ не вернул проверяемые опорные вопросы.")
    return result


@app.post("/api/feedback")
def save_feedback(req: FeedbackRequest, request: Request) -> dict:
    check_rate_limit(request, "feedback", limit=20, window_seconds=300)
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


def _require_exam_maintenance(request: Request) -> None:
    user = require_current_user(request)
    if deployment_security.CONFIG.production and user.get("role") != "admin":
        raise HTTPException(403, detail="На сервере источники обновляются автоматически; ручное обновление доступно администратору.")


@app.post("/api/exam/sync")
def exam_sync_now(request: Request, req: EgeSyncRequest | None = None) -> dict:
    _require_exam_maintenance(request)
    check_rate_limit(request, "exam_sync", limit=6, window_seconds=300)
    try:
        if req and req.subject:
            if not get_subject_meta(req.subject):
                raise HTTPException(404, detail="Неизвестный предмет ЕГЭ")
            return run_subject_sync(req.subject)
        return run_sync_cycle()
    except SyncBusy as exc:
        raise HTTPException(429, detail="Синхронизация уже выполняется. Повторите позже.", headers={"Retry-After":"30"}) from exc


# --- Программирование: генерация задач, проверка и пошаговые подсказки ИИ ---


@app.post("/api/code/generate")
def code_generate(req: CodeGenerateRequest, request: Request) -> dict:
    check_local_origin(request)
    check_rate_limit(request, "code_generate", limit=12, window_seconds=300)
    inspect_request("code-generate", req.model_dump())
    task = generate_practice_task(req.lang, req.topicTitle, req.level)
    if task:
        return {"engine": "local-ai", "model": study_model_name(), "prompt": task, "verification": "manual"}
    return {"engine": "local-curriculum", "prompt": f"Повторите авторское практическое задание по теме «{req.topicTitle}».", "verification": "manual"}


@app.post("/api/code/mentor")
def code_mentor(req: CodeMentorRequest, request: Request) -> dict:
    check_local_origin(request)
    check_rate_limit(request, "code_mentor", limit=15, window_seconds=300)
    inspect_request("code-mentor", req.model_dump())
    reply = explain_code(req.lang, req.topicTitle, req.taskPrompt, user_code=req.userCode, question=req.question)
    if reply:
        return {"reply": reply, "engine": "local-ai", "model": study_model_name()}
    return {"reply": "", "engine": "local-curriculum", "reason": "Локальный ИИ занят, недоступен или не дал проверяемую подсказку. Авторские подсказки остаются доступны."}


@app.post("/api/code/hint")
def code_hint(req: CodeHintRequest, request: Request) -> dict:
    """
    Пошаговая подсказка ИИ: с каждым нажатием добавляет следующую строку
    из эталонного решения, приближая пользователя к правильному ответу.
    """
    check_local_origin(request)
    check_rate_limit(request, "code_hint", limit=60, window_seconds=300)
    inspect_request("code-hint", req.model_dump())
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
        "engine": "local-curriculum",
    }



@app.post("/api/code/pet-chat")
def code_pet_chat(req: PetProjectChatRequest, request: Request) -> dict:
    check_local_origin(request)
    check_rate_limit(request, "pet_mentor", limit=15, window_seconds=300)
    fields = {"problem", "targetUsers", "interfaceType", "dataStorage", "architecture", "constraints"}
    if any(key not in fields or len(value) > 800 for key, value in req.spec.items()):
        raise HTTPException(422, detail="Передавайте только шесть полей текущей цели, каждое до 800 символов.")
    inspect_request("project", req.model_dump(exclude={"history"}))
    reply = coach_project(req.lang, req.currentTitle, req.spec, req.userMessage)
    if reply:
        return {"reply": reply, "engine": "local-ai", "model": study_model_name()}
    return {"reply": "", "engine": "local-architect", "reason": "Локальный ИИ недоступен или занят; структурированный помощник и черновик цели продолжают работать."}


@app.get("/api/ege/tasks")
def ege_tasks(subject: Annotated[str | None, Query(max_length=60)] = None,
              number: Annotated[int | None, Query(ge=1, le=10000)] = None,
              part: Annotated[int | None, Query(ge=1, le=100)] = None) -> dict:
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
    inspect_request("exam", req.model_dump())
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
    _require_exam_maintenance(request)
    check_rate_limit(request, "exam_sync", limit=6, window_seconds=300)
    if not get_subject_meta(req.subject):
        raise HTTPException(status_code=404, detail="Неизвестный предмет ЕГЭ")
    try:
        return run_subject_sync(req.subject)
    except SyncBusy as exc:
        raise HTTPException(429, detail="Синхронизация уже выполняется. Повторите позже.", headers={"Retry-After":"30"}) from exc


# --- Помощник в учёбе: Конспекты (текст / фото / аудио / видео) и Анализ вакансий ---

MAX_MEDIA_BYTES = 25 * 1024 * 1024  # 25 МБ (обрабатывается строго в ОЗУ, 152-ФЗ)


def _structure_note_markdown(
    title: str,
    raw_text: str,
    custom_prompt: str,
    style: str,
    source_kind: str,
) -> tuple[str, list[dict[str, str]]]:
    clean_lines: list[str] = []
    for line in raw_text.splitlines():
        line=line.strip()
        if not line: continue
        for segment in (re.split(r"(?<=[.!?。…])\s+",line) if len(line)>360 else [line]):
            while len(segment)>600:
                cut=segment.rfind(" ",0,601)
                if cut<180: cut=600
                clean_lines.append(segment[:cut].strip()); segment=segment[cut:].strip()
            if segment: clean_lines.append(segment)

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



def _build_note(title: str, raw_text: str, custom_prompt: str, style: str, source_kind: str) -> dict:
    inspect_request("notes", {"rawText":raw_text,"customPrompt":custom_prompt,"title":title})
    actual = summarize_note(title, raw_text, style, custom_prompt)
    if actual:
        return {**actual, "engine": "local-ai", "warnings": ["Конспект выделяет ключевые фрагменты исходного материала; сверяйте термины и формулы с источником."]}
    markdown, cards = _structure_note_markdown(title, raw_text, custom_prompt, style, source_kind)
    warnings = ["Использованы локальные правила структурирования: ИИ не вернул проверяемый конспект или материал слишком велик. Исходный текст не изменён."]
    if len(raw_text)>4000: warnings.append("Для длинного источника выделена часть тезисов; разделите материал для более подробного конспекта.")
    return {"markdown": markdown, "cards": cards, "engine": "local-rules", "warnings": warnings}


@app.get("/api/notes/media-status")
def notes_media_status(request: Request, response: Response) -> dict:
    check_local_origin(request)
    response.headers["Cache-Control"] = "no-store"
    return media_status()


@app.post("/api/notes/generate")
def notes_generate(req: NoteGenerateRequest, request: Request) -> dict:
    check_local_origin(request)
    check_rate_limit(request, "notes_gen", limit=30, window_seconds=300)
    if not req.rawText.strip():
        raise HTTPException(status_code=422, detail="Добавьте исходный текст для конспекта.")
    title = req.title or "Конспект"
    return {"title": title, "sourceKind": req.sourceKind, **_build_note(title, req.rawText, req.customPrompt, req.style, req.sourceKind)}



@app.post("/api/notes/from-media")
async def notes_from_media(
    request: Request, file: UploadFile = File(...), customPrompt: str = Form(default=""),
    style: str = Form(default="concise"), transcript: str = Form(default=""),
    language: str = Form(default="auto"), transcribeOnly: bool = Form(default=False),
) -> dict:
    check_local_origin(request)
    await run_in_threadpool(check_rate_limit, request, "notes_media", limit=20, window_seconds=300)
    if style not in {"concise", "tickets", "formulas", "qa"} or len(customPrompt)>1200 or len(transcript)>120_000:
        raise HTTPException(422, detail="Некорректные параметры конспекта.")
    if not transcribeOnly:
        inspect_request("notes", {"customPrompt":customPrompt})
    language_aliases={"auto":"auto","ru":"ru-RU","ru-ru":"ru-RU","en":"en-US","en-us":"en-US","de":"de-DE","de-de":"de-DE","fr":"fr-FR","fr-fr":"fr-FR","es":"es-ES","es-es":"es-ES","zh":"zh-CN","zh-cn":"zh-CN"}
    locale=language_aliases.get(language.strip().lower())
    if locale is None: raise HTTPException(422, detail="Выберите автоматический или один из поддерживаемых языков распознавания.")
    filename = (file.filename or "material").replace("\\", "/").split("/")[-1][:200] or "material"
    content_type=file.content_type or ""
    try:
        raw=await file.read(MAX_MEDIA_BYTES+1)
    finally:
        # Starlette's multipart upload may be an ephemeral spool; close/delete it
        # promptly. Neither the raw file nor transcript is written by our worker.
        await file.close()
    if not raw or len(raw)>MAX_MEDIA_BYTES:
        raise HTTPException(413 if raw else 422, detail="Размер файла превышает 25 МБ." if raw else "Пустой файл.")
    ext=Path(filename).suffix.lower()
    annotation=transcript.strip()
    extracted=""
    source_kind="document"
    engine_note="local-documents"
    source_model=None
    duration=None
    warnings:list[str]=[]
    image_ext={".png",".jpg",".jpeg",".webp",".bmp"}
    audio_ext={".mp3",".wav",".m4a",".ogg",".opus",".flac",".aac"}
    video_ext={".mp4",".mov",".mkv",".avi",".webm"}
    try:
        if ext in image_ext:
            source_kind="image"
            if not annotation or transcribeOnly:
                if locale not in {"auto","ru-RU","en-US"}: raise HTTPException(422, detail="Для OCR выберите автоопределение, русский или английский.")
                data=await run_in_threadpool(extract_image_text, raw, "en" if locale=="en-US" else "auto" if locale=="auto" else "ru")
                extracted=data.get("text", ""); engine_note=data.get("engine", "ocr-local"); source_model=data.get("model")
                warnings.append("Проверьте распознанный текст, особенно формулы, числа и рукописный материал.")
            else: engine_note="transcript-guided"; warnings.append("Использован введённый вами текст; изображение не распознавалось повторно.")
        elif ext in audio_ext or ext in video_ext:
            source_kind="audio" if ext in audio_ext or (ext==".webm" and content_type.startswith("audio/")) else "video"
            if not annotation or transcribeOnly:
                data=await run_in_threadpool(transcribe_media,raw,locale)
                extracted=data.get("transcript", ""); engine_note=data.get("engine", "faster-whisper"); source_model=data.get("model"); duration=data.get("durationSeconds")
                warnings.append("Это автоматическая локальная расшифровка; проверьте термины и собственные имена перед созданием конспекта.")
            else: engine_note="transcript-guided"; warnings.append("Использована расшифровка, введённая вами; файл не анализировался повторно.")
        elif ext in TEXT_EXTENSIONS or ext in {".pdf", ".docx"}:
            document = await run_in_threadpool(extract_document, raw, ext, max_pages=100, max_chars=60_000)
            extracted = document.text
            warnings.extend(document.warnings)
        else:
            raise HTTPException(422, detail="Формат файла не поддерживается для автоматического анализа.")
    except DocumentBusy as exc:
        raise HTTPException(429, detail=str(exc), headers={"Retry-After":"5"}) from exc
    except DocumentReadError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    except MediaTooLarge as exc:
        raise HTTPException(413, detail=str(exc)) from exc
    except MediaInvalid as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    except MediaBusy as exc:
        raise HTTPException(429, detail="Локальное распознавание сейчас занято. Повторите позже.") from exc
    except (MediaUnavailable, MediaError) as exc:
        raise HTTPException(503, detail="Локальный движок распознавания недоступен. Повторите позже или вставьте расшифровку вручную.") from exc
    except HTTPException: raise
    except Exception as exc:
        raise HTTPException(422,detail="Не удалось прочитать файл. Проверьте формат или вставьте текст вручную.") from exc
    extracted="\n".join(part for part in (extracted.strip(),"" if transcribeOnly else annotation) if part)
    if not extracted:
        raise HTTPException(422, detail="Не удалось извлечь текст из файла. " + " ".join(warnings))
    if len(extracted)>60_000:
        extracted=extracted[:60_000]
        warnings.append("Материал превышает лимит 60 000 символов. Извлечённая часть ограничена; разделите файл для полного анализа.")
    title=Path(filename).stem.replace("_"," ").replace("-"," ").strip().capitalize() or "Конспект"
    base={"title":title,"sourceKind":source_kind,"sourceName":filename,"sizeKb":max(1,len(raw)//1024),"extractedText":extracted,"extractionEngine":engine_note,"extractionModel":source_model,"durationSeconds":duration,"warnings":warnings}
    if transcribeOnly:
        return {**base,"engine":engine_note,"model":source_model,"markdown":"","cards":[],"transcriptReviewRequired":True}
    result=await run_in_threadpool(_build_note,title,extracted,customPrompt,style,source_kind)
    return {**base,**result,"warnings":[*warnings,*result.get("warnings",[])]}


@app.post("/api/interview/analyze")
def interview_analyze(req: InterviewAnalyzeRequest, request: Request) -> dict:
    check_local_origin(request)
    check_rate_limit(request, "interview_analyze", limit=30, window_seconds=300)
    inspect_request("interview", req.model_dump())
    if req.roadmapCandidates is not None and len({c.id for c in req.roadmapCandidates}) != len(req.roadmapCandidates):
        raise HTTPException(422, detail="Этапы учебного маршрута должны быть уникальными.")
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
    result = {"seniority": seniority, "skills": found, "checklist": checklist, "engine": "local-rules"}
    if req.roadmapCandidates is None:
        ai = suggest_interview(req.title, req.description)
    else:
        ai = suggest_interview_roadmap(req.title, req.description, [candidate.model_dump() for candidate in req.roadmapCandidates])
        if ai:
            result.update(aiRoadmap=ai["roadmap"], aiRoadmapCoverage=ai["coverage"], aiRoadmapMethod=ai.get("method", "catalog-order"), aiFocuses=ai.get("focuses", []))
        else:
            result["aiReason"] = "Локальная модель не вернула проверяемый порядок подготовки. План по всему тексту вакансии и материалы каталога остаются доступны."
    if ai:
        result.update(aiRecommendations=ai.get("checklist", []), aiQuestions=ai.get("questions", []), aiSkills=ai.get("skills", []), aiSkillEvidence=ai.get("skillEvidence", []), aiEngine="local-ai", aiModel=ai.get("model"))
    return result
