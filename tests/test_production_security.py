"""Hosted-mode regressions. Real loopback HTTP, no external traffic, all data temporary.

The entrypoint runs a fresh interpreter to exercise production startup/configuration
without changing other tests' imports, actual learner databases or the live server.
"""
from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

BACKEND = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND))
from deployment_security import origin_tuple, read_config


class ProductionSecurityTests(unittest.TestCase):
    def test_explicit_canonical_origin_and_configuration(self):
        for target in ("https://learn.example.invalid", "HTTPS://LEARN.example.invalid:443",
                       "https://learn.example.invalid:8443", "https://[::1]:8443"):
            with self.subTest(target=target):
                conf=read_config({"SPRIQ_ENV":"production","SPRIQ_PUBLIC_ORIGIN":target})
                self.assertEqual(conf.public_origin,origin_tuple(target))
                self.assertTrue(conf.secure_cookies)
                self.assertTrue(conf.cookie_name.startswith("__Host-"))
        self.assertEqual(origin_tuple("https://learn.example.invalid:443"),("https","learn.example.invalid",443))
        self.assertFalse(read_config({}).production)
        self.assertFalse(read_config({}).secure_cookies)

    def test_configuration_fails_closed_before_startup(self):
        base={"SPRIQ_ENV":"production","SPRIQ_PUBLIC_ORIGIN":"https://learn.example.invalid"}
        for k,v in (("SPRIQ_ENV","prodution"),("SPRIQ_PUBLIC_ORIGIN",""),("SPRIQ_PUBLIC_ORIGIN","http://learn.example.invalid"),
                    ("SPRIQ_COOKIE_SECURE","false"),("SPRIQ_COOKIE_SECURE","invalid"),("FORWARDED_ALLOW_IPS","127.0.0.1, *")):
            with self.subTest(key=k,value=v), self.assertRaises(ValueError):
                read_config({**base,k:v})
        for target in ("null","https://*","https://example.invalid.","https://example.invalid/",
                       "https://name@example.invalid","https://test:","https://[::1]more",
                       "https://ex\\ample.invalid","https://test:0","https://test:65536",
                       "https://example.invalid?","https://example.invalid#","https://a,b"):
            with self.subTest(target=target):
                self.assertIsNone(origin_tuple(target))

    def test_real_hosted_auth_transport_liveness_and_overload(self):
        with tempfile.TemporaryDirectory() as data:
            # Use only synthetic state under our own temporary path.
            env={k:v for k,v in os.environ.items() if not k.startswith("SPRIQ_") and k!="FORWARDED_ALLOW_IPS"}
            env.update(SPRIQ_ENV="production",SPRIQ_PUBLIC_ORIGIN="https://learn.example.invalid",
                       SPRIQ_DATA_DIR=data, PYTHONIOENCODING="utf-8")
            probe=subprocess.run([sys.executable,str(Path(__file__).resolve()),"--hosted-probe"],
                                 env=env,capture_output=True,encoding="utf-8",timeout=60)
            self.assertEqual(probe.returncode,0,probe.stderr)
            self.assertIn("Hosted contract OK",probe.stdout)


