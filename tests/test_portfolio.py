"""Private owner API, scoped recipient access, evidence and immutable versions."""
import base64
import struct
import sys
import tempfile
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from fastapi import FastAPI
from fastapi.testclient import TestClient
import auth_db
import portfolio_routes as pf


def fixture(content="Реальный вывод 42"):
    return {"project":"typescript:task-list","title":"Каталог","note":"Первая версия",
        "sourceDigest":"a"*64,"preview":{"kind":"text","content":content},"evidence":[]}


def png64(label=b""):
    def chunk(tag,content):
        return struct.pack(">I",len(content))+tag+content+struct.pack(">I",zlib.crc32(tag+content))
    data=(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",1,1,8,6,0,0,0))
          +(chunk(b"tEXt",b"notes\x00"+label) if label else b"")+chunk(b"IDAT",zlib.compress(b"\x00\x11\x55\x77\xff"))+chunk(b"IEND",b""))
    return base64.b64encode(data).decode()


class PortfolioTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory();self.addCleanup(temp.cleanup)
        loc=patch.object(auth_db,"DB_PATH",Path(temp.name)/"test.db");loc.start();self.addCleanup(loc.stop)
        auth_db.init_auth_db();pf.init_portfolio_db()
        def account(name):
            user=auth_db.create_user(name,name+"@example.invalid","example-passphrase","#112233")
            return user["id"],{"Authorization":"Bearer "+auth_db.create_session(user["id"],"QA")}
        self.uid,self.headers=account("PortfolioQA")
        self.other,self.other_headers=account("PortfolioOther")
        app=FastAPI();app.include_router(pf.router);self.client=TestClient(app);self.addCleanup(self.client.close)
        self.root="/api/portfolio/owners/"+str(self.uid)

    def save(self,data=None):
        r=self.client.post(self.root,json=data or fixture(),headers=self.headers)
        self.assertEqual(r.status_code,201,r.text);return r.json()

    def test_owner_identity_and_no_public_listing(self):
        item=self.save()
        self.assertEqual(self.client.get(self.root).status_code,401)
        self.assertEqual(self.client.get(self.root,headers=self.other_headers).status_code,403)
        self.assertEqual(self.client.get("/api/portfolio/owners/"+str(self.other)+"/"+item["id"],headers=self.other_headers).status_code,404)
        for action in ("/share",""):
            self.assertEqual(self.client.delete(self.root+"/"+item["id"]+action,headers=self.other_headers).status_code,403)
        response=self.client.get(self.root,headers=self.headers)
        self.assertEqual(response.headers["cache-control"],"private, no-store")
        self.assertNotIn("payload",response.json()[0]);self.assertEqual(response.json()[0]["comments"],0)

    def test_revision_closure_and_comments(self):
        a,b=self.save(),self.save(fixture("Новый вывод"))
        self.assertEqual([a["version"],b["version"]],[1,2])
        self.assertNotEqual(a["digest"],b["digest"])
        self.assertEqual(self.client.put(self.root+"/"+a["id"],json=fixture(),headers=self.headers).status_code,405)
        p=self.root+"/"+a["id"]
        cap=self.client.post(p+"/share",headers=self.headers).json()["token"]
        open_data=lambda token:self.client.post("/api/portfolio/open",json={"token":token})
        read=open_data(cap)
        self.assertEqual(read.json()["payload"]["preview"]["content"],fixture()["preview"]["content"])
        self.assertNotIn("project",read.json()["payload"]);self.assertNotIn("id",read.json())
        self.assertEqual(self.client.post("/api/portfolio/feedback",json={"token":cap,"text":"Покажите итог."}).status_code,201)
        self.assertNotIn("feedback",open_data(cap).json())
        self.assertEqual(self.client.get(p,headers=self.headers).json()["feedback"][0]["text"],"Покажите итог.")
        self.assertEqual(self.client.get(self.root+"/"+b["id"],headers=self.headers).json()["feedback"],[])
        new=self.client.post(p+"/share",headers=self.headers).json()["token"]
        self.assertNotEqual(new,cap);self.assertEqual(open_data(cap).status_code,404)
        self.assertEqual(open_data(new).status_code,200)
        with auth_db.get_conn() as db:
            row=db.execute("SELECT capability FROM portfolio_versions WHERE id=?",(a["id"],)).fetchone()
            self.assertNotIn(new,row[0]);self.assertEqual(len(row[0]),64)
        self.assertEqual(self.client.delete(p+"/share",headers=self.headers).status_code,200)
        self.assertEqual(open_data(new).status_code,404)
        self.assertEqual(self.client.post("/api/portfolio/feedback",json={"token":new,"text":"Late."}).status_code,404)

    def test_expiry_delete_and_nonreused_version(self):
        a=self.save();p=self.root+"/"+a["id"]
        cap=self.client.post(p+"/share",headers=self.headers).json()["token"]
        with auth_db.get_conn() as db: db.execute("UPDATE portfolio_versions SET expiry='2020-01-01' WHERE id=?",(a["id"],))
        self.assertEqual(self.client.post("/api/portfolio/open",json={"token":cap}).status_code,404)
        new=self.client.post(p+"/share",headers=self.headers).json()["token"]
        self.assertEqual(self.client.delete(p,headers=self.headers).status_code,200)
        self.assertEqual(self.client.post("/api/portfolio/open",json={"token":new}).status_code,404)
        self.assertEqual(self.save()["version"],2)

    def test_payload_validation_evidence_and_quota(self):
        for bad in (dict(fixture(),sourceFiles=["private source"]),dict(fixture(),sourceDigest="none"),
                    dict(fixture(),preview={"kind":"table","columns":["col"],"rows":[["1","2"]]}),
                    dict(fixture(),preview={"kind":"image","content":"not a picture"}),
                    dict(fixture(),evidence=[{"kind":"run","outcome":"passed","label":"A","at":"2027-01-01T10:00:00Z","digest":"f"*64}])):
            self.assertEqual(self.client.post(self.root,json=bad,headers=self.headers).status_code,422)
        self.assertEqual(self.client.post(self.root,content="x"*(pf.MAX_BYTES+1),headers={**self.headers,"Content-Type":"application/json"}).status_code,413)
        self.assertEqual(self.client.post(self.root,json=fixture(),headers={**self.headers,"sec-fetch-site":"cross-site"}).status_code,403)
        with patch.object(pf,"MAX_SNAPSHOTS",1):
            self.save();self.assertEqual(self.client.post(self.root,json=fixture(),headers=self.headers).status_code,409)

    def test_png_only_pixels_and_immutable_test_record(self):
        data=fixture();data["preview"]={"kind":"image","content":png64(b"private-metadata")}
        data["evidence"]=[{"kind":"executed","outcome":"passed","label":"Проверка этапа","at":"2027-01-01T10:00:00Z","digest":"f"*64}]
        item=self.save(data);detail=self.client.get(self.root+"/"+item["id"],headers=self.headers).json()
        pic=base64.b64decode(detail["payload"]["preview"]["content"])
        self.assertNotIn(b"private-metadata",pic)
        self.assertEqual(detail["payload"]["evidence"],data["evidence"])
        self.assertEqual(detail["payload"]["preview"]["content"],png64())


if __name__=="__main__":unittest.main()
