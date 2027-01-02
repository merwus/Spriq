"""Private, offline, dependency-free SPRIQ backup/restore. See docs/quality/storage-recovery.md."""
from __future__ import annotations

import argparse
from contextlib import closing, contextmanager
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from storage_lease import maintenance_lease, private_location  # noqa: E402

TABLES = {"spriq_users.db": "users", "spriq_courses.db": "custom_courses", "ege.db": "tasks",
          "spriq_assets.db": "course_assets"}
REQUIRED = set(TABLES) - {"spriq_assets.db"}
ASSETS = "course_assets_storage"
FEEDBACK = "feedback.jsonl"
MANIFEST = "spriq-manifest.json"
ID = re.compile(r"[a-f0-9]{32}")
SHA = re.compile(r"[a-f0-9]{64}")


class Invalid(ValueError):
    pass


def reject_links(path):
    if path.is_symlink() or getattr(path, "is_junction", lambda: False)():
        raise Invalid("Linked files or directories are not supported in a backup.")


def regular(path):
    reject_links(path)
    if not path.is_file():
        raise Invalid(f"Required regular file is missing: {path.name}")


def directory(path):
    reject_links(path)
    if not path.is_dir():
        raise Invalid(f"Required directory does not exist: {path}")
    return path.resolve(strict=True)


def sync(path, *, folder=False):
    if folder and os.name == "nt":
        return  # directory fsync is not available in Python on Windows
    fd = os.open(path, os.O_RDONLY | (getattr(os, "O_DIRECTORY", 0) if folder else 0))
    try:
        # Windows FlushFileBuffers requires a writable handle; file handles in
        # copy_file and make_snapshot are separately opened read/write there.
        if os.name != "nt":
            os.fsync(fd)
    finally:
        os.close(fd)


def sync_file(path):
    with path.open("r+b") as handle:
        os.fsync(handle.fileno())


def digest(path):
    regular(path)
    with path.open("rb") as stream:
        return {"bytes": os.fstat(stream.fileno()).st_size, "sha256": hashlib.file_digest(stream, "sha256").hexdigest()}


def allowed(key):
    return isinstance(key, str) and (key in TABLES or key == FEEDBACK or
                                   (key.startswith(ASSETS + "/") and ID.fullmatch(key[len(ASSETS) + 1:])))


def copy_file(source, dest):
    regular(source)
    with source.open("rb") as reader, dest.open("xb") as writer:
        shutil.copyfileobj(reader, writer, 1024 * 1024)
        writer.flush()
        os.fsync(writer.fileno())


def read_db(path, clean=False):
    return sqlite3.connect(path.resolve(strict=True).as_uri() + "?mode=ro" + ("&immutable=1" if clean else ""),
                           uri=True, timeout=3)


def make_snapshot(source, dest):
    """SQLite's backup API includes committed WAL data, not uncommitted pages."""
    regular(source)
    until = time.monotonic() + 120
    def progress(_status, _remaining, _count):
        if time.monotonic() >= until:
            raise Invalid("SQLite snapshot exceeded its maintenance time limit.")
    with closing(read_db(source)) as src, closing(sqlite3.connect(dest)) as out:
        src.backup(out, pages=512, progress=progress, sleep=0.1)
        out.execute("PRAGMA journal_mode=DELETE")
    sync_file(dest)


def asset_files(folder):
    reject_links(folder)
    if not folder.exists():
        return {}
    directory(folder)
    result = {}
    for item in folder.iterdir():
        if not ID.fullmatch(item.name):
            raise Invalid("Unexpected entry in asset directory; nothing was published.")
        regular(item)
        result[item.name] = item.stat().st_size
    return result


def entries(root, *, manifest):
    result = {}
    for item in root.iterdir():
        reject_links(item)
        if item.name in TABLES or item.name == FEEDBACK:
            regular(item)
            result[item.name] = item
        elif item.name == ASSETS:
            for name in asset_files(item):
                result[f"{ASSETS}/{name}"] = item / name
        elif manifest and item.name == MANIFEST:
            regular(item)
        else:
            raise Invalid("Unrecognized entry in backup; refusing to restore it.")
    if not REQUIRED <= result.keys():
        raise Invalid("Backups require the users, courses and exams databases.")
    return result


def verify_databases(root, items):
    indexed = {}
    for name, table in TABLES.items():
        if name not in items:
            continue
        with closing(read_db(root / name, clean=True)) as conn:
            conn.execute("PRAGMA trusted_schema=OFF")
            conn.execute("PRAGMA query_only=ON")
            if conn.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise Invalid(f"SQLite integrity check failed for {name}.")
            if conn.execute("PRAGMA foreign_key_check").fetchone() is not None:
                raise Invalid(f"Foreign key check failed for {name}.")
            if not conn.execute("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?", (table,)).fetchone():
                raise Invalid(f"Expected application table missing from {name}.")
            if name == "spriq_assets.db":
                for key, size in conn.execute("SELECT id, size FROM course_assets"):
                    if not isinstance(key, str) or not ID.fullmatch(key) or type(size) is not int or size < 0:
                        raise Invalid("Invalid asset catalog row.")
                    indexed[key] = size
    if indexed != asset_files(root / ASSETS):
        raise Invalid("Asset catalog and actual files disagree; fix the inconsistency before continuing.")