def hosted_probe():
    import http.client
    from contextlib import closing
    import json
    from http.cookies import SimpleCookie
    import socket
    import threading
    import time
    from unittest.mock import patch

    import uvicorn
    from fastapi.testclient import TestClient
    from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
    # An explicit empty directory and no background scheduler in this fixture.
    root = Path(os.environ["SPRIQ_DATA_DIR"])
    assert root.is_absolute() and root.is_dir() and not list(root.iterdir())
    import scheduler
    with patch.object(scheduler,"start_background_scheduler",lambda:None):
        import main
    import auth
    import auth_db
    import courses_db
    import ege_db
    import request_security
    assert all(p.parent==root for p in (auth_db.DB_PATH,courses_db.COURSES_DB_PATH,ege_db.DB_PATH,main.FEEDBACK_FILE))
    a=unittest.TestCase()
    host="learn.example.invalid"; origin="https://"+host
    # Use a reserved ephemeral local socket to avoid races or collisions with the project.
    sock=socket.socket()
    sock.bind(("127.0.0.1",0))
    server=uvicorn.Server(uvicorn.Config(main.app,proxy_headers=True,forwarded_allow_ips="127.0.0.1",
                                         access_log=False,log_level="error",ws="none",timeout_graceful_shutdown=2))
    thread=threading.Thread(target=server.run,kwargs={"sockets":[sock]},daemon=True)
    thread.start()
    def call(method,path,headers=None,data=None,proxied=True,origin_header=True):
        hdr=({"Host":host,"X-Forwarded-Proto":"https"} if proxied else {})
        if origin_header and proxied and method not in {"GET","HEAD","OPTIONS"}:
            hdr["Origin"]=origin
        hdr.update(headers or {})
        body=None
        if data is not None:
            hdr["Content-Type"]="application/json"
            body=json.dumps(data).encode()
        with closing(http.client.HTTPConnection("127.0.0.1",sock.getsockname()[1],timeout=5)) as conn:
            conn.request(method,path,body=body,headers=hdr)
            resp=conn.getresponse(); output=resp.read()
            return resp.status,resp.headers,(json.loads(output) if output else None)

    try:
        until=time.monotonic()+15
        while not server.started and thread.is_alive() and time.monotonic()<until:
            time.sleep(.025)
        a.assertTrue(server.started)
        a.assertEqual(call("GET","/healthz",proxied=False)[2],{"status":"ok"})
        a.assertEqual(call("HEAD","/healthz",proxied=False)[0],200)
        a.assertEqual(call("POST","/healthz",proxied=False)[0],400)
        a.assertEqual(call("GET","/healthz?full=1",proxied=False)[0],400)
        a.assertEqual(call("GET","/api/auth/me",proxied=False)[0],400)
        a.assertEqual(call("GET","/api/auth/me",{"X-Forwarded-Proto":"http"})[0],400)
        a.assertEqual(call("GET","/api/auth/me",{"Host":"other.example.invalid"})[0],400)
        a.assertEqual(call("GET","/openapi.json")[0],404)
        for browser_origin in ("http://localhost:5173","https://sibling.example.invalid"):
            a.assertEqual(call("POST","/api/auth/logout",{"Origin":browser_origin})[0],403)
        a.assertEqual(call("POST","/api/auth/logout",{"Sec-Fetch-Site":"cross-site"})[0],403)
        _,cors,_=call("GET","/api/auth/me",{"Origin":"http://localhost:5173"})
        a.assertIsNone(cors.get("Access-Control-Allow-Origin"))
        a.assertEqual(call("POST","/api/auth/logout",origin_header=False)[0],403)
        a.assertEqual(call("POST","/api/auth/logout",{"Sec-Fetch-Site":"same-origin"},origin_header=False)[0],200)
        fixture={"username":"release_fixture","email":"release@example.invalid","password":"synthetic-release-pass"}
        status,hdr,payload=call("POST","/api/auth/register",{"Origin":origin},fixture)
        a.assertEqual(status,200);a.assertEqual(set(payload),{"user"})
        cookie=SimpleCookie();cookie.load(hdr["set-cookie"]);cookie=cookie["__Host-spriq_session"]
        a.assertTrue(cookie["secure"]);a.assertTrue(cookie["httponly"]);a.assertEqual(cookie["path"],"/")
        a.assertEqual(cookie["domain"],"");a.assertEqual(cookie["samesite"].lower(),"lax")
        a.assertIn("no-store",hdr["Cache-Control"])
        cookie_header={"Cookie":cookie.key+"="+cookie.value,"X-SPRIQ-Account":str(payload["user"]["id"])}
        a.assertTrue(call("GET","/api/auth/me",cookie_header)[2]["authenticated"])
        with patch.object(main, "run_subject_sync") as sync, patch.object(main, "run_sync_cycle") as cycle:
            for path in ("/api/ege/sync","/api/exam/sync"):
                a.assertEqual(call("POST",path,cookie_header,{"subject":"russian"})[0],403)
            sync.assert_not_called()
            cycle.assert_not_called()
        a.assertEqual(call("GET","/api/user/progress",{"Authorization":"Bearer "+cookie.value})[0],401)
        a.assertEqual(call("GET","/api/user/progress",{"Cookie":"spriq_session="+cookie.value})[0],401)
        a.assertEqual(call("POST","/api/auth/logout",{**cookie_header,"X-SPRIQ-Account":"99999"})[0],409)
        a.assertTrue(call("GET","/api/auth/me",cookie_header)[2]["authenticated"])
        status,hdr,_=call("POST","/api/auth/logout",cookie_header)
        a.assertEqual(status,200)
        a.assertIn("Secure",hdr["set-cookie"]);a.assertIn("Max-Age=0",hdr["set-cookie"])
        a.assertFalse(call("GET","/api/auth/me",cookie_header)[2]["authenticated"])
        # Deterministic occupied slots: fail before starting a multipart parser,
        # then release in all paths; no load is generated against any learner data.
        with request_security._bulk_upload_slots, request_security._bulk_upload_slots:
            for path in request_security.BULK_UPLOAD_PATHS:
                st,h,detail=call("POST",path,data={})
                a.assertEqual(st,503)
                a.assertEqual(h["Retry-After"],"3")
                a.assertEqual(detail["detail"]["code"],"upload_busy")
            a.assertEqual(call("GET","/healthz",proxied=False)[0],200)
        a.assertEqual(call("POST","/api/defense/upload",data={})[0],422)
        login={"identifier":fixture["username"],"password":fixture["password"]}
        with auth.password_operation(), auth.password_operation():
            for route,body in (("login",login),("login",{**login,"identifier":"nonexistent_fixture"}),
                               ("register",{**fixture,"username":"other_fixture"})):
                st,h,_=call("POST","/api/auth/"+route,data=body)
                a.assertEqual(st,503);a.assertEqual(h["Retry-After"],"2")
            a.assertEqual(call("GET","/healthz",proxied=False)[0],200)
        st,h,session=call("POST","/api/auth/login",data=login)
        a.assertEqual(st,200);a.assertEqual(set(session),{"user"});a.assertIn("HttpOnly",h["set-cookie"])
        # The ASGI server, not feature handlers, owns forwarding trust.
        # Explicit ASGI fixture avoids exposing a non-loopback listener.
        from starlette.responses import JSONResponse
        async def identity_app(scope,receive,send):
            await JSONResponse({"scheme":scope["scheme"],"client":scope["client"][0]})(scope,receive,send)
        forwarded={"X-Forwarded-Proto":"https","X-Forwarded-For":"192.0.2.10"}
        with closing(TestClient(ProxyHeadersMiddleware(identity_app,trusted_hosts="127.0.0.1"),client=("192.0.2.99",31234))) as c:
            a.assertEqual(c.get("/",headers=forwarded).json(),{"scheme":"http","client":"192.0.2.99"})
        print("Hosted contract OK")
    finally:
        server.should_exit=True
        thread.join(timeout=8)
        sock.close()


if __name__=="__main__":
    if "--hosted-probe" in sys.argv:
        hosted_probe()
    else:
        unittest.main()
