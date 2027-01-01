"""Local smoke checks for the installed Piper voices; optional synthetic fixtures.

This does not use a microphone, send audio, or download anything.
"""
from __future__ import annotations

import argparse
from array import array
import hashlib
import io
import json
import math
from pathlib import Path
import sys
import time
import wave

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.speech_tts import get_tts_voices, synthesize  # noqa: E402

FIXTURE_DIR = ROOT / "backend" / "speech_models" / "tts" / "test_audio"
PHRASES = [
    ("en_phrase", "en-US", "I would like a cup of tea."),
    ("de_phrase", "de-DE", "Ich lerne heute Deutsch."),
    ("fr_phrase", "fr-FR", "Bonjour, je voudrais un café."),
    ("es_phrase", "es-ES", "Hola, quiero aprender español."),
    ("zh_phrase", "zh-CN", "你好，我今天学习中文。"),
    ("en_gb_phrase", "en-GB", "I would like a cup of tea."),
    ("ru_exam_phrase", "ru-RU", "Прочитайте текст и кратко передайте его основные мысли."),
]
CONTRASTS = [
    ("en_ship", "en-US", "ship"), ("en_sheep", "en-US", "sheep"),
    ("en_gb_ship", "en-GB", "ship"), ("en_gb_sheep", "en-GB", "sheep"),
    ("de_schon", "de-DE", "schon"), ("de_schoen", "de-DE", "schön"),
    ("fr_bon", "fr-FR", "bon"), ("fr_beau", "fr-FR", "beau"),
    ("es_pero", "es-ES", "pero"), ("es_perro", "es-ES", "perro"),
    ("zh_ma1", "zh-CN", "妈"), ("zh_ma2", "zh-CN", "麻"),
    ("zh_ma3", "zh-CN", "马"), ("zh_ma4", "zh-CN", "骂"),
]


def measure(data: bytes) -> dict:
    with wave.open(io.BytesIO(data), "rb") as wav:
        frames = wav.getnframes()
        rate = wav.getframerate()
        assert wav.getnchannels() == 1 and wav.getsampwidth() == 2 and rate == 22050
        samples = array("h", wav.readframes(frames))
        if sys.byteorder != "little":
            samples.byteswap()
        assert len(samples) == frames and frames >= rate * 0.1
        peak = max(abs(x) for x in samples)
        rms = math.sqrt(sum(x * x for x in samples) / frames)
        assert peak > 100 and rms > 10, "Audio must contain a real signal"
        return {"seconds": round(frames / rate, 3), "rate": rate, "peak": peak, "rms": round(rms, 1),
                "sha256": hashlib.sha256(data).hexdigest()}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write-fixtures", action="store_true")
    parser.add_argument("--phrases-only", action="store_true")
    args = parser.parse_args()
    if args.write_fixtures:
        FIXTURE_DIR.mkdir(parents=True, exist_ok=True)
    catalog = get_tts_voices()
    for locale in ("en-US", "en-GB", "de-DE", "fr-FR", "es-ES", "zh-CN", "ru-RU"):
        assert catalog[locale]["available"], f"Missing installed voice: {locale}"
    results: dict[str, dict] = {}
    cases = PHRASES if args.phrases_only else PHRASES + CONTRASTS
    for name, locale, text in cases:
        started = time.monotonic()
        wav = synthesize(text, locale, 1.0)
        result = {**measure(wav), "locale": locale, "text": text, "elapsed": round(time.monotonic() - started, 3)}
        results[name] = result
        if args.write_fixtures:
            (FIXTURE_DIR / f"{name}.wav").write_bytes(wav)
        print(f"{name}: {result['seconds']} s, synthesis {result['elapsed']} s, RMS {result['rms']}", flush=True)

    # A slow reference really has longer audio, not just a label.
    normal = synthesize("Please say this sentence again.", "en-US", 1.0)
    slow = synthesize("Please say this sentence again.", "en-US", 0.7)
    normal_seconds, slow_seconds = measure(normal)["seconds"], measure(slow)["seconds"]
    assert slow_seconds > normal_seconds, (normal_seconds, slow_seconds)
    cached_started = time.monotonic()
    assert synthesize("Please say this sentence again.", "en-US", 0.7) == slow
    cache_time = time.monotonic() - cached_started
    results["rate_and_cache"] = {"normal_seconds": normal_seconds, "slow_seconds": slow_seconds, "cached_seconds": round(cache_time, 4)}
    if not args.phrases_only:
        for first, second in (
            ("en_ship", "en_sheep"), ("en_gb_ship", "en_gb_sheep"),
            ("de_schon", "de_schoen"), ("fr_bon", "fr_beau"),
            ("es_pero", "es_perro"),
        ):
            assert results[first]["sha256"] != results[second]["sha256"]
        assert len({results[f"zh_ma{i}"]["sha256"] for i in range(1, 5)}) == 4
    if args.write_fixtures:
        (FIXTURE_DIR / "measurements.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Passed {len(cases)} real audio cases; slow {slow_seconds} s vs normal {normal_seconds} s; cache {cache_time:.4f}s.")


if __name__ == "__main__":
    main()
