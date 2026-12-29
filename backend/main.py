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

from nlp_engine import engine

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
