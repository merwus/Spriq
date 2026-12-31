import { insertGapTopics } from './programming-workshops/gapTopics';
import { CPP_MASTERY_TOPICS } from './mastery/cppMastery';
import { GO_MASTERY_TOPICS } from './mastery/goMastery';
import { JAVA_MASTERY_TOPICS } from './mastery/javaMastery';
import { PYTHON_MASTERY_TOPICS } from './mastery/pythonMastery';
import { RUST_MASTERY_TOPICS } from './mastery/rustMastery';
import { SQL_MASTERY_TOPICS } from './mastery/sqlMastery';
import { TYPESCRIPT_MASTERY_TOPICS } from './mastery/typescriptMastery';

export type ProgLangId = 'python' | 'sql' | 'typescript' | 'go' | 'rust' | 'cpp' | 'java';

export interface TopicDeepDive {
  internals: string;
  semantics: string[];
  performance: string;
  idiomaticBad: string;
  idiomaticGood: string;
  pitfalls: string[];
  interviewQA: Array<{ q: string; a: string }>;
  references?: CourseSource[];
}

export interface ProgTopic {
  id: string;
  title: string;
  level: 'Базовый' | 'Средний' | 'Продвинутый' | 'Экспертный';
  theory: string;
  example: string;
  taskPrompt: string;
  starterCode: string;
  solutionCode: string;
  hintNotes: string[];
  requiredPatterns: RegExp[];
  expectedSummary: string;
  milestone?: string;
  addonId?: string;
  filePath?: string;
  masteryGroup?: string;
  deepDive?: TopicDeepDive;
  testCode?: string;
}

export interface CourseSource {
  name: string;
  url: string;
  kind: 'Официальная' | 'Интерактивный курс' | 'Учебник';
}

export interface PetProjectSpec {
  title: string;
  summary: string;
  features: string[];
  outcome: string;
}

export interface ProgLanguage {
  id: ProgLangId;
  name: string;
  shortName: string;
  fileExt: string;
  courseTitle: string;
  courseUrl: string;
  sources: CourseSource[];
  tagline: string;
  capstoneTitle: string;
  capstoneGoal: string;
  petProject: PetProjectSpec;
  topics: ProgTopic[];
}

function makeTopic(
  id: string,
  title: string,
  level: 'Базовый' | 'Средний' | 'Продвинутый',
  theory: string,
  example: string,
  taskPrompt: string,
  starterCode: string,
  solutionCode: string,
  requiredPatterns: RegExp[],
  expectedSummary: string,
  hintNotes?: string[],
): ProgTopic {
  return {
    id,
    title,
    level,
    theory,
    example,
    taskPrompt,
    starterCode,
    solutionCode,
    requiredPatterns,
    expectedSummary,
    hintNotes:
      hintNotes && hintNotes.length > 0
        ? hintNotes
        : [
            `Разберите контракт этапа «${title}»: какие входы получает код и какой результат ожидается на обычных и граничных данных?`,
            `Ожидаемый итог: ${expectedSummary}`,
          ],
  };
}

