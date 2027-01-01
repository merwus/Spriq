"""HTTP regression tests: all application stores are temporary; no scheduler/network."""
import io
import sqlite3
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
        cls.main = main
        # Default fixture endpoints never run actual models or start any external
        # downloads; real engines have their own opt-in smoke/regression tests.
        for name in ("summarize_note", "suggest_defense_questions", "suggest_interview", "suggest_interview_roadmap", "coach_project", "explain_code", "generate_practice_task"):
            stack.enter_context(patch.object(main, name, return_value=None))
        stack.enter_context(patch.object(main, "transcribe_media", side_effect=main.MediaInvalid("invalid fixture")))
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

    def test_profile_login_name_normalization_and_login_timestamp(self):
        c = self.http
        registered = c.post("/api/auth/register", json={
            "username": "Ученик_А", "email": "profile@example.invalid", "password": "test-profile-fixture",
        })
        self.assertEqual(registered.status_code, 200, registered.text)
        self.assertIn("no-store", registered.headers["cache-control"])
        self.assertIn("no-store", c.get("/api/user/progress").headers["cache-control"])
        self.addCleanup(c.post, "/api/auth/logout")
        self.assertEqual(c.put("/api/auth/profile", json={"username": "   "}).status_code, 422)
        self.assertEqual(c.get("/api/auth/me").json()["user"]["username"], "Ученик_А")
        renamed = c.put("/api/auth/profile", json={"username": "  Автор_Ё  "})
        self.assertEqual(renamed.json()["user"]["username"], "Автор_Ё")
        c.post("/api/auth/logout")
        login = c.post("/api/auth/login", json={"identifier":"автор_ё", "password":"test-profile-fixture"})
        self.assertEqual(login.status_code, 200, login.text)
        self.assertEqual(login.json()["user"], c.get("/api/auth/me").json()["user"])
        duplicate = c.post("/api/auth/register", json={
            "username":"АВТОР_Ё", "email":"second@example.invalid", "password":"second-test-fixture",
        })
        self.assertEqual(duplicate.status_code, 409, duplicate.text)
        self.assertEqual(c.get("/api/auth/me").json()["user"]["email"], "profile@example.invalid")

    def test_legacy_cyrillic_collisions_preserve_both_accounts(self):
        # Before the folded-key migration SQLite NOCASE allowed both spellings.
        with tempfile.TemporaryDirectory() as tmp, patch.object(auth_db, "DB_PATH", Path(tmp) / "legacy.db"):
            with auth_db.get_conn() as db:
                db.execute("""
                    CREATE TABLE users (
                        id INTEGER PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE,
                        email TEXT UNIQUE COLLATE NOCASE, password_hash TEXT, password_salt TEXT,
                        avatar_color TEXT, role TEXT, is_pro INTEGER, created_at TEXT, last_login_at TEXT
                    )
                """)
                db.executemany("INSERT INTO users (id, username, email) VALUES (?, ?, ?)", [
                    (1, "Ученик", "first@example.invalid"), (2, "ученик", "second@example.invalid"),
                ])
            auth_db.init_auth_db()
            auth_db.init_auth_db()
            for ident, expected in (("Ученик", 1), ("ученик", 2), ("FIRST@EXAMPLE.INVALID", 1)):
                self.assertEqual(auth_db.find_user_for_login(ident)["id"], expected)
            self.assertIsNone(auth_db.find_user_for_login("УЧЕНИК"))
            with self.assertRaises(sqlite3.IntegrityError):
                auth_db.create_user("УчЕнИк", "third@example.invalid", "test-migration-fixture")

    def test_both_document_tools_keep_table_order_and_merged_cells(self):
        from docx import Document
        doc = Document()
        doc.add_paragraph("Сначала заголовок")
        row = doc.add_table(rows=1, cols=2).rows[0]
        row.cells[0].merge(row.cells[1]).text = "Единая ячейка"
        doc.add_paragraph("Затем вывод")
        stream = io.BytesIO()
        doc.save(stream)
        for url, key in (("/api/defense/upload","text"), ("/api/notes/from-media","extractedText")):
            with self.subTest(url=url):
                res = self.http.post(url,files={"file":("конспект.docx",stream.getvalue())})
                self.assertEqual(res.status_code, 200, res.text)
                self.assertEqual(res.json()[key].splitlines(), ["Сначала заголовок", "Единая ячейка", "Затем вывод"])

    def test_windows_unicode_text_in_both_document_tools(self):
        message = "Кислород: химический элемент."
        for url, key in (("/api/defense/upload","text"), ("/api/notes/from-media","extractedText")):
            for enc in ("utf-8-sig", "utf-16", "cp1251"):
                with self.subTest(url=url, encoding=enc):
                    response = self.http.post(url, files={"file":("Тема.txt", message.encode(enc))})
                    self.assertEqual(response.status_code, 200, response.text)
                    self.assertEqual(response.json()[key], message)

    def test_defense_table_only_report_and_visible_character_count(self):
        from docx import Document
        doc = Document()
        doc.add_table(rows=1, cols=1).cell(0,0).text = "Таблица: исходные данные для защиты"
        stream = io.BytesIO(); doc.save(stream)
        result = self.http.post("/api/defense/upload", files={"file":("Диплом.docx",stream.getvalue())})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertIn("исходные данные", result.json()["text"])
        result = self.http.post("/api/defense/upload", files={"file":("Тема.txt", b"a"*100_001)}).json()
        self.assertEqual(result["charCount"],len(result["text"]))
        self.assertTrue(result["truncated"])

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

    def test_local_media_extraction_is_reviewable_and_does_not_generate_note(self):
        c=self.http
        payload={"transcript":"Функция объединяет данные. Результат: 42.","engine":"faster-whisper","model":"whisper-small","durationSeconds":8.0}
        with patch.object(self.main,"transcribe_media",return_value=payload) as engine, patch.object(self.main,"summarize_note") as summarize:
            response=c.post("/api/notes/from-media",files={"file":("lecture.wav",b"synthetic","audio/wav")},data={"transcribeOnly":"true","language":"ru"})
            self.assertEqual(response.status_code,200,response.text)
            result=response.json(); self.assertEqual(result["extractedText"],payload["transcript"])
            self.assertEqual(result["engine"],"faster-whisper");self.assertEqual(result["model"],"whisper-small")
            self.assertTrue(result["transcriptReviewRequired"]);self.assertEqual(result["cards"],[]);self.assertEqual(result["markdown"],"")
            self.assertEqual(engine.call_args.args[1],"ru-RU");self.assertFalse(summarize.called)
        with patch.object(self.main,"transcribe_media") as engine:
            response=c.post("/api/notes/from-media",files={"file":("lecture.mp3",b"manual text source","audio/mpeg")},data={"transcript":"Формула: F = ma"})
            self.assertEqual(response.status_code,200,response.text);self.assertFalse(engine.called)
            self.assertEqual(response.json()["extractionEngine"],"transcript-guided")

    def test_note_model_provenance_and_deterministic_fallback(self):
        c=self.http;url="/api/notes/generate";data={"title":"Тема","rawText":"Список: изменяемая коллекция. Кортеж: неизменяемая коллекция."}
        rule=c.post(url,json=data).json();self.assertEqual(rule["engine"],"local-rules")
        model={"markdown":"# Пример\n- Список: изменяемая коллекция.","cards":[{"front":"Какое свойство у списка?","back":"Изменяемая коллекция."}],"model":"Qwen3.5-4B-Q4_K_M","engine":"local-ai"}
        with patch.object(self.main,"summarize_note",return_value=model):
            response=c.post(url,json=data);self.assertEqual(response.status_code,200,response.text)
            self.assertEqual(response.json()["engine"],"local-ai"); self.assertEqual(response.json()["cards"],model["cards"])
        self.assertEqual(c.post(url,json=data,headers={"Origin":"https://unrelated.invalid","Sec-Fetch-Site":"cross-site"}).status_code,403)

    def test_mentor_and_goal_are_explicit_advisory_only(self):
        c=self.http; mentor={"lang":"python","topicTitle":"Списки","taskPrompt":"Отфильтруйте элементы коллекции.","userCode":"values = [1, 2]","question":"Как обработать пустое значение?"}
        empty=c.post("/api/code/mentor",json=mentor).json()
        self.assertEqual(empty["reply"],"");self.assertEqual(empty["engine"],"local-curriculum")
        with patch.object(self.main,"explain_code",return_value="Рассмотрите пустую коллекцию как отдельный граничный случай.") as explain:
            response=c.post("/api/code/mentor",json=mentor);self.assertEqual(response.status_code,200,response.text)
            self.assertEqual(response.json()["engine"],"local-ai");self.assertEqual(explain.call_args.kwargs["user_code"],mentor["userCode"])
        self.assertEqual(c.post("/api/code/mentor",json={**mentor,"userCode":"x"*1801}).status_code,422)
        goal={"lang":"python","currentTitle":"Дневник","spec":{"problem":"Сохранять заметки"},"userMessage":"Как начать?","history":[{"private":"unused"}]}
        with patch.object(self.main,"coach_project",return_value="Проверьте, какой формат данных понадобится.") as coach:
            response=c.post("/api/code/pet-chat",json=goal);self.assertEqual(response.status_code,200,response.text)
            self.assertEqual(response.json()["engine"],"local-ai");self.assertEqual(coach.call_args.args[2],goal["spec"]);self.assertEqual(len(coach.call_args.args),4)
        self.assertEqual(c.post("/api/code/pet-chat",json={**goal,"spec":{"unknown":"private"}}).status_code,422)
        with patch.object(self.main,"generate_practice_task",return_value="Опишите отдельно сценарий пустой коллекции."):
            data=c.post("/api/code/generate",json={"lang":"python","topicTitle":"Списки","level":"Базовый"}).json()
            self.assertEqual(data["engine"],"local-ai");self.assertEqual(data["verification"],"manual")

    def test_interview_roadmap_branch_is_one_optional_call_and_validates_request(self):
        c=self.http
        description="Нужны Python и SQL для анализа данных."
        candidates=[{"id":"sql","title":"SQL","focus":"SQL","courses":["Запросы"],"questions":["Как выбрать строки?"]}]
        request={"title":"Junior Python","description":description,"roadmapCandidates":candidates}
        fixture={"roadmap":[{"stageId":"sql","courseIndex":1,"questionIndex":1,"excerpt":description,"start":0,"end":len(description),"sourceLocation":"Строка 1"}],"coverage":"full","model":"Qwen3.5-4B-Q4_K_M","questions":[],"skills":[],"checklist":[],"skillEvidence":[]}
        base=c.post("/api/interview/analyze",json={"title":request["title"],"description":description}).json()
        with patch.object(self.main,"suggest_interview",side_effect=AssertionError("unnecessary second model call")),patch.object(self.main,"suggest_interview_roadmap",return_value=fixture) as model:
            res=c.post("/api/interview/analyze",json=request)
            self.assertEqual(res.status_code,200,res.text)
            model.assert_called_once_with(request["title"],description,candidates)
            result=res.json()
            self.assertEqual(result["engine"],"local-rules")
            self.assertEqual(result["skills"],base["skills"])
            self.assertEqual(result["aiRoadmap"],fixture["roadmap"])
            self.assertEqual(result["aiRoadmapCoverage"],"full")
            self.assertEqual(result["aiEngine"],"local-ai")
        fallback=c.post("/api/interview/analyze",json=request).json()
        self.assertNotIn("aiRoadmap",fallback)
        self.assertNotIn("aiEngine",fallback)
        self.assertIn("не вернула проверяемый порядок",fallback["aiReason"])
        long=[{**candidates[0],"id":f"stage-{n}"} for n in range(12)]
        with patch.object(self.main,"suggest_interview_roadmap",return_value=None) as model:
            self.assertEqual(c.post("/api/interview/analyze",json={**request,"roadmapCandidates":long}).status_code,200)
            model.assert_called_once_with(request["title"],description,long)
        for invalid in [[],candidates*10,long+[{**candidates[0],"id":"excess"}],[{**candidates[0],"id":"bad id"}],[{**candidates[0],"questions":["z"*241]}],[{**candidates[0],"secret":"unrelated"}]]:
            self.assertEqual(c.post("/api/interview/analyze",json={**request,"roadmapCandidates":invalid}).status_code,422)

    def test_defense_and_interview_keep_base_checks_separate_from_advice(self):
        c=self.http
        description="Junior Python developer. Python и PostgreSQL. Нужны автотесты и Git."
        base=c.post("/api/interview/analyze",json={"title":"Junior Python","description":description}).json()
        fixture={"skills":["Python"],"checklist":["Подготовьте фактический пример работы с тестами."],"questions":["Как проверять транзакции?"],"skillEvidence":[{"skill":"Python","evidence":"Python и PostgreSQL."}],"model":"fixture"}
        with patch.object(self.main,"suggest_interview",return_value=fixture):
            x=c.post("/api/interview/analyze",json={"title":"Junior Python","description":description}).json()
            self.assertEqual(x["seniority"],base["seniority"]);self.assertEqual(x["skills"],base["skills"])
            self.assertEqual(x["aiEngine"],"local-ai");self.assertEqual(x["aiQuestions"],fixture["questions"])
        source="Метод: эксперимент. Группа A использует исходный процесс, группа B новый. Измеряется время обработки."
        payload={"documentName":"Проверка","text":source,"maxQuestions":2}
        base=c.post("/api/defense/generate",json=payload).json()
        extra=[{"id":"ai0","question":"Что измеряется?","referenceAnswer":"Измеряется время обработки.","evidence":"Измеряется время обработки.","sourceLocation":"Источник","category":"Метод","model":"fixture"}]
        with patch.object(self.main,"suggest_defense_questions",return_value=extra):
            x=c.post("/api/defense/generate",json=payload).json()
            self.assertEqual(x["questions"],base["questions"]);self.assertEqual(x["aiQuestions"],extra);self.assertEqual(x["aiEngine"],"local-ai")

if __name__ == "__main__":
    unittest.main()
