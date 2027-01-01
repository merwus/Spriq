"""Isolated educational AI contract tests. No real model, user data or network."""
from __future__ import annotations

import json
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import study_ai as ai


SOURCE = "Клетка содержит ядро.\nМитохондрии синтезируют АТФ.\nМембрана регулирует транспорт веществ."
NOTE = {"s": [1, 2],
        "c": {"2": "Что синтезируют митохондрии?", "3": "Что регулирует мембрана?"}}
DEFENSE = {"q": {"1": "Что содержит клетка?", "2": "Что синтезируют митохондрии?"}}
VACANCY = "Для анализа данных применяют Python и SQL.\nОтчёты формируются в Excel."
INTERVIEW = {"s": ["Python", "SQL", "Excel"],
             "q": [[1, "Что применяют для анализа данных?"], [2, "Где формируются отчёты?"]]}


def status(available=True, busy=False, model="Qwen3.5-4B-Q4_K_M"):
    return {"engine": "llama.cpp", "busy": busy, "profiles": {"quality": {"available": available, "model": model}}}


class StudyAITests(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.closed = 0
        self.result = NOTE
        self.status = status()
        self.status_patch = patch.object(ai.local_ai, "local_ai_status", side_effect=lambda: self.status)
        self.stream_patch = patch.object(ai.local_ai, "stream_chat", side_effect=self.stream)
        self.status_patch.start()
        self.stream_patch.start()
        self.addCleanup(self.status_patch.stop)
        self.addCleanup(self.stream_patch.stop)

    def stream(self, messages, **kwargs):
        self.calls.append((messages, kwargs))
        value = self.result if isinstance(self.result, str) else json.dumps(self.result, ensure_ascii=False)
        try:
            for index in range(0, len(value), 9):
                yield value[index:index+9]
        finally:
            self.closed += 1

    def test_note_model_authors_questions_but_answers_are_exact_source(self):
        result = ai.summarize_note("Биология", SOURCE, "qa", "Повторить термины")
        self.assertIsNotNone(result)
        self.assertEqual(result["engine"], "local-ai")
        self.assertEqual(result["model"], "Qwen3.5-4B-Q4_K_M")
        self.assertEqual(result["coverage"], "selected-source-excerpts")
        self.assertIn("Клетка содержит ядро.", result["markdown"])
        self.assertIn("Самопроверка", result["markdown"])
        self.assertEqual(result["cards"][0]["back"], "Митохондрии синтезируют АТФ.")
        self.assertEqual(result["cards"][1]["back"], "Мембрана регулирует транспорт веществ.")
        for item in result["grounding"]:
            self.assertEqual(SOURCE[item["start"]:item["end"]], item["excerpt"])
        messages, options = self.calls[0]
        self.assertEqual(options["profile"], "quality")
        self.assertLessEqual(options["max_tokens"], 256)
        self.assertLessEqual(options["temperature"], .2)
        self.assertIs(options["json_mode"],True)
        self.assertIsInstance(options["cancel_event"], threading.Event)
        data = json.loads(messages[-1]["content"])
        self.assertEqual(data["preference"], "Повторить термины")
        self.assertEqual(data["source"], [[1, "Клетка содержит ядро."], [2, "Митохондрии синтезируют АТФ."], [3, "Мембрана регулирует транспорт веществ."]])
        self.assertEqual(self.closed, 1)

    def test_defense_has_exact_source_reference_and_no_fake_grade(self):
        self.result = DEFENSE
        result = ai.suggest_defense_questions("Лабораторная", SOURCE, "diploma", 8)
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["question"], "Что содержит клетка?")
        for item in result:
            evidence = item["evidence"]
            self.assertEqual(item["referenceAnswer"], SOURCE[evidence["start"]:evidence["end"]])
            self.assertIn("Строка", item["sourceLocation"])
            self.assertNotIn("score", item)
            self.assertEqual(item["engine"], "local-ai")

    def test_individually_invalid_question_is_not_returned_when_others_are_grounded(self):
        self.result = {"q":{"1":"Что содержит клетка?","2":"Что синтезируют митохондрии?","3":"Как мембрана регулирует ДНК в 2027 году?"}}
        result = ai.suggest_defense_questions("Лабораторная",SOURCE,"strict",3)
        self.assertEqual(len(result),2)
        self.assertTrue(all("2027" not in q["question"] for q in result))
        self.result = {"s":[1,2],"c":{"1":"Что содержит клетка?","2":"Какова масса митохондрии 42 грамма?"}}
        note = ai.summarize_note("Биология",SOURCE)
        self.assertEqual(len(note["cards"]),1)
        self.assertEqual(note["cards"][0]["back"],"Клетка содержит ядро.")

    def test_real_model_synthetic_candidate_formats_and_lexical_variants(self):
        # Actual Qwen synthetic smoke candidates, never user material.
        source = "Python хранит упорядоченные элементы в списках. Списки изменяемы. Метод append добавляет элемент в конец списка."
        self.result = {"s":[1,2,3],"c":{"1":"Какое свойство у списков в Python?","2":"Можно ли изменять список после создания?","3":"Как добавить элемент в конец списка?"}}
        note = ai.summarize_note("Списки",source)
        self.assertIsNotNone(note)
        self.assertGreaterEqual(len(note["cards"]),2)
        for card in note["cards"]:
            self.assertIn(card["back"],source)
        source = "Цель работы — измерение температуры воды. Термометр измерял температуру каждые 5 минут. Через 20 минут вода нагрелась до 60 градусов."
        self.result = {"q":{"1":"Какова цель данной лабораторной работы?","2":"С какой периодичностью проводились измерения температуры?","3":"Какая температура воды была достигнута через 20 минут?"}}
        defense = ai.suggest_defense_questions("Лабораторная работа",source,"strict",3)
        self.assertGreaterEqual(len(defense),2)
        self.assertTrue(all(item["referenceAnswer"] in source for item in defense))
        self.result = {"q":{"1":"Какова цель данной лабораторной работы?","2":"Как часто измерялась температура воды?"}}
        adjacent = ai.suggest_defense_questions("Лабораторная работа",source,"strict",3)
        self.assertEqual(len(adjacent),2)
        evidence = adjacent[1]["evidence"]
        self.assertEqual(evidence["excerpt"],source[evidence["start"]:evidence["end"]])
        self.assertIn("температуры воды",evidence["excerpt"])
        self.assertIn("каждые 5 минут",evidence["excerpt"])

    def test_interview_only_exact_mentioned_skills_and_recommended_questions(self):
        self.result = INTERVIEW
        result = ai.suggest_interview("Аналитик", VACANCY)
        self.assertEqual(result["skills"], ["Python", "SQL", "Excel"])
        self.assertEqual(len(result["checklist"]), 2)
        self.assertTrue(all("возможный вопрос" in row for row in result["checklist"]))
        self.assertNotIn("seniority", result)
        for item in result["skillEvidence"]:
            self.assertIn(item["skill"], VACANCY[item["start"]:item["end"]])
        self.result = {"s": ["Docker"], "q": INTERVIEW["q"]}
        self.assertIsNone(ai.suggest_interview("Аналитик", VACANCY))
        self.result = {"s": ["Python"], "q": [[1, "Какой опыт работы с Kubernetes?"]]}
        self.assertIsNone(ai.suggest_interview("Аналитик", VACANCY))

    def _roadmap_fixture(self):
        return [
            {"id":"python:syntax", "title":"Python", "focus":"Списки и функции Python", "courses":["Функции", "Списки Python"], "questions":["Что применяют для анализа данных?", "Как используется список?"]},
            {"id":"sql:joins", "title":"SQL", "focus":"SQL для анализа данных", "courses":["SQL и JOIN", "Оконные функции"], "questions":["Как применяют SQL?", "Какие есть JOIN?"]},
            {"id":"reporting", "title":"Excel", "focus":"Отчёты и таблицы Excel", "courses":["Основы отчётов в Excel"], "questions":[]},
        ]

    def test_roadmap_qwen_priorities_map_to_actual_catalog_indices_and_exact_evidence(self):
        self.result = {"r":[[2,1,1,1],[3,2,1,0],[1,1,2,2]],"s":["SQL","Excel"],"q":[[1,"Что применяют для анализа данных?"]]}
        fixture = self._roadmap_fixture()
        original = json.dumps(fixture, ensure_ascii=False)
        result = ai.suggest_interview_roadmap("Аналитик", VACANCY, fixture)
        self.assertIsNotNone(result)
        self.assertEqual(len(self.calls),1)
        self.assertEqual(result["model"],"Qwen3.5-4B-Q4_K_M")
        self.assertEqual(result["coverage"],"full")
        self.assertEqual([(r["stageId"],r["courseIndex"],r["questionIndex"]) for r in result["roadmap"]],[("sql:joins",1,1),("reporting",1,0),("python:syntax",2,2)])
        for row in result["roadmap"]+result["skillEvidence"]+result["questions"]:
            self.assertEqual(row["excerpt"],VACANCY[row["start"]:row["end"]])
        self.assertEqual(json.dumps(fixture,ensure_ascii=False),original)
        self.assertNotIn("score",result)
        self.assertTrue(self.calls[0][1]["json_mode"])
        self.assertLessEqual(self.calls[0][1]["max_tokens"],ai.MAX_TOKENS)

    def test_roadmap_compact_numeric_selection_resolves_verified_catalog_and_source(self):
        fixture = self._roadmap_fixture()
        self.result = {"r":[2,1,3]}
        result = ai.suggest_interview_roadmap("Аналитик", VACANCY, fixture)
        self.assertIsNotNone(result)
        self.assertEqual([x["stageId"] for x in result["roadmap"]],["sql:joins","python:syntax","reporting"])
        for row in result["roadmap"]:
            self.assertEqual(row["excerpt"],VACANCY[row["start"]:row["end"]])
        self.assertLessEqual(self.calls[-1][1]["max_tokens"],112)
        for invalid in ({"r":[1,1]}, {"r":[99]}, {"r":["SQL"]}):
            self.result=invalid
            self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,fixture))

    def test_roadmap_rich_model_response_extracts_focus_and_respects_optional_requirement(self):
        fixture = self._roadmap_fixture()
        vacancy = "Python для анализа данных.\nSQL желателен, но необязателен."
        packet,parts,_ = ai._roadmap_packet("Data Analyst",vacancy,fixture,ai._roadmap_spans(vacancy))
        python_id=next(x.id for x in parts if "Python" in x.text)
        optional_id=next(x.id for x in parts if "SQL" in x.text)
        self.result={"r":[[1,python_id,1,1],[2,optional_id,1,1]],"f":[[python_id,2],[optional_id,1],[99,3]]}
        result=ai.suggest_interview_roadmap("Data Analyst",vacancy,fixture)
        self.assertIsNotNone(result)
        self.assertEqual(result["method"],"evidence-linked")
        self.assertEqual([x["kind"] for x in result["focuses"]],["practice","optional"])
        self.assertEqual(len(result["roadmap"]),2)
        for item in result["focuses"]:
            self.assertEqual(item["excerpt"],vacancy[item["start"]:item["end"]])
        body=json.loads(self.calls[-1][0][-1]["content"])
        self.assertIn("source",body)
        self.assertIn("stages",body)
        self.assertEqual(body["source"],packet["source"])
        self.assertEqual(body["stages"],packet["stages"])
        self.assertEqual(len(self.calls),1)

    def test_roadmap_rejects_forged_ids_sources_indices_duplicates_and_unknown_keys(self):
        fixture = self._roadmap_fixture()
        for rows in ([[0,1,1,1]],[[4,1,1,1]],[[1,99,1,1]],[[1,1,3,1]],[[3,2,1,1]],[[1,1,-1,0]],[[1,1,True,0]],[[1,1,1,0],[1,2,1,0]],[["sql:joins",1,1,1]],[[1,1,1,1,"new course"]]):
            with self.subTest(rows=rows):
                self.result={"r":rows}
                self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,fixture))
        self.result={"r":[[1,2,1,1]]}  # Excel evidence is unrelated to Python stage
        self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,fixture))
        self.result={"r":[[1,1,1,1],[1,2,1,1]]}  # duplicate schema still rejected
        self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,fixture))
        self.result={"r":[[1,1,1,1]],"urls":["https://example.invalid"]}
        self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,fixture))
        self.result={"r":[[1,1,1,1]],"s":["Docker"],"q":[[1,"Как использовать Kubernetes?"]]}
        result=ai.suggest_interview_roadmap("Аналитик",VACANCY,fixture)
        self.assertEqual(result["skills"],[])
        self.assertEqual(result["questions"],[])
        count=len(self.calls)
        self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,fixture+[fixture[0]]))
        self.assertEqual(len(self.calls),count)

    def test_roadmap_long_input_selects_tail_requirements_exactly_and_bounds_prompt(self):
        fixture=self._roadmap_fixture()
        source="🌎 О компании. "+("Текст объявления об организации и льготах. "*470)+"\nТребуется SQL для анализа данных и Python.\nОтчёты формируются в Excel."
        self.assertLess(len(source),25000)
        packet,parts,complete=ai._roadmap_packet("Аналитик",source,fixture,ai._roadmap_spans(source))
        self.assertFalse(complete)
        sql=next(p for p in parts if "SQL для анализа" in p.text)
        self.assertGreater(sql.start,15000)
        self.result={"r":[[2,sql.id,1,1]]}
        result=ai.suggest_interview_roadmap("Аналитик",source,fixture)
        self.assertEqual(result["coverage"],"selected-source-excerpts")
        self.assertEqual(result["roadmap"][0]["excerpt"],source[sql.start:sql.end])
        self.assertLessEqual(len(self.calls[-1][0][-1]["content"]),ai.MAX_MESSAGE_CHARS)
        self.assertLessEqual(len(self.calls[-1][0][-1]["content"].encode("utf-8")),ai.MAX_MESSAGE_BYTES)
        span=ai._roadmap_spans("X"*24000+" Python")[-1]
        self.assertTrue(span.text.endswith("Python"))
        self.assertLessEqual(len(span.text),230)
        self.assertIsNone(ai.suggest_interview_roadmap("Аналитик","X"*25001,fixture))

    def test_roadmap_catalog_packing_covers_every_stage_and_rejects_unoffered_index(self):
        fixture=[{"id":f"stage{i}","title":f"Python этап {i} "+"Технологии "*12,"focus":"Обучение программированию "*7,"courses":[f"Курс {j} " +"Учебный материал "*12 for j in range(8)],"questions":[f"Вопрос {j} "+"Практическое задание "*8 for j in range(8)]} for i in range(9)]
        data,parts,_=ai._roadmap_packet("Аналитик",VACANCY,fixture,ai._roadmap_spans(VACANCY))
        self.assertEqual(len(data["stages"]),9)
        self.assertTrue(all(row[3] and row[4] for row in data["stages"]))
        self.assertLessEqual(ai._roadmap_size(data),ai.MAX_MESSAGE_CHARS)
        self.assertLess(sum(len(row[3])+len(row[4]) for row in data["stages"]),144)
        absent=next(i for i in range(1,9) if i not in {x[0] for x in data["stages"][-1][3]})
        self.result={"r":[[9,parts[0].id,absent,0]]}
        self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,fixture))

    def test_roadmap_longer_skill_path_preserves_all_stage_titles_and_source_offsets(self):
        fixture=[{**self._roadmap_fixture()[0],"id":f"stage{i}","title":f"Python этап {i}"} for i in range(12)]
        vacancy="Python для обработки. SQL для отчёта; Python для проверки."
        spans=ai._roadmap_spans(vacancy)
        self.assertEqual(len(spans),3)
        self.assertTrue(all(vacancy[p.start:p.end]==p.text for p in spans))
        parsed=ai._roadmap_candidates(fixture)
        self.assertEqual(len(parsed),12)
        data,parts,_=ai._roadmap_packet("Data Analyst",vacancy,parsed,spans)
        self.assertEqual(len(data["stages"]),12)
        self.assertTrue(all(row[1] for row in data["stages"]))
        self.result={"r":[12]}
        result=ai.suggest_interview_roadmap("Data Analyst",vacancy,fixture)
        self.assertEqual(result["roadmap"][0]["stageId"],"stage11")
        self.assertIsNone(ai._roadmap_candidates(fixture+[{**fixture[0],"id":"excess"}]))

    def test_roadmap_unavailable_never_calls_model_or_fabricates_result(self):
        self.status=status(available=False)
        self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,self._roadmap_fixture()))
        self.status=status(busy=True)
        self.assertIsNone(ai.suggest_interview_roadmap("Аналитик",VACANCY,self._roadmap_fixture()))
        self.assertEqual(self.calls,[])

    def test_mentor_only_bounded_question_not_code_or_mutation(self):
        self.result = {"q": "Какие поля заметки нужно хранить в SQLite?"}
        spec = {"problem": "Менеджер заметок", "dataStorage": "SQLite", "fileBlueprints": [{"secret": "DO NOT TRANSMIT"}]}
        before = json.dumps(spec, ensure_ascii=False)
        answer = ai.coach_project("python", "Заметки", spec, "Хочу хранить заметки")
        self.assertEqual(answer, self.result["q"])
        self.assertEqual(before, json.dumps(spec, ensure_ascii=False))
        messages, options = self.calls[-1]
        self.assertLessEqual(options["max_tokens"], 96)
        self.assertNotIn("DO NOT TRANSMIT", messages[-1]["content"])
        for bad in ({"q": "Запусти curl https://example.test?"}, {"q": "Я создал код заметки. Что дальше?"},
                    {"q": "def save_note(): return 1?"}, {"q": "Как обстоят дела?"}, {"q": "Сделайте заметки."}):
            self.result = bad
            self.assertIsNone(ai.coach_project("python", "Заметки", spec, "Хочу хранить заметки"), bad)

    def test_conceptual_code_feedback_never_receives_reference_or_claims_execution(self):
        self.result = {"h":"Проверьте, как список меняется при добавлении элементов и что происходит с пустым списком.",
                       "q":"Что должно произойти при пустом списке?"}
        result = ai.explain_code("python","Списки","Добавьте элемент в список.","items = []","Как обработать пустой список?")
        self.assertIn("Проверьте",result)
        self.assertIn("Что должно",result)
        packet=json.loads(self.calls[-1][0][-1]["content"])
        self.assertEqual(set(packet),{"language","topic","task","learnerCode","question"})
        self.assertEqual(packet["learnerCode"],"items = []")
        self.assertNotIn("reference",packet)
        self.assertLessEqual(self.calls[-1][1]["max_tokens"],144)
        for bad in ({"h":"Используйте items.append(1) чтобы добавить элемент.","q":"Что произойдёт со списком?"},
                    {"h":"Я проверил код, тесты прошли успешно.","q":"Что произойдёт со списком?"},
                    {"h":"Готовый код лежит на https://example.test.","q":"Что произойдёт со списком?"},
                    {"h":"Проверьте список.","q":"Каков результат?" ,"score":100}):
            self.result = bad
            self.assertIsNone(ai.explain_code("python","Списки","Добавьте элемент в список.","items = []"), bad)
        previous=len(self.calls)
        self.assertIsNone(ai.explain_code("python","Списки","Добавьте элемент в список.","x"*1801))
        self.assertEqual(len(self.calls),previous)

    def test_isolated_mentor_mechanism_without_arguments_is_a_conceptual_hint(self):
        self.result = {"h":"Для проверки пустого списка обратите внимание на механизм `len()`, который сообщает число элементов.",
                       "q":"Как вы определите, что список пуст?"}
        result=ai.explain_code("python","Списки","Посчитать сумму элементов списка.","values = [1, 2, 3]","Как проверить пустой список?")
        self.assertIn("len()",result)
        self.assertNotIn("`",result)
        # Actual synthetic model response: a rhetorical edge-case question is useful, not code.
        self.result={"h":"Проверьте поведение вашего кода при пустом списке и списке с одним элементом. Что должно быть результатом в этих краевых случаях?", "q":"Какое значение должен вернуть ваш код для списка, содержащего только один элемент?"}
        self.assertIsNotNone(ai.explain_code("python","Списки","Посчитать сумму элементов списка.","values = [1, 2, 3]","Как проверить пустой список?"))
        for bad in ({"h":"Проверьте len(values), сравнив результат.","q":"Как проверить список?"},
                    {"h":"Решение: присвойте результат переменной.","q":"Что происходит со списком?"},
                    {"h":"Сначала сложите элементы, затем верните сумму.","q":"Что происходит со списком?"}):
            self.result=bad
            self.assertIsNone(ai.explain_code("python","Списки","Посчитать сумму элементов списка.","values = [1, 2, 3]","Как проверить пустой список?"),bad)

    def test_single_grounded_defense_question_is_useful_and_only_malformed_json_retries(self):
        self.result={"q":{"1":"Что содержит клетка?","2":"Какой результат ДНК в 2027 году?"}}
        result=ai.suggest_defense_questions("Лабораторная",SOURCE,"strict",3)
        self.assertEqual(len(result),1)
        self.assertEqual(len(self.calls),1)
        attempts=[]
        def malformed_then_valid(messages,**kwargs):
            attempts.append(kwargs)
            yield "{" if len(attempts)==1 else json.dumps(DEFENSE,ensure_ascii=False)
        with patch.object(ai.local_ai,"stream_chat",side_effect=malformed_then_valid):
            result=ai.suggest_defense_questions("Лабораторная",SOURCE,"strict",3)
        self.assertEqual(len(result),2)
        self.assertEqual(len(attempts),2)
        self.assertLessEqual(attempts[1]["max_tokens"],128)
        self.assertIs(attempts[0]["cancel_event"],attempts[1]["cancel_event"])
        calls=[]
        def unavailable(*args,**kwargs):
            calls.append(1)
            raise RuntimeError("model unavailable")
        with patch.object(ai.local_ai,"stream_chat",side_effect=unavailable):
            self.assertIsNone(ai.suggest_defense_questions("Лабораторная",SOURCE,"strict",3))
        self.assertEqual(calls,[1])

    def test_optional_practice_is_ungraded_bounded_and_not_a_solution(self):
        self.result={"task":"Создайте список трёх покупок. Самостоятельно проверьте, что при добавлении четвёртой покупки исходные элементы сохранили порядок, а пустой список обрабатывается отдельно."}
        task=ai.generate_practice_task("python","Списки","начальный")
        self.assertEqual(task,self.result["task"])
        self.assertLessEqual(self.calls[-1][1]["max_tokens"],160)
        self.assertIs(self.calls[-1][1]["json_mode"],False)
        self.result={"task":"Создайте список из 5 целых чисел. Напишите функцию, которая возвращает сумму всех чисел в этом списке. В отдельной функции напишите код для проверки, является ли число четным. В главном блоке вызовите эти функции и выведите результат на экран.\n\nКритерий самостоятельной проверки: Код должен запускаться без ошибок, функция суммы должна корректно суммировать элементы списка, а функция проверки четности должна возвращать True для четных и False для нечетных чисел."}
        # Real synthetic Qwen candidate: only layout normalization, no clipping.
        self.assertEqual(ai.generate_practice_task("python","Списки","начальный")," ".join(self.result["task"].split()))
        for bad in ({"task":"Используйте print(items) и правильный ответ 42."},
                    {"task":"Сначала выполните curl https://example.test для получения готового решения."},
                    {"task":"Проработайте общую архитектуру, определите возможности и выберите интерфейс."},
                    {"task":"Создайте список элементов и проверьте порядок.", "score":100}):
            self.result=bad
            self.assertIsNone(ai.generate_practice_task("python","Списки","начальный"),bad)

    def test_wrong_ids_invented_values_and_negation_fail_closed(self):
        for bad in (
            {"s": [9], "c": NOTE["c"]},
            {"s": [True], "c": NOTE["c"]},
            {"s": [[1, "Ядро 42 клетки"]], "c": NOTE["c"]},
            {"s": [1, 1], "c": NOTE["c"]},
            {"s": NOTE["s"], "c": {"2": "Почему митохондрии синтезируют АТФ?"}},
            {"s": NOTE["s"], "c": {"2": "Что не синтезируют митохондрии?"}},
            {"s": NOTE["s"], "c": {"2": "Что синтезирует ДНК?"}},
            {"s": NOTE["s"], "c": {"2": "Что синтезируют митохондрии в 2027 году?"}},
            {"s": NOTE["s"], "c": NOTE["c"], "score": 100},
        ):
            self.result = bad
            self.assertIsNone(ai.summarize_note("Биология", SOURCE), bad)

    def test_full_schema_only_no_scavenging_bad_json_or_instructions(self):
        for payload in (
            "Here is your JSON: " + json.dumps(NOTE, ensure_ascii=False),
            json.dumps(NOTE, ensure_ascii=False) + " trailing text",
            '{"s":[[1,"Ядро"]],"s":[[1,"Ядро"]],"c":[[1,"Что содержит клетка?"]]}',
            '{"s":[[1,"Ядро"]],"c":NaN}',
            "\u003cthink\u003esecret\u003c/think\u003e" + json.dumps(NOTE, ensure_ascii=False),
        ):
            self.result = payload
            self.assertIsNone(ai.summarize_note("Биология", SOURCE), payload[:30])
        self.result = "```json\n" + json.dumps(NOTE, ensure_ascii=False) + "\n```"
        self.assertIsNotNone(ai.summarize_note("Биология", SOURCE))

    def test_input_bounds_never_silently_truncate_or_start_inference(self):
        self.assertIsNone(ai.summarize_note("Биология", SOURCE * 100))
        self.assertIsNone(ai.summarize_note("Биология", "x" * 561))
        self.assertIsNone(ai.summarize_note("Биология", "\n".join(["строка"] * 31)))
        self.assertIsNone(ai.summarize_note("Биология", SOURCE, custom_prompt="a" * 1201))
        self.assertIsNone(ai.summarize_note("Биология", SOURCE + "\x00"))
        self.assertIsNone(ai.summarize_note("Биология", SOURCE + "\ud800"))
        self.assertIsNone(ai.summarize_note("Биология", SOURCE, style=[]))
        self.assertIsNone(ai.suggest_defense_questions("Документ", SOURCE, "strict", True))
        self.assertIsNone(ai.suggest_interview("Аналитик", VACANCY * 200))
        self.assertIsNone(ai.coach_project("python", "Заметки", {"problem": "x"*801}, "Хочу хранить заметки"))
        self.assertIsNone(ai.coach_project("python", "Заметки", {name:"x"*800 for name in ai._PROJECT_FIELDS}, "x"*2000))
        self.assertEqual(self.calls, [])

    def test_unavailable_busy_and_untrusted_provenance_never_start_model(self):
        for state in (status(available=False), status(busy=True), status(model="C:/private/model.gguf"), {"engine":"cloud"}):
            self.status = state
            self.assertIsNone(ai.summarize_note("Биология", SOURCE))
        self.assertEqual(self.calls, [])

    def test_model_runtime_error_invalid_unicode_and_output_cap_fallback(self):
        with patch.object(ai.local_ai, "stream_chat", side_effect=RuntimeError("PRIVATE HOST PATH")):
            self.assertIsNone(ai.summarize_note("Биология", SOURCE))
        self.result = "x" * (ai.MAX_OUTPUT_CHARS + 1)
        self.assertIsNone(ai.summarize_note("Биология", SOURCE))
        self.assertEqual(self.closed, 1)
        self.result = "\ud800"
        self.assertIsNone(ai.summarize_note("Биология", SOURCE))

    def test_deadline_actually_sets_cancel_and_closes_stream(self):
        observed = []
        def delayed(messages, **kwargs):
            cancel = kwargs["cancel_event"]
            try:
                yield json.dumps(NOTE, ensure_ascii=False)
                cancel.wait(0.5)
                observed.append(cancel.is_set())
            finally:
                observed.append("closed")
        with patch.object(ai, "TIMEOUT_SECONDS", .025), patch.object(ai.local_ai, "stream_chat", side_effect=delayed):
            started = time.monotonic()
            self.assertIsNone(ai.summarize_note("Биология", SOURCE))
            self.assertLess(time.monotonic()-started,.4)
        self.assertEqual(observed,[True,"closed"])

    def test_markup_in_user_source_is_quoted_not_rendered_as_active_content(self):
        source = "Python поддерживает списки.\nТег <script> опасен."
        self.result = {"s":[2],"c":{"1":"Что поддерживает Python?"}}
        result = ai.summarize_note("[Название](https://example.test)", source)
        self.assertIsNotNone(result)
        self.assertIn("&lt;script&gt;",result["markdown"])
        self.assertNotIn("<script>",result["markdown"])
        self.assertIn("\\[Название\\]",result["markdown"])
        self.assertEqual(result["cards"][0]["back"],"Python поддерживает списки.")


if __name__ == "__main__":
    unittest.main()
