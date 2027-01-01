"""Deterministic TTS/backend asset tests. No installed models or network required."""
from __future__ import annotations

import hashlib
import io
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import wave

from backend import speech_tts as tts
from scripts import setup_speech_voices as setup


def wav_bytes(*, silent=False, rate=22050) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(rate)
        target.writeframes((b"\x00\x00" if silent else b"\x00\x20") * 1000)
    return output.getvalue()


class TTSValidationTests(unittest.TestCase):
    def setUp(self):
        with tts._CACHE_LOCK:
            tts._CACHE.clear()
            tts._CACHE_SIZE = 0

    def tearDown(self):
        with tts._CACHE_LOCK:
            tts._CACHE.clear()
            tts._CACHE_SIZE = 0

    def test_validation_rejects_bad_input_without_starting_child(self):
        invalid = [
            ("", "en-US", 1), ("    ", "en-US", 1), ("a" * 501, "en-US", 1),
            ("你" * 501, "zh-CN", 1), ("a\x00b", "en-US", 1),
            ("x\ud800", "en-US", 1), ("[[ p ]] hello", "en-US", 1),
            ("hi", "xx-ZZ", 1), ("hi", "../model", 1),
            ("hi", "en-US", 0.64), ("hi", "en-US", 1.31),
            ("hi", "en-US", True), ("hi", "en-US", float("inf")),
            ("hi", "en-US", float("nan")), ("hi", "en-US", 10 ** 1000),
            ("hi", "en-US", "1"), (None, "en-US", 1),
        ]
        with patch.object(tts, "_run_piper") as run:
            for text, locale, rate in invalid:
                with self.subTest(text=str(text)[:20], locale=locale):
                    with self.assertRaises(ValueError):
                        tts.synthesize(text, locale, rate)
            run.assert_not_called()

    def test_metadata_reports_actual_aliases_even_when_runtime_missing(self):
        with patch.object(tts, "_piper_python", return_value=None):
            voices = tts.get_tts_voices()
            self.assertEqual(len(voices), 16)
            self.assertTrue(all(not v["available"] for v in voices.values()))
            self.assertEqual(voices["en-GB"]["locale"], "en-GB")
            self.assertEqual(voices["en-AU"]["locale"], "en-GB")
            self.assertEqual(voices["de-AT"]["locale"], "de-DE")
            self.assertEqual(voices["fr-CA"]["locale"], "fr-FR")
            self.assertEqual(voices["es-MX"]["locale"], "es-ES")
            self.assertEqual(voices["zh-TW"]["locale"], "zh-CN")
            self.assertEqual(voices["ru-RU"]["model"], "ru_RU-denis-medium")
            self.assertTrue(all(set(v) == {"available","voice","locale","engine","model"} for v in voices.values()))
            with self.assertRaises(RuntimeError):
                tts.synthesize("hello", "en-US", 1)

    def test_alias_cache_keys_include_actual_model_and_rate(self):
        python = Path("python")
        with patch.object(tts, "_piper_python", return_value=python), patch.object(tts, "_voice_ready", return_value=True), patch.object(tts, "_run_piper", return_value=wav_bytes()) as run:
            first = tts.synthesize(" Guten\nTag ", "de-AT", 1)
            self.assertEqual(first, tts.synthesize("Guten Tag", "de-DE", 1.0))
            self.assertEqual(run.call_count, 1)
            self.assertEqual(run.call_args.args[0], "Guten Tag")
            self.assertEqual(run.call_args.args[1]["locale"], "de-DE")
            self.assertEqual(tts.synthesize("Guten Tag", "de-DE", .7), first)
            self.assertEqual(run.call_count, 2)
            tts.synthesize("Guten Tag", "en-US", .7)
            self.assertEqual(run.call_count, 3)

    def test_lru_limits_entries_and_bytes(self):
        with patch.object(tts, "MAX_CACHE_ENTRIES", 2), patch.object(tts, "MAX_CACHE_BYTES", 10):
            keys = [("model", str(i), 1.) for i in range(4)]
            tts._remember(keys[0], b"abc")
            tts._remember(keys[1], b"1234")
            self.assertEqual(tts._cached(keys[0]), b"abc")  # most recently used
            tts._remember(keys[2], b"5678")
            self.assertIsNone(tts._cached(keys[1]))
            self.assertEqual(tts._cached(keys[0]), b"abc")
            tts._remember(keys[3], b"z" * 11)
            self.assertIsNone(tts._cached(keys[3]))
            self.assertLessEqual(tts._CACHE_SIZE, 10)
            self.assertLessEqual(len(tts._CACHE), 2)

    def test_pcm_validation_rejects_silence_and_truncation(self):
        good = wav_bytes()
        self.assertEqual(tts._validate_wav(good), good)
        for bad in (b"nothing", wav_bytes(silent=True), wav_bytes(rate=16000), good[:-10]):
            with self.subTest(bad_len=len(bad)), self.assertRaises(RuntimeError):
                tts._validate_wav(bad)

    def test_separate_cli_uses_stdin_fixed_args_and_cleans_temp_output(self):
        voice = tts._VOICES["en-US"]
        captured = {}
        phrase = 'A "quoted" phrase; --help & echo test'
        with tempfile.TemporaryDirectory() as temp:
            def runner(command, **kwargs):
                captured.update(kwargs)
                captured["command"] = command
                out = Path(command[command.index("-f") + 1])
                captured["output"] = out
                out.write_bytes(wav_bytes())
                return subprocess.CompletedProcess(command, 0)
            with patch.object(tts, "MODEL_DIR", Path(temp)), patch.object(tts.subprocess, "run", side_effect=runner):
                self.assertEqual(tts._run_piper(phrase, voice, .8, Path(temp) / "python"), wav_bytes())
        self.assertNotIn(phrase, captured["command"])
        self.assertEqual(captured["input"], (phrase + "\n").encode())
        self.assertFalse(captured["shell"])
        self.assertEqual(captured["timeout"], tts.TTS_TIMEOUT_SECONDS)
        self.assertEqual(captured["env"]["HF_HUB_OFFLINE"], "1")
        self.assertEqual(captured["env"]["TRANSFORMERS_OFFLINE"], "1")
        self.assertIn("runpy.run_module('piper_tts'", tts._OFFLINE_CLI)
        self.assertFalse(captured["output"].exists())

    def test_timeout_and_child_failure_are_generic(self):
        voice = tts._VOICES["en-US"]
        with tempfile.TemporaryDirectory() as temp, patch.object(tts, "MODEL_DIR", Path(temp)):
            with patch.object(tts.subprocess, "run", side_effect=subprocess.TimeoutExpired("command", 60)):
                with self.assertRaisesRegex(RuntimeError, "timed out"):
                    tts._run_piper("secret", voice, 1, Path("python"))
            with patch.object(tts.subprocess, "run", return_value=subprocess.CompletedProcess([], 1, stderr=b"secret")):
                with self.assertRaisesRegex(RuntimeError, "could not synthesize") as error:
                    tts._run_piper("secret", voice, 1, Path("python"))
                self.assertNotIn("secret", str(error.exception))

    def test_verified_model_hash_invalidates_when_file_changes(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp, "model.fake")
            good = b"abc123"
            path.write_bytes(good)
            manifest = {"size": len(good), "sha256": hashlib.sha256(good).hexdigest()}
            self.assertTrue(tts._verified(path, manifest))
            path.write_bytes(b"xyz890")
            self.assertFalse(tts._verified(path, manifest))


    def test_large_weight_sample_detects_same_size_same_mtime_change(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp, 'large.fake')
            good = b'a' * (1024*1024+64)
            path.write_bytes(good)
            info = path.stat()
            meta = {'size': len(good), 'sha256': hashlib.sha256(good).hexdigest()}
            self.assertTrue(tts._verified(path, meta))
            with path.open('r+b') as stream:
                stream.write(b'b')
            os.utime(path, ns=(info.st_atime_ns, info.st_mtime_ns))
            self.assertFalse(tts._verified(path, meta))


