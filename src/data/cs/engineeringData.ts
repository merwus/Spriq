import type { CsLesson } from './csTypes';

export const ENGINEERING_LESSONS: CsLesson[] = [
  {
    id: 'cs_eng_git',
    section: 'engineering',
    group: 'Контроль версий и сборка',
    title: 'Git изнутри: DAG-граф объектов, rebase vs merge, bisect и reflog',
    level: 'Базовый',
    summary: 'Перестаём бояться конфликтов и потерянных коммитов, понимая модель данных Git.',
    theory: [
      'Git — это контентно-адресуемое хранилище (ключ = SHA-1/256) с 4 объектами: blob (содержимое файла), tree (директория), commit (снимок + родительские коммиты) и tag. Ветка — всего лишь текстовый указатель (файл в .git/refs) на последний коммит.',
      'git merge сохраняет точную историю ветвлений; git rebase переписывает ваши локальные коммиты поверх свежей базы для линейной истории (НИКОГДА не делайте обычный rebase на общей ветке main!).',
      'Спасательный круг: git reflog помнит все перемещения HEAD (30–90 дней), а git bisect находит коммит с багом бинарным поиском за O(log N) шагов.',
    ],
    internals: 'git push --force-with-lease безопаснее --force: он откажется затереть чужие коммиты, пришедшие на сервер после вашего последнего fetch.',
    keyRules: [
      'Держите коммиты атомарными с понятными сообщениями (Conventional Commits: feat:, fix:, refactor:).',
    ],
    exampleCode: `git bisect start HEAD v1.0\ngit bisect run npm test\n# Автоматически находит первый сломанный коммит за O(log N)!`,
    pitfalls: ['Коммит секретов (.env, API-ключей) — удаление в следующем коммите НЕ стирает ключ из истории Git (нужен немедленный rotate ключа!).'],
    realWorldCases: ['Безопасное разрешение конфликтов, расследование регрессий через bisect.'],
    quiz: [
      {
        prompt: 'Что представляет собой ветка (branch) в Git под капотом?',
        options: ['Полную копию всех файлов репозитория', 'Лёгкий указатель на хеш одного коммита', 'Архив diff-файлов', 'Базу SQLite'],
        correctIndex: 1,
        explanation: 'Поэтому создание ветки мгновенно и занимает ~41 байт.',
      },
    ],
    references: [{ name: 'Pro Git Book (Free)', url: 'https://git-scm.com/book/en/v2' }],
  },
  {
    id: 'cs_eng_testing',
    section: 'engineering',
    group: 'Качество и надёжность',
    title: 'Пирамида тестирования, TDD, моки и Property-Based тесты',
    level: 'Средний',
    summary: 'Пишем тесты, которые ловят реальные баги и НЕ ломаются от каждого рефакторинга.',
    theory: [
      'Пирамида (или Testing Trophy): много быстрых модульных тестов на бизнес-ядро, солидный слой интеграционных тестов (реальная БД в Testcontainers!), минимум дорогих E2E-сценариев критических пользовательских путей.',
      'Тестируйте ПОВЕДЕНИЕ (вход → выход, наблюдаемый результат), а не приватные детали реализации. Избыточные моки проверяют лишь то, что вы скопировали свой код внутрь теста.',
      'Property-Based тестирование (Hypothesis, fast-check, proptest) само генерирует сотни случайных граничных входов (пустые строки, Unicode, NaN, отрицательные числа), проверяя инварианты (например, decode(encode(x)) === x).',
    ],
    internals: 'TDD (Red → Green → Refactor) ценен не «церемонией», а тем, что заставляет проектировать удобный API модуля ДО написания реализации.',
    keyRules: [
      'Хороший тест независим, детерминирован (фиксируйте время и random seed!) и быстро падает с понятной причиной.',
    ],
    pitfalls: ['Flaky-тесты с реальным sleep() и внешним интернетом убивают доверие команды к CI.'],
    realWorldCases: ['Интеграционные тесты SQL через Testcontainers, контрактные тесты API.'],
    quiz: [
      {
        prompt: 'Какой главный риск чрезмерного использования моков (mocks) в юнит-тестах?',
        options: ['Тесты становятся медленнее E2E', 'Тесты хрупко привязываются к деталям реализации и пропускают реальные баги интеграции', 'Увеличивается размер бинарника', 'Падает покрытие строк'],
        correctIndex: 1,
        explanation: 'Если мок не совпадает с поведением реальной БД/API, тесты зелёные при сломанном продакшене.',
      },
    ],
    references: [{ name: 'The Practical Test Pyramid', url: 'https://martinfowler.com/articles/practical-test-pyramid.html' }],
  },
  {
    id: 'cs_eng_security',
    section: 'engineering',
    group: 'Безопасность',
    title: 'OWASP Top 10: SQLi, XSS, CSRF, SSRF и Auth (OAuth2/JWT)',
    level: 'Продвинутый',
    summary: 'Защищаем веб-приложения и API от реальных векторов атак.',
    theory: [
      'SQL-инъекция закрывается только параметризованными запросами (prepared statements). XSS — контекстным экранированием, запретом сырого HTML (dangerouslySetInnerHTML без DOMPurify) и строгим CSP. CSRF — SameSite=Lax/Strict cookies и CSRF-токенами.',
      'SSRF возникает, когда сервер сам делает HTTP-запрос по URL от пользователя (защита: allowlist доменов и блок приватных диапазонов 127.0.0.1 / 169.254.169.254!).',
      'Пароли ВСЕГДА хешируются медленными алгоритмами с солью (Argon2id / bcrypt). Access JWT храните короткоживущим (5–15 мин) с HttpOnly/Secure/SameSite cookie и проверяйте авторизацию (RBAC/ownership!) на сервере при каждом запросе (защита от IDOR/BOLA).',
    ],
    internals: 'Никогда не доверяйте claims из JWT без проверки подписи и алгоритма (защита от alg: none). Помните: клиентский интерфейс легко обойти через curl.',
    keyRules: [
      'Принцип минимальных привилегий: у приложения в БД не должно быть прав superuser.',
    ],
    pitfalls: ['Хранить долгоживущий JWT в localStorage на сайте с риском XSS и не проверять владельца записи order.user_id === currentUser.id.'],
    realWorldCases: ['Защита API маркетплейсов от IDOR, настройка OAuth2 + PKCE для SPA/мобильных приложений.'],
    quiz: [
      {
        prompt: 'Как правильно защититься от атаки SQL-инъекции?',
        options: ['Удалить слово SELECT через regex', 'Использовать параметризованные запросы (Prepared Statements)', 'Скрыть ошибки БД', 'Кодировать строку в Base64'],
        correctIndex: 1,
        explanation: 'Параметры передаются отдельно от текста SQL и никогда не интерпретируются как код.',
      },
    ],
    references: [{ name: 'OWASP Top 10 & Cheat Sheets', url: 'https://cheatsheetseries.owasp.org/' }],
  },
  {
    id: 'cs_eng_linux_devops',
    section: 'engineering',
    group: 'Инфраструктура и скорость',
    title: 'Linux, I/O-мультиплексирование, Docker, CI/CD и профилирование',
    level: 'Продвинутый',
    summary: 'Как код работает поверх ОС, безопасно доставляется в прод и оптимизируется по фактам.',
    theory: [
      'Каждый процесс ОС имеет виртуальное адресное пространство, файловые дескрипторы (сокеты, файлы, пайпы) и потоки. Высокопроизводительные серверы (nginx, Node.js, Tokio, Go netpoller) используют неблокирующий I/O и системные механизмы epoll/kqueue/io_uring, обслуживая десятки тысяч соединений без десятков тысяч потоков.',
      'Контейнер Docker — не виртуальная машина, а изолированный процесс ядра Linux (namespaces + cgroups для лимитов CPU/RAM). Используйте multi-stage сборку, не-root USER и .dockerignore.',
      'Безопасные релизы опираются на автоматический CI (lint → typecheck → tests → build → security scan) и стратегии Blue-Green / Canary с мгновенным откатом и feature flags.',
    ],
    internals: 'Порядок оптимизации: 1) измерить профилировщиком (CPU flamegraph, memory snapshot, EXPLAIN), 2) исправить алгоритм/I/O/N+1, 3) кэшировать, 4) оптимизировать код и повторить замер.',
    keyRules: [
      'Любое изменение схемы БД в продакшене делайте совместимым со старой версией кода (Expand → Migrate → Contract).',
    ],
    pitfalls: ['Запуск Docker-образа от root и хранение секретов в слоях Dockerfile (ENV/ARG остаются в истории образа!).'],
    realWorldCases: ['Безостановочные миграции Postgres, диагностика OOM-kill и CPU spikes.'],
    quiz: [
      {
        prompt: 'Как безопасно переименовать или изменить критичный столбец таблицы БД без простоя сервиса (zero-downtime)?',
        options: ['DROP COLUMN и CREATE в пик нагрузки', 'Паттерн Expand → Dual-Write/Migrate → Switch Read → Contract', 'Перезапустить сервер', 'Отключить индексы'],
        correctIndex: 1,
        explanation: 'Две версии приложения работают параллельно во время раскатки без ошибок SQL.',
      },
    ],
    references: [{ name: 'The Twelve-Factor App', url: 'https://12factor.net/' }],
  },
];
