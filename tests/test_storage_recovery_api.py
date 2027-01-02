"""Exercise the actual app in two isolated processes: populate -> stop -> restore -> reopen."""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def fixture_process(mode):
    # This file is also invoked as a subprocess; refuse every non-test data root.
    target = Path(os.environ["SPRIQ_DATA_DIR"]).resolve(strict=True)
    assert target.parent.parent == Path(tempfile.gettempdir()).resolve()
    assert target.parent.name.startswith("spriq-recovery-drill-") and target.name in {"source", "restored"}
    sys.path.insert(0, str(ROOT / "backend"))
    from fastapi.testclient import TestClient
    from main import app
    from test_course_studio import fixture
    from storage_paths import DATA_DIR
    from auth_db import DB_PATH
    from courses_db import COURSES_DB_PATH
    from ege_db import DB_PATH as EXAMS
    from course_assets import ASSET_ROOT, ASSET_DB_PATH
    from main import FEEDBACK_FILE
    assert target == DATA_DIR
    assert all(p.parent == target for p in (DB_PATH, COURSES_DB_PATH, EXAMS, ASSET_ROOT, ASSET_DB_PATH, FEEDBACK_FILE))
    from storage_paths import maintenance_lease
    try:
        with maintenance_lease(target):
            raise AssertionError("Running configured API did not hold the maintenance lease")
    except RuntimeError as err:
        assert "in use" in str(err)

    def good(response):
        response.raise_for_status()
        return response.json()

    password = "Only-for-this-fixture-872"
    account = "RecoveryStudent"
    program = "recovery_program"
    state = {"fixtureCompletedSteps": ["practice-one", "review-two"]}
    with TestClient(app, base_url="http://localhost:5173") as client:
        assert client.get("/api/health").status_code == 200
        if mode == "seed":
            good(client.post("/api/auth/register", json={"username":account,"email":"student@example.invalid","password":password}))
            user = good(client.get("/api/auth/me"))["user"]
            good(client.put("/api/user/progress", json={"userId":user["id"],"expectedUpdatedAt":None,"state":state}))
            good(client.post("/api/courses", json={**fixture(course_id=program), "expectedRevision":0}))
            asset = good(client.post("/api/course-assets", data={"course_id":program},
                                     files={"file":("drill.txt", b"Recovery drill: learner artifact.", "text/plain")}))
            assert len(asset["id"]) == 32
            good(client.post("/api/feedback", json={"module":"drill","itemId":"fixture","message":"synthetic feedback"}))
        else:
            assert client.get(f"/api/courses/{program}").status_code == 404
            good(client.post("/api/auth/login", json={"identifier":account, "password":password}))
            assert good(client.get("/api/auth/me"))["user"]["username"] == account
            assert good(client.get("/api/user/progress"))["progress"]["state"] == state
            course = good(client.get(f"/api/courses/{program}"))["course"]
            assert course["id"] == program and course["visibility"] == "private"
            files = good(client.get("/api/course-assets", params={"course_id":program}))["assets"]
            assert len(files) == 1
            reply = client.get(files[0]["url"]); reply.raise_for_status()
            assert reply.content == b"Recovery drill: learner artifact."
            assert good(client.get("/api/ege/tasks"))["total"] > 0
            assert "synthetic feedback" in FEEDBACK_FILE.read_text(encoding="utf-8")
            good(client.post("/api/auth/logout"))
            assert client.get(files[0]["url"]).status_code == 404


class ActualAppRecovery(unittest.TestCase):
    def test_api_round_trip(self):
        with tempfile.TemporaryDirectory(prefix="spriq-recovery-drill-") as tmp:
            root = Path(tmp); data = root / "source"; data.mkdir()
            snap = root / "backup"; restored = root / "restored"
            common = {**os.environ, "PYTHONDONTWRITEBYTECODE":"1", "SPRIQ_ENV":"development", "SPRIQ_COOKIE_SECURE":"false"}
            common.pop("SPRIQ_COURSE_ASSET_ROOT", None)
            def run(args, target):
                r = subprocess.run([sys.executable, "-B", *map(str, args)], cwd=ROOT, timeout=60, capture_output=True,
                                   env={**common,"SPRIQ_DATA_DIR":str(target)}, encoding="utf-8", errors="replace")
                self.assertEqual(r.returncode, 0, r.stderr[-3000:])
            run([__file__, "seed"], data)
            tool = ROOT / "scripts/spriq_backup.py"
            run([tool, "create", "--offline", "--data-dir", data, "--output", snap], data)
            run([tool, "verify", snap], data)
            run([tool, "restore", snap, "--output", restored], data)
            run([__file__, "check"], restored)


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] in {"seed", "check"}:
        fixture_process(sys.argv[1])
    else:
        unittest.main()
