"""Isolated progress concurrency tests. Never opens Spriq's application database."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import auth_db


class ProgressCASTest(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        override = patch.object(auth_db, "DB_PATH", Path(work.name) / "fixture.sqlite")
        override.start()
        self.addCleanup(override.stop)
        auth_db.init_auth_db()
        with auth_db.get_conn() as db:
            db.execute("INSERT INTO users (id,username,email,password_hash,password_salt,created_at) VALUES (1,'demo','demo@invalid.test','-','-','2026')")

    def test_create_and_compare_and_swap(self):
        rev = auth_db.save_user_progress(1, {"mathSolved": 2}, None)
        with self.assertRaises(auth_db.ProgressConflict):
            auth_db.save_user_progress(1, {"mathSolved": 0}, None)
        self.assertEqual(auth_db.get_user_progress(1)["state"], {"mathSolved": 2})
        next_rev = auth_db.save_user_progress(1, {"mathSolved": 3}, rev)
        self.assertNotEqual(rev, next_rev)
        with self.assertRaises(auth_db.ProgressConflict):
            auth_db.save_user_progress(1, {"mathSolved": 1}, rev)
        self.assertEqual(auth_db.get_user_progress(1)["state"], {"mathSolved": 3})

if __name__ == "__main__":
    unittest.main()
