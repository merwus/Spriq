"""Local media boundaries without models, real user files, audio capture, or network."""
from __future__ import annotations

import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"backend"))
sys.path.insert(0,str(ROOT/"scripts"))
import media_ai as media
import setup_media_ai as setup

WAV=b"RIFF"+b"\x00"*4+b"WAVE"+b"data"
PNG=b"\x89PNG\r\n\x1a\n"+b"fixture"
RESULT={"language":"ru","durationSeconds":2.5,"segments":[{"text":"Пример","start":0.0,"end":1.0},{"text":"Запись","start":1.0,"end":2.5}]}


class CaptureInput(io.BytesIO):
    captured=None
    def close(self):
        if not self.closed:
            self.captured=self.getvalue()
        super().close()


class FakeProcess:
    def __init__(self, value=None, *, output=None, running=False):
        self.stdin=CaptureInput()
        self.stdout=io.BytesIO(output if output is not None else json.dumps(value).encode())
        self.returncode=None if running else 0
        self.killed=False
    def poll(self):
        return self.returncode
    def kill(self):
        self.killed=True
        self.returncode=-9
    def wait(self,timeout=None):
        return self.returncode


class MediaValidationTests(unittest.TestCase):
    def test_allowed_binary_formats_not_urls_or_playlists(self):
        cases=[
            (WAV,"wav"),(b"ID3"+b"x"*20,"mp3"),(b"\xff\xfb\x00","mp3"),
            (b"\xff\xf1\x00","aac"),(b"OggS"+"x".encode(),"ogg"),
            (b"fLaCfixture","flac"),(b"\x1a\x45\xdf\xa3fixture","webm/mkv"),
            ((16).to_bytes(4,"big")+b"ftyp"+b"x"*8,"mp4/m4a/mov"),
            (b"RIFF"+b"\x00"*4+b"AVI "+b"fixture","avi"),
        ]
        for raw,kind in cases:
            self.assertEqual(media._media_format(raw)[1],kind)
        for raw in (b"",b"https://example.invalid/audio.mp3",b"#EXTM3U\nfile:///secret",b"ffconcat version 1.0",b"PK\x03\x04",b"<html>",b"RIFF"+b"\x00"*4+b"WEBP",memoryview(WAV)):
            with self.assertRaises(media.MediaInvalid):
                media._media_format(raw)
        with patch.object(media,"MAX_MEDIA_BYTES",16):
            with self.assertRaises(media.MediaTooLarge):
                media._media_format(b"ID3"+b"x"*20)

    def test_image_signatures_and_locales(self):
        for raw,kind in ((PNG,"PNG"),(b"\xff\xd8\xffx","JPEG"),(b"RIFF"+b"\x00"*4+b"WEBP","WEBP"),(b"BM"+b"x"*12,"BMP")):
            self.assertEqual(media._image_format(raw),kind)
        for raw in (b"<svg><script/>",b"GIF89a",b"%PDF",b"file:///private"):
            with self.assertRaises(media.MediaInvalid):
                media._image_format(raw)
        self.assertEqual(media._locale("ru-RU"),"ru")
        self.assertEqual(media._locale("zh-TW"),"zh")
        self.assertEqual(media._locale("auto"),"auto")
        self.assertEqual(media._ocr_locale("en-US"),"en")
        for value in ("../../model","none","http://host",None):
            with self.assertRaises(media.MediaInvalid):
                media._locale(value)
        with self.assertRaises(media.MediaInvalid):
            media._ocr_locale("zh-CN")

    def test_transcript_source_actual_bytes_and_no_guessed_confidence(self):
        with patch.object(media,"_run_worker",return_value=RESULT) as worker:
            got=media.transcribe_media(WAV,"ru-RU")
            worker.assert_called_once_with("transcribe","ru",WAV,media.TRANSCRIBE_TIMEOUT_SECONDS)
            self.assertEqual(got["transcript"],"Пример\nЗапись")
            self.assertEqual(got["locale"],"ru-RU")
            self.assertEqual(got["engine"],"faster-whisper")
            self.assertEqual(got["format"],"wav")
            self.assertEqual(got["segments"],RESULT["segments"])
            self.assertNotIn("confidence",got)
            self.assertFalse(got["truncated"])
        silent=media._normalize_transcription({"language":"und","durationSeconds":1,"segments":[]},"auto")
        self.assertEqual(silent["transcript"],"")
        self.assertEqual(silent["segments"],[])
        for bad in (
            {**RESULT,"durationSeconds":601},
            {**RESULT,"language":"en"},
            {**RESULT,"segments":[{"start":0,"end":10,"text":"x"}]},
            {**RESULT,"segments":[{"start":1,"end":0,"text":"x"}]},
            {**RESULT,"segments":[{"start":0,"end":1,"text":"a\x00b"}]},
            {**RESULT,"segments":[{"start":True,"end":1,"text":"x"}]},
        ):
            with self.assertRaises(media.MediaError):
                media._normalize_transcription(bad,"ru")

    def test_ocr_groups_actual_boxes_and_uses_plain_text(self):
        boxes=[[(100,10),(140,10),(140,40),(100,40)],[(10,11),(90,11),(90,41),(10,41)],[(10,80),(180,80),(180,100),(10,100)]]
        grouped=media._group_ocr_lines(boxes,["test","Python","Сумма: 42"],[0.9,0.8,0.95])
        self.assertEqual([x["text"] for x in grouped],["Python test","Сумма: 42"])
        with patch.object(media,"_run_worker",return_value={"width":300,"height":120,"lines":grouped}) as worker:
            got=media.extract_image_text(PNG,"auto")
            self.assertEqual(got["text"],"Python test\nСумма: 42")
            self.assertEqual(got["engine"],"rapidocr")
            self.assertEqual(got["locale"],"auto")
            worker.assert_called_once_with("ocr","auto",PNG,media.OCR_TIMEOUT_SECONDS)
        for invalid in ({"width":6000,"height":6000,"lines":[]},{"width":20,"height":20,"lines":[{"text":"x","score":4}]}):
            with self.assertRaises(media.MediaError):
                media._normalize_ocr(invalid,"ru")


