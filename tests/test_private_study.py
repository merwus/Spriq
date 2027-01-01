"""Authenticated route tests with two disposable learners and an isolated SQLite database."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
import auth_db
import private_study

class StudySyncTest(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory();self.addCleanup(temp.cleanup)
        loc=patch.object(auth_db,"DB_PATH",Path(temp.name)/"test.db");loc.start();self.addCleanup(loc.stop)
        auth_db.init_auth_db()
        with auth_db.get_conn() as db:
            for uid in (1,2):
                db.execute("INSERT INTO users (id,username,email,password_hash,password_salt,created_at) VALUES (?,?,?,?,?,?)",(uid,f"demo{uid}",f"test{uid}@invalid.test","-","-","2027"))
        self.tokens={i:{"Authorization":"Bearer "+auth_db.create_session(i)} for i in (1,2)}
        app=FastAPI();app.include_router(private_study.router);self.client=TestClient(app);self.addCleanup(self.client.close)
        self.key='spriq_private_v1:["account:1","plan","x"]'
    def put(self,val,rev=0,key=None,uid=1):return self.client.put("/api/user/study",headers=self.tokens[uid],json={"userId":uid,"key":key or self.key,"value":val,"expected":rev})
    def read(self,uid=1,after=0):return self.client.get(f"/api/user/study?userId={uid}&after={after}",headers=self.tokens[uid])
    def test_scope_and_non_learning_records(self):
        self.assertEqual(self.client.get("/api/user/study?userId=1").status_code,401)
        self.assertEqual(self.put('{"name":"mine"}').status_code,200)
        self.assertEqual(self.read(2).json()["rows"],[])
        self.assertEqual(self.put("{}",uid=2).status_code,422)
        self.assertEqual(self.client.get("/api/user/study?userId=1",headers=self.tokens[2]).status_code,409)
        for key in ["spriq_auth_token_hint_v1",'spriq_private_v1:["guest","plan","x"]','spriq_private_v1:["account:1","audio","x"]','spriq_exam_v3:["account:2","ege","mock:one"]']:
            self.assertEqual(self.put("{}",key=key).status_code,422)
    def test_cas_idempotency_and_pull(self):
        first=self.put('{"n":1}').json()['revision'];second=self.put('{"n":2}',first).json()['revision']
        self.assertEqual(self.put('{"n":3}',first).status_code,409)
        self.assertEqual(self.put('{"n":2}',first).json()['revision'],second)
        self.assertEqual(self.read(after=first).json()['rows'][0]['value'],'{"n":2}')
        self.assertEqual(self.read(after=second).json()['rows'],[])
    def test_immutable_events_and_atomic_reset(self):
        k=self.key.replace('"plan"','"attempt"')
        rev=self.put('{"n":1}',key=k).json()["revision"]
        self.assertEqual(self.put('{"n":3}',rev,key=k).status_code,409)
        later=self.put("[]").json()["revision"]
        self.assertEqual(self.client.delete(f"/api/user/study?userId=1&expected={rev}",headers=self.tokens[1]).status_code,409)
        ack=self.client.delete(f"/api/user/study?userId=1&expected={later}",headers=self.tokens[1]).json()
        self.assertEqual(ack['deleted'],2);self.assertEqual([r["value"] for r in self.read(after=later).json()["rows"]],[None,None])
        self.assertEqual(self.put('{"old":1}',rev,key=k).status_code,409)
    def test_limits_and_supported_shapes(self):
        for key,val in [('spriq_language_writing_draft_v1:["account:1","de","prompt"]',"Hallo!"),('spriq_exam_v3:["account:1","oge","mock:ru1"]',"{}"),('spriq_code_draft_v2:account%3A1:p:py:id:blank','{"code":"x"}'),('spriq_private_v1:["account:1","speaking-practice","fr-1"]','{"round":0}'),('spriq_private_v1:["account:1","digital-progress","a"]','{}')]:
            self.assertEqual(self.put(val,key=key).status_code,200,key)
        self.assertEqual(self.put("not json").status_code,422)
        for invalid in ('{"x": NaN}','{"x": Infinity}','{"x": -Infinity}','{"x": 1e999}'):
            self.assertEqual(self.put(invalid).status_code,422,invalid)
        hdr={**self.tokens[1],"Origin":"https://other.invalid"};self.assertEqual(self.client.put("/api/user/study",headers=hdr,json={}).status_code,403)
        with patch.object(private_study,'MAX_USER',5):self.assertEqual(self.put('{"long":true}').status_code,413)
