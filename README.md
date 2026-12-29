# Spriq

Кроссплатформенная веб-платформа интеллектуальных спринтов, микрообучения и подготовки к защите учебных и рабочих проектов на базе **бесплатных открытых моделей Hugging Face Transformers** (без использования Qwen API).

## Модули

- **Обзор** — дашборд прогресса, серия дней, тепловая карта активности за 4 недели и статус backend-движка.
- **Спринт-защита** — загрузка TXT/MD/кода (и PDF/DOCX через Python backend), режимы строгости (*Спокойный*, *Строгий рецензент*, *Комиссия ГЭК*), активное припоминание («Показать ответ»), отметка сложных вопросов, экспорт в Markdown и печать в PDF.
- **Быстрая математика** — процедурный генератор задач (устный счёт, умножение, проценты, уравнения, степени), горячие клавиши `1–4` / `Enter`, серия и партнёрский пример с `erid` (в режиме Free).
- **Экспресс-ЕГЭ** — задания по русскому языку и профильной математике (1 часть) с разбором правил.
- **Программирование** — 7 языков (Python, SQL, TypeScript, Go, Rust, C++, Java): теория, практика, SQLite WASM и пошаговые подсказки ИИ.
- **Мини-игры** — полноценные шахматы по правилам FIDE (на `chess.js`) и морской бой 10×10 против тактического бота.
- **Профиль** — переключатель **Spriq Free ↔ Spriq Pro**, светлая/тёмная тема, статистика и личная колода сложных вопросов.

## Запуск фронтенда (React + Vite + TypeScript)

```powershell
cd C:\spriq
npm install
npm run dev
```

Приложение откроется на `http://localhost:5173`. Все данные сохраняются локально в браузере, а модули работают даже без запущенного backend (через встроенный NLP-анализатор).

## Запуск Python-бэкенда (Hugging Face Transformers)

```powershell
cd C:\spriq\backend
python -m pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

По умолчанию сервер стартует мгновенно в режиме `local-nlp` и принимает PDF/DOCX в оперативной памяти (без сохранения файлов на диск, 152-ФЗ).

Чтобы включить генерацию через открытые веса **Hugging Face Transformers** (например, `HuggingFaceTB/SmolLM2-1.7B-Instruct` или `IlyaGusev/saiga_llama3_8b` и `cointegrated/rubert-tiny-toxicity`):

```powershell
$env:SPRIQ_ENABLE_TRANSFORMERS="true"
$env:HF_GEN_MODEL="HuggingFaceTB/SmolLM2-1.7B-Instruct"
$env:HF_TOXICITY_MODEL="cointegrated/rubert-tiny-toxicity"
uvicorn main:app --port 8000
```

## Сборка для продакшена

```powershell
npm run build
```
