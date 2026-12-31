"""Verify/install the fixed public Pyodide 0.27.3 release into the local app mirror.

Run explicitly before a production build; runtime inference never calls this
script and does not install extra packages. Use --source for an offline copy.
Only the names, byte counts and SHA-256 digests in the bundled manifest are
accepted. A failed verification does not publish partially downloaded files.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "src" / "services" / "pyodideAssets.json"
VERSION = "0.27.3"
CDN = f"https://cdn.jsdelivr.net/pyodide/v{VERSION}/full/"
MIRROR = ROOT / "public" / "runtime" / "pyodide" / VERSION
FILENAMES = {"pyodide.js", "pyodide.asm.js", "pyodide.asm.wasm",
             "python_stdlib.zip", "pyodide-lock.json"}
CHUNK = 256 * 1024


class MirrorError(RuntimeError):
    pass


@dataclass(frozen=True)
class Asset:
    name: str
    size: int
    sha256: str


def release_assets() -> tuple[Asset, ...]:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    assets = tuple(Asset(**item) for item in manifest["assets"])
    if (manifest["version"] != VERSION or manifest["cdn"] != CDN or
            manifest["localPath"] != f"/runtime/pyodide/{VERSION}/" or
            len(assets) != 5 or {asset.name for asset in assets} != FILENAMES or
            any(not isinstance(asset.size, int) or asset.size <= 0 or
                not re.fullmatch(r"[a-f0-9]{64}", asset.sha256) for asset in assets)):
        raise MirrorError("Unexpected Pyodide release manifest")
    return assets


def is_verified(path: Path, asset: Asset) -> bool:
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size != asset.size:
            return False
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        return digest == asset.sha256
    except OSError:
        return False


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise MirrorError("Unexpected redirect while fetching a pinned public artifact")


def write_verified(stream: BinaryIO, destination: Path, asset: Asset) -> None:
    digest = hashlib.sha256()
    size = 0
    with destination.open("wb") as target:
        while chunk := stream.read(CHUNK):
            size += len(chunk)
            if size > asset.size:
                raise MirrorError(f"{asset.name}: unexpected file size")
            digest.update(chunk)
            target.write(chunk)
    if size != asset.size or digest.hexdigest() != asset.sha256:
        raise MirrorError(f"{asset.name}: size or SHA-256 mismatch")


def download(destination: Path, asset: Asset) -> None:
    if asset.name not in FILENAMES:
        raise MirrorError("Unexpected artifact name")
    req = urllib.request.Request(CDN + asset.name, headers={
        "User-Agent": "SPRIQ-Pyodide-mirror/1.0", "Accept-Encoding": "identity"
    }, method="GET")
    opener = urllib.request.build_opener(NoRedirect())
    with opener.open(req, timeout=30) as stream:
        if stream.geturl() != req.full_url or stream.status != 200:
            raise MirrorError(f"{asset.name}: unexpected download response")
        write_verified(stream, destination, asset)


def verify_mirror(target: Path, assets: tuple[Asset, ...]) -> tuple[str, ...]:
    return tuple(asset.name for asset in assets if not is_verified(target / asset.name, asset))


def install(target: Path, assets: tuple[Asset, ...], source: Path | None = None) -> int:
    missing = [asset for asset in assets if not is_verified(target / asset.name, asset)]
    if not missing:
        return 0
    # Stage only fixed artifact files, on the same filesystem as the mirror.
    # No old mirror files are replaced until every candidate has been verified.
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".pyodide-verified-", dir=target.parent) as temp:
        stage = Path(temp)
        for asset in missing:
            destination = stage / asset.name
            if source is not None:
                candidate = source / asset.name
                if candidate.is_symlink() or not candidate.is_file():
                    raise MirrorError(f"{asset.name}: missing regular source file")
                with candidate.open("rb") as stream:
                    write_verified(stream, destination, asset)
            else:
                download(destination, asset)
        target.mkdir(parents=True, exist_ok=True)
        for asset in missing:
            os.replace(stage / asset.name, target / asset.name)
    invalid = verify_mirror(target, assets)
    if invalid:
        raise MirrorError("Mirror failed post-install verification: " + ", ".join(invalid))
    return len(missing)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify existing mirror; never download or write")
    mode.add_argument("--source", type=Path, help="Copy only from a local directory containing the pinned files; never fetch")
    args = parser.parse_args(argv)
    try:
        assets = release_assets()
        # Do not write through an unexpected symlink/junction to another folder.
        if MIRROR.resolve() != MIRROR:
            raise MirrorError("Mirror directory resolves outside the intended project path")
        if args.check:
            invalid = verify_mirror(MIRROR, assets)
            if invalid:
                raise MirrorError("Missing or corrupt local artifacts: " + ", ".join(invalid))
            changed = 0
        else:
            changed = install(MIRROR, assets, args.source)
        print(f"Pyodide {VERSION}: {len(assets)}/{len(assets)} SHA-256 verified; "
              f"{sum(asset.size for asset in assets):,} bytes; {changed} copied/downloaded; {MIRROR}")
        return 0
    except (OSError, ValueError, KeyError, TypeError, MirrorError) as error:
        print(f"Pyodide mirror unavailable: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
