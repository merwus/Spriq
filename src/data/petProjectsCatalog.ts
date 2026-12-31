import type { PetProjectSpec, ProgLangId, ProgLanguage, ProgTopic } from './programmingCurriculum';
import { getCustomPresetById, getArchivedCustomPresetsForLang, isCustomPetProjectId } from '../services/customPetProjectsStore.ts';
import { getLanguageFiles } from '../services/projectFilesStore.ts';
import { GUEST_SCOPE, readProjectRecord, storageKey, writeProjectRecord, validProjectId, defaultProjectId, legacyProjectId } from '../services/projectStorageScope.ts';

export interface PetProjectOption extends PetProjectSpec {
  id: string;
  domain: string;
  level: 'Средний+' | 'Продвинутый' | 'Экспертный';
  recommendedAddonIds: string[];
}

const PET_PROJECTS_KEY = 'spriq_selected_pet_project_v1';

export const PET_PROJECTS_CATALOG: Record<ProgLangId, PetProjectOption[]> = {
  python: [
    {
      id: 'py_dag_orchestrator',
      domain: 'MLOps / Инфраструктура',
      level: 'Экспертный',
      title: 'Оркестратор ИИ-пайплайнов и DAG-задач',
      summary:
        'Платформа уровня mini-Airflow: граф зависимостей задач (DAG), строгие контракты моделей, потоковый ETL на генераторах, retry-политика с backoff и асинхронный пул воркеров.',
      features: [
        'Dataclass-модели узлов, запусков, артефактов и статусов',
        'Топологическая сортировка графа зависимостей задач',
        'Потоковая обработка больших логов через генераторы yield',
        'Отказоустойчивые ретраи, dead-letter queue и async-пул',
      ],
      outcome: 'Полноценный инфраструктурный проект уровня Middle+/Senior Python Backend & MLOps.',
      recommendedAddonIds: ['py_celery', 'py_pytest'],
    },
    {
      id: 'py_fastapi_market',
      domain: 'Backend / REST API',
      level: 'Продвинутый',
      title: 'Асинхронный маркетплейс и платёжный API',
      summary:
        'Высоконагруженный backend на FastAPI с каталогом товаров, корзиной, транзакциями через SQLAlchemy, миграциями, JWT-авторизацией и покрытием автотестами.',
      features: [
        'CRUD-роутеры, валидация Pydantic и OpenAPI-документация',
        'Асинхронная работа с БД и моделями через SQLAlchemy',
        'Очереди писем и вебхуков оплаты в фоне',
        'Интеграционные тесты бизнес-правил на Pytest',
      ],
      outcome: 'Продакшен-готовый backend-сервис для портфолио Python-разработчика.',
      recommendedAddonIds: ['py_fastapi', 'py_sqlalchemy', 'py_pytest'],
    },
    {
      id: 'py_quant_analytics',
      domain: 'Data / Финансы',
      level: 'Продвинутый',
      title: 'Лаборатория бэктестинга и аналитики портфеля',
      summary:
        'Аналитический движок исторических котировок: загрузка CSV/JSON, скользящие средние, просадка, коэффициент Шарпа, очистка аномалий и отчёты по стратегиям.',
      features: [
        'Парсинг и нормализация временных рядов цен',
        'Векторные расчёты метрик риска и доходности на Pandas',
        'Сравнение нескольких торговых стратегий на одном окне',
        'Автопроверка формул на синтетических данных',
      ],
      outcome: 'Уверенный проект на стыке Python Engineering и Data Analytics.',
      recommendedAddonIds: ['py_pandas', 'py_pytest'],
    },
    {
      id: 'py_celery_hub',
      domain: 'Распределённые системы',
      level: 'Экспертный',
      title: 'Диспетчер вебхуков и фоновых очередей',
      summary:
        'Отказоустойчивый хаб уведомлений: приём событий, дедупликация, отложенные повторы с экспоненциальной задержкой, приоритизация очередей и журнал доставок.',
      features: [
        'Разделение очередей по приоритетам и SLA',
        'Подпись HMAC для исходящих вебхуков',
        'Фоновые воркеры и расписания через Celery',
        'REST-интерфейс для мониторинга и перезапуска задач',
      ],
      outcome: 'Практика отказоустойчивой архитектуры, востребованной в SaaS-компаниях.',
      recommendedAddonIds: ['py_fastapi', 'py_celery'],
    },
    {
      id: 'py_qa_platform',
      domain: 'QA Automation',
      level: 'Средний+',
      title: 'Платформа автотестирования REST API и контрактов',
      summary:
        'Каркас для запуска smoke/regression-сценариев: параметризация, фикстуры окружений, проверка JSON-схем, сбор отчёта времени ответа и генерация сводки.',
      features: [
        'Гибкие фикстуры, маркеры и параметризация Pytest',
        'Контрактная валидация API-ответов и статус-кодов',
        'Статистика flaky-тестов и задержек через Pandas',
        'Экспорт отчёта прогона для CI/CD-пайплайна',
      ],
      outcome: 'Готовый фреймворк тестирования, который легко масштабировать на реальный проект.',
      recommendedAddonIds: ['py_pytest', 'py_fastapi', 'py_pandas'],
    },
  ],

  sql: [
    {
      id: 'sql_edtech_dwh',
      domain: 'Product Analytics / DWH',
      level: 'Продвинутый',
      title: 'Аналитическое хранилище EdTech-платформы',
      summary:
        'Сквозная аналитика обучения: когортное удержание (Retention), воронки прохождения тем, LTV учеников, рейтинг сложности заданий и витрины для продуктовой команды.',
      features: [
        'Сложные CTE, оконные функции и когортные разрезы',
        'Слои staging → intermediate → marts в стиле dbt',
        'Контроль качества данных и аномалий пропусков',
        'Дашборд метрик вовлечённости и оттока',
      ],
      outcome: 'Уверенное портфолио Senior Data / Product Analyst.',
      recommendedAddonIds: ['sql_dbt', 'sql_bi'],
    },
    {
      id: 'sql_ecom_clickhouse',
      domain: 'Highload Analytics',
      level: 'Экспертный',
      title: 'Движок кликстрима и когорт e-commerce',
      summary:
        'Высокоскоростная обработка миллионов событий корзины и просмотров: атрибуция каналов, A/B-эксперименты, скорость загрузки и агрегаты в реальном времени.',
      features: [
        'Партиционирование и движки MergeTree в ClickHouse',
        'Анализ воронок и временных интервалов между событиями',
        'Материализованные представления для мгновенных отчётов',
        'Сравнение конверсии контрольной и тестовой групп',
      ],
      outcome: 'Опыт высоконагруженной OLAP-аналитики на уровне крупных маркетплейсов.',
      recommendedAddonIds: ['sql_clickhouse', 'sql_bi'],
    },
    {
      id: 'sql_fintech_fraud',
      domain: 'FinTech / Risk',
      level: 'Экспертный',
      title: 'Витрина антифрода и детекции аномалий',
      summary:
        'Система скоринга транзакций на чистом SQL: скользящие окна частоты платежей, резкие всплески сумм, географические конфликты и журнал подозрительных операций.',
      features: [
        'Окна RANGE/ROWS по времени и накопительные суммы',
        'Скоринг отклонений от среднего профиля клиента',
        'Автоматический пересчёт правил по расписанию в Airflow',
        'Аудит-лог срабатываний для риск-аналитиков',
      ],
      outcome: 'Прикладной кейс финансовой аналитики с сильным инженерным фундаментом.',
      recommendedAddonIds: ['sql_dbt', 'sql_airflow'],
    },
    {
      id: 'sql_airflow_dbt',
      domain: 'Data Engineering',
      level: 'Продвинутый',
      title: 'Оркестрируемый ELT-пайплайн на dbt и Airflow',
      summary:
        'Полный цикл доставки данных: инкрементальная загрузка сырых таблиц, трансформации в dbt, тестирование уникальности/ссылок и ежедневная оркестрация DAG.',
      features: [
        'Модульные SQL-модели и макросы dbt',
        'DAG зависимостей и ретраи в Apache Airflow',
        'Снапшоты SCD Type 2 для хранения истории изменений',
        'SLA-мониторинг свежести витрин',
      ],
      outcome: 'Классический стек современного Analytics Engineer.',
      recommendedAddonIds: ['sql_dbt', 'sql_airflow'],
    },
    {
      id: 'sql_saas_mrr',
      domain: 'SaaS / Revenue Ops',
      level: 'Средний+',
      title: 'Система расчёта MRR, Churn и юнит-экономики',
      summary:
        'Финансовый слой подписочного сервиса: новый MRR, апсейлы, даунгрейды, отток, ARPU, когортная окупаемость привлечения и прогноз выручки.',
      features: [
        'Разбивка выручки по типам движения подписки',
        'Выравнивание дат биллинга и пропорциональный учёт',
        'Итоговые витрины для BI-панели руководителя',
        'Быстрые помесячные срезы по тарифам и регионам',
      ],
      outcome: 'Кейс, который ценят продуктовые и финансовые команды SaaS.',
      recommendedAddonIds: ['sql_bi', 'sql_clickhouse'],
    },
  ],

  typescript: [
    {
      id: 'ts_kanban_workspace',
      domain: 'Frontend / SPA',
      level: 'Продвинутый',
      title: 'Командный Kanban-трекер и доска спринтов',
      summary:
        'Интерактивное веб-приложение с типизированными карточками задач, фильтрами, колонками статусов, состоянием в реальном времени и строгими контрактами форм.',
      features: [
        'Компонентная архитектура и кастомные хуки на React',
        'Строгая типизация пропсов, событий и стора',
        'Валидация форм создания задач через Zod',
        'Синхронизация состояния и история изменений',
      ],
      outcome: 'Сильный frontend-проект уровня Middle React + TypeScript.',
      recommendedAddonIds: ['ts_react', 'ts_zod'],
    },
    {
      id: 'ts_saas_lms',
      domain: 'Fullstack Web',
      level: 'Экспертный',
      title: 'Fullstack-платформа онлайн-курсов (LMS)',
      summary:
        'Веб-приложение с каталогом уроков, личным кабинетом ученика, серверным рендерингом страниц, API-маршрутами, ролями доступа и проверкой схем.',
      features: [
        'Маршрутизация, SSR и Server Components в Next.js',
        'Интерактивные уроки и квизы на React',
        'Единые контракты данных клиент ↔ сервер через Zod',
        'Контроль прав доступа для ученика и преподавателя',
      ],
      outcome: 'Полноценный коммерческий SaaS-продукт в портфолио.',
      recommendedAddonIds: ['ts_react', 'ts_nextjs', 'ts_zod'],
    },
    {
      id: 'ts_micro_crm',
      domain: 'Backend / Fullstack',
      level: 'Продвинутый',
      title: 'Micro-CRM с воронками сделок и вебхуками',
      summary:
        'Серверная платформа управления клиентами: контакты, этапы сделок, напоминания, аудит действий, API-ключи интеграций и модульная архитектура.',
      features: [
        'Модули, контроллеры и DI в стиле NestJS',
        'Обработка событий и HTTP-потоков на Node.js',
        'Типобезопасная валидация DTO и переменных среды',
        'Чистые сервисы без бизнес-логики в контроллерах',
      ],
      outcome: 'Отличная демонстрация enterprise-подхода в TypeScript Backend.',
      recommendedAddonIds: ['ts_node', 'ts_nestjs', 'ts_zod'],
    },
    {
      id: 'ts_design_studio',
      domain: 'Developer Tools',
      level: 'Продвинутый',
      title: 'Студия дизайн-токенов и генератор UI-темы',
      summary:
        'Браузерный редактор цветовых палитр, типографики и карточек компонентов с мгновенным предпросмотром, проверкой контрастности WCAG и экспортом CSS/JSON.',
      features: [
        'Сложное состояние редактора и undo/redo на React',
        'Strict-типизация схемы токенов и валидация импорта',
        'Генерация CSS-переменных и JSON-темы',
        'Оптимизация перерисовок для плавного интерфейса',
      ],
      outcome: 'Выдающийся инструмент для разработчиков и UI-команд.',
      recommendedAddonIds: ['ts_react', 'ts_zod'],
    },
    {
      id: 'ts_api_gateway',
      domain: 'Node.js / Platform',
      level: 'Экспертный',
      title: 'Мультитенантный API-шлюз и BFF-сервер',
      summary:
        'Промежуточный слой между фронтендом и микросервисами: агрегация ответов, лимиты запросов, логирование корреляционного ID и строгая проверка контрактов.',
      features: [
        'Потоковая прокси-логика и обработка ошибок на Node.js',
        'Guards, interceptors и пайпы в NestJS',
        'Схемы валидации входящих и исходящих ответов',
        'Документированные модульные интерфейсы',
      ],
      outcome: 'Инженерный backend-проект уровня Senior TypeScript.',
      recommendedAddonIds: ['ts_node', 'ts_nestjs'],
    },
  ],

  go: [
    {
      id: 'go_health_mesh',
      domain: 'SRE / Monitoring',
      level: 'Продвинутый',
      title: 'Распределённый Health-Checker и система алертов',
      summary:
        'Сервис круглосуточной проверки сотен URL и TCP-портов: пул горутин, каналы, экспоненциальный backoff, журнал доступности и сбор метрик.',
      features: [
        'Параллельные проверки через goroutines и worker pool',
        'Отмена по контексту и graceful shutdown',
        'Упаковка и деплой в минимальный образ Docker',
        'HTTP API статуса через Gin',
      ],
      outcome: 'Классический продакшен-инструмент на Go для SRE и Backend.',
      recommendedAddonIds: ['go_gin', 'go_docker'],
    },
    {
      id: 'go_grpc_orders',
      domain: 'Микросервисы',
      level: 'Экспертный',
      title: 'gRPC-маршрутизатор заказов и биллинга',
      summary:
        'Связка высокоскоростных микросервисов: публичный REST-фасад на Gin, внутренний контракт Protobuf/gRPC, трассировка запросов и устойчивые ретраи.',
      features: [
        'REST-вход и middleware валидации на Gin',
        'Типобезопасные RPC-методы и стриминг на gRPC',
        'Сохранение состояния заказов в PostgreSQL',
        'Независимые слои handler → service → repository',
      ],
      outcome: 'Эталонная микросервисная архитектура на Go.',
      recommendedAddonIds: ['go_gin', 'go_grpc', 'go_pg'],
    },
    {
      id: 'go_api_gateway',
      domain: 'Backend / Security',
      level: 'Продвинутый',
      title: 'API-шлюз с Rate Limiting и квотами клиентов',
      summary:
        'Высокопроизводительный прокси: токеновые корзины на каждого клиента, хранение API-ключей и журналов в PostgreSQL, фильтрация всплесков и метрики latency.',
      features: [
        'Потокобезопасные счётчики и мьютексы',
        'Параметризованные SQL-транзакции в PostgreSQL',
        'Middleware логирования и rate limiting на Gin',
        'Воспроизводимый запуск через Docker',
      ],
      outcome: 'Практический инфраструктурный сервис, понятный любому техлиду.',
      recommendedAddonIds: ['go_gin', 'go_pg', 'go_docker'],
    },
    {
      id: 'go_log_aggregator',
      domain: 'Observability',
      level: 'Экспертный',
      title: 'Агрегатор логов и детектор всплесков ошибок',
      summary:
        'Сервер приёма потоковых JSON-логов, батчевая запись в PostgreSQL, фильтрация по уровню/сервису и отправка мгновенных оповещений при аномалиях.',
      features: [
        'Каналы буферизации и батчинг для снижения нагрузки на БД',
        'gRPC-инжестор для агентов сбора логов',
        'Индексация и хранение событий в PostgreSQL',
        'Контейнеризация окружения и healthcheck',
      ],
      outcome: 'Реальный инструмент наблюдаемости (Observability) на Go.',
      recommendedAddonIds: ['go_grpc', 'go_pg', 'go_docker'],
    },
    {
      id: 'go_notify_hub',
      domain: 'Realtime / Messaging',
      level: 'Средний+',
      title: 'Диспетчер уведомлений (Email / Webhook / SSE)',
      summary:
        'Сервис маршрутизации событий пользователям с шаблонами сообщений, очередью повторов, проверкой подписи и HTTP API управления подписками.',
      features: [
        'Очереди на буферизованных каналах Go',
        'Управление шаблонами и подписками через Gin',
        'Сохранение статуса доставки в PostgreSQL',
        'Быстрый запуск стека одной командой в Docker',
      ],
      outcome: 'Чистый модульный сервис, готовый к внедрению в любой стартап.',
      recommendedAddonIds: ['go_gin', 'go_pg'],
    },
  ],

  rust: [
    {
      id: 'rust_search_engine',
      domain: 'Systems / Search',
      level: 'Экспертный',
      title: 'Движок полнотекстового поиска по заметкам',
      summary:
        'Инвертированный индекс в памяти без копирований: токенизация, стемминг, ранжирование TF-IDF, сериализация индекса на диск и быстрый CLI/HTTP поиск.',
      features: [
        'Эффективное заимствование срезов (&str) без лишних аллокаций',
        'Сериализация и загрузка снапшотов через Serde',
        'Асинхронная переиндексация файлов на Tokio',
        'Строгая обработка ошибок без panic! в runtime',
      ],
      outcome: 'Показательный системный проект с настоящим преимуществом Rust.',
      recommendedAddonIds: ['rust_serde', 'rust_tokio'],
    },
    {
      id: 'rust_axum_proxy',
      domain: 'Highload Web',
      level: 'Экспертный',
      title: 'Асинхронный HTTP-прокси и роутер метрик',
      summary:
        'Сверхбыстрый веб-сервис на Tokio и Axum: пулы соединений, лимиты таймаутов, структурная телеметрия JSON и graceful shutdown.',
      features: [
        'Асинхронная модель задач и таймаутов на Tokio',
        'Типобезопасные экстракторы и роутер в Axum',
        'JSON-конфиги и ответы через Serde',
        'Минимальные задержки и отсутствие гонок данных',
      ],
      outcome: 'Портфолио уровня Rust Backend Engineer.',
      recommendedAddonIds: ['rust_tokio', 'rust_axum', 'rust_serde'],
    },
    {
      id: 'rust_cli_analyzer',
      domain: 'Developer Tools',
      level: 'Продвинутый',
      title: 'Статический анализатор конфигов и схем (CLI)',
      summary:
        'Быстрый терминальный инструмент: рекурсивный обход репозитория, проверка правил JSON/YAML, понятные диагностические отчёты и коды возврата для CI.',
      features: [
        'Алгебраические типы enum и pattern matching для AST',
        'Строгая десериализация правил через Serde',
        'Параллельное сканирование директорий',
        'Чистые трейты для расширяемых плагинов-правил',
      ],
      outcome: 'Утилита уровня ruff/biome, доказывающая владение идиомами Rust.',
      recommendedAddonIds: ['rust_serde'],
    },
    {
      id: 'rust_event_store',
      domain: 'Databases / Backend',
      level: 'Экспертный',
      title: 'Журнал событий (Event Store) с SQLx',
      summary:
        'Сервис append-only хранения доменных событий с оптимистичной блокировкой, проекциями чтения и проверкой SQL-запросов на этапе компиляции.',
      features: [
        'Асинхронный пул и миграции через SQLx',
        'HTTP-слой публикации событий на Axum',
        'Версионированные JSON-пейлоады в Serde',
        'Атомарные транзакции и строгие доменные типы',
      ],
      outcome: 'Глубокое погружение в надёжную backend-архитектуру на Rust.',
      recommendedAddonIds: ['rust_tokio', 'rust_axum', 'rust_sqlx'],
    },
    {
      id: 'rust_telemetry',
      domain: 'Observability / IoT',
      level: 'Продвинутый',
      title: 'Коллектор телеметрии с батч-записью',
      summary:
        'Приём потока метрик от устройств, агрегация в кольцевом буфере, сжатая сериализация и сохранение временных срезов в SQL-хранилище.',
      features: [
        'Асинхронные каналы mpsc и интервалы на Tokio',
        'Безопасная запись пакетов через SQLx',
        'Форматирование отчётов и конфигов через Serde',
        'Устойчивость к обрыву сети и переполнению буфера',
      ],
      outcome: 'Реальный сервис приёма данных с минимальным потреблением RAM.',
      recommendedAddonIds: ['rust_tokio', 'rust_sqlx', 'rust_serde'],
    },
  ],

  cpp: [
    {
      id: 'cpp_hft_leaderboard',
      domain: 'Performance / Core',
      level: 'Экспертный',
      title: 'Высокоскоростной Leaderboard и матчинг-движок',
      summary:
        'Ядро рейтинга миллионов игроков с минимальной задержкой: кастомные компараторы, кэш-дружелюбные структуры STL, умные указатели и замер наносекунд.',
      features: [
        'Детерминированная работа с памятью и RAII',
        'Точные бенчмарки и юнит-тесты в GoogleTest',
        'Кросс-платформенная сборка целей через CMake',
        'Чистые шаблоны без лишнего копирования',
      ],
      outcome: 'Сильный проект, показывающий понимание производительности C++17/20.',
      recommendedAddonIds: ['cpp_cmake', 'cpp_gtest'],
    },
    {
      id: 'cpp_opengl_engine',
      domain: 'Graphics / GameDev',
      level: 'Экспертный',
      title: 'Мини-движок 2D/3D сцены и шейдеров',
      summary:
        'Интерактивное графическое ядро: цикл рендеринга, камера, матрицы трансформаций, загрузка вершин, шейдеры и отладочная статистика FPS.',
      features: [
        'Конвейер буферов VBO/VAO и шейдеров в OpenGL',
        'Управление ресурсами GPU через RAII-обёртки',
        'Простая сборка зависимостей через CMake',
        'Тестирование векторной и матричной математики',
      ],
      outcome: 'Яркий графический проект для GameDev и Engine-позиций.',
      recommendedAddonIds: ['cpp_cmake', 'cpp_opengl', 'cpp_gtest'],
    },
    {
      id: 'cpp_asio_server',
      domain: 'Network / Backend',
      level: 'Экспертный',
      title: 'Асинхронный TCP-сервер телеметрии',
      summary:
        'Сетевой сервер обработки сотен одновременных клиентов на Boost.Asio: event loop, таймеры, пул буферов и безопасное завершение сессий.',
      features: [
        'Асинхронный ввод-вывод и strand на Boost.Asio',
        'Использование shared_ptr/weak_ptr против утечек',
        'Сборка и подключение библиотек в CMake',
        'Модульные тесты протокола разбора пакетов',
      ],
      outcome: 'Профессиональный сетевой стек уровня C++ Systems Engineer.',
      recommendedAddonIds: ['cpp_cmake', 'cpp_asio'],
    },
    {
      id: 'cpp_cmake_bench',
      domain: 'Systems / Tooling',
      level: 'Продвинутый',
      title: 'Кросс-платформенный набор алгоритмов и бенчмарков',
      summary:
        'Библиотека быстрых структур данных (кольцевой буфер, LRU-кэш, бинарная куча) с автоматической сборкой, строгими предупреждениями и CI-тестами.',
      features: [
        'Идиоматичный modern CMake (target-based)',
        'Полное покрытие краевых случаев на GoogleTest',
        'Move-семантика и perfect forwarding',
        'Сравнительные замеры скорости разных реализаций',
      ],
      outcome: 'Образцовая C++-библиотека для технических собеседований и open source.',
      recommendedAddonIds: ['cpp_cmake', 'cpp_gtest'],
    },
    {
      id: 'cpp_physics_gtest',
      domain: 'Simulation / Math',
      level: 'Продвинутый',
      title: 'Детерминированный симулятор физики частиц',
      summary:
        'Численное интегрирование столкновений, пространственное разбиение сеткой, проверка сохранения энергии и визуализация траекторий.',
      features: [
        'Строгие инварианты и тесты точности на GoogleTest',
        'Визуализация сцены в реальном времени через OpenGL',
        'Сборка Debug/Release с оптимизациями в CMake',
        'Компактные POD-структуры для высокой скорости кэша',
      ],
      outcome: 'Эффектная демонстрация алгоритмов, математики и C++.',
      recommendedAddonIds: ['cpp_cmake', 'cpp_opengl', 'cpp_gtest'],
    },
  ],

  java: [
    {
      id: 'java_spring_lms',
      domain: 'Enterprise Web',
      level: 'Продвинутый',
      title: 'Корпоративный сервис управления обучением (LMS)',
      summary:
        'Слоистый REST-сервис на Spring Boot: курсы, модули, расписание, зачисления, роли доступа, хранение в БД через Hibernate и модульные тесты.',
      features: [
        'REST-контроллеры, DI и профили в Spring Boot',
        'Сущности, связи и транзакции через Hibernate / JPA',
        'Использование record, Optional и Stream API',
        'Быстрые тесты сервисов на JUnit 5',
      ],
      outcome: 'Эталонный проект для трудоустройства Java Backend Developer.',
      recommendedAddonIds: ['java_spring', 'java_hibernate', 'java_junit'],
    },
    {
      id: 'java_kafka_billing',
      domain: 'FinTech / Event-Driven',
      level: 'Экспертный',
      title: 'Событийный биллинг и реестр заказов (Kafka)',
      summary:
        'Асинхронная финансовая платформа: приём платежей, публикация событий в Kafka, идемпотентные консьюмеры, пересчёт баланса и защита от дублей.',
      features: [
        'Продюсеры, консьюмеры и dead-letter топики Kafka',
        'REST-слой и конфигурация на Spring Boot',
        'Атомарная фиксация проводок в Hibernate',
        'Автопроверка бизнес-инвариантов на JUnit 5',
      ],
      outcome: 'Архитектура уровня банковских и финтех-платформ.',
      recommendedAddonIds: ['java_spring', 'java_kafka', 'java_hibernate'],
    },
    {
      id: 'java_hibernate_booking',
      domain: 'Backend / High Integrity',
      level: 'Продвинутый',
      title: 'Сервис бронирования и инвентаризации ресурсов',
      summary:
        'API бронирования слотов без двойных записей: оптимистичные блокировки, сложные связи таблиц, кэширование справочников и аудит изменений.',
      features: [
        'Ленивая/жадная загрузка и борьба с N+1 в Hibernate',
        'Валидация входных DTO и глобальный перехват ошибок',
        'Транзакционные сценарии в Spring Boot',
        'Регрессионные тесты конкуренции на JUnit 5',
      ],
      outcome: 'Практика решения классических проблем JPA/Hibernate в продакшене.',
      recommendedAddonIds: ['java_spring', 'java_hibernate', 'java_junit'],
    },
    {
      id: 'java_fraud_stream',
      domain: 'Streaming / Risk',
      level: 'Экспертный',
      title: 'Потоковый аудитор и детектор аномалий',
      summary:
        'Высокопропускной потребитель событий: разбор потока транзакций из Kafka, фильтрация по правилам, запись инцидентов и публикация алертов.',
      features: [
        'Конвейер обработки событий Kafka с ручным commit offset',
        'Чистые правила скоринга на Stream API и Optional',
        'Модульные тесты сложных пограничных условий',
        'API просмотра инцидентов на Spring Boot',
      ],
      outcome: 'Сильный enterprise-кейс высоконагруженной обработки событий.',
      recommendedAddonIds: ['java_kafka', 'java_spring', 'java_junit'],
    },
    {
      id: 'java_junit_platform',
      domain: 'Platform / Quality',
      level: 'Средний+',
      title: 'Модульный шаблон сервиса с контролем качества',
      summary:
        'Эталонный каркас микросервиса: чистая гексагональная архитектура, параметризованные тесты, контракты домена, обработка ошибок и готовые интерфейсы.',
      features: [
        'Параметризованные тесты и assertions в JUnit 5',
        'Быстрый старт и автоконфигурация Spring Boot',
        'Неизменяемые DTO на record и строгие типы',
        'Изолированное тестирование доменного ядра',
      ],
      outcome: 'База, которую можно сразу перенести в любой коммерческий Java-проект.',
      recommendedAddonIds: ['java_spring', 'java_junit'],
    },
  ],
};

