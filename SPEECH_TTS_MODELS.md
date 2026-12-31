# Локальный нейросинтез речи SPRIQ (Piper)

Синтез выполняется на локальной машине сервера, без облачной отправки текста и без скачивания моделей при пользовательском запросе. Piper запускается как отдельный необязательный процесс из `backend/.speech-venv`. В основной backend не импортируются Piper, ONNX Runtime или Transformers.

## Установка и проверка

Требуется установленный в отдельном окружении **Piper 1.9.3**:

```powershell
py -3.14 -m venv backend/.speech-venv
backend/.speech-venv/Scripts/python.exe -m pip install "piper-tts[zh]==1.9.3"
backend/.speech-venv/Scripts/python.exe scripts/setup_speech_voices.py
backend/.speech-venv/Scripts/python.exe scripts/setup_speech_voices.py --verify-only
```

На Linux путь Python в venv — `backend/.speech-venv/bin/python`. Установка явная и зависит от наличия сети, места (примерно 540 MB установленных голосовых весов и вспомогательных моделей, плюс venv) и совместимости пакетов с Python/системой.

- `backend/speech_tts_manifest.json`: точные неизменяемые ревизии, размер каждого файла и SHA-256, происхождение и licence metadata.
- Установщик сначала проверяет существующие файлы. Новая загрузка пишется во временный файл; заменяет исходный только после проверки размера и SHA-256. Архив g2pW распаковывается выборочно: только заранее утверждённые обычные файлы, без ссылок и путей выхода из папки. Каждая извлечённая часть также сверяется с фиксированным SHA-256.
- `backend/speech_models/tts` — локальные веса, конфигурации, оригинальные MODEL_CARD и синтетические диагностические WAV. Не включать в Git или репозиторий пользовательские аудио/веса.
- `get_tts_voices()` возвращает доступность установленной модели и настоящий BCP-47 голос. `synthesize(text, locale, rate)` возвращает mono PCM 16-bit/22.05 kHz WAV или явную ошибку, а не скрытый переход к иному языку.
- До 500 Unicode-символов, скорость 0,65–1,3. Ввод через stdin; no shell, никаких текстовых параметров командной строки. Процесс ограничен 60 секундами и двумя потоками ONNX; внешние сетевые подключения блокируются, HF/Transformers offline. Кэш PCM ограничен 48 записями и 24 MiB и существует только в памяти; временный WAV удаляется.
- Малые файлы моделей проверяются полностью при каждом обращении; большие веса проверяются по SHA-256 при первом использовании, изменении метаданных или выборок начала/середины/конца и минимум каждые 5 минут. Это защита от распространённой локальной порчи, а не гарантия против злоумышленника с правом переписать сам backend.

## Голоса и лицензии

Официальные модельные карточки использованной ревизии `8d2c956a41f53fda9e69322732b123196795ab29` репозитория [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/8d2c956a41f53fda9e69322732b123196795ab29). Лицензия оболочки репозитория не подменяет лицензии отдельных наборов данных и базовых моделей.

| Фактический locale | Модель | Dataset / база по карточке |
|---|---|---|
| en-US | [Joe (medium)](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/en/en_US/joe/medium/MODEL_CARD) | OHF-Voice voice-datasets CC0 / rdh CC0 |
| en-GB | [Cori (medium)](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/en/en_GB/cori/medium/MODEL_CARD) | Hi-Fi TTS Dataset CC BY 4.0 / hifi_tts_92 CC BY 4.0; RP English phonemization |
| de-DE | [Thorsten (medium)](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/de/de_DE/thorsten/medium/MODEL_CARD) | Thorsten Müller / Thorsten-Voice CC0 / rdh CC0 |
| es-ES | [Davefx (medium)](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/es/es_ES/davefx/medium/MODEL_CARD) | OHF-Voice voice-datasets CC0 / rdh CC0 |
| fr-FR | [Gilles (medium)](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/fr/fr_FR/gilles/medium/MODEL_CARD) | CSS10 French / Gilles G. Le Blanc CC0 / rdh CC0 |
| zh-CN | [Chaowen (medium)](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/zh/zh_CN/chaowen/medium/MODEL_CARD) | OHF-Voice voice-datasets CC0 / hifi_tts_92 CC BY 4.0; pinyin through g2pW |

