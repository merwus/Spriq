"""Bounded local speech-to-text through Vosk.

No recognition-time downloads, remote inference, file writes for audio, or
prompt-derived grammar. A disposable worker in the dedicated speech venv loads
one pinned model and receives the WAV clip only through stdin.
"""
from __future__ import annotations

import json
import math
import os
import struct
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent
MODEL_ROOT = Path(os.environ.get("SPRIQ_ASR_MODEL_DIR", str(BACKEND_DIR / "speech_models" / "asr")))
SPEECH_VENV = BACKEND_DIR / ".speech-venv"
SAMPLE_RATE = 16000
MAX_WAV_BYTES = 1024 * 1024
MIN_FRAMES = 4800
MAX_FRAMES = 240000
MAX_WORDS = 500
MAX_RESULT_BYTES = 128 * 1024
MAX_MODEL_BYTES = 512 * 1024 * 1024
WORKER_TIMEOUT_SECONDS = 35
MODEL_INSTALL_MARKER = ".spriq-model.json"
MODEL_BASE_URL = "https://alphacephei.com/vosk/models/"
# The official catalog identifies these six exact small Apache-2.0 models:
# https://alphacephei.com/vosk/models . The publisher does not publish hashes
# on that catalog. These archive SHA-256 values match Git LFS metadata in
# rhasspy/vosk-models@e7ac2109d134b5f2404ba95389b2fb51916d4cab and
# localstack/vosk-models@a0cabdd6801bd201c783afcc096208cde59fa182.
# They provide reproducibility, not a publisher-signed attestation.
ASR_MODELS: dict[str, dict[str, str | None]] = {
    "en": {"model": "vosk-model-small-en-us-0.15", "locale": "en-US", "sha256": "30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498"},
    "de": {"model": "vosk-model-small-de-0.15", "locale": "de-DE", "sha256": "b7e53c90b1f0a38456f4cd62b366ecd58803cd97cd42b06438e2c131713d5e43"},
    "fr": {"model": "vosk-model-small-fr-0.22", "locale": "fr-FR", "sha256": "cabf6180e177eb9b3a9a9d43a437bd5e549f3a7d09525e5d69a3fed787be12ad"},
    "es": {"model": "vosk-model-small-es-0.42", "locale": "es-ES", "sha256": "09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f"},
    "zh": {"model": "vosk-model-small-cn-0.22", "locale": "zh-CN", "sha256": "3af8b0e7e0f835ae9d414ce5df580237a3cfb08d586c9fbbb0f7ff29ad5b14ba"},
    "ru": {"model": "vosk-model-small-ru-0.22", "locale": "ru-RU", "sha256": "961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4"},
}
LANGUAGE_ALIASES = {
    "en": "en", "en-us": "en", "en-gb": "en", "en-au": "en",
    "de": "de", "de-de": "de", "de-at": "de", "de-ch": "de",
    "fr": "fr", "fr-fr": "fr", "fr-ca": "fr", "fr-be": "fr", "fr-ch": "fr",
    "es": "es", "es-es": "es", "es-mx": "es", "es-ar": "es",
    "zh": "zh", "zh-cn": "zh", "zh-hans": "zh", "zh-tw": "zh",
    "ru": "ru", "ru-ru": "ru",
}
REQUIRED_MODEL_FILES = (
    "am/final.mdl", "conf/model.conf", "conf/mfcc.conf", "graph/HCLr.fst", "graph/Gr.fst",
)
_probe_lock = threading.Lock()
_probe_cache: tuple[str, float, bool] | None = None


def normalize_locale(locale: str) -> str:
    if type(locale) is not str:
        raise ValueError("Выберите поддерживаемый язык распознавания.")
    lang = LANGUAGE_ALIASES.get(locale.strip().lower().replace("_", "-"))
    if lang is None:
        raise ValueError("Поддерживаются русский, английский, немецкий, французский, испанский и китайский.")
    return lang


