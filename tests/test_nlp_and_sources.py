"""Offline-only regression coverage for NLP and bounded exam-source adapters."""
from __future__ import annotations

import io
import json
import os
from pathlib import Path
import socket
import sys
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, PropertyMock, patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"backend"))
import nlp_engine as nlp
import ege_parser as ege
from ege_criteria import CRITERIA_RUBRICS


class SourceGroundingTests(unittest.TestCase):
    def setUp(self):
        with patch.dict(os.environ,{"SPRIQ_ENABLE_LOCAL_TOXICITY":"false"}):
            self.engine=nlp.TransformersEngine()

    def test_exact_excerpts_offsets_and_deterministic_questions(self):
        source=(
            "Цель проекта — оценить расход воды.\n"
            "Метод: счётчик регистрирует поток каждые 15 секунд.\n"
            "Ограничение: эксперимент длился только два дня.\n"
            "Система состоит из датчика и журнала событий.\n"
            "В итоге измерили 12 литров.\n"
            "Пользователь выбирает режим в панели.\n"
            "Последняя проверка не проводилась."
        )
        with patch.object(self.engine,"_ensure_gen_pipeline",side_effect=AssertionError("must not load")):
            result=self.engine.generate_defense_questions("Отчёт",source,"diploma",5)
            self.assertEqual(result,self.engine.generate_defense_questions("Отчёт",source,"diploma",5))
        self.assertEqual(result["engine"],"local-nlp")
        self.assertEqual(len(result["questions"]),5)
        self.assertTrue(result["sourceSufficient"])
        self.assertEqual(len({q["sourceExcerpt"] for q in result["questions"]}),5)
        self.assertGreaterEqual(len({q["category"] for q in result["questions"]}),3)
        for q in result["questions"]:
            self.assertEqual(source[q["sourceStart"]:q["sourceEnd"]],q["sourceExcerpt"])
            self.assertIn(q["sourceExcerpt"],q["referenceAnswer"])
            self.assertIn("Строка",q["sourceLocation"])

    def test_short_source_and_title_only_never_fabricate_facts(self):
        result=self.engine.generate_defense_questions("Отчёт","Кошки спят.",max_questions=5)
        self.assertFalse(result["sourceSufficient"])
        self.assertEqual(len(result["questions"]),1)
        self.assertIn("Кошки спят.",result["questions"][0]["referenceAnswer"])
        self.assertNotIn("архитектур",json.dumps(result,ensure_ascii=False).lower())
        title=self.engine.generate_defense_questions("Работа по биологии"," \n\t ",max_questions=2)
        self.assertFalse(title["sourceSufficient"])
        self.assertEqual(title["questions"][0]["sourceExcerpt"],"Работа по биологии")
        self.assertIn("содержание и результаты неизвестны",title["questions"][0]["referenceAnswer"])

    def test_long_lines_bounded_and_repeat_passages_not_duplicated(self):
        source=("абзац "+("текст "*150)+"\n")*6
        result=self.engine.generate_defense_questions("Материал",source,max_questions=8)
        excerpts=[q["sourceExcerpt"] for q in result["questions"]]
        self.assertEqual(len(excerpts),len(set(excerpts)))
        self.assertTrue(all(0<len(excerpt)<=nlp.MAX_EXCERPT_CHARS for excerpt in excerpts))
        self.assertLessEqual(len(excerpts),8)

    def test_health_is_metadata_only_legacy_generation_ignored(self):
        with patch.dict(os.environ,{"SPRIQ_ENABLE_TRANSFORMERS":"true","SPRIQ_ENABLE_LOCAL_TOXICITY":"false","HF_GEN_MODEL":"unexpected-provider"}):
            engine=nlp.TransformersEngine()
        with patch.object(engine,"_ensure_tox_pipeline",side_effect=AssertionError("health cannot load weights")),patch.object(nlp.importlib.util,"find_spec",return_value=None):
            status=engine.status()
        self.assertEqual(status["engine"],"local-nlp")
        self.assertFalse(status["genLoaded"]);self.assertFalse(status["transformersInstalled"])
        self.assertFalse(status["transformersEnabled"]);self.assertEqual(status["toxicityReason"],"disabled")
        self.assertIsNone(engine._ensure_gen_pipeline())
        self.assertNotIn("unexpected-provider",json.dumps(status))

    def test_no_toxicity_inference_from_words_or_arbitrary_school(self):
        with patch.object(self.engine,"_ensure_tox_pipeline",return_value=None):
            result=self.engine.analyze_philosophy("Тезис","Цитата содержит слова ненавижу и дурак.")
        self.assertTrue(result["safe"])
        self.assertFalse(result["toxicityAssessed"])
        self.assertIsNone(result["toxicityScore"])
        self.assertEqual(result["school"],"Недостаточно данных")
        self.assertIn("не оценивалась",result["comment"])
        with patch.object(self.engine,"_classify_toxicity",return_value=.91):
            flagged=self.engine.analyze_philosophy("Тезис","Пример.")
        self.assertTrue(flagged["toxicityAssessed"])
        self.assertFalse(flagged["safe"])
        self.assertIn("может ошибаться",flagged["comment"])

    def test_classifier_explicit_local_safetensors_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory=Path(tmp)/"weights";directory.mkdir()
            (directory/"config.json").write_text("{}",encoding="utf-8")
            (directory/"model.safetensors").write_bytes(b"fixture-not-real-weights")
            tokenizer=Mock();model=Mock()
            model.config.id2label={i:label for i,label in enumerate(["non-toxic","insult","obscenity","threat","dangerous"])}
            loader_t=Mock();loader_t.from_pretrained.return_value=tokenizer
            loader_m=Mock();loader_m.from_pretrained.return_value=model
            fake=SimpleNamespace(AutoTokenizer=loader_t,AutoModelForSequenceClassification=loader_m)
            with patch.dict(os.environ,{"SPRIQ_ENABLE_LOCAL_TOXICITY":"true","SPRIQ_LOCAL_TOXICITY_DIR":str(directory)}),patch.object(nlp.TransformersEngine,"transformers_available",new_callable=PropertyMock,return_value=True),patch.dict(sys.modules,{"transformers":fake}):
                engine=nlp.TransformersEngine()
                self.assertFalse(engine.status()["toxicityLoaded"])
                loader_t.from_pretrained.assert_not_called()
                self.assertIsNotNone(engine._ensure_tox_pipeline())
                self.assertTrue(engine.status()["toxicityLoaded"])
                loader_t.from_pretrained.assert_called_once_with(str(directory.resolve()),local_files_only=True,trust_remote_code=False)
                loader_m.from_pretrained.assert_called_once_with(str(directory.resolve()),local_files_only=True,trust_remote_code=False,use_safetensors=True)
                self.assertNotIn(str(directory),json.dumps(engine.status()))
            with patch.dict(os.environ,{"SPRIQ_ENABLE_LOCAL_TOXICITY":"true","SPRIQ_LOCAL_TOXICITY_DIR":"https://untrusted.invalid/model"}),patch.object(nlp.TransformersEngine,"transformers_available",new_callable=PropertyMock,return_value=True):
                self.assertIsNone(nlp.TransformersEngine()._ensure_tox_pipeline())

    def test_rubric_only_exact_points_and_manual_criteria(self):
        with patch.object(self.engine,"_ensure_gen_pipeline",side_effect=AssertionError("exam cannot load generator")),patch.object(self.engine,"_ensure_tox_pipeline",side_effect=AssertionError("exam cannot load classifier")):
            result=self.engine.evaluate_ege_extended("math_prof","Synthetic","math_part2",CRITERIA_RUBRICS["math_part2"],"x=12.5. Это решение.", "12,5","12.5")
            empty=self.engine.evaluate_ege_extended("english","Synthetic","english_essay_38",CRITERIA_RUBRICS["english_essay_38"],"")
            mismatch=self.engine.evaluate_ege_extended("math_prof","Synthetic","math_part2",CRITERIA_RUBRICS["math_part2"],"","99","12")
        self.assertTrue(result["numericMatch"]);self.assertEqual(result["totalScore"],1)
        self.assertEqual(result["assessedMaxScore"],1);self.assertEqual(result["maxScore"],3)
        self.assertTrue(result["requiresReview"]);self.assertTrue(result["estimated"])
        self.assertEqual([x["assessment"] for x in result["criteria"]],["manual","manual","exact"])
        self.assertEqual(empty["totalScore"],0);self.assertEqual(empty["assessedMaxScore"],0)
        self.assertTrue(empty["requiresReview"])
        self.assertFalse(mismatch["numericMatch"]);self.assertEqual(mismatch["totalScore"],0)
        self.assertIn("не является экзаменационной оценкой",result["summary"])


