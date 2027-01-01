"""Reproducible request/session/database regressions. Temporary stores only."""
import io
import sys
import tempfile
import threading
import time
import unittest
import zipfile
from contextlib import ExitStack
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
import auth_db
import courses_db
import ege_db
import scheduler
import request_security
import document_text

class BackendSecurityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack=ExitStack()
        cls.addClassCleanup(stack.close)
        base=Path(stack.enter_context(tempfile.TemporaryDirectory()))
        for module, attribute, name in ((auth_db,"DB_PATH","auth.db"), (ege_db,"DB_PATH","ege.db"), (courses_db,"COURSES_DB_PATH","courses.db")):
            stack.enter_context(patch.object(module, attribute, base/name))
        stack.enter_context(patch.object(scheduler,"start_background_scheduler",lambda:None))
        already_imported="main" in sys.modules
        import main
        cls.main=main
        if already_imported:
            main.init_db();main.init_auth_db();main.init_courses_db();main.init_portfolio_db();main.init_learning_feedback()
        else:
            stack.callback(sys.modules.pop,"main",None)
        cls.a=auth_db.create_user("test_a","audit-a@example.invalid","test-only-fixture")
        cls.b=auth_db.create_user("test_b","audit-b@example.invalid","test-only-fixture")
        cls.token_a=auth_db.create_session(cls.a["id"])
        cls.token_b=auth_db.create_session(cls.b["id"])

    def setUp(self):
        self.http=TestClient(self.main.app,base_url="https://spriq.example.invalid")
        self.addCleanup(self.http.close)

    def test_cookie_and_stale_bearer_cannot_mutate_another_account(self):
        self.http.cookies.set("spriq_session",self.token_b)
        bad={"Authorization":"Bearer "+self.token_a}
        for url in ("/api/auth/me","/api/user/progress","/api/courses?scope=mine"):
            self.assertEqual(self.http.get(url,headers=bad).status_code,409,url)
        for hdr in (bad, {"X-SPRIQ-Account":str(self.a["id"])}):
            self.assertEqual(self.http.put("/api/auth/profile",json={"username":"wrong_name"},headers=hdr).status_code,409)
            self.assertEqual(self.http.post("/api/auth/logout",headers=hdr).status_code,409)
        current=self.http.get("/api/auth/me",headers={"Authorization":"Bearer "+self.token_b,"X-SPRIQ-Account":str(self.b["id"])})
        self.assertEqual(current.json()["user"]["username"],self.b["username"])
        self.assertIsNotNone(auth_db.get_user_by_session_token(self.token_a))
        self.assertIsNotNone(auth_db.get_user_by_session_token(self.token_b))

    def test_origin_guard_cross_site_logout_upload_feedback_and_production_loopback(self):
        self.http.cookies.set("spriq_session",self.token_b)
        for origin,site in [("https://other.invalid","cross-site"),("https://sibling.spriq.example.invalid","same-site"),("http://localhost:5173","same-site"),("http://spriq.example.invalid","same-site")]:
            headers={"Origin":origin,"Sec-Fetch-Site":site}
            self.assertEqual(self.http.post("/api/auth/logout",headers=headers).status_code,403)
            self.assertEqual(self.http.post("/api/defense/upload",headers=headers,files={"file":("a.txt",b"fixture")}).status_code,403)
            self.assertEqual(self.http.post("/api/feedback",headers=headers,json={"module":"x","itemId":"1"}).status_code,403)
        self.assertTrue(self.http.get("/api/auth/me").json()["authenticated"])
        self.assertEqual(self.http.put("/api/auth/profile",headers={"Origin":"https://spriq.example.invalid:443"},json={"avatarColor":"#123456"}).status_code,200)
        with TestClient(self.main.app,base_url="http://127.0.0.1:8000") as dev:
            with patch.object(self.main,"generate_practice_task",return_value=None):
                response=dev.post("/api/code/generate",headers={"Origin":"http://localhost:5173","Sec-Fetch-Site":"same-origin"},
                                  json={"lang":"python","topicTitle":"Списки"})
            self.assertEqual(response.status_code,200,response.text)

    def test_validation_does_not_echo_password_or_crash_on_nan(self):
        payload=b'{"identifier":"user","password":"private-fixture-' + b'x'*130 + b'"}'
        response=self.http.post("/api/auth/login",content=payload,headers={"Content-Type":"application/json"})
        self.assertEqual(response.status_code,422,response.text)
        self.assertNotIn("private-fixture",response.text)
        response=self.http.post("/api/auth/login",content=b'{"identifier":NaN,"password":"fixture"}',headers={"Content-Type":"application/json"})
        self.assertEqual(response.status_code,422,response.text)

    def test_content_length_and_chunked_limit_precede_route(self):
        with patch.dict(request_security.CAPS,{"/api/auth/login":100}), patch.object(self.main,"find_user_for_login") as lookup:
            response=self.http.post("/api/auth/login",content=b"x"*101,headers={"Content-Type":"application/json"})
            self.assertEqual(response.status_code,413,response.text)
            chunked=self.http.post("/api/auth/login",content=iter([b"x"*65,b"y"*65]),headers={"Content-Type":"application/json"})
            self.assertEqual(chunked.status_code,413,chunked.text)
            lookup.assert_not_called()

    def test_progress_rejects_nonfinite_unicode_and_byte_overflow_without_corrupting_saved_version(self):
        uid=self.a["id"]; headers={"Authorization":"Bearer "+self.token_a,"Content-Type":"application/json"}
        revision=auth_db.save_user_progress(uid,{"x":1},None)
        before=auth_db.get_user_progress(uid)
        for raw in ('{"userId":%d,"expectedUpdatedAt":"%s","state":{"x":NaN}}' % (uid,revision),
                    '{"userId":%d,"expectedUpdatedAt":"%s","state":{"x":"\\ud800"}}' % (uid,revision)):
            response=self.http.put("/api/user/progress",content=raw.encode(),headers=headers)
            self.assertEqual(response.status_code,422,response.text)
        response=self.http.put("/api/user/progress",json={"userId":uid,"expectedUpdatedAt":revision,"state":{"x":"Я"*256_000}},headers=headers)
        self.assertEqual(response.status_code,413,response.text)
        self.assertEqual(auth_db.get_user_progress(uid),before)
        self.assertEqual(self.http.get("/api/user/progress",headers=headers).json()["progress"],before)

    def test_expired_records_pruned_for_other_ip_and_bucket(self):
        now=time.time()
        with auth_db.get_conn() as db:
            db.execute("INSERT INTO rate_limits VALUES(?,?,?)",("old","old-fixture",now-7200))
            db.execute("INSERT INTO rate_limits VALUES(?,?,?)",("portfolio-save","active-fixture",now-3500))
        self.assertTrue(auth_db.check_and_record_rate_limit("auth","new-fixture",4,300))
        with auth_db.get_conn() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM rate_limits WHERE client_ip='old-fixture'").fetchone()[0],0)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM rate_limits WHERE client_ip='active-fixture'").fetchone()[0],1)

    def test_parallel_failure_snapshots_do_not_lose_failed_attempts(self):
        user=auth_db.create_user("audit_lock","audit-lock@example.invalid","test-lock-fixture")
        uid=user["id"]; gate=threading.Barrier(5)
        def fail(_):
            gate.wait(timeout=5)
            return auth_db.record_failed_login(uid,0)
        with ThreadPoolExecutor(max_workers=5) as pool:
            result=list(pool.map(fail,range(5)))
        self.assertTrue(any(result))
        row=auth_db.find_user_for_login("audit_lock")
        self.assertTrue(auth_db.is_account_locked(row))
        with self.assertRaises(auth_db.AccountLocked):
            auth_db.record_successful_login(uid)
        old=row["locked_until"]
        self.assertEqual(auth_db.record_failed_login(uid,0),old)
        self.assertEqual(auth_db.find_user_for_login("audit_lock")["locked_until"],old)

    def test_document_expansion_and_concurrent_slots_are_bounded(self):
        output=io.BytesIO()
        with zipfile.ZipFile(output,"w",compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr("word/document.xml", b"fixture"*1200)
        with patch.object(document_text,"MAX_DOCX_MEMBER_BYTES",500):
            response=self.http.post("/api/defense/upload",files={"file":("fixture.docx",output.getvalue())})
            self.assertEqual(response.status_code,422,response.text)
            self.assertIn("распаковки",response.text)
        document_text._document_slots.acquire(); document_text._document_slots.acquire()
        try:
            response=self.http.post("/api/defense/upload",files={"file":("fixture.docx",output.getvalue())})
            self.assertEqual(response.status_code,429,response.text)
            self.assertIn("retry-after",response.headers)
        finally:
            document_text._document_slots.release();document_text._document_slots.release()

    def test_whitespace_is_not_a_valid_ai_request(self):
        for path, data in (
            ("/api/code/generate",{"lang":"python","topicTitle":"   "}),
            ("/api/code/pet-chat",{"lang":"python","userMessage":"   "}),
            ("/api/interview/analyze",{"title":"Разработчик","description":" "*12}),
            ("/api/defense/generate",{"documentName":"Report","text":" "*12}),
        ):
            with self.subTest(path=path):
                res=self.http.post(path,json=data)
                self.assertEqual(res.status_code,422,res.text)
                self.assertEqual(res.json()["detail"]["reason"],"unclear")

    def test_manual_sync_cannot_overlap_background_sync(self):
        headers={"Authorization":"Bearer "+self.token_a}
        self.assertTrue(scheduler._sync_cycle_lock.acquire(blocking=False))
        try:
            with patch.object(scheduler,"sync_subject_sources") as run:
                for path, body in (("/api/ege/sync",{"subject":"russian"}),
                                   ("/api/exam/sync",{"subject":"math_prof"}),
                                   ("/api/exam/sync",None)):
                    response=self.http.post(path,json=body,headers=headers)
                    self.assertEqual(response.status_code,429,response.text)
                    self.assertEqual(response.headers["retry-after"],"30")
                run.assert_not_called()
        finally:
            scheduler._sync_cycle_lock.release()

    def test_oversized_exam_query_is_client_error(self):
        response=self.http.get("/api/ege/tasks?number=99999999999999999999999999999999")
        self.assertEqual(response.status_code,422,response.text)
        self.assertEqual(self.http.get("/api/ege/tasks?number=1").status_code,200)

if __name__=="__main__":
    unittest.main()
