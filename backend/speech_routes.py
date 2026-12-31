"""Bounded same-origin SPEECH API. Optional models run in the separate local environment.

Audio is processed in memory and discarded. No user databases, external speech API,
speaker identity, expected answer or audio retention. Guest learners can use practice.
"""
from __future__ import annotations

import json
import math
import threading
import time
from collections import OrderedDict, deque
from typing import Any
from urllib.parse import quote, urlsplit

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

import speech_asr
import speech_tts

router = APIRouter(prefix="/api/speech", tags=["speech"])

MAX_TEXT_CHARS = 500
MAX_JSON_BYTES = 8192
MAX_WAV_BYTES = 1_000_000
MAX_RECORDING_SECONDS = 15
MIN_RATE, MAX_RATE = 0.65, 1.3
NO_STORE = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
LOCALES = {
    "en-us": "en-US", "en-gb": "en-GB", "en-au": "en-AU", "en": "en-US",
    "de-de": "de-DE", "de-at": "de-AT", "de-ch": "de-CH", "de": "de-DE",
    "fr-fr": "fr-FR", "fr-ca": "fr-CA", "fr-be": "fr-BE", "fr-ch": "fr-CH", "fr": "fr-FR",
    "es-es": "es-ES", "es-mx": "es-MX", "es-ar": "es-AR", "es": "es-ES",
    "zh-cn": "zh-CN", "zh-tw": "zh-TW", "zh": "zh-CN",
    "ru": "ru-RU", "ru-ru": "ru-RU",
}
LOCAL_DEV_ORIGINS = {
    "http://localhost:5173", "http://127.0.0.1:5173",
    "http://localhost:4173", "http://127.0.0.1:4173",
}
# Reject overload instead of building a queue of expensive inference requests.
_tts_slots = threading.BoundedSemaphore(2)
_asr_slots = threading.BoundedSemaphore(1)
_rate_lock = threading.Lock()
_rate_events: OrderedDict[tuple[str, str], deque[float]] = OrderedDict()


def fail(status: int, code: str, message: str, **headers: str) -> HTTPException:
    return HTTPException(status, detail={"code": code, "message": message}, headers={**NO_STORE, **headers})


def check_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site", "").lower() == "cross-site":
        raise fail(403, "cross_origin", "Запрос из другого сайта запрещён.")
    if not origin:
        return
    try:
        parsed = urlsplit(origin)
    except ValueError:
        raise fail(403, "cross_origin", "Запрос из другого сайта запрещён.")
    # Same-origin deployed site, plus existing loopback Vite development ports.
    if origin.lower() in LOCAL_DEV_ORIGINS:
        return
    if parsed.scheme in {"http", "https"} and parsed.netloc.lower() == request.url.netloc.lower() and not parsed.path and not parsed.query and not parsed.fragment:
        return
    raise fail(403, "cross_origin", "Запрос из другого сайта запрещён.")


def rate_limit(request: Request, bucket: str, maximum: int) -> None:
    # Bounded process-local limiter; never stores names, recording, transcript or text.
    key = (bucket, request.client.host if request.client else "unknown")
    now = time.monotonic()
    with _rate_lock:
        queue = _rate_events.get(key)
        if queue is None:
            if len(_rate_events) >= 1024:
                _rate_events.popitem(last=False)
            queue = deque()
            _rate_events[key] = queue
        else:
            _rate_events.move_to_end(key)
        while queue and now - queue[0] >= 60:
            queue.popleft()
        if len(queue) >= maximum:
            raise fail(429, "rate_limit", "Слишком много запросов. Повторите немного позже.", **{"Retry-After": "30"})
        queue.append(now)


async def read_bounded(request: Request, limit: int, types: set[str]) -> bytes:
    mime = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if mime not in types:
        raise fail(415, "media_type", "Неподдерживаемый формат запроса.")
    encoding = request.headers.get("content-encoding", "identity").lower()
    if encoding != "identity":
        raise fail(415, "content_encoding", "Сжатое тело запроса не поддерживается.")
    length = request.headers.get("content-length")
    if length is not None:
        if not length.isascii() or not length.isdigit():
            raise fail(400, "invalid_length", "Некорректная длина запроса.")
        if len(length) > 10 or int(length) > limit:
            raise fail(413, "body_too_large", "Превышен размер запроса.")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > limit:
            raise fail(413, "body_too_large", "Превышен размер запроса.")
        data.extend(chunk)
    return bytes(data)


def locale_of(value: Any) -> str:
    if not isinstance(value, str) or len(value) > 8:
        raise fail(422, "invalid_locale", "Выберите поддерживаемый язык.")
    locale = LOCALES.get(value.lower())
    if not locale:
        raise fail(422, "invalid_locale", "Выберите один из пяти поддерживаемых языков.")
    return locale


