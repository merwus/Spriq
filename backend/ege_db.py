"""
SQLite-база заданий, эталонных ответов и собранных вариантов ЕГЭ.
Файл создаётся автоматически: backend/ege.db
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from storage_paths import DATA_DIR
from typing import Any, Iterator

DB_PATH = DATA_DIR / "ege.db"


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        # A long catalog update need not block readers of the previous revision.
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                subject TEXT NOT NULL,
                task_number INTEGER NOT NULL,
                part INTEGER NOT NULL,
                year INTEGER NOT NULL,
                source_name TEXT NOT NULL,
                source_url TEXT NOT NULL,
                topic TEXT NOT NULL,
                prompt TEXT NOT NULL,
                options_json TEXT,
                correct_answer TEXT,
                numeric_answer TEXT,
                solution_text TEXT NOT NULL,
                max_points INTEGER NOT NULL DEFAULT 1,
                criteria_key TEXT
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS variants (
                id TEXT PRIMARY KEY,
                subject TEXT NOT NULL,
                title TEXT NOT NULL,
                year INTEGER NOT NULL,
                source_name TEXT NOT NULL,
                source_url TEXT NOT NULL,
                task_ids_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()
    seed_initial_tasks()


def _seed_records() -> list[dict[str, Any]]:
    return [
        # Русский язык
        {
            "id": "rus_2026_4",
            "subject": "russian",
            "task_number": 4,
            "part": 1,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege",
            "topic": "Орфоэпические нормы",
            "prompt": "Укажите слово, в котором ВЕРНО выделена буква, обозначающая ударный гласный звук.",
            "options": ["звОнишь", "красИвее", "тортЫ", "средствА"],
            "correct_answer": "красИвее",
            "numeric_answer": None,
            "solution_text": "Верно: красИвее. Нормативные формы остальных слов: звонИшь, тОрты, срЕдства.",
            "max_points": 1,
            "criteria_key": None,
        },
        {
            "id": "rus_2026_11",
            "subject": "russian",
            "task_number": 11,
            "part": 1,
            "year": 2026,
            "source_name": "РЕШУ ЕГЭ",
            "source_url": "https://rus-ege.sdamgia.ru/",
            "topic": "Правописание Н и НН",
            "prompt": "Укажите слово, в котором пишется две буквы Н.",
            "options": ["жаре..ая рыба", "вяза..ый шарф", "решё..ая задача", "лома..ая линия"],
            "correct_answer": "решё..ая задача",
            "numeric_answer": None,
            "solution_text": "«Решённая» — причастие от глагола совершенного вида «решить», поэтому пишется НН.",
            "max_points": 1,
            "criteria_key": None,
        },
        {
            "id": "rus_2026_27",
            "subject": "russian",
            "task_number": 27,
            "part": 2,
            "year": 2026,
            "source_name": "ФИПИ (критерии К1–К10)",
            "source_url": "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",
            "topic": "Сочинение-рассуждение",
            "prompt": "Напишите сочинение-рассуждение по тексту о роли наставника и личной ответственности ученика. Сформулируйте позицию автора, прокомментируйте её двумя примерами из текста с пояснениями и смысловой связью, выразите своё отношение с аргументом (рекомендуемый объём — от 150 слов).",
            "options": None,
            "correct_answer": None,
            "numeric_answer": None,
            "solution_text": "Проверяется по 10 критериям ФИПИ (К1–К10, макс. 22 первичных балла). Минимум 100 слов. Запрещены комиксы, аниме, манга, фанфики и видеоигры в качестве аргумента.",
            "max_points": 22,
            "criteria_key": "russian_essay_27",
        },
        # Математика профиль
        {
            "id": "mp_2026_4",
            "subject": "math_prof",
            "task_number": 4,
            "part": 1,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege",
            "topic": "Теория вероятностей",
            "prompt": "В сборнике билетов 25 вопросов, 5 из них по теме «Логарифмы». Найдите вероятность того, что в случайно выбранном билете окажется вопрос по логарифмам.",
            "options": None,
            "correct_answer": "0.2",
            "numeric_answer": "0.2",
            "solution_text": "P = 5 / 25 = 0,2.",
            "max_points": 1,
            "criteria_key": None,
        },
        {
            "id": "mp_2026_7",
            "subject": "math_prof",
            "task_number": 7,
            "part": 1,
            "year": 2026,
            "source_name": "РЕШУ ЕГЭ",
            "source_url": "https://math-ege.sdamgia.ru/",
            "topic": "Производная",
            "prompt": "Найдите значение производной функции f(x) = 3x² − 4x + 7 в точке x = 2.",
            "options": None,
            "correct_answer": "8",
            "numeric_answer": "8",
            "solution_text": "f'(x) = 6x − 4. При x = 2: 6·2 − 4 = 8.",
            "max_points": 1,
            "criteria_key": None,
        },
        {
            "id": "mp_2026_13",
            "subject": "math_prof",
            "task_number": 13,
            "part": 2,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",
            "topic": "Уравнения (часть 2)",
            "prompt": "Решите уравнение 2·sin²(x) − sin(x) = 0 и найдите наименьший положительный корень в градусах (запишите его в поле числового ответа, а полное решение — в поле рассуждения).",
            "options": None,
            "correct_answer": "30",
            "numeric_answer": "30",
            "solution_text": "Выносим sin(x): sin(x)·(2·sin(x) − 1) = 0. Серии: x = πk и x = (−1)ⁿ·π/6 + πn. Наименьший положительный корень: π/6 = 30°.",
            "max_points": 2,
            "criteria_key": "math_part2",
        },
        # Математика база
        {
            "id": "mb_2026_1",
            "subject": "math_base",
            "task_number": 1,
            "part": 1,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege",
            "topic": "Прикладные задачи",
            "prompt": "Билет на автобус стоит 48 рублей. Какое максимальное число билетов можно купить на 300 рублей?",
            "options": None,
            "correct_answer": "6",
            "numeric_answer": "6",
            "solution_text": "300 / 48 = 6,25. Целое число билетов — 6.",
            "max_points": 1,
            "criteria_key": None,
        },
        # Информатика (сайт Кабанова)
        {
            "id": "inf_2026_1",
            "subject": "informatics",
            "task_number": 1,
            "part": 1,
            "year": 2026,
            "source_name": "КЕГЭ (сайт А. Кабанова)",
            "source_url": "https://kompege.ru/",
            "topic": "Анализ информационных моделей",
            "prompt": "На графе 5 вершин, сумма степеней всех вершин равна 14. Сколько рёбер содержит этот граф?",
            "options": None,
            "correct_answer": "7",
            "numeric_answer": "7",
            "solution_text": "По лемме о рукопожатиях число рёбер равно половине суммы степеней вершин: 14 / 2 = 7.",
            "max_points": 1,
            "criteria_key": None,
        },
        {
            "id": "inf_2026_14",
            "subject": "informatics",
            "task_number": 14,
            "part": 1,
            "year": 2026,
            "source_name": "КЕГЭ (сайт А. Кабанова)",
            "source_url": "https://kompege.ru/",
            "topic": "Системы счисления",
            "prompt": "Сколько единиц содержится в двоичной записи числа 4³ + 2² − 1?",
            "options": None,
            "correct_answer": "3",
            "numeric_answer": "3",
            "solution_text": "4³ = 64, 2² = 4, 64 + 4 − 1 = 67. В двоичной системе: 67 = 64 + 2 + 1 = 1000011₂ (три единицы).",
            "max_points": 1,
            "criteria_key": None,
        },
        # Физика
        {
            "id": "phys_2026_1",
            "subject": "physics",
            "task_number": 1,
            "part": 1,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege",
            "topic": "Кинематика",
            "prompt": "Тело движется равномерно со скоростью 15 м/с. Какой путь (в метрах) оно пройдёт за 8 секунд?",
            "options": None,
            "correct_answer": "120",
            "numeric_answer": "120",
            "solution_text": "s = v · t = 15 · 8 = 120 м.",
            "max_points": 1,
            "criteria_key": None,
        },
        {
            "id": "phys_2026_22",
            "subject": "physics",
            "task_number": 22,
            "part": 2,
            "year": 2026,
            "source_name": "РЕШУ ЕГЭ",
            "source_url": "https://phys-ege.sdamgia.ru/",
            "topic": "Механика (часть 2)",
            "prompt": "Тело массой 2 кг движется под действием постоянной силы 10 Н из состояния покоя. Найдите кинетическую энергию тела (в Дж) через 3 с. Укажите числовой ответ и полное решение с формулами.",
            "options": None,
            "correct_answer": "225",
            "numeric_answer": "225",
            "solution_text": "a = F/m = 5 м/с², v = at = 15 м/с, E_k = mv²/2 = 2·225/2 = 225 Дж.",
            "max_points": 2,
            "criteria_key": "physics_part2",
        },
        # Химия
        {
            "id": "chem_2026_26",
            "subject": "chemistry",
            "task_number": 26,
            "part": 1,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege",
            "topic": "Растворы и массовая доля",
            "prompt": "В 180 г воды растворили 20 г соли. Найдите массовую долю соли в полученном растворе (в %).",
            "options": None,
            "correct_answer": "10",
            "numeric_answer": "10",
            "solution_text": "m(р-ра) = 180 + 20 = 200 г. ω = 20 / 200 · 100% = 10%.",
            "max_points": 1,
            "criteria_key": None,
        },
        # Биология
        {
            "id": "bio_2026_4",
            "subject": "biology",
            "task_number": 4,
            "part": 1,
            "year": 2026,
            "source_name": "РЕШУ ЕГЭ",
            "source_url": "https://bio-ege.sdamgia.ru/",
            "topic": "Генетика",
            "prompt": "При скрещивании двух гетерозигот (Aa × Aa) при полном доминировании сколько процентов потомков будут иметь рецессивный фенотип (aa)?",
            "options": None,
            "correct_answer": "25",
            "numeric_answer": "25",
            "solution_text": "Расщепление по генотипу 1 AA : 2 Aa : 1 aa. Рецессивный признак проявляется у 1/4 = 25% потомков.",
            "max_points": 1,
            "criteria_key": None,
        },
        # История
        {
            "id": "hist_2026_1",
            "subject": "history",
            "task_number": 1,
            "part": 1,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege",
            "topic": "Даты и события",
            "prompt": "В каком году произошла отмена крепостного права в Российской империи?",
            "options": None,
            "correct_answer": "1861",
            "numeric_answer": "1861",
            "solution_text": "Манифест об отмене крепостного права был подписан Александром II 19 февраля (3 марта) 1861 года.",
            "max_points": 1,
            "criteria_key": None,
        },
        # Обществознание
        {
            "id": "soc_2026_5",
            "subject": "social",
            "task_number": 5,
            "part": 1,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege",
            "topic": "Экономика",
            "prompt": "Выберите верное суждение об инфляции.",
            "options": [
                "Инфляция всегда повышает покупательную способность денег",
                "Гиперинфляция опасна разрушением сбережений и доверия к валюте",
                "Снижение общего уровня цен называется инфляцией",
                "Инфляция не влияет на процентные ставки банков",
            ],
            "correct_answer": "Гиперинфляция опасна разрушением сбережений и доверия к валюте",
            "numeric_answer": None,
            "solution_text": "Инфляция — устойчивый рост общего уровня цен; гиперинфляция подрывает сбережения и расчётную систему.",
            "max_points": 1,
            "criteria_key": None,
        },
        {
            "id": "soc_2026_24",
            "subject": "social",
            "task_number": 24,
            "part": 2,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",
            "topic": "Сложный план (№24)",
            "prompt": "Составьте сложный план по теме «Рыночная экономика» (не менее 3 непосредственно раскрывающих тему пунктов, из которых 3 детализированы в подпунктах).",
            "options": None,
            "correct_answer": None,
            "numeric_answer": None,
            "solution_text": "Обязательные блоки: 1. Признаки рыночной экономики. 2. Основные функции рынка. 3. Преимущества и недостатки (провалы) рынка.",
            "max_points": 4,
            "criteria_key": "social_plan_24",
        },
        # География
        {
            "id": "geo_2026_1",
            "subject": "geography",
            "task_number": 1,
            "part": 1,
            "year": 2026,
            "source_name": "РЕШУ ЕГЭ",
            "source_url": "https://geo-ege.sdamgia.ru/",
            "topic": "Географические координаты",
            "prompt": "Какая река является самой длинной в России?",
            "options": ["Волга", "Обь", "Лена", "Амур"],
            "correct_answer": "Лена",
            "numeric_answer": None,
            "solution_text": "Самая длинная река России (без учёта притоков) — Лена (~4 400 км).",
            "max_points": 1,
            "criteria_key": None,
        },
        # Литература
        {
            "id": "lit_2026_1",
            "subject": "literature",
            "task_number": 1,
            "part": 1,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege",
            "topic": "Роды и жанры",
            "prompt": "Укажите жанр произведения А.С. Грибоедова «Горе от ума».",
            "options": None,
            "correct_answer": "комедия",
            "numeric_answer": None,
            "solution_text": "«Горе от ума» — стихотворная комедия в четырёх действиях.",
            "max_points": 1,
            "criteria_key": None,
        },
        # Английский язык
        {
            "id": "en_2026_38",
            "subject": "english",
            "task_number": 38,
            "part": 2,
            "year": 2026,
            "source_name": "ФИПИ",
            "source_url": "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",
            "topic": "Эссе-проект (№38)",
            "prompt": "Write a 200–250 word report on why students use online study apps: introduction, 2–3 facts, 1–2 comparisons with comments, a problem and its solution, and your conclusion.",
            "options": None,
            "correct_answer": None,
            "numeric_answer": None,
            "solution_text": "Оценивается по критериям К1–К5 (макс. 14 баллов), объём 200–250 слов (±10%).",
            "max_points": 14,
            "criteria_key": "english_essay_38",
        },
    ]


def seed_initial_tasks() -> None:
    records = _seed_records()
    with get_conn() as conn:
        for r in records:
            conn.execute(
                """
                INSERT OR IGNORE INTO tasks (
                    id, subject, task_number, part, year, source_name, source_url,
                    topic, prompt, options_json, correct_answer, numeric_answer,
                    solution_text, max_points, criteria_key
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    r["id"],
                    r["subject"],
                    r["task_number"],
                    r["part"],
                    r["year"],
                    r["source_name"],
                    r["source_url"],
                    r["topic"],
                    r["prompt"],
                    json.dumps(r["options"], ensure_ascii=False) if r["options"] else None,
                    r["correct_answer"],
                    r["numeric_answer"],
                    r["solution_text"],
                    r["max_points"],
                    r["criteria_key"],
                ),
            )
        conn.commit()


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "subject": row["subject"],
        "taskNumber": row["task_number"],
        "part": row["part"],
        "year": row["year"],
        "sourceName": row["source_name"],
        "sourceUrl": row["source_url"],
        "topic": row["topic"],
        "prompt": row["prompt"],
        "options": json.loads(row["options_json"]) if row["options_json"] else None,
        "correctAnswer": row["correct_answer"],
        "numericAnswer": row["numeric_answer"],
        "solutionText": row["solution_text"],
        "maxPoints": row["max_points"],
        "criteriaKey": row["criteria_key"],
    }


