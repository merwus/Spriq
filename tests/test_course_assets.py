from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
import course_assets


class AssetRoutes(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.published = set()
        self.retired = set()
        self.owners = {"course-a": 1, "course-b": 2}
        def optional_user(request):
            value = request.headers.get("x-fixture-user")
            return {"id": int(value)} if value else None
        def current_user(request):
            user = optional_user(request)
            if not user:
                raise HTTPException(401)
            return user
        def owns(course_id, user_id):
            return self.owners.get(course_id) == user_id
        def can_view(course_id, url, user_id):
            return owns(course_id, user_id) or (course_id, url) in self.published
        patches = (
            patch.object(course_assets, "ASSET_DB_PATH", root / "assets.db"),
            patch.object(course_assets, "ASSET_ROOT", root / "media"),
            patch.object(course_assets, "MAX_ASSET_BYTES", 128),
            patch.object(course_assets, "MAX_OWNER_BYTES", 200),
            patch.object(course_assets, "MAX_OWNER_FILES", 5),
            patch.object(course_assets, "check_rate_limit", lambda *args, **kwargs: None),
            patch.object(course_assets, "require_current_user", current_user),
            patch.object(course_assets.courses_db, "retired_course_ids", lambda ids: set(ids) & self.retired),
            patch.object(course_assets, "get_optional_user", optional_user),
            patch.object(course_assets.courses_db, "is_course_owner", owns, create=True),
            patch.object(course_assets.courses_db, "can_view_course_asset", can_view, create=True),
        )
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        app = FastAPI()
        app.include_router(course_assets.router)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def upload(self, name="notes.txt", data=b"Original fixture material.", mime="text/plain", owner=1, course="course-a"):
        return self.client.post("/api/course-assets", headers={"x-fixture-user":str(owner)}, data={"course_id":course}, files={"file":(name,data,mime)})

    def test_owner_private_until_exact_public_snapshot(self):
        response = self.upload()
        self.assertEqual(response.status_code, 201, response.text)
        asset = response.json()
        self.assertRegex(asset["url"], r"^/api/course-assets/[0-9a-f]{32}$")
        self.assertTrue(course_assets.asset_belongs_to_course("course-a", asset["url"]))
        self.assertFalse(course_assets.asset_belongs_to_course("course-b", asset["url"]))
        self.assertEqual(self.client.get(asset["url"]).status_code, 404)
        self.assertEqual(self.client.get(asset["url"], headers={"x-fixture-user":"2"}).status_code,404)
        owner = self.client.get(asset["url"], headers={"x-fixture-user":"1"})
        self.assertEqual(owner.content, b"Original fixture material.")
        self.assertEqual(owner.headers["cache-control"], "private, no-store")
        self.assertIn("attachment", owner.headers["content-disposition"])
        self.assertEqual(owner.headers["x-content-type-options"], "nosniff")
        self.assertEqual(self.client.get("/api/course-assets?course_id=course-a", headers={"x-fixture-user":"2"}).status_code,404)
        owner_list = self.client.get("/api/course-assets?course_id=course-a", headers={"x-fixture-user":"1"}).json()["assets"]
        self.assertEqual([x["id"] for x in owner_list], [asset["id"]])
        self.published.add(("course-a", asset["url"]))
        self.assertEqual(self.client.get(asset["url"]).status_code,200)
        # Withdraw or replace the published snapshot, then the formerly shared asset is private again.
        self.published.clear()
        self.assertEqual(self.client.get(asset["url"]).status_code,404)

    def test_reclamation_requires_explicit_deletion_and_respects_owner(self):
        old = self.upload(name="old.txt", data=b"a"*120).json()
        self.assertTrue((course_assets.ASSET_ROOT / old["id"]).is_file())
        # A private or withdrawn live course is NOT retired.
        self.assertTrue(course_assets.purge_deleted_course_assets("course-a", 1))
        self.assertTrue((course_assets.ASSET_ROOT / old["id"]).is_file())
        self.owners.pop("course-a")
        self.retired.add("course-a")
        self.assertTrue(course_assets.purge_deleted_course_assets("course-a", 2))
        self.assertTrue((course_assets.ASSET_ROOT / old["id"]).is_file())
        # Simulate the same owner creating a different course after a deletion.
        self.owners["course-b"] = 1
        response = self.client.post("/api/course-assets",headers={"x-fixture-user":"1"},
            data={"course_id":"course-b"},files={"file":("new.txt",b"b"*120,"text/plain")})
        self.assertEqual(response.status_code,201,response.text)
        self.assertFalse((course_assets.ASSET_ROOT / old["id"]).exists())
        self.assertEqual(self.client.get(old["url"],headers={"x-fixture-user":"1"}).status_code,404)

    def test_cross_origin_upload_cannot_create_account_asset(self):
        response = self.client.post("/api/course-assets",
            headers={"x-fixture-user":"1", "Origin":"https://unrelated.invalid"},
            data={"course_id":"course-a"}, files={"file":("a.txt",b"fixture","text/plain")})
        self.assertEqual(response.status_code,403)
        self.assertEqual(self.client.get("/api/course-assets?course_id=course-a",headers={"x-fixture-user":"1"}).json()["assets"],[])

    def test_validation_authentication_limits_and_quota(self):
        self.assertEqual(self.client.post("/api/course-assets", data={"course_id":"course-a"}, files={"file":("a.txt",b"x","text/plain")}).status_code,401)
        self.assertEqual(self.upload(owner=2).status_code,404)
        self.assertEqual(self.upload(name="malicious.svg", data=b"<svg><script/></svg>", mime="image/svg+xml").status_code,415)
        self.assertEqual(self.upload(name="fake.png", data=b"<html/>", mime="image/png").status_code,415)
        self.assertEqual(self.upload(name="empty.txt", data=b"").status_code,422)
        self.assertEqual(self.upload(name="huge.txt", data=b"a"*129).status_code,413)
        self.assertEqual(self.upload(name="large.txt", data=b"a"*120).status_code,201)
        self.assertEqual(self.upload(name="second.txt", data=b"b"*90).status_code,413)
        response=self.upload(name="../../record.mp3", data=b"ID3"+b"abc", mime="audio/mpeg")
        self.assertEqual(response.status_code,201)
        asset=response.json()
        self.assertEqual(asset["name"], "record.mp3")
        response=self.client.get(asset["url"], headers={"x-fixture-user":"1"})
        self.assertIn("inline",response.headers["content-disposition"])
        self.assertEqual(response.headers["content-type"],"audio/mpeg")

if __name__ == "__main__":
    unittest.main()
