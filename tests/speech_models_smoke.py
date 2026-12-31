"""Opt-in real local voice/ASR smoke (no user recordings, no network).

After explicit setup: python -B tests/speech_models_smoke.py --require-all
Uses only synthetic course-like sentences, streamed in-memory through the actual API.
ASR results are content diagnostics, not phoneme or accent scores.
"""
from __future__ import annotations

import argparse
from array import array
import io
import json
from pathlib import Path
import sys
import time
import wave

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from speech_routes import router

CASES = {
    "en-US": ("Good morning. I would like a cup of tea.", "The train leaves at seven."),
    "de-DE": ("Guten Morgen. Ich möchte eine Tasse Tee.", "Der Zug fährt um sieben Uhr."),
    "fr-FR": ("Bonjour. Je voudrais une tasse de thé.", "Le train part à sept heures."),
    "es-ES": ("Buenos días. Quiero una taza de té.", "El tren sale a las siete."),
    "zh-CN": ("你好，早上好。我想喝一杯茶。", "火车七点开。"),
}
# The tests are independent of student audio; arbitrary external recordings
# are never passed to this code.
def resample(wav: bytes) -> tuple[bytes, dict]:
    with wave.open(io.BytesIO(wav), "rb") as f:
        assert f.getsampwidth() == 2, "Piper output should be signed PCM 16"
        assert f.getcomptype() == "NONE"
        channels, sample_rate = f.getnchannels(), f.getframerate()
        frames = f.getnframes()
        data = array("h", f.readframes(frames))
        if sys.byteorder != "little":
            data.byteswap()
    assert channels >= 1 and sample_rate >= 16_000 and frames > 0
    mono = [sum(data[i:i+channels]) / channels for i in range(0, len(data), channels)]
    length = max(1, int(len(mono) * 16000 / sample_rate))
    output = array("h")
    for idx in range(length):
        point = idx * sample_rate / 16000
        start = min(int(point), len(mono) - 1)
        end = min(start + 1, len(mono) - 1)
        mix = mono[start] * (1 - (point - start)) + mono[end] * (point - start)
        output.append(max(-32768, min(32767, int(mix))))
    peak = max(abs(x) for x in output)
    assert length >= 4800 and length <= 240000 and peak > 300, (length, peak)
    if sys.byteorder != "little":
        output.byteswap()
    stream = io.BytesIO()
    with wave.open(stream, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(output.tobytes())
    return stream.getvalue(), {"outputHz": sample_rate, "seconds": round(length / 16000, 2), "peak": peak}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--require-all", action="store_true")
    args = parser.parse_args()
    app = FastAPI()
    app.include_router(router)
    client = TestClient(app)
    status = client.get("/api/speech/status").json()
    report = {}
    for locale, (phrase, different) in CASES.items():
        voice = status["tts"].get(locale, {})
        asr = status["asr"].get(locale[:2], {})
        if not voice.get("available") or not asr.get("available"):
            if args.require_all:
                raise RuntimeError(f"Missing local model for {locale}: {voice}, {asr}")
            report[locale] = {"skipped": True}
            continue
        row = []
        for example in (phrase, different):
            t0 = time.perf_counter()
            voice_response = client.post("/api/speech/synthesize", json={"text": example, "locale": locale, "rate": 1})
            assert voice_response.status_code == 200, (locale, voice_response.text[:400])
            elapsed_tts = time.perf_counter() - t0
            assert voice_response.headers.get("X-Speech-Engine") == "piper"
            assert voice_response.headers.get("cache-control") == "no-store"
            audio, quality = resample(voice_response.content)
            t0 = time.perf_counter()
            response = client.post("/api/speech/transcribe", params={"locale": locale}, content=audio, headers={"Content-Type": "audio/wav"})
            elapsed_asr = time.perf_counter() - t0
            assert response.status_code == 200, (locale, response.text[:400])
            result = response.json()
            assert result.get("engine") == "vosk" and isinstance(result.get("transcript"), str)
            row.append({"text": example, **quality, "heard": result["transcript"], "confidence": result.get("confidence"), "ttsSeconds": round(elapsed_tts, 2), "asrSeconds": round(elapsed_asr, 2)})
        # Do not claim exact ASR on every phoneme. It must nevertheless
        # discriminate these two deliberately different sentences.
        assert row[0]["heard"].strip() and row[1]["heard"].strip(), (locale, row)
        assert row[0]["heard"].strip() != row[1]["heard"].strip(), (locale, row)
        report[locale] = row
        print(json.dumps({locale: row}, ensure_ascii=True), flush=True)
    # Verify a real installed recognizer does not mark silence as a phrase.
    if status["asr"].get("en", {}).get("available"):
        out = io.BytesIO()
        with wave.open(out, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
            w.writeframes(bytes(32000))
        silence = client.post("/api/speech/transcribe?locale=en-US", content=out.getvalue(), headers={"Content-Type": "audio/wav"})
        assert silence.status_code == 200, silence.text
        assert not silence.json()["transcript"].strip(), silence.text
        print("Real silence: no transcript")
    if status["tts"].get("en-GB", {}).get("available"):
        british = client.post("/api/speech/synthesize", json={"text": "Good afternoon.", "locale": "en-GB", "rate": 0.75})
        assert british.status_code == 200, british.text[:300]
        assert british.headers.get("X-Speech-Locale") == "en-GB"
        resample(british.content)
        print("British English slower voice: passed")
    print("Real API speech smoke passed:", ", ".join(report))


if __name__ == "__main__":
    main()
