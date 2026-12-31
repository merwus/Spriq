"""Authoring payload validation. Drafts may be incomplete but never malformed.

Limits apply to UTF-8 JSON bytes and every nested field. Only recognised content
fields are persisted; ownership, statistics and lifecycle are server-derived.
"""
from __future__ import annotations

import json
import re
from typing import Any, Callable
from urllib.parse import urlsplit

MAX_COURSE_BYTES = 1024 * 1024
MAX_MODULES = 40
MAX_STEPS = 300
MAX_QUESTIONS = 40
ID_RE = re.compile(r"[A-Za-z0-9_-]{1,80}\Z")
ASSET_RE = re.compile(r"/api/course-assets/[0-9a-f]{32}\Z")
COLOR_RE = re.compile(r"#[0-9a-fA-F]{6}\Z")
LEVELS = {"Базовый", "Средний", "Продвинутый"}
STEP_TYPES = {"theory", "quiz", "short_answer", "flashcards", "matching", "ordering",
              "fill_blank", "checklist", "code", "media", "resource", "assignment", "assessment"}
LANGUAGES = {"javascript", "typescript", "python", "sql"}
MEDIA_KINDS = {"image", "audio", "video", "link"}
QUESTION_KINDS = {"single", "multi", "short"}
# Read-only course fields may occur when an older client submits an entire
# course object. They are intentionally discarded, never trusted.
READ_ONLY = {"author", "authorUserId", "learnersCount", "updatedAt", "createdAt",
             "isUserCreated", "isServerBacked", "ratingAvg", "ratingCount",
             "commentsCount", "status", "visibility", "revision",
             "publishedRevision", "publishedAt", "publishedVisibility", "hasPublishedVersion"}
COURSE_FIELDS = {"id", "title", "description", "category", "level", "accent", "modules",
                 "keywords", "objectives", "prerequisites", "audience", "estimatedMinutes"}
STEP_FIELDS = {"id", "title", "type", "body", "hint", "explanation", "keyPoints",
               "resourceUrl", "options", "correctIndex", "multiSelect", "correctIndices",
               "acceptedAnswers", "pairs", "orderedItems", "blankTemplate", "checklistItems",
               "lang", "starterCode", "expectedOutput", "sqlSolution", "mediaUrl", "mediaKind",
               "mediaAlt", "transcript", "resourceLabel", "rubric", "sampleAnswer",
               "questions", "passPercent", "estimatedMinutes"}
QUESTION_FIELDS = {"id", "prompt", "options", "correctIndices", "explanation", "kind", "acceptedAnswers"}


class CourseValidationError(ValueError):
    def __init__(self, path: str, message: str):
        super().__init__(f"{path}: {message}")
        self.path = path
        self.message = message


class CourseTooLarge(ValueError):
    pass


def _error(path: str, message: str):
    raise CourseValidationError(path, message)


def _unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            _error("json", "Повторяющийся ключ JSON.")
        result[key] = value
    return result


def decode_course_payload(raw: bytes) -> dict[str, Any]:
    if len(raw) > MAX_COURSE_BYTES:
        raise CourseTooLarge("Размер JSON превышает 1 МиБ.")
    try:
        data = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique_pairs,
                          parse_constant=lambda _: _error("json", "Неконечное число."))
    except (UnicodeError, json.JSONDecodeError, RecursionError) as exc:
        _error("json", "Требуется корректный UTF-8 JSON.")
    return _object(data, "course")


def json_bytes(value: Any) -> bytes:
    try:
        raw = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    except (ValueError, UnicodeError, RecursionError):
        _error("json", "Недопустимый JSON.")
    if len(raw) > MAX_COURSE_BYTES:
        raise CourseTooLarge("Размер JSON превышает 1 МиБ.")
    return raw


def _object(value: Any, path: str, allowed: set[str] | None = None) -> dict:
    if type(value) is not dict:
        _error(path, "Ожидается объект.")
    if allowed is not None and set(value) - allowed:
        _error(path, "Неизвестные поля: " + ", ".join(sorted(set(value) - allowed)))
    return value


def _text(value: Any, path: str, limit: int, required: bool = False, trim: bool = True) -> str:
    if type(value) is not str:
        _error(path, "Ожидается строка.")
    if len(value) > limit:
        _error(path, f"Не более {limit} символов.")
    # Allow line breaks/tabs in learning text but no NUL or invisible C0/C1 controls.
    if any(ord(c) < 32 and c not in "\t\n\r" or 0x7f <= ord(c) <= 0x9f for c in value):
        _error(path, "Управляющие символы запрещены.")
    result = value.strip() if trim else value
    if required and not result.strip():
        _error(path, "Поле не может быть пустым при публикации.")
    return result


