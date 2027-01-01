"""Speech API boundary tests: isolated router, no microphone, network or real databases."""
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
import wave

from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import speech_routes as routes


def wav_bytes(seconds=0.5):
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(b"\x00\x00" * int(16000 * seconds))
    return out.getvalue()


class SpeechRouteTests(unittest.TestCase):
    def setUp(self):
        with routes._rate_lock:
            routes._rate_events.clear()
        app = FastAPI()
        app.include_router(routes.router)
        self.client = TestClient(app, base_url="http://127.0.0.1:8000")

    def test_status_and_synthesis_are_truthful_and_not_cached(self):
        voice = {"available": True, "voice": "Нейроголос", "locale": "en-US", "engine": "piper", "model": "fixture"}
        recognizer = {"available": True, "engine": "vosk", "model": "fixture"}
        with patch.object(routes.speech_tts, "get_tts_voices", return_value={"en-GB": voice}), \
                patch.object(routes.speech_asr, "get_asr_languages", return_value={"en": recognizer}), \
                patch.object(routes.speech_tts, "synthesize", return_value=wav_bytes()) as worker:
            status = self.client.get("/api/speech/status")
            self.assertEqual(status.status_code, 200)
            self.assertEqual(status.json()["tts"]["en-GB"]["locale"], "en-US")
            self.assertEqual(status.json()["asr"]["en"], recognizer)
            self.assertEqual(status.headers["cache-control"], "no-store")
            r = self.client.post("/api/speech/synthesize", json={"text": "Good morning", "locale": "en-GB", "rate": 0.8})
            worker.assert_called_once_with("Good morning", "en-GB", 0.8)
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.headers["content-type"], "audio/wav")
            self.assertEqual(r.headers["X-Speech-Locale"], "en-US")
            self.assertEqual(r.headers["X-Speech-Engine"], "piper")
            self.assertTrue(r.headers["X-Speech-Voice"].startswith("%"))
            self.assertEqual(r.headers["cache-control"], "no-store")

    def test_tts_limits_and_no_injection(self):
        cases = [
            ({"text": "", "locale": "en-US"}, 422),
            ({"text": "é" * 501, "locale": "en-US"}, 422),
            ({"text": "ok", "locale": "../etc/passwd"}, 422),
            ({"text": "ok", "locale": "en", "rate": True}, 422),
            ({"text": "ok", "locale": "en", "rate": 3.2}, 422),
            ({"text": "a\x00b", "locale": "en"}, 422),
            ({"text": "a", "locale": "en", "model": "../../bad"}, 422),
            ({"text": "a" * 9000, "locale": "en"}, 413),
        ]
        with patch.object(routes.speech_tts, "synthesize") as worker:
            for body, expected in cases:
                with self.subTest(body=repr(body)[:80]):
                    r = self.client.post("/api/speech/synthesize", json=body)
                    self.assertEqual(r.status_code, expected, r.text)
                    self.assertEqual(r.headers["cache-control"], "no-store")
            worker.assert_not_called()

    def test_no_cloud_or_expected_answer_in_recognizer_call(self):
        raw = wav_bytes()
        expected = {"transcript": "wrong word", "confidence": 0.82, "words": [{"text": "wrong", "start": 0.1, "end": 0.3, "confidence": 0.82}], "engine": "vosk", "locale": "en-US"}
        with patch.object(routes.speech_asr, "transcribe", return_value=expected) as worker:
            r = self.client.post("/api/speech/transcribe?locale=en-US&expected=target", content=raw, headers={"content-type": "audio/wav"})
            worker.assert_called_once_with(raw, "en-US")
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()["transcript"], "wrong word")
            self.assertEqual(r.headers["cache-control"], "no-store")

    def test_russian_dictation_and_local_tts(self):
        raw = wav_bytes()
        expected = {"transcript": "тест", "confidence": 0.9, "words": [],
                    "engine": "vosk", "locale": "ru-RU"}
        with patch.object(routes.speech_asr, "transcribe", return_value=expected) as worker, patch.object(routes.speech_tts, "synthesize", return_value=wav_bytes()) as synth:
            response = self.client.post("/api/speech/transcribe?locale=ru", content=raw, headers={"content-type":"audio/wav"})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), expected)
            worker.assert_called_once_with(raw, "ru-RU")
            self.assertEqual(self.client.post("/api/speech/synthesize", json={"text":"тест","locale":"ru-RU"}).status_code,200)
            synth.assert_called_once_with("тест", "ru-RU", 1.0)

    def test_media_and_size_limits_and_origin(self):
        with patch.object(routes.speech_asr, "transcribe") as worker:
            cases = [
                (b"not audio", "audio/wav", {}, 422),
                (wav_bytes(), "audio/webm", {}, 415),
                (b"x" * (routes.MAX_WAV_BYTES + 1), "audio/wav", {}, 413),
                (wav_bytes(), "audio/wav", {"Origin": "https://third-party.invalid"}, 403),
                (wav_bytes(), "audio/wav", {"Sec-Fetch-Site": "cross-site"}, 403),
                (wav_bytes(), "audio/wav", {"Content-Encoding": "gzip"}, 415),
            ]
            for payload, content_type, headers, expected in cases:
                r = self.client.post("/api/speech/transcribe?locale=en-US", content=payload, headers={"Content-Type": content_type, **headers})
                self.assertEqual(r.status_code, expected)
                self.assertEqual(r.headers["cache-control"], "no-store")
            worker.assert_not_called()

    def test_failures_and_busy_are_not_success_responses(self):
        with patch.object(routes.speech_asr, "transcribe", side_effect=RuntimeError("private path")):
            r = self.client.post("/api/speech/transcribe?locale=zh-CN", content=wav_bytes(), headers={"content-type": "audio/wav"})
            self.assertEqual(r.status_code, 503)
            self.assertNotIn("private path", r.text)
        with patch.object(routes.speech_tts, "synthesize", return_value=b"not wav"):
            self.assertEqual(self.client.post("/api/speech/synthesize", json={"text": "one", "locale": "es"}).status_code, 503)
        self.assertTrue(routes._asr_slots.acquire(blocking=False))
        try:
            self.assertEqual(self.client.post("/api/speech/transcribe?locale=de-DE", content=wav_bytes(), headers={"content-type": "audio/wav"}).status_code, 429)
        finally:
            routes._asr_slots.release()

    def test_limiter_and_locale_canonicalization(self):
        with patch.object(routes.speech_asr, "transcribe", return_value={"transcript": "", "confidence": None, "words": [], "engine": "vosk", "locale": "fr-FR"}) as worker:
            for _ in range(20):
                r = self.client.post("/api/speech/transcribe?locale=fr-ca", content=wav_bytes(), headers={"content-type": "audio/wav", "Origin": "http://localhost:5173"})
                self.assertEqual(r.status_code, 200, r.text)
            self.assertEqual(worker.call_count, 20)
            self.assertEqual(worker.call_args.args[1], "fr-CA")
            r = self.client.post("/api/speech/transcribe?locale=fr-ca", content=wav_bytes(), headers={"content-type": "audio/wav"})
            self.assertEqual(r.status_code, 429)


if __name__ == "__main__":
    unittest.main()
