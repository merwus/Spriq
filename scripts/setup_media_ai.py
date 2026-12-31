"""Explicit install/verify of offline Whisper and RapidOCR models. No request-time downloads.

For a new installation: python scripts/setup_media_ai.py
Verify only: python scripts/setup_media_ai.py --check
Promote the known local preflight artifacts without network: --adopt-preflight
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import venv

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))
import media_ai as media

PREFLIGHT = BACKEND / "speech_runtime" / "media-preflight"
CANONICAL = BACKEND / "speech_models" / "media"
HF_ARTIFACT_HOSTS = {"cas-bridge.xethub.hf.co", "us.aws.cdn.hf.co", "eu.aws.cdn.hf.co",
                     "cdn-lfs.huggingface.co", "cdn-lfs-us-1.hf.co", "cdn-lfs-us-2.hf.co", "cdn-lfs-eu-1.hf.co"}
# ModelScope initial requests are pinned to its official v3.10.0 artifact paths.
MS_ARTIFACT_HOSTS = {"www.modelscope.cn", "modelscope.cn", "modelscope.oss-cn-hangzhou.aliyuncs.com",
                     "modelscope.oss-cn-beijing.aliyuncs.com", "modelscope.oss-cn-shanghai.aliyuncs.com",
                     "modelscope.cn-beijing.oss.aliyuncs.com", "cdn-lfs.modelscope.cn"}


class InstallError(RuntimeError):
    pass


def _safe_url(candidate: str, original: str) -> bool:
    try:
        p = urllib.parse.urlsplit(candidate)
        source = urllib.parse.urlsplit(original)
        if not ((source.hostname == "huggingface.co" and source.path.startswith("/Systran/faster-whisper-small/resolve/536b0662742c02347bc0e980a01041f333bce120/"))
                or (source.hostname == "www.modelscope.cn" and source.path.startswith("/models/RapidAI/RapidOCR/resolve/v3.10.0/onnx/PP-OCRv5/"))):
            return False
        if p.scheme != "https" or p.username is not None or p.password is not None or p.port not in (None, 443) or p.fragment:
            return False
        if p.hostname == source.hostname and p.path == source.path:
            return True
        if source.hostname == "huggingface.co":
            return p.hostname in HF_ARTIFACT_HOSTS and bool(p.path and p.query)
        if source.hostname == "www.modelscope.cn":
            # Official artifact redirect only. A hash/size check is still mandatory.
            return p.hostname in MS_ARTIFACT_HOSTS and bool(p.path) and (bool(p.query) or p.path == source.path)
        return False
    except (ValueError, UnicodeError):
        return False


class PinnedRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, original: str):
        super().__init__()
        self.original = original

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not _safe_url(newurl, self.original):
            raise InstallError("Unapproved media model redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _verify_files(kind: str, directory: Path) -> None:
    spec = media.read_manifest()[kind]
    if directory.is_symlink() or not directory.is_dir():
        raise InstallError("Missing or linked model directory")
    for item in spec["files"]:
        path = directory / item["name"]
        if path.is_symlink() or not path.is_file() or path.stat().st_size != item["bytes"]:
            raise InstallError("Incorrect model artifact: " + item["name"])
        if media._sha256_file(path) != item["sha256"]:
            raise InstallError("SHA-256 mismatch: " + item["name"])


def _write_marker(kind: str, directory: Path) -> None:
    marker = directory / media.MODEL_MARKER
    expected = media.expected_marker(kind)
    if marker.exists():
        if marker.is_symlink() or json.loads(marker.read_text(encoding="utf-8")) != expected:
            raise InstallError("Invalid existing verification marker")
    else:
        with marker.open("x", encoding="utf-8") as file:
            json.dump(expected, file, ensure_ascii=False, indent=2)


def _download(item: dict, destination: Path) -> None:
    original = item["url"]
    opener = urllib.request.build_opener(PinnedRedirect(original))
    if not _safe_url(original, original):
        raise InstallError("Unapproved model URL")
    request = urllib.request.Request(original, headers={"User-Agent": "Spriq offline media setup/1.0"})
    digest = hashlib.sha256()
    count = 0
    started = time.monotonic()
    with opener.open(request, timeout=45) as response, destination.open("xb") as target:
        if not _safe_url(response.geturl(), original):
            raise InstallError("Unapproved model artifact host")
        length = response.headers.get("Content-Length")
        if length is not None and int(length) != item["bytes"]:
            raise InstallError("Unexpected model artifact size")
        while True:
            if time.monotonic() - started > 900:
                raise TimeoutError("Model download deadline exceeded")
            block = response.read(1024 * 1024)
            if not block:
                break
            count += len(block)
            if count > item["bytes"]:
                raise InstallError("Model artifact exceeds pinned size")
            digest.update(block)
            target.write(block)
    if count != item["bytes"] or digest.hexdigest() != item["sha256"]:
        raise InstallError("Model artifact size/digest mismatch")


def _root() -> Path:
    root = media.MODEL_ROOT.resolve()
    # Manage only the intended model directory, not arbitrary local data.
    if root != CANONICAL.resolve() or not root.is_relative_to((BACKEND / "speech_models").resolve()):
        raise InstallError("Installer manages only backend/speech_models/media; custom paths require manual verified provisioning")
    root.mkdir(parents=True, exist_ok=True)
    return root


def adopt_preflight(kind: str) -> None:
    root = _root()
    spec = media.read_manifest()[kind]
    target = root / spec["directory"]
    if media.model_ready(kind):
        return
    if target.exists():
        raise InstallError("Existing unverified target; keep it and resolve manually")
    source = PREFLIGHT / spec["directory"]
    expected_source = PREFLIGHT.resolve() / spec["directory"]
    if (source.resolve() != expected_source or not source.resolve().is_relative_to(PREFLIGHT.resolve())
            or target.resolve() != root / spec["directory"] or not target.resolve().is_relative_to(root)):
        raise InstallError("Unsafe local promotion path")
    _verify_files(kind, source)
    expected_names = {item["name"] for item in spec["files"]} | {media.MODEL_MARKER}
    if not set(p.name for p in source.iterdir()).issubset(expected_names):
        raise InstallError("Unexpected files in local preflight model")
    _write_marker(kind, source)
    try:
        # Same-volume move of the already verified model only. The existing Python venv stays in place.
        source.rename(target)
    except PermissionError:
        # Controlled fallback if Windows blocks rename: copy known files; publish readiness marker last.
        target.mkdir(exist_ok=False)
        for item in spec["files"]:
            shutil.copyfile(source / item["name"], target / item["name"])
        _verify_files(kind, target)
        _write_marker(kind, target)
    if not media.model_ready(kind):
        raise InstallError("Local model failed final verification")


def install_model(kind: str) -> None:
    root = _root()
    spec = media.read_manifest()[kind]
    target = root / spec["directory"]
    if media.model_ready(kind):
        return
    if target.exists():
        raise InstallError("Existing unverified target; keep it and resolve manually")
    if target.resolve() != root / spec["directory"] or not target.resolve().is_relative_to(root):
        raise InstallError("Unsafe model target")
    needed = sum(f["bytes"] for f in spec["files"])
    if shutil.disk_usage(root).free < needed + 64 * 1024 * 1024:
        raise InstallError("Not enough disk space for verified installation")
    with tempfile.TemporaryDirectory(prefix=".install-media-", dir=root) as temporary:
        stage = Path(temporary).resolve()
        if not stage.is_relative_to(root):
            raise InstallError("Unsafe staging path")
        directory = stage / spec["directory"]
        directory.mkdir()
        for item in spec["files"]:
            _download(item, directory / item["name"])
        _verify_files(kind, directory)
        _write_marker(kind, directory)
        try:
            directory.rename(target)
        except PermissionError:
            target.mkdir(exist_ok=False)
            for item in spec["files"]:
                shutil.copyfile(directory / item["name"], target / item["name"])
            _verify_files(kind, target)
            _write_marker(kind, target)
    if not media.model_ready(kind):
        raise InstallError("Model failed final verification")


def install_runtime() -> None:
    canonical = media.MEDIA_VENV / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    if not canonical.is_file():
        venv.EnvBuilder(with_pip=True).create(media.MEDIA_VENV)
    subprocess.run([str(canonical), "-m", "pip", "install", "--disable-pip-version-check", "-r",
                    str(BACKEND / "requirements-media.txt")], cwd=ROOT, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify model/runtime metadata without downloads")
    parser.add_argument("--models-only", action="store_true")
    parser.add_argument("--adopt-preflight", action="store_true", help="Verify and promote the known local preflight model directories only")
    parser.add_argument("--kinds", nargs="+", choices=("transcription", "ocr"), default=["transcription", "ocr"])
    args = parser.parse_args()
    if args.check:
        print(json.dumps(media.media_status(), ensure_ascii=True, indent=2))
        return 0
    if args.adopt_preflight and args.models_only:
        parser.error("--adopt-preflight already installs models only")
    try:
        if not args.models_only and not args.adopt_preflight:
            install_runtime()
        for kind in dict.fromkeys(args.kinds):
            if args.adopt_preflight:
                adopt_preflight(kind)
            else:
                install_model(kind)
            print(f"{kind}: verified", flush=True)
        status = media.media_status()
        print(json.dumps(status, ensure_ascii=True, indent=2), flush=True)
        return 0 if all(status[k]["available"] for k in args.kinds) else 1
    except (InstallError, OSError, ValueError, subprocess.SubprocessError) as exc:
        # Do not expose signed CDN URLs from exceptions.
        print("Media setup failed:", str(exc) if isinstance(exc, InstallError) else type(exc).__name__, file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
