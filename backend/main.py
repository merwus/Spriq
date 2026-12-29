r"""
Backend API для платформы Spriq.
Запуск:
  cd C:\spriq\backend
  pip install -r requirements.txt
  uvicorn main:app --reload --port 8000
"""

from __future__ import annotations

import io
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ege_criteria import CRITERIA_RUBRICS, EGE_SUBJECTS, get_subject_meta
from ege_db import get_task_by_id, init_db, query_tasks
from ege_parser import sync_subject_sources
from oge_criteria import OGE_SUBJECTS
from scheduler import get_sync_status, run_sync_cycle, start_background_scheduler
from nlp_engine import engine

init_db()
start_background_scheduler()

app = FastAPI(
    title="Spriq API",
    description="API платформы интеллектуальных спринтов на базе Hugging Face Transformers",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

FEEDBACK_FILE = Path(__file__).parent / "feedback.jsonl"
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 МБ


class DefenseRequest(BaseModel):
    documentName: str = Field(..., min_length=1, max_length=200)
    text: str = Field(..., min_length=10, max_length=120_000)
    strictness: Literal["calm", "strict", "diploma"] = "strict"
    maxQuestions: int = Field(default=5, ge=2, le=8)


class PhilosophyRequest(BaseModel):
    prompt: str = Field(..., min_length=5, max_length=500)
    reflection: str = Field(..., min_length=15, max_length=6000)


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


@app.get("/api/health")
def health() -> dict:
    return engine.status()


@app.post("/api/defense/upload")
async def upload_defense_file(file: UploadFile = File(...)) -> dict:
    """
    Принимает PDF, DOCX, TXT, MD или исходный код.
    Обрабатывает строго в оперативной памяти — файл не сохраняется на диск (152-ФЗ).
    """
    raw = await file.read()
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


@app.post("/api/philosophy/analyze")
def analyze_philosophy(req: PhilosophyRequest) -> dict:
    return engine.analyze_philosophy(req.prompt, req.reflection)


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
def exam_sync_now(req: EgeSyncRequest | None = None) -> dict:
    if req and req.subject:
        return sync_subject_sources(req.subject)
    return run_sync_cycle()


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
def ege_sync(req: EgeSyncRequest) -> dict:
    if not get_subject_meta(req.subject):
        raise HTTPException(status_code=404, detail="Неизвестный предмет ЕГЭ")
    return sync_subject_sources(req.subject)
