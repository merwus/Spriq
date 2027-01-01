"""Authoring privacy, immutable publication, and API regression tests.

Every store and attachment path is redirected to a disposable temporary folder.
No real courses or user accounts are accessed.
"""
from __future__ import annotations

import json
import sqlite3
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack, closing
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import courses_db as db
from course_validation import CourseValidationError, CourseTooLarge, decode_course_payload, MAX_COURSE_BYTES, validate_course


def fixture(course_id="studio_example", title="Публичный курс", topic="published_tag"):
    return {"id": course_id, "title": title, "description": "Содержательный учебный курс",
            "author": "Попытка подменить автора", "category": "Математика и наука",
            "level": "Базовый", "accent": "#123456", "keywords": [topic],
            "objectives": ["Решать задачи"], "prerequisites": ["Сложение"],
            "audience": "Ученики", "estimatedMinutes": 45,
            "modules": [{"id": "m1", "title": "Первый модуль", "goal": "Разобраться",
                         "steps": [{"id": "s1", "type": "theory", "title": "Теория",
                                    "body": "Вычисление и проверка результата."}]}]}


class RepositoryTests(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        self.base = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        stack.enter_context(patch.object(db, "COURSES_DB_PATH", self.base / "courses.db"))
        db.init_courses_db()

    def save(self, course=None, owner=7, rev=0):
        return db.upsert_course(course or fixture(), owner, rev, author="Владелец")

    def test_bundled_ids_cannot_be_claimed_by_an_author(self):
        for cid in db.BUILT_IN_COURSE_IDS:
            with self.subTest(id=cid), self.assertRaises(CourseValidationError):
                self.save(fixture(course_id=cid))
        self.assertEqual(db.list_courses(), [])
        # Distinct custom courses may still use the same local step ID; their
        # learner completion keys are disambiguated on the client.
        a = self.save(fixture(course_id="custom_a"))
        b = self.save(fixture(course_id="custom_b"),owner=8)
        self.assertEqual(a["modules"][0]["steps"][0]["id"], b["modules"][0]["steps"][0]["id"])

    def test_private_working_copy_and_public_snapshot(self):
        draft = self.save()
        self.assertEqual((draft["revision"], draft["status"], draft["visibility"]), (1, "draft", "private"))
        self.assertEqual(draft["author"], "Владелец")
        self.assertEqual(draft["learnersCount"], 1)
        self.assertEqual(db.list_courses(), [])
        self.assertEqual(db.list_courses(viewer_user_id=8, scope="accessible"), [])
        self.assertEqual(db.list_courses(viewer_user_id=7, scope="mine")[0]["id"], draft["id"])
        with self.assertRaises(KeyError):
            db.get_course(draft["id"], 8)
        with self.assertRaises(KeyError):
            db.list_comments(draft["id"], viewer_user_id=8)
        with self.assertRaises(KeyError):
            db.add_comment(draft["id"], "Ученик", "Текст", 8)
        with self.assertRaises(KeyError):
            db.rate_course(draft["id"], 8, 5)
        self.assertEqual(db.get_demand_map()["demandByKeyword"], {})
        self.assertEqual(db.get_cloud_map_snapshot()["demandByKeyword"], {})

        published = db.publish_course(draft["id"], 7, 1, "public")
        self.assertEqual((published["revision"], published["publishedRevision"]), (2, 2))
        self.assertEqual(db.list_courses()[0]["title"], "Публичный курс")
        self.assertIn("published_tag", db.get_cloud_map_snapshot()["demandByKeyword"])
        db.add_comment(draft["id"], "Ученик", "Хорошее пояснение", 8, "s1")
        self.assertEqual(db.rate_course(draft["id"], 8, 5)["ratingCount"], 1)
        with self.assertRaises(PermissionError):
            db.rate_course(draft["id"], 7, 5)

        private = fixture(title="Секрет нового черновика", topic="private_marker")
        private["modules"][0]["steps"].append({"id": "secret", "type": "theory", "title": "Черновой шаг", "body": "Закрыто"})
        working = self.save(private, rev=2)
        self.assertEqual((working["revision"], working["publishedRevision"]), (3, 2))
        self.assertEqual(working["status"], "draft")
        self.assertEqual(db.get_course(draft["id"], 7)["title"], private["title"])
        view = db.get_course(draft["id"], 8)
        self.assertEqual(view["revision"], 2)
        self.assertEqual(view["title"], "Публичный курс")
        self.assertNotIn("secret", json.dumps(view))
        self.assertEqual(db.list_courses(search="Секрет"), [])
        self.assertEqual(db.list_courses(search="Секрет", viewer_user_id=7, scope="mine")[0]["id"], draft["id"])
        self.assertNotIn("private_marker", db.get_demand_map()["demandByKeyword"])
        self.assertNotIn("private_marker", db.get_cloud_map_snapshot()["demandByKeyword"])
        with self.assertRaises(KeyError):
            db.add_comment(draft["id"], "Ученик", "Новый шаг", 8, "secret")
        with self.assertRaises(KeyError):
            db.add_comment(draft["id"], "Владелец", "Новый шаг", 7, "secret")
        with self.assertRaises(KeyError):
            db.list_comments(draft["id"], step_id="secret", viewer_user_id=8)
        self.assertEqual(len(db.list_comments(draft["id"], viewer_user_id=8)), 1)

        withdrawn = db.withdraw_course(draft["id"], 7, 3)
        self.assertFalse(withdrawn["hasPublishedVersion"])
        self.assertEqual(db.list_courses(), [])
        self.assertEqual(db.get_cloud_map_snapshot()["demandByKeyword"], {})
        self.assertEqual(len(db.list_comments(draft["id"], viewer_user_id=7)), 1)
        with self.assertRaises(KeyError):
            db.list_comments(draft["id"], viewer_user_id=8)

    def test_revision_and_owner_guard_concurrent(self):
        original = self.save()
        cid = original["id"]
        with self.assertRaises(PermissionError):
            self.save(owner=8, rev=1)
        with self.assertRaises(PermissionError):
            db.publish_course(cid, 8, 1)
        with self.assertRaises(PermissionError):
            db.delete_course(cid, 8, 1)
        with self.assertRaises(PermissionError):
            db.list_course_history(cid, 8)
        with self.assertRaises(db.CourseConflict):
            self.save(rev=None)
        with self.assertRaises(db.CourseConflict):
            self.save(rev=0)

        def compete(title):
            try:
                return self.save(fixture(title=title), rev=1)["revision"]
            except db.CourseConflict as exc:
                return ("conflict", exc.current_revision)
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(compete, ["Версия одного редактора", "Версия второго редактора"]))
        self.assertCountEqual(results, [2, ("conflict", 2)])
        history = db.list_course_history(cid, 7)
        self.assertEqual([x["revision"] for x in history], [2, 1])
        restored = db.rollback_course(cid, 7, 2, 1)
        self.assertEqual(restored["revision"], 3)
        self.assertEqual(restored["title"], original["title"])
        self.assertEqual(restored["status"], "draft")
        self.assertEqual(db.list_courses(), [])
        private = db.publish_course(cid, 7, 3, "private")
        self.assertEqual(private["status"], "published")
        self.assertEqual(private["visibility"], "private")
        self.assertEqual(db.list_courses(), [])
        with self.assertRaises(db.CourseConflict):
            db.delete_course(cid, 7, 3)
        self.assertTrue(db.delete_course(cid, 7, 4))
        with self.assertRaises(db.CourseConflict) as conflict:
            self.save(rev=0)
        self.assertEqual(conflict.exception.code, "id_retired")

    def test_draft_incomplete_publish_atomic_and_validation(self):
        empty = self.save({"id": "empty", "modules": [], "title": ""})
        self.assertEqual(empty["revision"], 1)
        with self.assertRaises(CourseValidationError):
            db.publish_course("empty", 7, 1)
        self.assertEqual(db.get_course("empty", 7)["revision"], 1)
        self.assertEqual(db.list_course_history("empty", 7)[0]["action"], "create")
        invalid = fixture()
        invalid["modules"][0]["steps"].append(invalid["modules"][0]["steps"][0].copy())
        with self.assertRaises(CourseValidationError):
            self.save(invalid)
        for url in ["javascript:alert(1)", "http://example.test/x", "https://user:pass@example.test/x", "//example.test/x", "/api/course-assets/../file"]:
            invalid = fixture()
            invalid["modules"][0]["steps"][0]["resourceUrl"] = url
            with self.assertRaises(CourseValidationError, msg=url):
                self.save(invalid)
        with self.assertRaises(CourseValidationError):
            decode_course_payload(b'{"id":"a","id":"b"}')
        with self.assertRaises(CourseValidationError):
            decode_course_payload(b'{"amount":NaN}')
        with self.assertRaises(CourseTooLarge):
            decode_course_payload(b" " * (MAX_COURSE_BYTES + 1))

    def test_new_steps_valid_and_invalid_keys(self):
        course = fixture()
        course["modules"][0]["steps"].extend([
            {"id": "media", "type": "media", "title": "Фото", "body": "Описание фотографии",
             "mediaKind": "image", "mediaUrl": "https://example.test/photo.png", "mediaAlt": "График"},
            {"id": "resource", "type": "resource", "title": "Материал", "body": "Прочитайте",
             "resourceUrl": "https://example.test/page", "resourceLabel": "Учебный текст"},
            {"id": "assignment", "type": "assignment", "title": "Работа", "body": "Решите вопрос",
             "rubric": ["Обоснование"], "sampleAnswer": "Пример ответа"},
            {"id": "assessment", "type": "assessment", "title": "Проверка", "body": "Решите задания", "passPercent": 75,
             "questions": [{"id": "qq1", "prompt": "2+2", "options": ["3", "4"], "correctIndices": [1], "explanation": "2+2=4"},
                           {"id": "qq2", "kind": "short", "prompt": "3+3", "options": [], "correctIndices": [],
                            "acceptedAnswers": ["6"], "explanation": "3+3=6"}]},
        ])
        self.save(course)
        published = db.publish_course(course["id"], 7, 1, "public")
        self.assertEqual(len(published["modules"][0]["steps"]), 5)
        broken = fixture("broken")
        broken["modules"][0]["steps"].append({"id": "test", "title": "Тест", "type": "quiz", "body": "Задача",
                                               "options": ["A", "B"], "correctIndex": 2})
        with self.assertRaises(CourseValidationError):
            validate_course(broken)

    def test_legacy_rows_migrate_without_reassignment_or_losing_reviews(self):
        legacy = self.base / "legacy.db"
        with closing(sqlite3.connect(legacy)) as conn, conn:
            conn.executescript("""CREATE TABLE custom_courses(
                id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT NOT NULL,author_user_id INTEGER,
                description TEXT NOT NULL,category TEXT NOT NULL,level TEXT NOT NULL,accent TEXT NOT NULL,
                modules_json TEXT NOT NULL,learners_count INTEGER NOT NULL,updated_at TEXT NOT NULL);
                CREATE TABLE course_comments(id INTEGER PRIMARY KEY AUTOINCREMENT,course_id TEXT NOT NULL,step_id TEXT,
                author TEXT NOT NULL,user_id INTEGER,text TEXT NOT NULL,created_at TEXT NOT NULL);
                CREATE TABLE course_ratings(course_id TEXT NOT NULL,user_id INTEGER NOT NULL,rating INTEGER NOT NULL,
                updated_at TEXT NOT NULL,PRIMARY KEY(course_id,user_id));""")
            conn.execute("INSERT INTO custom_courses VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                         ("old", "Старый курс", "Автор", None, "Описание", "Другое", "Базовый",
                          "#123456", json.dumps(fixture()["modules"]), 41, "2026-12-01T00:00:00+00:00"))
            conn.execute("INSERT INTO course_comments(course_id,step_id,author,text,created_at) VALUES(?,?,?,?,?)",
                         ("old", "s1", "Читатель", "Сохранилось", "2026-12-01"))
            conn.execute("INSERT INTO course_ratings VALUES(?,?,?,?)", ("old", 3, 4, "2026-12-01"))
        with patch.object(db, "COURSES_DB_PATH", legacy):
            db.init_courses_db()
            db.init_courses_db()
            row = db.get_course("old")
            self.assertEqual(row["status"], "published")
            self.assertEqual(row["learnersCount"], 41)
            self.assertEqual(row["ratingAvg"], 4)
            self.assertEqual(db.list_comments("old")[0]["text"], "Сохранилось")
            self.assertEqual(row["revision"], 1)
            with self.assertRaises(PermissionError):
                db.upsert_course(fixture("old"), 7, 1)
            with self.assertRaises(PermissionError):
                db.delete_course("old", 7, 1)


