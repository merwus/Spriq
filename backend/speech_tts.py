"""Optional, local Piper TTS. The application never installs or downloads voices.

Piper runs as a separate GPL CLI process, not as an import in the API process.
Text is passed on stdin; the only transient output is a private temporary WAV.
"""
from __future__ import annotations

from collections import OrderedDict
from functools import lru_cache
import hashlib
import io
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
import time
from threading import RLock
import unicodedata
import wave

BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "speech_models" / "tts"
VENV_DIR = BASE_DIR / ".speech-venv"
MANIFEST_PATH = BASE_DIR / "speech_tts_manifest.json"
_MANIFEST = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
_VOICES = {voice["locale"]: voice for voice in _MANIFEST["voices"]}
_ALIASES = {locale.casefold(): actual for locale, actual in _MANIFEST["aliases"].items()}

MAX_TEXT_CHARS = 500
MIN_RATE = 0.65
MAX_RATE = 1.3
MAX_WAV_BYTES = 16 * 1024 * 1024
MAX_CACHE_BYTES = 24 * 1024 * 1024
MAX_CACHE_ENTRIES = 48
TTS_TIMEOUT_SECONDS = 60

_G2PW_REQUIRED = {"g2pw.onnx", "config.py", "POLYPHONIC_CHARS.txt", "MONOPHONIC_CHARS.txt"}
_G2PW_OPTIONAL = {"bopomofo_to_pinyin_wo_tune_dict.json", "char_bopomofo_dict.json", "bert-base-chinese_s2t_dict.txt"}

# Execute the actual Piper CLI entry point, but reject network access inside the
# subprocess and constrain ONNX session thread pools. This protects the API even
# if a local resource is removed between verification and inference.
_OFFLINE_CLI = """import runpy, socket, urllib.request
def _offline(*args, **kwargs):
    raise RuntimeError('Network access disabled for local TTS')
urllib.request.urlopen = _offline
socket.create_connection = _offline
socket.socket.connect = _offline
socket.socket.connect_ex = _offline
import onnxruntime as _ort
_make_options = _ort.SessionOptions
def _bounded_options():
    opts = _make_options()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    return opts
_ort.SessionOptions = _bounded_options
runpy.run_module('piper_tts', run_name='__main__', alter_sys=True)
"""

_CACHE: OrderedDict[tuple[str, str, float], bytes] = OrderedDict()
_CACHE_SIZE = 0
_CACHE_LOCK = RLock()


def _site_packages() -> list[Path]:
    base = VENV_DIR.resolve()
    if os.name == "nt":
        return [base / "Lib" / "site-packages"]
    return list((base / "lib").glob("python*/site-packages"))


def _piper_python() -> Path | None:
    base = VENV_DIR.resolve()
    executable = base / "Scripts" / "python.exe" if os.name == "nt" else base / "bin" / "python"
    site_packages = _site_packages()
    if not executable.is_file():
        return None
    version = _MANIFEST["piperVersion"]
    if not any((path / f"piper_tts-{version}.dist-info").is_dir() and all((path / package).is_dir() for package in ("piper_tts", "onnxruntime", "numpy", "pathvalidate")) for path in site_packages):
        return None
    return executable


@lru_cache(maxsize=128)
def _hash_matches(path: str, size: int, mtime_ns: int, ctime_ns: int, sha256: str, epoch: int, sample: str) -> bool:
    # Stat fields are part of the key: a file change triggers fresh verification.
    del size, mtime_ns, ctime_ns, epoch, sample
    try:
        with open(path, "rb") as stream:
            return hashlib.file_digest(stream, "sha256").hexdigest() == sha256
    except OSError:
        return False


