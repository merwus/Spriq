"""Small CI contracts for the local-only smoke; actual timing is measured separately."""
import importlib.util
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "load" / "local_smoke.py"
spec = importlib.util.spec_from_file_location("spriq_load_smoke", SCRIPT)
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


class LoadSmokeContracts(unittest.TestCase):
    def test_percentiles_are_nearest_rank_not_averages_of_percentiles(self):
        numbers = list(range(1, 21))
        self.assertEqual(smoke.stats(numbers), {"n": 20, "p50_ms": 10, "p95_ms": 19, "max_ms": 20})
        self.assertIsNone(smoke.stats([])["p95_ms"])

    def test_missing_and_failed_requests_cannot_count_as_success(self):
        result = smoke.summarize(5, 1, 2, [("health", 3, None), ("identity", 9, "content")])
        self.assertEqual(result["requests"], 2)
        self.assertEqual(result["expected"], 50)
        self.assertEqual(result["errors"], {"identity:content": 1})
        self.assertEqual(result["by_operation"]["identity"]["p95_ms"], 9)
        self.assertEqual(result["by_operation"]["courses"]["n"], 0)

    def test_source_stage_excludes_real_records_dotenv_models_and_unreferenced_assets(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "project"
            backend = root / "backend"
            dist = root / "dist"
            stage = Path(directory) / "fixture"
            stage.mkdir()
            backend.mkdir(parents=True)
            (dist / "assets").mkdir(parents=True)
            (dist / "index.html").write_text('<script type="module" src="/assets/index-test.js"></script>')
            (dist / "assets" / "index-test.js").write_bytes(b"fixture")
            (dist / "assets" / "other.js").write_bytes(b"not an entry")
            (backend / "sample.py").write_text("ok=True")
            for name in smoke.MANIFESTS:
                (backend / name).write_text("{}")
            for name in ("spriq_users.db", "spriq_users.db-wal", "feedback.jsonl", ".env", "private.json", "model.gguf"):
                (backend / name).write_text("do not stage")
            self.assertEqual(smoke.stage(root, stage), "/assets/index-test.js")
            self.assertEqual({p.name for p in (stage / "backend").iterdir()}, {"sample.py", *smoke.MANIFESTS})
            self.assertEqual(list((stage / "data").iterdir()), [])
            self.assertEqual((stage / "entry.js").read_bytes(), b"fixture")

    def test_entry_url_must_be_a_local_hashed_bundle_shape(self):
        parser = smoke.EntryScript()
        parser.feed('<script type="module" src="https://example.invalid/a.js"></script>'
                    '<script type="module" src="/assets/../file.js"></script><script src="/other.js"></script>'
                    '<script type="module" src="/assets/index-AB1.js"></script>')
        self.assertEqual(parser.entries, ["/assets/index-AB1.js"])


if __name__ == "__main__":
    unittest.main()
