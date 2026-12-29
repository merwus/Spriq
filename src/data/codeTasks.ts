import type { CodeTask } from '../types';

export const CODE_TASKS: CodeTask[] = [
  {
    id: 'sql_cte',
    lang: 'sql',
    level: 'Средний',
    title: 'CTE в SQL (общие табличные выражения)',
    theory:
      'CTE (WITH name AS (...)) позволяет вынести промежуточный запрос в именованный блок и читать сложный SQL сверху вниз вместо вложенных подзапросов.',
    prompt:
      'Напишите запрос с CTE `high_scores`, который выбирает пользователей с `score >= 80` из таблицы `attempts`, а затем возвращает их количество (`COUNT(*)`).',
    starterCode: `-- Таблица: attempts(user_id, score)\nWITH high_scores AS (\n  SELECT user_id, score\n  FROM attempts\n  -- добавьте условие\n)\nSELECT COUNT(*) FROM high_scores;`,
    solution: `WITH high_scores AS (\n  SELECT user_id, score\n  FROM attempts\n  WHERE score >= 80\n)\nSELECT COUNT(*) FROM high_scores;`,
    hint: 'Используйте ключевое слово WHERE и условие score >= 80 внутри CTE.',
    requiredPatterns: [/with\s+high_scores\s+as/i, /where\s+score\s*>=\s*80/i, /count\s*\(\s*\*\s*\)/i],
    expectedSummary: 'CTE high_scores фильтрует строки по score >= 80 и возвращает COUNT(*).',
  },
  {
    id: 'sql_groupby',
    lang: 'sql',
    level: 'Базовый',
    title: 'Агрегация GROUP BY и HAVING',
    theory:
      'WHERE фильтрует отдельные строки до группировки, а HAVING — уже сгруппированные результаты (например, пользователей с более чем 3 попытками).',
    prompt:
      'Сгруппируйте таблицу `attempts` по `user_id` и выведите только тех пользователей, у которых `COUNT(*) > 3`.',
    starterCode: `SELECT user_id, COUNT(*) AS total\nFROM attempts\n-- добавьте группировку и фильтр`,
    solution: `SELECT user_id, COUNT(*) AS total\nFROM attempts\nGROUP BY user_id\nHAVING COUNT(*) > 3;`,
    hint: 'Сначала напишите GROUP BY user_id, затем HAVING COUNT(*) > 3.',
    requiredPatterns: [/group\s+by\s+user_id/i, /having\s+count\s*\(\s*\*\s*\)\s*>\s*3/i],
    expectedSummary: 'Корректная группировка по user_id с фильтрацией агрегата через HAVING.',
  },
  {
    id: 'sql_window',
    lang: 'sql',
    level: 'Средний',
    title: 'Оконная функция ROW_NUMBER',
    theory:
      'Оконные функции (OVER (...)) считают ранги и суммы по группе строк, не схлопывая таблицу, как это делает GROUP BY.',
    prompt:
      'Пронумеруйте попытки каждого пользователя по убыванию `score` с помощью `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY score DESC)`.',
    starterCode: `SELECT\n  user_id,\n  score,\n  -- добавьте оконную функцию\nFROM attempts;`,
    solution: `SELECT\n  user_id,\n  score,\n  ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY score DESC) AS rn\nFROM attempts;`,
    hint: 'Используйте PARTITION BY user_id и ORDER BY score DESC внутри OVER (...).',
    requiredPatterns: [/row_number\s*\(\s*\)\s*over/i, /partition\s+by\s+user_id/i, /order\s+by\s+score\s+desc/i],
    expectedSummary: 'Каждой попытке внутри user_id присваивается ранг по убыванию балла.',
  },
  {
    id: 'py_comp',
    lang: 'python',
    level: 'Базовый',
    title: 'Генератор списка (List Comprehension)',
    theory:
      'List comprehension `[expr for x in items if cond]` заменяет цикл с `append()` одной читаемой строкой и работает быстрее.',
    prompt:
      'Создайте список `squares` из квадратов только чётных чисел из списка `nums = [1, 2, 3, 4, 5, 6]`.',
    starterCode: `nums = [1, 2, 3, 4, 5, 6]\nsquares = []  # замените на list comprehension`,
    solution: `nums = [1, 2, 3, 4, 5, 6]\nsquares = [x * x for x in nums if x % 2 == 0]`,
    hint: 'Проверяйте чётность условием `if x % 2 == 0`, а возводите в квадрат через `x * x` или `x ** 2`.',
    requiredPatterns: [/squares\s*=\s*\[/, /for\s+\w+\s+in\s+nums/, /%\s*2\s*==\s*0/, /(\*\*\s*2|\*\s*\w+)/],
    expectedSummary: 'Результат: [4, 16, 36] — квадраты чётных элементов.',
  },
  {
    id: 'py_dict',
    lang: 'python',
    level: 'Средний',
    title: 'Подсчёт частот через dict.get()',
    theory:
      'Метод `counts.get(key, 0)` возвращает текущее значение ключа или `0`, если ключ ещё не встречался — это избавляет от проверки `if key in counts`.',
    prompt:
      'Посчитайте, сколько раз каждое слово встречается в списке `words`, обновляя словарь `counts`.',
    starterCode: `words = ["sql", "py", "sql", "js"]\ncounts = {}\nfor w in words:\n    # обновите counts[w]`,
    solution: `words = ["sql", "py", "sql", "js"]\ncounts = {}\nfor w in words:\n    counts[w] = counts.get(w, 0) + 1`,
    hint: 'Используйте выражение `counts[w] = counts.get(w, 0) + 1`.',
    requiredPatterns: [/counts\[\w+\]\s*=\s*counts\.get\s*\(\s*\w+\s*,\s*0\s*\)\s*\+\s*1/],
    expectedSummary: 'Результат: {"sql": 2, "py": 1, "js": 1}.',
  },
];