def _integer(value: Any, path: str, lower: int, upper: int) -> int:
    if type(value) is not int or not lower <= value <= upper:
        _error(path, f"Ожидается целое число от {lower} до {upper}.")
    return value


def _enum(value: Any, path: str, values: set[str]) -> str:
    if type(value) is not str or value not in values:
        _error(path, "Недопустимое значение.")
    return value


def _items(value: Any, path: str, cap: int) -> list:
    if type(value) is not list:
        _error(path, "Ожидается массив.")
    if len(value) > cap:
        _error(path, f"Не более {cap} элементов.")
    return value


def _norm(value: str) -> str:
    return ' '.join(value.casefold().replace('ё', 'е').split())


def _strings(value: Any, path: str, cap: int, char_cap: int,
             publish: bool, unique: bool = False) -> list[str]:
    result = [_text(x, f"{path}[{i}]", char_cap, publish) for i, x in enumerate(_items(value, path, cap))]
    if unique:
        nonempty = [_norm(x) for x in result if x]
        if len(set(nonempty)) != len(nonempty):
            _error(path, "Повторяющиеся значения.")
    return result


def _id(value: Any, path: str, seen: set[str] | None = None) -> str:
    if type(value) is not str or not ID_RE.fullmatch(value):
        _error(path, "ID: 1–80 символов, латинские буквы, цифры, _ или -.")
    if seen is not None:
        if value in seen:
            _error(path, "Повторяющийся ID в программе.")
        seen.add(value)
    return value


def _url(value: Any, path: str) -> str:
    text = _text(value, path, 2048)
    if not text or ASSET_RE.fullmatch(text):
        return text
    if any(c.isspace() or c in "\\<>\"" for c in text):
        _error(path, "Некорректный адрес.")
    try:
        url = urlsplit(text)
        if url.scheme != "https" or not url.hostname or url.username is not None or url.password is not None:
            _error(path, "Разрешены только HTTPS-ссылки без логина и пароля или вложения курса.")
        # Access the parsed port to catch malformed port syntax.
        _ = url.port
    except ValueError:
        _error(path, "Некорректный HTTPS-адрес.")
    return text


def _indices(value: Any, path: str, options: list[str], publish: bool) -> list[int]:
    result = [_integer(x, f"{path}[{i}]", 0, 19) for i, x in enumerate(_items(value, path, 20))]
    if len(result) != len(set(result)):
        _error(path, "Повторяющиеся индексы.")
    if (options or publish) and any(x >= len(options) for x in result):
        _error(path, "Индекс ответа не соответствует варианту.")
    return result


def _require_list(value: list, path: str, minimum: int, publish: bool):
    if publish and len(value) < minimum:
        _error(path, f"При публикации требуется не менее {minimum} элементов.")


def _question(raw: Any, path: str, publish: bool, seen: set[str]) -> dict:
    q = _object(raw, path, QUESTION_FIELDS)
    result = {"id": _id(q.get("id"), path + ".id", seen),
              "prompt": _text(q.get("prompt", ""), path + ".prompt", 5000, publish),
              "explanation": _text(q.get("explanation", ""), path + ".explanation", 5000, publish)}
    raw_indices = q.get("correctIndices", [])
    inferred_kind = "multi" if isinstance(raw_indices, list) and len(raw_indices) > 1 else "single"
    kind = _enum(q.get("kind", inferred_kind), path + ".kind", QUESTION_KINDS)
    options = _strings(q.get("options", []), path + ".options", 20, 1000, publish and kind != "short", True)
    indices = _indices(q.get("correctIndices", []), path + ".correctIndices", options, publish)
    result.update(kind=kind, options=options, correctIndices=indices)
    if "acceptedAnswers" in q:
        result["acceptedAnswers"] = _strings(q["acceptedAnswers"], path + ".acceptedAnswers", 100, 1000, publish and kind == "short", True)
    if publish:
        if kind == "short":
            _require_list(result.get("acceptedAnswers", []), path + ".acceptedAnswers", 1, True)
            if options or indices:
                _error(path, "Краткий ответ не должен содержать варианты и индексы.")
        else:
            _require_list(options, path + ".options", 2, True)
            if not indices or (kind == "single" and len(indices) != 1):
                _error(path + ".correctIndices", "Укажите корректные ответы.")
    return result


