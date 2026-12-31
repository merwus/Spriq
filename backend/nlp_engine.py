"""Deterministic, source-grounded study tools; no automatic model downloads.

The actual optional generative engine is local_ai/study_ai (llama.cpp).
Rubric feedback is an educational checklist, not an official exam grade.
"""
from __future__ import annotations

import importlib.util
import math
import os
from pathlib import Path
import re
import threading
from typing import Any

TOXICITY_MODEL = "cointegrated/rubert-tiny-toxicity"
LEGACY_GENERATION_LABEL = "Детерминированные учебные правила"
MAX_DOCUMENT_CHARS = 120_000
MAX_EXCERPT_CHARS = 440
TOXICITY_LABELS = {"non-toxic", "insult", "obscenity", "threat", "dangerous"}


def _enabled(name: str) -> bool:
    return os.getenv(name, "").strip().lower() in {"1", "true", "yes"}


def _package_available(name: str) -> bool:
    try:
        # Metadata only: health checks must not import Torch or load weights.
        return importlib.util.find_spec(name) is not None
    except (ImportError, ValueError, AttributeError):
        return False


def _words(text: str) -> list[str]:
    return re.findall(r"[^\W_]+(?:[-’'][^\W_]+)*", text, flags=re.UNICODE)


def _source_passages(text: str) -> list[tuple[str, int, int]]:
    """Extract unique exact source passages and original character offsets."""
    passages: list[tuple[str, int, int]] = []
    seen: set[str] = set()
    for match in re.finditer(r"[^\r\n]+", text[:MAX_DOCUMENT_CHARS]):
        line = match.group(0)
        # Preserve offsets; don't split decimal fractions or lose source words.
        boundaries = [0, *(m.end() for m in re.finditer(r"(?<=[.!?…])\s+(?=[А-ЯЁA-Z0-9])", line)), len(line)]
        for left, right in zip(boundaries, boundaries[1:]):
            cursor = left
            while cursor < right:
                end = min(right, cursor + MAX_EXCERPT_CHARS)
                if end < right:
                    split = line.rfind(" ", cursor + 80, end)
                    if split > cursor:
                        end = split
                part = line[cursor:end]
                trimmed = part.strip()
                start = match.start() + cursor + len(part) - len(part.lstrip())
                finish = start + len(trimmed)
                cursor = end
                if not trimmed or not _words(trimmed):
                    continue
                key = " ".join(trimmed.casefold().split())
                if key in seen:
                    continue
                seen.add(key)
                passages.append((trimmed, start, finish))
    return passages


def _passage_type(text: str) -> str:
    if re.search(r"\d(?:[\d.,]*\d)?(?:\s*(?:%|кг|мс|ГБ|руб\.?))?", text):
        return "metrics"
    if re.search(r"\b(?:риск\w*|огранич\w*|ошиб\w*|проблем\w*|недостат\w*|risk\w*|limit\w*)\b", text, re.I):
        return "limits"
    if re.search(r"\b(?:метод\w*|алгоритм\w*|модел\w*|архитектур\w*|эксперимент\w*|провер\w*|API|method\w*|test\w*)\b", text, re.I):
        return "method"
    if re.search(r"\b(?:цель\w*|задач\w*|результат\w*|вывод\w*|итог\w*|goal\w*|result\w*)\b", text, re.I):
        return "result"
    if re.search(r"(?:\bэто\b|\bозначает\b|\bопредел\w*\b|\bis defined\b)", text, re.I):
        return "definition"
    return "comprehension"


QUESTION_PATTERNS = {
    "metrics": ("Данные и измерения", "Какие числовые сведения приведены во фрагменте «{topic}»? Что из него можно установить, а каких данных для проверки пока нет?"),
    "limits": ("Ограничения", "Какое ограничение, риск или проблема описаны во фрагменте «{topic}»? Что прямо следует из текста, а что ещё нужно уточнить?"),
    "method": ("Методика", "Какой подход или процесс упомянут во фрагменте «{topic}»? Объясните его ровно настолько, насколько это позволяет источник."),
    "result": ("Цели и результаты", "Какую цель, задачу или результат раскрывает фрагмент «{topic}»? Как отличить сообщённый результат от предположения?"),
    "definition": ("Понятия", "Как объясняется понятие во фрагменте «{topic}»? Сформулируйте его своими словами, не добавляя отсутствующих условий."),
    "comprehension": ("Понимание материала", "Какую основную мысль выражает фрагмент «{topic}»? Приведите опору на точную формулировку источника."),
}
QUESTION_CLOSINGS = {
    "calm": "Ответьте своими словами.",
    "strict": "Отделяйте факты источника от собственных выводов.",
    "diploma": "При защите укажите, чем именно подтверждается ответ и где данных недостаточно.",
}


