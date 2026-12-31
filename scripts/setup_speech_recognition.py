"""Explicit installer for the six small Apache-2.0 Vosk ASR models.

Run: python scripts/setup_speech_recognition.py
Optional: --languages en de fr es zh ru
Optional: --mirror (fixed Rhasspy mirror revision, identical pinned SHA-256)
Inference never invokes this script. No arbitrary download URL is accepted.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import stat
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from speech_asr import ASR_MODELS, MODEL_INSTALL_MARKER, MODEL_ROOT, REQUIRED_MODEL_FILES, model_ready, model_url

MIRROR_BASE = "https://huggingface.co/rhasspy/vosk-models/resolve/e7ac2109d134b5f2404ba95389b2fb51916d4cab/"
MIRROR_BASE_RU = "https://huggingface.co/localstack/vosk-models/resolve/a0cabdd6801bd201c783afcc096208cde59fa182/"
MIRROR_CDN_HOSTS = {"us.aws.cdn.hf.co", "eu.aws.cdn.hf.co", "cas-bridge.xethub.hf.co", "cdn-lfs.huggingface.co", "cdn-lfs-us-1.hf.co", "cdn-lfs-us-2.hf.co", "cdn-lfs-eu-1.hf.co"}
MAX_ARCHIVE_BYTES = 64 * 1024 * 1024
MAX_EXTRACTED_BYTES = 512 * 1024 * 1024
MAX_MEMBER_BYTES = 256 * 1024 * 1024
MAX_MEMBERS = 4000
CHUNK = 256 * 1024
WINDOWS_DEVICES = {"CON", "PRN", "AUX", "NUL"} | {f"COM{i}" for i in range(1, 10)} | {f"LPT{i}" for i in range(1, 10)}


class InstallError(RuntimeError):
    pass


def _official_url(url: str, expected_filename: str) -> bool:
    parsed = urllib.parse.urlsplit(url)
    return (parsed.scheme == "https" and parsed.hostname == "alphacephei.com"
            and parsed.username is None and parsed.password is None and parsed.port in (None, 443)
            and parsed.path in (f"/vosk/models/{expected_filename}", f"/kaldi/models/{expected_filename}")
            and not parsed.query and not parsed.fragment)


class OfficialRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, filename: str):
        super().__init__()
        self.filename = filename

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not _official_url(newurl, self.filename):
            raise InstallError("Сервер предложил перенаправление за пределы официального каталога Vosk.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def mirror_url(language: str) -> str:
    if language not in ASR_MODELS:
        raise ValueError("Unknown model language")
    return (MIRROR_BASE_RU if language == "ru" else MIRROR_BASE) + language + "/" + str(ASR_MODELS[language]["model"]) + ".zip"


def _mirror_url_allowed(url: str, language: str) -> bool:
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.username is not None or parsed.password is not None or parsed.port not in (None, 443) or parsed.fragment:
        return False
    if parsed.hostname == "huggingface.co":
        return parsed.path == urllib.parse.urlsplit(mirror_url(language)).path
    # Hugging Face may return a signed URL for the pinned LFS object. Only
    # fixed known artifact hosts are accepted; the archive digest is checked
    # independently before any extraction. Don't record signed URL secrets.
    return parsed.hostname in MIRROR_CDN_HOSTS and bool(parsed.path and parsed.query)


class MirrorRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, language: str):
        super().__init__()
        self.language = language

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not _mirror_url_allowed(newurl, self.language):
            raise InstallError("Unapproved model mirror redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download_archive(language: str, destination: Path, mirror: bool = False) -> tuple[str, int]:
    spec = ASR_MODELS[language]
    filename = str(spec["model"]) + ".zip"
    url = mirror_url(language) if mirror else model_url(language)
    allowed = (lambda candidate: _mirror_url_allowed(candidate, language)) if mirror else (lambda candidate: _official_url(candidate, filename))
    if not allowed(url):
        raise InstallError("Unapproved model download URL")
    opener = urllib.request.build_opener(MirrorRedirect(language) if mirror else OfficialRedirect(filename))
    last: Exception | None = None
    for attempt in range(3):
        try:
            request_url = url + f"?download=true&spriq={time.time_ns()}" if mirror else url
            request = urllib.request.Request(request_url, headers={"User-Agent": "Spriq offline speech setup/1.0", "Accept": "application/zip"})
            digest = hashlib.sha256()
            count = 0
            started = time.monotonic()
            with opener.open(request, timeout=30) as response, destination.open("wb") as target:
                if not allowed(response.geturl()):
                    raise InstallError("Получен архив не из официального каталога Vosk.")
                raw_len = response.headers.get("Content-Length")
                if raw_len is not None:
                    try:
                        declared = int(raw_len)
                    except ValueError as exc:
                        raise InstallError("Некорректный размер архива.") from exc
                    if not 0 < declared <= MAX_ARCHIVE_BYTES:
                        raise InstallError("Размер архива превышает ограничение.")
                else:
                    declared = None
                while True:
                    if time.monotonic() - started > 240:
                        raise TimeoutError("Превышено время загрузки модели.")
                    block = response.read(CHUNK)
                    if not block:
                        break
                    count += len(block)
                    if count > MAX_ARCHIVE_BYTES:
                        raise InstallError("Архив превышает ограничение 64 МиБ.")
                    digest.update(block)
                    target.write(block)
                if declared is not None and count != declared:
                    raise OSError("Архив загружен не полностью.")
            sha256 = digest.hexdigest()
            if spec["sha256"] and sha256 != spec["sha256"]:
                raise InstallError(f"Контрольная сумма SHA-256 не совпадает для {filename}.")
            if count == 0:
                raise InstallError("Получен пустой архив.")
            return sha256, count
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last = exc
            if attempt < 2:
                time.sleep(2 * (attempt + 1))
    raise InstallError(f"Не удалось загрузить модель {language}: {last}") from last


def _member_parts(name: str, model: str) -> tuple[str, ...]:
    # Validate raw ZIP names before path normalization. Zip names are POSIX.
    if not name or "\\" in name or "\x00" in name or name.startswith("/") or re.match(r"^[A-Za-z]:", name):
        raise InstallError("Недопустимый путь в архиве.")
    stripped = name[:-1] if name.endswith("/") else name
    parts = tuple(stripped.split("/"))
    if not parts or parts[0] != model or any(not p or p in {".", ".."} or ":" in p or p.endswith((" ", "."))
                  or p.split(".")[0].upper() in WINDOWS_DEVICES or any(ord(c) < 32 or c in '<>"|?*' for c in p)
                  for p in parts):
        raise InstallError("Архив содержит путь вне папки модели или небезопасное имя.")
    if PurePosixPath(stripped).is_absolute():
        raise InstallError("Абсолютный путь в архиве запрещён.")
    return parts


def extract_archive(archive_path: Path, staging: Path, model: str) -> Path:
    """Extract a ZIP into an empty staging directory, never directly into live models."""
    total = 0
    seen: set[str] = set()
    staging = staging.resolve()
    try:
        with zipfile.ZipFile(archive_path) as archive:
            members = archive.infolist()
            if not 1 <= len(members) <= MAX_MEMBERS:
                raise InstallError("Архив содержит недопустимое количество файлов.")
            # Full preflight before writing a single file.
            validated = []
            for info in members:
                parts = _member_parts(info.orig_filename, model)
                key = "/".join(parts).casefold()
                if key in seen:
                    raise InstallError("Архив содержит повторяющиеся пути.")
                seen.add(key)
                mode = stat.S_IFMT(info.external_attr >> 16)
                if (mode not in (0, stat.S_IFREG, stat.S_IFDIR)
                        or (info.is_dir() and mode == stat.S_IFREG)
                        or (not info.is_dir() and mode == stat.S_IFDIR)
                        or info.flag_bits & 1):
                    raise InstallError("Архив содержит ссылку, специальный или зашифрованный файл.")
                if not info.is_dir():
                    if info.file_size < 0 or info.file_size > MAX_MEMBER_BYTES:
                        raise InstallError("Файл в архиве превышает ограничение.")
                    total += info.file_size
                    if total > MAX_EXTRACTED_BYTES:
                        raise InstallError("Распакованный архив превышает 512 МиБ.")
                path = staging.joinpath(*parts)
                if not path.resolve().is_relative_to(staging):
                    raise InstallError("Попытка записи за пределы папки модели.")
                validated.append((info, path))
            for info, output in validated:
                if info.is_dir():
                    output.mkdir(parents=True, exist_ok=True)
                    continue
                output.parent.mkdir(parents=True, exist_ok=True)
                written = 0
                with archive.open(info, "r") as source, output.open("xb") as target:
                    while True:
                        block = source.read(CHUNK)
                        if not block:
                            break
                        written += len(block)
                        if written > info.file_size or written > MAX_MEMBER_BYTES:
                            raise InstallError("Размер распакованных данных не соответствует архиву.")
                        target.write(block)
                if written != info.file_size:
                    raise InstallError("Архив повреждён.")
        directory = staging / model
        if not directory.is_dir():
            raise InstallError("Не найдена папка модели.")
        for relative in REQUIRED_MODEL_FILES:
            file = directory / relative
            if not file.is_file() or not 1 <= file.stat().st_size <= MAX_MEMBER_BYTES:
                raise InstallError(f"Модель неполная: отсутствует {relative}.")
        return directory
    except (zipfile.BadZipFile, NotImplementedError, OSError) as exc:
        raise InstallError("Архив модели повреждён или имеет неподдерживаемый формат.") from exc


def copy_verified_archive(language: str, source: Path, destination: Path) -> tuple[str, int]:
    if source.is_symlink() or not source.is_file() or source.stat().st_size > MAX_ARCHIVE_BYTES:
        raise InstallError("Некорректный локальный архив модели.")
    digest = hashlib.sha256()
    count = 0
    with source.open("rb") as incoming, destination.open("xb") as target:
        for block in iter(lambda: incoming.read(CHUNK), b""):
            count += len(block)
            if count > MAX_ARCHIVE_BYTES:
                raise InstallError("Локальный архив превышает ограничение.")
            digest.update(block)
            target.write(block)
    sha256 = digest.hexdigest()
    if not count or sha256 != ASR_MODELS[language]["sha256"]:
        raise InstallError("Контрольная сумма локального архива модели не совпадает.")
    return sha256, count


def install_one(language: str, mirror: bool = False, local_archive: Path | None = None) -> str:
    model = str(ASR_MODELS[language]["model"])
    root = MODEL_ROOT.resolve()
    root.mkdir(parents=True, exist_ok=True)
    target = root / model
    if model_ready(language):
        return f"{language}: already installed ({model})"
    if target.exists():
        raise InstallError(f"Папка {model} существует, но не подтверждена. Сохраните её копию и удалите вручную перед повторной установкой.")
    free = shutil.disk_usage(root).free
    if free < MAX_ARCHIVE_BYTES + MAX_EXTRACTED_BYTES:
        raise InstallError("Недостаточно места для безопасной установки модели.")
    with tempfile.TemporaryDirectory(prefix=f".install-{language}-", dir=root) as temporary:
        temporary = Path(temporary)
        sha256, size = (copy_verified_archive(language, local_archive, temporary / "model.zip")
                        if local_archive is not None else download_archive(language, temporary / "model.zip", mirror))
        staged = temporary / "extract"
        staged.mkdir()
        directory = extract_archive(temporary / "model.zip", staged, model)
        marker = {"model": model, "source_url": model_url(language), "archive_sha256": sha256,
                  "archive_bytes": size, "license": "Apache-2.0",
                  "download_url": "local hash-verified archive" if local_archive is not None else mirror_url(language) if mirror else model_url(language),
                  "downloaded_at": datetime.now(timezone.utc).isoformat(),
                  "sha256_note": "SHA-256 matches pinned Git LFS mirror metadata; official catalog has no publisher-signed digests."}
        marker_text = json.dumps(marker, ensure_ascii=False, indent=2)
        # Prefer same-filesystem atomic directory rename. Windows antivirus or
        # managed storage may deny it immediately after unpacking a model. In
        # that case expose only files first and write the readiness marker last;
        # readers reject incomplete directories. Never overwrite an existing
        # target or silently remove partially installed data.
        try:
            (directory / MODEL_INSTALL_MARKER).write_text(marker_text, encoding="utf-8")
            directory.rename(target)
        except PermissionError:
            target.mkdir(exist_ok=False)
            shutil.copytree(directory, target, dirs_exist_ok=True, ignore=shutil.ignore_patterns(MODEL_INSTALL_MARKER))
            with (target / MODEL_INSTALL_MARKER).open("x", encoding="utf-8") as ready:
                ready.write(marker_text)
    if not model_ready(language):
        raise InstallError(f"Модель {model} установлена, но не прошла итоговую проверку.")
    return f"{language}: installed {model} ({size} bytes, sha256={sha256})"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--languages", nargs="+", choices=list(ASR_MODELS), default=list(ASR_MODELS))
    parser.add_argument("--mirror", action="store_true", help="Use the pinned Rhasspy mirror if the publisher host is unreachable")
    parser.add_argument("--local-archive", type=Path, help="Reuse a local ZIP with the exact pinned digest; requires one language")
    options = parser.parse_args()
    languages = list(dict.fromkeys(options.languages))
    if options.local_archive is not None and (len(languages) != 1 or options.mirror):
        parser.error("--local-archive requires one --languages entry and no --mirror")
    failures = []
    # Two downloads at a time: bound disk, network and decompression overhead.
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = {pool.submit(install_one, language, options.mirror, options.local_archive): language for language in languages}
        for future in as_completed(futures):
            try:
                print(future.result(), flush=True)
            except Exception as exc:
                failures.append(futures[future])
                print(f"{futures[future]}: {exc}", file=sys.stderr, flush=True)
    if failures:
        print("Не установлены: " + ", ".join(failures), file=sys.stderr)
        return 1
    print("Vosk models ready. Recognition is fully local.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
