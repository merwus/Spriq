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


engine = TransformersEngine()