def _verified(path: Path, entry: dict) -> bool:
    try:
        info = path.stat()
        if not path.is_file() or info.st_size != entry["size"]:
            return False
        # Small metadata/config files are always checked (including g2pW's
        # upstream config.py). Large immutable weights use stat-keyed hashing
        # with a periodic refresh to also detect same-timestamp corruption.
        if info.st_size <= 1024 * 1024:
            with path.open("rb") as stream:
                return hashlib.file_digest(stream, "sha256").hexdigest() == entry["sha256"]
        # Sample beginning, center and end even when Windows reports unchanged
        # timestamps. A full digest is refreshed every five minutes regardless.
        sampled = hashlib.blake2b(digest_size=16)
        with path.open("rb") as stream:
            for offset in (0, (info.st_size - 4096) // 2, info.st_size - 4096):
                stream.seek(offset)
                sampled.update(stream.read(4096))
        return _hash_matches(str(path.resolve()), info.st_size, info.st_mtime_ns, info.st_ctime_ns, entry["sha256"], int(time.monotonic() // 300), sampled.hexdigest())
    except (OSError, KeyError, TypeError):
        return False


def _chinese_ready() -> bool:
    extra = _MANIFEST["chinese"]
    if not any(all((site / package).is_dir() for package in ("g2pw", "transformers", "unicode_rbnf", "sentence_stream")) for site in _site_packages()):
        return False
    try:
        path = MODEL_DIR / "g2pW"
        marker = json.loads((path / "verified.json").read_text(encoding="utf-8"))
        if marker["archiveSha256"] != extra["g2pw"]["sha256"]:
            return False
        files = marker["files"]
        if not _G2PW_REQUIRED.issubset(files) or not set(files).issubset(_G2PW_REQUIRED | _G2PW_OPTIONAL):
            return False
        pinned_files = extra["g2pw"].get("files")
        if pinned_files is not None and files != pinned_files:
            return False
        if not all(_verified(path / name, entry) for name, entry in files.items()):
            return False
        return all(_verified(MODEL_DIR / entry["name"], entry) for entry in extra["bert"]["files"])
    except (OSError, ValueError, KeyError, TypeError):
        return False


def _voice_ready(voice: dict, python: Path | None) -> bool:
    if python is None:
        return False
    if not all(_verified(MODEL_DIR / item["name"], item) for item in voice["files"]):
        return False
    return voice["locale"] != "zh-CN" or _chinese_ready()


def get_tts_voices() -> dict[str, dict]:
    """One entry per supported requested locale, with the *actual* voice locale."""
    python = _piper_python()
    available = {locale: _voice_ready(voice, python) for locale, voice in _VOICES.items()}
    return {
        requested: {
            "available": available[actual],
            "voice": _VOICES[actual]["voice"],
            "locale": actual,
            "engine": "piper",
            "model": _VOICES[actual]["id"],
        }
        for requested, actual in _MANIFEST["aliases"].items()
    }


def _validate_request(text: str, locale: str, rate: float) -> tuple[str, str, float]:
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT_CHARS:
        raise ValueError("Text must contain between 1 and 500 Unicode characters")
    if any(unicodedata.category(char) in {"Cc", "Cs"} and char not in "\r\n\t" for char in text):
        raise ValueError("Text contains unsupported control characters")
    if "[[" in text or "]]" in text:
        raise ValueError("Raw phoneme injection is not supported")
    if not isinstance(locale, str) or locale.casefold() not in _ALIASES:
        raise ValueError("Unsupported speech locale")
    if isinstance(rate, bool) or not isinstance(rate, (float, int)) or not MIN_RATE <= rate <= MAX_RATE or not math.isfinite(rate):
        raise ValueError("Speech rate must be between 0.65 and 1.3")
    normalized = unicodedata.normalize("NFC", " ".join(text.split()))
    if not normalized:
        raise ValueError("Text is empty")
    return normalized, _ALIASES[locale.casefold()], float(rate)


def _cached(key: tuple[str, str, float]) -> bytes | None:
    with _CACHE_LOCK:
        data = _CACHE.get(key)
        if data is not None:
            _CACHE.move_to_end(key)
        return data


def _remember(key: tuple[str, str, float], data: bytes) -> None:
    global _CACHE_SIZE
    if len(data) > MAX_CACHE_BYTES or MAX_CACHE_ENTRIES <= 0:
        return
    with _CACHE_LOCK:
        previous = _CACHE.pop(key, None)
        if previous is not None:
            _CACHE_SIZE -= len(previous)
        _CACHE[key] = data
        _CACHE_SIZE += len(data)
        while len(_CACHE) > MAX_CACHE_ENTRIES or _CACHE_SIZE > MAX_CACHE_BYTES:
            _, old = _CACHE.popitem(last=False)
            _CACHE_SIZE -= len(old)


def _validate_wav(data: bytes) -> bytes:
    if len(data) > MAX_WAV_BYTES or len(data) < 44:
        raise RuntimeError("Piper produced an invalid WAV")
    try:
        with wave.open(io.BytesIO(data), "rb") as audio:
            if audio.getnchannels() != 1 or audio.getsampwidth() != 2 or audio.getframerate() != 22050:
                raise RuntimeError("Piper produced an unexpected audio format")
            frames = audio.getnframes()
            samples = audio.readframes(frames)
            if frames < 1 or len(samples) != frames * 2 or not any(samples):
                raise RuntimeError("Piper produced empty or silent audio")
    except (wave.Error, EOFError) as exc:
        raise RuntimeError("Piper produced an invalid WAV") from exc
    return data


def _run_piper(text: str, voice: dict, rate: float, python: Path) -> bytes:
    model = (MODEL_DIR / (voice["id"] + ".onnx")).resolve()
    config = (MODEL_DIR / (voice["id"] + ".onnx.json")).resolve()
    directory = MODEL_DIR.resolve()
    env = os.environ.copy()
    # Do not let an externally configured Python path or online HF cache override
    # the explicit local models. The child must use UTF-8 even on Windows.
    env.pop("PYTHONPATH", None)
    env.pop("PYTHONHOME", None)
    env.update({
        "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8", "PYTHONNOUSERSITE": "1",
        "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1", "HF_HUB_DISABLE_TELEMETRY": "1",
        "TOKENIZERS_PARALLELISM": "false", "OMP_NUM_THREADS": "2",
        "OPENBLAS_NUM_THREADS": "1", "MKL_NUM_THREADS": "1",
        "NUMEXPR_NUM_THREADS": "1",
    })
    with tempfile.TemporaryDirectory(prefix="spriq-tts-") as temp:
        output = Path(temp) / "output.wav"
        command = [
            str(python), "-I", "-X", "utf8", "-c", _OFFLINE_CLI,
            "-m", str(model), "-c", str(config), "-f", str(output),
            "--length-scale", format(1.0 / rate, ".8g"),
            "--extra-models-dir", str(directory),
        ]
        kwargs = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
        try:
            completed = subprocess.run(
                command, input=(text + "\n").encode("utf-8"),
                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, cwd=directory,
                env=env, shell=False, timeout=TTS_TIMEOUT_SECONDS, check=False,
                **kwargs,
            )
        except subprocess.TimeoutExpired as exc:
            raise RuntimeError("Local speech synthesis timed out") from exc
        except OSError as exc:
            raise RuntimeError("Unable to start local Piper") from exc
        # Don't return or log process stderr: upstream diagnostics may include
        # text supplied by an individual learner.
        if completed.returncode != 0:
            raise RuntimeError("Local Piper could not synthesize the text")
        try:
            if not output.is_file() or output.stat().st_size > MAX_WAV_BYTES:
                raise RuntimeError("Piper output is missing or too large")
            data = output.read_bytes()
        except OSError as exc:
            raise RuntimeError("Could not read local speech output") from exc
        return _validate_wav(data)


def synthesize(text: str, locale: str, rate: float = 1.0) -> bytes:
    """Return bounded, nonempty mono PCM WAV for the requested locale.

    Raises ValueError for invalid input, RuntimeError for unavailable/failure.
    The router owns request concurrency; this module additionally bounds its
    process runtime, model threads, output and in-memory LRU.
    """
    normalized, actual, speed = _validate_request(text, locale, rate)
    voice = _VOICES[actual]
    python = _piper_python()
    if python is None or not _voice_ready(voice, python):
        raise RuntimeError("Local speech voice is not installed")
    key = (voice["id"], normalized, speed)
    data = _cached(key)
    if data is not None:
        return data
    data = _run_piper(normalized, voice, speed, python)
    _remember(key, data)
    return data