def speech_python() -> Path:
    configured = os.environ.get("SPRIQ_SPEECH_PYTHON")
    if configured:
        return Path(configured)
    return SPEECH_VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def _worker_env() -> dict[str, str]:
    env = os.environ.copy()
    # Do not let native linear algebra libraries start dozens of threads.
    env.update({"OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1",
                "MKL_NUM_THREADS": "1", "NUMEXPR_NUM_THREADS": "1",
                "SPRIQ_ASR_MODEL_DIR": str(MODEL_ROOT.resolve())})
    return env


def _process_options() -> dict[str, Any]:
    return {"creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0)} if os.name == "nt" else {}


def _engine_ready() -> bool:
    global _probe_cache
    interpreter = speech_python()
    if not interpreter.is_file():
        return False
    key = str(interpreter.resolve())
    with _probe_lock:
        now = time.monotonic()
        if _probe_cache is not None and _probe_cache[0] == key and now - _probe_cache[1] < 10:
            return _probe_cache[2]
        try:
            proc = subprocess.run(
                [str(interpreter), "-I", "-B", "-c", "import vosk; print('vosk-ready')"],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL,
                timeout=8, check=False, env=_worker_env(), **_process_options(),
            )
            ready = proc.returncode == 0 and b"vosk-ready" in proc.stdout
        except (OSError, subprocess.TimeoutExpired):
            ready = False
        _probe_cache = (key, time.monotonic(), ready)
        return ready


def model_dir(language: str) -> Path:
    """Only allow catalog IDs, never a request-supplied path."""
    if language not in ASR_MODELS:
        raise ValueError("Неизвестный язык распознавания.")
    return MODEL_ROOT / str(ASR_MODELS[language]["model"])


def model_url(language: str) -> str:
    if language not in ASR_MODELS:
        raise ValueError("Неизвестный язык распознавания.")
    return MODEL_BASE_URL + str(ASR_MODELS[language]["model"]) + ".zip"


def model_ready(language: str) -> bool:
    directory = model_dir(language)
    spec = ASR_MODELS[language]
    try:
        # Installation is atomic. The marker is written only after archive
        # validation/extraction. Check the essential components every time.
        if not directory.is_dir() or directory.is_symlink():
            return False
        marker_path = directory / MODEL_INSTALL_MARKER
        if not marker_path.is_file() or marker_path.stat().st_size > 8192:
            return False
        marker = json.loads(marker_path.read_text(encoding="utf-8"))
        digest = marker.get("archive_sha256")
        if (marker.get("model") != spec["model"] or marker.get("source_url") != model_url(language)
                or not isinstance(digest, str) or len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest)):
            return False
        if spec["sha256"] and digest != spec["sha256"]:
            return False
        for relative in REQUIRED_MODEL_FILES:
            file = directory / relative
            if (not file.is_file() or file.is_symlink() or not 1 <= file.stat().st_size <= MAX_MODEL_BYTES):
                return False
        return True
    except (OSError, ValueError, TypeError, AttributeError):
        return False


def get_asr_languages() -> dict[str, dict[str, Any]]:
    ready_models = {lang: model_ready(lang) for lang in ASR_MODELS}
    engine = _engine_ready() if any(ready_models.values()) else False
    return {lang: {"available": bool(engine and ready_models[lang]), "engine": "vosk",
                   "model": str(spec["model"])} for lang, spec in ASR_MODELS.items()}


