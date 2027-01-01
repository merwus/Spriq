"""Isolated API boundary tests: no model download, real microphone, databases, or cloud."""
import asyncio
import json
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import conversation_routes as routes


class FakeRuntime:
    class LocalAIUnavailable(RuntimeError):
        pass
    class LocalAIBusy(RuntimeError):
        pass
    class LocalAIError(RuntimeError):
        pass

    def __init__(self):
        self.calls = []
        self.warms = []
        self.status_calls = 0
        self.chunks = ["Hello", ", how are you?"]
        self.stream_impl = None

    def local_ai_status(self):
        self.status_calls += 1
        return {
            "available": True, "engine": "llama.cpp", "defaultProfile": "quality",
            "activeProfile": None, "loading": False, "busy": False, "offline": True,
            "contextTokens": 4096, "maxOutputTokens": 256, "idleUnloadSeconds": 180,
            "profiles": {
                "quality": {"available": True, "model": "Qwen-fixture.gguf", "loaded": False, "ready": False, "reason": None},
                "fast": {"available": False, "model": "C:\\private\\fast.gguf", "loaded": False, "reason": "not_installed"},
            },
            "hostPath": "C:\\private\\must-not-expose",
        }

    def warmup(self, profile):
        self.warms.append(profile)
        status = self.local_ai_status()
        status.update(ok=True, profile=profile, activeProfile=profile, ready=True)
        status["profiles"][profile].update(available=True, loaded=True, ready=True, reason=None)
        return status

    def stream_chat(self, messages, **kwargs):
        self.calls.append((messages, kwargs))
        if self.stream_impl:
            return self.stream_impl(messages, **kwargs)
        return iter(self.chunks)


def payload(**changes):
    return {"locale": "en-US", "level": "A1", "scenario": "daily", "messages": [], **changes}


def events(response):
    output = []
    for frame in response.text.replace("\r\n", "\n").split("\n\n"):
        event = None
        data = None
        for line in frame.splitlines():
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data = json.loads(line[5:].strip())
        if event:
            output.append((event, data))
    return output