def _step(raw: Any, path: str, publish: bool, seen: set[str]) -> dict:
    step = _object(raw, path, STEP_FIELDS)
    kind = _enum(step.get("type"), path + ".type", STEP_TYPES)
    result = {"id": _id(step.get("id"), path + ".id", seen),
              "type": kind, "title": _text(step.get("title", ""), path + ".title", 140, publish),
              "body": _text(step.get("body", ""), path + ".body", 20000, publish, False)}
    string_limits = {"hint": 5000, "explanation": 5000, "blankTemplate": 20000,
                     "starterCode": 20000, "expectedOutput": 20000, "sqlSolution": 20000,
                     "mediaAlt": 1000, "transcript": 20000, "resourceLabel": 140,
                     "sampleAnswer": 20000}
    for key, limit in string_limits.items():
        if key in step:
            result[key] = _text(step[key], path + "." + key, limit, False,
                                key not in {"starterCode", "expectedOutput", "sqlSolution", "blankTemplate", "transcript", "sampleAnswer"})
    for key in ("resourceUrl", "mediaUrl"):
        if key in step:
            result[key] = _url(step[key], path + "." + key)
    arrays = {"keyPoints": (100, 1500, False), "options": (20, 1000, True),
              "acceptedAnswers": (100, 1000, True), "orderedItems": (100, 1000, True),
              "checklistItems": (100, 1500, True), "rubric": (100, 1500, True)}
    for key, (cap, chars, unique) in arrays.items():
        if key in step:
            result[key] = _strings(step[key], path + "." + key, cap, chars, publish, unique)
    if "multiSelect" in step:
        if type(step["multiSelect"]) is not bool:
            _error(path + ".multiSelect", "Ожидается логическое значение.")
        result["multiSelect"] = step["multiSelect"]
    options = result.get("options", [])
    if "correctIndex" in step:
        idx = _integer(step["correctIndex"], path + ".correctIndex", 0, 19)
        if (options or publish) and idx >= len(options):
            _error(path + ".correctIndex", "Индекс ответа не соответствует варианту.")
        result["correctIndex"] = idx
    if "correctIndices" in step:
        result["correctIndices"] = _indices(step["correctIndices"], path + ".correctIndices", options, publish)
    if "pairs" in step:
        pairs = []
        for i,pair in enumerate(_items(step["pairs"], path + ".pairs", 100)):
            p = _object(pair, f"{path}.pairs[{i}]", {"left", "right"})
            pairs.append({side: _text(p.get(side, ""), f"{path}.pairs[{i}].{side}", 1500, publish) for side in ("left", "right")})
        if kind == "matching":
            for side in ("left", "right"):
                words = [_norm(p[side]) for p in pairs if p[side]]
                if len(set(words)) != len(words):
                    _error(path + ".pairs", "Значения каждой стороны сопоставления должны быть уникальны.")
        result["pairs"] = pairs
    if "lang" in step:
        result["lang"] = _enum(step["lang"], path + ".lang", LANGUAGES)
    if "mediaKind" in step:
        result["mediaKind"] = _enum(step["mediaKind"], path + ".mediaKind", MEDIA_KINDS)
    if "estimatedMinutes" in step:
        result["estimatedMinutes"] = _integer(step["estimatedMinutes"], path + ".estimatedMinutes", 1, 1440)
    if "passPercent" in step:
        result["passPercent"] = _integer(step["passPercent"], path + ".passPercent", 1, 100)
    if "questions" in step:
        result["questions"] = [_question(q, f"{path}.questions[{i}]", publish, seen)
                               for i,q in enumerate(_items(step["questions"], path + ".questions", MAX_QUESTIONS))]
    if not publish:
        return result

    if kind == "quiz":
        _require_list(options, path + ".options", 2, True)
        if result.get("multiSelect"):
            _require_list(result.get("correctIndices", []), path + ".correctIndices", 1, True)
        elif "correctIndex" not in result:
            _error(path + ".correctIndex", "Укажите правильный ответ.")
    elif kind == "short_answer":
        _require_list(result.get("acceptedAnswers", []), path + ".acceptedAnswers", 1, True)
    elif kind in {"flashcards", "matching"}:
        _require_list(result.get("pairs", []), path + ".pairs", 2 if kind == "matching" else 1, True)
    elif kind == "ordering":
        _require_list(result.get("orderedItems", []), path + ".orderedItems", 2, True)
    elif kind == "fill_blank":
        template = result.get("blankTemplate", "")
        blanks = re.findall(r"\{\{([^{}]+)\}\}", template)
        rest = re.sub(r"\{\{[^{}]+\}\}", "", template)
        if not blanks or any(not word.strip() for word in blanks) or "{{" in rest or "}}" in rest:
            _error(path + ".blankTemplate", "Добавьте корректные пропуски {{ответ}}.")
    elif kind == "checklist":
        _require_list(result.get("checklistItems", []), path + ".checklistItems", 1, True)
    elif kind == "code":
        lang = result.get("lang")
        if not lang:
            _error(path + ".lang", "Укажите язык.")
        if lang == "sql" and not result.get("sqlSolution", "").strip():
            _error(path + ".sqlSolution", "Укажите эталонный SQL-запрос.")
        if lang != "sql" and "expectedOutput" not in result:
            _error(path + ".expectedOutput", "Укажите ожидаемый вывод (может быть пустой).")
    elif kind == "media":
        if not result.get("mediaUrl") or not result.get("mediaKind"):
            _error(path + ".mediaUrl", "Добавьте медиа и его тип.")
        if result["mediaKind"] == "image" and not result.get("mediaAlt", "").strip():
            _error(path + ".mediaAlt", "Добавьте текстовое описание изображения.")
    elif kind == "resource":
        if not result.get("resourceUrl"):
            _error(path + ".resourceUrl", "Добавьте ссылку или вложение.")
    elif kind == "assignment":
        _require_list(result.get("rubric", []), path + ".rubric", 1, True)
        if not result.get("sampleAnswer", "").strip():
            _error(path + ".sampleAnswer", "Добавьте образец ответа.")
    elif kind == "assessment":
        _require_list(result.get("questions", []), path + ".questions", 1, True)
        if "passPercent" not in result:
            _error(path + ".passPercent", "Укажите проходной процент.")
    return result