class TransformersEngine:
    """Compatibility name for the rules engine; generation has moved to llama.cpp."""

    def __init__(self) -> None:
        self.gen_model_id = LEGACY_GENERATION_LABEL
        self.toxicity_model_id = TOXICITY_MODEL
        self.device = "cpu"
        self._gen_loaded = False
        self._tox_loaded = False
        self._tox_pipeline: Any = None
        self._tox_attempted = False
        self._tox_lock = threading.Lock()
        # Explicit new opt-in only. Old SPRIQ_ENABLE_TRANSFORMERS enabled text
        # generation; it must not unexpectedly start a classifier instead.
        self.toxicity_enabled = _enabled("SPRIQ_ENABLE_LOCAL_TOXICITY")

    @property
    def transformers_available(self) -> bool:
        return _package_available("transformers") and _package_available("torch")

    def status(self) -> dict[str, Any]:
        installed = self.transformers_available
        if not self.toxicity_enabled:
            reason = "disabled"
        elif not installed:
            reason = "optional_dependencies_missing"
        elif self._tox_loaded:
            reason = None
        elif self._tox_attempted:
            reason = "local_classifier_unavailable"
        elif not os.getenv("SPRIQ_LOCAL_TOXICITY_DIR", "").strip():
            reason = "explicit_local_model_required"
        else:
            reason = "not_loaded"
        return {
            "ok": True,
            "engine": "local-nlp",
            "transformersInstalled": installed,
            "transformersEnabled": self.toxicity_enabled,
            "device": self.device,
            "genModel": self.gen_model_id,
            "genLoaded": False,
            "generationMode": "disabled-legacy",
            "defenseMode": "source-grounded-rules",
            "examGradingMode": "exact-and-rubric-checklist",
            "toxicityModel": self.toxicity_model_id,
            "toxicityLoaded": self._tox_loaded,
            "toxicityReason": reason,
            "toxicityMode": "optional-local-classifier" if self.toxicity_enabled else "not-assessed",
        }

    def _ensure_gen_pipeline(self) -> None:
        """Legacy call sites get an honest unavailable result, never a download."""
        return None

    def _ensure_tox_pipeline(self) -> Any:
        if not self.toxicity_enabled or not self.transformers_available:
            return None
        with self._tox_lock:
            if self._tox_attempted:
                return self._tox_pipeline
            self._tox_attempted = True
            try:
                # The administrator must provision a trusted *local directory*
                # explicitly; a repo ID, network URL or arbitrary request value
                # is never supplied to from_pretrained.
                raw = os.getenv("SPRIQ_LOCAL_TOXICITY_DIR", "").strip()
                if not raw or "://" in raw or raw.startswith(("\\\\", "//")):
                    return None
                candidate = Path(raw).expanduser()
                if not candidate.is_absolute():
                    return None
                path = candidate.resolve(strict=True)
                if path.anchor.startswith(("\\\\", "//")):
                    return None
                if not path.is_dir() or not all((path / name).is_file() for name in ("config.json", "model.safetensors")):
                    return None
                os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
                from transformers import AutoModelForSequenceClassification, AutoTokenizer
                tokenizer = AutoTokenizer.from_pretrained(
                    str(path), local_files_only=True, trust_remote_code=False,
                )
                model = AutoModelForSequenceClassification.from_pretrained(
                    str(path), local_files_only=True, trust_remote_code=False,
                    use_safetensors=True,
                )
                labels = {
                    int(i): str(label).strip().lower()
                    for i, label in model.config.id2label.items()
                }
                if set(labels.values()) != TOXICITY_LABELS or set(labels) != set(range(5)):
                    return None
                model.eval()
                self._tox_pipeline = (tokenizer, model, labels)
                self._tox_loaded = True
                return self._tox_pipeline
            except Exception:
                # Don't disclose filesystem locations or exception strings.
                return None

    def _classify_toxicity(self, text: str) -> float | None:
        # Model card: short informal Russian texts, multilabel logits. Never
        # classify a long document/quotation as if a word match proves intent.
        if not 1 <= len(text) <= 512 or not re.search(r"[а-яё]", text, re.I):
            return None
        pipe = self._ensure_tox_pipeline()
        if pipe is None:
            return None
        try:
            import torch
            tokenizer, model, labels = pipe
            with self._tox_lock, torch.inference_mode():
                inputs = tokenizer(text, return_tensors="pt", truncation=True, max_length=128)
                scores = torch.sigmoid(model(**inputs).logits)[0].tolist()
            by_label = {label: float(scores[i]) for i, label in labels.items()}
            if not all(math.isfinite(v) and 0 <= v <= 1 for v in by_label.values()):
                return None
            # Published model card: 1 - P(non-toxic) * (1 - P(dangerous)).
            return 1.0 - by_label["non-toxic"] * (1.0 - by_label["dangerous"])
        except Exception:
            return None

    def generate_defense_questions(
        self, document_name: str, text: str, strictness: str = "strict",
        max_questions: int = 5,
    ) -> dict[str, Any]:
        if not isinstance(document_name, str) or not isinstance(text, str):
            raise ValueError("Invalid source document")
        if type(max_questions) is not int or not 1 <= max_questions <= 8:
            raise ValueError("Invalid question count")
        raw = text[:MAX_DOCUMENT_CHARS]
        passages = _source_passages(raw)
        # Cover the full document instead of always drawing from its first
        # paragraph. Prefer informative passages and distinct categories.
        substantive = [p for p in passages if len(_words(p[0])) >= 3] or passages
        selected: list[tuple[str, int, int]] = []
        categories: set[str] = set()
        for passage in substantive:
            kind = _passage_type(passage[0])
            if kind != "comprehension" and kind not in categories:
                selected.append(passage)
                categories.add(kind)
                if len(selected) >= max_questions:
                    break
        remaining = [p for p in substantive if p not in selected]
        slots = max_questions - len(selected)
        if slots > 0 and remaining:
            if len(remaining) <= slots:
                selected.extend(remaining)
            elif slots == 1:
                selected.append(remaining[len(remaining) // 2])
            else:
                selected.extend(remaining[round(i * (len(remaining)-1)/(slots-1))] for i in range(slots))
        selected.sort(key=lambda p: p[1])
        questions = []
        for i, (excerpt, start, end) in enumerate(selected[:max_questions], start=1):
            kind = _passage_type(excerpt)
            category, template = QUESTION_PATTERNS[kind]
            topic = " ".join(excerpt.split()[:9]).rstrip(",.;:!?")[:100]
            if len(topic) < len(excerpt):
                topic += "…"
            line = raw.count("\n", 0, start) + 1
            questions.append({
                "id": f"nlp_{i}",
                "question": template.format(topic=topic) + " " + QUESTION_CLOSINGS.get(strictness, QUESTION_CLOSINGS["strict"]),
                "referenceAnswer": f"Опора на источник: «{excerpt}». Сопоставьте объяснение с этой формулировкой; отсутствующие факты не оцениваются как подтверждённые.",
                "sourceLocation": f"Строка {line}, символы {start + 1}–{end}",
                "sourceExcerpt": excerpt,
                "sourceStart": start,
                "sourceEnd": end,
                "category": category,
            })
        source_sufficient = len(_words(raw)) >= 8 and len(questions) >= 2
        if not questions:
            name = document_name.strip()[:200]
            if name:
                questions.append({
                    "id": "nlp_1",
                    "question": f"Какие вопросы о теме «{name}» нужно уточнить до защиты?",
                    "referenceAnswer": "Доступно только название документа; содержание и результаты неизвестны. Добавьте материал, чтобы ответ можно было проверить по тексту.",
                    "sourceLocation": "Название документа (текст отсутствует)",
                    "sourceExcerpt": name,
                    "category": "Подготовка источника",
                })
        return {
            "engine": "local-nlp",
            "model": "Извлечение фрагментов из предоставленного текста",
            "questions": questions,
            "sourceSufficient": source_sufficient,
            "requestedQuestions": max_questions,
            "generatedQuestions": len(questions),
            "warnings": [] if source_sufficient else ["В источнике мало материала для полноценной защиты; добавьте содержание. Вопросы не дополнены вымышленными фактами."],
        }

    def analyze_philosophy(self, prompt_text: str, reflection: str) -> dict[str, Any]:
        lower = reflection.casefold()
        schools = [
            ("Стоицизм", "Марк Аврелий, Сенека, Эпиктет", ("контрол", "приня", "спокой", "воля", "внутрен", "трудн", "разум")),
            ("Экзистенциализм", "Ж.-П. Сартр, А. Камю, В. Франкл", ("смысл", "свобод", "ответствен", "одиноч", "тревог", "подлин")),
            ("Утилитаризм и этика последствий", "И. Бентам, Дж. С. Милль, П. Сингер", ("польз", "благо", "последств", "большин", "вред")),
            ("Кантианство и деонтология", "Иммануил Кант", ("правил", "принцип", "уваж", "честн", "морал", "долг", "справедлив")),
            ("Рационализм и прагматизм", "Р. Декарт, Ч. Пирс, К. Поппер", ("факт", "провер", "гипотез", "логик", "сомнен", "доказат", "практик")),
        ]
        terms = _words(lower)
        scored = [(sum(any(word.startswith(stem) for word in terms) for stem in stems), name, thinkers) for name, thinkers, stems in schools]
        scored.sort(key=lambda row: row[0], reverse=True)
        hits, name, thinkers = scored[0]
        if hits < 2 or (len(scored) > 1 and scored[1][0] == hits):
            name, thinkers = "Недостаточно данных", ""
        toxicity = self._classify_toxicity(reflection)
        flagged = toxicity is not None and toxicity >= .8
        if flagged:
            comment = "Локальный классификатор отметил возможную резкую формулировку. Он обучен коротким неформальным русским текстам и может ошибаться на цитатах и философских примерах; нужна проверка человеком."
        elif name == "Недостаточно данных":
            comment = "Словарных признаков недостаточно, чтобы предложить философскую традицию. Уточните тезис, приведите аргумент и рассмотрите контраргумент."
        else:
            comment = f"По совпадению терминов возможна связь с традицией «{name}». Это подсказка для чтения, не вывод о ваших взглядах. Сформулируйте контраргумент."
        if toxicity is None:
            comment += " Токсичность автоматически не оценивалась."
        return {
            "engine": "transformers" if toxicity is not None else "local-nlp",
            "model": self.toxicity_model_id if toxicity is not None else "Словарный анализ (без классификации токсичности)",
            # Compatibility: safe means no automatic block, not a guarantee of
            # safety when toxicityAssessed is false.
            "safe": not flagged,
            "toxicityAssessed": toxicity is not None,
            "toxicityScore": toxicity,
            "toxicityStatus": "review-suggested" if flagged else ("classifier-not-flagged" if toxicity is not None else "not-assessed"),
            "school": name,
            "thinkers": thinkers,
            "depthScore": min(100, len(terms) + 5 * hits) if terms else 0,
            "depthEstimated": True,
            "comment": comment + " Показатель глубины отражает только объём и словарные признаки, не качество философского рассуждения.",
        }

    @staticmethod
    def evaluate_ege_extended(
        subject: str, task_prompt: str, criteria_key: str | None,
        rubric: list[dict[str, Any]], user_solution: str,
        user_numeric: str | None = None, expected_numeric: str | None = None,
    ) -> dict[str, Any]:
        """Exact normalized key comparison plus transparent structural checks.

        Unknown content, logic, grammar or factual correctness is not awarded
        invented points. Zero for a manual criterion means not assessed here.
        """
        text = user_solution.strip()
        lower = text.casefold()
        words = len(_words(text))
        numeric_match = None
        if expected_numeric is not None and expected_numeric.strip():
            norm = lambda s: "".join(s.casefold().replace(",", ".").split())
            answer = norm(user_numeric or "")
            numeric_match = bool(answer) and answer == norm(expected_numeric)
        warnings = ["Тренировочная проверка структуры. Содержательные критерии, факты, вычисления и грамотность без эксперта не подтверждаются; это не итоговая оценка ЕГЭ."]
        if numeric_match is False:
            warnings.append("Итоговый ответ не совпал с эталоном в базе.")
        scores: dict[str, tuple[int, str, str]] = {}
        # These are signals for review, not semantic judgments; no language
        # model is imported or called for grading.
        if criteria_key == "russian_essay_27":
            if words < 100:
                warnings.append(f"Объём: {words} слов; ниже минимального порога 100 слов в установленной тренировочной рубрике.")
                for c in rubric:
                    scores[c["code"]] = (0, "rule", "Порог объёма тренировочной рубрики.")
            else:
                if words < 150:
                    warnings.append(f"Объём: {words} слов; рекомендуется не менее 150.")
                position = bool(re.search(r"(позици[яию] автора|автор счита[её]т|автор убежд[её]н|писатель утверждает)", lower))
                ex1 = bool(re.search(r"(во-первых|первый пример|в тексте|в предложени)", lower))
                ex2 = bool(re.search(r"(во-вторых|второй пример|далее|также автор|ещ[её] один)", lower))
                link = bool(re.search(r"(связ|дополняют|противопоставл|причин|следстви|оба примера)", lower))
                own = bool(re.search(r"(я соглас|я не соглас|разделяю позицию|на мой взгляд|считаю, что)", lower))
                paragraphs = len([p for p in text.splitlines() if p.strip()])
                # Do not score factual/semantic validity from marker words.
                scores.update({
                    "К1": (0, "manual", "Есть маркер позиции автора." if position else "Не найден явный маркер позиции автора. Проверьте её формулировку."),
                    "К2": (0, "manual", f"Маркеры двух примеров: {int(ex1)+int(ex2)}/2; связи: {'есть' if link else 'не найдено'}. Проверить смысл и опору на исходный текст."),
                    "К3": (0, "manual", "Есть маркер своего отношения; проверьте аргумент." if own else "Добавьте своё отношение и аргумент."),
                    "К5": (0, "manual", f"Непустых строк/абзацев: {paragraphs}; логическую связь проверяет эксперт."),
                })
        elif criteria_key in {"math_part2", "physics_part2"}:
            has_formula = bool(re.search(r"(=|sin|cos|log|√|\^|²|/|·|\*)", text))
            has_steps = words >= 10 and (len(text.splitlines()) >= 2 or ";" in text or "." in text)
            scores.update({
                "К1": (0, "manual", f"Маркеры формул: {'есть' if has_formula else 'не найдены'}; шагов: {'есть' if has_steps else 'не найдены'}. Проверьте корректность вывода."),
                "К2": (0, "manual", "Автоматическая проверка промежуточных вычислений и условий не выполняется."),
                "К3": (int(numeric_match is True), "exact" if numeric_match is not None else "manual", "Итог совпал с эталоном." if numeric_match is True else ("Итог не совпал с эталоном." if numeric_match is False else "Эталон итогового ответа не задан.")),
            })
        elif criteria_key == "social_plan_24":
            numbered = re.findall(r"(?m)^\s*\d+[.)]\s+\S.+$", text)
            subpoints = re.findall(r"(?m)^\s*(?:[а-яa-z][.)]|[-•])\s+\S.+$", text, re.I)
            scores["24.1"] = (0, "manual", f"Структура: пунктов {len(numbered)}, подпунктов {len(subpoints)}. Проверьте полноту именно по теме.")
            scores["24.2"] = (0, "manual", "Фактическую точность терминов должен проверить эксперт.")
        elif criteria_key == "english_essay_38":
            paragraphs = len([p for p in text.splitlines() if p.strip()])
            if not 180 <= words <= 275:
                warnings.append(f"Объём: {words} слов; диапазон тренировочной рубрики 180–275.")
            scores["К1"] = (0, "manual", "Проверьте все пункты плана и точность фактов.")
            scores["К2"] = (0, "manual", f"Непустых строк/абзацев: {paragraphs}. Логичность и средства связи требуют проверки.")
        else:
            scores["К1"] = (0, "manual", f"Объём: {words} слов. Сверьте ключевые элементы с эталонным решением.")
            scores["К2"] = (0, "manual", "Проверьте логику, факты и переходы по критериям задания.")
        breakdown = []
        for c in rubric:
            maximum = max(0, int(c["max"]))
            value, assessment, comment = scores.get(c["code"], (0, "manual", str(c.get("desc") or "Требуется ручная проверка.")))
            breakdown.append({
                "code": c["code"], "name": c["name"],
                "score": min(maximum, max(0, value)), "max": maximum,
                "comment": comment, "assessment": assessment,
            })
        total = sum(b["score"] for b in breakdown)
        max_total = sum(b["max"] for b in breakdown)
        manual_count = sum(b["assessment"] == "manual" for b in breakdown)
        assessed_max = sum(b["max"] for b in breakdown if b["assessment"] != "manual")
        return {
            "engine": "local-criteria",
            "model": "Локальная сверка ответа и структурная рубрика",
            "numericMatch": numeric_match,
            "totalScore": total,
            "maxScore": max_total,
            "assessedMaxScore": assessed_max,
            "requiresReview": manual_count > 0,
            "estimated": True,
            "wordCount": words,
            "criteria": breakdown,
            "warnings": warnings,
            "summary": (
                f"Автоматически подтверждено {total} из {assessed_max} проверяемых баллов; полная рубрика — {max_total}. "
                f"Критериев для ручной проверки: {manual_count}. Ноль в непроверенном критерии не означает ошибку и не является экзаменационной оценкой."
            ),
        }


engine = TransformersEngine()