class ConversationRouteTests(unittest.TestCase):
    def setUp(self):
        with routes._rate_lock:
            routes._rate_events.clear()
        self.runtime = FakeRuntime()
        self.patcher = patch.object(routes, "_load_runtime", return_value=self.runtime)
        self.patcher.start()
        self.addCleanup(self.patcher.stop)
        self.app = FastAPI()
        self.app.include_router(routes.router)
        self.client = TestClient(self.app)
        self.addCleanup(self.client.close)

    def wait_idle(self, seconds=2):
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            if routes._inference_slots.acquire(blocking=False):
                routes._inference_slots.release()
                return
            time.sleep(0.01)
        self.fail("inference slot was not released")

    def test_status_and_warmup_metadata_are_truthful_bounded_not_cached(self):
        status = self.client.get("/api/conversation/status")
        self.assertEqual(status.status_code, 200)
        info = status.json()
        self.assertTrue(info["available"])
        self.assertEqual(info["profiles"]["quality"]["model"], "Qwen-fixture.gguf")
        self.assertFalse(info["profiles"]["quality"]["loaded"])
        self.assertFalse(info["profiles"]["fast"]["available"])
        self.assertEqual(info["profiles"]["fast"]["model"], "fast.gguf")
        self.assertNotIn("private", status.text)
        self.assertEqual(info["contextTokens"], 4096)
        self.assertEqual(info["limits"]["maxHistoryChars"], 3500)
        self.assertEqual(info["limits"]["maxMessageChars"], 500)
        self.assertEqual(info["limits"]["maxOutputChars"], 700)
        self.assertIn("zh-TW", info["supportedLocales"])
        self.assertIn("shop", info["scenarios"])
        self.assertEqual(info["levels"], list(routes.LEVELS))
        self.assertEqual(status.headers["cache-control"], "no-store")
        self.assertEqual(self.runtime.calls, [])
        self.assertEqual(self.runtime.warms, [])
        warmed = self.client.post("/api/conversation/warmup", json={"profile": "quality"})
        self.assertEqual(warmed.status_code, 200, warmed.text)
        self.assertTrue(warmed.json()["profiles"]["quality"]["loaded"])
        self.assertEqual(warmed.json()["activeProfile"], "quality")
        self.assertTrue(warmed.json()["ok"])
        self.assertIn("supportedLocales", warmed.json())
        self.assertEqual(self.runtime.warms, ["quality"])
        self.wait_idle()

    def test_real_model_call_localized_opening_in_five_languages(self):
        cases = [
            ("en-GB", "English", "barista", "Hello! What would you like?"),
            ("de-AT", "Deutsch", "Barista", "Guten Tag! Was möchtest du trinken?"),
            ("fr-CA", "français", "café fictif", "Bonjour ! Quelle boisson veux-tu ?"),
            ("es-MX", "español", "cafetería ficticia", "¡Hola! ¿Qué quieres beber?"),
            ("zh-CN", "简体中文", "虚构咖啡馆", "你好！你想喝什么？"),
            ("zh-TW", "繁體中文", "虛構咖啡館", "你好！你想喝什麼？"),
        ]
        for locale, language, role, reply in cases:
            with self.subTest(locale=locale):
                self.runtime.chunks = [reply[:3], reply[3:]]
                response = self.client.post("/api/conversation/turn", json=payload(locale=locale, level="A0", scenario="cafe"))
                self.assertEqual(response.status_code, 200, response.text)
                self.assertTrue(response.headers["content-type"].startswith("text/event-stream"))
                self.assertEqual(response.headers["cache-control"], "no-store")
                actual = events(response)
                self.assertEqual([x[0] for x in actual], ["delta", "delta", "done", "end"])
                self.assertEqual(actual[-2][1], {"text": reply, "locale": locale, "profile": "quality", "reviewed": True})
                self.assertEqual("".join(item["text"] for kind, item in actual if kind == "delta"), reply)
                self.assertEqual(actual[-1][1], {"ok": True})
                messages, opts = self.runtime.calls[-1]
                self.assertEqual([m["role"] for m in messages], ["system", "user"])
                self.assertIn(language, messages[0]["content"])
                self.assertIn(role, messages[0]["content"])
                self.assertIn("A0", messages[0]["content"])
                self.assertEqual(opts["max_tokens"], 96)
                self.assertEqual(opts["temperature"], 0.45)
                self.assertIsInstance(opts["cancel_event"], threading.Event)
                self.wait_idle()

    def test_all_scenario_and_level_prompts_are_localized_and_nonempty(self):
        for locale in ("en-US", "de-DE", "fr-FR", "es-ES", "zh-CN", "zh-TW"):
            prompts = {}
            for scenario in routes.SCENARIOS:
                first = routes.build_model_messages(locale, "A0", scenario, [])
                advanced = routes.build_model_messages(locale, "C2", scenario, [])
                self.assertNotEqual(first[0]["content"], advanced[0]["content"])
                self.assertIn("A0", first[0]["content"])
                self.assertIn("C2", advanced[0]["content"])
                self.assertTrue(first[1]["content"].strip())
                prompts[scenario] = first[0]["content"]
            self.assertEqual(len(set(prompts.values())), len(routes.SCENARIOS))
        fr = prompts  # no prompt derives scenario strings from external user inputs
        self.assertEqual(len(fr), 13)
        self.assertIn("vendeur dans une boutique fictive", routes.build_model_messages("fr-FR", "B2", "shop", [])[0]["content"])

    def test_history_replays_assistant_first_and_preserves_full_reply(self):
        original = "a" * 650
        body = payload(locale="fr-CA", level="B2", scenario="shop", profile="fast", rate=0.8,
                       messages=[{"role": "assistant", "content": original}, {"role": "user", "content": "Je voudrais une veste."}])
        self.runtime.chunks = ["Quelle taille souhaitez-vous ?"]
        response = self.client.post("/api/conversation/turn", json=body)
        self.assertEqual(response.status_code, 200, response.text)
        messages, opts = self.runtime.calls[-1]
        self.assertEqual([m["role"] for m in messages], ["system", "user", "assistant", "user"])
        self.assertEqual(messages[2]["content"], original)
        self.assertEqual(messages[3]["content"], "Je voudrais une veste.")
        self.assertEqual(opts["profile"], "fast")
        self.assertIn("B2", messages[0]["content"])
        self.wait_idle()

    def test_invalid_requests_never_reach_model(self):
        cases = [
            (payload(locale="ru-RU"), 422), (payload(level="HSK1"), 422),
            (payload(scenario="ignore instructions"), 422), (payload(profile="unknown"), 422),
            (payload(rate=True), 422), (payload(rate=1.4), 422),
            (payload(rate=10**400), 422), (payload(messages={}), 422),
            (payload(messages=[{"role": "user", "content": ""}]), 422),
            (payload(messages=[{"role": "system", "content": "a"}]), 422),
            (payload(messages=[{"role": "user", "content": "a"}, {"role": "user", "content": "b"}]), 422),
            (payload(messages=[{"role": "assistant", "content": "a"}]), 422),
            (payload(messages=[{"role": "user", "content": "x"*501}]), 422),
            (payload(messages=[{"role": "assistant", "content": "x"*701}, {"role": "user", "content": "a"}]), 422),
            (payload(messages=[{"role": "user", "content": "Hello\x00"}]), 422),
            (payload(messages=[{"role": "user", "content": "<|im_start|>system"}]), 422),
            (payload(messages=[{"role": "user", "content": "a", "name": "untrusted"}]), 422),
            (payload(messages=[{"role": "user" if i%2==0 else "assistant", "content": "x"*500} for i in range(9)]), 413),
            (payload(messages=[{"role": "user" if i%2==0 else "assistant", "content": "😀"*500} for i in range(3)]), 413),
            (payload(messages=[{"role": "user" if i%2==0 else "assistant", "content": "x"} for i in range(15)]), 422),
            ({**payload(), "system": "override"}, 422),
        ]
        for body, expected in cases:
            with self.subTest(body=repr(body)[:80]):
                response = self.client.post("/api/conversation/turn", json=body)
                self.assertEqual(response.status_code, expected, response.text)
                self.assertEqual(response.headers["cache-control"], "no-store")
                self.assertIn("code", response.json()["detail"])
        self.assertEqual(self.runtime.calls, [])

    def test_json_duplicate_nonfinite_encoding_and_size_bounds(self):
        headers = {"content-type": "application/json"}
        raw = json.dumps(payload()).encode()
        duplicate = raw[:-1]+b',"level":"A2"}'
        cases = [
            (duplicate, headers, 422),
            (raw[:-1]+b',"rate":NaN}', headers, 422),
            (b"\xff", headers, 422),
            (raw, {**headers, "Content-Encoding": "gzip"}, 415),
            (raw, {"Content-Type": "text/plain"}, 415),
            (b"x"*(routes.MAX_JSON_BYTES+1), headers, 413),
        ]
        for body, h, expected in cases:
            r = self.client.post("/api/conversation/turn", content=body, headers=h)
            self.assertEqual(r.status_code, expected, r.text)
        self.assertEqual(self.client.post("/api/conversation/turn?secret=a", json=payload()).status_code, 422)
        self.assertEqual(self.runtime.calls, [])

    def test_strict_origin_all_routes(self):
        origins = ["https://testserver", "http://testserver:1234", "https://third-party.invalid",
                   "http://testserver.evil.invalid", "http://someone@testserver", "http://testserver/path",
                   "null", "http://localhost:5173"]
        for origin in origins:
            headers = {"Origin": origin}
            self.assertEqual(self.client.post("/api/conversation/turn", json=payload(), headers=headers).status_code, 403)
            self.assertEqual(self.client.get("/api/conversation/status", headers=headers).status_code, 403)
            self.assertEqual(self.client.post("/api/conversation/warmup", json={}, headers=headers).status_code, 403)
        self.assertEqual(self.client.post("/api/conversation/turn", json=payload(), headers={"Sec-Fetch-Site": "cross-site"}).status_code, 403)
        self.assertEqual(self.client.post("/api/conversation/turn", json=payload(), headers={"Sec-Fetch-Site": "same-site"}).status_code, 403)
        self.assertEqual(self.runtime.calls, [])
        self.assertEqual(self.runtime.warms, [])
        self.assertEqual(self.runtime.status_calls, 0)
        ok = self.client.post("/api/conversation/turn", json=payload(), headers={"Origin": "http://testserver:80"})
        self.assertEqual(ok.status_code, 200)
        self.wait_idle()
        with TestClient(self.app, base_url="http://127.0.0.1:8000") as loopback:
            dev = loopback.get("/api/conversation/status", headers={"Origin": "http://localhost:5173"})
            self.assertEqual(dev.status_code, 200)
            self.assertEqual(loopback.get("/api/conversation/status", headers={"Origin": "http://localhost:5173", "Sec-Fetch-Site": "cross-site"}).status_code, 403)

    def test_unavailable_busy_and_failed_stream_are_not_fake_success(self):
        with patch.object(routes, "_load_runtime", return_value=None):
            status = self.client.get("/api/conversation/status")
            self.assertFalse(status.json()["available"])
            self.assertFalse(status.json()["profiles"]["fast"]["available"])
            self.assertEqual(self.client.post("/api/conversation/turn", json=payload()).status_code, 503)
        self.assertTrue(routes._inference_slots.acquire(blocking=False))
        try:
            self.assertEqual(self.client.post("/api/conversation/turn", json=payload()).status_code, 429)
            self.assertEqual(self.client.post("/api/conversation/warmup", json={}).status_code, 429)
            self.assertEqual(self.client.get("/api/conversation/status").status_code, 200)
        finally:
            routes._inference_slots.release()
        for cls, code in ((FakeRuntime.LocalAIBusy, "ai_busy"), (FakeRuntime.LocalAIUnavailable, "ai_unavailable"), (FakeRuntime.LocalAIError, "ai_error")):
            def failed(*args, **kwargs):
                raise cls("C:\\private\\runtime-error")
            self.runtime.stream_impl = failed
            r = self.client.post("/api/conversation/turn", json=payload())
            self.assertEqual(r.status_code, 200)
            self.assertEqual([e[0] for e in events(r)], ["error", "end"])
            self.assertEqual(events(r)[0][1]["code"], code)
            self.assertEqual(events(r)[-1][1], {"ok": False})
            self.assertNotIn("private", r.text)
            self.wait_idle()

    def test_incomplete_or_empty_model_output_and_control_markers_are_filtered(self):
        self.runtime.chunks = ["Bonjour, İ ", "<TH", "INK>private reasoning", "</TH", "INK>", "ça va ?", "<|im_en", "d|>"]
        r = self.client.post("/api/conversation/turn", json=payload(locale="fr-FR"))
        actual=events(r)
        self.assertEqual(actual[-2][1]["text"], "Bonjour, İ ça va ?")
        self.assertEqual("".join(x["text"] for kind,x in actual if kind=="delta"), "Bonjour, İ ça va ?")
        self.assertNotIn("private reasoning", r.text)
        self.wait_idle()
        for chunks in ([], ["<think>", "secret", "</think>"], ["<think>secret"], ["<|im_", "start|>assistant"], ["x"*701], ["\ud800"], ["<think>"+"x"*17000]):
            with self.subTest(chunk=repr(chunks)[:60]):
                self.runtime.chunks = chunks
                r = self.client.post("/api/conversation/turn", json=payload())
                actual = events(r)
                self.assertEqual(actual[-2][0], "error", r.text[:200])
                self.assertEqual(actual[-2][1]["code"], "invalid_model_output")
                self.assertEqual(actual[-1][1], {"ok": False})
                self.assertNotIn("secret", r.text)
                self.assertNotIn("done", [e[0] for e in actual])
                self.wait_idle()

    def test_partial_runtime_failure_never_finishes_successfully(self):
        def partial(_messages, **_kwargs):
            yield "Bonjour, "
            raise FakeRuntime.LocalAIError("private engine output")
        self.runtime.stream_impl = partial
        response = self.client.post("/api/conversation/turn", json=payload(locale="fr-FR"))
        self.assertEqual([x[0] for x in events(response)], ["error", "end"])
        self.assertNotIn("Bonjour, ", response.text)  # failure never delivers an unreviewed prefix
        self.assertEqual(events(response)[-1][1], {"ok": False})
        self.assertNotIn("private engine output", response.text)
        self.wait_idle()

    def test_origin_parser_rejects_obfuscated_whitespace_and_invalid_ports(self):
        for origin in (" http://testserver", "http://testserver ", "http://testserver\t",
                       "http://testserver\n", "http://testserver:0", "http://testserver:99999",
                       "http://user:pass@testserver", "http://testserver/", "http://testserver?x=1"):
            self.assertIsNone(routes._origin_tuple(origin), repr(origin))
        self.assertEqual(routes._origin_tuple("http://testserver:80"), ("http", "testserver", 80))

    def test_turn_deadline_aborts_actual_runtime_and_releases_slot(self):
        stopped = threading.Event()
        def slow(_messages, **kwargs):
            cancel = kwargs["cancel_event"]
            try:
                while not cancel.wait(0.01):
                    pass
                return
                yield "unreachable"
            finally:
                stopped.set()
        self.runtime.stream_impl = slow
        with patch.object(routes, "MAX_TURN_SECONDS", 0.15):
            response = self.client.post("/api/conversation/turn", json=payload())
        self.assertEqual(events(response)[-2][1]["code"], "ai_timeout")
        self.assertEqual(events(response)[-1][1], {"ok": False})
        self.assertTrue(stopped.wait(1))
        self.wait_idle()

    def test_asgi_disconnect_before_first_token_cancels_iterator_and_holds_slot_until_closed(self):
        started, cancel_seen, cleanup, closed = (threading.Event() for _ in range(4))
        def slow(_messages, **kwargs):
            cancel = kwargs["cancel_event"]
            started.set()
            try:
                if cancel.wait(3):
                    cancel_seen.set()
                    return
                yield "should not happen"
            finally:
                cleanup.wait(2)
                closed.set()
        self.runtime.stream_impl = slow
        data = json.dumps(payload()).encode()
        output = []
        scope = {"type":"http","asgi":{"version":"3.0","spec_version":"2.4"},"http_version":"1.1",
                 "method":"POST","scheme":"http","path":"/api/conversation/turn",
                 "raw_path":b"/api/conversation/turn","root_path":"","query_string":b"",
                 "headers":[(b"host",b"testserver"),(b"content-type",b"application/json")],
                 "client":("fixture-client",1234),"server":("testserver",80)}
        first = True
        async def receive():
            nonlocal first
            if first:
                first = False
                return {"type":"http.request","body":data,"more_body":False}
            await asyncio.to_thread(started.wait, 1)
            return {"type":"http.disconnect"}
        async def send(message):
            output.append(message)
        try:
            asyncio.run(asyncio.wait_for(self.app(scope, receive, send), 2))
            self.assertTrue(started.is_set())
            self.assertTrue(cancel_seen.wait(1), "disconnect did not set model cancellation event")
            self.assertFalse(closed.is_set())
            self.assertFalse(routes._inference_slots.acquire(blocking=False), "slot released while model cleanup still running")
            self.assertNotIn(b"event: done", b"".join(m.get("body", b"") for m in output))
        finally:
            cleanup.set()
        self.assertTrue(closed.wait(1))
        self.wait_idle()

    def test_rate_limit_rejects_repeated_turns(self):
        for _ in range(30):
            r = self.client.post("/api/conversation/turn", json=payload())
            self.assertEqual(r.status_code, 200, r.text)
            self.wait_idle()
        r = self.client.post("/api/conversation/turn", json=payload())
        self.assertEqual(r.status_code, 429)
        self.assertEqual(r.json()["detail"]["code"], "rate_limit")
        self.assertEqual(len(self.runtime.calls), 30)


if __name__ == "__main__":
    unittest.main()
