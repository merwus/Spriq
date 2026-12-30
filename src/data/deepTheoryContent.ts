import type { CourseSource, ProgLangId, ProgTopic, TopicDeepDive } from './programmingCurriculum';

/**
 * Классические книги и авторитетные учебные ресурсы для каждого языка,
 * чтобы каждая тема опиралась на стандарты индустрии и академические курсы.
 */
export const LANG_BOOK_REFERENCES: Record<ProgLangId, CourseSource[]> = {
  python: [
    { name: 'Fluent Python (L. Ramalho)', url: 'https://www.fluentpython.com/', kind: 'Учебник' },
    { name: 'CPython Internals / Docs', url: 'https://docs.python.org/3/reference/index.html', kind: 'Официальная' },
    { name: 'Real Python Guides', url: 'https://realpython.com/', kind: 'Интерактивный курс' },
  ],
  sql: [
    { name: 'Use The Index, Luke!', url: 'https://use-the-index-luke.com/', kind: 'Учебник' },
    { name: 'PostgreSQL Internals & Docs', url: 'https://www.postgresql.org/docs/current/', kind: 'Официальная' },
    { name: 'SQLite Query Planner Docs', url: 'https://www.sqlite.org/optoverview.html', kind: 'Официальная' },
  ],
  typescript: [
    { name: 'TypeScript Handbook', url: 'https://www.typescriptlang.org/docs/handbook/intro.html', kind: 'Официальная' },
    { name: 'Total TypeScript', url: 'https://www.totaltypescript.com/', kind: 'Интерактивный курс' },
    { name: 'Effective TypeScript (D. Vanderkam)', url: 'https://effectivetypescript.com/', kind: 'Учебник' },
  ],
  go: [
    { name: 'Effective Go', url: 'https://go.dev/doc/effective_go', kind: 'Официальная' },
    { name: 'Go Memory Model', url: 'https://go.dev/ref/mem', kind: 'Официальная' },
    { name: '100 Go Mistakes', url: 'https://100go.co/', kind: 'Учебник' },
  ],
  rust: [
    { name: 'The Rust Programming Language', url: 'https://doc.rust-lang.org/book/', kind: 'Официальная' },
    { name: 'The Rustonomicon', url: 'https://doc.rust-lang.org/nomicon/', kind: 'Учебник' },
    { name: 'Rust Performance Book', url: 'https://nnethercott.github.io/perf-book/', kind: 'Учебник' },
  ],
  cpp: [
    { name: 'C++ Core Guidelines', url: 'https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines', kind: 'Официальная' },
    { name: 'cppreference.com', url: 'https://en.cppreference.com/', kind: 'Официальная' },
    { name: 'LearnCpp (Modern C++)', url: 'https://www.learncpp.com/', kind: 'Учебник' },
  ],
  java: [
    { name: 'Java Language Specification', url: 'https://docs.oracle.com/javase/specs/', kind: 'Официальная' },
    { name: 'Baeldung Java Guides', url: 'https://www.baeldung.com/', kind: 'Учебник' },
    { name: 'Modern Java (dev.java)', url: 'https://dev.java/learn/', kind: 'Официальная' },
  ],
};

function classifyTopicFamily(topic: ProgTopic): string {
  const txt = `${topic.id} ${topic.title}`.toLowerCase();
  if (/async|await|promise|goroutine|chan|future|tokio|cf|thread|mutex|celery|kafka/.test(txt)) return 'concurrency';
  if (/select|where|join|group|having|cte|window|rank|sum_over|distinct|like|order|sql|dbt|clickhouse|bi/.test(txt)) return 'sql_query';
  if (/dict|map|set|list|vec|slice|array|tuple|collection|hashmap|record/.test(txt)) return 'collections';
  if (/class|struct|oop|dataclass|interface|iface|trait|enum|impl|sealed|react|spring|nest|hibernate/.test(txt)) return 'modeling';
  if (/except|error|result|option|try|guard|zod|pydantic|validation/.test(txt)) return 'errors';
  if (/gen|yield|iter|stream|lambda|closure|comp|range|pandas/.test(txt)) return 'functional';
  if (/type|generic|const|union|narrow|partial|pick|readonly|template|move|smart|ptr|borrow|own|constexpr/.test(txt)) return 'types_memory';
  if (/file|io|cout|input|string|var|let|if|for|while|loop|func|fn|def|swap|multi|auto|defer|pytest|junit|gtest|docker|cmake|opengl|asio|grpc|gin|axum|serde|fastapi|sqlalchemy|airflow|pg/.test(txt)) return 'core';
  return 'core';
}