class WorkerBoundaryTests(unittest.TestCase):
    def ready(self):
        return patch.multiple(media,model_ready=lambda kind:True,_probe=lambda:{"transcription":True,"ocr":True},
                              _available_memory=lambda:8*1024**3)

    def test_status_not_fake_if_runtime_or_model_missing(self):
        with patch.object(media,"model_ready",return_value=False),patch.object(media,"_probe") as probe:
            info=media.media_status()
            self.assertFalse(info["transcription"]["available"])
            self.assertFalse(info["ocr"]["available"])
            self.assertEqual(info["transcription"]["reason"],"model_not_installed")
            self.assertIn("avi",info["transcription"]["formats"])
            self.assertIn("bmp",info["ocr"]["formats"])
            probe.assert_not_called()
        with patch.object(media,"model_ready",return_value=True),patch.object(media,"_probe",return_value={"transcription":False,"ocr":True}):
            info=media.media_status()
            self.assertFalse(info["transcription"]["available"])
            self.assertTrue(info["ocr"]["available"])

    def test_worker_stdin_only_timeout_output_and_no_shell(self):
        with self.ready():
            proc=FakeProcess({"ok":True,"result":RESULT})
            with patch.object(media.subprocess,"Popen",return_value=proc) as start:
                got=media._run_worker("transcribe","ru",WAV,1)
                self.assertEqual(got,RESULT)
                args,kwargs=start.call_args
                self.assertEqual(args[0][-3:],["--worker","transcribe","ru"])
                self.assertEqual(proc.stdin.captured,WAV)
                self.assertEqual(kwargs["stderr"],media.subprocess.DEVNULL)
                self.assertFalse(kwargs.get("shell",False))
                self.assertEqual(kwargs["env"]["HF_HUB_OFFLINE"],"1")
            with patch.object(media.subprocess,"Popen",return_value=FakeProcess(output=b"x"*(media.MAX_RESULT_BYTES+1))):
                with self.assertRaises(media.MediaError):
                    media._run_worker("transcribe","ru",WAV,1)
            proc=FakeProcess({"ok":True,"result":RESULT},running=True)
            with patch.object(media.subprocess,"Popen",return_value=proc),patch.object(media,"_resident_bytes",return_value=None):
                with self.assertRaises(media.MediaError):
                    media._run_worker("transcribe","ru",WAV,0.01)
            self.assertTrue(proc.killed)
            for code,cls in (("too_large",media.MediaTooLarge),("invalid",media.MediaInvalid),("unavailable",media.MediaUnavailable),("error",media.MediaError)):
                with patch.object(media.subprocess,"Popen",return_value=FakeProcess({"ok":False,"code":code})):
                    with self.assertRaises(cls):
                        media._run_worker("transcribe","ru",WAV,1)

    def test_busy_slot_and_available_memory_do_not_start_worker_or_kill_other_ai(self):
        with self.ready(),patch.object(media.subprocess,"Popen") as start:
            self.assertTrue(media._WORKER_SLOTS.acquire(blocking=False))
            try:
                with self.assertRaises(media.MediaBusy):
                    media._run_worker("transcribe","ru",WAV,1)
            finally: media._WORKER_SLOTS.release()
            with patch.object(media,"_available_memory",return_value=media.MIN_MEDIA_FREE_BYTES["transcription"]-1):
                with self.assertRaises(media.MediaBusy):
                    media._run_worker("transcribe","ru",WAV,1)
            with patch.object(media,"_available_memory",return_value=media.MIN_MEDIA_FREE_BYTES["ocr"]-1):
                with self.assertRaises(media.MediaBusy):
                    media._run_worker("ocr","ru",PNG,1)
            start.assert_not_called()
        self.assertTrue(media._WORKER_SLOTS.acquire(blocking=False))
        media._WORKER_SLOTS.release()
        with patch.object(media,"_available_memory",return_value=None):
            media._check_memory("transcription")
        with patch.object(media,"_available_memory",return_value=media.MIN_MEDIA_FREE_BYTES["ocr"]):
            media._check_memory("ocr")

    def test_memory_monitor_stops_only_its_worker(self):
        with self.ready():
            proc=FakeProcess({"ok":True,"result":RESULT},running=True)
            with patch.object(media.subprocess,"Popen",return_value=proc),patch.object(media,"_resident_bytes",return_value=media.MAX_MEDIA_WORKER_MEMORY+1):
                with self.assertRaises(media.MediaError):
                    media._run_worker("transcribe","ru",WAV,1)
            self.assertTrue(proc.killed)


