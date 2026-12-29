import type { CsLesson } from './csTypes';

export const SYSTEM_DESIGN_LESSONS: CsLesson[] = [
  {
    id: 'cs_sd_network',
    section: 'system_design',
    group: 'Сети и протоколы',
    title: 'HTTP/1.1–HTTP/3, REST, gRPC, WebSockets и SSE',
    level: 'Средний',
    summary: 'Выбираем правильный транспорт и понимаем стоимость соединений, TLS и мультиплексирования.',
    theory: [
      'HTTP/1.1 открывает несколько TCP-соединений из-за head-of-line blocking. HTTP/2 мультиплексирует потоки в одном TCP, HTTP/3 работает поверх QUIC (UDP) и устраняет TCP-блокировки при потере пакетов.',
      'REST (JSON/HTTP) — стандарт публичных API. gRPC (Protobuf/HTTP2) в разы компактнее и строже по контрактам — стандарт для внутренней связи микросервисов. WebSockets дают двусторонний канал (чаты, игры), а SSE (Server-Sent Events) — простой односторонний стрим от сервера к клиенту (LLM-стриминг, уведомления).',
    ],
    internals: 'Каждое новое соединение стоит 1 RTT (TCP) + 1–2 RTT (TLS). Держите keep-alive и пулы соединений.',
    keyRules: [
      'Если сервер только пушит обновления клиенту — предпочитайте SSE вместо WebSocket (проще проксируется, автопереподключение).',
    ],
    complexityOrTradeoffs: 'REST: простота и кэш CDN. gRPC: минимальная задержка и строгая схема. WS: дуплекс. SSE: лёгкий стрим.',
    pitfalls: ['Вызывать внешний REST-сервис без пула соединений (keep-alive) и таймаута.'],
    realWorldCases: ['Чат-платформы (WS), стриминг токенов ИИ (SSE), внутренний RPC (gRPC).'],
    quiz: [
      {
        prompt: 'Какой протокол оптимален для одностороннего стриминга ответов сервера в браузер (например, генерация текста)?',
        options: ['FTP', 'SSE (Server-Sent Events)', 'Polling раз в 50 мс', 'SMTP'],
        correctIndex: 1,
        explanation: 'SSE работает поверх обычного HTTP, поддерживает автореконнект и идеально подходит для server→client потока.',
      },
    ],
    references: [{ name: 'High Performance Browser Networking', url: 'https://hpbn.co/' }],
  },
  {
    id: 'cs_sd_storage',
    section: 'system_design',
    group: 'Хранение и масштабирование',
    title: 'B-Tree vs LSM-Tree, репликация, шардирование и кэш',
    level: 'Продвинутый',
    summary: 'Как хранят данные PostgreSQL и Cassandra, и как масштабировать чтение и запись.',
    theory: [
      'B-Tree (PostgreSQL, MySQL) обновляет страницы на месте — эталон быстрого чтения и диапазонов. LSM-Tree (RocksDB, Cassandra, ClickHouse) пишет последовательно в память (MemTable + WAL), сбрасывая отсортированные SSTable на диск — феноменальная скорость записи.',
      'Репликация (Leader → Follower) масштабирует чтение (read replicas) и отказоустойчивость, но вносит replication lag (read-your-writes решается чтением своих свежих данных с лидера). Шардирование (partitioning) делит запись по ключу (user_id/tenant_id) — остерегайтесь hot shards!',
      'Кэширование (Cache-Aside): читаем Redis → промах → БД → кладём в Redis с TTL. От Cache Stampede (лавина одновременных промахов на горячем ключе) защищают singleflight / распределённый lock и мягкий ранний пересчёт.',
    ],
    internals: 'Обязательно добавляйте jitter (случайный разброс ±10–20%) к TTL кэша, чтобы тысячи ключей не истекли одновременно.',
    keyRules: [
      'Шардирование — последняя мера после оптимизации запросов, индексов, кэша и вертикального роста.',
    ],
    pitfalls: ['Кэшировать несуществующие ключи без negative caching (пробивание БД несуществующими ID).'],
    realWorldCases: ['Хранение временных рядов (LSM), финансовый OLTP (B-Tree), горячие профили (Redis).'],
    quiz: [
      {
        prompt: 'Зачем добавлять случайный разброс (jitter) к TTL ключей в Redis?',
        options: ['Для шифрования', 'Чтобы избежать одновременного истечения множества ключей и лавины запросов в БД (cache avalanche)', 'Для экономии CPU', 'Чтобы работала сортировка'],
        correctIndex: 1,
        explanation: 'Jitter распределяет обновление истекших ключей равномерно во времени.',
      },
    ],
    references: [{ name: 'Designing Data-Intensive Applications (DDIA)', url: 'https://dataintensive.net/' }],
  },
  {
    id: 'cs_sd_distributed',
    section: 'system_design',
    group: 'Распределённые системы',
    title: 'CAP / PACELC, Raft, идемпотентность, Circuit Breaker и Saga',
    level: 'Экспертный',
    summary: 'Проектируем сервисы, которые не падают каскадом при обрыве сети.',
    theory: [
      'CAP: при сетевом разделении (Partition) система выбирает между согласованностью (CP — отказ, чтобы не вернуть устаревшие данные) и доступностью (AP — ответ с возможным устареванием). PACELC уточняет, что и без сбоев есть выбор между Latency и Consistency.',
      'Идемпотентность (Idempotency-Key в заголовке платежа) гарантирует, что повторный retry клиента не спишет деньги дважды. Retry ВСЕГДА делайте с экспоненциальным backoff + jitter и ограничивайте Circuit Breaker (размыкание цепи при массовых таймаутах, чтобы не добить упавший сервис).',
      'Saga заменяет распределённый 2PC последовательностью локальных транзакций с компенсирующими действиями при сбое.',
    ],
    internals: 'Консенсус Raft (etcd, CockroachDB, Kafka KRaft) выбирает лидера кворумом большинства (2f + 1 узлов переживают потерю f узлов).',
    keyRules: [
      'Любая операция, меняющая деньги или квоты, обязана быть идемпотентной.',
    ],
    pitfalls: ['Бесконечные retry без backoff и jitter превращают мелкий сбой в DDoS самого себя (retry storm).'],
    realWorldCases: ['Платёжные шлюзы (Idempotency-Key), бронирование авиабилетов (Saga), оркестраторы (Raft).'],
    quiz: [
      {
        prompt: 'Сколько узлов нужно кластеру Raft, чтобы пережить падение 2 узлов без остановки записи?',
        options: ['3', '4', '5', '6'],
        correctIndex: 2,
        explanation: 'Кворум требует 2f + 1 узлов → для f = 2 нужно минимум 5 узлов.',
      },
    ],
    references: [{ name: 'Raft Consensus Visualization', url: 'https://raft.github.io/' }],
  },
  {
    id: 'cs_sd_observability',
    section: 'system_design',
    group: 'Надёжность и кейсы',
    title: 'Observability (логи, метрики, трейсы), SLO и типовые кейсы',
    level: 'Продвинутый',
    summary: 'OpenTelemetry, p95/p99 задержки и пошаговый план разбора любого System Design.',
    theory: [
      'Наблюдаемость опирается на 3 столпа: структурированные логи (JSON + correlation/trace ID), агрегированные метрики (Prometheus — RATE/ERRORS/DURATION, особенно хвосты p95/p99 вместо обманчивого среднего!) и распределённый трейсинг (OpenTelemetry/Jaeger).',
      'SLI — измеряемый показатель (доля успешных ответов < 200 мс), SLO — целевое значение (99.9%), Error Budget — допустимая доля сбоев (0.1% ≈ 43 минуты в месяц).',
      'Каркас ответа на любую задачу System Design (URL Shortener, Rate Limiter, Chat): 1) функциональные и нефункциональные требования, 2) оценка QPS/трафика/диска (back-of-the-envelope), 3) схема API и данных, 4) узкие места и отказоустойчивость.',
    ],
    internals: 'Среднее время ответа 50 мс может скрывать p99 = 4 секунды (если 1% запросов висит), поэтому алерты строят по перцентилям и burn rate error budget.',
    keyRules: [
      'Никогда не используйте неограниченные по числу значений метки (user_id, email) в Prometheus-метриках (cardinality explosion!).',
    ],
    pitfalls: ['Алертить на CPU 80% вместо реального влияния на пользователя (SLO).'],
    realWorldCases: ['Проектирование URL Shortener, распределённого Rate Limiter, новостной ленты и биллинга.'],
    quiz: [
      {
        prompt: 'Почему в мониторинге ориентируются на p95/p99, а не на среднее время ответа?',
        options: ['Среднее сложнее считать', 'Среднее маскирует медленный «хвост» задержек, от которого страдают реальные пользователи', 'p99 всегда меньше среднего', 'Среднее нельзя хранить в Prometheus'],
        correctIndex: 1,
        explanation: '1% запросов по 5 секунд почти не сдвигает среднее, но портит UX при сложных страницах.',
      },
    ],
    references: [{ name: 'Google SRE Book (Free)', url: 'https://sre.google/books/' }],
  },
];
