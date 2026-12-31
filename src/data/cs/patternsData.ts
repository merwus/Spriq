import type { CsLesson } from './csTypes';

export const PATTERNS_LESSONS: CsLesson[] = [
  {
    id: 'cs_pat_creational',
    section: 'patterns',
    group: 'Паттерны GoF',
    title: 'Порождающие: Factory Method, Abstract Factory, Builder, Singleton',
    level: 'Средний',
    summary: 'Изолируем сложную логику создания объектов и избегаем скрытого глобального состояния Singleton.',
    theory: [
      'Factory Method делегирует выбор конкретного класса дочерней/фабричной функции, убирая разбросанные new ConcreteClass() по коду. Abstract Factory создаёт согласованные семейства объектов (например, UI-кнопка + чекбокс для Light/Dark темы или Postgres/MySQL адаптеры).',
      'Builder собирает сложный объект с множеством опциональных параметров по шагам (HTTP-запрос, SQL-запрос, конфиг) с валидацией в .build().',
      'Singleton (один экземпляр на процесс) часто считают антипаттерном: он скрывает зависимости, ломает параллельные тесты и мешает DI. Используйте обычный Dependency Injection со scope «один экземпляр на контейнер».',
    ],
    internals: 'В Go, TypeScript и Python многие классические GoF-паттерны упрощаются до функций первого класса и опциональных аргументов, но сам архитектурный смысл остаётся прежним.',
    keyRules: [
      'Избегайте глобального мутируемого Singleton — передавайте зависимость явно через конструктор/параметр.',
    ],
    badLabel: 'Разбросанные условия создания',
    badCode: `if (type === 'pdf') return new Pdf(); else if (type === 'csv') return new Csv(); // в 12 файлах`,
    goodLabel: 'Единая фабрика / реестр',
    goodCode: `const exporters: Record<string, () => Exporter> = { pdf: () => new Pdf(), csv: () => new Csv() };`,
    pitfalls: ['Создавать сложную фабрику фабрик для единственного типа объекта.'],
    realWorldCases: ['Драйверы БД, конструкторы HTTP/gRPC клиентов, генераторы отчётов.'],
    quiz: [
      {
        prompt: 'Почему классический Singleton часто критикуют в современной архитектуре?',
        options: ['Он ест много RAM', 'Он скрывает зависимости и затрудняет изоляцию модульных тестов', 'Его нельзя создать в Java', 'Он запрещает композицию'],
        correctIndex: 1,
        explanation: 'Скрытое глобальное состояние приводит к взаимному влиянию тестов и жёсткой связанности.',
      },
    ],
    references: [{ name: 'Refactoring.Guru: Creational Patterns', url: 'https://refactoring.guru/design-patterns/creational-patterns' }],
  },
  {
    id: 'cs_pat_structural',
    section: 'patterns',
    group: 'Паттерны GoF',
    title: 'Структурные: Adapter, Decorator, Facade, Proxy, Composite',
    level: 'Средний',
    summary: 'Гибкая стыковка несовместимых API, оборачивание поведения и упрощение сложных подсистем.',
    theory: [
      'Adapter переводит интерфейс сторонней библиотеки в контракт вашего домена (антикоррупционный слой). Facade предоставляет одну простую точку входа поверх сложной связки из 5 подсистем (например, CheckoutFacade).',
      'Decorator динамически наслаивает новое поведение (логирование, кэш, retry, метрики) без изменения исходного класса и без взрыва подклассов.',
      'Proxy контролирует доступ к объекту (ленивая инициализация, проверка прав, удалённый RPC-вызов — как @Transactional в Spring). Composite позволяет работать с деревом (папка/файл, меню) единообразно.',
    ],
    internals: 'В отличие от Adapter (меняет интерфейс), Decorator и Proxy СОХРАНЯЮТ исходный интерфейс объекта.',
    keyRules: [
      'Всегда оборачивайте нестабильные внешние SDK собственным Adapter, чтобы при смене провайдера править один файл.',
    ],
    exampleCode: `// Декоратор с кэшированием поверх того же интерфейса UserRepo\nclass CachedRepo implements UserRepo {\n  constructor(private inner: UserRepo, private cache: Map<string, User>) {}\n  get(id: string) {\n    if (this.cache.has(id)) return this.cache.get(id)!;\n    const user = this.inner.get(id);\n    this.cache.set(id, user);\n    return user;\n  }\n}`,
    pitfalls: ['Полагаться на 8 уровней декораторов без трассировки — тяжело отлаживать.'],
    realWorldCases: ['HTTP middleware, кэширующие репозитории, ORM-прокси ленивой загрузки.'],
    quiz: [
      {
        prompt: 'Какой паттерн следует использовать, чтобы перевести интерфейс внешнего платёжного SDK в собственный контракт?',
        options: ['Adapter', 'Singleton', 'Observer', 'Flyweight'],
        correctIndex: 0,
        explanation: 'Adapter изолирует несовместимый внешний интерфейс от бизнес-логики.',
      },
    ],
    references: [{ name: 'Refactoring.Guru: Structural Patterns', url: 'https://refactoring.guru/design-patterns/structural-patterns' }],
  },
  {
    id: 'cs_pat_behavioral',
    section: 'patterns',
    group: 'Паттерны GoF',
    title: 'Поведенческие: Strategy, Observer, Command, State, Chain',
    level: 'Продвинутый',
    summary: 'Заменяем гигантские switch-простыни сменными алгоритмами, конечными автоматами и событиями.',
    theory: [
      'Strategy выносит сменные алгоритмы (расчёт доставки, скидок, ранжирования) за общий интерфейс. State превращает запутанную логику флагов статуса заказа (new → paid → shipped → refunded) в явные классы/ветки разрешённых переходов.',
      'Observer (pub/sub) уведомляет независимых подписчиков о событии. Command инкапсулирует действие в объект — основа Undo/Redo, очередей задач и транзакционного журнала. Chain of Responsibility строит конвейер middleware (auth → rate limit → log → handler).',
    ],
    internals: 'Отличие Strategy от State: Strategy выбирает клиент снаружи; State сам переключает текущее состояние в процессе работы.',
    keyRules: [
      'Не стройте «вермишель» из синхронных Observer-цепочек, где A вызывает B, B меняет C, C снова вызывает A.',
    ],
    exampleCode: `// Законный переход State Machine заказа\nconst TRANSITIONS: Record<Status, Status[]> = {\n  draft: ['paid', 'cancelled'],\n  paid: ['shipped', 'refunded'],\n  shipped: ['delivered'],\n  delivered: [], cancelled: [], refunded: [],\n};`,
    pitfalls: ['Создавать 10 классов Strategy там, где достаточно словаря чистых функций.'],
    realWorldCases: ['Express/Gin middleware pipeline, конечные автоматы оплаты, Undo/Redo в редакторах.'],
    quiz: [
      {
        prompt: 'Какой паттерн лучше всего подходит для реализации истории Undo / Redo в текстовом редакторе?',
        options: ['Facade', 'Command', 'Proxy', 'Flyweight'],
        correctIndex: 1,
        explanation: 'Command представляет каждое действие как объект с методами execute() и undo().',
      },
    ],
    references: [{ name: 'Refactoring.Guru: Behavioral Patterns', url: 'https://refactoring.guru/design-patterns/behavioral-patterns' }],
  },
  {
    id: 'cs_pat_arch_styles',
    section: 'patterns',
    group: 'Архитектура приложений',
    title: 'Clean / Hexagonal архитектура, DDD и модульный монолит',
    level: 'Продвинутый',
    summary: 'Как разделять слои, когда не стоит спешить в микросервисы и как строить границы доменов.',
    theory: [
      'Hexagonal (Ports & Adapters) / Clean Architecture ставит доменное ядро в центр: зависимости направлены СТРОГО внутрь. БД, HTTP, Kafka и внешние API — это сменные адаптеры, реализующие порты ядра.',
      'В DDD (Domain-Driven Design) систему делят на Bounded Contexts с единым языком (Ubiquitous Language), выделяют Entities (с ID), неизменяемые Value Objects (Money, Email) и Aggregates (граница транзакционной согласованности).',
      'Модульный монолит почти всегда лучше ранних микросервисов: сохраняет единые ACID-транзакции и простой деплой, но держит строгие границы модулей (пакетов), чтобы нужный модуль можно было вынести позже.',
    ],
    internals: 'Распределённые микросервисы приносят сетевую задержку, частичные сбои, сложную отладку и распределённые транзакции — применяйте их ради масштабирования КОМАНД и независимого релизного цикла, а не моды.',
    keyRules: [
      'Никогда не импортируйте ORM-сущности или HTTP DTO напрямую внутрь чистого доменного ядра.',
    ],
    pitfalls: ['«Распределённый монолит»: 15 микросервисов с общей БД и синхронной цепочкой из 8 REST-вызовов.'],
    realWorldCases: ['Финтех-ядра, крупные SaaS-платформы, переезд из монолита по границам Bounded Contexts.'],
    quiz: [
      {
        prompt: 'Куда должны быть направлены зависимости в Clean / Hexagonal Architecture?',
        options: ['От домена к БД и HTTP', 'Строго внутрь — внешние адаптеры зависят от интерфейсов ядра', 'В обе стороны циклически', 'Только в папку utils'],
        correctIndex: 1,
        explanation: 'Ядро не знает о деталях фреймворков, СУБД и транспорта.',
      },
    ],
    references: [{ name: 'Hexagonal Architecture (A. Cockburn)', url: 'https://alistair.cockburn.us/hexagonal-architecture/' }],
  },
  {
    id: 'cs_pat_cqrs_es',
    section: 'patterns',
    group: 'Архитектура приложений',
    title: 'CQRS, Event Sourcing и Transactional Outbox',
    level: 'Экспертный',
    summary: 'Разделение моделей записи/чтения и гарантированная доставка событий без потери сообщений.',
    theory: [
      'CQRS разделяет команды записи (проверка инвариантов, нормализованная БД) и запросы чтения (плоские денормализованные витрины, Elastic, кэш). Event Sourcing хранит не только текущее состояние, а неизменяемый журнал всех произошедших событий (проводки банка, история изменений).',
      'Transactional Outbox решает проблему двойной записи (БД + Kafka): событие записывается в таблицу outbox В ТОЙ ЖЕ SQL-транзакции, что и доменные данные, а фоновый воркер/CDC (Debezium) надёжно публикует его в брокер.',
    ],
    internals: 'Если подтверждение теряется или воркер перезапускается, повторная публикация возможна. Чтобы эффект был однократным в своей БД, потребитель атомарно сохраняет идентификатор события и изменение данных. Для внешнего действия нужна отдельная гарантия на стороне получателя.',
    keyRules: [
      'Event Sourcing нужен там, где критичен полный аудит истории и переигрывание событий (финансы, логи, совместное редактирование).',
    ],
    exampleCode: `BEGIN;\nINSERT INTO orders (id, total) VALUES ($1, $2);\nINSERT INTO outbox (event_id, topic, payload) VALUES ($3, 'order.created', $4);\nCOMMIT;`,
    pitfalls: ['Писать сначала в БД, потом вызывать kafka.send() вне транзакции — события теряются при сбое сети.'],
    realWorldCases: ['Банковские проводки, доставка заказов, CDC-пайплайны на Debezium.'],
    quiz: [
      {
        prompt: 'Какую критическую проблему решает паттерн Transactional Outbox?',
        options: ['Ускоряет SELECT-запросы в 10 раз', 'Гарантирует атомарность сохранения данных в БД и последующей публикации события в брокер', 'Убирает необходимость в индексах', 'Сжимает JSON'],
        correctIndex: 1,
        explanation: 'Обе записи попадают в одну локальную SQL-транзакцию без хрупкого 2PC.',
      },
    ],
    references: [{ name: 'Microservices.io: Transactional Outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html' }],
  },
];
