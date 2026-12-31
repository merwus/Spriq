"""HTTP regression tests: all application stores are temporary; no scheduler/network."""
import io
import sys
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import auth_db
import courses_db
import ege_db
import scheduler


class ApplicationRoutes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        base = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        for module, attribute, name in (
            (auth_db, "DB_PATH", "users.db"), (ege_db, "DB_PATH", "exams.db"),
            (courses_db, "COURSES_DB_PATH", "courses.db"),
        ):
            stack.enter_context(patch.object(module, attribute, base / name))
        stack.enter_context(patch.object(scheduler, "start_background_scheduler", lambda: None))
        import main
        cls.http = stack.enter_context(TestClient(main.app))

    def test_account_progress_and_conflicts(self):
        c = self.http
        self.assertTrue(c.get("/api/health").json()["ok"])
        self.assertEqual(c.get("/api/user/progress").status_code, 401)
        credentials = {"username": "demo_study", "email": "demo@example.invalid", "password": "test-only-fixture"}
        reg = c.post("/api/auth/register", json=credentials)
        self.assertEqual(reg.status_code, 200, reg.text)
        uid = reg.json()["user"]["id"]
        self.assertEqual(c.get("/api/auth/me").json()["user"]["id"], uid)
        url = "/api/user/progress"
        self.assertEqual(c.get(url).json(), {"userId": uid, "progress": None})
        body = {"userId": uid, "expectedUpdatedAt": None, "state": {"mathSolved": 2}}
        saved = c.put(url, json=body)
        self.assertEqual(saved.status_code, 200, saved.text)
        revision = saved.json()["updatedAt"]
        self.assertEqual(c.put(url, json={**body, "state": {}}).status_code, 409)
        self.assertEqual(c.put(url, json={**body, "userId": uid + 1, "expectedUpdatedAt": revision}).status_code, 409)
        self.assertEqual(c.put(url, json={**body, "expectedUpdatedAt": revision, "state": {"mathSolved": 3}}).status_code, 200)
        self.assertTrue(c.post("/api/auth/logout").json()["ok"])
        self.assertEqual(c.get(url).status_code, 401)
        self.assertEqual(c.post("/api/auth/login", json={"identifier": credentials["username"], "password": credentials["password"]}).status_code, 200)
        self.assertEqual(c.get(url).json()["progress"]["state"], {"mathSolved": 3})
        c.post("/api/auth/logout")

    def test_notes_and_flashcards(self):
        post = self.http.post
        url = "/api/notes/generate"
        self.assertEqual(post(url, json={"rawText": "  "}).status_code, 422)
        data = post(url, json={"title": "Проверка", "rawText": "Тезис: проверяемая мысль.\nПример: конкретный случай."}).json()
        self.assertEqual(len(data["cards"]), 2)
        self.assertIn("проверяемая мысль", data["markdown"])

    def test_document_extraction_and_annotations(self):
        from docx import Document
        from pypdf import PdfWriter
        doc = Document()
        doc.add_paragraph("Метод: последовательность шагов.")
        doc.add_table(rows=1, cols=1).cell(0, 0).text = "Таблица: отражает наблюдения."
        stream = io.BytesIO()
        doc.save(stream)
        url = "/api/notes/from-media"
        post = self.http.post
        doc_res = post(url, files={"file": ("lesson.docx", stream.getvalue())}, data={"transcript": "Комментарий: ручное уточнение."})
        self.assertEqual(doc_res.status_code, 200, doc_res.text)
        for word in ("Метод", "Таблица", "Комментарий"):
            self.assertIn(word, doc_res.json()["extractedText"])
        pdf = PdfWriter()
        pdf.add_blank_page(width=120, height=120)
        out = io.BytesIO()
        pdf.write(out)
        files = {"file": ("scan.pdf", out.getvalue(), "application/pdf")}
        self.assertEqual(post(url, files=files).status_code, 422)
        with_text = post(url, files=files, data={"transcript": "Работаем по ручному тексту"})
        self.assertEqual(with_text.status_code, 200, with_text.text)
        self.assertIn("ручному тексту", with_text.json()["markdown"])

    def test_audio_and_video_require_real_source(self):
        url = "/api/notes/from-media"
        for filename, mime, kind in (("sample.mp3", "audio/mpeg", "audio"), ("sample.webm", "video/webm", "video")):
            files = {"file": (filename, b"fixture", mime)}
            self.assertEqual(self.http.post(url, files=files).status_code, 422)
            response = self.http.post(url, files=files, data={"transcript": "Гипотеза: проверяемое предположение."})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["sourceKind"], kind)
            self.assertEqual(len(response.json()["cards"]), 1)


if __name__ == "__main__":
    unittest.main()