class ApiTests(unittest.TestCase):
    def setUp(self):
        import auth_db
        import ege_db
        import scheduler
        import course_assets
        from fastapi.testclient import TestClient
        stack = ExitStack()
        self.addCleanup(stack.close)
        base = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        for module, attribute, name in ((auth_db, "DB_PATH", "users.db"), (ege_db, "DB_PATH", "exams.db"),
                                         (db, "COURSES_DB_PATH", "courses.db"),
                                         (course_assets, "ASSET_DB_PATH", "assets.db"),
                                         (course_assets, "ASSET_ROOT", "media")):
            stack.enter_context(patch.object(module, attribute, base / name))
        stack.enter_context(patch.object(scheduler, "start_background_scheduler", lambda: None))
        import main
        # Other tests may already have imported main against their own temporary stores.
        auth_db.init_auth_db()
        db.init_courses_db()
        ege_db.init_db()
        self.owner = stack.enter_context(TestClient(main.app))
        self.other = stack.enter_context(TestClient(main.app))
        self.guest = stack.enter_context(TestClient(main.app))
        for client, name in ((self.owner, "studio_owner"), (self.other, "studio_other")):
            r = client.post("/api/auth/register", json={"username": name, "email": name+"@invalid.test", "password": "test-only-fixture"})
            self.assertEqual(r.status_code, 200, r.text)

    def test_http_permissions_stream_limit_and_conflict(self):
        payload = {**fixture(), "expectedRevision": 0, "learnersCount": 999999, "status": "published", "visibility": "public"}
        self.assertEqual(self.guest.post("/api/courses", json=payload).status_code, 401)
        self.assertEqual(self.guest.get("/api/courses?scope=mine").status_code, 401)
        r = self.owner.post("/api/courses", json=payload)
        self.assertEqual(r.status_code, 200, r.text)
        course = r.json()["course"]
        self.assertEqual(course["status"], "draft")
        self.assertEqual(course["author"], "studio_owner")
        self.assertEqual(course["learnersCount"], 1)
        url = "/api/courses/" + course["id"]
        self.assertEqual(self.guest.get(url).status_code, 404)
        self.assertEqual(self.other.post("/api/courses", json=payload).status_code, 403)
        self.assertEqual(self.other.delete(url+"?expectedRevision=1").status_code, 403)
        self.assertEqual(self.other.get(url+"/history").status_code, 403)
        self.assertEqual(self.other.post(url+"/publish", json={"expectedRevision": 1, "visibility": "public"}).status_code, 403)
        conflict = self.owner.post("/api/courses", json=payload)
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(conflict.json()["detail"]["currentRevision"], 1)
        limit = self.owner.post("/api/courses", content=b" "*(MAX_COURSE_BYTES+1), headers={"Content-Type": "application/json"})
        self.assertEqual(limit.status_code, 413)
        self.assertEqual(self.owner.post(url+"/publish", json={"expectedRevision": 1, "visibility": "public"}).status_code, 200)
        self.assertEqual(self.guest.get(url).json()["course"]["revision"], 2)
        self.assertEqual(self.owner.post(url+"/withdraw", json={"expectedRevision": 1}).status_code, 409)
        self.assertEqual(self.owner.post(url+"/withdraw", json={"expectedRevision": 2}).status_code, 200)
        self.assertEqual(self.guest.get(url).status_code, 404)
        self.assertEqual(self.guest.get(url+"/comments").status_code, 404)
        self.assertEqual(self.other.post(url+"/rate",json={"rating":5}).status_code, 404)

    def test_assets_references_are_course_bound_and_publication_bound(self):
        a,b = fixture("asset_a"), fixture("asset_b")
        self.assertEqual(self.owner.post("/api/courses", json=a).status_code, 200)
        self.assertEqual(self.other.post("/api/courses", json=b).status_code, 200)
        upload = self.owner.post("/api/course-assets", data={"course_id":"asset_a"}, files={"file":("reading.txt", b"Original learning text", "text/plain")})
        self.assertEqual(upload.status_code, 201, upload.text)
        asset_url = upload.json()["url"]
        self.assertEqual(self.guest.get(asset_url).status_code, 404)
        b["modules"][0]["steps"][0]["resourceUrl"] = asset_url
        b["expectedRevision"] = 1
        self.assertEqual(self.other.post("/api/courses", json=b).status_code, 422)
        a["modules"][0]["steps"][0]["resourceUrl"] = asset_url
        a["expectedRevision"] = 1
        self.assertEqual(self.owner.post("/api/courses", json=a).status_code, 200)
        self.assertEqual(self.guest.get(asset_url).status_code, 404)
        self.assertEqual(self.owner.post("/api/courses/asset_a/publish", json={"expectedRevision":2,"visibility":"public"}).status_code, 200)
        self.assertEqual(self.guest.get(asset_url).status_code, 200)
        fresh = self.owner.post("/api/course-assets", data={"course_id":"asset_a"}, files={"file":("draft.txt", b"Private new contents", "text/plain")})
        self.assertEqual(fresh.status_code, 201, fresh.text)
        fresh_url = fresh.json()["url"]
        a["modules"][0]["steps"][0]["resourceUrl"] = fresh_url
        a["expectedRevision"] = 3
        self.assertEqual(self.owner.post("/api/courses", json=a).status_code, 200)
        self.assertEqual(self.guest.get(asset_url).status_code, 200)
        self.assertEqual(self.guest.get(fresh_url).status_code, 404)
        self.assertEqual(self.owner.get(fresh_url).status_code, 200)
        self.assertEqual(self.owner.post("/api/courses/asset_a/withdraw", json={"expectedRevision":4}).status_code, 200)
        self.assertEqual(self.guest.get(asset_url).status_code, 404)
        self.assertEqual(self.guest.get(fresh_url).status_code, 404)
        import course_assets
        old_path=course_assets.ASSET_ROOT / asset_url.rsplit("/", 1)[-1]
        new_path=course_assets.ASSET_ROOT / fresh_url.rsplit("/", 1)[-1]
        # Withdrawal and historical versions retain their files.
        self.assertTrue(old_path.is_file())
        self.assertTrue(new_path.is_file())
        self.assertEqual(self.other.delete("/api/courses/asset_a?expectedRevision=5").status_code,403)
        self.assertTrue(old_path.is_file())
        response=self.owner.delete("/api/courses/asset_a?expectedRevision=5")
        self.assertEqual(response.status_code,200,response.text)
        self.assertFalse(response.json()["assetsCleanupPending"])
        self.assertFalse(old_path.exists())
        self.assertFalse(new_path.exists())
        self.assertEqual(self.owner.get(fresh_url).status_code,404)


if __name__ == "__main__":
    unittest.main()