class MockResponse:
    def __init__(self,body:bytes,headers=None):
        self.body=io.BytesIO(body);self.headers=headers or {}
    def getheader(self,name,default=None):return self.headers.get(name,default)
    def read1(self,count):return self.body.read(count)


class BoundedSourceTests(unittest.TestCase):
    def test_exact_initial_allowlist_and_safe_destination(self):
        host="kompege.ru"
        self.assertTrue(ege._allowed_target(ege.KOMPEGE_URL,host))
        self.assertTrue(ege._allowed_target("https://kompege.ru/redirect?id=1",host))
        for url in (
            "http://kompege.ru/", "https://127.0.0.1/", "https://[::1]/",
            "https://169.254.169.254/", "https://kompege.ru.evil.invalid/",
            "https://kompege.ru@evil.invalid/", "https://u@kompege.ru/",
            "https://kompege.ru:444/", "https://kompege.ru/#fragment",
            "https://rus-ege.sdamgia.ru/", "https://kompege.ru/\\foo",
            "https://kompege.ru/\nheader:value",
        ):
            self.assertFalse(ege._allowed_target(url,host),url)
        with patch.object(ege,"_download") as download:
            with self.assertRaises(ege.SourceFetchError):ege._fetch_url("https://kompege.ru/other-route")
            download.assert_not_called()

    def test_local_and_mixed_dns_rejected_before_connection(self):
        for addr in ("127.0.0.1","10.0.0.2","192.168.0.1","169.254.169.254","::1","fc00::1","::ffff:127.0.0.1","224.1.1.1","0.0.0.0"):
            self.assertFalse(ege._public_ip(addr),addr)
        self.assertTrue(ege._public_ip("93.184.216.34"))
        addresses=[(socket.AF_INET,socket.SOCK_STREAM,6,"",("93.184.216.34",443)),(socket.AF_INET,socket.SOCK_STREAM,6,"",("127.0.0.1",443))]
        with patch.object(ege.socket,"getaddrinfo",return_value=addresses),patch.object(ege.socket,"socket") as connect:
            with self.assertRaises(ege.SourceFetchError):ege._connect_public("kompege.ru",ege._Deadline())
            connect.assert_not_called()

    def test_redirect_same_host_only_and_bounded(self):
        for target in ("https://rus-ege.sdamgia.ru/","http://kompege.ru/","https://127.0.0.1/"):
            with patch.object(ege,"_request_once",return_value=(target,None)) as request:
                with self.assertRaises(ege.SourceFetchError):ege._download(ege.KOMPEGE_URL,ege._Deadline())
                self.assertEqual(request.call_count,1)
        with patch.object(ege,"_request_once",side_effect=[("https://kompege.ru/r1",None),(None,"ok")]) as request:
            self.assertEqual(ege._download(ege.KOMPEGE_URL,ege._Deadline()),"ok")
            self.assertEqual(request.call_count,2)
        with patch.object(ege,"_request_once",return_value=("https://kompege.ru/r1",None)) as request:
            with self.assertRaises(ege.SourceFetchError):ege._download(ege.KOMPEGE_URL,ege._Deadline())
            self.assertEqual(request.call_count,ege.MAX_REDIRECTS+1)

    def test_body_bounds_even_without_content_length(self):
        with patch.object(ege,"MAX_RESPONSE_BYTES",32):
            self.assertEqual(ege._read_body(MockResponse(b"ok",{"Content-Length":"2","Content-Type":"text/plain"}),ege._Deadline()),"ok")
            for body,headers in (
                (b"x"*33,{}),(b"x",{"Content-Length":"33"}),
                (b"x",{"Content-Length":"2"}),(b"x",{"Content-Length":"-1"}),
                (b"x",{"Content-Encoding":"gzip"}),(b"x",{"Content-Type":"image/png"}),
            ):
                with self.assertRaises(ege.SourceFetchError):ege._read_body(MockResponse(body,headers),ege._Deadline())

    def test_hard_wall_clock_bound_when_worker_stalls(self):
        release=threading.Event()
        stopped=threading.Event()
        def stall(url,deadline):
            try:release.wait(.5);return "late"
            finally:stopped.set()
        try:
            with patch.object(ege,"REQUEST_TIMEOUT",.05),patch.object(ege,"_download",side_effect=stall):
                start=time.monotonic()
                with self.assertRaises(TimeoutError):ege._fetch_url(ege.KOMPEGE_URL)
                self.assertLess(time.monotonic()-start,.35)
        finally:
            release.set();self.assertTrue(stopped.wait(1))

    def test_challenge_and_denied_access_not_retried_or_imported(self):
        for url_response in (SourceBlockedErrorFixture(), "<html>verify you are human CAPTCHA</html>"):
            with patch.object(ege,"_fetch_url",side_effect=url_response if isinstance(url_response,Exception) else None,return_value=url_response) as fetch,patch.object(ege,"upsert_tasks") as insert:
                report=ege._try_parse_kompege()
                self.assertEqual(report["status"],"blocked");self.assertEqual(report["added"],0)
                insert.assert_not_called();self.assertEqual(fetch.call_count,1)

    def test_import_only_valid_complete_records_and_no_real_db(self):
        valid={"number":1,"taskId":123,"text":"<p>Вычислите значение выражения 7 + 4.</p>","key":"11"}
        records={"year":2026,"tasks":[valid,valid,{"number":True,"taskId":5,"text":"Bad task", "key":"1"},42,{"number":2,"taskId":456,"text":"См. рисунок <img src='http://x'>","key":"1"},{"number":3,"taskId":789,"text":"x"*1500,"key":"1"},{"number":4,"taskId":"../escape","text":"Вычислите сумму 2 + 2.","key":"4"}]}
        parsed=ege._parse_kompege_records(records)
        self.assertEqual(len(parsed),1)
        row=parsed[0]
        self.assertEqual(row["id"],"kompege_123")
        self.assertEqual(row["year"],2026)
        self.assertEqual(row["prompt"],"Вычислите значение выражения 7 + 4.")
        self.assertEqual(row["source_url"],ege.KOMPEGE_URL)
        self.assertEqual(row["numeric_answer"],"11")
        self.assertIn("решение не предоставлено",row["solution_text"])
        self.assertEqual(ege._parse_kompege_records({"tasks":[valid]})[0]["year"],0)
        with patch.object(ege,"_fetch_url",return_value=json.dumps(records,ensure_ascii=False)),patch.object(ege,"upsert_tasks",return_value=1) as insert:
            report=ege._try_parse_kompege()
            self.assertEqual(report["added"],1);self.assertEqual(report["recordsFound"],1)
            insert.assert_called_once_with(parsed)

    def test_sdamgia_links_reference_only_and_unknown_subject(self):
        with patch.object(ege,"_fetch_url",return_value='<a href="test?id=123">вариант</a>') as fetch,patch.object(ege,"upsert_tasks") as insert:
            result=ege.sync_subject_sources("russian")
            self.assertTrue(result["ok"]);self.assertEqual(result["totalAdded"],0)
            self.assertEqual(result["reports"][0]["variantsFound"],["https://rus-ege.sdamgia.ru/test?id=123"])
            self.assertTrue(all(row["status"]=="reference" for row in result["reports"][1:]))
            self.assertFalse(ege.sync_subject_sources("https://evil.invalid")["ok"])
            fetch.assert_called_once();insert.assert_not_called()


def SourceBlockedErrorFixture():
    return ege.SourceBlockedError("synthetic blocked source")


if __name__=="__main__":unittest.main()
