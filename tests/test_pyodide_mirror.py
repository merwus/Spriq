"""Offline installer tests. No network, runtime installation or real user data."""
import hashlib
import io
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import setup_pyodide as mirror


def asset(name, payload):
    return mirror.Asset(name, len(payload), hashlib.sha256(payload).hexdigest())


class MirrorTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="spriq-pyodide-test-")
        self.base = Path(self.temp.name)
        self.source = self.base / "source"
        self.target = self.base / "target"
        self.source.mkdir()
        self.a = asset("pyodide.js", b"fixture loader")
        self.b = asset("pyodide.asm.wasm", b"fixture wasm")
        self.specs = (self.a, self.b)
        (self.source / self.a.name).write_bytes(b"fixture loader")
        (self.source / self.b.name).write_bytes(b"fixture wasm")

    def tearDown(self):
        self.temp.cleanup()

    def test_release_manifest(self):
        specs = mirror.release_assets()
        self.assertEqual(len(specs), 5)
        self.assertEqual({value.name for value in specs}, mirror.FILENAMES)
        self.assertEqual(sum(value.size for value in specs), 13_838_682)

    def test_offline_copy_and_idempotent(self):
        with patch.object(mirror, "download", side_effect=AssertionError("network forbidden")):
            self.assertEqual(mirror.install(self.target, self.specs, self.source), 2)
            self.assertEqual(mirror.verify_mirror(self.target, self.specs), ())
            self.assertEqual(mirror.install(self.target, self.specs, self.source), 0)

    def test_bad_source_does_not_replace_any_prior_files(self):
        self.target.mkdir()
        (self.target / self.a.name).write_bytes(b"prior corrupt file")
        (self.source / self.b.name).write_bytes(b"broken bytes")
        with self.assertRaises(mirror.MirrorError):
            mirror.install(self.target, self.specs, self.source)
        self.assertEqual((self.target / self.a.name).read_bytes(), b"prior corrupt file")
        self.assertFalse((self.target / self.b.name).exists())

    def test_same_size_wrong_digest_rejected(self):
        destination = self.base / "tmp"
        with self.assertRaises(mirror.MirrorError):
            mirror.write_verified(io.BytesIO(b"X" * self.a.size), destination, self.a)
        self.assertFalse(mirror.is_verified(destination, self.a))

    def test_oversized_and_truncated_rejected(self):
        for size in (self.a.size + 1, self.a.size - 1):
            with self.subTest(size=size), self.assertRaises(mirror.MirrorError):
                mirror.write_verified(io.BytesIO(b"X" * size), self.base / "tmp", self.a)

    def test_repairs_only_invalid_artifact(self):
        self.target.mkdir()
        (self.target / self.a.name).write_bytes(b"fixture loader")
        (self.target / self.b.name).write_bytes(b"bad")
        before = (self.target / self.a.name).stat().st_mtime_ns
        self.assertEqual(mirror.install(self.target, self.specs, self.source), 1)
        self.assertEqual((self.target / self.a.name).stat().st_mtime_ns, before)
        self.assertEqual(mirror.verify_mirror(self.target, self.specs), ())

    def test_check_is_read_only(self):
        self.assertEqual(set(mirror.verify_mirror(self.target, self.specs)), {self.a.name, self.b.name})
        self.assertFalse(self.target.exists())

    def test_reject_redirect(self):
        with self.assertRaises(mirror.MirrorError):
            mirror.NoRedirect().redirect_request(None, None, 302, "", {}, "https://example.invalid/")

    def test_actual_official_release(self):
        source = os.environ.get("SPRIQ_PYODIDE_DIR")
        if not source:
            self.skipTest("SPRIQ_PYODIDE_DIR not configured")
        specs = mirror.release_assets()
        with patch.object(mirror, "download", side_effect=AssertionError("network forbidden")):
            self.assertEqual(mirror.install(self.target, specs, Path(source)), 5)
            self.assertEqual(mirror.verify_mirror(self.target, specs), ())


if __name__ == "__main__":
    unittest.main()