def upsert_tasks(items: list[dict[str, Any]]) -> int:
    added = 0
    with get_conn() as conn:
        for r in items:
            cur = conn.execute(
                """
                INSERT OR IGNORE INTO tasks (
                    id, subject, task_number, part, year, source_name, source_url,
                    topic, prompt, options_json, correct_answer, numeric_answer,
                    solution_text, max_points, criteria_key
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    r["id"],
                    r["subject"],
                    r["task_number"],
                    r["part"],
                    r["year"],
                    r["source_name"],
                    r["source_url"],
                    r["topic"],
                    r["prompt"],
                    json.dumps(r.get("options"), ensure_ascii=False) if r.get("options") else None,
                    r.get("correct_answer"),
                    r.get("numeric_answer"),
                    r.get("solution_text", ""),
                    r.get("max_points", 1),
                    r.get("criteria_key"),
                ),
            )
            if cur.rowcount > 0:
                added += 1
        conn.commit()
    return added


def get_task_by_id(task_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        return _row_to_dict(row) if row else None


def query_tasks(
    subject: str | None = None,
    task_number: int | None = None,
    part: int | None = None,
) -> list[dict[str, Any]]:
    sql = "SELECT * FROM tasks WHERE 1=1"
    params: list[Any] = []
    if subject and subject != "all":
        sql += " AND subject = ?"
        params.append(subject)
    if task_number is not None:
        sql += " AND task_number = ?"
        params.append(task_number)
    if part is not None:
        sql += " AND part = ?"
        params.append(part)
    sql += " ORDER BY year DESC, task_number ASC"
    with get_conn() as conn:
        rows = conn.execute(sql, params).fetchall()
        return [_row_to_dict(r) for r in rows]


def save_variant(
    variant_id: str,
    subject: str,
    title: str,
    year: int,
    source_name: str,
    source_url: str,
    task_ids: list[str],
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO variants (
                id, subject, title, year, source_name, source_url, task_ids_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                variant_id,
                subject,
                title,
                year,
                source_name,
                source_url,
                json.dumps(task_ids, ensure_ascii=False),
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()