Атрибуция CC BY 4.0 (Cori и базовая модель Chaowen): Hi-Fi Multi-Speaker English TTS Dataset, NVIDIA Corporation; E. Bakhturina, V. Lavrukhin, B. Ginsburg, Y. Zhang, Interspeech 2021 [paper](https://arxiv.org/abs/2104.01497), [dataset OpenSLR 109](https://www.openslr.org/109/). Reader 92 — Cori Samuel, volunteer LibriVox reader. Использованы опубликованные Piper fine-tuned variants; SPRIQ генерирует новые синтетические примеры. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Оригинальные карточки сохраняются установщиком в `licenses/`.

Дополнительные данные китайского: [g2pW](https://github.com/GitYCC/g2pW) (Yi-Chang Chen, Apache-2.0) в архиве [rhasspy/piper-checkpoints](https://huggingface.co/datasets/rhasspy/piper-checkpoints/tree/20b26744419a79eab7f3068d396f653773d73b35/zh/zh_CN/_resources), словарь токенизатора [google-bert/bert-base-chinese](https://huggingface.co/google-bert/bert-base-chinese/tree/8f23c25b06e129b6c986331a13d8d025a92cf0ea). Модель huayan с неясной лицензией не установлена. Piper [v1.9.3 CLI](https://github.com/OHF-Voice/piper1-gpl/blob/v1.9.3/docs/CLI.md), GPL-3.0-or-later, отдельно устанавливаемый движок.

### Региональные варианты

Отдельно обучено шесть голосов. Для запросов de-AT/de-CH доступен de-DE; fr-CA/fr-BE/fr-CH → fr-FR; es-MX/es-AR → es-ES; zh-TW → zh-CN (стандартный материковый Mandarin); en-AU → en-GB. Эти записи **не** заявлены как точные региональные акценты. Американский и британский английский используют разные модели. Интерфейс получает и показывает фактический locale.

## Проверки и ограничения

На Windows в отдельном Python 3.14 venv установлены все шесть моделей; повторная проверка pinned файлами прошла. Реальные тесты:

```powershell
backend/.speech-venv/Scripts/python.exe -m unittest discover -s tests -p test_speech_tts.py -v
backend/.speech-venv/Scripts/python.exe scripts/check_speech_tts.py --write-fixtures
```

12 модульных тестов и 20 реальных синтетических звуковых примеров. Фразы: по одной на каждой модели. Контрасты: ship/sheep (US и GB), schon/schön, bon/beau, pero/perro, 妈/麻/马/骂 (mā/má/mǎ/mà). Все файлы содержат непустой PCM с ненулевым RMS; пары не совпадают побайтово. Измеренное холодное время синтеза коротких фраз и слов около 1–1,3 сек на латинских языках, 2,7–3,1 сек для китайского. Замедление одного образца при 0,7 дало 2,589 сек вместо 1,974 сек, повтор из памяти — около 1,3 ms. Это измерения на одной машине, не SLA.

Акустическая оценка высоты отдельных китайских слогов методом автокорреляции обнаружила ограничение: на тестовых WAV даже слоги первого, второго и третьего тонов имеют нисходящий конечный участок; точное воспроизведение четырёх лексических тонов нельзя обещать по одному нейроволновому образцу. Различие WAV и разборчивая речь не являются доказательством фонетической правильности каждого звука. Для тренировки тонов ориентируйтесь также на письменную маркировку, контекстные образцы и проверенные материалы преподавателя; ASR не оценивает тон или артикуляцию. Диагностические WAV не являются записью пользователя.
