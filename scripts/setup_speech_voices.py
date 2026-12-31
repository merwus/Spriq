"""Explicit, verified installer for SPRIQ's optional Piper speech assets.

Usage: python scripts/setup_speech_voices.py
       python scripts/setup_speech_voices.py --voice en-US --voice de-DE
       python scripts/setup_speech_voices.py --verify-only
No requests from the application invoke this installer.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import tarfile
import tempfile
import time
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "backend" / "speech_tts_manifest.json"
DEFAULT_DIRECTORY = ROOT / "backend" / "speech_models" / "tts"
G2PW_REQUIRED = {"g2pw.onnx", "config.py", "POLYPHONIC_CHARS.txt", "MONOPHONIC_CHARS.txt"}
G2PW_OPTIONAL = {
    "bopomofo_to_pinyin_wo_tune_dict.json", "char_bopomofo_dict.json",
    "bert-base-chinese_s2t_dict.txt",
}


def sha256_file(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verified(path: Path, entry: dict) -> bool:
    try:
        return path.is_file() and path.stat().st_size == entry["size"] and sha256_file(path) == entry["sha256"]
    except OSError:
        return False


def safe_relative(root: Path, name: str) -> Path:
    relative = PurePosixPath(name)
    if relative.is_absolute() or ".." in relative.parts or not relative.parts or "\\" in name:
        raise ValueError("Unsafe path in speech assets manifest")
    target = root.joinpath(*relative.parts).resolve()
    if not target.is_relative_to(root.resolve()):
        raise ValueError("Asset path escapes speech models directory")
    return target


def fetch_verified(entry: dict, directory: Path, *, verify_only: bool = False) -> Path:
    path = safe_relative(directory, entry["name"])
    if verified(path, entry):
        print(f"Verified {entry['name']}", flush=True)
        return path
    if verify_only:
        raise RuntimeError(f"Missing or invalid asset: {entry['name']}")
    if not entry["url"].startswith("https://huggingface.co/"):
        raise ValueError("Unapproved source in speech model manifest")

    path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(3):
        temporary: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(dir=path.parent, prefix=path.name + ".", suffix=".part", delete=False) as out:
                temporary = Path(out.name)
                request = Request(entry["url"] + "?download=true", headers={"User-Agent": "SPRIQ-Speech-Setup/1.0"})
                print(f"Downloading {entry['name']} ({entry['size']:,} bytes)…", flush=True)
                size = 0
                digest = hashlib.sha256()
                with urlopen(request, timeout=90) as response:
                    while True:
                        block = response.read(1024 * 1024)
                        if not block:
                            break
                        size += len(block)
                        if size > entry["size"]:
                            raise RuntimeError("Download exceeded pinned byte size")
                        out.write(block)
                        digest.update(block)
                if size != entry["size"] or digest.hexdigest() != entry["sha256"]:
                    raise RuntimeError("Downloaded bytes do not match pinned size/SHA-256")
            os.replace(temporary, path)
            print(f"Installed {entry['name']} (SHA-256 verified)", flush=True)
            return path
        except Exception as exc:
            last_error = exc
            print(f"Attempt {attempt + 1} failed: {entry['name']} ({type(exc).__name__})", flush=True)
            if attempt < 2:
                time.sleep(2 * (attempt + 1))
        finally:
            if temporary is not None:
                temporary.unlink(missing_ok=True)
    raise RuntimeError(f"Unable to install verified asset: {entry['name']}") from last_error


def verified_g2pw(directory: Path, archive: dict) -> bool:
    folder = directory / "g2pW"
    try:
        marker = json.loads((folder / "verified.json").read_text(encoding="utf-8"))
        if marker.get("archiveSha256") != archive["sha256"]:
            return False
        files = marker["files"]
        if files != archive.get("files"):
            return False
        if not G2PW_REQUIRED.issubset(files) or not set(files).issubset(G2PW_REQUIRED | G2PW_OPTIONAL):
            return False
        return all(verified(folder / name, entry) for name, entry in files.items())
    except (OSError, ValueError, KeyError, TypeError):
        return False


def install_g2pw(directory: Path, entry: dict, *, verify_only: bool = False) -> None:
    if verified_g2pw(directory, entry):
        print("Verified g2pW archive payload", flush=True)
        return
    if verify_only:
        raise RuntimeError("Chinese g2pW model is missing or invalid")

    # The archive is SHA-pinned before reading its members. Only known regular
    # files are copied; paths, links, special files, and duplicates are rejected.
    archive = fetch_verified({**entry, "name": ".g2pw.tar.gz"}, directory)
    with tempfile.TemporaryDirectory(dir=directory, prefix="g2pw-stage-") as temp:
        staging = Path(temp)
        found: dict[str, dict] = {}
        total = 0
        with tarfile.open(archive, "r:gz") as reader:
            for member in reader:
                path = PurePosixPath(member.name)
                if path.is_absolute() or ".." in path.parts or member.issym() or member.islnk():
                    raise RuntimeError("Unsafe g2pW archive member")
                if path.name not in G2PW_REQUIRED | G2PW_OPTIONAL:
                    continue
                if not member.isfile() or path.name in found or member.size <= 0:
                    raise RuntimeError("Invalid g2pW model member")
                total += member.size
                if total > 500 * 1024 * 1024:
                    raise RuntimeError("g2pW extraction too large")
                source = reader.extractfile(member)
                if source is None:
                    raise RuntimeError("Missing g2pW model member")
                target = staging / path.name
                digest = hashlib.sha256()
                size = 0
                with source, target.open("wb") as out:
                    while block := source.read(1024 * 1024):
                        size += len(block)
                        digest.update(block)
                        out.write(block)
                if size != member.size:
                    raise RuntimeError("Incomplete g2pW archive member")
                found[path.name] = {"size": size, "sha256": digest.hexdigest()}
        if not G2PW_REQUIRED.issubset(found) or found != entry.get("files"):
            raise RuntimeError("Verified archive payload does not match pinned g2pW file hashes")
        target_dir = directory / "g2pW"
        target_dir.mkdir(parents=True, exist_ok=True)
        for name in found:
            os.replace(staging / name, safe_relative(target_dir, name))
        marker = staging / "verified.json"
        marker.write_text(json.dumps({"archiveSha256": entry["sha256"], "files": found}, indent=2), encoding="utf-8")
        os.replace(marker, target_dir / "verified.json")
    archive.unlink(missing_ok=True)
    if not verified_g2pw(directory, entry):
        raise RuntimeError("Extracted g2pW payload did not verify")
    print("Installed g2pW with verified extraction", flush=True)


def main() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=DEFAULT_DIRECTORY)
    parser.add_argument("--voice", action="append", choices=[v["locale"] for v in manifest["voices"]])
    parser.add_argument("--verify-only", action="store_true")
    parser.add_argument("--workers", type=int, choices=range(1, 5), default=3)
    args = parser.parse_args()
    directory = args.directory.resolve()
    if not args.verify_only:
        directory.mkdir(parents=True, exist_ok=True)
    voices = [v for v in manifest["voices"] if not args.voice or v["locale"] in args.voice]
    entries = [file for voice in voices for file in voice["files"]]
    chinese = any(voice["locale"] == "zh-CN" for voice in voices)
    if chinese:
        entries.extend(manifest["chinese"]["bert"]["files"])

    errors: list[str] = []
    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        jobs = {executor.submit(fetch_verified, entry, directory, verify_only=args.verify_only): entry["name"] for entry in entries}
        if chinese:
            jobs[executor.submit(install_g2pw, directory, manifest["chinese"]["g2pw"], verify_only=args.verify_only)] = "g2pW"
        for job, name in jobs.items():
            try:
                job.result()
            except Exception as exc:
                errors.append(f"{name}: {exc}")
    if errors:
        raise SystemExit("Speech setup incomplete:\n" + "\n".join(errors))
    print("All requested speech assets verified: " + ", ".join(voice["locale"] for voice in voices), flush=True)


if __name__ == "__main__":
    main()
