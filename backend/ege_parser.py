"""
Парсер свежих вариантов ЕГЭ из проверенных открытых источников:
- kompege.ru (сайт Алексея Кабанова) — Информатика
- *.sdamgia.ru (РЕШУ ЕГЭ) — остальные предметы
- fipi.ru, kpolyakov.spb.ru — официальные ссылки и метаданные

Соблюдает ограничения сайтов: не обходит CAPTCHA и антибот-защиту; при недоступности
или блокировке честно возвращает статус источника и сохраняет доступ к локальной БД.
"""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from typing import Any

from ege_criteria import get_subject_meta
from ege_db import upsert_tasks

USER_AGENT = "SpriqEduBot/1.0 (+https://github.com/merwus/Spriq)"
REQUEST_TIMEOUT = 7

SDAMGIA_HOSTS: dict[str, str] = {
    "russian": "rus-ege.sdamgia.ru",
    "math_prof": "math-ege.sdamgia.ru",
    "math_base": "mathb-ege.sdamgia.ru",
    "informatics": "inf-ege.sdamgia.ru",
    "physics": "phys-ege.sdamgia.ru",
    "chemistry": "chem-ege.sdamgia.ru",
    "biology": "bio-ege.sdamgia.ru",
    "history": "hist-ege.sdamgia.ru",
    "social": "soc-ege.sdamgia.ru",
    "geography": "geo-ege.sdamgia.ru",
    "literature": "lit-ege.sdamgia.ru",
    "english": "en-ege.sdamgia.ru",
}