def validate_wav(wav: bytes) -> bytes:
    """Strictly parse a bounded RIFF/WAVE PCM clip and return its PCM bytes."""
    if type(wav) is not bytes:
        raise ValueError("Требуется WAV-аудио.")
    if not 44 <= len(wav) <= MAX_WAV_BYTES:
        raise ValueError("Размер WAV должен быть не более 1 МиБ; пустые записи не принимаются.")
    if wav[:4] != b"RIFF" or wav[8:12] != b"WAVE" or struct.unpack_from("<I", wav, 4)[0] != len(wav) - 8:
        raise ValueError("Некорректный заголовок WAV.")
    position = 12
    fmt = None
    pcm = None
    while position < len(wav):
        if len(wav) - position < 8:
            raise ValueError("Повреждён фрагмент WAV.")
        chunk_id, count = struct.unpack_from("<4sI", wav, position)
        start = position + 8
        end = start + count
        next_position = end + (count & 1)
        if end > len(wav) or next_position > len(wav):
            raise ValueError("Запись WAV обрезана или повреждена.")
        if chunk_id == b"fmt ":
            if fmt is not None or not 16 <= count <= 64:
                raise ValueError("Некорректный формат WAV.")
            fmt = struct.unpack_from("<HHIIHH", wav, start)
        elif chunk_id == b"data":
            if pcm is not None:
                raise ValueError("WAV содержит повторяющиеся данные.")
            pcm = wav[start:end]
        position = next_position
    if fmt != (1, 1, SAMPLE_RATE, SAMPLE_RATE * 2, 2, 16) or pcm is None or len(pcm) % 2:
        raise ValueError("Нужен несжатый WAV PCM, 16 кГц, 16 бит, моно.")
    frames = len(pcm) // 2
    if not MIN_FRAMES <= frames <= MAX_FRAMES:
        raise ValueError("Длительность записи должна быть от 0,3 до 15 секунд.")
    return pcm


def _empty_result(language: str) -> dict[str, Any]:
    return {"transcript": "", "confidence": None, "words": [],
            "engine": "vosk", "locale": ASR_MODELS[language]["locale"]}


def _is_silent(pcm: bytes) -> bool:
    # Only detect near-digital silence. Quiet but nonzero speech is still passed
    # to the recognizer. Never assign silence a confidence or a guessed answer.
    return all(-32 <= value <= 32 for (value,) in struct.iter_unpack("<h", pcm))


def _normalize_worker_result(raw: Any, language: str, duration: float) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise RuntimeError("Распознавание не вернуло корректный результат.")
    transcript = raw.get("transcript")
    words = raw.get("words")
    if not isinstance(transcript, str) or len(transcript) > 16000 or not isinstance(words, list) or len(words) > MAX_WORDS:
        raise RuntimeError("Распознавание не вернуло корректный результат.")
    clean_words = []
    previous_end = 0.0
    for word in words:
        if not isinstance(word, dict) or type(word.get("text")) is not str or not word["text"].strip() or len(word["text"]) > 300:
            raise RuntimeError("Некорректные данные о распознанном слове.")
        start, end, confidence = word.get("start"), word.get("end"), word.get("confidence")
        if any(type(n) not in (int, float) or not math.isfinite(n) for n in (start, end, confidence)):
            raise RuntimeError("Некорректные метки времени распознавания.")
        # Allow a small numerical tolerance from the decoder; preserve the
        # timing explicitly instead of pretending it is a phoneme alignment.
        if start < -0.02 or start < previous_end - 0.05 or end < start or end > duration + 0.25 or not -0.001 <= confidence <= 1.001:
            raise RuntimeError("Некорректные границы слова в распознавании.")
        start = min(duration, max(0.0, float(start)))
        end = min(duration, max(start, float(end)))
        confidence = min(1.0, max(0.0, float(confidence)))
        clean_words.append({"text": word["text"].strip(), "start": round(start, 3),
                            "end": round(end, 3), "confidence": round(confidence, 4)})
        previous_end = end
    transcript = " ".join(transcript.split())
    if not transcript:
        return _empty_result(language)
    confidence = round(sum(w["confidence"] for w in clean_words) / len(clean_words), 4) if clean_words else None
    return {"transcript": transcript, "confidence": confidence, "words": clean_words,
            "engine": "vosk", "locale": ASR_MODELS[language]["locale"]}