def ensure_separate(output, sources):
    reject_links(output)
    if output.exists():
        raise Invalid("Output must be a NEW path; existing data is never replaced.")
    destination = private_location(directory(output.parent) / output.name)
    for source in sources:
        src = source.resolve(strict=False)
        if destination == src or src in destination.parents or destination in src.parents:
            raise Invalid("Output must be outside source and asset directories.")
    return destination


@contextmanager
def publish(output):
    # Private sibling directory: atomic same-filesystem rename only after verification.
    # An unclean process exit may leave an unpublished .spriq-partial-* directory.
    stage = Path(tempfile.mkdtemp(prefix=".spriq-partial-", dir=output.parent))
    try:
        yield stage
        if (stage / ASSETS).is_dir():
            sync(stage / ASSETS, folder=True)
        sync(stage, folder=True)
        if os.path.lexists(output):
            raise Invalid("Destination appeared during verification; nothing replaced.")
        stage.rename(output)
        sync(output.parent, folder=True)
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def manifest_for(root):
    files = entries(root, manifest=False)
    verify_databases(root, files)
    return {"format": "spriq-offline-backup", "version": 1,
            "created_utc": datetime.now(timezone.utc).isoformat(),
            "files": {name: digest(file) for name, file in sorted(files.items())}}


def verify(root):
    root = directory(root)
    file = root / MANIFEST
    regular(file)
    with file.open("r", encoding="utf-8") as reader:
        manifest = json.load(reader)
    if (not isinstance(manifest, dict) or manifest.get("format") != "spriq-offline-backup"
            or type(manifest.get("version")) is not int or manifest["version"] != 1
            or not isinstance(manifest.get("files"), dict)):
        raise Invalid("Unsupported snapshot manifest.")
    files = entries(root, manifest=True)
    if manifest["files"].keys() != files.keys():
        raise Invalid("Manifest inventory does not match backup files.")
    for name, entry in manifest["files"].items():
        if (not allowed(name) or not isinstance(entry, dict) or type(entry.get("bytes")) is not int
                or entry["bytes"] < 0 or not isinstance(entry.get("sha256"), str) or not SHA.fullmatch(entry["sha256"])
                or entry != digest(files[name])):
            raise Invalid("Snapshot checksum or size failed.")
    verify_databases(root, files)
    return manifest


def create(data, output, asset_root=None, *, offline=False):
    if not offline:
        raise Invalid("Stop every writer first and explicitly pass --offline.")
    data = directory(data)
    assets = asset_root or data / ASSETS
    reject_links(assets)
    dest = ensure_separate(output, [data, assets])
    # Cooperating hosted API refuses to start while we hold this lock, and vice versa.
    # Old/dev binaries or other raw SQL writers must be stopped by the operator.
    with maintenance_lease(data), publish(dest) as stage:
        for name in TABLES:
            source = data / name
            reject_links(source)
            if source.exists() or name in REQUIRED:
                make_snapshot(source, stage / name)
        feedback = data / FEEDBACK
        reject_links(feedback)
        if feedback.exists():
            copy_file(feedback, stage / FEEDBACK)
        if assets.exists():
            (stage / ASSETS).mkdir()
            for name in asset_files(assets):
                copy_file(assets / name, stage / ASSETS / name)
        manifest = manifest_for(stage)
        with (stage / MANIFEST).open("x", encoding="utf-8") as writer:
            json.dump(manifest, writer, sort_keys=True, indent=2)
            writer.flush()
            os.fsync(writer.fileno())
        verify(stage)
    return manifest


def restore(backup, output):
    backup = directory(backup)
    dest = ensure_separate(output, [backup])
    manifest = verify(backup)
    with publish(dest) as stage:
        if (backup / ASSETS).is_dir():
            (stage / ASSETS).mkdir()
        for name, expect in manifest["files"].items():
            copy_file(backup / name, stage / name)
            if digest(stage / name) != expect:
                raise Invalid("Restored file failed checksum.")
        verify_databases(stage, entries(stage, manifest=False))
    return manifest


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest="action", required=True)
    c = subs.add_parser("create", help="Snapshot offline state into a new private directory")
    c.add_argument("--offline", action="store_true", required=True, help="Confirm ALL writers were stopped")
    c.add_argument("--data-dir", type=Path, required=True)
    c.add_argument("--asset-root", type=Path, default=os.environ.get("SPRIQ_COURSE_ASSET_ROOT"),
                   help="Path to actual asset folder when it is outside the data directory")
    c.add_argument("--output", type=Path, required=True)
    v = subs.add_parser("verify")
    v.add_argument("backup", type=Path)
    r = subs.add_parser("restore", help="Restore only to a new directory (does not activate it)")
    r.add_argument("backup", type=Path)
    r.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.action == "create":
            result = create(args.data_dir, args.output, args.asset_root, offline=args.offline)
        elif args.action == "verify":
            result = verify(args.backup)
        else:
            result = restore(args.backup, args.output)
        files = result["files"]
        print(f"{args.action}: OK; {len(files)} verified files, {sum(x['bytes'] for x in files.values())} bytes.")
    except (OSError, sqlite3.Error, ValueError, RuntimeError) as exc:
        parser.exit(1, f"{args.action}: failed: {exc}\n")


if __name__ == "__main__":
    cli()