const SELECTED_PREFIX = 'spriq_selected_pet_project_v2';
function readPetProjectMap(learnerScope = GUEST_SCOPE, strict = false): Record<string, string> {
  const raw = readProjectRecord(storageKey(SELECTED_PREFIX, learnerScope), strict) ??
    (learnerScope === GUEST_SCOPE ? readProjectRecord(PET_PROJECTS_KEY, strict) : null) ?? {};
  const out: Record<string, string> = {};
  for (const langId of Object.keys(PET_PROJECTS_CATALOG)) {
    const value = raw[langId];
    if (validProjectId(value)) out[langId] = value;
    else if (strict && value !== undefined && value !== '') throw new Error('Сохранённый выбор цели повреждён.');
  }
  return out;
}

/** A v1 selection may outlive a previously hard-deleted goal. Expose its bytes locally only. */
function hasLegacyOrphan(langId: ProgLangId, id: string, learnerScope: string): boolean {
  return learnerScope === GUEST_SCOPE && id === legacyProjectId(langId) &&
    id !== defaultProjectId(langId) && !(PET_PROJECTS_CATALOG[langId] ?? []).some(p => p.id === id) &&
    !getCustomPresetById(langId, id, learnerScope) &&
    !getArchivedCustomPresetsForLang(langId, learnerScope).some(p => p.id === id) &&
    Object.keys(getLanguageFiles(langId, { learnerScope, projectId: id })).length > 0;
}
export function getLegacyOrphanPetProject(lang: ProgLanguage, learnerScope = GUEST_SCOPE): PetProjectOption | null {
  const id = legacyProjectId(lang.id);
  if (!hasLegacyOrphan(lang.id, id, learnerScope)) return null;
  return {
    ...lang.petProject, id, title: 'Восстановленные файлы прежней цели', domain: 'Локальные данные v1',
    level: 'Средний+', recommendedAddonIds: [],
    summary: 'До раздельного хранения файлы относились только к языку. Старая цель больше недоступна; сохранённые снимки оставлены в исходном локальном профиле и не переносятся в другую цель или аккаунт.',
  };
}