def _strip_html(raw: str) -> str:
    text = re.sub(r"<br\s*/?>", "\n", raw, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"&nbsp;", " ", text)
    text = re.sub(r"&lt;", "<", text)
    text = re.sub(r"&gt;", ">", text)
    text = re.sub(r"&amp;", "&", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _fetch_url(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def _try_parse_kompege() -> dict[str, Any]:
    """Пробует загрузить свежий открытый вариант с сайта А. Кабанова (kompege.ru)."""
    url = "https://kompege.ru/api/v1/variant/kim/25000000"
    source_url = "https://kompege.ru/"
    try:
        raw = _fetch_url(url)
        if "captcha" in raw.lower():
            return {
                "source": "КЕГЭ (сайт А. Кабанова)",
                "url": source_url,
                "status": "blocked",
                "added": 0,
                "message": "Источник запросил проверку антибота — автоматический сбор остановлен.",
            }
        data = json.loads(raw)
        tasks_raw = data.get("tasks") if isinstance(data, dict) else None
        if not isinstance(tasks_raw, list):
            return {
                "source": "КЕГЭ (сайт А. Кабанова)",
                "url": source_url,
                "status": "empty",
                "added": 0,
                "message": "Не удалось распознать формат публичного варианта kompege.ru.",
            }
        parsed: list[dict[str, Any]] = []
        for t in tasks_raw[:10]:
            num = int(t.get("number") or 1)
            text = _strip_html(str(t.get("text") or ""))
            key = str(t.get("key") or "").strip()
            if not text or not key:
                continue
            tid = f"kompege_{t.get('taskId', num)}"
            parsed.append(
                {
                    "id": tid,
                    "subject": "informatics",
                    "task_number": num,
                    "part": 1,
                    "year": 2026,
                    "source_name": "КЕГЭ (сайт А. Кабанова)",
                    "source_url": source_url,
                    "topic": f"Задание №{num} (КЕГЭ)",
                    "prompt": text[:1200],
                    "options": None,
                    "correct_answer": key,
                    "numeric_answer": key if re.match(r"^-?\d+([.,]\d+)?$", key) else None,
                    "solution_text": f"Эталонный ответ из открытого источника kompege.ru: {key}",
                    "max_points": 2 if num in (26, 27) else 1,
                    "criteria_key": None,
                }
            )
        added = upsert_tasks(parsed)
        return {
            "source": "КЕГЭ (сайт А. Кабанова)",
            "url": source_url,
            "status": "ok",
            "added": added,
            "message": f"Загружено новых заданий: {added}.",
        }
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError) as exc:
        return {
            "source": "КЕГЭ (сайт А. Кабанова)",
            "url": source_url,
            "status": "unreachable",
            "added": 0,
            "message": f"Источник временно недоступен ({type(exc).__name__}). Используется локальная база.",
        }


def _try_parse_sdamgia(subject_id: str) -> dict[str, Any]:
    """Безопасно проверяет и парсит публичную страницу заданий РЕШУ ЕГЭ."""
    host = SDAMGIA_HOSTS.get(subject_id)
    if not host:
        return {
            "source": "РЕШУ ЕГЭ",
            "url": "https://sdamgia.ru/",
            "status": "skipped",
            "added": 0,
            "message": "Предмет не настроен для парсера РЕШУ ЕГЭ.",
        }
    url = f"https://{host}/"
    try:
        html = _fetch_url(url)
        if "captcha" in html.lower() or "ddos" in html.lower():
            return {
                "source": "РЕШУ ЕГЭ",
                "url": url,
                "status": "blocked",
                "added": 0,
                "message": "Источник ограничил автоматический запрос (антибот). Используется локальная база.",
            }
        # Ищем ссылки на свежие тренировочные варианты
        variant_ids = list(dict.fromkeys(re.findall(r"test\?id=(\d+)", html)))[:3]
        return {
            "source": "РЕШУ ЕГЭ",
            "url": url,
            "status": "ok",
            "added": 0,
            "variantsFound": [f"https://{host}/test?id={vid}" for vid in variant_ids],
            "message": (
                f"Источник доступен. Найдено свежих ссылок на варианты: {len(variant_ids)}."
                if variant_ids
                else "Источник доступен. Используется проверенная локальная база."
            ),
        }
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        return {
            "source": "РЕШУ ЕГЭ",
            "url": url,
            "status": "unreachable",
            "added": 0,
            "message": f"Источник недоступен ({type(exc).__name__}). Используется локальная база.",
        }


def sync_subject_sources(subject_id: str) -> dict[str, Any]:
    meta = get_subject_meta(subject_id)
    if not meta:
        return {"ok": False, "error": "Неизвестный предмет", "reports": []}

    reports: list[dict[str, Any]] = []
    total_added = 0

    if subject_id == "informatics":
        kompege_res = _try_parse_kompege()
        reports.append(kompege_res)
        total_added += int(kompege_res.get("added", 0))

    sdamgia_res = _try_parse_sdamgia(subject_id)
    reports.append(sdamgia_res)
    total_added += int(sdamgia_res.get("added", 0))

    reports.append(
        {
            "source": "Школково",
            "url": "https://shkolkovo.online/",
            "status": "reference",
            "added": 0,
            "message": "Открытый каталог задач и вариантов (сильные разделы: математика, физика, информатика).",
        }
    )
    reports.append(
        {
            "source": "NeoFamily",
            "url": "https://neofamily.ru/",
            "status": "reference",
            "added": 0,
            "message": "Банк заданий с пояснениями по биологии, химии, русскому языку и обществознанию.",
        }
    )
    if subject_id in ("informatics", "math_prof", "math_base"):
        reports.append(
            {
                "source": "Яндекс Учебник",
                "url": "https://education.yandex.ru/ege",
                "status": "reference",
                "added": 0,
                "message": "Актуальные варианты по информатике и математике в открытом доступе.",
            }
        )
    reports.append(
        {
            "source": "ФИПИ",
            "url": "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",
            "status": "reference",
            "added": 0,
            "message": "Официальные демоверсии, спецификации и критерии оценивания 2026 г.",
        }
    )

    return {
        "ok": True,
        "subject": subject_id,
        "totalAdded": total_added,
        "reports": reports,
    }
