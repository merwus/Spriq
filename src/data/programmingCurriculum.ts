export type ProgLangId = 'python' | 'sql' | 'typescript' | 'go' | 'rust' | 'cpp' | 'java';

export interface ProgTopic {
  id: string;
  title: string;
  level: 'Базовый' | 'Средний' | 'Продвинутый';
  theory: string;
  example: string;
  taskPrompt: string;
  starterCode: string;
  solutionCode: string;
  hintNotes: string[];
  requiredPatterns: RegExp[];
  expectedSummary: string;
}

export interface ProgLanguage {
  id: ProgLangId;
  name: string;
  shortName: string;
  fileExt: string;
  courseTitle: string;
  courseUrl: string;
  tagline: string;
  topics: ProgTopic[];
}

export const PROGRAMMING_LANGUAGES: ProgLanguage[] = [
  {
    id: 'python',
    name: 'Python',
    shortName: 'Python',
    fileExt: 'py',
    courseTitle: 'The Python Tutorial (docs.python.org)',
    courseUrl: 'https://docs.python.org/3/tutorial/',
    tagline: 'Бэкенд, автоматизация, анализ данных и ML',
    topics: [
      {
        id: 'py_vars',
        title: 'Переменные, типы и f-строки',
        level: 'Базовый',
        theory:
          'В Python типы выводятся автоматически при присваивании (`str`, `int`, `float`, `bool`). Для удобного форматирования строк используют f-строки: `f"Привет, {name}"`.',
        example: `name = "Алексей"\nscore = 92\nprint(f"{name}: {score} баллов")`,
        taskPrompt:
          'Объявите переменные `lang = "Python"` и `year = 2026`, затем выведите строку `f"{lang} {year}"` через `print()`.',
        starterCode: `# Объявите переменные и выведите f-строку\n`,
        solutionCode: `lang = "Python"\nyear = 2026\nprint(f"{lang} {year}")`,
        hintNotes: [
          'Создайте строковую переменную lang.',
          'Создайте числовую переменную year.',
          'Выведите результат через print и f-строку.',
        ],
        requiredPatterns: [/lang\s*=\s*["']Python["']/, /year\s*=\s*2026/, /print\s*\(\s*f["']/],
        expectedSummary: 'Вывод: Python 2026.',
      },
      {
        id: 'py_cond',
        title: 'Условия if / elif / else',
        level: 'Базовый',
        theory:
          'Ветвление строится отступами (4 пробела). Для цепочки условий используют `elif`, для логических операций — `and`, `or`, `not`.',
        example: `if score >= 80:\n    grade = "Отлично"\nelif score >= 60:\n    grade = "Хорошо"\nelse:\n    grade = "Повторить"`,
        taskPrompt:
          'Напишите функцию `is_adult(age)`, которая возвращает `True`, если `age >= 18`, иначе `False`.',
        starterCode: `def is_adult(age):\n    # верните True или False\n    pass`,
        solutionCode: `def is_adult(age):\n    if age >= 18:\n        return True\n    return False`,
        hintNotes: [
          'Объявите функцию is_adult(age).',
          'Проверьте условие age >= 18.',
          'Верните True при выполнении условия.',
          'В остальных случаях верните False.',
        ],
        requiredPatterns: [/def\s+is_adult\s*\(\s*age\s*\)/, /age\s*>=\s*18/, /return\s+True/i],
        expectedSummary: 'is_adult(18) -> True, is_adult(15) -> False.',
      },
      {
        id: 'py_comp',
        title: 'Списки и List Comprehension',
        level: 'Базовый',
        theory:
          'Генератор списка `[expr for x in items if cond]` заменяет цикл с `append()` одной читаемой строкой и работает быстрее.',
        example: `evens = [x for x in range(10) if x % 2 == 0]`,
        taskPrompt:
          'Создайте список `squares` из квадратов только чётных чисел из `nums = [1, 2, 3, 4, 5, 6]`.',
        starterCode: `nums = [1, 2, 3, 4, 5, 6]\n# создайте squares через list comprehension`,
        solutionCode: `nums = [1, 2, 3, 4, 5, 6]\nsquares = [x * x for x in nums if x % 2 == 0]`,
        hintNotes: [
          'Исходный список nums уже задан.',
          'Используйте квадратные скобки, цикл for и условие x % 2 == 0.',
        ],
        requiredPatterns: [/squares\s*=\s*\[/, /for\s+\w+\s+in\s+nums/, /%\s*2\s*==\s*0/],
        expectedSummary: 'Результат: [4, 16, 36].',
      },
      {
        id: 'py_dict',
        title: 'Словари и подсчёт частот',
        level: 'Средний',
        theory:
          'Метод `counts.get(key, 0)` безопасно возвращает текущее значение ключа или `0`, если ключа ещё нет в словаре.',
        example: `freq = {}\nfor ch in "abca":\n    freq[ch] = freq.get(ch, 0) + 1`,
        taskPrompt:
          'Посчитайте частоту каждого слова в `words = ["sql", "py", "sql"]` в словаре `counts`.',
        starterCode: `words = ["sql", "py", "sql"]\ncounts = {}\n# пройдите циклом по words`,
        solutionCode: `words = ["sql", "py", "sql"]\ncounts = {}\nfor w in words:\n    counts[w] = counts.get(w, 0) + 1`,
        hintNotes: [
          'Исходные данные заданы.',
          'Инициализируйте пустой словарь counts.',
          'Запустите цикл for w in words.',
          'Обновите counts[w] через .get(w, 0) + 1.',
        ],
        requiredPatterns: [/counts\s*=\s*\{\}/, /for\s+\w+\s+in\s+words/, /\.get\s*\(/],
        expectedSummary: 'Результат: {"sql": 2, "py": 1}.',
      },
      {
        id: 'py_oop',
        title: 'Классы и dataclass',
        level: 'Продвинутый',
        theory:
          'Декоратор `@dataclass` автоматически создаёт `__init__`, `__repr__` и `__eq__`, сокращая шаблонный код моделей данных.',
        example: `from dataclasses import dataclass\n\n@dataclass\nclass User:\n    name: str\n    active: bool = True`,
        taskPrompt:
          'Опишите dataclass `Task` с полями `title: str` и `done: bool = False`.',
        starterCode: `from dataclasses import dataclass\n\n# объявите класс Task`,
        solutionCode: `from dataclasses import dataclass\n\n@dataclass\nclass Task:\n    title: str\n    done: bool = False`,
        hintNotes: [
          'Импортируйте dataclass.',
          'Добавьте декоратор @dataclass.',
          'Объявите class Task:',
          'Добавьте поле title: str.',
          'Добавьте поле done: bool = False.',
        ],
        requiredPatterns: [/@dataclass/, /class\s+Task/, /title\s*:\s*str/, /done\s*:\s*bool\s*=\s*False/],
        expectedSummary: 'Создана типобезопасная модель Task.',
      },
    ],
  },
  {
    id: 'sql',
    name: 'SQL',
    shortName: 'SQL',
    fileExt: 'sql',
    courseTitle: 'PostgreSQL Documentation (postgresql.org)',
    courseUrl: 'https://www.postgresql.org/docs/current/tutorial.html',
    tagline: 'Реляционные базы данных, аналитика и отчётность (реальный SQLite WASM)',
    topics: [
      {
        id: 'sql_select',
        title: 'SELECT, WHERE и сортировка',
        level: 'Базовый',
        theory:
          'Оператор `SELECT` выбирает столбцы, `WHERE` фильтрует строки, а `ORDER BY ... DESC` сортирует результат по убыванию.',
        example: `SELECT user_id, score\nFROM attempts\nWHERE module = 'math'\nORDER BY score DESC;`,
        taskPrompt:
          'Выберите `user_id` и `score` из `attempts` для строк с `score >= 85`.',
        starterCode: `-- Таблица: attempts(id, user_id, module, score)\nSELECT user_id, score\nFROM attempts\n-- добавьте фильтр`,
        solutionCode: `SELECT user_id, score\nFROM attempts\nWHERE score >= 85;`,
        hintNotes: [
          'Выберите столбцы user_id и score.',
          'Укажите таблицу FROM attempts.',
          'Отфильтруйте через WHERE score >= 85.',
        ],
        requiredPatterns: [/select/i, /from\s+attempts/i, /where\s+score\s*>=\s*85/i],
        expectedSummary: 'Выбраны все попытки с баллом не ниже 85.',
      },
      {
        id: 'sql_groupby',
        title: 'GROUP BY и HAVING',
        level: 'Базовый',
        theory:
          '`WHERE` фильтрует отдельные строки до группировки, а `HAVING` — уже агрегированные группы (`COUNT`, `AVG`, `SUM`).',
        example: `SELECT module, AVG(score)\nFROM attempts\nGROUP BY module\nHAVING COUNT(*) > 2;`,
        taskPrompt:
          'Сгруппируйте `attempts` по `user_id` и верните только пользователей с `COUNT(*) > 3`.',
        starterCode: `SELECT user_id, COUNT(*) AS total\nFROM attempts\n-- добавьте группировку и HAVING`,
        solutionCode: `SELECT user_id, COUNT(*) AS total\nFROM attempts\nGROUP BY user_id\nHAVING COUNT(*) > 3;`,
        hintNotes: [
          'Выберите user_id и COUNT(*) AS total.',
          'Укажите FROM attempts.',
          'Сгруппируйте GROUP BY user_id.',
          'Добавьте HAVING COUNT(*) > 3.',
        ],
        requiredPatterns: [/group\s+by\s+user_id/i, /having\s+count\s*\(\s*\*\s*\)\s*>\s*3/i],
        expectedSummary: 'Найдены пользователи с более чем 3 попытками.',
      },
      {
        id: 'sql_cte',
        title: 'CTE (WITH ... AS)',
        level: 'Средний',
        theory:
          'Общее табличное выражение (`WITH`) позволяет разбить сложный запрос на читаемые именованные шаги.',
        example: `WITH passed AS (\n  SELECT * FROM attempts WHERE score >= 70\n)\nSELECT COUNT(*) FROM passed;`,
        taskPrompt:
          'Создайте CTE `high_scores` со строками `score >= 80` и верните `COUNT(*)` из него.',
        starterCode: `WITH high_scores AS (\n  SELECT user_id, score\n  FROM attempts\n  -- добавьте условие\n)\nSELECT COUNT(*) FROM high_scores;`,
        solutionCode: `WITH high_scores AS (\n  SELECT user_id, score\n  FROM attempts\n  WHERE score >= 80\n)\nSELECT COUNT(*) FROM high_scores;`,
        hintNotes: [
          'Начните с WITH high_scores AS (',
          'Выберите user_id, score.',
          'Из таблицы FROM attempts.',
          'Добавьте фильтр WHERE score >= 80.',
          'Закройте скобку CTE и посчитайте COUNT(*).',
        ],
        requiredPatterns: [/with\s+high_scores\s+as/i, /where\s+score\s*>=\s*80/i, /count\s*\(\s*\*\s*\)/i],
        expectedSummary: 'Посчитано количество попыток с баллом >= 80.',
      },
      {
        id: 'sql_window',
        title: 'Оконная функция ROW_NUMBER',
        level: 'Продвинутый',
        theory:
          'Оконные функции вычисляются поверх группы строк (`PARTITION BY`), но не схлопывают таблицу, сохраняя каждую строку.',
        example: `SELECT user_id, score, RANK() OVER (ORDER BY score DESC)\nFROM attempts;`,
        taskPrompt:
          'Пронумеруйте попытки каждого пользователя по убыванию `score` через `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY score DESC) AS rn`.',
        starterCode: `SELECT\n  user_id,\n  score,\n  -- добавьте оконную функцию\nFROM attempts;`,
        solutionCode: `SELECT\n  user_id,\n  score,\n  ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY score DESC) AS rn\nFROM attempts;`,
        hintNotes: [
          'Начните SELECT.',
          'Выберите user_id и score.',
          'Добавьте ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY score DESC) AS rn.',
          'Завершите FROM attempts;',
        ],
        requiredPatterns: [/row_number\s*\(\s*\)\s*over/i, /partition\s+by\s+user_id/i, /order\s+by\s+score\s+desc/i],
        expectedSummary: 'Каждая попытка получила ранг внутри своего user_id.',
      },
    ],
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    shortName: 'TypeScript',
    fileExt: 'ts',
    courseTitle: 'TypeScript Handbook (typescriptlang.org)',
    courseUrl: 'https://www.typescriptlang.org/docs/handbook/intro.html',
    tagline: 'Типизированный JavaScript для веб-приложений и Node.js',
    topics: [
      {
        id: 'ts_types',
        title: 'Типы и интерфейсы (interface)',
        level: 'Базовый',
        theory:
          '`interface` описывает форму объекта: обязательные и опциональные поля (`?`), что ловит ошибки ещё на этапе компиляции.',
        example: `interface Book {\n  title: string;\n  pages: number;\n  note?: string;\n}`,
        taskPrompt:
          'Опишите интерфейс `User` с полями `id: number`, `name: string` и необязательным `email?: string`.',
        starterCode: `// Объявите interface User\n`,
        solutionCode: `interface User {\n  id: number;\n  name: string;\n  email?: string;\n}`,
        hintNotes: [
          'Начните объявление interface User {',
          'Добавьте поле id: number;',
          'Добавьте поле name: string;',
          'Добавьте необязательное поле email?: string;',
          'Закройте блок скобкой }.',
        ],
        requiredPatterns: [/interface\s+User/, /id\s*:\s*number/, /name\s*:\s*string/, /email\?\s*:\s*string/],
        expectedSummary: 'Интерфейс User объявлен корректно.',
      },
      {
        id: 'ts_generics',
        title: 'Дженерики (Generics <T>)',
        level: 'Средний',
        theory:
          'Дженерики `<T>` позволяют писать переиспользуемые функции, сохраняя точный тип входного и выходного значения.',
        example: `function identity<T>(value: T): T {\n  return value;\n}`,
        taskPrompt:
          'Напишите обобщённую функцию `first<T>(items: T[]): T | undefined`, возвращающую первый элемент массива.',
        starterCode: `// Напишите функцию first<T>\n`,
        solutionCode: `function first<T>(items: T[]): T | undefined {\n  return items[0];\n}`,
        hintNotes: [
          'Объявите сигнатуру function first<T>(items: T[]): T | undefined {',
          'Верните первый элемент items[0].',
          'Закройте функцию.',
        ],
        requiredPatterns: [/function\s+first\s*<\s*T\s*>/, /items\s*:\s*T\[\]/, /return\s+items\[0\]/],
        expectedSummary: 'Функция first<T> сохраняет тип элементов массива.',
      },
      {
        id: 'ts_union',
        title: 'Union-типы и сужение (narrowing)',
        level: 'Продвинутый',
        theory:
          'Тип `string | number` допускает оба варианта, а проверка `typeof` внутри функции «сужает» тип для безопасной работы.',
        example: `type Status = "idle" | "loading" | "done";`,
        taskPrompt:
          'Создайте строковый union-тип `Role = "student" | "mentor" | "admin"`.',
        starterCode: `// Объявите type Role\n`,
        solutionCode: `type Role = "student" | "mentor" | "admin";`,
        hintNotes: ['Используйте ключевое слово type Role = ... с тремя строковыми литералами через |.'],
        requiredPatterns: [/type\s+Role\s*=/, /"student"|'student'/, /"mentor"|'mentor'/, /"admin"|'admin'/],
        expectedSummary: 'Union-тип Role ограничивает допустимые роли.',
      },
    ],
  },
  {
    id: 'go',
    name: 'Go',
    shortName: 'Go',
    fileExt: 'go',
    courseTitle: 'A Tour of Go (go.dev/tour)',
    courseUrl: 'https://go.dev/tour/',
    tagline: 'Высоконагруженные серверы, микросервисы и облачная инфраструктура',
    topics: [
      {
        id: 'go_func',
        title: 'Функции и пакеты',
        level: 'Базовый',
        theory:
          'В Go типы параметров пишутся после имени, а функция может возвращать сразу несколько значений (например, результат и `error`).',
        example: `func add(a, b int) int {\n    return a + b\n}`,
        taskPrompt:
          'Напишите функцию `square(n int) int`, которая возвращает `n * n`.',
        starterCode: `package main\n\n// объявите func square\n`,
        solutionCode: `package main\n\nfunc square(n int) int {\n    return n * n\n}`,
        hintNotes: [
          'Укажите package main.',
          'Оставьте пустую строку.',
          'Объявите func square(n int) int {',
          'Верните return n * n.',
          'Закройте скобку }.',
        ],
        requiredPatterns: [/func\s+square\s*\(\s*n\s+int\s*\)\s*int/, /return\s+n\s*\*\s*n/],
        expectedSummary: 'square(5) возвращает 25.',
      },
      {
        id: 'go_struct',
        title: 'Структуры (struct) и методы',
        level: 'Средний',
        theory:
          'В Go вместо классов используют `struct` и методы с получателем (receiver): `func (u User) Greet() string`.',
        example: `type Point struct {\n    X int\n    Y int\n}`,
        taskPrompt:
          'Опишите структуру `User` с полями `Name string` и `Age int`.',
        starterCode: `package main\n\n// объявите type User struct\n`,
        solutionCode: `package main\n\ntype User struct {\n    Name string\n    Age  int\n}`,
        hintNotes: [
          'Оставьте package main.',
          'Объявите type User struct {',
          'Добавьте Name string.',
          'Добавьте Age int.',
          'Закройте блок }.',
        ],
        requiredPatterns: [/type\s+User\s+struct/, /Name\s+string/, /Age\s+int/],
        expectedSummary: 'Структура User определена корректно.',
      },
      {
        id: 'go_goroutine',
        title: 'Горутины и каналы',
        level: 'Продвинутый',
        theory:
          'Ключевое слово `go` запускает лёгкий поток (горутину), а каналы (`make(chan T)`) безопасно передают данные между ними.',
        example: `ch := make(chan int)\ngo func() { ch <- 42 }()\nval := <-ch`,
        taskPrompt:
          'Создайте строковый канал `ch := make(chan string)` и отправьте в него `"ok"` (`ch <- "ok"`).',
        starterCode: `// создайте канал и отправьте "ok"\n`,
        solutionCode: `ch := make(chan string)\nch <- "ok"`,
        hintNotes: ['Создайте канал make(chan string).', 'Отправьте строку оператором <-.'],
        requiredPatterns: [/make\s*\(\s*chan\s+string\s*\)/, /ch\s*<-\s*["']ok["']/],
        expectedSummary: 'Создан канал и отправлено сообщение "ok".',
      },
    ],
  },
  {
    id: 'rust',
    name: 'Rust',
    shortName: 'Rust',
    fileExt: 'rs',
    courseTitle: 'The Rust Programming Language (The Book)',
    courseUrl: 'https://doc.rust-lang.org/book/',
    tagline: 'Системное программирование с гарантией безопасности памяти',
    topics: [
      {
        id: 'rs_let',
        title: 'Неизменяемость (let / mut)',
        level: 'Базовый',
        theory:
          'По умолчанию переменные в Rust неизменяемы (`let x = 5;`). Чтобы менять значение, нужно явно указать `mut`.',
        example: `let mut count = 0;\ncount += 1;`,
        taskPrompt:
          'Создайте изменяемую переменную `mut score = 10` и увеличьте её на 5 (`score += 5;`).',
        starterCode: `fn main() {\n    // ваш код здесь\n}`,
        solutionCode: `fn main() {\n    let mut score = 10;\n    score += 5;\n}`,
        hintNotes: [
          'Начните функцию fn main() {',
          'Объявите let mut score = 10;',
          'Прибавьте 5: score += 5;',
          'Закройте скобку }.',
        ],
        requiredPatterns: [/let\s+mut\s+score\s*=\s*10/, /score\s*\+=\s*5/],
        expectedSummary: 'score равен 15 без нарушений borrow checker.',
      },
      {
        id: 'rs_match',
        title: 'Option и сопоставление match',
        level: 'Средний',
        theory:
          'В Rust нет `null` — вместо него используют `Option<T>` (`Some(v)` / `None`), который проверяется через `match`.',
        example: `match value {\n    Some(x) => println!("{}", x),\n    None => println!("пусто"),\n}`,
        taskPrompt:
          'Напишите `match opt`, обрабатывающий ветки `Some(v)` и `None`.',
        starterCode: `let opt: Option<i32> = Some(7);\n// обработайте opt через match`,
        solutionCode: `let opt: Option<i32> = Some(7);\nmatch opt {\n    Some(v) => println!("{}", v),\n    None => println!("none"),\n}`,
        hintNotes: [
          'Объявите opt.',
          'Начните блок match opt {',
          'Обработайте Some(v) => ...',
          'Обработайте None => ...',
        ],
        requiredPatterns: [/match\s+opt/, /Some\s*\(/, /None\s*=>/],
        expectedSummary: 'Обе ветки Option обработаны исчерпывающе.',
      },
      {
        id: 'rs_fn',
        title: 'Функции и возврат выражения',
        level: 'Базовый',
        theory:
          'Последнее выражение в функции без точки с запятой автоматически становится возвращаемым значением.',
        example: `fn double(x: i32) -> i32 {\n    x * 2\n}`,
        taskPrompt:
          'Напишите функцию `fn add(a: i32, b: i32) -> i32`, возвращающую `a + b`.',
        starterCode: `// объявите fn add\n`,
        solutionCode: `fn add(a: i32, b: i32) -> i32 {\n    a + b\n}`,
        hintNotes: [
          'Сигнатура: fn add(a: i32, b: i32) -> i32 {',
          'Тело функции: a + b (без ;).',
          'Закрывающая скобка }.',
        ],
        requiredPatterns: [/fn\s+add\s*\(\s*a\s*:\s*i32\s*,\s*b\s*:\s*i32\s*\)\s*->\s*i32/, /a\s*\+\s*b/],
        expectedSummary: 'Функция add возвращает сумму двух i32.',
      },
    ],
  },
  {
    id: 'cpp',
    name: 'C++',
    shortName: 'C++',
    fileExt: 'cpp',
    courseTitle: 'cppreference & Modern C++ Guide',
    courseUrl: 'https://en.cppreference.com/',
    tagline: 'Алгоритмы, движки, высокопроизводительные приложения и олимпиады',
    topics: [
      {
        id: 'cpp_vec',
        title: 'Контейнер std::vector и range-for',
        level: 'Базовый',
        theory:
          '`std::vector<int>` — динамический массив из STL. Обход удобнее всего делать через range-based цикл `for (int x : nums)`.',
        example: `std::vector<int> v = {1, 2, 3};\nv.push_back(4);`,
        taskPrompt:
          'Создайте `std::vector<int> nums = {1, 2, 3};` и добавьте число `4` через `push_back(4)`.',
        starterCode: `#include <vector>\n\nint main() {\n    // ваш код здесь\n}`,
        solutionCode: `#include <vector>\n\nint main() {\n    std::vector<int> nums = {1, 2, 3};\n    nums.push_back(4);\n}`,
        hintNotes: [
          'Подключите <vector>.',
          'Объявите int main() {',
          'Создайте std::vector<int> nums = {1, 2, 3};',
          'Вызовите nums.push_back(4);',
        ],
        requiredPatterns: [/vector\s*<\s*int\s*>\s*nums/, /push_back\s*\(\s*4\s*\)/],
        expectedSummary: 'Вектор nums содержит {1, 2, 3, 4}.',
      },
      {
        id: 'cpp_ref',
        title: 'Ссылки const T& и оптимизация',
        level: 'Средний',
        theory:
          'Передача больших объектов (например `std::string`) по `const std::string&` избегает лишнего копирования памяти.',
        example: `void printName(const std::string& name) {\n    std::cout << name;\n}`,
        taskPrompt:
          'Напишите сигнатуру функции `size_t len(const std::string& s)`, возвращающей `s.size()`.',
        starterCode: `#include <string>\n// объявите функцию len\n`,
        solutionCode: `#include <string>\nsize_t len(const std::string& s) {\n    return s.size();\n}`,
        hintNotes: [
          'Подключите <string>.',
          'Запишите size_t len(const std::string& s) {',
          'Верните return s.size();',
        ],
        requiredPatterns: [/const\s+std::string\s*&\s*s/, /return\s+s\.size\s*\(\s*\)/],
        expectedSummary: 'Строка передаётся без копирования.',
      },
      {
        id: 'cpp_sort',
        title: 'std::sort и лямбда-функции',
        level: 'Продвинутый',
        theory:
          'Функция `std::sort(v.begin(), v.end(), cmp)` принимает итераторы и при необходимости лямбда-компаратор.',
        example: `std::sort(v.begin(), v.end(), [](int a, int b) { return a > b; });`,
        taskPrompt:
          'Отсортируйте вектор `nums` по возрастанию вызовом `std::sort(nums.begin(), nums.end());`.',
        starterCode: `#include <algorithm>\n#include <vector>\n// вызовите std::sort для nums`,
        solutionCode: `#include <algorithm>\n#include <vector>\nstd::sort(nums.begin(), nums.end());`,
        hintNotes: ['Используйте std::sort(nums.begin(), nums.end());'],
        requiredPatterns: [/std::sort\s*\(\s*nums\.begin\s*\(\s*\)\s*,\s*nums\.end\s*\(\s*\)\s*\)/],
        expectedSummary: 'Вектор отсортирован за O(n log n).',
      },
    ],
  },
  {
    id: 'java',
    name: 'Java',
    shortName: 'Java',
    fileExt: 'java',
    courseTitle: 'Oracle Java Documentation (docs.oracle.com)',
    courseUrl: 'https://docs.oracle.com/en/java/',
    tagline: 'Enterprise-системы, банки, Android и Spring Boot',
    topics: [
      {
        id: 'java_record',
        title: 'Record-классы (Java 17+)',
        level: 'Базовый',
        theory:
          'Ключевое слово `record` создаёт неизменяемый класс данных с конструктором, геттерами, `equals()`, `hashCode()` и `toString()`.',
        example: `public record Point(int x, int y) {}`,
        taskPrompt:
          'Объявите `public record User(String name, int age) {}`.',
        starterCode: `// Объявите record User\n`,
        solutionCode: `public record User(String name, int age) {}`,
        hintNotes: ['Используйте public record User(String name, int age) {}.'],
        requiredPatterns: [/record\s+User\s*\(\s*String\s+name\s*,\s*int\s+age\s*\)/],
        expectedSummary: 'Неизменяемая модель User готова.',
      },
      {
        id: 'java_stream',
        title: 'Stream API: filter и toList',
        level: 'Средний',
        theory:
          'Stream API позволяет декларативно фильтровать и преобразовывать коллекции: `.stream().filter(...).map(...).toList()`.',
        example: `var active = users.stream().filter(u -> u.active()).toList();`,
        taskPrompt:
          'Отфильтруйте список `nums` оставив только числа `n > 10` с помощью `stream().filter(n -> n > 10).toList()`.',
        starterCode: `var result = nums.stream()\n    // добавьте filter и toList\n;`,
        solutionCode: `var result = nums.stream()\n    .filter(n -> n > 10)\n    .toList();`,
        hintNotes: [
          'Начните с var result = nums.stream()',
          'Добавьте .filter(n -> n > 10)',
          'Завершите .toList();',
        ],
        requiredPatterns: [/\.stream\s*\(\s*\)/, /\.filter\s*\(\s*n\s*->\s*n\s*>\s*10\s*\)/, /\.toList\s*\(\s*\)/],
        expectedSummary: 'Создан неизменяемый список чисел > 10.',
      },
      {
        id: 'java_optional',
        title: 'Optional и защита от null',
        level: 'Продвинутый',
        theory:
          '`Optional<T>` явно показывает, что значение может отсутствовать, и позволяет задать запасное значение через `.orElse(...)`.',
        example: `String role = maybeRole.orElse("guest");`,
        taskPrompt:
          'Получите строку `name` из `Optional<String> opt` со значением по умолчанию `"anonymous"`.',
        starterCode: `// используйте opt.orElse(...)\n`,
        solutionCode: `String name = opt.orElse("anonymous");`,
        hintNotes: ['Вызовите opt.orElse("anonymous") и присвойте String name.'],
        requiredPatterns: [/opt\.orElse\s*\(\s*["']anonymous["']\s*\)/],
        expectedSummary: 'Безопасное извлечение значения без NullPointerException.',
      },
    ],
  },
];
