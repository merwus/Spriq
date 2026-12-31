import type { ProgLangId } from './programmingCurriculum';

export interface DiagnosticQuestion {
  id: string;
  tier: 'basic' | 'mid' | 'adv';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const PROG_DIAGNOSTICS: Record<ProgLangId, DiagnosticQuestion[]> = {
  python: [
    {
      id: 'py_d1',
      tier: 'basic',
      prompt: 'Что произойдёт при `def f(x, acc=[]): acc.append(x); return acc`?',
      options: [
        'Каждый вызов создаёт новый пустой список',
        'Список acc разделяется между всеми вызовами функции',
        'Возникнет SyntaxError',
        'Функция всегда вернёт None',
      ],
      correctIndex: 1,
      explanation: 'Значение по умолчанию вычисляется один раз при определении функции; правильно использовать `acc=None`.',
    },
    {
      id: 'py_d2',
      tier: 'basic',
      prompt: 'Какая сложность проверки `x in s`, если `s` — это `set` из N чисел?',
      options: ['O(1) в среднем', 'O(log N)', 'O(N)', 'O(N log N)'],
      correctIndex: 0,
      explanation: 'set в CPython реализован на хеш-таблице — поиск по ключу в среднем O(1).',
    },
    {
      id: 'py_d3',
      tier: 'mid',
      prompt: 'Зачем нужен `yield` вместо `return` при обработке большого файла логов?',
      options: [
        'Автоматически запускает несколько потоков ОС',
        'Отдаёт элементы лениво с потреблением памяти O(1)',
        'Компилирует код в машинный байткод',
        'Запрещает использование циклов',
      ],
      correctIndex: 1,
      explanation: 'Генератор не загружает весь файл в память целиком, а выдаёт строки по одной.',
    },
    {
      id: 'py_d4',
      tier: 'mid',
      prompt: 'Какой контекстный менеджер гарантированно освободит ресурс даже при исключении?',
      options: ['if/else', 'with open(...) as f:', 'lambda', 'global'],
      correctIndex: 1,
      explanation: 'Блок `with` вызывает `__exit__` в любом случае — при нормальном выходе и при исключении.',
    },
    {
      id: 'py_d5',
      tier: 'adv',
      prompt: 'Что верно про GIL в стандартном CPython (без free-threaded сборки)?',
      options: [
        'Блокирует параллельное выполнение CPU-bound байткода в нескольких потоках',
        'Запрещает работу asyncio',
        'Заменяет сборщик мусора полностью',
        'Ускоряет рекурсию в 10 раз',
      ],
      correctIndex: 0,
      explanation: 'Для CPU-bound задач в CPython применяют multiprocessing или нативные расширения; I/O-задачи хорошо работают через asyncio/потоки.',
    },
  ],
  sql: [
    {
      id: 'sql_d1',
      tier: 'basic',
      prompt: 'Какое условие выполнится ПОСЛЕ группировки `GROUP BY`?',
      options: ['WHERE', 'JOIN ON', 'HAVING', 'FROM'],
      correctIndex: 2,
      explanation: 'WHERE фильтрует исходные строки, HAVING фильтрует уже сформированные группы.',
    },
    {
      id: 'sql_d2',
      tier: 'basic',
      prompt: 'Что вернёт `COUNT(col)`, если в столбце 5 значений и 2 из них — `NULL`?',
      options: ['5', '3', '2', 'NULL'],
      correctIndex: 1,
      explanation: '`COUNT(col)` пропускает NULL, тогда как `COUNT(*)` считает все строки.',
    },
    {
      id: 'sql_d3',
      tier: 'mid',
      prompt: 'Что произойдёт при переносе фильтра по правой таблице из `ON` в `WHERE` у `LEFT JOIN`?',
      options: [
        'Ничего не изменится',
        'Запрос ускорится без смены результата',
        'LEFT JOIN фактически превратится в INNER JOIN',
        'Вернутся только NULL-строки',
      ],
      correctIndex: 2,
      explanation: 'WHERE отсеет строки, где правая таблица равна NULL, разрушив семантику LEFT JOIN.',
    },
    {
      id: 'sql_d4',
      tier: 'mid',
      prompt: 'Чем `DENSE_RANK()` отличается от `RANK()` при одинаковых значениях?',
      options: [
        'DENSE_RANK не пропускает номера позиций после ничьей',
        'RANK работает только без ORDER BY',
        'DENSE_RANK всегда сортирует по возрастанию',
        'Ничем',
      ],
      correctIndex: 0,
      explanation: 'При двух лидерах RANK даст 1,1,3, а DENSE_RANK — 1,1,2.',
    },
    {
      id: 'sql_d5',
      tier: 'adv',
      prompt: 'Какой порядок столбцов оптимален для составного B-tree индекса, если запрос: `WHERE status = ? AND created_at > ?`?',
      options: ['(created_at, status)', '(status, created_at)', 'Порядок не влияет', 'Только HASH-индекс'],
      correctIndex: 1,
      explanation: 'В составном B-tree индексе первыми ставят условия равенства (=), затем диапазоны (>, <, BETWEEN).',
    },
  ],
  typescript: [
    {
      id: 'ts_d1',
      tier: 'basic',
      prompt: 'Чем `unknown` безопаснее `any`?',
      options: [
        'unknown быстрее в runtime',
        'unknown заставляет сузить тип перед использованием',
        'unknown отключает проверку компилятора',
        'Разницы нет',
      ],
      correctIndex: 1,
      explanation: 'any выключает систему типов, а unknown требует type guard / сужения типа.',
    },
    {
      id: 'ts_d2',
      tier: 'basic',
      prompt: 'Что сохраняется после компиляции TypeScript в JavaScript?',
      options: ['interface', 'type alias', 'enum (обычный)', 'generic-параметры'],
      correctIndex: 2,
      explanation: 'Типы стираются (type erasure), а обычный enum порождает JS-объект.',
    },
    {
      id: 'ts_d3',
      tier: 'mid',
      prompt: 'Для чего используется `never` в `switch` по discriminated union?',
      options: [
        'Чтобы гарантировать исчерпывающую проверку всех веток на этапе компиляции',
        'Для бесконечного цикла в React',
        'Чтобы пропустить ошибку ESLint',
        'Для асинхронных Promise',
      ],
      correctIndex: 0,
      explanation: 'Exhaustiveness check с `const _x: never = v` подсветит ошибку при добавлении нового варианта union.',
    },
    {
      id: 'ts_d4',
      tier: 'mid',
      prompt: 'Почему типов TypeScript недостаточно для валидации JSON из HTTP-ответа?',
      options: [
        'JSON не поддерживает строки',
        'Проверка типов TS исчезает в runtime — нужна runtime-схема (например, Zod)',
        'fetch автоматически стирает типы',
        'TypeScript проверяет только массивы',
      ],
      correctIndex: 1,
      explanation: 'На границах ввода-вывода данные нужно валидировать в runtime.',
    },
    {
      id: 'ts_d5',
      tier: 'adv',
      prompt: 'Что делает `Pick<User, "id" | "email">`?',
      options: [
        'Удаляет поля id и email',
        'Создаёт новый тип только с полями id и email из User',
        'Делает все поля необязательными',
        'Преобразует объект в массив кортежей',
      ],
      correctIndex: 1,
      explanation: 'Pick выбирает подмножество ключей; для удаления используется Omit.',
    },
  ],
  go: [
    {
      id: 'go_d1',
      tier: 'basic',
      prompt: 'Чем передача ошибки в Go отличается от исключений в Python/Java?',
      options: ['Ошибки возвращаются явным значением `error`', 'Ошибки всегда вызывают panic', 'Ошибок в Go нет', 'Все ошибки пишутся в глобальную переменную'],
      correctIndex: 0,
      explanation: 'Идиома Go — явный возврат `(result, err)` и обработка на месте вызова.',
    },
    {
      id: 'go_d2',
      tier: 'basic',
      prompt: 'Как работает `defer` внутри функции?',
      options: ['Выполняет вызов в отдельном потоке', 'Откладывает вызов до возврата из функции (LIFO)', 'Удаляет переменную', 'Повторяет цикл'],
      correctIndex: 1,
      explanation: 'defer складывает вызовы в стек (последний добавленный выполнится первым).',
    },
    {
      id: 'go_d3',
      tier: 'mid',
      prompt: 'Зачем в конкурентные функции Go передают `context.Context`?',
      options: ['Для передачи таймаута, сигнала отмены и request-scoped метаданных', 'Чтобы ускорить сортировку', 'Вместо struct', 'Для компиляции C-библиотек'],
      correctIndex: 0,
      explanation: 'Context предотвращает утечки горутин и зависание сетевых вызовов.',
    },
    {
      id: 'go_d4',
      tier: 'mid',
      prompt: 'Что случится при записи в неинициализированную (`nil`) `map`?',
      options: ['Создастся автоматически', 'Запись тихо проигнорируется', 'Runtime panic', 'Ошибка компиляции'],
      correctIndex: 2,
      explanation: 'Читать из nil map можно (вернётся zero value), а писать нельзя — нужно `make(map[K]V)`.',
    },
    {
      id: 'go_d5',
      tier: 'adv',
      prompt: 'Как обнаружить гонку данных (data race) при тестировании Go-сервиса?',
      options: ['go test -race ./...', 'go fmt', 'go doc', 'gofmt -s'],
      correctIndex: 0,
      explanation: 'Флаг `-race` включает Race Detector на тестах и сборках.',
    },
  ],
  rust: [
    {
      id: 'rs_d1',
      tier: 'basic',
      prompt: 'Что происходит при присваивании `let b = a;` для `String`?',
      options: ['Глубокое копирование строки', 'Перемещение владения (move): `a` больше нельзя использовать', 'Создаётся ссылка &String', 'Увеличение счётчика Arc'],
      correctIndex: 1,
      explanation: 'Типы без Copy перемещают владение, исключая double-free без GC.',
    },
    {
      id: 'rs_d2',
      tier: 'basic',
      prompt: 'Какое правило заимствования (borrow checker) верно?',
      options: [
        'Сколько угодно `&mut T` одновременно',
        'Либо много `&T`, либо ровно одна `&mut T` в одной области жизни',
        'Ссылки запрещены внутри функций',
        '&T работает только с числами',
      ],
      correctIndex: 1,
      explanation: 'Aliasing XOR Mutability гарантирует отсутствие гонок данных на этапе компиляции.',
    },
    {
      id: 'rs_d3',
      tier: 'mid',
      prompt: 'Для чего используется оператор `?` на `Result<T, E>`?',
      options: ['Принудительно паникует', 'Распаковывает Ok(v) либо возвращает Err(e) из функции', 'Создаёт копию значения', 'Запускает async-задачу'],
      correctIndex: 1,
      explanation: 'Оператор `?` лаконично пробрасывает ошибки вверх с преобразованием через `From`.',
    },
    {
      id: 'rs_d4',
      tier: 'mid',
      prompt: 'Чем `Option<T>` лучше `null`?',
      options: ['Компилятор заставляет явно обработать отсутствие значения (`Some`/`None`)', 'Занимает 128 байт', 'Работает только в unsafe', 'Скрывает ошибки'],
      correctIndex: 0,
      explanation: 'Невозможно случайно разыменовать пустое значение без явного разбора.',
    },
    {
      id: 'rs_d5',
      tier: 'adv',
      prompt: 'Что делает `Arc<Mutex<T>>` в многопоточном коде?',
      options: [
        'Атомарно разделяет владение между потоками и синхронизирует изменение данных',
        'Полностью убирает блокировки',
        'Копирует T в каждый поток',
        'Преобразует async в sync',
      ],
      correctIndex: 0,
      explanation: 'Arc даёт thread-safe подсчёт ссылок, а Mutex — эксклюзивный доступ к T.',
    },
  ],
  cpp: [
    {
      id: 'cpp_d1',
      tier: 'basic',
      prompt: 'В чём суть принципа RAII в современном C++?',
      options: [
        'Ресурс захватывается в конструкторе и детерминированно освобождается в деструкторе',
        'Вся память освобождается сборщиком мусора',
        'Запрещены классы',
        'Ошибки игнорируются',
      ],
      correctIndex: 0,
      explanation: 'RAII устраняет утечки памяти, дескрипторов и мьютексов даже при исключениях.',
    },
    {
      id: 'cpp_d2',
      tier: 'basic',
      prompt: 'Какой умный указатель стоит выбирать по умолчанию для единоличного владения?',
      options: ['std::unique_ptr', 'std::shared_ptr', 'сырой указатель new/delete', 'void*'],
      correctIndex: 0,
      explanation: 'unique_ptr имеет нулевые накладные расходы и однозначно выражает владение.',
    },
    {
      id: 'cpp_d3',
      tier: 'mid',
      prompt: 'Почему `const std::string&` предпочтительнее передачи `std::string` по значению для чтения?',
      options: [
        'Избегает лишнего копирования строки и аллокации в куче',
        'Позволяет изменять строку вызывающей стороны',
        'Работает только с числами',
        'Уменьшает размер бинарника в 5 раз',
      ],
      correctIndex: 0,
      explanation: 'Константная ссылка (или `std::string_view`) исключает ненужные копии.',
    },
    {
      id: 'cpp_d4',
      tier: 'mid',
      prompt: 'Зачем нужен `std::move`?',
      options: [
        'Приводит объект к rvalue-ссылке, разрешая перемещение ресурсов вместо копирования',
        'Удаляет файл с диска',
        'Немедленно обнуляет память ОС',
        'Копирует объект в другой поток',
      ],
      correctIndex: 0,
      explanation: 'std::move сам не перемещает данные — он лишь разрешает вызвать move-конструктор/оператор.',
    },
    {
      id: 'cpp_d5',
      tier: 'adv',
      prompt: 'Почему `std::vector` обычно быстрее `std::list` при обходе элементов?',
      options: [
        'Непрерывное размещение в памяти обеспечивает попадания в кэш процессора',
        'Вектор не умеет хранить числа',
        'У списка O(N) доступ к голове',
        'Вектор всегда выделяется на стеке',
      ],
      correctIndex: 0,
      explanation: 'Кэш-локальность критична на современных CPU.',
    },
  ],
  java: [
    {
      id: 'java_d1',
      tier: 'basic',
      prompt: 'Чем `==` отличается от `.equals()` для строк `String`?',
      options: [
        '`==` сравнивает ссылки, `.equals()` — содержимое',
        'Разницы нет',
        '`.equals()` работает только с числами',
        '`==` игнорирует регистр',
      ],
      correctIndex: 0,
      explanation: 'Две разные ссылки с одинаковым текстом дадут `false` при `==` и `true` при `.equals()`.',
    },
    {
      id: 'java_d2',
      tier: 'basic',
      prompt: 'Какой контракт обязан соблюдаться между `equals` и `hashCode`?',
      options: [
        'Если `a.equals(b)` истинно, то `a.hashCode() == b.hashCode()`',
        'hashCode всегда должен быть отрицательным',
        'equals не используется в HashMap',
        'hashCode обязан быть уникальным для каждого объекта',
      ],
      correctIndex: 0,
      explanation: 'Нарушение контракта ломает поиск в HashMap и HashSet.',
    },
    {
      id: 'java_d3',
      tier: 'mid',
      prompt: 'Для чего в современной Java добавлены `record`?',
      options: [
        'Лаконично описывать неизменяемые носители данных (конструктор, equals, hashCode, toString)',
        'Заменять SQL-таблицы в JVM',
        'Запускать потоки',
        'Отключать сборщик мусора',
      ],
      correctIndex: 0,
      explanation: 'record сокращает шаблонный код для DTO и value-объектов.',
    },
    {
      id: 'java_d4',
      tier: 'mid',
      prompt: 'Зачем нужен `try-with-resources`?',
      options: [
        'Автоматически вызывает `close()` для AutoCloseable ресурсов даже при исключении',
        'Ускоряет Stream API в 10 раз',
        'Убирает необходимость типов',
        'Подменяет return',
      ],
      correctIndex: 0,
      explanation: 'Защищает от утечек соединений БД, потоков файлов и сокетов.',
    },
    {
      id: 'java_d5',
      tier: 'adv',
      prompt: 'Что делает JIT-компилятор (C1/C2) в JVM во время работы сервиса?',
      options: [
        'Профилирует горячие участки байткода и компилирует их в оптимизированный машинный код',
        'Удаляет исходные файлы с диска',
        'Запрещает многопоточность',
        'Выполняет SQL-индексы',
      ],
      correctIndex: 0,
      explanation: 'Именно поэтому в бенчмарках JVM важен прогрев (warmup).',
    },
  ],
};

export function evaluateDiagnosticLevel(
  score: number,
  total: number,
): { level: 'Новичок' | 'Практик' | 'Уверенный'; skipCount: number; summary: string } {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 0.8) {
    return {
      level: 'Уверенный',
      skipCount: 8,
      summary: 'Результат подсказывает начать примерно с девятой темы. Диагностика не доказывает освоение пропущенных уроков, они не отмечаются решёнными.',
    };
  }
  if (ratio >= 0.5) {
    return {
      level: 'Практик',
      skipCount: 4,
      summary: 'Рекомендуем начать примерно с пятой темы. Пропущенные уроки остаются доступны и не отмечаются решёнными.',
    };
  }
  return {
    level: 'Новичок',
    skipCount: 0,
    summary: 'Лучший старт — пройти все базовые темы по порядку с реальным запуском в браузере и закреплением через повторение.',
  };
}