class AssetSetupTests(unittest.TestCase):
    def test_verify_only_never_downloads(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            entry = {"url":"https://huggingface.co/test", "name":"file.bin", "size":3, "sha256":hashlib.sha256(b"abc").hexdigest()}
            with patch.object(setup, "urlopen") as opener:
                with self.assertRaisesRegex(RuntimeError, "Missing or invalid"):
                    setup.fetch_verified(entry, directory, verify_only=True)
                (directory / "file.bin").write_bytes(b"abc")
                self.assertEqual(setup.fetch_verified(entry, directory, verify_only=True),directory / "file.bin")
                opener.assert_not_called()

    def test_pinned_download_checks_digest_before_replacing(self):
        with tempfile.TemporaryDirectory() as temp:
            directory=Path(temp)
            entry={"url":"https://huggingface.co/test","name":"model.bin","size":3,"sha256":hashlib.sha256(b"new").hexdigest()}
            path=directory/"model.bin"
            path.write_bytes(b"old")
            with patch.object(setup, "urlopen", side_effect=lambda *a, **k: io.BytesIO(b"bad")), patch.object(setup.time,"sleep"):
                with self.assertRaises(RuntimeError):
                    setup.fetch_verified(entry,directory)
            self.assertEqual(path.read_bytes(),b"old")
            self.assertEqual(list(directory.glob("*.part")),[])
            with patch.object(setup, "urlopen", side_effect=lambda *a, **k: io.BytesIO(b"new")):
                self.assertEqual(setup.fetch_verified(entry,directory).read_bytes(),b"new")
            self.assertTrue(setup.verified(path,entry))

    def test_manifest_paths_cannot_escape_directory(self):
        with tempfile.TemporaryDirectory() as temp:
            for name in ("../escape", "/absolute", "a/../../escape", "a\\..\\escape"):
                with self.assertRaises(ValueError):
                    setup.safe_relative(Path(temp),name)


if __name__ == "__main__":
    unittest.main()