export function getAllSavedPetProjectIds(learnerScope = GUEST_SCOPE): Record<string, string> {
  return readPetProjectMap(learnerScope);
}

export function getSavedPetProjectId(langId: ProgLangId, learnerScope = GUEST_SCOPE): string | null {
  return readPetProjectMap(learnerScope)[langId] ?? null;
}

export function saveSelectedPetProjectId(langId: ProgLangId, projectId: string, learnerScope = GUEST_SCOPE): void {
  const map = readPetProjectMap(learnerScope, true);
  if (!projectId) delete map[langId];
  else {
    if (!validProjectId(projectId) || !(projectId === defaultProjectId(langId) || hasLegacyOrphan(langId, projectId, learnerScope) || (PET_PROJECTS_CATALOG[langId] ?? []).some(p => p.id === projectId) ||
      getCustomPresetById(langId, projectId, learnerScope))) throw new Error('Выберите существующую активную цель.');
    map[langId] = projectId;
  }
  writeProjectRecord(storageKey(SELECTED_PREFIX, learnerScope), map);
}

export function getActivePetProject(
  lang: ProgLanguage,
  overrideId?: string | null,
  learnerScope = GUEST_SCOPE,
): PetProjectOption | null {
  const id = overrideId !== undefined ? overrideId : getSavedPetProjectId(lang.id, learnerScope);
  if (!id) return null;
  if (isCustomPetProjectId(id)) return getCustomPresetById(lang.id, id, learnerScope) ?? (id === legacyProjectId(lang.id) ? getLegacyOrphanPetProject(lang, learnerScope) : null);
  return (PET_PROJECTS_CATALOG[lang.id] ?? []).find(p => p.id === id) ?? (id === legacyProjectId(lang.id) ? getLegacyOrphanPetProject(lang, learnerScope) : null);
}

