"""Private recovery probes. All data, fixtures and destinations live in TemporaryDirectory."""
import json
import os
from contextlib import closing
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import spriq_backup as backup


class StorageRecovery(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.data = self.root / "source"; self.data.mkdir()
        self.snap = self.root / "backup"
        self.copy = self.root / "restored"
        self.blob = "a" * 32
        for name, table in backup.TABLES.items():
            with closing(sqlite3.connect(self.data / name)) as db:
                if name == "spriq_assets.db":
                    db.execute("CREATE TABLE course_assets(id TEXT PRIMARY KEY,size INTEGER)")
                    db.execute("INSERT INTO course_assets VALUES(?,?)", (self.blob, 5))
                else:
                    db.execute(f"CREATE TABLE {table}(id INTEGER PRIMARY KEY, label TEXT)")
                    db.execute(f"INSERT INTO {table}(label) VALUES('fixture')")
                db.commit()
        self.assets = self.data / backup.ASSETS
        self.assets.mkdir()
        (self.assets / self.blob).write_bytes(b"hello")
        (self.data / backup.FEEDBACK).write_bytes(b'{"synthetic":true}\n')
        (self.data / ".env").write_text("never copy")

    def snapshot(self):
        return backup.create(self.data, self.snap, offline=True)

    def cli(self, *args):
        env = os.environ.copy()
        env.pop("SPRIQ_COURSE_ASSET_ROOT", None)
        return subprocess.run([sys.executable, "-B", str(ROOT / "scripts/spriq_backup.py"), *map(str, args)],
                              capture_output=True, text=True, env=env, timeout=15)

    def test_create_verify_restore_cli_allowlist_and_wal(self):
        with closing(sqlite3.connect(self.data / "spriq_users.db")) as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("PRAGMA wal_autocheckpoint=0")
            db.execute("INSERT INTO users(label) VALUES('committed-wal')")
            db.commit()  # deliberately pinned WAL connection; no writers during copy
            self.assertTrue((self.data / "spriq_users.db-wal").is_file())
            r = self.cli("create", "--offline", "--data-dir", self.data, "--output", self.snap)
            self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.cli("verify", self.snap).returncode, 0)
        self.assertEqual(self.cli("restore", self.snap, "--output", self.copy).returncode, 0)
        with closing(sqlite3.connect(self.copy / "spriq_users.db")) as db:
            self.assertEqual(db.execute("SELECT label FROM users ORDER BY id").fetchall(),
                             [("fixture",), ("committed-wal",)])
        self.assertEqual((self.copy / backup.ASSETS / self.blob).read_bytes(), b"hello")
        self.assertEqual((self.copy / backup.FEEDBACK).read_bytes(), b'{"synthetic":true}\n')
        for target in [self.snap, self.copy]:
            self.assertFalse((target / ".env").exists())
            self.assertFalse(list(target.glob("*-wal")))
        self.assertFalse((self.copy / backup.MANIFEST).exists())

    def test_existing_targets_and_nested_paths_refused(self):
        self.copy.mkdir(); marker = self.copy / "keep"; marker.write_text("unchanged")
        self.snapshot()
        for dst in [self.data, self.copy, self.snap / "nested"]:
            with self.assertRaises(backup.Invalid):
                backup.restore(self.snap, dst)
        with self.assertRaises(backup.Invalid):
            backup.create(self.data, self.data / "nested", offline=True)
        self.assertEqual(marker.read_text(), "unchanged")

    def test_requires_offline_and_refuses_live_host_lease(self):
        with self.assertRaises(backup.Invalid):
            backup.create(self.data, self.snap)
        # Separate process must respect the OS lock on both Windows and POSIX.
        with backup.maintenance_lease(self.data):
            r = self.cli("create", "--offline", "--data-dir", self.data, "--output", self.snap)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("in use", r.stderr)
            self.assertFalse(self.snap.exists())
        self.snapshot()

    def test_tampered_snapshot_is_not_restored(self):
        self.snapshot()
        (self.snap / backup.ASSETS / self.blob).write_bytes(b"wrong")
        with self.assertRaises(backup.Invalid):
            backup.restore(self.snap, self.copy)
        self.assertFalse(self.copy.exists())

    def test_missing_or_unexpected_blob_aborts_before_publish(self):
        blob = self.assets / self.blob
        blob.unlink()
        with self.assertRaises(backup.Invalid):
            self.snapshot()
        blob.write_bytes(b"hello")
        (self.assets / ("b" * 32)).write_bytes(b"?")
        with self.assertRaises(backup.Invalid):
            self.snapshot()
        self.assertFalse(self.snap.exists())
        self.assertFalse(list(self.root.glob(".spriq-partial-*")))

    def test_corrupt_database_aborts(self):
        (self.data / "ege.db").write_bytes(b"not sqlite")
        with self.assertRaises((backup.Invalid, sqlite3.Error)):
            self.snapshot()
        self.assertFalse(self.snap.exists())

    def test_unexpected_manifest_member_and_extra_file_rejected(self):
        self.snapshot()
        manifest = self.snap / backup.MANIFEST
        original = manifest.read_bytes()
        parsed = json.loads(original)
        parsed["files"]["../../elsewhere"] = {"bytes": 0, "sha256": "0"*64}
        manifest.write_text(json.dumps(parsed))
        with self.assertRaises(backup.Invalid):
            backup.restore(self.snap, self.copy)
        manifest.write_bytes(original)
        (self.snap / "unexpected.txt").write_text("unknown")
        with self.assertRaises(backup.Invalid):
            backup.verify(self.snap)
        self.assertFalse(self.copy.exists())

    def test_external_asset_root_is_normalized_on_restore(self):
        alternate = self.root / "custom-assets"; self.assets.rename(alternate)
        backup.create(self.data, self.snap, alternate, offline=True)
        backup.restore(self.snap, self.copy)
        self.assertEqual((self.copy / backup.ASSETS / self.blob).read_bytes(), b"hello")

    def test_first_boot_without_asset_or_feedback_storage(self):
        (self.data / "spriq_assets.db").unlink()
        (self.assets / self.blob).unlink(); self.assets.rmdir()
        (self.data / backup.FEEDBACK).unlink()
        self.assertEqual(set(self.snapshot()["files"]), backup.REQUIRED)
        backup.restore(self.snap, self.copy)
        self.assertEqual(set(p.name for p in self.copy.iterdir()), backup.REQUIRED)

    def test_relative_or_missing_configured_data_directory_rejected(self):
        for raw in ["", "relative/path", str(self.root / "missing")]:
            result = subprocess.run([sys.executable, "-B", "-c", "from storage_paths import DATA_DIR"],
                                    cwd=ROOT / "backend", env={**os.environ, "SPRIQ_DATA_DIR":raw},
                                    capture_output=True, timeout=10)
            self.assertNotEqual(result.returncode, 0)
        self.assertFalse((self.root / "missing").exists())

    def test_production_requires_private_data_dir_and_rejects_webroot_output(self):
        env = {**os.environ, "SPRIQ_ENV": "production"}
        env.pop("SPRIQ_DATA_DIR", None)
        r = subprocess.run([sys.executable, "-B", "-c", "import storage_paths"],
                           cwd=ROOT / "backend", env=env, capture_output=True, timeout=10)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn(b"SPRIQ_DATA_DIR", r.stderr)
        with self.assertRaises(RuntimeError):
            backup.ensure_separate(ROOT / "public" / "not-a-backup", [self.data])
        r = subprocess.run([sys.executable, "-B", "-c", "import storage_paths"],
                           cwd=ROOT / "backend", env={**env, "SPRIQ_DATA_DIR": str(ROOT / "public")},
                           capture_output=True, timeout=10)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn(b"public or dist", r.stderr)

    def test_verification_is_independent_of_lost_original_volume(self):
        self.snapshot()
        env = {**os.environ, "SPRIQ_ENV": "production", "SPRIQ_DATA_DIR": str(self.root / "failed-volume")}
        r = subprocess.run([sys.executable, "-B", str(ROOT / "scripts/spriq_backup.py"),
                            "verify", str(self.snap)], env=env, capture_output=True, timeout=10)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertFalse((self.root / "failed-volume").exists())

    def test_missing_required_db_fails_without_creating_one(self):
        missing = self.data / "spriq_courses.db"; missing.unlink()
        with self.assertRaises(backup.Invalid):
            self.snapshot()
        self.assertFalse(missing.exists())
        self.assertFalse(self.snap.exists())


if __name__ == "__main__":
    unittest.main()