def validate_course(course: Any, *, publish: bool = False,
                    asset_check: Callable[[str, str], bool] | None = None) -> dict:
    json_bytes(course)
    data = _object(course, "course", COURSE_FIELDS | READ_ONLY | {"expectedRevision"})
    cid = _id(data.get("id"), "course.id")
    result = {
        "id": cid,
        "title": _text(data.get("title", ""), "course.title", 140, publish),
        "description": _text(data.get("description", ""), "course.description", 1500, publish),
        "category": _text(data.get("category", "Программирование"), "course.category", 60, publish),
        "level": _enum(data.get("level", "Базовый"), "course.level", LEVELS),
        "accent": _text(data.get("accent", "#0891b2"), "course.accent", 7, True),
        "keywords": _strings(data.get("keywords", []), "course.keywords", 20, 32, publish, True),
    }
    if not COLOR_RE.fullmatch(result["accent"]):
        _error("course.accent", "Ожидается цвет #RRGGBB.")
    if publish and len(result["title"]) < 3:
        _error("course.title", "Введите не менее трёх символов.")
    for key in ("objectives", "prerequisites"):
        if key in data:
            result[key] = _strings(data[key], "course." + key, 100, 1500, publish)
    if "audience" in data:
        result["audience"] = _text(data["audience"], "course.audience", 1500)
    if "estimatedMinutes" in data:
        result["estimatedMinutes"] = _integer(data["estimatedMinutes"], "course.estimatedMinutes", 1, 100000)
    seen: set[str] = {cid}
    modules = []
    step_count = 0
    for i, raw_module in enumerate(_items(data.get("modules", []), "course.modules", MAX_MODULES)):
        path = f"course.modules[{i}]"
        module = _object(raw_module, path, {"id", "title", "goal", "steps"})
        m = {"id": _id(module.get("id"), path + ".id", seen),
             "title": _text(module.get("title", ""), path + ".title", 140, publish)}
        if "goal" in module:
            m["goal"] = _text(module["goal"], path + ".goal", 1500)
        raw_steps = _items(module.get("steps", []), path + ".steps", MAX_STEPS)
        step_count += len(raw_steps)
        if step_count > MAX_STEPS:
            _error("course.modules", f"Не более {MAX_STEPS} шагов на программу.")
        _require_list(raw_steps, path + ".steps", 1, publish)
        m["steps"] = [_step(s, f"{path}.steps[{j}]", publish, seen) for j,s in enumerate(raw_steps)]
        modules.append(m)
    _require_list(modules, "course.modules", 1, publish)
    result["modules"] = modules
    if asset_check is not None:
        for i, module in enumerate(modules):
            for j, step in enumerate(module["steps"]):
                for key in ("resourceUrl", "mediaUrl"):
                    url = step.get(key, "")
                    if ASSET_RE.fullmatch(url) and not asset_check(cid, url):
                        _error(f"course.modules[{i}].steps[{j}].{key}", "Вложение не существует или относится к другой программе.")
    json_bytes(result)
    return result
