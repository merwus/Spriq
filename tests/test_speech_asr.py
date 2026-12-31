"""Vosk recognizer and installer invariants. No live microphone, cloud, or user DB.

Real five-language smoke tests use the separate explicit integration script;
these unit tests run even on a machine without speech dependencies/models.
"""
from __future__ import annotations

import io
import json
import stat
import struct
import subprocess
import sys
import tempfile
import unittest
import wave
import zipfile
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "scripts"))
import speech_asr as asr
import setup_speech_recognition as setup


def wav_bytes(seconds=0.5, channels=1, rate=16000, width=2, signal=900) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(width)
        w.setframerate(rate)
        samples = int(seconds * rate) * channels
        unit = struct.pack("<h", signal) if width == 2 else bytes([signal % 256]) * width
        w.writeframes(unit * samples)
    return output.getvalue()


class WavValidationTests(unittest.TestCase):
    def test_exact_duration_and_pcm(self):
        for seconds in (0.3, 0.5, 15):
            raw = wav_bytes(seconds)
            self.assertEqual(len(asr.validate_wav(raw)), int(seconds * 16000) * 2)
        for args in ({"seconds": 0.29}, {"seconds": 15.01}, {"channels": 2}, {"rate": 22050}, {"width": 1}, {"width": 3}):
            with self.assertRaises(ValueError, msg=str(args)):
                asr.validate_wav(wav_bytes(**args))

    def test_invalid_length_size_chunk_and_format(self):
        valid = wav_bytes()
        malformed = [
            b"", b"not wav", valid[:-1], valid + b"a", b"x" * (asr.MAX_WAV_BYTES + 1),
            valid[:4] + struct.pack("<I", 0xFFFFFFFE) + valid[8:],
            valid[:20] + b"\x03\x00" + valid[22:],  # floating-point WAV format
            valid[:28] + struct.pack("<I", 1) + valid[32:],  # inconsistent byte rate
        ]
        for data in malformed:
            with self.assertRaises(ValueError):
                asr.validate_wav(data)
        duplicate = valid + b"data" + struct.pack("<I", 2) + b"\x01\x00"
        duplicate = duplicate[:4] + struct.pack("<I", len(duplicate)-8) + duplicate[8:]
        with self.assertRaises(ValueError):
            asr.validate_wav(duplicate)
        with self.assertRaises(ValueError):
            asr.validate_wav(memoryview(valid))

    def test_locale_allowlist_actual_language(self):
        for input_locale, lang in {"en": "en", "en-US": "en", "en-AU": "en", "de-CH": "de",
                                   "fr-BE": "fr", "fr-CH": "fr", "es-AR": "es", "zh-CN": "zh", "ru": "ru", "ru-RU": "ru"}.items():
            self.assertEqual(asr.normalize_locale(input_locale), lang)
        for invalid in ("", "it", "../../en", "https://example.test", "en; rm", "model_path", None):
            with self.assertRaises(ValueError):
                asr.normalize_locale(invalid)

    def test_silence_no_confidence(self):
        with patch.object(asr, "model_ready", return_value=True), patch.object(asr, "_engine_ready", return_value=True), patch.object(asr.subprocess, "run") as process:
            result = asr.transcribe(wav_bytes(signal=0), "fr-FR")
            self.assertEqual(result, {"transcript": "", "confidence": None, "words": [],
                                      "engine": "vosk", "locale": "fr-FR"})
            process.assert_not_called()