/**
 * Темы, которые НЕ обязательны для сборки конкретного целевого пет-проекта,
 * но нужны для полного владения языком. В списке тем они отображаются
 * частично прозрачными, чтобы можно было легко сфокусироваться на ядре проекта.
 */
export const OPTIONAL_TOPICS_BY_PROJECT: Record<string, string[]> = {
  // Python
  py_dag_orchestrator: ['py_descriptors', 'py_metaclasses', 'py_security_std'],
  py_fastapi_market: ['py_descriptors', 'py_metaclasses', 'py_memory_slots', 'py_gil_concurrency', 'py_gen'],
  py_quant_analytics: ['py_descriptors', 'py_metaclasses', 'py_async', 'py_asyncio_deep', 'py_context_mgr', 'py_security_std'],
  py_celery_hub: ['py_descriptors', 'py_metaclasses', 'py_memory_slots', 'py_packaging_profiling'],
  py_qa_platform: ['py_descriptors', 'py_metaclasses', 'py_memory_slots', 'py_gil_concurrency', 'py_asyncio_deep'],

  // SQL
  sql_edtech_dwh: ['sql_isolation', 'sql_transactions', 'sql_views_triggers'],
  sql_ecom_clickhouse: ['sql_recursive_cte', 'sql_normalization', 'sql_views_triggers'],
  sql_fintech_fraud: ['sql_recursive_cte', 'sql_views_triggers'],
  sql_airflow_dbt: ['sql_isolation', 'sql_self_join', 'sql_views_triggers'],
  sql_saas_mrr: ['sql_recursive_cte', 'sql_isolation', 'sql_explain', 'sql_indexes', 'sql_transactions'],

  // TypeScript
  ts_kanban_workspace: ['ts_overloads', 'ts_conditional_infer', 'ts_mapped_types', 'ts_ambient_dts', 'ts_classes'],
  ts_saas_lms: ['ts_overloads', 'ts_conditional_infer', 'ts_ambient_dts'],
  ts_micro_crm: ['ts_template_literals', 'ts_conditional_infer', 'ts_ambient_dts'],
  ts_design_studio: ['ts_classes', 'ts_overloads', 'ts_event_loop', 'ts_ambient_dts'],
  ts_api_gateway: ['ts_template_literals', 'ts_mapped_types', 'ts_ambient_dts'],

  // Go
  go_health_mesh: ['go_generics', 'go_mem_gc', 'go_type_switch'],
  go_grpc_orders: ['go_mem_gc', 'go_generics', 'go_worker_pool'],
  go_api_gateway: ['go_generics', 'go_type_switch', 'go_iota_const'],
  go_log_aggregator: ['go_generics', 'go_type_switch', 'go_closures_variadic'],
  go_notify_hub: ['go_generics', 'go_mem_gc', 'go_worker_pool', 'go_embedding'],

  // Rust
  rust_search_engine: ['rs_unsafe_ffi', 'rs_macros', 'rs_dyn_trait'],
  rust_axum_proxy: ['rs_unsafe_ffi', 'rs_macros', 'rs_hashmap_entry'],
  rust_cli_analyzer: ['rs_async_pin', 'rs_threads_send_sync', 'rs_interior_mut', 'rs_unsafe_ffi'],
  rust_event_store: ['rs_unsafe_ffi', 'rs_macros', 'rs_dyn_trait'],
  rust_telemetry: ['rs_unsafe_ffi', 'rs_macros', 'rs_dyn_trait'],

  // C++
  cpp_hft_leaderboard: ['cpp_variant_visit', 'cpp_concepts_ranges', 'cpp_shared_weak', 'cpp_forwarding'],
  cpp_opengl_engine: ['cpp_variadic_fold', 'cpp_concepts_ranges', 'cpp_forwarding', 'cpp_concurrency'],
  cpp_asio_server: ['cpp_cache_perf', 'cpp_variadic_fold', 'cpp_concepts_ranges'],
  cpp_cmake_bench: ['cpp_shared_weak', 'cpp_variant_visit', 'cpp_concurrency'],
  cpp_physics_gtest: ['cpp_variadic_fold', 'cpp_forwarding', 'cpp_exceptions_noexcept'],

  // Java
  java_spring_lms: ['java_jmm_gc', 'java_reflection_annotations', 'java_executors_vt', 'java_threads_sync'],
  java_kafka_billing: ['java_nio_files', 'java_reflection_annotations', 'java_generics_pecs'],
  java_hibernate_booking: ['java_jmm_gc', 'java_nio_files', 'java_cf', 'java_executors_vt'],
  java_fraud_stream: ['java_nio_files', 'java_reflection_annotations', 'java_sealed_pattern'],
  java_junit_platform: ['java_jmm_gc', 'java_executors_vt', 'java_threads_sync', 'java_reflection_annotations', 'java_nio_files'],
};

export function isTopicOptionalForProject(
  topic: ProgTopic,
  activeProject: PetProjectOption | null,
): boolean {
  if (!activeProject) return false;
  if (topic.addonId) {
    return !activeProject.recommendedAddonIds.includes(topic.addonId);
  }
  const optionalList = OPTIONAL_TOPICS_BY_PROJECT[activeProject.id] ?? [];
  return optionalList.includes(topic.id);
}

export function isAddonOptionalForProject(
  addonId: string,
  activeProject: PetProjectOption | null,
): boolean {
  if (!activeProject) return false;
  return !activeProject.recommendedAddonIds.includes(addonId);
}