def transcribe(wav: bytes, locale: str) -> dict[str, Any]:
    """Recognize free speech with no expected phrase, forced grammar, or network."""
    language = normalize_locale(locale)
    pcm = validate_wav(wav)
    if not model_ready(language) or not _engine_ready():
        raise RuntimeError("Локальная модель распознавания не установлена. Запустите установку Vosk.")
    if _is_silent(pcm):
        return _empty_result(language)
    try:
        process = subprocess.run(
            [str(speech_python().absolute()), "-I", "-B", str(Path(__file__).resolve()), "--worker", language],
            input=wav, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=WORKER_TIMEOUT_SECONDS,
            check=False, env=_worker_env(), **_process_options(),
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Распознавание заняло слишком много времени. Повторите запись.") from exc
    except OSError as exc:
        raise RuntimeError("Локальный распознаватель недоступен.") from exc
    if process.returncode != 0 or len(process.stdout) > MAX_RESULT_BYTES:
        raise RuntimeError("Не удалось распознать речь локально. Повторите запись.")
    try:
        result = json.loads(process.stdout.decode("utf-8"))
    except (ValueError, UnicodeError) as exc:
        raise RuntimeError("Распознавание не вернуло корректный результат.") from exc
    return _normalize_worker_result(result, language, len(pcm) / 2 / SAMPLE_RATE)


def _recognize_pcm(pcm: bytes, language: str) -> dict[str, Any]:
    # The worker imports only the inference package, and loads only the selected
    # known path. Model(model_name=...) and Model(lang=...) can auto-download,
    # so always use the validated local directory argument instead.
    from vosk import KaldiRecognizer, Model, SetLogLevel

    SetLogLevel(-1)
    model = Model(str(model_dir(language).resolve()))
    recognizer = KaldiRecognizer(model, SAMPLE_RATE)
    recognizer.SetWords(True)
    texts = []
    words = []

    def add_segment(encoded: str):
        result = json.loads(encoded)
        segment = result.get("text", "").strip()
        if segment:
            texts.append(segment)
        for word in result.get("result", []):
            words.append({"text": word["word"], "start": word["start"], "end": word["end"],
                          "confidence": word["conf"]})
        if len(words) > MAX_WORDS:
            raise RuntimeError("Слишком длинный ответ распознавателя.")

    for position in range(0, len(pcm), 8000):
        if recognizer.AcceptWaveform(pcm[position:position + 8000]):
            add_segment(recognizer.Result())
    add_segment(recognizer.FinalResult())
    return {"transcript": " ".join(texts), "words": words}


def _child_limits():
    # Windows lacks Python's resource module: bounded short clips, small
    # installed models, one worker per request, thread cap and parent timeout
    # still apply. Unix also imposes CPU/address-space bounds in the worker.
    if os.name != "nt":
        try:
            import resource
            resource.setrlimit(resource.RLIMIT_CPU, (30, 30))
            resource.setrlimit(resource.RLIMIT_AS, (3 * 1024**3, 3 * 1024**3))
        except (ImportError, OSError, ValueError):
            pass


def _worker_main(arguments: list[str]) -> int:
    if len(arguments) != 2 or arguments[0] != "--worker" or arguments[1] not in ASR_MODELS:
        return 2
    language = arguments[1]
    try:
        _child_limits()
        wav = sys.stdin.buffer.read(MAX_WAV_BYTES + 1)
        pcm = validate_wav(wav)
        if not model_ready(language):
            return 3
        result = _recognize_pcm(pcm, language)
        encoded = json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
        if len(encoded) > MAX_RESULT_BYTES:
            return 4
        sys.stdout.buffer.write(encoded)
        return 0
    except Exception:
        # Never log recognized words, audio data or user-provided filenames.
        return 5


if __name__ == "__main__":
    raise SystemExit(_worker_main(sys.argv[1:]))