const RAW_PROGRAMMING_LANGUAGES: ProgLanguage[] = [
  {
    id: 'python',
    name: 'Python',
    shortName: 'Python',
    fileExt: 'py',
    courseTitle: 'The Python Tutorial (docs.python.org)',
    courseUrl: 'https://docs.python.org/3/tutorial/',
    sources: [
      { name: 'The Python Tutorial', url: 'https://docs.python.org/3/tutorial/', kind: 'Официальная' },
      { name: 'Code-basics: Python', url: 'https://code-basics.com/languages/python', kind: 'Интерактивный курс' },
      { name: 'Metanit: Руководство по Python', url: 'https://metanit.com/python/tutorial/', kind: 'Учебник' },
      { name: 'Exercism: Python Track', url: 'https://exercism.org/tracks/python', kind: 'Интерактивный курс' },
    ],
    tagline: 'Бэкенд, автоматизация, анализ данных и ML',
    capstoneTitle: 'Пет-проект: Платформа распределённых ИИ-пайплайнов и оркестратор задач',
    capstoneGoal: 'Создаём полноценный аналог mini-Airflow/Celery + REST API: плагинный движок задач, DAG-зависимости, потоковый ETL на генераторах, строгие модели, отказоустойчивый планировщик и async-воркеры.',
    petProject: {
      title: 'Оркестратор ИИ-пайплайнов и DAG-задач (Python)',
      summary: 'Сложная распределённая платформа: описание графа задач (DAG), валидация типов и контрактов, потоковая обработка больших логов через генераторы, сохранение состояния, retry-политика с backoff и асинхронное исполнение.',
      features: [
        'Декларативные dataclass-модели узлов, запусков, артефактов и статусов',
        'Построение и топологическая сортировка графа зависимостей (dict/set/lambda)',
        'Потоковый ETL-движок без переполнения RAM (yield-генераторы и with-контексты)',
        'Отказоустойчивый обработчик ошибок (retry, dead-letter queue, типизированные исключения)',
        'Асинхронный пул воркеров (async/await) с ограничением конкурентности и метриками',
      ],
      outcome: 'Полномасштабный инфраструктурный проект уровня Middle+/Senior Python Backend & MLOps.',
    },
    topics: [
      makeTopic(
        'py_vars',
        'Переменные, типы и f-строки',
        'Базовый',
        'В Python типы выводятся автоматически при присваивании (str, int, float, bool). Для форматирования строк используют f-строки: f"Привет, {name}".',
        `name = "Алексей"\nscore = 92\nprint(f"{name}: {score}")`,
        'Создайте переменные `lang = "Python"` и `year = 2026`, выведите `f"{lang} {year}"` через `print()`.',
        `# ваш код\n`,
        `lang = "Python"\nyear = 2026\nprint(f"{lang} {year}")`,
        [/lang\s*=\s*["']Python["']/, /year\s*=\s*2026/, /print\s*\(\s*f["']/],
        'Вывод: Python 2026.',
      ),
      makeTopic(
        'py_input',
        'Ввод данных и приведение типов',
        'Базовый',
        'Функция input() всегда возвращает строку str. Для арифметики её преобразуют через int() или float().',
        `age = int(input())\nprint(age + 1)`,
        'Преобразуйте строку `raw = "42"` в целое число `num = int(raw)`.',
        `raw = "42"\n# преобразуйте в int`,
        `raw = "42"\nnum = int(raw)`,
        [/num\s*=\s*int\s*\(\s*raw\s*\)/],
        'num имеет тип int и значение 42.',
      ),
      makeTopic(
        'py_cond',
        'Условия if / elif / else',
        'Базовый',
        'Ветвление строится отступами (4 пробела). Для дополнительных веток используют elif, для логических операций — and, or, not.',
        `if score >= 80:\n    grade = "Отлично"\nelse:\n    grade = "Ещё раз"`,
        'Напишите функцию `is_adult(age)`, возвращающую `True`, если `age >= 18`, иначе `False`.',
        `def is_adult(age):\n    pass`,
        `def is_adult(age):\n    if age >= 18:\n        return True\n    return False`,
        [/def\s+is_adult\s*\(\s*age\s*\)/, /age\s*>=\s*18/, /return\s+True/],
        'is_adult(18) → True.',
      ),
      makeTopic(
        'py_for',
        'Цикл for и range()',
        'Базовый',
        'range(start, stop, step) генерирует арифметическую последовательность без создания списка в памяти.',
        `total = 0\nfor i in range(1, 6):\n    total += i`,
        'С помощью цикла `for i in range(5):` выведите `i` через `print(i)`.',
        `# цикл for\n`,
        `for i in range(5):\n    print(i)`,
        [/for\s+i\s+in\s+range\s*\(\s*5\s*\)/, /print\s*\(\s*i\s*\)/],
        'Выведены числа от 0 до 4.',
      ),
      makeTopic(
        'py_while',
        'Цикл while, break и continue',
        'Базовый',
        'Цикл while работает, пока условие истинно. break завершает цикл досрочно, continue пропускает текущую итерацию.',
        `n = 3\nwhile n > 0:\n    n -= 1`,
        'Напишите цикл `while n > 0:`, который уменьшает `n -= 1`.',
        `n = 5\n# цикл while`,
        `n = 5\nwhile n > 0:\n    n -= 1`,
        [/while\s+n\s*>\s*0/, /n\s*-=\s*1/],
        'Цикл корректно завершается при n == 0.',
      ),
      makeTopic(
        'py_strings',
        'Строки, срезы и методы',
        'Базовый',
        'Строки неизменяемы. Срез s[a:b:step] позволяет извлекать подстроку; методы strip(), lower(), split(), join() решают 90% задач.',
        `slug = "  Hello World  ".strip().lower().replace(" ", "-")`,
        'Переверните строку `s = "spriq"` с помощью среза `rev = s[::-1]`.',
        `s = "spriq"\n# переверните строку`,
        `s = "spriq"\nrev = s[::-1]`,
        [/rev\s*=\s*s\[::-1\]/],
        'rev == "qirps".',
      ),
      makeTopic(
        'py_lists',
        'Списки и основные методы',
        'Базовый',
        'list — изменяемая упорядоченная коллекция. Основные операции: append(), pop(), sort(), len().',
        `nums = [3, 1, 2]\nnums.append(4)\nnums.sort()`,
        'Добавьте число `4` в список `nums = [1, 2, 3]` с помощью `append()`.',
        `nums = [1, 2, 3]\n`,
        `nums = [1, 2, 3]\nnums.append(4)`,
        [/nums\.append\s*\(\s*4\s*\)/],
        'nums == [1, 2, 3, 4].',
      ),
      makeTopic(
        'py_comp',
        'List Comprehension',
        'Базовый',
        'Генератор списка [expr for x in items if cond] заменяет цикл с append() одной выразительной строкой.',
        `evens = [x for x in range(10) if x % 2 == 0]`,
        'Создайте `squares` из квадратов чётных чисел списка `nums = [1, 2, 3, 4, 5, 6]`.',
        `nums = [1, 2, 3, 4, 5, 6]\n`,
        `nums = [1, 2, 3, 4, 5, 6]\nsquares = [x * x for x in nums if x % 2 == 0]`,
        [/squares\s*=\s*\[/, /for\s+\w+\s+in\s+nums/, /%\s*2\s*==\s*0/],
        'Результат: [4, 16, 36].',
      ),
      makeTopic(
        'py_tuples',
        'Кортежи и распаковка',
        'Базовый',
        'tuple — неизменяемый список. Удобен для возврата нескольких значений из функции и распаковки: a, b = b, a.',
        `point = (10, 20)\nx, y = point`,
        'Распакуйте кортеж `coords = (3, 7)` в переменные `x` и `y`.',
        `coords = (3, 7)\n`,
        `coords = (3, 7)\nx, y = coords`,
        [/x\s*,\s*y\s*=\s*coords/],
        'x == 3, y == 7.',
      ),
      makeTopic(
        'py_sets',
        'Множества (set) и операции',
        'Средний',
        'set хранит только уникальные элементы и даёт проверку принадлежности x in s за O(1).',
        `common = {1, 2, 3} & {2, 3, 4}`,
        'Удалите дубликаты из `items = [1, 2, 2, 3]` через `unique = set(items)`.',
        `items = [1, 2, 2, 3]\n`,
        `items = [1, 2, 2, 3]\nunique = set(items)`,
        [/unique\s*=\s*set\s*\(\s*items\s*\)/],
        'unique == {1, 2, 3}.',
      ),
      makeTopic(
        'py_dict',
        'Словари и подсчёт частот',
        'Средний',
        'dict хранит пары ключ → значение. Метод counts.get(k, 0) избавляет от проверок KeyError.',
        `counts = {}\nfor w in words:\n    counts[w] = counts.get(w, 0) + 1`,
        'Посчитайте частоты слов в `words = ["sql", "py", "sql"]` в словаре `counts`.',
        `words = ["sql", "py", "sql"]\ncounts = {}\n`,
        `words = ["sql", "py", "sql"]\ncounts = {}\nfor w in words:\n    counts[w] = counts.get(w, 0) + 1`,
        [/for\s+\w+\s+in\s+words/, /\.get\s*\(/],
        '{"sql": 2, "py": 1}.',
      ),
      makeTopic(
        'py_funcs',
        'Функции, *args и **kwargs',
        'Средний',
        '*args собирает позиционные аргументы в кортеж, **kwargs — именованные в словарь.',
        `def total(*args):\n    return sum(args)`,
        'Напишите функцию `def greet(name="гость"):`, возвращающую `f"Привет, {name}"`.',
        `# функция greet\n`,
        `def greet(name="гость"):\n    return f"Привет, {name}"`,
        [/def\s+greet\s*\(\s*name\s*=/, /return\s+f["']/],
        'Работает с аргументом и без него.',
      ),
      makeTopic(
        'py_lambda',
        'Lambda, sorted(key=...) и map/filter',
        'Средний',
        'lambda создаёт анонимную функцию в одну строку — удобно для ключей сортировки.',
        `users.sort(key=lambda u: u["score"], reverse=True)`,
        'Отсортируйте список строк `words` по длине: `res = sorted(words, key=lambda w: len(w))`.',
        `words = ["python", "go", "rust"]\n`,
        `words = ["python", "go", "rust"]\nres = sorted(words, key=lambda w: len(w))`,
        [/sorted\s*\(/, /key\s*=\s*lambda/, /len\s*\(/],
        '["go", "rust", "python"].',
      ),
      makeTopic(
        'py_except',
        'Исключения try / except / finally',
        'Средний',
        'Перехватывайте конкретные типы ошибок (ValueError, ZeroDivisionError), а не голый except.',
        `try:\n    val = 10 / x\nexcept ZeroDivisionError:\n    val = 0`,
        'Оберните `int("abc")` в `try / except ValueError:` и присвойте `num = 0` в except.',
        `# try / except\n`,
        `try:\n    num = int("abc")\nexcept ValueError:\n    num = 0`,
        [/try\s*:/, /except\s+ValueError/, /num\s*=\s*0/],
        'Ошибка ValueError безопасно обработана.',
      ),
      makeTopic(
        'py_files',
        'Файлы и менеджер контекста with',
        'Средний',
        'Конструкция with open(...) as f автоматически закрывает файл даже при исключении.',
        `with open("data.txt", encoding="utf-8") as f:\n    text = f.read()`,
        'Откройте `notes.txt` через `with open("notes.txt", encoding="utf-8") as f:` и прочитайте `data = f.read()`.',
        `# чтение файла\n`,
        `with open("notes.txt", encoding="utf-8") as f:\n    data = f.read()`,
        [/with\s+open\s*\(/, /f\.read\s*\(\s*\)/],
        'Файл безопасно открыт и закрыт.',
      ),
      makeTopic(
        'py_gen',
        'Генераторы и yield',
        'Продвинутый',
        'Функция с yield возвращает значения лениво по одному, экономя оперативную память на больших потоках.',
        `def count_up(n):\n    for i in range(n):\n        yield i`,
        'Напишите генератор `gen(n)`, который в цикле `for i in range(n):` делает `yield i * 2`.',
        `def gen(n):\n    pass`,
        `def gen(n):\n    for i in range(n):\n        yield i * 2`,
        [/def\s+gen\s*\(\s*n\s*\)/, /yield\s+/],
        'Генератор выдаёт чётные числа.',
      ),
      makeTopic(
        'py_oop',
        'Классы и @dataclass',
        'Продвинутый',
        '@dataclass автоматически генерирует __init__, __repr__ и __eq__ для моделей данных.',
        `@dataclass\nclass User:\n    name: str`,
        'Опишите `@dataclass class Task` с полями `title: str` и `done: bool = False`.',
        `from dataclasses import dataclass\n\n`,
        `from dataclasses import dataclass\n\n@dataclass\nclass Task:\n    title: str\n    done: bool = False`,
        [/@dataclass/, /class\s+Task/, /title\s*:\s*str/, /done\s*:\s*bool\s*=\s*False/],
        'Создана модель Task.',
      ),
      makeTopic(
        'py_async',
        'Асинхронность async / await',
        'Продвинутый',
        'asyncio позволяет эффективно ждать сетевые и дисковые операции без блокировки потока.',
        `async def fetch():\n    await asyncio.sleep(1)\n    return "ok"`,
        'Объявите `async def load():` и верните `"done"`.',
        `# корутина\n`,
        `async def load():\n    return "done"`,
        [/async\s+def\s+load\s*\(\s*\)/, /return\s+["']done["']/],
        'Корутина объявлена корректно.',
      ),
    ],
  },
  {
    id: 'sql',
    name: 'SQL',
    shortName: 'SQL',
    fileExt: 'sql',
    courseTitle: 'PostgreSQL Documentation (postgresql.org)',
    courseUrl: 'https://www.postgresql.org/docs/current/tutorial.html',
    sources: [
      { name: 'PostgreSQL Tutorial', url: 'https://www.postgresql.org/docs/current/tutorial.html', kind: 'Официальная' },
      { name: 'SQL Academy (тренажёр)', url: 'https://sql-academy.org/ru/trainer', kind: 'Интерактивный курс' },
      { name: 'SQL-Ex (задачник)', url: 'https://www.sql-ex.ru/', kind: 'Интерактивный курс' },
      { name: 'SQLBolt', url: 'https://sqlbolt.com/', kind: 'Учебник' },
    ],
    tagline: 'Реляционные БД и аналитика (реальный SQLite WASM)',
    capstoneTitle: 'Пет-проект: Корпоративное Lakehouse / DWH-хранилище (SCD2 + Cohort/RFM)',
    capstoneGoal: 'Проектируем промышленную аналитическую платформу данных: нормализация, слои Staging/Core/Marts, когортный Retention, воронки, RFM-сегментация, оконная атрибуция и детекция аномалий.',
    petProject: {
      title: 'Корпоративное DWH-хранилище: SCD2, Cohort, RFM и аномалии (SQL)',
      summary: 'Полноценный слой аналитики высоконагруженной EdTech-платформы: десятки взаимосвязанных витрин, многоступенчатые CTE, оконные метрики удержания и финансовой атрибуции.',
      features: [
        'Очистка, дедупликация и типизация сырых событий (DISTINCT, CASE, LIKE, IN/BETWEEN)',
        'Построение слоёв Staging → Core → Marts с агрегациями GROUP BY/HAVING',
        'Многоуровневые аналитические отчёты на подзапросах и цепочках CTE',
        'Когортный Retention, RFM-сегментация и расчёт рангов (ROW_NUMBER, DENSE_RANK)',
        'Накопительный LTV, скользящие средние и поиск аномальных скачков (SUM OVER)',
      ],
      outcome: 'Портфель промышленных DWH-витрин уровня Senior Analytics Engineer / BI Lead.',
    },
    topics: [
      makeTopic('sql_select', 'SELECT и выбор столбцов', 'Базовый', 'SELECT указывает, какие колонки вернуть, FROM — из какой таблицы.', `SELECT user_id, score FROM attempts;`, 'Выберите столбцы `user_id` и `score` из таблицы `attempts`.', `-- таблица attempts(id, user_id, module, score)\n`, `SELECT user_id, score FROM attempts;`, [/select/i, /user_id/i, /score/i, /from\s+attempts/i], 'Выбраны user_id и score.'),
      makeTopic('sql_where', 'Фильтрация WHERE', 'Базовый', 'WHERE отбирает строки, удовлетворяющие условию (=, !=, >=, AND, OR).', `SELECT * FROM attempts WHERE score >= 80;`, 'Выберите `user_id, score` из `attempts` где `score >= 85`.', `SELECT user_id, score FROM attempts\n`, `SELECT user_id, score FROM attempts\nWHERE score >= 85;`, [/where\s+score\s*>=\s*85/i], 'Отфильтрованы строки с score >= 85.'),
      makeTopic('sql_and_or', 'AND, OR и скобки', 'Базовый', 'AND имеет более высокий приоритет, чем OR — всегда группируйте OR скобками.', `SELECT * FROM attempts WHERE module = 'math' AND score >= 85;`, 'Выберите `id, score` из `attempts` где `module = \'math\' AND score >= 85`.', `SELECT id, score FROM attempts\n`, `SELECT id, score FROM attempts\nWHERE module = 'math' AND score >= 85;`, [/module\s*=\s*'math'/i, /score\s*>=\s*85/i], 'Фильтр по модулю и баллу.'),
      makeTopic('sql_in', 'Оператор IN и BETWEEN', 'Базовый', 'IN проверяет принадлежность списку значений, BETWEEN — диапазону включительно.', `SELECT * FROM attempts WHERE score BETWEEN 70 AND 90;`, 'Выберите `id, module` из `attempts` где `module IN (\'sql\', \'math\')`.', `SELECT id, module FROM attempts\n`, `SELECT id, module FROM attempts\nWHERE module IN ('sql', 'math');`, [/in\s*\(\s*'sql'\s*,\s*'math'\s*\)/i], 'Найдены строки sql и math.'),
      makeTopic('sql_like', 'Поиск по шаблону LIKE', 'Базовый', 'Символ % заменяет любое число символов, _ — ровно один символ.', `SELECT * FROM attempts WHERE module LIKE 'm%';`, 'Выберите `id, module` из `attempts` где `module LIKE \'m%\'`.', `SELECT id, module FROM attempts\n`, `SELECT id, module FROM attempts\nWHERE module LIKE 'm%';`, [/like\s+'m%'/i], 'Найдены строки, начинающиеся с m.'),
      makeTopic('sql_order', 'ORDER BY и LIMIT', 'Базовый', 'ORDER BY DESC сортирует по убыванию, LIMIT оставляет первые N строк.', `SELECT * FROM attempts ORDER BY score DESC LIMIT 3;`, 'Верните топ-3 `user_id, score` из `attempts` по убыванию `score`.', `SELECT user_id, score FROM attempts\n`, `SELECT user_id, score FROM attempts\nORDER BY score DESC\nLIMIT 3;`, [/order\s+by\s+score\s+desc/i, /limit\s+3/i], 'Топ-3 результата по баллу.'),
      makeTopic('sql_distinct', 'Уникальные значения DISTINCT', 'Базовый', 'DISTINCT удаляет дубликаты строк из результата запроса.', `SELECT DISTINCT module FROM attempts;`, 'Выведите уникальные значения `module` из `attempts`.', `SELECT module FROM attempts;`, `SELECT DISTINCT module FROM attempts;`, [/select\s+distinct\s+module/i], 'Уникальные названия модулей.'),
      makeTopic('sql_agg', 'Агрегаты COUNT, SUM, AVG, MAX', 'Базовый', 'Агрегатные функции вычисляют одно значение по набору строк.', `SELECT COUNT(*), AVG(score) FROM attempts;`, 'Посчитайте общее количество попыток `COUNT(*)` в `attempts`.', `SELECT \nFROM attempts;`, `SELECT COUNT(*) FROM attempts;`, [/count\s*\(\s*\*\s*\)/i], 'Количество строк в таблице.'),
      makeTopic('sql_groupby', 'GROUP BY', 'Средний', 'GROUP BY группирует строки по ключу для подсчёта агрегатов на каждую группу.', `SELECT module, COUNT(*) FROM attempts GROUP BY module;`, 'Сгруппируйте `attempts` по `module` и выведите `module, COUNT(*) AS cnt`.', `SELECT module, COUNT(*) AS cnt\nFROM attempts\n`, `SELECT module, COUNT(*) AS cnt\nFROM attempts\nGROUP BY module;`, [/group\s+by\s+module/i], 'Группировка по module.'),
      makeTopic('sql_having', 'GROUP BY и HAVING', 'Средний', 'HAVING фильтрует уже сгруппированные агрегаты (в отличие от WHERE).', `SELECT user_id, COUNT(*) FROM attempts GROUP BY user_id HAVING COUNT(*) > 3;`, 'Выведите `user_id, COUNT(*) AS total` из `attempts` где `COUNT(*) > 3`.', `SELECT user_id, COUNT(*) AS total\nFROM attempts\n`, `SELECT user_id, COUNT(*) AS total\nFROM attempts\nGROUP BY user_id\nHAVING COUNT(*) > 3;`, [/group\s+by\s+user_id/i, /having\s+count\s*\(\s*\*\s*\)\s*>\s*3/i], 'Пользователи с >3 попытками.'),
      makeTopic('sql_case', 'Условие CASE WHEN', 'Средний', 'CASE WHEN позволяет вычислять категории прямо внутри SELECT.', `SELECT score, CASE WHEN score >= 85 THEN 'A' ELSE 'B' END FROM attempts;`, 'Выведите `id` и `CASE WHEN score >= 80 THEN \'pass\' ELSE \'fail\' END AS status` из `attempts`.', `SELECT id,\n  -- CASE WHEN\nFROM attempts;`, `SELECT id,\n  CASE WHEN score >= 80 THEN 'pass' ELSE 'fail' END AS status\nFROM attempts;`, [/case\s+when/i, /else/i, /end/i], 'Добавлен статус pass/fail.'),
      makeTopic('sql_subquery', 'Подзапросы (Subquery)', 'Средний', 'Вложенный SELECT позволяет сравнивать строки со средним или максимумом по таблице.', `SELECT * FROM attempts WHERE score > (SELECT AVG(score) FROM attempts);`, 'Выберите `user_id, score` из `attempts` где `score > (SELECT AVG(score) FROM attempts)`.', `SELECT user_id, score FROM attempts\n`, `SELECT user_id, score FROM attempts\nWHERE score > (SELECT AVG(score) FROM attempts);`, [/select\s+avg\s*\(\s*score\s*\)/i], 'Баллы выше среднего.'),
      makeTopic('sql_cte', 'CTE (WITH ... AS)', 'Средний', 'CTE разбивает сложный запрос на читаемые именованные блоки.', `WITH passed AS (SELECT * FROM attempts WHERE score >= 80) SELECT COUNT(*) FROM passed;`, 'Создайте CTE `high_scores` со строками `score >= 80` и верните `COUNT(*)`.', `WITH high_scores AS (\n  SELECT user_id, score\n  FROM attempts\n)\nSELECT COUNT(*) FROM high_scores;`, `WITH high_scores AS (\n  SELECT user_id, score\n  FROM attempts\n  WHERE score >= 80\n)\nSELECT COUNT(*) FROM high_scores;`, [/with\s+high_scores\s+as/i, /where\s+score\s*>=\s*80/i], 'Посчитано число попыток >= 80.'),
      makeTopic('sql_window', 'ROW_NUMBER() OVER (...)', 'Продвинутый', 'Оконная функция нумерует строки внутри каждой группы PARTITION BY.', `SELECT user_id, score, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY score DESC) AS rn FROM attempts;`, 'Пронумеруйте попытки каждого `user_id` по убыванию `score` через `ROW_NUMBER()`.', `SELECT user_id, score,\n  -- оконная функция\nFROM attempts;`, `SELECT user_id, score,\n  ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY score DESC) AS rn\nFROM attempts;`, [/row_number\s*\(\s*\)\s*over/i, /partition\s+by\s+user_id/i], 'Присвоен ранг внутри user_id.'),
      makeTopic('sql_rank', 'RANK и DENSE_RANK', 'Продвинутый', 'RANK пропускает номера при ничьей (1,1,3), а DENSE_RANK идёт подряд (1,1,2).', `SELECT score, DENSE_RANK() OVER (ORDER BY score DESC) FROM attempts;`, 'Выведите `user_id, score` и `DENSE_RANK() OVER (ORDER BY score DESC) AS r` из `attempts`.', `SELECT user_id, score,\nFROM attempts;`, `SELECT user_id, score,\n  DENSE_RANK() OVER (ORDER BY score DESC) AS r\nFROM attempts;`, [/dense_rank\s*\(\s*\)\s*over/i], 'Посчитан плотный ранг.'),
      makeTopic('sql_sum_over', 'Накопительная сумма SUM OVER', 'Продвинутый', 'SUM(score) OVER (ORDER BY id) считает бегущий итог без потери строк.', `SELECT id, score, SUM(score) OVER (ORDER BY id) AS running FROM attempts;`, 'Выведите `id, score, SUM(score) OVER (ORDER BY id) AS running` из `attempts`.', `SELECT id, score,\nFROM attempts;`, `SELECT id, score, SUM(score) OVER (ORDER BY id) AS running\nFROM attempts;`, [/sum\s*\(\s*score\s*\)\s*over/i], 'Посчитана накопительная сумма.'),
    ],
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    shortName: 'TypeScript',
    fileExt: 'ts',
    courseTitle: 'TypeScript Handbook (typescriptlang.org)',
    courseUrl: 'https://www.typescriptlang.org/docs/handbook/intro.html',
    sources: [
      { name: 'TypeScript Handbook', url: 'https://www.typescriptlang.org/docs/handbook/intro.html', kind: 'Официальная' },
      { name: 'Code-basics: TypeScript', url: 'https://code-basics.com/languages/typescript', kind: 'Интерактивный курс' },
      { name: 'TypeScript Deep Dive', url: 'https://basarat.gitbook.io/typescript/', kind: 'Учебник' },
      { name: 'Exercism: TypeScript Track', url: 'https://exercism.org/tracks/typescript', kind: 'Интерактивный курс' },
    ],
    tagline: 'Типизированный JavaScript для веб-приложений и Node.js',
    capstoneTitle: 'Пет-проект: Collaborative Canvas & Web IDE SDK (CRDT + Plugin Sandbox)',
    capstoneGoal: 'Разрабатываем ультра-строгое ядро совместного редактора в браузере: CRDT-состояние, стек Undo/Redo, RPC-клиент с discriminated unions, система плагинов и рантайм-валидация.',
    petProject: {
      title: 'Collaborative Canvas & IDE Engine SDK (TypeScript)',
      summary: 'Инженерно сложный фронтенд-фреймворк: строгие модели документов, конфликт-свободная синхронизация изменений, типобезопасный EventBus, middleware-плагины и generic-хранилище.',
      features: [
        'Строгие контракты документов, нод, выделений и прав доступа (readonly, as const)',
        'Машина состояний редактора и undo/redo на discriminated unions',
        'Обобщённый EventBus, RPC-клиент и типобезопасный кэш (<T>, Record)',
        'Генерация DTO-патчей синхронизации через Partial, Pick и Omit',
        'Изолированная валидация внешних команд и плагинов через Type Guards',
      ],
      outcome: 'Архитектурный SDK уровня Senior Frontend / Platform Engineer.',
    },
    topics: [
      makeTopic('ts_primitives', 'Базовые типы и аннотации', 'Базовый', 'TypeScript поддерживает string, number, boolean, null, undefined.', `const title: string = "Spriq";\nconst count: number = 10;`, 'Объявите `const app: string = "Spriq";` и `const version: number = 1;`.', `// переменные с типами\n`, `const app: string = "Spriq";\nconst version: number = 1;`, [/const\s+app\s*:\s*string/, /const\s+version\s*:\s*number/], 'Типы заданы явно.'),
      makeTopic('ts_arrays', 'Типизация массивов', 'Базовый', 'Массив чисел записывается как number[] или Array<number>.', `const scores: number[] = [80, 90];`, 'Создайте массив строк `const tags: string[] = ["ts", "react"];`.', `// массив строк\n`, `const tags: string[] = ["ts", "react"];`, [/const\s+tags\s*:\s*string\[\]/], 'Массив строк типизирован.'),
      makeTopic('ts_tuples', 'Кортежи (Tuples)', 'Базовый', 'Кортеж [number, string] задаёт фиксированную длину и тип каждого элемента.', `const pair: [number, string] = [1, "ok"];`, 'Объявите `const point: [number, number] = [10, 20];`.', `// кортеж\n`, `const point: [number, number] = [10, 20];`, [/const\s+point\s*:\s*\[\s*number\s*,\s*number\s*\]/], 'Кортеж point создан.'),
      makeTopic('ts_types', 'Интерфейсы (interface)', 'Базовый', 'interface описывает форму объекта с обязательными и опциональными (?) полями.', `interface Book {\n  title: string;\n  note?: string;\n}`, 'Опишите `interface User` с `id: number`, `name: string` и `email?: string`.', `// interface User\n`, `interface User {\n  id: number;\n  name: string;\n  email?: string;\n}`, [/interface\s+User/, /id\s*:\s*number/, /email\?\s*:\s*string/], 'Интерфейс User готов.'),
      makeTopic('ts_readonly', 'Модификатор readonly', 'Базовый', 'readonly запрещает изменять свойство объекта после инициализации.', `interface Config { readonly port: number; }`, 'Создайте `interface Config { readonly port: number; }`.', `// Config\n`, `interface Config {\n  readonly port: number;\n}`, [/readonly\s+port\s*:\s*number/], 'Поле port защищено от перезаписи.'),
      makeTopic('ts_union', 'Union-типы', 'Базовый', 'Union-тип ("a" | "b") ограничивает переменную конкретным набором значений.', `type Status = "idle" | "done";`, 'Объявите `type Role = "student" | "mentor" | "admin";`.', `// type Role\n`, `type Role = "student" | "mentor" | "admin";`, [/type\s+Role\s*=/, /"student"|'student'/, /"admin"|'admin'/], 'Union-тип Role объявлен.'),
      makeTopic('ts_funcs', 'Типизация функций', 'Базовый', 'Указывайте типы параметров и возвращаемого значения функции.', `function add(a: number, b: number): number {\n  return a + b;\n}`, 'Напишите `function sum(a: number, b: number): number` возвращающую `a + b`.', `// функция sum\n`, `function sum(a: number, b: number): number {\n  return a + b;\n}`, [/function\s+sum\s*\(\s*a\s*:\s*number\s*,\s*b\s*:\s*number\s*\)\s*:\s*number/], 'Типы параметров и результата заданы.'),
      makeTopic('ts_narrow', 'Сужение типов (typeof)', 'Средний', 'Проверка typeof внутри условия сужает union-тип до конкретного типа.', `if (typeof x === "string") return x.length;`, 'Внутри функции проверьте `if (typeof v === "string") return v.length;`.', `function size(v: string | number): number {\n  return 0;\n}`, `function size(v: string | number): number {\n  if (typeof v === "string") return v.length;\n  return v;\n}`, [/typeof\s+v\s*===\s*["']string["']/], 'Тип v сужен до string.'),
      makeTopic('ts_generics', 'Дженерики (<T>)', 'Средний', 'Generics сохраняют точную информацию о типе в переиспользуемых функциях.', `function id<T>(x: T): T { return x; }`, 'Напишите `function first<T>(items: T[]): T | undefined { return items[0]; }`.', `// generic first\n`, `function first<T>(items: T[]): T | undefined {\n  return items[0];\n}`, [/function\s+first\s*<\s*T\s*>/, /return\s+items\[0\]/], 'Дженерик first реализован.'),
      makeTopic('ts_partial', 'Utility-тип Partial<T>', 'Средний', 'Partial<T> делает все поля типа T необязательными — удобно для PATCH-запросов.', `type UserPatch = Partial<User>;`, 'Объявите `type UserDraft = Partial<User>;`.', `// UserDraft\n`, `type UserDraft = Partial<User>;`, [/type\s+UserDraft\s*=\s*Partial\s*<\s*User\s*>/], 'Создан UserDraft.'),
      makeTopic('ts_pick', 'Pick и Omit', 'Средний', 'Pick выбирает нужные поля из типа, Omit — исключает указанные.', `type PublicUser = Omit<User, "password">;`, 'Создайте `type UserPreview = Pick<User, "id" | "name">;`.', `// UserPreview\n`, `type UserPreview = Pick<User, "id" | "name">;`, [/Pick\s*<\s*User/], 'Выбраны поля id и name.'),
      makeTopic('ts_record', 'Record<K, V>', 'Средний', 'Record<string, number> описывает словарь с типизированными ключами и значениями.', `const scores: Record<string, number> = {};`, 'Объявите `const counts: Record<string, number> = {};`.', `// Record\n`, `const counts: Record<string, number> = {};`, [/Record\s*<\s*string\s*,\s*number\s*>/], 'Словарь counts типизирован.'),
      makeTopic('ts_discriminated', 'Discriminated Unions', 'Средний', 'Общее строковое поле kind/status позволяет безопасно различать варианты в switch.', `type Res = { ok: true; data: string } | { ok: false; err: string };`, 'Создайте `type State = { ok: true } | { ok: false; error: string };`.', `// State\n`, `type State = { ok: true } | { ok: false; error: string };`, [/ok:\s*true/, /ok:\s*false/], 'Discriminated union создан.'),
      makeTopic('ts_async', 'Promise<T> и async/await', 'Продвинутый', 'Асинхронная функция всегда возвращает Promise<T>.', `async function load(): Promise<string> { return "ok"; }`, 'Напишите `async function getCount(): Promise<number> { return 42; }`.', `// getCount\n`, `async function getCount(): Promise<number> {\n  return 42;\n}`, [/Promise\s*<\s*number\s*>/, /return\s+42/], 'Типизированный Promise.'),
      makeTopic('ts_guard', 'Type Guards (value is T)', 'Продвинутый', 'Предикат типа value is string говорит компилятору, что проверка гарантирует тип.', `function isStr(x: unknown): x is string { return typeof x === "string"; }`, 'Реализуйте `function isStr(x: unknown): x is string`.', `// isStr\n`, `function isStr(x: unknown): x is string {\n  return typeof x === "string";\n}`, [/x\s+is\s+string/], 'Type Guard создан.'),
      makeTopic('ts_const', 'as const и вывод литералов', 'Продвинутый', 'as const делает массив или объект глубоко неизменяемым и сохраняет точные литеральные типы.', `const MODES = ["light", "dark"] as const;`, 'Объявите `const TABS = ["ege", "oge"] as const;`.', `// as const\n`, `const TABS = ["ege", "oge"] as const;`, [/as\s+const/], 'Литеральный кортеж готов.'),
    ],
  },
  {
    id: 'go',
    name: 'Go',
    shortName: 'Go',
    fileExt: 'go',
    courseTitle: 'A Tour of Go (go.dev/tour)',
    courseUrl: 'https://go.dev/tour/',
    sources: [
      { name: 'A Tour of Go', url: 'https://go.dev/tour/', kind: 'Официальная' },
      { name: 'Go by Example', url: 'https://gobyexample.com/', kind: 'Учебник' },
      { name: 'Code-basics: Go', url: 'https://code-basics.com/languages/go', kind: 'Интерактивный курс' },
      { name: 'Exercism: Go Track', url: 'https://exercism.org/tracks/go', kind: 'Интерактивный курс' },
    ],
    tagline: 'Серверы, микросервисы и облачная инфраструктура',
    capstoneTitle: 'Пет-проект: Распределённая очередь сообщений и API-шлюз (mini-Kafka)',
    capstoneGoal: 'Создаём высоконагруженный брокер и шлюз на Go: шардированный журнал, адаптивный rate limiter, worker pool, circuit breaker, структурированные ошибки и graceful shutdown.',
    petProject: {
      title: 'Распределённый брокер сообщений и API Gateway (Go)',
      summary: 'Серьёзный системный бэкенд уровня инфраструктуры: приём и маршрутизация тысяч событий в секунду, конкурентные воркеры на горутинах и каналах, строгий контроль таймаутов и восстановления.',
      features: [
        'Конфигурация, интерфейсы стораджа/транспорта и доменные структуры сообщений',
        'Шардированные буферы и статистика на slice, map и указателях без лишних аллокаций',
        'Многоуровневая обработка ошибок (sentinel/wrapped errors) и retry-политика',
        'Безопасная остановка, закрытие дескрипторов и восстановление через defer',
        'Конкурентный worker pool, fan-out/fan-in пайплайн на горутинах и каналах',
      ],
      outcome: 'Сильный инфраструктурный проект уровня Senior Go Backend Engineer.',
    },
    topics: [
      makeTopic('go_vars', 'Переменные и короткое объявление :=', 'Базовый', 'Внутри функций Go позволяет объявлять переменные без var с помощью :=.', `name := "Spriq"\ncount := 10`, 'Объявите `lang := "Go"` и `year := 2026`.', `// переменные\n`, `lang := "Go"\nyear := 2026`, [/lang\s*:=\s*["']Go["']/, /year\s*:=\s*2026/], 'Переменные объявлены.'),
      makeTopic('go_func', 'Функции и типы', 'Базовый', 'Типы параметров пишутся после имени: func square(n int) int.', `func add(a, b int) int { return a + b }`, 'Напишите `func square(n int) int` возвращающую `n * n`.', `package main\n\n`, `package main\n\nfunc square(n int) int {\n    return n * n\n}`, [/func\s+square\s*\(\s*n\s+int\s*\)\s*int/, /return\s+n\s*\*\s*n/], 'square(5) → 25.'),
      makeTopic('go_multi', 'Несколько возвращаемых значений', 'Базовый', 'Функции в Go часто возвращают результат и ошибку: (int, error).', `func div(a, b int) (int, bool) { return a / b, b != 0 }`, 'Напишите `func swap(a, b int) (int, int)` возвращающую `b, a`.', `// swap\n`, `func swap(a, b int) (int, int) {\n    return b, a\n}`, [/func\s+swap/, /return\s+b\s*,\s*a/], 'Возврат двух значений.'),
      makeTopic('go_if', 'Условия if (без скобок)', 'Базовый', 'В Go условия пишутся без круглых скобок, но фигурные обязательны.', `if x > 0 { return true }`, 'Напишите `if score >= 80 { return "ok" }`.', `// условие\n`, `if score >= 80 {\n    return "ok"\n}`, [/if\s+score\s*>=\s*80/], 'Условие корректно.'),
      makeTopic('go_for', 'Цикл for (единственный цикл в Go)', 'Базовый', 'В Go нет while — for покрывает все виды циклов.', `for i := 0; i < 5; i++ { sum += i }`, 'Напишите цикл `for i := 0; i < 5; i++ { fmt.Println(i) }`.', `// цикл for\n`, `for i := 0; i < 5; i++ {\n    fmt.Println(i)\n}`, [/for\s+i\s*:=\s*0;\s*i\s*<\s*5;\s*i\+\+/], 'Цикл от 0 до 4.'),
      makeTopic('go_slice', 'Слайсы (slice) и append', 'Базовый', 'Слайс — динамическое окно над массивом; новые элементы добавляют через append().', `nums := []int{1, 2}\nnums = append(nums, 3)`, 'Создайте `nums := []int{1, 2}` и добавьте `3` через `append`.', `// slice\n`, `nums := []int{1, 2}\nnums = append(nums, 3)`, [/\[\]int\{1,\s*2\}/, /append\s*\(\s*nums\s*,\s*3\s*\)/], 'nums == [1, 2, 3].'),
      makeTopic('go_map', 'Карты (map)', 'Средний', 'map создаётся через make(map[K]V) или литерал map[string]int{}.', `m := map[string]int{"go": 1}`, 'Создайте `m := make(map[string]int)` и запишите `m["go"] = 1`.', `// map\n`, `m := make(map[string]int)\nm["go"] = 1`, [/make\s*\(\s*map\[string\]int\s*\)/, /m\["go"\]\s*=\s*1/], 'Запись добавлена в map.'),
      makeTopic('go_range', 'Итерация через range', 'Средний', 'for i, v := range slice возвращает индекс и копию элемента.', `for _, v := range nums { sum += v }`, 'Обойдите `nums` с помощью `for _, v := range nums { sum += v }`.', `// range\n`, `for _, v := range nums {\n    sum += v\n}`, [/for\s+_\s*,\s*v\s*:=\s*range\s+nums/], 'Сумма посчитана.'),
      makeTopic('go_struct', 'Структуры struct', 'Средний', 'В Go данные группируют в struct вместо классов.', `type Point struct { X, Y int }`, 'Опишите `type User struct` с `Name string` и `Age int`.', `package main\n\n`, `package main\n\ntype User struct {\n    Name string\n    Age  int\n}`, [/type\s+User\s+struct/, /Name\s+string/, /Age\s+int/], 'Структура User определена.'),
      makeTopic('go_method', 'Методы и receivers', 'Средний', 'Метод привязывается к типу через receiver перед именем функции.', `func (u User) Hello() string { return u.Name }`, 'Напишите метод `func (u User) GetName() string { return u.Name }`.', `// метод GetName\n`, `func (u User) GetName() string {\n    return u.Name\n}`, [/func\s*\(\s*u\s+User\s*\)\s+GetName/], 'Метод привязан к User.'),
      makeTopic('go_pointer', 'Указатели (*T и &x)', 'Средний', 'Указатели позволяют изменять исходную структуру без копирования.', `p := &x\n*p = 20`, 'Получите указатель `p := &x` и присвойте `*p = 10`.', `// pointer\n`, `p := &x\n*p = 10`, [/p\s*:=\s*&x/, /\*p\s*=\s*10/], 'Значение обновлено по указателю.'),
      makeTopic('go_iface', 'Интерфейсы (неявная реализация)', 'Средний', 'Тип реализует интерфейс автоматически, если содержит все его методы.', `type Greeter interface { Greet() string }`, 'Опишите `type Runner interface { Run() }`.', `// interface Runner\n`, `type Runner interface {\n    Run()\n}`, [/type\s+Runner\s+interface/, /Run\s*\(\s*\)/], 'Интерфейс Runner создан.'),
      makeTopic('go_error', 'Обработка ошибок if err != nil', 'Средний', 'В Go ошибки возвращаются как обычное значение типа error.', `if err != nil { return err }`, 'Добавьте проверку `if err != nil { return err }`.', `// error check\n`, `if err != nil {\n    return err\n}`, [/if\s+err\s*!=\s*nil/, /return\s+err/], 'Ошибка обработана идиоматично.'),
      makeTopic('go_defer', 'Оператор defer', 'Продвинутый', 'defer откладывает вызов (например, f.Close()) до выхода из функции.', `defer f.Close()`, 'Запланируйте закрытие файла через `defer f.Close()`.', `// defer\n`, `defer f.Close()`, [/defer\s+f\.Close\s*\(\s*\)/], 'Закрытие выполнится гарантированно.'),
      makeTopic('go_goroutine', 'Горутины (go func)', 'Продвинутый', 'Ключевое слово go запускает лёгкий поток, управляемый runtime Go.', `go work()`, 'Запустите функцию `task()` в горутине: `go task()`.', `// goroutine\n`, `go task()`, [/go\s+task\s*\(\s*\)/], 'Горутина запущена.'),
      makeTopic('go_chan', 'Каналы (chan)', 'Продвинутый', 'Каналы безопасно передают сообщения между горутинами: ch <- val.', `ch := make(chan string)\nch <- "ok"`, 'Создайте `ch := make(chan string)` и отправьте `"ok"`.', `// channel\n`, `ch := make(chan string)\nch <- "ok"`, [/make\s*\(\s*chan\s+string\s*\)/, /ch\s*<-\s*["']ok["']/], 'Сообщение отправлено в канал.'),
    ],
  },
  {
    id: 'rust',
    name: 'Rust',
    shortName: 'Rust',
    fileExt: 'rs',
    courseTitle: 'The Rust Programming Language (The Book)',
    courseUrl: 'https://doc.rust-lang.org/book/',
    sources: [
      { name: 'The Rust Book', url: 'https://doc.rust-lang.org/book/', kind: 'Официальная' },
      { name: 'Rust by Example', url: 'https://doc.rust-lang.org/rust-by-example/', kind: 'Учебник' },
      { name: 'Code-basics: Rust', url: 'https://code-basics.com/languages/rust', kind: 'Интерактивный курс' },
      { name: 'Exercism: Rust Track', url: 'https://exercism.org/tracks/rust', kind: 'Интерактивный курс' },
    ],
    tagline: 'Системное программирование и безопасность памяти',
    capstoneTitle: 'Пет-проект: Полнотекстовый поисковый движок и LSM-хранилище',
    capstoneGoal: 'Пишем движок уровня баз данных на Rust: zero-copy токенайзер (&str), обратный индекс, ранжирование BM25, AST поисковых запросов и отказоустойчивая сериализация.',
    petProject: {
      title: 'Поисковый движок + LSM-индексатор (Rust)',
      summary: 'Сложнейший системный проект: парсинг и индексация гигабайтов текстов без копирования буферов, типизированный язык запросов на enum/match и бескомпромиссная безопасность памяти.',
      features: [
        'Строгая доменная модель сегментов, термов и позиций (let/mut, скаляры)',
        'Zero-copy лексер и заимствование срезов (&str) под контролем borrow checker',
        'Дерево поисковых выражений (AST) на enum и исчерпывающем match',
        'Обработка сбоев ввода-вывода через Result<T, E> и оператор ?',
        'Расширяемые алгоритмы ранжирования (BM25) на трейтах, итераторах и замыканиях',
      ],
      outcome: 'Фундаментальный системный проект уровня Senior Rust / Database Engineer.',
    },
    topics: [
      makeTopic('rs_let', 'Неизменяемость let / mut', 'Базовый', 'В Rust переменные по умолчанию неизменяемы; для изменения нужен mut.', `let mut x = 1;\nx += 2;`, 'Создайте `let mut score = 10;` и выполните `score += 5;`.', `fn main() {\n    \n}`, `fn main() {\n    let mut score = 10;\n    score += 5;\n}`, [/let\s+mut\s+score\s*=\s*10/, /score\s*\+=\s*5/], 'score == 15.'),
      makeTopic('rs_types', 'Скалярные типы i32, f64, bool', 'Базовый', 'Rust строго типизирован: целые (i32, u64), вещественные (f64), bool, char.', `let flag: bool = true;`, 'Объявите `let age: i32 = 20;`.', `// i32\n`, `let age: i32 = 20;`, [/let\s+age\s*:\s*i32\s*=\s*20/], 'Тип i32 указан явно.'),
      makeTopic('rs_fn', 'Функции и возврат выражения', 'Базовый', 'Последнее выражение без точки с запятой автоматически возвращается.', `fn double(x: i32) -> i32 { x * 2 }`, 'Напишите `fn add(a: i32, b: i32) -> i32 { a + b }`.', `// fn add\n`, `fn add(a: i32, b: i32) -> i32 {\n    a + b\n}`, [/fn\s+add\s*\(\s*a\s*:\s*i32\s*,\s*b\s*:\s*i32\s*\)\s*->\s*i32/, /a\s*\+\s*b/], 'Сумма возвращена без return.'),
      makeTopic('rs_if', 'if как выражение', 'Базовый', 'В Rust if возвращает значение: let x = if cond { 1 } else { 0 };.', `let label = if ok { "yes" } else { "no" };`, 'Присвойте `let r = if n > 0 { 1 } else { -1 };`.', `// if expr\n`, `let r = if n > 0 { 1 } else { -1 };`, [/let\s+r\s*=\s*if\s+n\s*>\s*0/], 'Значение выбрано через if.'),
      makeTopic('rs_loop', 'Циклы loop, while, for', 'Базовый', 'Цикл for x in 0..5 безопасно итерирует диапазон без ошибок границ.', `for i in 0..5 { println!("{}", i); }`, 'Напишите цикл `for i in 0..5 { println!("{}", i); }`.', `// for\n`, `for i in 0..5 {\n    println!("{}", i);\n}`, [/for\s+i\s+in\s+0\.\.5/], 'Диапазон 0..4.'),
      makeTopic('rs_own', 'Владение (Ownership)', 'Средний', 'У каждого значения в Rust ровно один владелец; при присваивании происходит move.', `let s1 = String::from("hi");\nlet s2 = s1;`, 'Создайте `let s = String::from("spriq");`.', `// String\n`, `let s = String::from("spriq");`, [/String::from\s*\(\s*["']spriq["']\s*\)/], 'Строка в куче создана.'),
      makeTopic('rs_borrow', 'Заимствование (&T и &mut T)', 'Средний', 'Ссылки позволяют читать данные без передачи владения.', `fn len(s: &String) -> usize { s.len() }`, 'Напишите `fn size(s: &str) -> usize { s.len() }`.', `// borrowing\n`, `fn size(s: &str) -> usize {\n    s.len()\n}`, [/s\s*:\s*&str/, /s\.len\s*\(\s*\)/], 'Строка заимствована по &str.'),
      makeTopic('rs_struct', 'Структуры struct', 'Средний', 'struct объединяет именованные поля с жёсткой проверкой типов.', `struct Point { x: i32, y: i32 }`, 'Опишите `struct User { name: String, age: u32 }`.', `// struct User\n`, `struct User {\n    name: String,\n    age: u32,\n}`, [/struct\s+User/, /name\s*:\s*String/, /age\s*:\s*u32/], 'Структура User определена.'),
      makeTopic('rs_impl', 'Блоки impl и методы', 'Средний', 'Методы структуры определяются внутри блока impl.', `impl Point { fn x(&self) -> i32 { self.x } }`, 'Реализуйте `impl User { fn age(&self) -> u32 { self.age } }`.', `// impl User\n`, `impl User {\n    fn age(&self) -> u32 {\n        self.age\n    }\n}`, [/impl\s+User/, /fn\s+age\s*\(\s*&self\s*\)/], 'Метод age добавлен.'),
      makeTopic('rs_enum', 'Перечисления enum', 'Средний', 'enum в Rust может хранить данные внутри каждого варианта.', `enum Status { Ok, Err(String) }`, 'Создайте `enum State { Idle, Running, Done }`.', `// enum State\n`, `enum State {\n    Idle,\n    Running,\n    Done,\n}`, [/enum\s+State/, /Idle/, /Done/], 'enum State объявлен.'),
      makeTopic('rs_match', 'Option и match', 'Средний', 'match обязан исчерпывающе обработать все варианты Some(v) и None.', `match opt { Some(v) => v, None => 0 }`, 'Обработайте `opt` через `match` с ветками `Some(v)` и `None`.', `let opt: Option<i32> = Some(7);\n`, `let opt: Option<i32> = Some(7);\nmatch opt {\n    Some(v) => println!("{}", v),\n    None => println!("none"),\n}`, [/match\s+opt/, /Some\s*\(/, /None\s*=>/], 'Ветки Option обработаны.'),
      makeTopic('rs_vec', 'Векторы Vec<T>', 'Средний', 'vec![] создаёт динамический массив в куче.', `let mut v = vec![1, 2];\nv.push(3);`, 'Создайте `let mut v = vec![1, 2];` и добавьте `v.push(3);`.', `// Vec\n`, `let mut v = vec![1, 2];\nv.push(3);`, [/vec!\[1,\s*2\]/, /v\.push\s*\(\s*3\s*\)/], 'v == [1, 2, 3].'),
      makeTopic('rs_result', 'Result<T, E> и оператор ?', 'Продвинутый', 'Оператор ? возвращает ошибку вызывающей функции, убирая вложенность.', `let n: i32 = "42".parse()?;`, 'Используйте `let n: i32 = "42".parse().unwrap_or(0);`.', `// parse\n`, `let n: i32 = "42".parse().unwrap_or(0);`, [/parse\s*\(\s*\)/, /unwrap_or\s*\(\s*0\s*\)/], 'Безопасный парсинг числа.'),
      makeTopic('rs_trait', 'Трейты (trait)', 'Продвинутый', 'trait описывает общее поведение, аналогично интерфейсам.', `trait Speak { fn speak(&self); }`, 'Объявите `trait Draw { fn draw(&self); }`.', `// trait Draw\n`, `trait Draw {\n    fn draw(&self);\n}`, [/trait\s+Draw/, /fn\s+draw\s*\(\s*&self\s*\)/], 'Трейт Draw объявлен.'),
      makeTopic('rs_iter', 'Итераторы и map / filter', 'Продвинутый', 'Цепочки итераторов в Rust компилируются в машинный код без накладных расходов.', `let s: i32 = (1..=5).sum();`, 'Посчитайте сумму чисел `let total: i32 = (1..=5).sum();`.', `// iterator\n`, `let total: i32 = (1..=5).sum();`, [/\(1\.\.=5\)\.sum\s*\(\s*\)/], 'total == 15.'),
      makeTopic('rs_closure', 'Замыкания |x|', 'Продвинутый', 'Замыкания |x| x + 1 захватывают окружение и передаются в итераторы.', `let add_one = |x: i32| x + 1;`, 'Создайте замыкание `let sq = |x: i32| x * x;`.', `// closure\n`, `let sq = |x: i32| x * x;`, [/\|x\s*:\s*i32\|\s*x\s*\*\s*x/], 'Замыкание sq готово.'),
    ],
  },
  {
    id: 'cpp',
    name: 'C++',
    shortName: 'C++',
    fileExt: 'cpp',
    courseTitle: 'cppreference & Modern C++ Guide',
    courseUrl: 'https://en.cppreference.com/',
    sources: [
      { name: 'cppreference.com', url: 'https://en.cppreference.com/', kind: 'Официальная' },
      { name: 'LearnCpp.com', url: 'https://www.learncpp.com/', kind: 'Учебник' },
      { name: 'Metanit: Руководство по C++', url: 'https://metanit.com/cpp/tutorial/', kind: 'Учебник' },
      { name: 'Exercism: C++ Track', url: 'https://exercism.org/tracks/cpp', kind: 'Интерактивный курс' },
    ],
    tagline: 'Алгоритмы, производительность и системная разработка',
    capstoneTitle: 'Пет-проект: Ядро игрового сервера с ELO, Spatial Grid и LRU-кэшем',
    capstoneGoal: 'Строим производительный игровой бэкенд на Modern C++: структуры пространственного индекса, lock-free/RAII ресурсы, бинарный протокол, шаблонные контейнеры и constexpr.',
    petProject: {
      title: 'Движок игрового сервера: ELO, Spatial Grid и LRU (C++)',
      summary: 'Сложное низкоуровневое ядро реального времени: миллионы операций в секунду, строгое управление памятью по RAII, нулевые лишние копирования и обобщённые алгоритмы STL.',
      features: [
        'Индексация сущностей и рейтингов на vector, unordered_map и set',
        'Передача данных по const& и семантика перемещения std::move без копий',
        'Пространственная сортировка, матчмейкинг и расчёт ELO через std::sort и лямбды',
        'Строгий RAII-менеджмент памяти (std::unique_ptr, std::optional)',
        'Шаблонный LRU-кэш (template) и таблицы времени компиляции (constexpr)',
      ],
      outcome: 'Серьёзное системное ядро уровня Senior C++ / Game Engine Developer.',
    },
    topics: [
      makeTopic('cpp_io', 'Ввод/вывод std::cout и std::cin', 'Базовый', 'Потоки из <iostream> обеспечивают типобезопасный ввод и вывод.', `std::cout << "Hi" << std::endl;`, 'Выведите `"Spriq"` с помощью `std::cout << "Spriq";`.', `#include <iostream>\n`, `#include <iostream>\nint main() {\n    std::cout << "Spriq";\n}`, [/std::cout\s*<<\s*"Spriq"/], 'Выведено Spriq.'),
      makeTopic('cpp_auto', 'Вывод типов auto', 'Базовый', 'auto автоматически определяет тип инициализатора, упрощая длинные типы итераторов.', `auto x = 42;`, 'Объявите `auto count = 10;` и `const auto pi = 3.14;`.', `// auto\n`, `auto count = 10;\nconst auto pi = 3.14;`, [/auto\s+count\s*=\s*10/, /const\s+auto\s+pi/], 'Типы выведены.'),
      makeTopic('cpp_vec', 'Контейнер std::vector', 'Базовый', 'std::vector<int> — динамический массив STL с автоматическим управлением памятью.', `std::vector<int> v = {1, 2};\nv.push_back(3);`, 'Создайте `std::vector<int> nums = {1, 2, 3};` и вызовите `nums.push_back(4);`.', `#include <vector>\n\n`, `#include <vector>\nint main() {\n    std::vector<int> nums = {1, 2, 3};\n    nums.push_back(4);\n}`, [/vector\s*<\s*int\s*>\s*nums/, /push_back\s*\(\s*4\s*\)/], 'Элемент добавлен.'),
      makeTopic('cpp_range_for', 'Цикл range-based for', 'Базовый', 'for (int x : v) проходит по всем элементам контейнера без индексов.', `for (int x : nums) sum += x;`, 'Напишите `for (int x : nums) { sum += x; }`.', `// range for\n`, `for (int x : nums) {\n    sum += x;\n}`, [/for\s*\(\s*(const\s+)?int\s+x\s*:\s*nums\s*\)/], 'Проход по всем элементам.'),
      makeTopic('cpp_ref', 'Ссылки const T&', 'Средний', 'Передача по const std::string& избегает дорогого копирования строки.', `size_t len(const std::string& s) { return s.size(); }`, 'Напишите `size_t len(const std::string& s) { return s.size(); }`.', `#include <string>\n`, `#include <string>\nsize_t len(const std::string& s) {\n    return s.size();\n}`, [/const\s+std::string\s*&\s*s/, /return\s+s\.size\s*\(\s*\)/], 'Передача без копирования.'),
      makeTopic('cpp_map', 'std::unordered_map', 'Средний', 'Хеш-таблица со средней сложностью поиска и вставки O(1).', `std::unordered_map<std::string, int> m;`, 'Объявите `std::unordered_map<std::string, int> freq;` и сделайте `freq["a"]++;`.', `#include <unordered_map>\n`, `#include <unordered_map>\nstd::unordered_map<std::string, int> freq;\nfreq["a"]++;`, [/unordered_map/, /freq\["a"\]\+\+/], 'Частота увеличена.'),
      makeTopic('cpp_set', 'std::set и уникальность', 'Средний', 'std::set хранит отсортированные уникальные элементы на базе красно-чёрного дерева.', `std::set<int> s; s.insert(5);`, 'Создайте `std::set<int> s;` и добавьте `s.insert(5);`.', `#include <set>\n`, `#include <set>\nstd::set<int> s;\ns.insert(5);`, [/std::set\s*<\s*int\s*>/, /s\.insert\s*\(\s*5\s*\)/], '5 добавлено в set.'),
      makeTopic('cpp_pair', 'std::pair и structured binding', 'Средний', 'C++17 позволяет распаковать пару: auto [a, b] = p;.', `auto [k, v] = pair;`, 'Распакуйте `pair` в `auto [a, b] = pair;`.', `// C++17\n`, `auto [a, b] = pair;`, [/auto\s*\[\s*a\s*,\s*b\s*\]\s*=\s*pair/], 'Распаковка выполнена.'),
      makeTopic('cpp_sort', 'std::sort и алгоритмы', 'Средний', 'std::sort сортирует диапазон [begin, end) за O(n log n).', `std::sort(v.begin(), v.end());`, 'Отсортируйте `nums` через `std::sort(nums.begin(), nums.end());`.', `#include <algorithm>\n`, `#include <algorithm>\nstd::sort(nums.begin(), nums.end());`, [/std::sort\s*\(\s*nums\.begin\s*\(\s*\)\s*,\s*nums\.end\s*\(\s*\)\s*\)/], 'Вектор отсортирован.'),
      makeTopic('cpp_lambda', 'Лямбда-выражения', 'Средний', 'Лямбда [захват](параметры){ тело } задаёт компаратор или callback на месте.', `auto sq = [](int x) { return x * x; };`, 'Создайте лямбду `auto add = [](int a, int b) { return a + b; };`.', `// lambda\n`, `auto add = [](int a, int b) { return a + b; };`, [/\[\s*\]\s*\(\s*int\s+a\s*,\s*int\s+b\s*\)/], 'Лямбда add готова.'),
      makeTopic('cpp_struct', 'Классы и списки инициализации', 'Средний', 'Инициализация полей в списке : x_(x) быстрее присваивания в теле конструктора.', `struct Point { int x; int y; };`, 'Опишите `struct Point { int x; int y; };`.', `// Point\n`, `struct Point {\n    int x;\n    int y;\n};`, [/struct\s+Point/, /int\s+x;/, /int\s+y;/], 'Структура создана.'),
      makeTopic('cpp_smart', 'Умный указатель std::unique_ptr', 'Продвинутый', 'std::unique_ptr автоматически освобождает память при выходе из области видимости (RAII).', `auto p = std::make_unique<int>(42);`, 'Создайте `auto p = std::make_unique<int>(42);`.', `#include <memory>\n`, `#include <memory>\nauto p = std::make_unique<int>(42);`, [/make_unique\s*<\s*int\s*>\s*\(\s*42\s*\)/], 'Память управляется по RAII.'),
      makeTopic('cpp_opt', 'std::optional<T>', 'Продвинутый', 'std::optional представляет значение, которое может отсутствовать.', `std::optional<int> x = std::nullopt;`, 'Объявите `std::optional<int> res = 7;`.', `#include <optional>\n`, `#include <optional>\nstd::optional<int> res = 7;`, [/std::optional\s*<\s*int\s*>\s*res/], 'optional содержит 7.'),
      makeTopic('cpp_template', 'Шаблоны функций (template)', 'Продвинутый', 'template <typename T> позволяет писать обобщённые алгоритмы без потери скорости.', `template <typename T> T maxVal(T a, T b) { return a > b ? a : b; }`, 'Напишите `template <typename T> T id(T x) { return x; }`.', `// template\n`, `template <typename T>\nT id(T x) {\n    return x;\n}`, [/template\s*<\s*typename\s+T\s*>/, /return\s+x;/], 'Шаблон id готов.'),
      makeTopic('cpp_move', 'Семантика перемещения std::move', 'Продвинутый', 'std::move передаёт владение ресурсом (например, строкой) без копирования буфера.', `std::string b = std::move(a);`, 'Переместите строку `a` в `b`: `std::string b = std::move(a);`.', `#include <utility>\n`, `#include <utility>\nstd::string b = std::move(a);`, [/std::move\s*\(\s*a\s*\)/], 'Ресурс перемещён.'),
      makeTopic('cpp_constexpr', 'Вычисления на компиляции constexpr', 'Продвинутый', 'constexpr позволяет вычислять константы и функции ещё во время компиляции.', `constexpr int sq(int x) { return x * x; }`, 'Объявите `constexpr int MAX_SIZE = 100;`.', `// constexpr\n`, `constexpr int MAX_SIZE = 100;`, [/constexpr\s+int\s+MAX_SIZE\s*=\s*100/], 'Константа времени компиляции.'),
    ],
  },
  {
    id: 'java',
    name: 'Java',
    shortName: 'Java',
    fileExt: 'java',
    courseTitle: 'Oracle Java Documentation (docs.oracle.com)',
    courseUrl: 'https://docs.oracle.com/en/java/',
    sources: [
      { name: 'Oracle Java Docs', url: 'https://docs.oracle.com/en/java/', kind: 'Официальная' },
      { name: 'Metanit: Руководство по Java', url: 'https://metanit.com/java/tutorial/', kind: 'Учебник' },
      { name: 'Code-basics: Java', url: 'https://code-basics.com/languages/java', kind: 'Интерактивный курс' },
      { name: 'Exercism: Java Track', url: 'https://exercism.org/tracks/java', kind: 'Интерактивный курс' },
    ],
    tagline: 'Enterprise-системы, банки, Android и Spring Boot',
    capstoneTitle: 'Пет-проект: Финтех/LMS-платформа с Event Sourcing и CQRS',
    capstoneGoal: 'Проектируем корпоративную высоконагруженную систему на Java 17+: неизменяемые доменные агрегаты, двойная бухгалтерская книга (ledger), Stream-проекции, Optional и CompletableFuture.',
    petProject: {
      title: 'Enterprise-ядро: Ledger, Event Sourcing и CQRS (Java 17+)',
      summary: 'Архитектурно масштабный проект банковского/LMS-класса: неизменяемые события, идемпотентные проводки, проекции чтения на Stream API, типизированные репозитории и неблокирующая оркестрация.',
      features: [
        'Доменные агрегаты, события и команды на record, sealed/interface и enum',
        'Индексация проекций чтения и проверка инвариантов (List, HashSet, HashMap)',
        'Сложная финансовая и учебная отчётность на цепочках Stream API',
        'Контракты без null (Optional), equals/hashCode и доменные исключения',
        'Обобщённый Event Store (Generics) и асинхронный процессор (CompletableFuture)',
      ],
      outcome: 'Проект уровня Senior Java Enterprise Architect, готовый к Spring Boot и Kafka.',
    },
    topics: [
      makeTopic('java_vars', 'Типы и вывод var', 'Базовый', 'С Java 10 локальные переменные можно объявлять через var, сохраняя строгую типизацию.', `var title = "Spriq";\nint count = 5;`, 'Объявите `String lang = "Java";` и `int year = 2026;`.', `// переменные\n`, `String lang = "Java";\nint year = 2026;`, [/String\s+lang\s*=\s*"Java"/, /int\s+year\s*=\s*2026/], 'Переменные объявлены.'),
      makeTopic('java_if', 'Условия и switch-выражение', 'Базовый', 'Современный switch возвращает значение с помощью стрелочной записи case ->.', `String res = switch (day) { case 1 -> "Пн"; default -> "Другой"; };`, 'Напишите `if (score >= 80) { return "ok"; }`.', `// условие\n`, `if (score >= 80) {\n    return "ok";\n}`, [/if\s*\(\s*score\s*>=\s*80\s*\)/], 'Проверка балла.'),
      makeTopic('java_loops', 'Циклы for и for-each', 'Базовый', 'for (var x : list) удобно проходит по любой коллекции Iterable.', `for (int x : nums) sum += x;`, 'Обойдите массив `nums` через `for (int x : nums) { sum += x; }`.', `// for-each\n`, `for (int x : nums) {\n    sum += x;\n}`, [/for\s*\(\s*int\s+x\s*:\s*nums\s*\)/], 'Обход выполнен.'),
      makeTopic('java_list', 'Списки List.of и ArrayList', 'Базовый', 'List.of(...) создаёт неизменяемый список, а new ArrayList<>() — изменяемый.', `var list = new ArrayList<String>();\nlist.add("a");`, 'Создайте `var nums = List.of(1, 2, 3);`.', `// List.of\n`, `var nums = List.of(1, 2, 3);`, [/List\.of\s*\(\s*1\s*,\s*2\s*,\s*3\s*\)/], 'Неизменяемый список создан.'),
      makeTopic('java_map', 'HashMap и getOrDefault', 'Средний', 'map.getOrDefault(key, 0) безопасно возвращает значение по умолчанию.', `map.put(k, map.getOrDefault(k, 0) + 1);`, 'Увеличьте счётчик для ключа `w`: `counts.put(w, counts.getOrDefault(w, 0) + 1);`.', `// counts\n`, `counts.put(w, counts.getOrDefault(w, 0) + 1);`, [/getOrDefault\s*\(\s*w\s*,\s*0\s*\)/], 'Частота обновлена.'),
      makeTopic('java_set', 'HashSet и уникальность', 'Средний', 'HashSet хранит уникальные элементы и проверяет contains() за O(1).', `Set<String> s = new HashSet<>();`, 'Создайте `Set<Integer> s = new HashSet<>();` и добавьте `s.add(10);`.', `// HashSet\n`, `Set<Integer> s = new HashSet<>();\ns.add(10);`, [/HashSet/, /s\.add\s*\(\s*10\s*\)/], '10 добавлено в Set.'),
      makeTopic('java_record', 'Record-классы (Java 17+)', 'Базовый', 'record автоматически создаёт конструктор, геттеры, equals, hashCode и toString.', `public record Point(int x, int y) {}`, 'Объявите `public record User(String name, int age) {}`.', `// record\n`, `public record User(String name, int age) {}`, [/record\s+User\s*\(\s*String\s+name\s*,\s*int\s+age\s*\)/], 'Модель User готова.'),
      makeTopic('java_iface', 'Интерфейсы и default-методы', 'Средний', 'Интерфейс задаёт контракт поведения класса.', `public interface Greeter { String greet(); }`, 'Объявите `public interface Task { void run(); }`.', `// interface\n`, `public interface Task {\n    void run();\n}`, [/interface\s+Task/, /void\s+run\s*\(\s*\)/], 'Интерфейс Task создан.'),
      makeTopic('java_enum', 'Перечисления enum', 'Средний', 'enum в Java может содержать поля, конструкторы и методы.', `enum Status { NEW, DONE }`, 'Создайте `enum Level { EASY, MEDIUM, HARD }`.', `// enum Level\n`, `enum Level {\n    EASY,\n    MEDIUM,\n    HARD\n}`, [/enum\s+Level/, /EASY/, /HARD/], 'enum Level объявлен.'),
      makeTopic('java_stream', 'Stream API: filter и toList', 'Средний', 'Stream API декларативно фильтрует и преобразует коллекции.', `var res = nums.stream().filter(n -> n > 10).toList();`, 'Отфильтруйте `nums` оставив `n > 10` через `stream().filter(n -> n > 10).toList()`.', `var result = nums.stream()\n;\n`, `var result = nums.stream()\n    .filter(n -> n > 10)\n    .toList();`, [/\.stream\s*\(\s*\)/, /\.filter\s*\(\s*n\s*->\s*n\s*>\s*10\s*\)/, /\.toList\s*\(\s*\)/], 'Список отфильтрован.'),
      makeTopic('java_map_stream', 'Stream API: map', 'Средний', 'map() преобразует каждый элемент потока в новое значение.', `var upper = names.stream().map(String::toUpperCase).toList();`, 'Преобразуйте `nums` в квадраты: `var sq = nums.stream().map(n -> n * n).toList();`.', `// map\n`, `var sq = nums.stream().map(n -> n * n).toList();`, [/\.map\s*\(/, /\.toList\s*\(\s*\)/], 'Элементы возведены в квадрат.'),
      makeTopic('java_optional', 'Optional и защита от null', 'Продвинутый', 'Optional<T> избавляет от NullPointerException и даёт .orElse(...).', `String role = opt.orElse("guest");`, 'Получите `String name = opt.orElse("anonymous");`.', `// Optional\n`, `String name = opt.orElse("anonymous");`, [/opt\.orElse\s*\(\s*"anonymous"\s*\)/], 'Безопасное извлечение значения.'),
      makeTopic('java_except', 'Исключения try / catch', 'Средний', 'Блок try-with-resources автоматически закрывает потоки и соединения.', `try { parse(); } catch (Exception e) { log(e); }`, 'Оберните `Integer.parseInt("x")` в `try / catch (NumberFormatException e)`.', `// try/catch\n`, `try {\n    Integer.parseInt("x");\n} catch (NumberFormatException e) {\n    System.out.println("err");\n}`, [/catch\s*\(\s*NumberFormatException/], 'Исключение перехвачено.'),
      makeTopic('java_generics', 'Generics <T>', 'Продвинутый', 'Обобщения обеспечивают типобезопасность коллекций и классов во время компиляции.', `class Box<T> { T value; }`, 'Объявите `class Box<T> { private T value; }`.', `// Box<T>\n`, `class Box<T> {\n    private T value;\n}`, [/class\s+Box\s*<\s*T\s*>/], 'Обобщённый класс создан.'),
      makeTopic('java_equals', 'equals и hashCode', 'Продвинутый', 'Если переопределяете equals(), обязательно переопределяйте hashCode() для HashMap/HashSet.', `Objects.hash(id, name);`, 'Верните хеш через `return Objects.hash(id, name);`.', `// hashCode\n`, `return Objects.hash(id, name);`, [/Objects\.hash\s*\(\s*id\s*,\s*name\s*\)/], 'Хеш вычислен корректно.'),
      makeTopic('java_cf', 'CompletableFuture', 'Продвинутый', 'CompletableFuture позволяет строить неблокирующие асинхронные цепочки.', `CompletableFuture.supplyAsync(() -> "ok");`, 'Запустите задачу через `CompletableFuture.supplyAsync(() -> "done");`.', `// async\n`, `CompletableFuture.supplyAsync(() -> "done");`, [/CompletableFuture\.supplyAsync/], 'Асинхронная задача запущена.'),
    ],
  },
];

const MASTERY_EXTRAS: Record<ProgLangId, ProgTopic[]> = {
  python: PYTHON_MASTERY_TOPICS,
  sql: SQL_MASTERY_TOPICS,
  typescript: TYPESCRIPT_MASTERY_TOPICS,
  go: GO_MASTERY_TOPICS,
  rust: RUST_MASTERY_TOPICS,
  cpp: CPP_MASTERY_TOPICS,
  java: JAVA_MASTERY_TOPICS,
};

export const PROGRAMMING_LANGUAGES: ProgLanguage[] = RAW_PROGRAMMING_LANGUAGES.map(
  (lang) => ({
    ...lang,
    topics: [...insertGapTopics(lang.id, lang.topics), ...(MASTERY_EXTRAS[lang.id] ?? [])],
  }),
);

export const TOTAL_PROG_TOPICS = PROGRAMMING_LANGUAGES.reduce(
  (sum, lang) => sum + lang.topics.length,
  0,
);
