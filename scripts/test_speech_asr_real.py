"""Opt-in real offline integration smoke test for installed Piper + Vosk.

Run after setting up local speech models:
    python scripts/test_speech_asr_real.py
No microphone, user recordings, external services or database. Piper synthesizes
fixed examples in memory; Vosk decodes without an expected phrase/grammar.
A synthetic sample is not a benchmark of learner pronunciation or accent quality.
"""
from __future__ import annotations

import io
import json
from pathlib import Path
import struct
import sys
import time
import unicodedata
import wave

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import speech_asr
import speech_tts

EXAMPLES = {
    "en-US": ("I would like a cup of tea.", ("like", "cup", "tea")),
    "de-DE": ("Ich lerne heute Deutsch.", ("lerne", "heute", "deutsch")),
    "fr-FR": ("Bonjour, je voudrais un caf\u00e9.", ("bonjour", "voudrais", "caf\u00e9")),
    "es-ES": ("Hola, quiero aprender espa\u00f1ol.", ("hola", "aprender", "espa\u00f1ol")),
    "zh-CN": ("\u4f60\u597d\uff0c\u6211\u4eca\u5929\u5b66\u4e60\u4e2d\u6587\u3002", ("\u4f60\u597d", "\u4eca\u5929", "\u4e2d\u6587")),
}


def pcm_wav(samples: list[int], rate: int = 16000) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(rate)
        audio.writeframes(struct.pack(f"<{len(samples)}h", *samples))
    return output.getvalue()


def resample_16k(data: bytes) -> bytes:
    """Linear interpolation suffices for this deterministic synthetic smoke test."""
    with wave.open(io.BytesIO(data), "rb") as audio:
        assert audio.getnchannels() == 1 and audio.getsampwidth() == 2
        source_rate = audio.getframerate()
        count = audio.getnframes()
        samples = struct.unpack(f"<{count}h", audio.readframes(count))
    result = []
    for i in range(int(count * 16000 / source_rate)):
        point = i * source_rate / 16000
        j = int(point)
        fraction = point - j
        result.append(round(samples[j] * (1 - fraction) + samples[min(j + 1, count - 1)] * fraction))
    return pcm_wav(result)


def plain(value: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFC", value.casefold()) if c.isalnum())


def assert_recognized(phrase: str, locale: str, keywords: tuple[str, ...]) -> dict:
    clip = resample_16k(speech_tts.synthesize(phrase, locale))
    start = time.monotonic()
    result = speech_asr.transcribe(clip, locale)
    elapsed = time.monotonic() - start
    assert result["engine"] == "vosk" and result["locale"] == locale, result
    actual = plain(result["transcript"])
    assert actual and all(plain(word) in actual for word in keywords), result
    assert result["words"] and 0 <= result["confidence"] <= 1, result
    assert all(0 <= word["start"] <= word["end"] <= len(speech_asr.validate_wav(clip)) / 32000
               and 0 <= word["confidence"] <= 1 for word in result["words"]), result
    print(json.dumps({"locale": locale, "transcript": result["transcript"], "confidence": result["confidence"],
                      "words": len(result["words"]), "asr_seconds": round(elapsed, 2)}, ensure_ascii=True), flush=True)
    return result


def main() -> None:
    assert all(speech_asr.get_asr_languages()[speech_asr.normalize_locale(locale)]["available"] for locale in EXAMPLES), "Install all five foreign-language ASR models first."
    for locale, (phrase, keywords) in EXAMPLES.items():
        assert_recognized(phrase, locale, keywords)
    # Deliberately unrelated speech must remain the actual transcript, not the
    # learner's expected answer; the inference API never accepts that answer.
    wrong = assert_recognized("The train leaves at noon.", "en-US", ("train", "noon"))
    assert plain(wrong["transcript"]) != plain(EXAMPLES["en-US"][0])
    silence = speech_asr.transcribe(pcm_wav([0] * 9600), "en-AU")
    assert silence == {"transcript": "", "confidence": None, "words": [], "engine": "vosk", "locale": "en-US"}, silence
    print("PASS: five real languages, unrelated speech, digital silence; no user recordings.")


if __name__ == "__main__":
    main()
