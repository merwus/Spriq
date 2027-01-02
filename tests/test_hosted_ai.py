"""Hosted Qwen: concurrency, container sizing, provenance, and actual HTTP disconnect.

Uses temporary files, synthetic prompts, a disposable loopback HTTP listener and
a controllable model fixture. Never opens an actual user database or loads weights.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import hashlib
import http.client
import json
from pathlib import Path
import socket
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"backend"))
from fastapi import FastAPI
import uvicorn

import ai_lifetime
import conversation_routes as voice
import lesson_tutor
import local_ai as ai
import study_ai as study


class HostingCapacityTests(unittest.TestCase):
    def test_cpu_uses_granted_quota_and_operator_limit(self):
        def read(path):
            if path.name=="cpu.max": return "150000 100000"
            raise FileNotFoundError
        with patch.object(ai.sys,"platform","linux"),patch.object(ai.os,"cpu_count",return_value=32),patch.object(
                ai.os,"sched_getaffinity",return_value=set(range(8)),create=True),patch.dict(
                ai.os.environ,{"SPRIQ_AI_THREADS":"4"}),patch.object(Path,"read_text",read):
            self.assertEqual(ai._cpu_threads(),1)
        def v1(path):
            if path.name=="cpu.cfs_quota_us": return "300000"
            if path.name=="cpu.cfs_period_us": return "100000"
            raise FileNotFoundError
        with patch.object(ai.sys,"platform","linux"),patch.object(ai.os,"cpu_count",return_value=32),patch.object(
                ai.os,"sched_getaffinity",return_value=set(range(8)),create=True),patch.object(Path,"read_text",v1):
            with patch.dict(ai.os.environ,{"SPRIQ_AI_THREADS":"4"}): self.assertEqual(ai._cpu_threads(),3)
            with patch.dict(ai.os.environ,{"SPRIQ_AI_THREADS":"2"}): self.assertEqual(ai._cpu_threads(),2)
            with patch.dict(ai.os.environ,{"SPRIQ_AI_THREADS":"8"}),self.assertRaises(ValueError): ai._cpu_threads()

    def test_cold_burst_runs_one_inventory_and_never_queues_status_workers(self):
        entered=threading.Event(); release=threading.Event()
        def verify():
            entered.set()
            if not release.wait(5):raise AssertionError("unreleased fixture")
            return True
        with patch.object(ai,"_inventory",ai._Inventory(ttl=1)),patch.object(ai,"_runtime_ready",side_effect=verify) as ready,patch.object(
                ai,"_readiness",return_value=None) as profile:
            with ThreadPoolExecutor(max_workers=8) as pool:
                leader=pool.submit(ai.local_ai_status)
                self.assertTrue(entered.wait(2))
                try:
                    pending=[pool.submit(ai.local_ai_status) for _ in range(16)]
                    for one in pending:
                        status=one.result(timeout=1)
                        self.assertTrue(status["checking"]);self.assertFalse(status["available"])
                        self.assertFalse(status["profiles"]["quality"]["ready"])
                        self.assertEqual(status["profiles"]["fast"]["reason"],"model_verification_in_progress")
                finally:release.set()
                self.assertTrue(leader.result(timeout=2)["available"])
            self.assertEqual(ready.call_count,1);self.assertEqual(profile.call_count,2)
            with ai._operation:
                status=voice._public_status(ai.local_ai_status())
                self.assertTrue(status["busy"]); self.assertTrue(status["available"])
                self.assertFalse(status["checking"]); self.assertEqual((status["maxConcurrent"],status["queueLimit"]),(1,0))
            self.assertFalse(ai.local_ai_status()["busy"]);self.assertEqual(ready.call_count,1)

    def test_simultaneous_integrity_checks_do_not_hash_weights_twice(self):
        original=hashlib.file_digest
        count=0
        def slow(*args):
            nonlocal count
            count+=1
            time.sleep(.045)
            return original(*args)
        with tempfile.TemporaryDirectory() as d:
            base=Path(d); root=base/"models";root.mkdir(); path=root/"fixture.gguf"
            data=b"fixture"*8192;path.write_bytes(data);spec={"size":len(data),"sha256":hashlib.sha256(data).hexdigest()}
            with patch.object(ai,"BASE_DIR",base),patch.object(hashlib,"file_digest",side_effect=slow),ThreadPoolExecutor(max_workers=8) as pool:
                self.assertEqual(list(pool.map(lambda _:ai._verified(path,root,spec),range(8))),[True]*8)
                self.assertEqual(count,1)
                path.write_bytes(b"x"*len(data))
                self.assertFalse(ai._verified(path,root,spec));self.assertEqual(count,2)

    def test_explicit_fast_study_model_and_no_silent_substitution(self):
        meta={"engine":"llama.cpp","profiles":{"fast":{"available":True,"model":ai.PROFILES["fast"]["model"]},"quality":{"available":True,"model":ai.PROFILES["quality"]["model"]}}}
        with patch.object(study,"PROFILE","fast"),patch.object(ai,"local_ai_status",return_value=meta),patch.object(ai,"stream_chat",return_value=iter(['{"index":1}'])) as stream:
            result=study._model_response("Choose a supplied excerpt.",{"text":"Synthetic course."})
            self.assertEqual(result,({"index":1},study.study_model_name()))
            self.assertEqual(stream.call_args.kwargs["profile"],"fast")
            meta["profiles"]["fast"]["available"]=False
            self.assertIsNone(study._model_response("Choose a supplied excerpt.",{"text":"Synthetic course."}))
            self.assertEqual(stream.call_count,1)
        for value in ("remote","", "FAST"):
            with self.assertRaises(ValueError):study._study_profile(value)

    def test_verification_deadline_prevents_a_late_child_and_failed_profile_reschedules_idle(self):
        with patch.object(ai,"_readiness",return_value=None),patch.object(ai,"_InstanceLock") as lock:
            with self.assertRaises(ai.LocalAIUnavailable):ai._ensure_server("quality",deadline=time.monotonic()-1)
            lock.assert_not_called()
        with patch.object(ai,"_ensure_server",side_effect=ai.LocalAIUnavailable("missing")),patch.object(ai,"_schedule_idle") as idle:
            with self.assertRaises(ai.LocalAIUnavailable):
                list(ai.stream_chat([{"role":"user","content":"Synthetic example."}],profile="fast"))
            idle.assert_called_once(); self.assertFalse(ai._operation.locked())

    def test_busy_confirmed_by_route_preserves_course_answer_and_explicit_capacity(self):
        from fastapi.testclient import TestClient
        app=FastAPI();app.include_router(lesson_tutor.router);app.add_middleware(ai_lifetime.AIRequestLifetime)
        payload={"title":"Statistics","prompt":"Describe the mean","answer":"A statistic","excerpts":["An arithmetic mean summarizes these values."]}
        with TestClient(app) as client,patch.object(ai,"local_ai_status") as status,patch.object(ai,"stream_chat") as inference:
            with ai._operation:
                result=client.post("/api/learning/tutor",json=payload)
            self.assertEqual(result.status_code,200);self.assertEqual(result.headers["x-spriq-ai-capacity"],"busy")
            self.assertEqual(result.json(),{"engine":"course","index":None})
            status.assert_not_called();inference.assert_not_called()
            status.return_value={"engine":"llama.cpp","checking":True,"profiles":{}}
            result=client.post("/api/learning/tutor",json=payload)
            self.assertEqual(result.headers["x-spriq-ai-capacity"],"verifying");inference.assert_not_called()

    def test_verifying_status_retries_and_warmup_preserves_confirmed_profile(self):
        from fastapi.testclient import TestClient
        app=FastAPI();app.include_router(voice.router)
        with patch.object(voice,"_safe_status",return_value={"checking":True}),TestClient(app) as client:
            response=client.get("/api/conversation/status")
            self.assertEqual(response.status_code,503);self.assertEqual(response.json()["detail"]["code"],"ai_verifying")
            self.assertEqual(response.headers["Retry-After"],"1")
        pending={"checking":True,"profiles":{"fast":{"ready":False,"available":False}}}
        with patch.object(ai,"_ensure_server",return_value=object()),patch.object(ai,"_schedule_idle"),patch.object(ai,"local_ai_status",return_value=pending):
            status=ai.warmup("fast");self.assertTrue(status["ok"])
            self.assertTrue(status["profiles"]["fast"]["ready"]);self.assertEqual(status["activeProfile"],"fast")

    def test_pre_disconnected_request_never_probes_or_generates(self):
        event=threading.Event(); event.set();token=ai_lifetime.request_stop.set(event)
        try:
            with patch.object(ai,"local_ai_status") as status,patch.object(ai,"stream_chat") as generate:
                self.assertIsNone(study._model_response("Choose a supplied excerpt.",{"text":"Synthetic."}))
                status.assert_not_called();generate.assert_not_called()
            with patch.object(ai,"_readiness") as inspect:
                with self.assertRaises(ai._Cancelled): ai._ensure_server("fast")
                inspect.assert_not_called()
        finally:ai_lifetime.request_stop.reset(token)


class RequestLifetimeHTTPTests(unittest.TestCase):
    def test_real_http_disconnect_cancels_waiting_study_worker_and_next_request_finishes(self):
        app=FastAPI();app.include_router(lesson_tutor.router);app.add_middleware(ai_lifetime.AIRequestLifetime)
        # Production also has an outer Starlette BaseHTTPMiddleware layer.
        @app.middleware("http")
        async def outer(request,call_next):
            response=await call_next(request)
            response.headers["Cache-Control"]="no-store"
            return response
        entered=threading.Event(); stopped=threading.Event(); calls=[]
        def controlled_stream(messages,**kwargs):
            cancel=kwargs["cancel_event"];calls.append(cancel)
            if len(calls)==1:
                entered.set();deadline=time.monotonic()+3
                while not cancel.is_set() and time.monotonic()<deadline:time.sleep(.01)
                if cancel.is_set():stopped.set()
                return
            yield '{"index":0}'
        server=uvicorn.Server(uvicorn.Config(app,host="127.0.0.1",port=0,log_level="critical",access_log=False,lifespan="off"))
        sock=socket.socket();sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
        thread=threading.Thread(target=server.run,kwargs={"sockets":[sock]},daemon=True)
        meta={"engine":"llama.cpp","profiles":{study.PROFILE:{"available":True,"model":study.study_model_name()}}}
        body=json.dumps({"title":"Statistics","prompt":"Describe the mean","answer":"A statistic","excerpts":["An arithmetic mean summarizes these values."]}).encode()
        with patch.object(ai,"local_ai_status",return_value=meta),patch.object(ai,"stream_chat",side_effect=controlled_stream):
            thread.start()
            try:
                wait_until=time.monotonic()+3
                while not server.started and time.monotonic()<wait_until:time.sleep(.01)
                self.assertTrue(server.started)
                def connect():
                    conn=http.client.HTTPConnection("127.0.0.1",port,timeout=4)
                    # Actual chunked request, not preloaded ASGI test input.
                    conn.request("POST","/api/learning/tutor",body=[body[:40],body[40:]],headers={"Content-Type":"application/json"},encode_chunked=True)
                    return conn
                conn=connect()
                try:self.assertTrue(entered.wait(2))
                finally:conn.close()
                self.assertTrue(stopped.wait(1.5),"closing browser connection did not reach study/model thread")
                conn=connect()
                try:
                    res=conn.getresponse();data=json.loads(res.read());self.assertEqual(res.status,200)
                    self.assertEqual((data["engine"],data["index"],data["model"]),("local-ai",0,study.study_model_name()))
                    self.assertEqual(len(calls),2);self.assertIsNot(calls[0],calls[1])
                finally:conn.close()
            finally:
                server.should_exit=True;thread.join(5);sock.close()
            self.assertFalse(thread.is_alive())
