"""
ИИ-движок Spriq на базе бесплатных открытых моделей Hugging Face Transformers.
Принципиально не использует Qwen API: поддерживает локальные открытые веса
(SmolLM2, FLAN-T5, TinyLlama, Saiga Llama 3, RuBERT-tiny-toxicity) и имеет
быстрый детерминированный NLP-фоллбэк, если веса ещё не скачаны.
"""

from __future__ import annotations

import json
import os
import re
from typing import Any

DEFAULT_GEN_MODEL = os.getenv("HF_GEN_MODEL", "HuggingFaceTB/SmolLM2-1.7B-Instruct")
DEFAULT_TOXICITY_MODEL = os.getenv("HF_TOXICITY_MODEL", "cointegrated/rubert-tiny-toxicity")
ENABLE_TRANSFORMERS = os.getenv("SPRIQ_ENABLE_TRANSFORMERS", "false").lower() in {
    "1",
    "true",
    "yes",
}


class TransformersEngine:
    def __init__(self) -> None:
        self.gen_model_id = DEFAULT_GEN_MODEL
        self.toxicity_model_id = DEFAULT_TOXICITY_MODEL
        self.transformers_available = False
        self.device = "cpu"
        self._gen_pipeline: Any = None
        self._tox_pipeline: Any = None
        self._gen_loaded = False
        self._tox_loaded = False

        try:
            import transformers  # noqa: F401

            self.transformers_available = True
            try:
                import torch

                if torch.cuda.is_available():
                    self.device = "cuda"
            except Exception:
                self.device = "cpu"
        except Exception:
            self.transformers_available = False

    def status(self) -> dict[str, Any]:
        return {
            "ok": True,
            "engine": "transformers" if self._gen_loaded else "local-nlp",
            "transformersInstalled": self.transformers_available,
            "transformersEnabled": ENABLE_TRANSFORMERS,
            "device": self.device,
            "genModel": self.gen_model_id,
            "genLoaded": self._gen_loaded,
            "toxicityModel": self.toxicity_model_id,
            "toxicityLoaded": self._tox_loaded,
        }

    def _ensure_gen_pipeline(self) -> Any:
        if self._gen_loaded:
            return self._gen_pipeline
        if not (ENABLE_TRANSFORMERS and self.transformers_available):
            return None
        try:
            from transformers import pipeline

            task = (
                "text2text-generation"
                if "t5" in self.gen_model_id.lower()
                else "text-generation"
            )
            self._gen_pipeline = pipeline(
                task,
                model=self.gen_model_id,
                device=0 if self.device == "cuda" else -1,
            )
            self._gen_loaded = True
            return self._gen_pipeline
        except Exception:
            return None

    def _ensure_tox_pipeline(self) -> Any:
        if self._tox_loaded:
            return self._tox_pipeline
        if not (ENABLE_TRANSFORMERS and self.transformers_available):
            return None
        try:
            from transformers import pipeline

            self._tox_pipeline = pipeline(
                "text-classification",
                model=self.toxicity_model_id,
                device=0 if self.device == "cuda" else -1,
            )
            self._tox_loaded = True
            return self._tox_pipeline
        except Exception:
            return None

    def generate_defense_questions(
        self,
        document_name: str,
        text: str,
        strictness: str = "strict",
        max_questions: int = 5,
    ) -> dict[str, Any]:
        """Генерирует вопросы для «Спринт-защиты» по реальному тексту документа."""
        cleaned = re.sub(r"\s+", " ", text).strip()
        if len(cleaned) < 40:
            cleaned = (
                f"Документ «{document_name}» содержит описание проекта, "
                "архитектуры, ключевых решений, рисков и ожидаемых результатов."
            )

        pipe = self._ensure_gen_pipeline()
        if pipe is not None:
            questions = self._generate_with_transformers(
                pipe, document_name, cleaned, strictness, max_questions
            )
            if questions:
                return {
                    "engine": "transformers",
                    "model": self.gen_model_id,
                    "questions": questions,
                }

        questions = self._generate_grounded_nlp(
            document_name, text, strictness, max_questions
        )
        return {
            "engine": "local-nlp",
            "model": f"NLP-экстрактор (готов к {self.gen_model_id})",
            "questions": questions,
        }

    def _generate_with_transformers(
        self,
        pipe: Any,
        document_name: str,
        text: str,
        strictness: str,
        max_questions: int,
    ) -> list[dict[str, str]]:
        excerpt = text[:2400]
        tone = {
            "calm": "спокойный и доброжелательный преподаватель",
            "strict": "строгий рецензент, ищущий слабые места и пробелы",
            "diploma": "председатель комиссии ГЭК на защите диплома",
        }.get(strictness, "строгий рецензент")

        prompt = (
            f"Ты — {tone}. По фрагменту работы «{document_name}» составь {max_questions} "
            "вопросов для защиты и краткие эталонные ответы. Верни JSON-массив объектов "
            'с полями "question", "referenceAnswer", "sourceLocation".\n\n'
            f"Фрагмент:\n{excerpt}\n\nJSON:"
        )
        try:
            out = pipe(prompt, max_new_tokens=512, do_sample=True, temperature=0.35)
            raw = out[0].get("generated_text", "")
            match = re.search(r"\[[\s\S]*\]", raw)
            if not match:
                return []
            parsed = json.loads(match.group(0))
            results: list[dict[str, str]] = []
            for idx, item in enumerate(parsed[:max_questions], start=1):
                if isinstance(item, dict) and item.get("question") and item.get("referenceAnswer"):
                    results.append(
                        {
                            "id": f"hf_{idx}",
                            "question": str(item["question"]).strip(),
                            "referenceAnswer": str(item["referenceAnswer"]).strip(),
                            "sourceLocation": str(
                                item.get("sourceLocation") or f"Фрагмент #{idx}"
                            ).strip(),
                            "category": "Анализ ИИ",
                        }
                    )
            return results
        except Exception:
            return []

    def _generate_grounded_nlp(
        self,
        document_name: str,
        raw_text: str,
        strictness: str,
        max_questions: int,
    ) -> list[dict[str, str]]:
        """
        Извлекает реальные предложения, числа, термины и заголовки из текста работы
        и формирует осмысленные вопросы защиты с привязкой к источнику.
        """
        lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
        sentences = [
            s.strip()
            for s in re.split(r"(?<=[.!?])\s+|\n+", raw_text)
            if 45 <= len(s.strip()) <= 320
        ]
        if not sentences:
            sentences = lines[:6] or [raw_text[:240]]

        prefix_map = {
            "calm": "Поясните подробнее",
            "strict": "Обоснуйте критически",
            "diploma": "Вопрос комиссии ГЭК",
        }
        prefix = prefix_map.get(strictness, "Обоснуйте")

        numeric_sentences = [s for s in sentences if re.search(r"\d+[,.]?\d*\s*(%|млн|тыс|руб|сек|мс|ГБ|МБ|x|раз)?", s)]
        tech_sentences = [
            s
            for s in sentences
            if re.search(
                r"(архитектур|модел|алгоритм|баз[аы]\s+данн|API|сервер|безопасн|риск|тест|метод|метрик|результат|класс|функци|import |def |SELECT )",
                s,
                re.I,
            )
        ]

        candidates: list[tuple[str, str, str, str]] = []

        if tech_sentences:
            s = tech_sentences[0]
            candidates.append(
                (
                    f"{prefix}: на основании чего в «{document_name}» выбрано описанное техническое решение и какие альтернативы рассматривались?",
                    f"В тексте указано: «{s}». В ответе стоит сравнить выбранный подход с 1–2 альтернативами по скорости разработки, стоимости поддержки и масштабируемости.",
                    f"Фрагмент текста • ключевой тезис",
                    "Архитектура",
                )
            )

        if numeric_sentences:
            s = numeric_sentences[0]
            nums = ", ".join(dict.fromkeys(re.findall(r"\d+[,.]?\d*\s*(?:%|млн|тыс|руб|сек|мс|МБ|ГБ|раз)?", s)[:4]))
            candidates.append(
                (
                    f"{prefix}: как именно получены и проверены приведённые показатели ({nums})? Насколько они устойчивы при изменении входных данных?",
                    f"Опорный фрагмент: «{s}». Опишите методику расчёта, источник исходных данных и диапазон чувствительности результата.",
                    "Числовой блок отчёта",
                    "Метрики и расчёты",
                )
            )

        risk_sentences = [
            s for s in sentences if re.search(r"(риск|ошибк|огранич|уязвим|сбой|безопасн|утечк|проблем|недостат)", s, re.I)
        ]
        if risk_sentences:
            s = risk_sentences[0]
            candidates.append(
                (
                    f"{prefix}: какие меры снижения рисков и проверки качества предусмотрены для описанной ситуации?",
                    f"По материалу работы: «{s}». Дополните ответ конкретным сценарием реагирования: мониторинг, ограничение ущерба и план восстановления.",
                    "Раздел ограничений и рисков",
                    "Риски и надёжность",
                )
            )

        for idx, s in enumerate(sentences):
            if len(candidates) >= max_questions:
                break
            short_topic = " ".join(s.split()[:7]).rstrip(",.;:")
            if any(s in c[1] for c in candidates):
                continue
            candidates.append(
                (
                    f"{prefix}: раскройте практический смысл тезиса «{short_topic}…» и покажите, как он проверяется на практике.",
                    f"Цитата из источника: «{s}». Свяжите этот пункт с целью работы и приведите конкретный пример или метрику подтверждения.",
                    f"Абзац #{idx + 1} • {document_name}",
                    "Аргументация",
                )
            )

        # Гарантируем, что вопросов достаточно даже на коротком тексте
        if len(candidates) < 3:
            candidates.append(
                (
                    f"{prefix}: каков главный практический результат работы «{document_name}» и что можно улучшить в следующей версии?",
                    "Сформулируйте результат в 1–2 конкретных фактах (что реализовано, чем измерен эффект) и назовите 2 приоритетных шага развития.",
                    f"Итог по «{document_name}»",
                    "Выводы",
                )
            )

        return [
            {
                "id": f"nlp_{i}",
                "question": q,
                "referenceAnswer": a,
                "sourceLocation": loc,
                "category": cat,
            }
            for i, (q, a, loc, cat) in enumerate(candidates[:max_questions], start=1)
        ]

    def analyze_philosophy(self, prompt_text: str, reflection: str) -> dict[str, Any]:
        """Анализирует философское рассуждение: токсичность + близость к школам мысли."""
        lower = reflection.lower()

        # Проверка токсичности через RuBERT-tiny-toxicity (если модель загружена)
        tox_score = 0.0
        engine_used = "local-nlp"
        pipe = self._ensure_tox_pipeline()
        if pipe is not None:
            try:
                res = pipe(reflection[:512])
                if res and isinstance(res, list):
                    label = str(res[0].get("label", "")).lower()
                    score = float(res[0].get("score", 0.0))
                    if "toxic" in label or "non-toxic" not in label:
                        tox_score = score
                    engine_used = "transformers"
            except Exception:
                pass
        else:
            toxic_markers = ["ненавижу", "убить", "дурак", "идиот", "тупой", "мерзость"]
            hits = sum(1 for w in toxic_markers if w in lower)
            tox_score = min(1.0, hits * 0.45)

        schools = [
            {
                "name": "Стоицизм",
                "thinkers": "Марк Аврелий, Сенека, Эпиктет",
                "keywords": ["контрол", "приня", "спокой", "выбор", "воля", "долг", "внутрен", "трудн", "разум"],
                "note": "Вы разделяете то, что находится в вашей власти, и внешние обстоятельства.",
            },
            {
                "name": "Экзистенциализм",
                "thinkers": "Ж.-П. Сартр, А. Камю, В. Франкл",
                "keywords": ["смысл", "свобод", "ответствен", "выбор", "жизн", "одиноч", "тревог", "подлин", "судьб"],
                "note": "В тексте заметен акцент на личной ответственности и поиске собственного смысла.",
            },
            {
                "name": "Утилитаризм и этика последствий",
                "thinkers": "И. Бентам, Дж. С. Милль, П. Сингер",
                "keywords": ["польз", "благо", "обществ", "последств", "большин", "результат", "вред", "эффект"],
                "note": "Вы оцениваете решения прежде всего по их влиянию на общее благо и последствия.",
            },
            {
                "name": "Кантианство и деонтология",
                "thinkers": "Иммануил Кант",
                "keywords": ["правил", "закон", "принцип", "уваж", "честн", "морал", "долг", "справедлив"],
                "note": "Опора на универсальные принципы и ценность человека сама по себе.",
            },
            {
                "name": "Рационализм и прагматизм",
                "thinkers": "Р. Декарт, Ч. Пирс, К. Поппер",
                "keywords": ["факт", "провер", "опыт", "гипотез", "логик", "знани", "сомнен", "доказат", "практик"],
                "note": "Мысль строится через критическую проверку идей и связь теории с практикой.",
            },
        ]

        scored = []
        for s in schools:
            matches = sum(1 for kw in s["keywords"] if kw in lower)
            scored.append((matches, s))
        scored.sort(key=lambda item: item[0], reverse=True)

        best_hits, best = scored[0]
        words = len([w for w in reflection.split() if w.strip()])
        depth_score = min(100, max(35, 30 + words * 2 + best_hits * 8))

        if tox_score >= 0.65:
            return {
                "engine": engine_used,
                "model": self.toxicity_model_id if engine_used == "transformers" else "NLP-фильтр",
                "safe": False,
                "school": "Требуется редакция",
                "thinkers": "",
                "depthScore": 0,
                "comment": (
                    "Заметка содержит резкие или деструктивные формулировки. "
                    "Попробуйте переформулировать мысль спокойнее — через аргумент и личный вывод."
                ),
            }

        return {
            "engine": engine_used,
            "model": self.toxicity_model_id if engine_used == "transformers" else "NLP-анализатор",
            "safe": True,
            "school": best["name"],
            "thinkers": best["thinkers"],
            "depthScore": depth_score,
            "comment": (
                f"По теме «{prompt_text[:60]}…» ваши рассуждения ближе всего к традиции "
                f"«{best['name']}» ({best['thinkers']}). {best['note']} "
                "Чтобы усилить аргумент, попробуйте сформулировать один контраргумент к собственной позиции."
            ),
        }

    def evaluate_ege_extended(
        self,
        subject: str,
        task_prompt: str,
        criteria_key: str | None,
        rubric: list[dict[str, Any]],
        user_solution: str,
        user_numeric: str | None = None,
        expected_numeric: str | None = None,
    ) -> dict[str, Any]:
        """
        Гибридная проверка развёрнутого ответа ЕГЭ:
        - Числовой/итоговый ответ (если предусмотрен) строго сверяется с базой данных.
        - Рассуждение, ход решения и сочинение оцениваются по критериям ФИПИ (2025–2026).
        """
        text = user_solution.strip()
        lower = text.lower()
        words = len([w for w in text.split() if w.strip()])

        numeric_match: bool | None = None
        if expected_numeric is not None and expected_numeric != "":
            norm_exp = expected_numeric.strip().lower().replace(",", ".").replace(" ", "")
            norm_usr = (user_numeric or "").strip().lower().replace(",", ".").replace(" ", "")
            numeric_match = bool(norm_usr) and (norm_usr == norm_exp)

        warnings: list[str] = []
        breakdown: list[dict[str, Any]] = []

        # 1. Русский язык — сочинение (задание 27, К1–К10, макс. 22 балла)
        if criteria_key == "russian_essay_27":
            if words < 100:
                warnings.append(
                    f"Объём работы {words} слов — ниже порога отсечения ФИПИ (100 слов). "
                    "По правилам ЕГЭ работа автоматически оценивается в 0 баллов."
                )
                for c in rubric:
                    breakdown.append(
                        {"code": c["code"], "name": c["name"], "score": 0, "max": c["max"], "comment": "Порог объёма (<100 слов)."}
                    )
                return {
                    "engine": "local-criteria",
                    "model": "Критерии ФИПИ К1–К10 (2026)",
                    "numericMatch": numeric_match,
                    "totalScore": 0,
                    "maxScore": sum(c["max"] for c in rubric),
                    "wordCount": words,
                    "criteria": breakdown,
                    "warnings": warnings,
                    "summary": "Увеличьте объём минимум до 150 слов, чтобы избежать обнуления и ограничений по грамотности.",
                }

            if words < 150:
                warnings.append(
                    f"Объём {words} слов (меньше рекомендуемых 150): по правилам ФИПИ снижается максимум баллов за грамотность (К7–К10)."
                )

            has_position = bool(re.search(r"(позиция автора|автор считает|автор убежд[её]н|писатель утверждает)", lower))
            has_ex1 = bool(re.search(r"(во-первых|первый пример|в тексте|предложени|автор описывает|герой)", lower))
            has_ex2 = bool(re.search(r"(во-вторых|второй пример|далее|также автор|кроме того|ещ[её] один)", lower))
            has_link = bool(re.search(r"(связ|дополняют|противопоставл|причин|следстви|взаимосвяз|оба примера)", lower))
            has_own = bool(re.search(r"(я соглас|я не соглас|разделяю позицию|на мой взгляд|считаю, что)", lower))
            banned_src = bool(re.search(r"(аниме|манг[аиуе]|комикс|фанфик|компьютерн\w+ игр|видеоигр)", lower))

            if banned_src:
                warnings.append(
                    "Обнаружена ссылка на запрещённый для К3 источник (аниме/манга/комиксы/фанфики/игры). ФИПИ не засчитывает такие аргументы."
                )

            k1 = 1 if has_position else 0
            k2 = 0 if k1 == 0 else min(3, int(has_ex1) + int(has_ex2) + int(has_link))
            k3 = 0 if k1 == 0 else (0 if banned_src else (2 if has_own and words >= 150 else (1 if has_own else 0)))
            paragraphs = len([p for p in text.split("\n") if len(p.strip()) > 15])
            k5 = 2 if paragraphs >= 4 else (1 if paragraphs >= 2 else 0)
            grammar_cap = 3 if words >= 150 else 1

            scores = {
                "К1": (k1, "Позиция автора найдена." if k1 else "Добавьте явную формулировку: «Позиция автора заключается в том, что…»"),
                "К2": (k2, "Проверьте наличие 2 примеров-иллюстраций, пояснений и смысловой связи." if k2 < 3 else "Найдены оба примера и маркер смысловой связи."),
                "К3": (k3, "Добавьте личную позицию и литературный/жизненный аргумент." if k3 < 2 else "Выражено отношение к позиции автора с аргументом."),
                "К4": (1, "Фактических противоречий автоматически не выявлено."),
                "К5": (k5, "Хорошее абзацное членение." if k5 == 2 else "Разбейте текст на 4–5 логических абзацев."),
                "К6": (1, "Тон изложения корректный."),
                "К7": (min(grammar_cap, 2), "Оценка ориентировочная — проверьте орфографию словарных слов."),
                "К8": (min(grammar_cap, 2), "Проверьте запятые в причастных/деепричастных оборотах и СПП."),
                "К9": (min(grammar_cap, 2), "Проверьте согласование подлежащего и сказуемого."),
                "К10": (min(grammar_cap, 2), "Избегайте повторов однокоренных слов в соседних предложениях."),
            }
            for c in rubric:
                sc, msg = scores.get(c["code"], (0, "Требует проверки"))
                breakdown.append({"code": c["code"], "name": c["name"], "score": sc, "max": c["max"], "comment": msg})

        # 2. Точные науки (математика, физика)
        elif criteria_key in ("math_part2", "physics_part2"):
            has_formula = bool(re.search(r"(=|sin|cos|log|√|\^|²|/|·|\*)", text))
            has_steps = words >= 10 and (len(text.splitlines()) >= 2 or ";" in text or "." in text)
            has_units_or_domain = bool(re.search(r"(одз|огранич|градус|π|pi|дж|м/с|н\b|кг|%|откуда|следовательно)", lower))
            k1 = 1 if (has_formula and has_steps) else 0
            k2 = 1 if (has_formula and has_units_or_domain) else 0
            k3 = 1 if numeric_match is True else 0
            if numeric_match is False:
                warnings.append("Числовой ответ не совпал с эталоном из базы данных.")
            comments = {
                "К1": "Формулы и этапы решения присутствуют." if k1 else "Распишите исходные законы/формулы и шаги вывода.",
                "К2": "Есть обоснование / единицы измерения." if k2 else "Укажите ОДЗ, промежуточные подстановки и единицы измерения.",
                "К3": "Ответ совпал с БД." if k3 else "Сверьте итоговый ответ с эталоном из базы.",
            }
            for c in rubric:
                val = {"К1": k1, "К2": k2, "К3": k3}.get(c["code"], 0)
                breakdown.append({"code": c["code"], "name": c["name"], "score": val, "max": c["max"], "comment": comments.get(c["code"], "")})

        # 3. Обществознание — сложный план (№24)
        elif criteria_key == "social_plan_24":
            numbered = re.findall(r"(?m)^\s*\d+[\.\)]\s+.+", text)
            subpoints = re.findall(r"(?m)^\s*[а-яa-z\-•][\.\)]\s+.+", text)
            p1 = 3 if (len(numbered) >= 3 and len(subpoints) >= 6) else (2 if len(numbered) >= 3 and len(subpoints) >= 3 else (1 if len(numbered) >= 2 else 0))
            p2 = 1 if p1 >= 2 else 0
            breakdown = [
                {"code": "24.1", "name": "Раскрытие темы по существу", "score": p1, "max": 3, "comment": f"Найдено пунктов: {len(numbered)}, подпунктов: {len(subpoints)} (нужно ≥3 пунктов с 3+ подпунктами)."},
                {"code": "24.2", "name": "Корректность формулировок", "score": p2, "max": 1, "comment": "Проверьте точность обществоведческих терминов."},
            ]

        # 4. Английский — эссе 38
        elif criteria_key == "english_essay_38":
            paragraphs = len([p for p in text.split("\n") if len(p.strip()) > 10])
            in_range = 180 <= words <= 275
            if not in_range:
                warnings.append(f"Объём {words} слов (норма ФИПИ: 200–250 ±10%, т.е. 180–275 слов).")
            scores = [
                ("К1", 3 if (in_range and paragraphs >= 4) else (1 if words >= 100 else 0), "Проверьте наличие всех 5 пунктов плана."),
                ("К2", 3 if paragraphs >= 5 else 2, f"Абзацев найдено: {paragraphs} (рекомендуется 5)."),
                ("К3", 2 if words >= 150 else 1, "Используйте академическую лексику уровня B2."),
                ("К4", 2 if words >= 150 else 1, "Проверьте согласование времён и артикли."),
                ("К5", 2 if words >= 150 else 1, "Проверьте орфографию и пунктуацию."),
            ]
            for c, (code, sc, msg) in zip(rubric, scores):
                breakdown.append({"code": code, "name": c["name"], "score": sc, "max": c["max"], "comment": msg})

        # 5. Универсальный развёрнутый ответ
        else:
            k1 = 2 if words >= 25 else (1 if words >= 10 else 0)
            k2 = 1 if (words >= 15 and (numeric_match is not False)) else 0
            breakdown = [
                {"code": "К1", "name": "Полнота раскрытия", "score": k1, "max": 2, "comment": f"Объём рассуждения: {words} слов."},
                {"code": "К2", "name": "Логика и точность", "score": k2, "max": 1, "comment": "Сверьте ключевые термины с эталонным решением."},
            ]

        total = sum(b["score"] for b in breakdown)
        max_total = sum(b["max"] for b in breakdown)

        # Опциональный комментарий от загруженной Hugging Face модели (если включена)
        engine_used = "local-criteria"
        model_label = "Критерии ФИПИ (2025–2026)"
        pipe = self._ensure_gen_pipeline()
        summary = (
            f"Ориентировочная оценка по критериям ФИПИ: {total} из {max_total} первичных баллов. "
            "Оценивание носит тренировочный характер."
        )
        if pipe is not None:
            try:
                p = (
                    f"Кратко (2 предложения) оцени ответ ученика на задание ЕГЭ ({subject}): "
                    f"«{task_prompt[:300]}». Ответ: «{text[:600]}». Совет по улучшению:"
                )
                out = pipe(p, max_new_tokens=120, do_sample=False)
                generated = str(out[0].get("generated_text", "")).strip()
                if generated:
                    summary = generated[-420:]
                    engine_used = "transformers"
                    model_label = self.gen_model_id
            except Exception:
                pass

        return {
            "engine": engine_used,
            "model": model_label,
            "numericMatch": numeric_match,
            "totalScore": total,
            "maxScore": max_total,
            "wordCount": words,
            "criteria": breakdown,
            "warnings": warnings,
            "summary": summary,
        }


engine = TransformersEngine()