class RecognitionBoundaryTests(unittest.TestCase):
    def test_recognition_uses_only_validated_audio_and_allowlisted_worker_args(self):
        raw = wav_bytes()
        result = {"transcript": "un autre", "words": [{"text": "un", "start": 0.01, "end": 0.2, "confidence": 0.89},
                                                        {"text": "autre", "start": 0.2, "end": 0.46, "confidence": 0.31}]}
        fake = subprocess.CompletedProcess(args=[], returncode=0, stdout=json.dumps(result).encode(), stderr=b"")
        with patch.object(asr, "model_ready", return_value=True), patch.object(asr, "_engine_ready", return_value=True), patch.object(asr.subprocess, "run", return_value=fake) as run:
            got = asr.transcribe(raw, "fr-CH")
            args, kwargs = run.call_args
            self.assertEqual(args[0][-2:], ["--worker", "fr"])
            self.assertEqual(kwargs["input"], raw)
            self.assertEqual(kwargs["timeout"], asr.WORKER_TIMEOUT_SECONDS)
            self.assertFalse(kwargs.get("shell", False))
            self.assertEqual(got["transcript"], "un autre")
            self.assertEqual(got["locale"], "fr-FR")
            self.assertAlmostEqual(got["confidence"], 0.6)
            self.assertEqual(len(got["words"]), 2)
            self.assertNotIn("expected", " ".join(args[0]))

    def test_unavailable_timeout_invalid_worker_output(self):
        valid = wav_bytes()
        with patch.object(asr, "model_ready", return_value=False), patch.object(asr.subprocess, "run") as run:
            with self.assertRaises(RuntimeError):
                asr.transcribe(valid, "en")
            with self.assertRaises(ValueError):
                asr.transcribe(valid[:-1], "en")
            run.assert_not_called()
        with patch.object(asr, "model_ready", return_value=True), patch.object(asr, "_engine_ready", return_value=True):
            with patch.object(asr.subprocess, "run", side_effect=subprocess.TimeoutExpired("worker", 1)):
                with self.assertRaises(RuntimeError):
                    asr.transcribe(valid, "en")
            for output in (b"not json", b'{"transcript":"fake","words":[{"text":"x","start":0,"end":10,"confidence":2}]}', b" "* (asr.MAX_RESULT_BYTES+1)):
                with patch.object(asr.subprocess, "run", return_value=subprocess.CompletedProcess([], 0, output, b"")):
                    with self.assertRaises(RuntimeError):
                        asr.transcribe(valid, "en")

    def test_status_is_not_true_without_installed_model(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(asr, "MODEL_ROOT", Path(tmp)):
            status = asr.get_asr_languages()
            self.assertEqual(set(status), {"en", "de", "fr", "es", "zh", "ru"})
            self.assertTrue(all(not v["available"] and v["engine"] == "vosk" and v["model"] for v in status.values()))


class InstallerSecurityTests(unittest.TestCase):
    def make_archive(self, path: Path, model: str, additions=()):
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
            for relative in asr.REQUIRED_MODEL_FILES:
                z.writestr(model + "/" + relative, b"fixture")
            for name, payload in additions:
                z.writestr(name, payload)

    def test_model_urls_are_fixed_official_https(self):
        for lang in asr.ASR_MODELS:
            filename = str(asr.ASR_MODELS[lang]["model"]) + ".zip"
            self.assertTrue(setup._official_url(asr.model_url(lang), filename))
            self.assertFalse(setup._official_url("https://example.test/"+filename, filename))
            self.assertFalse(setup._official_url("http://alphacephei.com/vosk/models/"+filename, filename))
        with self.assertRaises(ValueError):
            asr.model_url("../something")

    def test_pinned_mirror_and_archive_hash_allowlist(self):
        for lang, spec in asr.ASR_MODELS.items():
            self.assertRegex(spec["sha256"], r"^[0-9a-f]{64}$")
            url = setup.mirror_url(lang)
            self.assertIn("/resolve/" + ("a0cabdd6801bd201c783afcc096208cde59fa182" if lang == "ru" else "e7ac2109d134b5f2404ba95389b2fb51916d4cab") + "/", url)
            self.assertTrue(setup._mirror_url_allowed(url, lang))
            self.assertTrue(setup._mirror_url_allowed("https://us.aws.cdn.hf.co/xet-bridge-us/path?signature=signed", lang))
            for bad in ("http://huggingface.co/path", "https://huggingface.co.evil.example/path",
                        "https://evil.example/x?signature=signed", "https://user@us.aws.cdn.hf.co/x?signature=signed",
                        "https://us.aws.cdn.hf.co:123/x?signature=signed", "https://us.aws.cdn.hf.co/x"):
                self.assertFalse(setup._mirror_url_allowed(bad, lang), bad)
        with self.assertRaises(ValueError):
            setup.mirror_url("../en")

    def test_model_readiness_requires_matching_install_digest(self):
        lang = "en"
        spec = asr.ASR_MODELS[lang]
        with tempfile.TemporaryDirectory() as tmp, patch.object(asr, "MODEL_ROOT", Path(tmp)):
            directory = asr.model_dir(lang)
            for relative in asr.REQUIRED_MODEL_FILES:
                path = directory / relative
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b"valid test fixture")
            self.assertFalse(asr.model_ready(lang))
            marker_path = directory / asr.MODEL_INSTALL_MARKER
            marker = {"model": spec["model"], "source_url": asr.model_url(lang), "archive_sha256": "0" * 64}
            marker_path.write_text(json.dumps(marker), encoding="utf-8")
            self.assertFalse(asr.model_ready(lang))
            marker["archive_sha256"] = spec["sha256"]
            marker_path.write_text(json.dumps(marker), encoding="utf-8")
            self.assertTrue(asr.model_ready(lang))

    def test_zip_preflight_rejects_traversal_case_collision_symlink_limit(self):
        model = str(asr.ASR_MODELS["en"]["model"])
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for i, bad in enumerate(("../outside", "/absolute", model+"/../outside",
                                      model+"/C:/drive", model+"/sub\\escape", model+"/CON.txt",
                                      model+"/am/FINAL.MDL")):
                archive = root / f"bad{i}.zip"
                staging = root / f"staging{i}"
                staging.mkdir()
                # ZipFile on Windows normalises backslashes when writing; put
                # the original unsafe spelling back into local and central names.
                self.make_archive(archive, model, [(bad, b"x")])
                if "\\" in bad:
                    archive.write_bytes(archive.read_bytes().replace(bad.replace("\\", "/").encode(), bad.encode()))
                with self.assertRaises(setup.InstallError, msg=bad):
                    setup.extract_archive(archive, staging, model)
                self.assertEqual(list(staging.iterdir()), [], "Preflight must fail before extraction.")
            archive = root / "symlink.zip"
            info = zipfile.ZipInfo(model+"/link")
            info.create_system = 3
            info.external_attr = (stat.S_IFLNK | 0o777) << 16
            self.make_archive(archive, model, [(info, b"../elsewhere")])
            staging = root / "symlink-test"
            staging.mkdir()
            with self.assertRaises(setup.InstallError):
                setup.extract_archive(archive, staging, model)
            archive = root / "large.zip"
            self.make_archive(archive, model, [(model+"/large", b"x"*256)])
            staging = root / "large-test"
            staging.mkdir()
            with patch.object(setup, "MAX_MEMBER_BYTES", 64), self.assertRaises(setup.InstallError):
                setup.extract_archive(archive, staging, model)

    def test_valid_zip_extracts_to_staging(self):
        model = str(asr.ASR_MODELS["en"]["model"])
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            archive = root / "model.zip"
            self.make_archive(archive, model)
            staging = root / "staging"
            staging.mkdir()
            directory = setup.extract_archive(archive, staging, model)
            self.assertEqual(directory.resolve(), (staging/model).resolve())
            self.assertEqual((directory/asr.REQUIRED_MODEL_FILES[0]).read_bytes(), b"fixture")


if __name__ == "__main__":
    unittest.main()