def _safe_catalog() -> tuple[dict, dict]:
    # Metadata calls do not load models or make any network requests.
    try:
        tts = speech_tts.get_tts_voices()
    except Exception:
        tts = {}
    try:
        asr = speech_asr.get_asr_languages()
    except Exception:
        asr = {}
    return tts, asr


@router.get("/status")
async def speech_status() -> JSONResponse:
    tts, asr = await run_in_threadpool(_safe_catalog)
    return JSONResponse({
        "tts": tts,
        "asr": asr,
        "maxRecordingSeconds": MAX_RECORDING_SECONDS,
        "maxTextChars": MAX_TEXT_CHARS,
    }, headers=NO_STORE)


def _with_slot(semaphore: threading.BoundedSemaphore, fn, *args):
    if not semaphore.acquire(blocking=False):
        raise fail(429, "busy", "Речевой модуль занят. Повторите через несколько секунд.", **{"Retry-After": "3"})
    try:
        return fn(*args)
    finally:
        semaphore.release()


@router.post("/synthesize", response_class=Response)
async def synthesize(request: Request) -> Response:
    check_origin(request)
    rate_limit(request, "tts", 120)
    data = await read_bounded(request, MAX_JSON_BYTES, {"application/json"})
    try:
        payload = json.loads(data)
    except (ValueError, UnicodeError):
        raise fail(422, "invalid_json", "Некорректный JSON.")
    if not isinstance(payload, dict) or set(payload) - {"text", "locale", "rate"}:
        raise fail(422, "invalid_request", "Передайте текст, язык и скорость.")
    text = payload.get("text")
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT_CHARS:
        raise fail(422, "invalid_text", f"Введите текст длиной от 1 до {MAX_TEXT_CHARS} символов.")
    # Unicode control characters/ surrogates should not reach CLI input.
    if any((ord(char) < 32 and char not in "\r\n\t") or 0xD800 <= ord(char) <= 0xDFFF for char in text):
        raise fail(422, "invalid_text", "Текст содержит неподдерживаемые символы.")
    locale = locale_of(payload.get("locale"))
    if locale == "ru-RU":
        raise fail(422, "invalid_locale", "Русский язык доступен для распознавания речи; русский нейроголос не установлен в этом модуле.")
    rate = payload.get("rate", 1.0)
    if isinstance(rate, bool) or not isinstance(rate, (int, float)):
        raise fail(422, "invalid_rate", "Выберите допустимую скорость.")
    try:
        rate = float(rate)
    except OverflowError:
        raise fail(422, "invalid_rate", "Выберите допустимую скорость.")
    if not math.isfinite(rate) or not MIN_RATE <= rate <= MAX_RATE:
        raise fail(422, "invalid_rate", "Выберите допустимую скорость.")
    try:
        wav = await run_in_threadpool(_with_slot, _tts_slots, speech_tts.synthesize, text.strip(), locale, rate)
    except ValueError:
        raise fail(422, "invalid_request", "Не удалось обработать текст или язык.")
    except (RuntimeError, OSError):
        raise fail(503, "tts_unavailable", "Локальный нейроголос недоступен. Проверьте установку моделей.")
    if not isinstance(wav, bytes) or not 44 <= len(wav) <= 12 * 1024 * 1024 or wav[:4] != b"RIFF" or wav[8:12] != b"WAVE":
        raise fail(503, "tts_unavailable", "Модель не вернула аудио.")
    headers = {**NO_STORE, "X-Speech-Engine": "piper"}
    catalog, _ = await run_in_threadpool(_safe_catalog)
    voice = catalog.get(locale, {})
    if isinstance(voice, dict):
        for key, header in (("locale", "X-Speech-Locale"), ("voice", "X-Speech-Voice"), ("model", "X-Speech-Model")):
            value = voice.get(key)
            if isinstance(value, str) and len(value) <= 120:
                headers[header] = quote(value, safe="-_.")
    return Response(wav, media_type="audio/wav", headers=headers)


@router.post("/transcribe")
async def transcribe(request: Request, locale: str) -> JSONResponse:
    check_origin(request)
    locale = locale_of(locale)
    rate_limit(request, "asr", 20)
    audio = await read_bounded(request, MAX_WAV_BYTES, {"audio/wav", "audio/x-wav"})
    if len(audio) < 44 or audio[:4] != b"RIFF" or audio[8:12] != b"WAVE":
        raise fail(422, "invalid_audio", "Нужна запись WAV с голосом.")
    try:
        result = await run_in_threadpool(_with_slot, _asr_slots, speech_asr.transcribe, audio, locale)
    except ValueError:
        raise fail(422, "invalid_audio", "Запишите 0,3–15 секунд речи в формате PCM WAV 16 кГц.")
    except (RuntimeError, OSError):
        raise fail(503, "asr_unavailable", "Локальное распознавание недоступно. Проверьте установку моделей.")
    finally:
        # Keep no audio reference in application state.
        del audio
    return JSONResponse(result, headers=NO_STORE)
