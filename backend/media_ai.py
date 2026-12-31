"""Bounded local audio/video transcription and image OCR, in a disposable process.

No user media is written to disk, passed as a path/URL, logged, or uploaded. Model
files and the dedicated interpreter must be installed explicitly by setup_media_ai.
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import os
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BACKEND_DIR.parent
MANIFEST_PATH = BACKEND_DIR / "media_ai_manifest.json"
MODEL_ROOT = Path(os.environ.get("SPRIQ_MEDIA_MODEL_DIR", str(BACKEND_DIR / "speech_models" / "media")))
MEDIA_VENV = BACKEND_DIR / "speech_runtime" / "media" / ".venv"
PREFLIGHT_VENV = BACKEND_DIR / "speech_runtime" / "media-preflight" / ".venv"
MODEL_MARKER = ".spriq-model.json"
MAX_MEDIA_BYTES = 25 * 1024 * 1024
MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_DURATION_SECONDS = 600
MIN_AUDIO_SECONDS = 0.3
SAMPLE_RATE = 16000
MAX_AUDIO_FRAMES = MAX_DURATION_SECONDS * SAMPLE_RATE
MAX_TRANSCRIPT_CHARS = 80_000
MAX_SEGMENTS = 2000
MAX_SEGMENT_CHARS = 1500
MAX_IMAGE_PIXELS = 16_000_000
MAX_IMAGE_SIDE = 6000
MAX_OCR_BOXES = 1000
MAX_RESULT_BYTES = 512 * 1024
MAX_MEDIA_WORKER_MEMORY = 3 * 1024**3
MIN_MEDIA_FREE_BYTES = {"transcription": 1800 * 1024**2, "ocr": 800 * 1024**2}
TRANSCRIBE_TIMEOUT_SECONDS = 240
OCR_TIMEOUT_SECONDS = 75
MEDIA_FORMATS = ("wav", "mp3", "m4a", "aac", "ogg", "opus", "flac", "mp4", "webm", "mov", "mkv", "avi")
IMAGE_FORMATS = ("png", "jpg", "jpeg", "webp", "bmp")
LANGUAGE_ALIASES = {
    "auto": None, "ru": "ru", "ru-ru": "ru",
    "en": "en", "en-us": "en", "en-gb": "en", "en-au": "en",
    "de": "de", "de-de": "de", "de-at": "de", "de-ch": "de",
    "fr": "fr", "fr-fr": "fr", "fr-ca": "fr", "fr-be": "fr", "fr-ch": "fr",
    "es": "es", "es-es": "es", "es-mx": "es", "es-ar": "es",
    "zh": "zh", "zh-cn": "zh", "zh-tw": "zh",
}
ACTUAL_LOCALES = {"ru": "ru-RU", "en": "en", "de": "de", "fr": "fr", "es": "es", "zh": "zh"}
SUPPORTED_MEDIA_LOCALES = ("auto", "ru-RU", "en-US", "de-DE", "fr-FR", "es-ES", "zh-CN")
_WORKER_SLOTS = threading.BoundedSemaphore(1)
_probe_lock = threading.Lock()
_probe_cache: tuple[str, float, dict[str, bool]] | None = None
_hash_lock = threading.Lock()
_hash_cache: dict[str, tuple[tuple, float, bool]] = {}


class MediaInvalid(ValueError):
    """Malformed or unsupported media / locale."""


class MediaTooLarge(MediaInvalid):
    """Input size, decoded duration, pixel or result limit exceeded."""


class MediaError(RuntimeError):
    """Local processing failed without exposing decoder internals."""


class MediaUnavailable(MediaError):
    """Optional pinned runtime or models not installed/valid."""


class MediaBusy(MediaError):
    """One memory-heavy worker is already active."""


def read_manifest() -> dict[str, Any]:
    try:
        if not MANIFEST_PATH.is_file() or MANIFEST_PATH.stat().st_size > 64 * 1024:
            raise ValueError("manifest unavailable")
        value = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        if value.get("schemaVersion") != 1 or not all(isinstance(value.get(k), dict) for k in ("transcription", "ocr", "runtime")):
            raise ValueError("invalid manifest")
        return value
    except (OSError, ValueError, TypeError, AttributeError) as exc:
        raise MediaUnavailable("Манифест локальных моделей недоступен.") from exc


def media_python() -> Path:
    configured = os.environ.get("SPRIQ_MEDIA_PYTHON")
    if configured:
        return Path(configured)
    relative = "Scripts/python.exe" if os.name == "nt" else "bin/python"
    canonical = MEDIA_VENV / relative
    # Verified preflight may be reused in place: Python venv entrypoints are not relocation-safe.
    return canonical if canonical.is_file() else PREFLIGHT_VENV / relative


def _spec(kind: str) -> dict[str, Any]:
    if kind not in {"transcription", "ocr"}:
        raise MediaInvalid("Неизвестный тип локальной модели.")
    return read_manifest()[kind]


def model_directory(kind: str) -> Path:
    return MODEL_ROOT / str(_spec(kind)["directory"])


def expected_marker(kind: str) -> dict[str, Any]:
    spec = _spec(kind)
    return {"schemaVersion": 1, "kind": kind, "repository": spec["repository"], "revision": spec["revision"],
            "files": {f["name"]: f["sha256"] for f in spec["files"]}}


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _verified(path: Path, size: int, digest: str) -> bool:
    try:
        if not path.is_file() or path.is_symlink() or path.stat().st_size != size:
            return False
        stat = path.stat()
        key = str(path.resolve())
        # Small metadata always fully hashed. Large weights: digest plus stat/samples, refreshed
        # at least every 300s; avoids a 484 MB re-read on every status refresh.
        if size < 8 * 1024 * 1024:
            return _sha256_file(path) == digest
        with path.open("rb") as handle:
            sample = bytearray()
            for offset in (0, max(0, size // 2 - 2048), max(0, size - 4096)):
                handle.seek(offset)
                sample.extend(handle.read(4096))
        identity = (stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns, digest, hashlib.sha256(sample).digest())
        now = time.monotonic()
        with _hash_lock:
            cached = _hash_cache.get(key)
            if cached and cached[0] == identity and now - cached[1] < 300:
                return cached[2]
            verified = _sha256_file(path) == digest
            _hash_cache[key] = (identity, now, verified)
            return verified
    except (OSError, ValueError):
        return False


def model_ready(kind: str) -> bool:
    try:
        spec = _spec(kind)
        directory = model_directory(kind)
        if not directory.is_dir() or directory.is_symlink() or not directory.resolve().is_relative_to(MODEL_ROOT.resolve()):
            return False
        marker = directory / MODEL_MARKER
        if not marker.is_file() or marker.is_symlink() or marker.stat().st_size > 16 * 1024:
            return False
        if json.loads(marker.read_text(encoding="utf-8")) != expected_marker(kind):
            return False
        return all(_verified(directory / f["name"], f["bytes"], f["sha256"]) for f in spec["files"])
    except (OSError, ValueError, TypeError, AttributeError, KeyError, MediaUnavailable):
        return False


def _worker_env() -> dict[str, str]:
    # Preserve only ordinary loader/locale paths; do not inherit API tokens or proxy settings.
    names = {"PATH", "SYSTEMROOT", "WINDIR", "PROGRAMFILES", "PROGRAMFILES(X86)", "TEMP", "TMP", "TMPDIR",
             "USERPROFILE", "HOME", "LOCALAPPDATA", "APPDATA", "LANG", "LC_ALL", "LD_LIBRARY_PATH"}
    env = {k: v for k, v in os.environ.items() if k.upper() in names}
    env.update({"HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1", "HF_HUB_DISABLE_TELEMETRY": "1",
                "DO_NOT_TRACK": "1", "TOKENIZERS_PARALLELISM": "false", "OMP_NUM_THREADS": "4",
                "OPENBLAS_NUM_THREADS": "1", "MKL_NUM_THREADS": "1", "NUMEXPR_NUM_THREADS": "1",
                "SPRIQ_MEDIA_MODEL_DIR": str(MODEL_ROOT.resolve())})
    return env


def _process_options() -> dict[str, Any]:
    return {"creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0)} if os.name == "nt" else {}


def _probe() -> dict[str, bool]:
    global _probe_cache
    interpreter = media_python()
    if not interpreter.is_file():
        return {"transcription": False, "ocr": False}
    key = str(interpreter.resolve())
    with _probe_lock:
        now = time.monotonic()
        if _probe_cache and _probe_cache[0] == key and now - _probe_cache[1] < 20:
            return _probe_cache[2]
        result = {"transcription": False, "ocr": False}
        try:
            proc = subprocess.run([str(interpreter.resolve()), "-I", "-B", str(Path(__file__).resolve()), "--probe"],
                                  stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                  timeout=15, check=False, env=_worker_env(), **_process_options())
            if proc.returncode == 0 and len(proc.stdout) <= 2048:
                raw = json.loads(proc.stdout)
                result = {k: raw.get(k) is True for k in result}
        except (OSError, subprocess.TimeoutExpired, ValueError, TypeError, AttributeError):
            pass
        _probe_cache = (key, time.monotonic(), result)
        return result


def media_status() -> dict[str, Any]:
    models = {k: model_ready(k) for k in ("transcription", "ocr")}
    probe = _probe() if any(models.values()) else {"transcription": False, "ocr": False}
    available = {k: bool(models[k] and probe[k]) for k in models}
    def reason(kind: str):
        return None if available[kind] else "model_not_installed" if not models[kind] else "runtime_unavailable"
    return {
        "transcription": {"available": available["transcription"], "engine": "faster-whisper", "model": "whisper-small",
                          "localOnly": True, "formats": list(MEDIA_FORMATS), "supportedLocales": list(SUPPORTED_MEDIA_LOCALES),
                          "maxBytes": MAX_MEDIA_BYTES, "maxDurationSeconds": MAX_DURATION_SECONDS,
                          "timeoutSeconds": TRANSCRIBE_TIMEOUT_SECONDS, "reason": reason("transcription")},
        "ocr": {"available": available["ocr"], "engine": "rapidocr", "model": "PP-OCRv5-mobile-ru-en",
                "localOnly": True, "formats": list(IMAGE_FORMATS), "supportedLocales": ["auto", "ru", "en"],
                "maxBytes": MAX_IMAGE_BYTES, "maxPixels": MAX_IMAGE_PIXELS, "timeoutSeconds": OCR_TIMEOUT_SECONDS,
                "reason": reason("ocr")},
    }


def _locale(value: str) -> str:
    if type(value) is not str or len(value) > 10:
        raise MediaInvalid("Выберите поддерживаемый язык записи или автоопределение.")
    key = value.strip().lower().replace("_", "-")
    if key not in LANGUAGE_ALIASES:
        raise MediaInvalid("Выберите поддерживаемый язык записи или автоопределение.")
    return LANGUAGE_ALIASES[key] or "auto"


def _ocr_locale(value: str) -> str:
    if type(value) is not str:
        raise MediaInvalid("Для OCR выберите русский, английский или авто.")
    key = value.strip().lower()
    if key in {"ru", "ru-ru", "auto"}:
        return key if key == "auto" else "ru"
    if key in {"en", "en-us", "en-gb"}:
        return "en"
    raise MediaInvalid("Для OCR выберите русский, английский или авто.")


def _check_raw(raw: bytes, limit: int) -> None:
    if type(raw) is not bytes or not raw:
        raise MediaInvalid("Выберите непустой поддерживаемый файл.")
    if len(raw) > limit:
        raise MediaTooLarge(f"Размер файла превышает {limit // (1024*1024)} МиБ.")


def _media_format(raw: bytes) -> tuple[str, str]:
    _check_raw(raw, MAX_MEDIA_BYTES)
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WAVE":
        return "wav", "wav"
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"AVI ":
        return "avi", "avi"
    if raw.startswith(b"fLaC"):
        return "flac", "flac"
    if raw.startswith(b"OggS"):
        return "ogg", "ogg"
    if raw.startswith(b"\x1a\x45\xdf\xa3"):
        return "matroska,webm", "webm/mkv"
    if len(raw) >= 12 and raw[4:8] in (b"ftyp", b"moov", b"mdat", b"wide", b"free"):
        box_size = int.from_bytes(raw[:4], "big")
        if box_size in (0, 1) or 8 <= box_size <= len(raw):
            return "mov", "mp4/m4a/mov"
    if raw.startswith(b"ID3"):
        return "mp3", "mp3"
    if len(raw) >= 3 and raw[0] == 0xFF and raw[1] & 0xE0 == 0xE0:
        if raw[1] & 0x06:
            return "mp3", "mp3"
        if raw[1] & 0xF0 == 0xF0:
            return "aac", "aac"
    raise MediaInvalid("Поддерживаются только файлы WAV, MP3, AAC/M4A, FLAC, OGG/Opus, MP4/MOV, WebM/MKV, AVI с аудио.")


def _image_format(raw: bytes) -> str:
    _check_raw(raw, MAX_IMAGE_BYTES)
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "PNG"
    if raw.startswith(b"\xff\xd8\xff"):
        return "JPEG"
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "WEBP"
    if len(raw) >= 14 and raw[:2] == b"BM":
        return "BMP"
    raise MediaInvalid("Для распознавания нужен PNG, JPEG, WebP или BMP.")


def _available_memory() -> int | None:
    """Physical/cgroup headroom only, without probing or terminating other AI processes."""
    if sys.platform.startswith("linux"):
        try:
            values = {}
            for line in Path("/proc/meminfo").read_text().splitlines():
                key, _, value = line.partition(":")
                if key in {"MemTotal", "MemAvailable"}:
                    values[key] = int(value.split()[0]) * 1024
            total, available = values["MemTotal"], values["MemAvailable"]
            # Honor both root and nested cgroup v1/v2 limits. Reclaim at most half the inactive file cache.
            pairs: set[tuple[Path, Path, Path]] = set()
            v2 = Path("/sys/fs/cgroup")
            v1 = v2 / "memory"
            pairs.add((v2 / "memory.max", v2 / "memory.current", v2 / "memory.stat"))
            pairs.add((v1 / "memory.limit_in_bytes", v1 / "memory.usage_in_bytes", v1 / "memory.stat"))
            try:
                for line in Path("/proc/self/cgroup").read_text().splitlines():
                    _, controllers, relative = line.split(":", 2)
                    if not controllers:
                        base = (v2 / relative.lstrip("/")).resolve()
                        if base.is_relative_to(v2.resolve()):
                            pairs.add((base/"memory.max",base/"memory.current",base/"memory.stat"))
                    elif "memory" in controllers.split(","):
                        base = (v1 / relative.lstrip("/")).resolve()
                        if base.is_relative_to(v1.resolve()):
                            pairs.add((base/"memory.limit_in_bytes",base/"memory.usage_in_bytes",base/"memory.stat"))
            except (OSError, ValueError):
                pass
            for limit_file, usage_file, stats_file in pairs:
                try:
                    limit = int(limit_file.read_text().strip())
                    usage = int(usage_file.read_text().strip())
                    if 0 < limit <= total:
                        reclaim = 0
                        try:
                            for line in stats_file.read_text().splitlines():
                                name, value = line.split()[:2]
                                if name in {"inactive_file", "total_inactive_file"}:
                                    reclaim = max(reclaim, int(value))
                        except (OSError, ValueError):
                            pass
                        available = min(available, max(0, limit - usage + reclaim//2))
                except (OSError, ValueError):
                    continue
            return max(0, available)
        except (OSError, ValueError, KeyError):
            return None
    if os.name == "nt":
        try:
            import ctypes as c
            class Memory(c.Structure):
                _fields_ = [("length", c.c_ulong), ("load", c.c_ulong)] + [
                    (n, c.c_ulonglong) for n in ("total_phys", "avail_phys", "total_page", "avail_page",
                                                 "total_virtual", "avail_virtual", "avail_extended")]
            data = Memory()
            data.length = c.sizeof(data)
            kernel = c.WinDLL("kernel32", use_last_error=True)
            kernel.GlobalMemoryStatusEx.argtypes = [c.POINTER(Memory)]
            kernel.GlobalMemoryStatusEx.restype = c.c_int
            if kernel.GlobalMemoryStatusEx(c.byref(data)):
                return int(data.avail_phys)
        except (OSError, ValueError, AttributeError):
            pass
    return None


def _check_memory(kind: str) -> None:
    available = _available_memory()
    if available is not None and available < MIN_MEDIA_FREE_BYTES[kind]:
        raise MediaBusy("Недостаточно свободной оперативной памяти для локального медиамодуля. Завершите другую тяжёлую задачу и повторите.")


def _resident_bytes(process: subprocess.Popen) -> int | None:
    """Best-effort hard stop on runaway resident/private memory, in addition to strict decoded limits."""
    try:
        if os.name == "nt":
            import ctypes
            from ctypes import wintypes
            class Counters(ctypes.Structure):
                _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD)] + [
                    (k, ctypes.c_size_t) for k in ("PeakWorkingSetSize", "WorkingSetSize", "QuotaPeakPagedPoolUsage",
                    "QuotaPagedPoolUsage", "QuotaPeakNonPagedPoolUsage", "QuotaNonPagedPoolUsage",
                    "PagefileUsage", "PeakPagefileUsage", "PrivateUsage")]
            counters = Counters()
            counters.cb = ctypes.sizeof(Counters)
            get_memory = ctypes.WinDLL("psapi.dll").GetProcessMemoryInfo
            get_memory.argtypes = [wintypes.HANDLE, ctypes.POINTER(Counters), wintypes.DWORD]
            get_memory.restype = wintypes.BOOL
            if get_memory(wintypes.HANDLE(int(process._handle)), ctypes.byref(counters), counters.cb):
                return max(counters.WorkingSetSize, counters.PrivateUsage)
        elif sys.platform.startswith("linux"):
            lines = Path(f"/proc/{process.pid}/status").read_text(encoding="ascii").splitlines()
            return sum(int(line.split()[1])*1024 for line in lines if line.startswith(("VmRSS:", "VmSwap:")))
    except (OSError, ValueError, AttributeError, ImportError):
        pass
    return None


def _run_worker(action: str, language: str, raw: bytes, timeout: int) -> dict[str, Any]:
    kind = "transcription" if action == "transcribe" else "ocr"
    if not model_ready(kind):
        raise MediaUnavailable("Подготовьте локальный медиамодуль и проверенные модели.")
    _check_memory(kind)
    if not _probe()[kind]:
        raise MediaUnavailable("Подготовьте локальный медиамодуль и проверенные модели.")
    if not _WORKER_SLOTS.acquire(blocking=False):
        raise MediaBusy("Локальная обработка медиа занята. Повторите немного позже.")
    process = None
    try:
        _check_memory(kind)
        process = subprocess.Popen(
            [str(media_python().resolve()), "-I", "-B", str(Path(__file__).resolve()), "--worker", action, language],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            env=_worker_env(), cwd=BACKEND_DIR, **_process_options())
        output = bytearray()
        overflow = threading.Event()
        writer_failed = threading.Event()
        reader_failed = threading.Event()
        def write_input():
            try:
                assert process.stdin is not None
                with process.stdin as target:
                    target.write(raw)
            except (OSError, ValueError):
                writer_failed.set()
        def read_output():
            try:
                assert process.stdout is not None
                with process.stdout as source:
                    while True:
                        block = source.read(32 * 1024)
                        if not block:
                            return
                        if len(output) + len(block) > MAX_RESULT_BYTES:
                            overflow.set()
                            return
                        output.extend(block)
            except (OSError, ValueError):
                reader_failed.set()
        writer = threading.Thread(target=write_input, daemon=True)
        reader = threading.Thread(target=read_output, daemon=True)
        writer.start()
        reader.start()
        deadline = time.monotonic() + timeout
        failure = None
        next_memory_check = 0.0
        while process.poll() is None:
            now = time.monotonic()
            if overflow.is_set():
                failure = "Результат медиамодуля превышает ограничение."
                break
            if now >= deadline:
                failure = "Локальная обработка заняла слишком много времени."
                break
            if now >= next_memory_check:
                next_memory_check = now + 0.25
                memory = _resident_bytes(process)
                if memory is not None and memory > MAX_MEDIA_WORKER_MEMORY:
                    failure = "Локальной обработке требуется слишком много памяти."
                    break
            time.sleep(0.04)
        if failure is not None:
            process.kill()
        process.wait(timeout=5)
        writer.join(2)
        reader.join(2)
        if failure is not None:
            raise MediaError(failure)
        if overflow.is_set() or writer_failed.is_set() or reader_failed.is_set() or reader.is_alive() or writer.is_alive():
            raise MediaError("Не удалось получить ограниченный ответ локального медиамодуля.")
        if process.returncode:
            raise MediaError("Локальная обработка не завершилась. Проверьте формат файла.")
        try:
            envelope = json.loads(output.decode("utf-8"))
        except (ValueError, UnicodeError) as exc:
            raise MediaError("Медиамодуль не вернул корректный результат.") from exc
        if not isinstance(envelope, dict):
            raise MediaError("Медиамодуль не вернул корректный результат.")
        if envelope.get("ok") is not True:
            code = envelope.get("code")
            if code == "too_large":
                raise MediaTooLarge("Превышено ограничение длительности, размеров или результата.")
            if code == "invalid":
                raise MediaInvalid("Файл повреждён, не содержит аудио или имеет неподдерживаемый формат.")
            if code == "unavailable":
                raise MediaUnavailable("Локальная модель или медиамодуль недоступны.")
            raise MediaError("Локальная обработка не смогла завершить распознавание.")
        result = envelope.get("result")
        if not isinstance(result, dict):
            raise MediaError("Медиамодуль не вернул корректный результат.")
        return result
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise MediaError("Не удалось запустить или завершить локальный медиамодуль.") from exc
    finally:
        if process is not None and process.poll() is None:
            try:
                process.kill()
                process.wait(timeout=5)
            except (OSError, subprocess.TimeoutExpired):
                pass
        if process is None or process.poll() is not None:
            _WORKER_SLOTS.release()
        else:
            # Keep the slot occupied if OS termination is delayed.
            def reap():
                while process.poll() is None:
                    try:
                        process.wait(timeout=5)
                    except (OSError, subprocess.TimeoutExpired):
                        continue
                _WORKER_SLOTS.release()
            threading.Thread(target=reap, daemon=True).start()


def _clean_text(value: Any, limit: int, empty: bool = True) -> str:
    if type(value) is not str or len(value) > limit or (not empty and not value.strip()):
        raise MediaError("Некорректный результат распознавания.")
    if any((ord(c) < 32 and c not in "\r\n\t") or 0xD800 <= ord(c) <= 0xDFFF for c in value):
        raise MediaError("Некорректные символы в результате распознавания.")
    return value


def _number(value: Any) -> float:
    if type(value) not in (int, float):
        raise MediaError("Некорректные границы распознавания.")
    try:
        out = float(value)
    except OverflowError as exc:
        raise MediaError("Некорректные границы распознавания.") from exc
    if not math.isfinite(out):
        raise MediaError("Некорректные границы распознавания.")
    return out


def _normalize_transcription(value: dict[str, Any], language: str) -> dict[str, Any]:
    duration = _number(value.get("durationSeconds"))
    if not MIN_AUDIO_SECONDS <= duration <= MAX_DURATION_SECONDS + 0.001:
        raise MediaError("Некорректная длительность распознавания.")
    detected = value.get("language")
    if type(detected) is not str or not 1 <= len(detected) <= 12 or not detected.replace("-", "").isascii() or not all(c.isalpha() or c=="-" for c in detected):
        raise MediaError("Некорректный код языка распознавания.")
    if language != "auto" and detected != language:
        raise MediaError("Распознанный язык не совпадает с выбранным.")
    segments = value.get("segments")
    if not isinstance(segments, list) or len(segments) > MAX_SEGMENTS:
        raise MediaError("Некорректные сегменты распознавания.")
    clean = []
    previous = 0.0
    size = 0
    for part in segments:
        if not isinstance(part, dict):
            raise MediaError("Некорректный сегмент распознавания.")
        start, end = _number(part.get("start")), _number(part.get("end"))
        text = _clean_text(part.get("text"), MAX_SEGMENT_CHARS, empty=False).strip()
        if start < -0.02 or start < previous - 0.15 or end < start or end > duration + 0.6:
            raise MediaError("Некорректные метки времени распознавания.")
        start = min(duration, max(0.0, start))
        end = min(duration, max(start, end))
        size += len(text) + 1
        if size > MAX_TRANSCRIPT_CHARS:
            raise MediaTooLarge("Слишком длинная расшифровка.")
        clean.append({"start": round(start, 3), "end": round(end, 3), "text": text})
        previous = end
    transcript = "\n".join(s["text"] for s in clean)
    return {"transcript": transcript, "language": detected, "locale": ACTUAL_LOCALES.get(detected, detected),
            "engine": "faster-whisper", "model": "whisper-small", "durationSeconds": round(duration, 3),
            "segments": clean, "truncated": False, "localOnly": True}


def transcribe_media(raw: bytes, locale: str = "auto") -> dict[str, Any]:
    language = _locale(locale)
    _, container = _media_format(raw)
    result = _normalize_transcription(_run_worker("transcribe", language, raw, TRANSCRIBE_TIMEOUT_SECONDS), language)
    return {**result, "format": container}


def _normalize_ocr(value: dict[str, Any], locale: str) -> dict[str, Any]:
    width, height = value.get("width"), value.get("height")
    if type(width) is not int or type(height) is not int or not 1 <= width <= MAX_IMAGE_SIDE or not 1 <= height <= MAX_IMAGE_SIDE or width*height > MAX_IMAGE_PIXELS:
        raise MediaError("Некорректный размер результата OCR.")
    lines = value.get("lines")
    if not isinstance(lines, list) or len(lines) > MAX_OCR_BOXES:
        raise MediaError("Некорректный результат OCR.")
    clean = []
    size = 0
    for line in lines:
        if not isinstance(line, dict):
            raise MediaError("Некорректная строка OCR.")
        text = _clean_text(line.get("text"), MAX_SEGMENT_CHARS, empty=False).strip()
        score = _number(line.get("score"))
        if not 0 <= score <= 1:
            raise MediaError("Некорректная оценка OCR.")
        size += len(text)+1
        if size > MAX_TRANSCRIPT_CHARS:
            raise MediaTooLarge("Слишком большой объём распознанного текста.")
        clean.append({"text": text, "score": round(score, 4)})
    return {"text": "\n".join(l["text"] for l in clean), "lines": clean, "width": width, "height": height,
            "locale": locale, "engine": "rapidocr", "model": "PP-OCRv5-mobile-ru-en",
            "localOnly": True, "truncated": False}


def extract_image_text(raw: bytes, locale: str = "ru") -> dict[str, Any]:
    language = _ocr_locale(locale)
    _image_format(raw)
    return _normalize_ocr(_run_worker("ocr", language, raw, OCR_TIMEOUT_SECONDS), language)


def _deny_network() -> None:
    import socket
    def denied(*_args, **_kwargs):
        raise RuntimeError("Network disabled in local media worker")
    socket.create_connection = denied
    socket.getaddrinfo = denied
    socket.socket.connect = denied
    socket.socket.connect_ex = denied
    socket.socket.sendto = denied


def _worker_limits() -> None:
    if os.name != "nt":
        try:
            import resource
            soft, hard = resource.getrlimit(resource.RLIMIT_AS)
            cap = 6 * 1024**3
            if soft != resource.RLIM_INFINITY:
                cap = min(cap, soft)
            if hard != resource.RLIM_INFINITY:
                cap = min(cap, hard)
            resource.setrlimit(resource.RLIMIT_AS, (cap, hard))
        except (ImportError, OSError, ValueError):
            pass


def _probe_worker() -> dict[str, bool]:
    import importlib
    from importlib.metadata import version
    specs = read_manifest()["runtime"]
    imports = {"transcription": ("av", "numpy", "ctranslate2", "onnxruntime", "faster_whisper"),
               "ocr": ("cv2", "numpy", "PIL", "onnxruntime", "rapidocr")}
    output = {}
    for kind, modules in imports.items():
        try:
            if not all(version(pkg) == pinned for pkg, pinned in specs[kind].items()):
                raise RuntimeError("incompatible runtime")
            for module in modules:
                importlib.import_module(module)
            output[kind] = True
        except Exception:
            output[kind] = False
    return output


def _decode_audio(raw: bytes):
    """Bounded custom AVIO, only known binary containers, first audio stream, no video decoding."""
    import av
    import numpy as np
    av.logging.set_level(av.logging.PANIC)
    demux, _ = _media_format(raw)
    options = {"protocol_whitelist": "pipe", "probesize": str(1024 * 1024), "analyzeduration": "3000000"}
    if demux == "mov":
        # Do not evaluate external QuickTime data references.
        options.update({"enable_drefs": "0", "use_absolute_path": "0"})
    resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
    parts = []
    count = 0

    def append_resampled(frames):
        nonlocal count
        for frame in frames or []:
            if frame.samples < 0 or count + frame.samples > MAX_AUDIO_FRAMES:
                raise MediaTooLarge("Слишком длинная аудиодорожка.")
            data = frame.to_ndarray().reshape(-1).copy()
            if data.size != frame.samples:
                raise MediaInvalid("Некорректный аудиоформат.")
            count += int(data.size)
            parts.append(data)
    try:
        with av.open(io.BytesIO(raw), mode="r", format=demux, options=options) as container:
            if container.duration is not None and float(container.duration) / av.time_base > MAX_DURATION_SECONDS + 1:
                raise MediaTooLarge("Длительность записи превышает 10 минут.")
            if not container.streams.audio:
                raise MediaInvalid("Файл не содержит аудиодорожки.")
            if len(container.streams) > 24:
                raise MediaInvalid("Слишком много потоков в медиаконтейнере.")
            stream = container.streams.audio[0]
            if stream.duration is not None and stream.time_base is not None:
                seconds = float(stream.duration * stream.time_base)
                if math.isfinite(seconds) and seconds > MAX_DURATION_SECONDS + 1:
                    raise MediaTooLarge("Длительность аудиодорожки превышает 10 минут.")
            for frame in container.decode(audio=0):
                if not 8000 <= frame.sample_rate <= 192000 or not 1 <= len(frame.layout.channels) <= 8 or frame.samples > 262144:
                    raise MediaInvalid("Неподдерживаемые параметры аудиодорожки.")
                frame.pts = None
                append_resampled(resampler.resample(frame))
            append_resampled(resampler.resample(None))
    except (av.error.FFmpegError, OSError, ValueError) as exc:
        if isinstance(exc, MediaInvalid):
            raise
        raise MediaInvalid("Не удалось декодировать аудиодорожку.") from exc
    if count < int(MIN_AUDIO_SECONDS * SAMPLE_RATE) or not parts:
        raise MediaInvalid("Аудиозапись слишком короткая или пустая.")
    pcm = np.concatenate(parts).astype(np.float32) / 32768.0
    return pcm


def _transcribe_worker(raw: bytes, language: str) -> dict[str, Any]:
    import numpy as np
    from faster_whisper import WhisperModel

    if not model_ready("transcription"):
        raise MediaUnavailable("Модель расшифровки не установлена.")
    pcm = _decode_audio(raw)
    duration = pcm.size / SAMPLE_RATE
    if float(np.max(np.abs(pcm))) <= (32 / 32768):
        return {"language": language if language != "auto" else "und", "durationSeconds": duration, "segments": []}
    try:
        model = WhisperModel(str(model_directory("transcription").resolve()), device="cpu",
                             compute_type="int8", cpu_threads=4, num_workers=1, local_files_only=True)
    except Exception as exc:
        raise MediaUnavailable("Модель расшифровки не загрузилась.") from exc
    segments, info = model.transcribe(pcm, language=None if language == "auto" else language,
                                      beam_size=3, vad_filter=True, condition_on_previous_text=False,
                                      temperature=0.0, word_timestamps=False)
    result = []
    size = 0
    for segment in segments:
        text = segment.text.strip()
        if not text:
            continue
        if len(result) >= MAX_SEGMENTS or len(text) > MAX_SEGMENT_CHARS:
            raise MediaTooLarge("Слишком большой объём расшифровки.")
        size += len(text)+1
        if size > MAX_TRANSCRIPT_CHARS:
            raise MediaTooLarge("Слишком большой объём расшифровки.")
        result.append({"text": text, "start": float(segment.start), "end": float(segment.end)})
    actual_language = language if language != "auto" else str(info.language) if result else "und"
    return {"language": actual_language, "durationSeconds": duration, "segments": result}


def _image_rgb(raw: bytes):
    import warnings
    from PIL import Image, ImageOps, UnidentifiedImageError
    import numpy as np
    expected = _image_format(raw)
    Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(raw), formats=[expected]) as img:
                width, height = img.size
                if width*height > MAX_IMAGE_PIXELS or max(width,height) > MAX_IMAGE_SIDE:
                    raise MediaTooLarge("Изображение слишком большое.")
                if getattr(img, "n_frames", 1) != 1:
                    raise MediaInvalid("Анимированные изображения не поддерживаются.")
                img.load()
                normalized = ImageOps.exif_transpose(img)
                if "A" in normalized.mode or normalized.info.get("transparency") is not None:
                    rgba = normalized.convert("RGBA")
                    canvas = Image.new("RGBA", rgba.size, "white")
                    canvas.alpha_composite(rgba)
                    normalized = canvas.convert("RGB")
                else:
                    normalized = normalized.convert("RGB")
                width, height = normalized.size
                return np.asarray(normalized)[:, :, ::-1].copy(), width, height
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise MediaTooLarge("Изображение слишком большое.") from exc
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as exc:
        if isinstance(exc, MediaInvalid):
            raise
        raise MediaInvalid("Изображение не удалось прочитать.") from exc


def _group_ocr_lines(boxes, texts, scores) -> list[dict[str, Any]]:
    """RapidOCR boxes may be words. Recombine horizontal boxes by vertical overlap."""
    items = []
    if not (len(boxes) == len(texts) == len(scores)) or len(texts) > MAX_OCR_BOXES:
        raise MediaTooLarge("Слишком много фрагментов OCR или результат повреждён.")
    for box, text, score in zip(boxes, texts, scores):
        text = _clean_text(text, MAX_SEGMENT_CHARS).strip()
        if not text:
            continue
        points = list(box)
        if len(points) != 4:
            raise MediaError("Некорректная геометрия OCR.")
        xs = [_number(float(p[0])) for p in points]
        ys = [_number(float(p[1])) for p in points]
        confidence = _number(float(score))
        if not 0 <= confidence <= 1:
            raise MediaError("Некорректная оценка OCR.")
        top, bottom = min(ys), max(ys)
        items.append({"x": min(xs), "top": top, "bottom": bottom, "y": (top+bottom)/2, "text": text, "score": confidence})
    items.sort(key=lambda i: (i["y"], i["x"]))
    groups: list[list[dict[str, Any]]] = []
    for item in items:
        chosen = None
        best = math.inf
        for group in groups:
            top = sum(g["top"] for g in group)/len(group)
            bottom = sum(g["bottom"] for g in group)/len(group)
            overlap = min(bottom,item["bottom"])-max(top,item["top"])
            same_row = overlap >= 0.4*max(1.0, min(bottom-top,item["bottom"]-item["top"]))
            distance = abs((top+bottom)/2-item["y"])
            if same_row and distance < best:
                chosen, best = group, distance
        if chosen is None:
            groups.append([item])
        else:
            chosen.append(item)
    groups.sort(key=lambda group: sum(g["y"] for g in group)/len(group))
    result = []
    for group in groups:
        group.sort(key=lambda x: x["x"])
        text = " ".join(x["text"] for x in group)
        if len(text) > MAX_SEGMENT_CHARS:
            raise MediaTooLarge("Слишком длинная строка OCR.")
        score = sum(x["score"]*len(x["text"]) for x in group)/sum(len(x["text"]) for x in group)
        result.append({"text": text, "score": score})
    return result


def _ocr_worker(raw: bytes, locale: str) -> dict[str, Any]:
    from rapidocr import RapidOCR, OCRVersion, ModelType
    from rapidocr.utils.download_file import DownloadFile
    if not model_ready("ocr"):
        raise MediaUnavailable("Модели OCR не установлены.")
    def no_download(*_args, **_kwargs):
        raise MediaUnavailable("Модель OCR требует явной локальной установки.")
    # Even a package code path for missing dictionaries/fonts/models cannot download at inference.
    DownloadFile.run = staticmethod(no_download)
    image, width, height = _image_rgb(raw)
    root = model_directory("ocr").resolve()
    selected = "en" if locale == "en" else "cyrillic"
    params = {
        "Global.log_level": "error", "Global.model_root_dir": str(root), "Global.max_side_len": 2400,
        "Global.return_word_box": False,
        "Det.model_path": str(root / "ch_PP-OCRv5_det_mobile.onnx"),
        "Det.ocr_version": OCRVersion.PPOCRV5, "Det.model_type": ModelType.MOBILE, "Det.max_candidates": MAX_OCR_BOXES,
        "Cls.model_path": str(root / "ch_PP-LCNet_x0_25_textline_ori_cls_mobile.onnx"),
        "Cls.ocr_version": OCRVersion.PPOCRV5, "Cls.model_type": ModelType.MOBILE,
        "Rec.model_path": str(root / f"{selected}_PP-OCRv5_rec_mobile.onnx"),
        "Rec.ocr_version": OCRVersion.PPOCRV5, "Rec.model_type": ModelType.MOBILE, "Rec.lang_type": selected,
        "Rec.rec_batch_num": 4,
        "EngineConfig.onnxruntime.intra_op_num_threads": 2, "EngineConfig.onnxruntime.inter_op_num_threads": 1,
    }
    output = RapidOCR(params=params)(image)
    if output.txts is None or len(output.txts) == 0:
        return {"width": width, "height": height, "lines": []}
    if output.boxes is None or output.scores is None:
        raise MediaError("Локальная модель не вернула корректные фрагменты.")
    return {"width": width, "height": height, "lines": _group_ocr_lines(output.boxes, output.txts, output.scores)}


def _worker_main(args: list[str]) -> int:
    _deny_network()
    _worker_limits()
    if args == ["--probe"]:
        sys.stdout.buffer.write(json.dumps(_probe_worker(), separators=(",", ":")).encode("utf-8"))
        return 0
    try:
        if len(args) != 3 or args[0] != "--worker" or args[1] not in {"transcribe", "ocr"}:
            raise MediaInvalid("Некорректный запрос медиамодуля.")
        action, language = args[1:]
        limit = MAX_MEDIA_BYTES if action == "transcribe" else MAX_IMAGE_BYTES
        raw = sys.stdin.buffer.read(limit+1)
        _check_raw(raw, limit)
        if action == "transcribe":
            result = _transcribe_worker(raw, _locale(language))
        else:
            result = _ocr_worker(raw, _ocr_locale(language))
        payload = json.dumps({"ok": True, "result": result}, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
        if len(payload) > MAX_RESULT_BYTES:
            raise MediaTooLarge("Слишком большой результат.")
    except MediaTooLarge:
        payload = b'{"ok":false,"code":"too_large"}'
    except MediaInvalid:
        payload = b'{"ok":false,"code":"invalid"}'
    except (MediaUnavailable, ImportError):
        payload = b'{"ok":false,"code":"unavailable"}'
    except Exception:
        payload = b'{"ok":false,"code":"error"}'
    sys.stdout.buffer.write(payload)
    return 0


if __name__ == "__main__":
    raise SystemExit(_worker_main(sys.argv[1:]))