class ModelVerificationTests(unittest.TestCase):
    def test_marker_digest_and_size_required_even_after_same_size_edit(self):
        body=b"model fixture"
        spec={"repository":"fixture","revision":"pinned","directory":"tiny","files":[
            {"name":"weight","bytes":len(body),"sha256":hashlib.sha256(body).hexdigest()}]}
        with tempfile.TemporaryDirectory() as tmp,patch.object(media,"MODEL_ROOT",Path(tmp)),patch.object(media,"read_manifest",return_value={"transcription":spec}):
            directory=Path(tmp)/"tiny"
            directory.mkdir()
            (directory/"weight").write_bytes(body)
            self.assertFalse(media.model_ready("transcription"))
            (directory/media.MODEL_MARKER).write_text(json.dumps(media.expected_marker("transcription")),encoding="utf-8")
            self.assertTrue(media.model_ready("transcription"))
            (directory/"weight").write_bytes(b"x"*len(body))
            self.assertFalse(media.model_ready("transcription"))

    def test_manifest_has_pinned_source_and_hashes_and_safe_download_hosts(self):
        manifest=media.read_manifest()
        for kind in ("transcription","ocr"):
            spec=manifest[kind]
            self.assertTrue(spec["revision"] and spec["license"])
            for item in spec["files"]:
                self.assertRegex(item["sha256"],r"^[a-f0-9]{64}$")
                self.assertGreater(item["bytes"],0)
                self.assertTrue(setup._safe_url(item["url"],item["url"]))
                for bad in ("http://example.invalid/a","https://example.invalid/a?sig=x","https://user@huggingface.co/a","https://huggingface.co.evil.example/a"):
                    self.assertFalse(setup._safe_url(bad,item["url"]))


if __name__=="__main__":
    unittest.main()