export function buildSynthesizedDeepDive(
  langId: ProgLangId,
  langName: string,
  topic: ProgTopic,
  addonName?: string,
): TopicDeepDive {
  const family = classifyTopicFamily(topic);

  const internalsByLang: Record<ProgLangId, string> = {
    python:
      'В CPython код компилируется в байткод и исполняется стековой виртуальной машиной с динамической типизацией и подсчётом ссылок. Все имена хранятся как указатели на объекты PyObject, поэтому присваивание НЕ копирует данные, а лишь создаёт новую ссылку на тот же объект в куче.',
    sql:
      'Движок СУБД разбирает SQL-текст в AST, переписывает эквивалентные предикаты и строит дерево выполнения на основе статистики таблиц (гистограмм распределений). Логический порядок исполнения отличается от синтаксического: FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT.',
    typescript:
      'Компилятор tsc выполняет структурный анализ типов и генерирует обычный JavaScript без аннотаций (type erasure). Все гарантии надёжности живут на этапе сборки, поэтому на границах сети, файлов и пользовательского ввода типы нужно подтверждать runtime-проверками.',
    go:
      'Компилятор Go собирает нативный статически слинкованный бинарник с собственным планировщиком горутин и конкурентным GC. Escape analysis решает, жить значению на стеке или в куче, а интерфейсы хранят пару (itab, data).',
    rust:
      'Компилятор rustc проверяет владение, времена жизни и aliasing в HIR/MIR до передачи кода в LLVM. Безопасность памяти достигается на этапе компиляции без сборщика мусора и без накладных расходов в runtime.',
    cpp:
      'Компилятор преобразует шаблоны и выражения напрямую в машинный код (zero-overhead principle). Ресурсы управляются по RAII: деструкторы вызываются детерминированно при выходе из области видимости, а не по расписанию GC.',
    java:
      'javac выпускает платформонезависимый байткод JVM. Сначала код интерпретируется, затем JIT-компилятор (C1/C2) профилирует горячие участки, инлайнит вызовы и применяет escape analysis; сборщики G1/ZGC управляют памятью кучи.',
  };

  const semanticsByFamily: Record<string, string[]> = {
    concurrency: [
      'Отделяйте запуск неблокирующих задач от точек ожидания результата и всегда задавайте таймауты и отмену.',
      'Любое разделяемое изменяемое состояние требует явной синхронизации (каналы, lock, atomic или неизменяемые сообщения).',
      'Следите за backpressure: неограниченная очередь или неконтролируемый spawn приводят к OOM под пиковым трафиком.',
    ],
    sql_query: [
      'Фильтруйте строки как можно раньше в WHERE/ON, чтобы уменьшить объём данных до GROUP BY, JOIN и оконных функций.',
      'Явно перечисляйте нужные столбцы вместо SELECT *, чтобы разрешать Index-Only Scan и не ломать контракты при миграциях.',
      'Учитывайте трёхзначную логику NULL во всех сравнениях, NOT IN, COUNT(col) и AVG(col).',
    ],
    collections: [
      'Выбирайте структуру данных под доминирующую операцию: O(1) поиск по ключу (Hash/Dict/Map), упорядоченные диапазоны (Tree/Set), кэш-локальный последовательный обход (Array/List/Vec).',
      'Оценивайте стоимость копирования при передаче больших коллекций и избегайте мутаций во время итерации.',
      'Предвыделяйте размер (capacity/reserve), если конечное число элементов известно заранее.',
    ],
    modeling: [
      'Моделируйте доменные состояния так, чтобы невозможные комбинации полей нельзя было даже записать в тип.',
      'Предпочитайте композицию небольших контрактов глубоким иерархиям наследования.',
      'Храните инварианты внутри конструкторов и методов, а не размазывайте проверки по вызывающему коду.',
    ],
    errors: [
      'Никогда не подавляйте ошибки молча: либо обрабатывайте с явным восстановлением, либо обогащайте контекстом и возвращайте выше.',
      'Разделяйте ожидаемые доменные отказы (валидация, не найдено) и критические сбои (нарушение инварианта, сеть упала).',
      'Проверяйте негативные сценарии и граничные значения (пусто, null, переполнение, дубликат).',
    ],
    functional: [
      'Чистые функции без скрытых побочных эффектов проще тестировать, кэшировать и распараллеливать.',
      'Ленивые потоки и генераторы экономят память O(1) на огромных выборках, но обычно одноразовы.',
      'Держите цепочки трансформаций короткими и читаемыми (2–4 шага или выносите именованные функции).',
    ],
    types_memory: [
      'Явные типы и контракты служат исполняемой документацией, которая никогда не устаревает.',
      'Отслеживайте владение и время жизни: кто создаёт ресурс, кто его заимствует и кто обязан освободить.',
      'Используйте неизменяемость по умолчанию — она устраняет целый класс скрытых багов мутации.',
    ],
    core: [
      'Пишите код в первую очередь для человека, который будет читать и менять его через полгода.',
      'Сохраняйте функции короткими с одной чёткой ответственностью и явным контрактом входа/выхода.',
      'Проверяйте крайние случаи (0, отрицательные числа, пустые строки/массивы, дубликаты).',
    ],
  };

  const performanceByFamily: Record<string, string> = {
    concurrency:
      'Основной фактор масштабируемости — задержка ожидания I/O и размер пулов/очередей. Ограничивайте степень параллелизма, переиспользуйте HTTP/DB-пулы и профилируйте contention на блокировках.',
    sql_query:
      'Сложность зависит от плана выполнения: Index Scan O(log N), Hash Join O(N + M), полный Seq Scan O(N). Всегда проверяйте реальные запросы через EXPLAIN ANALYZE и следите за числом прочитанных страниц (buffers).',
    collections:
      'Доступ по индексу O(1), вставка/поиск в хеш-таблице амортизированно O(1) (худший O(N) при коллизиях), упорядоченное дерево O(log N). Непрерывные массивы существенно быстрее связных списков благодаря CPU-кэшу.',
    modeling:
      'Статическая диспетчеризация и плоские value-типы дружелюбнее к кэшу, чем глубокие иерархии объектов. Не создавайте абстракций «на будущее» без второго реального сценария.',
    errors:
      'Возвращаемые значения ошибок (Result / (T, error)) практически бесплатны. Частый выброс исключений со сбором stack trace дорог — не используйте exceptions для обычного управления потоком.',
    functional:
      'Оценивайте, создаются ли промежуточные коллекции на каждом шаге. Ленивые итераторы/генераторы обходят данные за один проход с минимальной нагрузкой на память и GC.',
    types_memory:
      'Снижение числа аллокаций в куче и лишних копирований — самый надёжный способ уменьшить latency и паузы сборщика мусора (либо полностью обойтись без него в Rust/C++).',
    core:
      'Сначала добивайтесь корректности и простоты, затем измеряйте профилировщиком. На практике алгоритмическая сложность O(N²) → O(N log N) даёт выигрыш на порядки больше микрооптимизаций синтаксиса.',
  };

  const commentPrefix: Record<ProgLangId, string> = {
    python: '#',
    sql: '--',
    typescript: '//',
    go: '//',
    rust: '//',
    cpp: '//',
    java: '//',
  };
  const cmt = commentPrefix[langId];
  const topicLocative = addonName
    ? `дополнении «${addonName}» (${topic.title})`
    : `теме «${topic.title}»`;

  const familyInternalsAddon: Record<string, string> = {
    concurrency: `Дополнительно в «${topic.title}»: следите за отменой операций, таймаутами и границей владения задачами.`,
    sql_query: `Дополнительно в «${topic.title}»: проверяйте кардинальность соединений, порядок колонок в индексе и обработку NULL.`,
    collections: `Дополнительно в «${topic.title}»: оценивайте стоимость поиска, копирования и изменения коллекции на росте объёма данных.`,
    modeling: `Дополнительно в «${topic.title}»: фиксируйте инварианты на границе конструктора и избегайте скрытых мутаций состояния.`,
    errors: `Дополнительно в «${topic.title}»: сохраняйте первопричину ошибки и не допускайте молчаливого проглатывания исключений.`,
    functional: `Дополнительно в «${topic.title}»: учитывайте ленивость, однопроходность и отсутствие побочных эффектов в чистых преобразованиях.`,
    types_memory: `Дополнительно в «${topic.title}»: проверяйте время жизни значений, нуллабельность и стоимость лишних аллокаций.`,
    core: `Дополнительно в «${topic.title}»: держите контракт входа/выхода явным и покрывайте крайние значения минимальными тестами.`,
  };

  return {
    internals: addonName
      ? `${internalsByLang[langId]} В ${topicLocative} эта механика связывает ядро ${langName} с API фреймворка/инструмента, поэтому особенно важно соблюдать жизненный цикл объектов, контракты типов и изоляцию слоёв.`
      : `${internalsByLang[langId]} ${familyInternalsAddon[family] ?? familyInternalsAddon.core}`,
    semantics: semanticsByFamily[family] ?? semanticsByFamily.core,
    performance: performanceByFamily[family] ?? performanceByFamily.core,
    idiomaticBad: addonName
      ? `${cmt} Антипаттерн в «${addonName}»: смешивать транспорт/UI, бизнес-логику и доступ к данным в одной функции\n${cmt} + отключать проверки типов и игнорировать ошибки на границе.`
      : `${cmt} Антипаттерн для «${topic.title}»: копировать шаблон без проверки типов, границ и ошибок.\n${topic.starterCode}`,
    idiomaticGood: topic.solutionCode,
    pitfalls: [
      `В ${topicLocative} частая ошибка — не проверять граничные входы (пустые данные, null/None, невалидный формат).`,
      'Неверная область видимости, опечатки в именах или нарушение контракта возвращаемого значения.',
      family === 'concurrency'
        ? 'Отсутствие таймаута, отмены или защиты разделяемого состояния ведёт к зависаниям и гонкам.'
        : family === 'sql_query'
          ? 'Перенос фильтра из ON в WHERE в LEFT JOIN, либо игнорирование NULL и дубликатов при агрегации.'
          : 'Смешение побочных эффектов с чистой логикой затрудняет тестирование и переиспользование модуля.',
    ],
    interviewQA: [
      {
        q: `Как устроена механика «${topic.title}» под капотом в ${langName}?`,
        a: `${internalsByLang[langId]} ${familyInternalsAddon[family] ?? ''}`.trim(),
      },
      {
        q: `Какие ошибки и компромиссы по производительности важно контролировать в «${topic.title}»?`,
        a: performanceByFamily[family] ?? performanceByFamily.core,
      },
      {
        q: `Чем продакшен-реализация «${topic.title}» отличается от учебного примера?`,
        a: 'Явной валидацией входов и граничных условий, обработкой ошибок, читаемыми контрактами типов, отсутствием скрытых побочных эффектов и покрытием тестами.',
      },
    ],
  };
}
