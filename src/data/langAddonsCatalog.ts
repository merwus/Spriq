import { EXTRA_ADDON_TOPICS } from './langAddonsExtra';
import type { PetProjectOption } from './petProjectsCatalog';
import type { CourseSource, ProgLangId, ProgLanguage, ProgTopic } from './programmingCurriculum';

export interface LangAddon {
  id: string;
  langId: ProgLangId;
  name: string;
  tagline: string;
  color: string;
  softBg: string;
  border: string;
  parentId: string | null;
  sources: CourseSource[];
  topics: ProgTopic[];
}

const ADDONS_STORAGE_KEY = 'spriq_lang_addons_v1';

function addonTopic(
  addonId: string,
  id: string,
  title: string,
  level: 'Базовый' | 'Средний' | 'Продвинутый',
  filePath: string,
  theory: string,
  example: string,
  taskPrompt: string,
  starterCode: string,
  solutionCode: string,
  requiredPatterns: RegExp[],
  expectedSummary: string,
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
    hintNotes: [
      `Разберите задачу «${title}» (${level}): какие входные данные, ограничения и граничные случаи нужно учесть в коде?`,
      `Ожидаемый результат этапа: ${expectedSummary}`,
    ],
    addonId,
    filePath,
  };
}

export const LANG_ADDONS: LangAddon[] = [
  // ===================== PYTHON =====================
  {
    id: 'py_fastapi',
    langId: 'python',
    name: 'FastAPI',
    tagline: 'Типизированный async REST API',
    color: '#0d9488',
    softBg: 'rgba(13, 148, 136, 0.12)',
    border: 'rgba(13, 148, 136, 0.38)',
    parentId: null,
    sources: [
      { name: 'FastAPI Official Docs', url: 'https://fastapi.tiangolo.com/', kind: 'Официальная' },
      { name: 'Pydantic v2 Docs', url: 'https://docs.pydantic.dev/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'py_fastapi',
        'py_add_fastapi_routes',
        'FastAPI: роутеры и async-эндпоинты',
        'Средний',
        'habit_tracker/addons/fastapi/routes.py',
        'FastAPI строит REST API поверх type hints Python: декораторы @app.get и @app.post регистрируют маршруты, автоматически генерируют OpenAPI-схему и валидируют параметры запроса.',
        `from fastapi import FastAPI\n\napp = FastAPI()\n\n@app.get("/health")\nasync def health():\n    return {"status": "ok"}`,
        'Создайте экземпляр `app = FastAPI()` и async-эндпоинт `@app.get("/items")`, возвращающий список словарей.',
        `from fastapi import FastAPI\n\n# создайте app и маршрут /items`,
        `from fastapi import FastAPI\n\napp = FastAPI()\n\n@app.get("/items")\nasync def list_items():\n    return [{"id": 1, "title": "task"}]`,
        [/FastAPI\s*\(/, /@app\.get\s*\(\s*["']\/items["']/, /async\s+def/],
        'GET /items возвращает JSON-массив элементов.',
      ),
      addonTopic(
        'py_fastapi',
        'py_add_fastapi_pydantic',
        'FastAPI: схемы Pydantic и валидация',
        'Продвинутый',
        'habit_tracker/addons/fastapi/schemas.py',
        'Pydantic BaseModel описывает строгий контракт входного JSON и ответа API. Если клиент прислал неверный тип, FastAPI автоматически вернёт HTTP 422 с понятным описанием ошибки.',
        `from pydantic import BaseModel\n\nclass TaskIn(BaseModel):\n    title: str\n    priority: int = 1`,
        'Опишите класс `ItemCreate(BaseModel)` с полями `name: str` и `price: float`.',
        `from pydantic import BaseModel\n\n# опишите модель ItemCreate`,
        `from pydantic import BaseModel\n\nclass ItemCreate(BaseModel):\n    name: str\n    price: float`,
        [/class\s+ItemCreate\s*\(\s*BaseModel\s*\)/, /name\s*:\s*str/, /price\s*:\s*float/],
        'Модель валидирует строковое имя и числовую цену.',
      ),
    ],
  },
  {
    id: 'py_sqlalchemy',
    langId: 'python',
    name: 'SQLAlchemy',
    tagline: 'ORM и асинхронная работа с БД',
    color: '#2563eb',
    softBg: 'rgba(37, 99, 235, 0.12)',
    border: 'rgba(37, 99, 235, 0.38)',
    parentId: 'py_fastapi',
    sources: [
      { name: 'SQLAlchemy 2.0 Docs', url: 'https://docs.sqlalchemy.org/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'py_sqlalchemy',
        'py_add_sa_model',
        'SQLAlchemy 2.0: Mapped-модели таблиц',
        'Продвинутый',
        'habit_tracker/addons/sqlalchemy/models.py',
        'В SQLAlchemy 2.0 модели объявляются через DeclarativeBase, Mapped[...] и mapped_column(...). Такой стиль даёт полную поддержку автодополнения и статических проверщиков типов.',
        `from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column\n\nclass Base(DeclarativeBase):\n    pass\n\nclass User(Base):\n    __tablename__ = "users"\n    id: Mapped[int] = mapped_column(primary_key=True)`,
        'Создайте модель `Order(Base)` с таблицей `"orders"`, первичным ключом `id: Mapped[int]` и полем `total: Mapped[float]`.',
        `from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column\n\nclass Base(DeclarativeBase):\n    pass\n`,
        `from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column\n\nclass Base(DeclarativeBase):\n    pass\n\nclass Order(Base):\n    __tablename__ = "orders"\n    id: Mapped[int] = mapped_column(primary_key=True)\n    total: Mapped[float]`,
        [/class\s+Order\s*\(\s*Base\s*\)/, /__tablename__\s*=\s*["']orders["']/, /Mapped\s*\[\s*int\s*\]/, /Mapped\s*\[\s*float\s*\]/],
        'ORM-модель заказа готова к миграциям.',
      ),
      addonTopic(
        'py_sqlalchemy',
        'py_add_sa_query',
        'SQLAlchemy: select() и сессия',
        'Продвинутый',
        'habit_tracker/addons/sqlalchemy/repo.py',
        'Вместо устаревшего session.query() в 2.0 применяют универсальный конструктор select(Model).where(...) и выполняют его через session.scalars(stmt).all().',
        `from sqlalchemy import select\n\nstmt = select(User).where(User.id == 1)\nuser = session.scalars(stmt).first()`,
        'Напишите функцию `get_big_orders(session, min_total)` с использованием `select(Order).where(Order.total >= min_total)`.',
        `from sqlalchemy import select\n\ndef get_big_orders(session, min_total):\n    pass`,
        `from sqlalchemy import select\n\ndef get_big_orders(session, min_total):\n    stmt = select(Order).where(Order.total >= min_total)\n    return session.scalars(stmt).all()`,
        [/select\s*\(\s*Order\s*\)/, /\.where\s*\(/, /session\.scalars/],
        'Возвращает список заказов не ниже порога.',
      ),
    ],
  },
  {
    id: 'py_pytest',
    langId: 'python',
    name: 'Pytest',
    tagline: 'Фикстуры, маркеры и автотесты',
    color: '#ca8a04',
    softBg: 'rgba(202, 138, 4, 0.12)',
    border: 'rgba(202, 138, 4, 0.38)',
    parentId: null,
    sources: [
      { name: 'Pytest Docs', url: 'https://docs.pytest.org/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'py_pytest',
        'py_add_pytest_fixtures',
        'Pytest: фикстуры и изоляция тестов',
        'Средний',
        'habit_tracker/addons/pytest/conftest.py',
        'Фикстуры (@pytest.fixture) готовят чистые входные данные или временный клиент перед каждым тестом, исключая дублирование и взаимное влияние проверок.',
        `import pytest\n\n@pytest.fixture\ndef sample_user():\n    return {"name": "Anna", "active": True}`,
        'Объявите фикстуру `sample_tasks` через `@pytest.fixture`, возвращающую список из двух словарей задач.',
        `import pytest\n\n# добавьте фикстуру sample_tasks`,
        `import pytest\n\n@pytest.fixture\ndef sample_tasks():\n    return [{"id": 1, "done": False}, {"id": 2, "done": True}]`,
        [/@pytest\.fixture/, /def\s+sample_tasks\s*\(/, /return\s*\[/],
        'Фикстура возвращает изолированные тестовые задачи.',
      ),
      addonTopic(
        'py_pytest',
        'py_add_pytest_param',
        'Pytest: параметризация проверок',
        'Средний',
        'habit_tracker/addons/pytest/test_rules.py',
        '@pytest.mark.parametrize запускает одну тестовую функцию на наборе кейсов. Это резко упрощает проверку граничных значений (0, отрицательные числа, пустые строки).',
        `import pytest\n\n@pytest.mark.parametrize("x,expected", [(2, 4), (3, 9)])\ndef test_square(x, expected):\n    assert x * x == expected`,
        'Напишите параметризованный тест `test_positive(val, expected)` с 2 кейсами через `@pytest.mark.parametrize`.',
        `import pytest\n\n# параметризуйте test_positive`,
        `import pytest\n\n@pytest.mark.parametrize("val,expected", [(5, True), (-1, False)])\ndef test_positive(val, expected):\n    assert (val > 0) is expected`,
        [/@pytest\.mark\.parametrize/, /def\s+test_positive/, /assert/],
        'Оба кейса прогоняются как отдельные тесты.',
      ),
    ],
  },
  {
    id: 'py_celery',
    langId: 'python',
    name: 'Celery',
    tagline: 'Фоновые очереди и retry-задачи',
    color: '#16a34a',
    softBg: 'rgba(22, 163, 74, 0.12)',
    border: 'rgba(22, 163, 74, 0.38)',
    parentId: null,
    sources: [
      { name: 'Celery Docs', url: 'https://docs.celeryq.dev/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'py_celery',
        'py_add_celery_task',
        'Celery: фоновые задачи и retry',
        'Продвинутый',
        'habit_tracker/addons/celery/tasks.py',
        'Декоратор @celery.task выносит тяжёлую работу (отправку писем, вебхуки, ETL) за пределы HTTP-запроса. Параметры max_retries и default_retry_delay защищают от временных сбоев сети.',
        `from celery import Celery\n\ncelery_app = Celery("worker")\n\n@celery_app.task(bind=True, max_retries=3)\ndef send_email(self, email: str):\n    return f"sent:{email}"`,
        'Создайте задачу `deliver_webhook(self, url)` с `bind=True` и `max_retries=5` на `celery_app`.',
        `from celery import Celery\n\ncelery_app = Celery("hub")\n`,
        `from celery import Celery\n\ncelery_app = Celery("hub")\n\n@celery_app.task(bind=True, max_retries=5)\ndef deliver_webhook(self, url):\n    return {"url": url, "ok": True}`,
        [/@celery_app\.task/, /max_retries\s*=\s*5/, /def\s+deliver_webhook/],
        'Фоновая задача поддерживает до 5 повторов.',
      ),
      addonTopic(
        'py_celery',
        'py_add_celery_beat',
        'Celery Beat: расписание периодических задач',
        'Продвинутый',
        'habit_tracker/addons/celery/beat.py',
        'beat_schedule описывает cron-подобное расписание автоматического запуска задач — например, ежедневную очистку кеша или сбор аналитики.',
        `celery_app.conf.beat_schedule = {\n    "cleanup": {"task": "tasks.cleanup", "schedule": 3600.0}\n}`,
        'Настройте `celery_app.conf.beat_schedule` с задачей `"sync_metrics"` и интервалом `schedule: 600.0`.',
        `# задайте расписание celery_app.conf.beat_schedule`,
        `celery_app.conf.beat_schedule = {\n    "sync_metrics": {\n        "task": "tasks.sync_metrics",\n        "schedule": 600.0,\n    }\n}`,
        [/beat_schedule/, /sync_metrics/, /600/],
        'Задача ставится в очередь каждые 10 минут.',
      ),
    ],
  },
  {
    id: 'py_pandas',
    langId: 'python',
    name: 'Pandas',
    tagline: 'Векторная аналитика и DataFrame',
    color: '#7c3aed',
    softBg: 'rgba(124, 58, 237, 0.12)',
    border: 'rgba(124, 58, 237, 0.38)',
    parentId: null,
    sources: [
      { name: 'Pandas User Guide', url: 'https://pandas.pydata.org/docs/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'py_pandas',
        'py_add_pandas_df',
        'Pandas: DataFrame, фильтрация и колонки',
        'Средний',
        'habit_tracker/addons/pandas/frame.py',
        'DataFrame позволяет фильтровать и преобразовывать табличные данные векторно — без медленных циклов Python. Выражение df[df["price"] > 100] работает на C-уровне.',
        `import pandas as pd\n\ndf = pd.DataFrame([{"sym": "AAPL", "ret": 0.02}])\npos = df[df["ret"] > 0]`,
        'Создайте `df = pd.DataFrame(...)` со столбцами `"ticker"` и `"return"`, отфильтруйте строки с `return > 0` в `winners`.',
        `import pandas as pd\n\n# создайте DataFrame и отфильтруйте winners`,
        `import pandas as pd\n\ndf = pd.DataFrame([{"ticker": "AAA", "return": 0.05}, {"ticker": "BBB", "return": -0.02}])\nwinners = df[df["return"] > 0]`,
        [/pd\.DataFrame/, /winners\s*=/, /df\s*\[.*return.*>\s*0/],
        'Отфильтрованы только прибыльные позиции.',
      ),
      addonTopic(
        'py_pandas',
        'py_add_pandas_group',
        'Pandas: groupby и агрегаты метрик',
        'Продвинутый',
        'habit_tracker/addons/pandas/metrics.py',
        'Метод groupby("col").agg(...) заменяет сложные словари подсчётов одной декларативной цепочкой — аналогом GROUP BY в SQL.',
        `summary = df.groupby("sector")["return"].mean()`,
        'Посчитайте среднюю доходность по `"ticker"` в переменную `avg_by_ticker` через `df.groupby(...)`.',
        `# сгруппируйте df по ticker`,
        `avg_by_ticker = df.groupby("ticker")["return"].mean()`,
        [/\.groupby\s*\(\s*["']ticker["']\s*\)/, /\.mean\s*\(\s*\)/],
        'Получена сводка средней доходности по тикерам.',
      ),
    ],
  },

  // ===================== TYPESCRIPT =====================
  {
    id: 'ts_react',
    langId: 'typescript',
    name: 'React',
    tagline: 'Компоненты, хуки и типизация UI',
    color: '#0891b2',
    softBg: 'rgba(8, 145, 178, 0.12)',
    border: 'rgba(8, 145, 178, 0.38)',
    parentId: null,
    sources: [
      { name: 'React Official Docs', url: 'https://react.dev/', kind: 'Официальная' },
      { name: 'React + TypeScript Cheatsheet', url: 'https://react-typescript-cheatsheet.netlify.app/', kind: 'Учебник' },
    ],
    topics: [
      addonTopic(
        'ts_react',
        'ts_add_react_props',
        'React: функциональные компоненты и props',
        'Средний',
        'todo_core/addons/react/TaskCard.tsx',
        'В React + TypeScript каждый компонент описывает интерфейс входных props. Это гарантирует, что родитель передаст все обязательные поля и обработчики событий нужного типа.',
        `interface BadgeProps {\n  label: string;\n  active?: boolean;\n}\n\nexport function Badge({ label, active = false }: BadgeProps) {\n  return <span data-active={active}>{label}</span>;\n}`,
        'Опишите `interface TaskCardProps` (`title: string`, `done: boolean`) и экспортируйте компонент `TaskCard`.',
        `// опишите TaskCardProps и компонент TaskCard`,
        `interface TaskCardProps {\n  title: string;\n  done: boolean;\n}\n\nexport function TaskCard({ title, done }: TaskCardProps) {\n  return <div>{done ? '[x]' : '[ ]'} {title}</div>;\n}`,
        [/interface\s+TaskCardProps/, /title\s*:\s*string/, /done\s*:\s*boolean/, /function\s+TaskCard/],
        'Типобезопасный UI-компонент карточки готов.',
      ),
      addonTopic(
        'ts_react',
        'ts_add_react_state',
        'React: useState и кастомные хуки',
        'Продвинутый',
        'todo_core/addons/react/useTaskFilter.ts',
        'Хук useState<T> хранит локальное состояние с явным типом. Вынос повторяемой логики в кастомный хук use... отделяет бизнес-правила от JSX-разметки.',
        `import { useState } from 'react';\n\nexport function useCounter(start = 0) {\n  const [count, setCount] = useState<number>(start);\n  return { count, inc: () => setCount((c) => c + 1) };\n}`,
        'Создайте хук `useFilter(initial: string)` с `useState<string>(initial)`, возвращающий `{ filter, setFilter }`.',
        `import { useState } from 'react';\n\n// реализуйте useFilter`,
        `import { useState } from 'react';\n\nexport function useFilter(initial = 'all') {\n  const [filter, setFilter] = useState<string>(initial);\n  return { filter, setFilter };\n}`,
        [/function\s+useFilter/, /useState\s*<\s*string\s*>/, /setFilter/],
        'Хук фильтрации переиспользуется на любой странице.',
      ),
    ],
  },
  {
    id: 'ts_nextjs',
    langId: 'typescript',
    name: 'Next.js',
    tagline: 'App Router, SSR и Server Actions',
    color: '#6366f1',
    softBg: 'rgba(99, 102, 241, 0.12)',
    border: 'rgba(99, 102, 241, 0.38)',
    parentId: 'ts_react',
    sources: [
      { name: 'Next.js Docs', url: 'https://nextjs.org/docs', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'ts_nextjs',
        'ts_add_next_rsc',
        'Next.js: Server Components и загрузка данных',
        'Продвинутый',
        'todo_core/addons/nextjs/page.tsx',
        'В App Router компоненты по умолчанию рендерятся на сервере и могут быть async: они безопасно обращаются к БД или внутренним API без отправки секретов в браузер.',
        `export default async function CoursesPage() {\n  const items = await Promise.resolve([{ id: '1', title: 'TS' }]);\n  return <main>{items.map((i) => <p key={i.id}>{i.title}</p>)}</main>;\n}`,
        'Создайте `export default async function CoursePage()` с получением данных и рендером заголовка `<h1>`.',
        `// реализуйте серверный компонент CoursePage`,
        `export default async function CoursePage() {\n  const course = await Promise.resolve({ title: 'TypeScript LMS' });\n  return <main><h1>{course.title}</h1></main>;\n}`,
        [/export\s+default\s+async\s+function\s+CoursePage/, /<h1>/],
        'Страница рендерится на сервере с готовым HTML.',
      ),
      addonTopic(
        'ts_nextjs',
        'ts_add_next_route',
        'Next.js: Route Handlers (API)',
        'Продвинутый',
        'todo_core/addons/nextjs/route.ts',
        'Файлы route.ts внутри app/api/... позволяют писать полноценные HTTP-обработчики GET/POST рядом с UI-страницами.',
        `export async function GET() {\n  return Response.json({ ok: true });\n}`,
        'Экспортируйте функцию `GET()`, возвращающую `Response.json({ status: "ready" })`.',
        `// реализуйте обработчик GET`,
        `export async function GET() {\n  return Response.json({ status: 'ready' });\n}`,
        [/export\s+async\s+function\s+GET/, /Response\.json/],
        'API-эндпоинт доступен по /api/... внутри Next.js.',
      ),
    ],
  },
  {
    id: 'ts_node',
    langId: 'typescript',
    name: 'Node.js',
    tagline: 'Серверная среда, потоки и HTTP',
    color: '#16a34a',
    softBg: 'rgba(22, 163, 74, 0.12)',
    border: 'rgba(22, 163, 74, 0.38)',
    parentId: null,
    sources: [
      { name: 'Node.js Official Docs', url: 'https://nodejs.org/docs/latest/api/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'ts_node',
        'ts_add_node_http',
        'Node.js: асинхронный сервер и env',
        'Средний',
        'todo_core/addons/node/server.ts',
        'Серверные приложения читают конфигурацию из process.env и создают HTTP-сервер с явной обработкой путей и статус-кодов без утечки ресурсов.',
        `const port = Number(process.env.PORT ?? 3000);\nexport function getPort(): number {\n  return port;\n}`,
        'Напишите функцию `readConfig()`, читающую `process.env.PORT` с fallback `4000` и возвращающую `{ port }`.',
        `// реализуйте readConfig`,
        `export function readConfig(): { port: number } {\n  const port = Number(process.env.PORT ?? 4000);\n  return { port };\n}`,
        [/function\s+readConfig/, /process\.env\.PORT/, /4000/],
        'Конфигурация безопасно читается из окружения.',
      ),
      addonTopic(
        'ts_node',
        'ts_add_node_events',
        'Node.js: EventEmitter и шина событий',
        'Продвинутый',
        'todo_core/addons/node/bus.ts',
        'EventEmitter развязывает модули: один сервис публикует событие "deal.closed", а подписчики отправляют вебхук и пишут аудит-лог независимо друг от друга.',
        `import { EventEmitter } from 'node:events';\nconst bus = new EventEmitter();\nbus.emit('ready', { ok: true });`,
        'Создайте экземпляр `eventBus = new EventEmitter()` и подпишитесь на событие `"task:done"` через `.on(...)`.',
        `import { EventEmitter } from 'node:events';\n`,
        `import { EventEmitter } from 'node:events';\nexport const eventBus = new EventEmitter();\neventBus.on('task:done', (id: string) => console.log(id));`,
        [/new\s+EventEmitter/, /\.on\s*\(\s*['"]task:done['"]/],
        'Модули общаются через типизированные события.',
      ),
    ],
  },
  {
    id: 'ts_nestjs',
    langId: 'typescript',
    name: 'NestJS',
    tagline: 'DI, контроллеры и enterprise-модули',
    color: '#e11d48',
    softBg: 'rgba(225, 29, 72, 0.12)',
    border: 'rgba(225, 29, 72, 0.38)',
    parentId: 'ts_node',
    sources: [
      { name: 'NestJS Docs', url: 'https://docs.nestjs.com/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'ts_nestjs',
        'ts_add_nest_controller',
        'NestJS: @Controller и маршруты',
        'Продвинутый',
        'todo_core/addons/nestjs/deals.controller.ts',
        'NestJS разделяет код на контроллеры (HTTP), сервисы (бизнес-логика) и модули (сборка зависимостей). Декоратор @Controller связывает класс с префиксом URL.',
        `@Controller('users')\nexport class UsersController {\n  @Get()\n  findAll() { return []; }\n}`,
        'Опишите `@Controller("deals")` класс `DealsController` с методом `@Get() listDeals()`.',
        `// создайте DealsController`,
        `@Controller('deals')\nexport class DealsController {\n  @Get()\n  listDeals() {\n    return [];\n  }\n}`,
        [/@Controller\s*\(\s*['"]deals['"]\s*\)/, /class\s+DealsController/, /@Get\s*\(/],
        'Контроллер сделок готов к внедрению сервиса.',
      ),
      addonTopic(
        'ts_nestjs',
        'ts_add_nest_service',
        'NestJS: @Injectable сервис и DI',
        'Продвинутый',
        'todo_core/addons/nestjs/deals.service.ts',
        'Декоратор @Injectable() позволяет контейнеру зависимостей NestJS автоматически передавать один и тот же экземпляр сервиса в контроллеры и тесты.',
        `@Injectable()\nexport class AuditService {\n  log(msg: string) { return msg; }\n}`,
        'Создайте `@Injectable() export class DealsService` с методом `create(title: string)`.',
        `// создайте DealsService`,
        `@Injectable()\nexport class DealsService {\n  create(title: string) {\n    return { title, stage: 'new' };\n  }\n}`,
        [/@Injectable\s*\(\s*\)/, /class\s+DealsService/, /create\s*\(\s*title\s*:\s*string\s*\)/],
        'Сервис отделён от HTTP-слоя и легко тестируется.',
      ),
    ],
  },
  {
    id: 'ts_zod',
    langId: 'typescript',
    name: 'Zod',
    tagline: 'Валидация схем в runtime и типы',
    color: '#9333ea',
    softBg: 'rgba(147, 51, 234, 0.12)',
    border: 'rgba(147, 51, 234, 0.38)',
    parentId: null,
    sources: [
      { name: 'Zod Official Docs', url: 'https://zod.dev/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'ts_zod',
        'ts_add_zod_schema',
        'Zod: z.object и вывод z.infer',
        'Средний',
        'todo_core/addons/zod/schemas.ts',
        'Обычные интерфейсы TypeScript исчезают после компиляции. Zod объединяет runtime-проверку входных JSON и статический тип z.infer<typeof Schema> из единого источника правды.',
        `import { z } from 'zod';\n\nexport const UserSchema = z.object({ email: z.string().email() });\nexport type UserInput = z.infer<typeof UserSchema>;`,
        'Создайте схему `TaskSchema = z.object({ title: z.string().min(2), priority: z.number() })` и тип `TaskInput`.',
        `import { z } from 'zod';\n\n// опишите TaskSchema и TaskInput`,
        `import { z } from 'zod';\n\nexport const TaskSchema = z.object({\n  title: z.string().min(2),\n  priority: z.number(),\n});\nexport type TaskInput = z.infer<typeof TaskSchema>;`,
        [/z\.object\s*\(/, /z\.string\s*\(\s*\)/, /z\.infer\s*<\s*typeof\s+TaskSchema\s*>/],
        'Одна схема проверяет API и даёт TS-тип.',
      ),
      addonTopic(
        'ts_zod',
        'ts_add_zod_parse',
        'Zod: безопасный safeParse()',
        'Средний',
        'todo_core/addons/zod/parse.ts',
        'safeParse() не бросает исключение, а возвращает дискриминированный union { success: true, data } | { success: false, error } — идеально для форм и API-шлюзов.',
        `export function parsePort(raw: unknown) {\n  return PortSchema.safeParse(raw);\n}`,
        'Напишите функцию `validateTask(raw: unknown)`, возвращающую результат `TaskSchema.safeParse(raw)`.',
        `// реализуйте validateTask`,
        `export function validateTask(raw: unknown) {\n  return TaskSchema.safeParse(raw);\n}`,
        [/function\s+validateTask/, /safeParse\s*\(\s*raw\s*\)/],
        'Ошибка валидации обрабатывается без try/catch.',
      ),
    ],
  },

  // ===================== SQL =====================
  {
    id: 'sql_dbt',
    langId: 'sql',
    name: 'dbt',
    tagline: 'Модели, ref() и тесты качества DWH',
    color: '#ea580c',
    softBg: 'rgba(234, 88, 12, 0.12)',
    border: 'rgba(234, 88, 12, 0.38)',
    parentId: null,
    sources: [
      { name: 'dbt Developer Docs', url: 'https://docs.getdbt.com/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'sql_dbt',
        'sql_add_dbt_stg',
        'dbt: staging-модель и чистка столбцов',
        'Средний',
        'spriq_analytics/addons/dbt/stg_attempts.sql',
        'В dbt каждая SQL-модель — это SELECT-запрос без CREATE TABLE. Слой staging переименовывает сырые столбцы, приводит типы и готовит чистый вход для бизнес-витрин.',
        `SELECT id AS attempt_id, score\nFROM attempts\nWHERE score IS NOT NULL`,
        'Выберите из `attempts` столбцы `id AS attempt_id`, `module`, `score` с фильтром `score >= 0`.',
        `-- staging-модель попыток`,
        `SELECT id AS attempt_id, module, score\nFROM attempts\nWHERE score >= 0`,
        [/SELECT/i, /AS\s+attempt_id/i, /FROM\s+attempts/i],
        'Модель staging готова к переиспользованию в витринах.',
      ),
      addonTopic(
        'sql_dbt',
        'sql_add_dbt_mart',
        'dbt: витрина метрик по модулям',
        'Продвинутый',
        'spriq_analytics/addons/dbt/mart_modules.sql',
        'Слой marts собирает финальные показатели (число попыток, средний балл, долю успешных), которые напрямую подключаются к BI-дашбордам.',
        `SELECT module, COUNT(*) AS cnt, AVG(score) AS avg_score\nFROM attempts\nGROUP BY module`,
        'Соберите витрину `module`, `COUNT(*) AS attempts_cnt`, `MAX(score) AS max_score` из `attempts` с `GROUP BY module`.',
        `-- витрина по модулям`,
        `SELECT module, COUNT(*) AS attempts_cnt, MAX(score) AS max_score\nFROM attempts\nGROUP BY module`,
        [/COUNT\s*\(\s*\*\s*\)/i, /MAX\s*\(\s*score\s*\)/i, /GROUP\s+BY\s+module/i],
        'Агрегированная витрина готова для аналитики.',
      ),
    ],
  },
  {
    id: 'sql_airflow',
    langId: 'sql',
    name: 'Airflow',
    tagline: 'Оркестрация ежедневных витрин и SLA',
    color: '#0284c7',
    softBg: 'rgba(2, 132, 199, 0.12)',
    border: 'rgba(2, 132, 199, 0.38)',
    parentId: 'sql_dbt',
    sources: [
      { name: 'Apache Airflow Docs', url: 'https://airflow.apache.org/docs/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'sql_airflow',
        'sql_add_airflow_inc',
        'Airflow: инкрементальная выборка батча',
        'Продвинутый',
        'spriq_analytics/addons/airflow/incremental_batch.sql',
        'Ежедневные DAG не пересчитывают всю историю с нуля — они выбирают только новые строки, появившиеся после последней успешной даты.',
        `SELECT id, module, score\nFROM attempts\nWHERE score >= 50\nORDER BY id DESC`,
        'Напишите SQL-выборку батча из `attempts`, где `score >= 60`, отсортированную по `score DESC`.',
        `-- инкрементальная выборка для шага DAG`,
        `SELECT id, module, score\nFROM attempts\nWHERE score >= 60\nORDER BY score DESC`,
        [/WHERE\s+score\s*>=\s*60/i, /ORDER\s+BY\s+score\s+DESC/i],
        'Батч выбирает только свежие качественные записи.',
      ),
      addonTopic(
        'sql_airflow',
        'sql_add_airflow_dq',
        'Airflow: SQL-проверка качества данных',
        'Продвинутый',
        'spriq_analytics/addons/airflow/dq_check.sql',
        'Перед обновлением витрины DAG запускает data-quality проверку: если нашлись аномалии (например, NULL или баллы > 100), пайплайн останавливается с алертом.',
        `SELECT COUNT(*) AS bad_rows\nFROM attempts\nWHERE score < 0 OR score > 100`,
        'Посчитайте `COUNT(*) AS invalid_cnt` в таблице `attempts`, где `score < 0 OR score > 100`.',
        `-- SQL data quality check`,
        `SELECT COUNT(*) AS invalid_cnt\nFROM attempts\nWHERE score < 0 OR score > 100`,
        [/COUNT\s*\(\s*\*\s*\)/i, /score\s*<\s*0/i, /score\s*>\s*100/i],
        '0 аномалий — пайплайн можно переводить к публикации.',
      ),
    ],
  },
  {
    id: 'sql_clickhouse',
    langId: 'sql',
    name: 'ClickHouse',
    tagline: 'OLAP-агрегаты и высокоскоростные воронки',
    color: '#ca8a04',
    softBg: 'rgba(202, 138, 4, 0.12)',
    border: 'rgba(202, 138, 4, 0.38)',
    parentId: null,
    sources: [
      { name: 'ClickHouse Docs', url: 'https://clickhouse.com/docs', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'sql_clickhouse',
        'sql_add_ch_agg',
        'ClickHouse: условные агрегаты воронки',
        'Продвинутый',
        'spriq_analytics/addons/clickhouse/funnel.sql',
        'Колоночные БД позволяют мгновенно считать конверсию по миллионам строк с помощью условных сумм SUM(CASE WHEN ... THEN 1 ELSE 0 END).',
        `SELECT module,\n  SUM(CASE WHEN score >= 80 THEN 1 ELSE 0 END) AS high_cnt\nFROM attempts\nGROUP BY module`,
        'Посчитайте для каждого `module` число всех записей `total` и записей с `score >= 80` через `SUM(CASE WHEN ...)`.',
        `-- условная воронка по модулям`,
        `SELECT module,\n  COUNT(*) AS total,\n  SUM(CASE WHEN score >= 80 THEN 1 ELSE 0 END) AS high_cnt\nFROM attempts\nGROUP BY module`,
        [/SUM\s*\(\s*CASE\s+WHEN/i, /GROUP\s+BY\s+module/i],
        'Метрики воронки вычислены за один проход по таблице.',
      ),
      addonTopic(
        'sql_clickhouse',
        'sql_add_ch_rank',
        'ClickHouse: рейтинг модулей по баллу',
        'Продвинутый',
        'spriq_analytics/addons/clickhouse/top_modules.sql',
        'Аналитические срезы часто ограничивают топ-N сегментов, чтобы выделить самые эффективные каналы или разделы обучения.',
        `SELECT module, ROUND(AVG(score), 1) AS avg_score\nFROM attempts\nGROUP BY module\nORDER BY avg_score DESC\nLIMIT 3`,
        'Найдите топ-3 `module` по `AVG(score)` с сортировкой по убыванию.',
        `-- топ-3 модуля`,
        `SELECT module, AVG(score) AS avg_score\nFROM attempts\nGROUP BY module\nORDER BY avg_score DESC\nLIMIT 3`,
        [/AVG\s*\(\s*score\s*\)/i, /LIMIT\s+3/i],
        'Сформирован рейтинг топ-3 модулей.',
      ),
    ],
  },
  {
    id: 'sql_bi',
    langId: 'sql',
    name: 'BI-визуализация',
    tagline: 'Витрины для дашбордов и KPI',
    color: '#9333ea',
    softBg: 'rgba(147, 51, 234, 0.12)',
    border: 'rgba(147, 51, 234, 0.38)',
    parentId: null,
    sources: [
      { name: 'Apache Superset Docs', url: 'https://superset.apache.org/docs/intro/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'sql_bi',
        'sql_add_bi_kpi',
        'BI: плоская витрина KPI-карточек',
        'Средний',
        'spriq_analytics/addons/bi/kpi_summary.sql',
        'Для верхних KPI-карточек дашборда нужен запрос, возвращающий ровно одну строку с ключевыми цифрами: всего попыток, средний, минимальный и максимальный балл.',
        `SELECT COUNT(*) AS total, MIN(score) AS min_s, MAX(score) AS max_s\nFROM attempts`,
        'Верните одну строку KPI из `attempts`: `COUNT(*) AS total`, `AVG(score) AS avg_score`, `MAX(score) AS best_score`.',
        `-- KPI summary`,
        `SELECT COUNT(*) AS total, AVG(score) AS avg_score, MAX(score) AS best_score\nFROM attempts`,
        [/COUNT\s*\(\s*\*\s*\)/i, /AVG\s*\(\s*score\s*\)/i, /MAX\s*\(\s*score\s*\)/i],
        'Готовая витрина для KPI-карточек.',
      ),
      addonTopic(
        'sql_bi',
        'sql_add_bi_buckets',
        'BI: сегментация баллов для гистограммы',
        'Средний',
        'spriq_analytics/addons/bi/score_buckets.sql',
        'Гистограмма распределения строится через CASE WHEN, который раскладывает числовой балл по понятным корзинам (low / mid / high).',
        `SELECT\n  CASE WHEN score >= 80 THEN 'high' ELSE 'base' END AS bucket,\n  COUNT(*) AS cnt\nFROM attempts\nGROUP BY bucket`,
        'Разложите `attempts` на 2 корзины (`score >= 70` → `good`, иначе `retry`) и посчитайте `COUNT(*)`.',
        `-- распределение по корзинам`,
        `SELECT\n  CASE WHEN score >= 70 THEN 'good' ELSE 'retry' END AS bucket,\n  COUNT(*) AS cnt\nFROM attempts\nGROUP BY bucket`,
        [/CASE\s+WHEN/i, /GROUP\s+BY/i],
        'Данные готовы к построению столбчатой диаграммы.',
      ),
    ],
  },

  // ===================== GO =====================
  {
    id: 'go_gin',
    langId: 'go',
    name: 'Gin',
    tagline: 'HTTP-роутер, middleware и JSON API',
    color: '#0284c7',
    softBg: 'rgba(2, 132, 199, 0.12)',
    border: 'rgba(2, 132, 199, 0.38)',
    parentId: null,
    sources: [
      { name: 'Gin Web Framework Docs', url: 'https://gin-gonic.com/docs/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'go_gin',
        'go_add_gin_route',
        'Gin: маршрутизатор и JSON-ответ',
        'Средний',
        'health_checker/addons/gin/router.go',
        'Gin ускоряет создание REST-сервисов на Go: gin.Default() подключает логгер и recovery, а c.JSON(...) сериализует ответ со статус-кодом.',
        `r := gin.Default()\nr.GET("/ping", func(c *gin.Context) {\n  c.JSON(200, gin.H{"ok": true})\n})`,
        'Зарегистрируйте маршрут `r.GET("/health", ...)` возвращающий `c.JSON(200, gin.H{"status": "up"})`.',
        `// настройте Gin router`,
        `r := gin.Default()\nr.GET("/health", func(c *gin.Context) {\n\tc.JSON(200, gin.H{"status": "up"})\n})`,
        [/gin\.Default\s*\(\s*\)/, /\.GET\s*\(\s*["']\/health["']/, /c\.JSON\s*\(\s*200/],
        'HTTP /health возвращает JSON статус сервиса.',
      ),
      addonTopic(
        'go_gin',
        'go_add_gin_mw',
        'Gin: middleware логирования',
        'Продвинутый',
        'health_checker/addons/gin/middleware.go',
        'Middleware — функция, возвращающая gin.HandlerFunc и вызывающая c.Next(). Через неё реализуют авторизацию, rate limiting и трассировку.',
        `func AuthMW() gin.HandlerFunc {\n  return func(c *gin.Context) {\n    c.Next()\n  }\n}`,
        'Напишите middleware `RequestID() gin.HandlerFunc`, выставляющий заголовок `X-Request-Id` и вызывающий `c.Next()`.',
        `// опишите middleware RequestID`,
        `func RequestID() gin.HandlerFunc {\n\treturn func(c *gin.Context) {\n\t\tc.Header("X-Request-Id", "spriq-1")\n\t\tc.Next()\n\t}\n}`,
        [/func\s+RequestID\s*\(\s*\)\s*gin\.HandlerFunc/, /c\.Next\s*\(\s*\)/],
        'Все запросы проходят сквозной middleware.',
      ),
    ],
  },
  {
    id: 'go_grpc',
    langId: 'go',
    name: 'gRPC',
    tagline: 'Protobuf-контракты и быстрый RPC',
    color: '#0d9488',
    softBg: 'rgba(13, 148, 136, 0.12)',
    border: 'rgba(13, 148, 136, 0.38)',
    parentId: 'go_gin',
    sources: [
      { name: 'gRPC Go Quickstart', url: 'https://grpc.io/docs/languages/go/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'go_grpc',
        'go_add_grpc_proto',
        'gRPC: контракт сервиса Protobuf',
        'Продвинутый',
        'health_checker/addons/grpc/orders.proto',
        'gRPC использует бинарный формат Protobuf и HTTP/2, что обеспечивает строгую типизацию между микросервисами и низкую задержку.',
        `service Health {\n  rpc Check (PingReq) returns (PingRes);\n}`,
        'Опишите `service OrderService` с методом `rpc GetOrder (OrderReq) returns (OrderRes);`.',
        `// опишите proto service`,
        `service OrderService {\n  rpc GetOrder (OrderReq) returns (OrderRes);\n}`,
        [/service\s+OrderService/, /rpc\s+GetOrder/, /returns\s*\(\s*OrderRes\s*\)/],
        'Контракт микросервисов зафиксирован в Protobuf.',
      ),
      addonTopic(
        'go_grpc',
        'go_add_grpc_handler',
        'gRPC: серверный метод с context',
        'Продвинутый',
        'health_checker/addons/grpc/server.go',
        'Каждый gRPC-хендлер в Go первым аргументом принимает context.Context — он несёт дедлайн и сигнал отмены от вызывающего сервиса.',
        `func (s *Server) Check(ctx context.Context, req *PingReq) (*PingRes, error) {\n  return &PingRes{Ok: true}, nil\n}`,
        'Реализуйте метод `GetOrder(ctx context.Context, req *OrderReq) (*OrderRes, error)` на `*Server`.',
        `// реализуйте GetOrder`,
        `func (s *Server) GetOrder(ctx context.Context, req *OrderReq) (*OrderRes, error) {\n\treturn &OrderRes{Id: req.Id}, nil\n}`,
        [/context\.Context/, /GetOrder\s*\(/, /return\s+&OrderRes/],
        'gRPC-метод уважает контекст и возвращает типизированный ответ.',
      ),
    ],
  },
  {
    id: 'go_pg',
    langId: 'go',
    name: 'PostgreSQL',
    tagline: 'Пул pgx и транзакционные запросы',
    color: '#4f46e5',
    softBg: 'rgba(79, 70, 229, 0.12)',
    border: 'rgba(79, 70, 229, 0.38)',
    parentId: null,
    sources: [
      { name: 'pgx Driver Docs', url: 'https://pkg.go.dev/github.com/jackc/pgx/v5', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'go_pg',
        'go_add_pg_query',
        'PostgreSQL: параметризованный запрос pgx',
        'Средний',
        'health_checker/addons/postgres/repo.go',
        'В PostgreSQL всегда передавайте параметры через $1, $2 — это защищает сервис от SQL-инъекций и позволяет БД кешировать план выполнения.',
        `row := pool.QueryRow(ctx, "SELECT status FROM checks WHERE id=$1", id)`,
        'Напишите запрос через `pool.QueryRow(ctx, "SELECT name FROM services WHERE id=$1", id)`.',
        `// безопасный SELECT через pgx`,
        `row := pool.QueryRow(ctx, "SELECT name FROM services WHERE id=$1", id)\nvar name string\nerr := row.Scan(&name)`,
        [/pool\.QueryRow/, /\$1/, /\.Scan\s*\(/],
        'Запрос параметризован и защищён от инъекций.',
      ),
      addonTopic(
        'go_pg',
        'go_add_pg_tx',
        'PostgreSQL: транзакция Begin / Commit',
        'Продвинутый',
        'health_checker/addons/postgres/tx.go',
        'defer tx.Rollback(ctx) гарантирует откат транзакции при любой ошибке до Commit — стандарт надёжной работы с деньгами и квотами.',
        `tx, err := pool.Begin(ctx)\ndefer tx.Rollback(ctx)\nerr = tx.Commit(ctx)`,
        'Откройте транзакцию `pool.Begin(ctx)`, добавьте `defer tx.Rollback(ctx)` и завершите `tx.Commit(ctx)`.',
        `// оформите транзакцию`,
        `tx, err := pool.Begin(ctx)\nif err != nil {\n\treturn err\n}\ndefer tx.Rollback(ctx)\nreturn tx.Commit(ctx)`,
        [/pool\.Begin\s*\(\s*ctx\s*\)/, /defer\s+tx\.Rollback/, /tx\.Commit/],
        'Транзакция атомарна и безопасно откатывается.',
      ),
    ],
  },
  {
    id: 'go_docker',
    langId: 'go',
    name: 'Docker',
    tagline: 'Multi-stage сборка и контейнеризация',
    color: '#2563eb',
    softBg: 'rgba(37, 99, 235, 0.12)',
    border: 'rgba(37, 99, 235, 0.38)',
    parentId: null,
    sources: [
      { name: 'Docker Docs', url: 'https://docs.docker.com/guides/golang/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'go_docker',
        'go_add_docker_build',
        'Docker: multi-stage Dockerfile для Go',
        'Средний',
        'health_checker/addons/docker/Dockerfile',
        'Двухэтапная сборка компилирует статический бинарник в образе golang, а затем копирует его в крошечный alpine/scratch образ (~15 МБ вместо 800 МБ).',
        `FROM golang:1.22 AS builder\nWORKDIR /app\nCOPY . .\nRUN go build -o server .\nFROM alpine:3.20\nCOPY --from=builder /app/server /server`,
        'Напишите multi-stage Dockerfile: этап `FROM golang:1.22 AS builder` с `go build`, затем `FROM alpine` с `COPY --from=builder`.',
        `# multi-stage Dockerfile`,
        `FROM golang:1.22 AS builder\nWORKDIR /app\nCOPY . .\nRUN go build -o app .\nFROM alpine:3.20\nCOPY --from=builder /app/app /app\nCMD ["/app"]`,
        [/FROM\s+golang/i, /go\s+build/i, /COPY\s+--from=builder/i],
        'Образ минимален и не содержит компилятор в продакшене.',
      ),
      addonTopic(
        'go_docker',
        'go_add_docker_health',
        'Docker: HEALTHCHECK и не-root пользователь',
        'Продвинутый',
        'health_checker/addons/docker/Dockerfile.prod',
        'В продакшене контейнер не должен работать от root. Директива USER снижает риски безопасности, а HEALTHCHECK помогает оркестратору перезапускать зависшие поды.',
        `USER appuser\nHEALTHCHECK CMD wget -qO- http://localhost:8080/health || exit 1`,
        'Добавьте `USER appuser` и `HEALTHCHECK CMD ... /health` в конфиг образа.',
        `# security & healthcheck`,
        `USER appuser\nEXPOSE 8080\nHEALTHCHECK CMD wget -qO- http://localhost:8080/health || exit 1`,
        [/USER\s+appuser/, /HEALTHCHECK/],
        'Контейнер изолирован и сообщает о готовности.',
      ),
    ],
  },

  // ===================== RUST =====================
  {
    id: 'rust_tokio',
    langId: 'rust',
    name: 'Tokio',
    tagline: 'Асинхронный runtime и задачи',
    color: '#ea580c',
    softBg: 'rgba(234, 88, 12, 0.12)',
    border: 'rgba(234, 88, 12, 0.38)',
    parentId: null,
    sources: [
      { name: 'Tokio Tutorial', url: 'https://tokio.rs/tokio/tutorial', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'rust_tokio',
        'rust_add_tokio_main',
        'Tokio: #[tokio::main] и spawn',
        'Продвинутый',
        'note_analyzer/addons/tokio/main.rs',
        'В Rust нет встроенного async-рантайма — Tokio планирует тысячи лёгких задач поверх пула потоков через tokio::spawn.',
        `#[tokio::main]\nasync fn main() {\n  let h = tokio::spawn(async { 42 });\n  println!("{:?}", h.await);\n}`,
        'Опишите `#[tokio::main] async fn main()` с вызовом `tokio::spawn(async { ... }).await`.',
        `// асинхронный запуск задачи`,
        `#[tokio::main]\nasync fn main() {\n    let handle = tokio::spawn(async { "indexed" });\n    let _ = handle.await;\n}`,
        [/#\[tokio::main\]/, /tokio::spawn/, /\.await/],
        'Асинхронная задача запускается неблокирующим пулом.',
      ),
      addonTopic(
        'rust_tokio',
        'rust_add_tokio_mpsc',
        'Tokio: асинхронный канал mpsc',
        'Продвинутый',
        'note_analyzer/addons/tokio/channel.rs',
        'tokio::sync::mpsc позволяет безопасно передавать события от продюсеров к воркеру без мьютексов и гонок данных.',
        `let (tx, mut rx) = tokio::sync::mpsc::channel(32);\ntx.send("event").await.unwrap();`,
        'Создайте канал `mpsc::channel(16)`, отправьте значение через `tx.send(...)` и примите `rx.recv().await`.',
        `use tokio::sync::mpsc;\n`,
        `use tokio::sync::mpsc;\n\nasync fn run_pipe() {\n    let (tx, mut rx) = mpsc::channel(16);\n    let _ = tx.send("metric").await;\n    let _ = rx.recv().await;\n}`,
        [/mpsc::channel/, /\.send\s*\(/, /\.recv\s*\(\s*\)\.await/],
        'Потоковая очередь задач работает без блокировок.',
      ),
    ],
  },
  {
    id: 'rust_axum',
    langId: 'rust',
    name: 'Axum',
    tagline: 'Типобезопасные HTTP-хендлеры',
    color: '#9333ea',
    softBg: 'rgba(147, 51, 234, 0.12)',
    border: 'rgba(147, 51, 234, 0.38)',
    parentId: 'rust_tokio',
    sources: [
      { name: 'Axum Docs', url: 'https://docs.rs/axum/latest/axum/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'rust_axum',
        'rust_add_axum_router',
        'Axum: Router и route()',
        'Продвинутый',
        'note_analyzer/addons/axum/router.rs',
        'Axum опирается на экосистему Tokio/Tower: каждый обработчик — обычная async fn, а аргументы автоматически извлекаются из HTTP-запроса.',
        `let app = Router::new().route("/health", get(health));`,
        'Соберите `Router::new().route("/search", get(search_handler))` с `async fn search_handler()`.',
        `use axum::{routing::get, Router};\n`,
        `use axum::{routing::get, Router};\n\nasync fn search_handler() -> &'static str { "ok" }\n\npub fn app() -> Router {\n    Router::new().route("/search", get(search_handler))\n}`,
        [/Router::new\s*\(\s*\)/, /\.route\s*\(\s*["']\/search["']/, /async\s+fn\s+search_handler/],
        'Маршрут поиска зарегистрирован на Axum.',
      ),
      addonTopic(
        'rust_axum',
        'rust_add_axum_json',
        'Axum: экстрактор Json<T>',
        'Продвинутый',
        'note_analyzer/addons/axum/handlers.rs',
        'Оборачивая параметр в Json(payload): Json<MyStruct>, вы автоматически парсите тело запроса и возвращаете 400/422 при ошибке формата.',
        `async fn create(Json(req): Json<NoteReq>) -> Json<NoteRes> { todo!() }`,
        'Напишите хендлер `create_note(Json(payload): Json<Note>) -> Json<Note>`.',
        `use axum::Json;\n`,
        `use axum::Json;\n\nasync fn create_note(Json(payload): Json<Note>) -> Json<Note> {\n    Json(payload)\n}`,
        [/Json\s*\(\s*payload\s*\)/, /->\s*Json\s*</],
        'Типобезопасный JSON-эндпоинт готов.',
      ),
    ],
  },
  {
    id: 'rust_serde',
    langId: 'rust',
    name: 'Serde',
    tagline: 'Сериализация JSON/TOML без накладных расходов',
    color: '#0d9488',
    softBg: 'rgba(13, 148, 136, 0.12)',
    border: 'rgba(13, 148, 136, 0.38)',
    parentId: null,
    sources: [
      { name: 'Serde Official Docs', url: 'https://serde.rs/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'rust_serde',
        'rust_add_serde_derive',
        'Serde: #[derive(Serialize, Deserialize)]',
        'Средний',
        'note_analyzer/addons/serde/models.rs',
        'Процедурный макрос derive генерирует максимально быстрый код преобразования структур в JSON/YAML/TOML на этапе компиляции без рефлексии.',
        `#[derive(Serialize, Deserialize)]\nstruct Config {\n  port: u16,\n}`,
        'Опишите структуру `NoteDoc` с `#[derive(Serialize, Deserialize)]` и полями `id: u64`, `title: String`.',
        `use serde::{Deserialize, Serialize};\n`,
        `use serde::{Deserialize, Serialize};\n\n#[derive(Serialize, Deserialize)]\npub struct NoteDoc {\n    pub id: u64,\n    pub title: String,\n}`,
        [/#\[derive\s*\(\s*Serialize\s*,\s*Deserialize/, /struct\s+NoteDoc/],
        'Структура автоматически сериализуется в любой формат.',
      ),
      addonTopic(
        'rust_serde',
        'rust_add_serde_json',
        'Serde: serde_json::to_string и from_str',
        'Средний',
        'note_analyzer/addons/serde/codec.rs',
        'serde_json превращает структуру в JSON-строку и обратно, возвращая Result, который безопасно обрабатывает битый ввод.',
        `let text = serde_json::to_string(&cfg)?;`,
        'Напишите функцию `encode_note(doc: &NoteDoc) -> Result<String, serde_json::Error>` через `serde_json::to_string`.',
        `// реализуйте encode_note`,
        `pub fn encode_note(doc: &NoteDoc) -> Result<String, serde_json::Error> {\n    serde_json::to_string(doc)\n}`,
        [/serde_json::to_string/, /Result\s*</],
        'Экспорт заметки в JSON безопасен.',
      ),
    ],
  },
  {
    id: 'rust_sqlx',
    langId: 'rust',
    name: 'SQLx',
    tagline: 'Асинхронный SQL с проверкой запросов',
    color: '#2563eb',
    softBg: 'rgba(37, 99, 235, 0.12)',
    border: 'rgba(37, 99, 235, 0.38)',
    parentId: null,
    sources: [
      { name: 'SQLx GitHub & Docs', url: 'https://docs.rs/sqlx/latest/sqlx/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'rust_sqlx',
        'rust_add_sqlx_fetch',
        'SQLx: sqlx::query и bind()',
        'Продвинутый',
        'note_analyzer/addons/sqlx/store.rs',
        'SQLx — это чистый асинхронный SQL без тяжёлой ORM: параметры привязываются через .bind(...), а результат читается в строгие структуры.',
        `sqlx::query("INSERT INTO events(kind) VALUES ($1)").bind(kind).execute(pool).await?;`,
        'Выполните параметризованный запрос `sqlx::query("INSERT INTO events(name) VALUES ($1)").bind(name).execute(pool).await`.',
        `// запишите событие через SQLx`,
        `async fn save_event(pool: &sqlx::PgPool, name: &str) -> Result<(), sqlx::Error> {\n    sqlx::query("INSERT INTO events(name) VALUES ($1)")\n        .bind(name)\n        .execute(pool)\n        .await?;\n    Ok(())\n}`,
        [/sqlx::query/, /\.bind\s*\(\s*name\s*\)/, /\.execute\s*\(\s*pool\s*\)/],
        'Асинхронная запись события в БД защищена от инъекций.',
      ),
      addonTopic(
        'rust_sqlx',
        'rust_add_sqlx_row',
        'SQLx: FromRow и fetch_all()',
        'Продвинутый',
        'note_analyzer/addons/sqlx/models.rs',
        'Макрос #[derive(sqlx::FromRow)] позволяет сразу загружать строки таблицы в доменную структуру через query_as::<_, T>().fetch_all().',
        `#[derive(sqlx::FromRow)]\nstruct EventRow { id: i64 }`,
        'Объявите `#[derive(sqlx::FromRow)] struct EventRow` с полями `id: i64` и `name: String`.',
        `// опишите EventRow`,
        `#[derive(sqlx::FromRow)]\npub struct EventRow {\n    pub id: i64,\n    pub name: String,\n}`,
        [/sqlx::FromRow/, /struct\s+EventRow/, /id\s*:\s*i64/],
        'Модель готова к типизированным SELECT.',
      ),
    ],
  },

  // ===================== C++ =====================
  {
    id: 'cpp_cmake',
    langId: 'cpp',
    name: 'CMake',
    tagline: 'Modern target-based сборка проектов',
    color: '#2563eb',
    softBg: 'rgba(37, 99, 235, 0.12)',
    border: 'rgba(37, 99, 235, 0.38)',
    parentId: null,
    sources: [
      { name: 'CMake Official Tutorial', url: 'https://cmake.org/cmake/help/latest/guide/tutorial/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'cpp_cmake',
        'cpp_add_cmake_target',
        'CMake: add_executable и стандарт C++20',
        'Средний',
        'leaderboard_cpp/addons/cmake/CMakeLists.txt',
        'Современный CMake строится вокруг целей (targets), а не глобальных флагов: target_compile_features задаёт стандарт C++ точечно для каждого бинарника.',
        `cmake_minimum_required(VERSION 3.20)\nproject(app)\nadd_executable(app main.cpp)\ntarget_compile_features(app PRIVATE cxx_std_20)`,
        'Опишите `add_executable(leaderboard main.cpp)` и включите `cxx_std_20` через `target_compile_features`.',
        `cmake_minimum_required(VERSION 3.20)\nproject(leaderboard)\n`,
        `cmake_minimum_required(VERSION 3.20)\nproject(leaderboard)\nadd_executable(leaderboard main.cpp)\ntarget_compile_features(leaderboard PRIVATE cxx_std_20)`,
        [/add_executable\s*\(\s*leaderboard/, /target_compile_features/, /cxx_std_20/],
        'Сборка настроена на современный C++20.',
      ),
      addonTopic(
        'cpp_cmake',
        'cpp_add_cmake_lib',
        'CMake: модульная библиотека и link',
        'Средний',
        'leaderboard_cpp/addons/cmake/lib.cmake',
        'Выделение ядра в add_library позволяет переиспользовать код между основным приложением и тестами без повторной компиляции.',
        `add_library(core STATIC core.cpp)\ntarget_link_libraries(app PRIVATE core)`,
        'Создайте `add_library(engine STATIC engine.cpp)` и прилинкуйте её к `leaderboard` через `target_link_libraries`.',
        `# выделите библиотеку engine`,
        `add_library(engine STATIC engine.cpp)\ntarget_link_libraries(leaderboard PRIVATE engine)`,
        [/add_library\s*\(\s*engine/, /target_link_libraries\s*\(\s*leaderboard/],
        'Ядро отделено от точки входа.',
      ),
    ],
  },
  {
    id: 'cpp_asio',
    langId: 'cpp',
    name: 'Boost.Asio',
    tagline: 'Асинхронная сеть и event loop',
    color: '#0d9488',
    softBg: 'rgba(13, 148, 136, 0.12)',
    border: 'rgba(13, 148, 136, 0.38)',
    parentId: 'cpp_cmake',
    sources: [
      { name: 'Boost.Asio Docs', url: 'https://www.boost.org/doc/libs/release/doc/html/boost_asio.html', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'cpp_asio',
        'cpp_add_asio_io',
        'Boost.Asio: io_context и таймер',
        'Продвинутый',
        'leaderboard_cpp/addons/asio/timer.cpp',
        'boost::asio::io_context — сердце цикла событий: асинхронные операции (таймеры, сокеты) регистрируют коллбэки и запускаются без блокировки потока.',
        `boost::asio::io_context io;\nboost::asio::steady_timer t(io, std::chrono::seconds(1));\nt.async_wait([](auto){});\nio.run();`,
        'Создайте `io_context io`, `steady_timer` и запустите `async_wait` с `io.run()`.',
        `#include <boost/asio.hpp>\n`,
        `#include <boost/asio.hpp>\n#include <chrono>\n\nint run_timer() {\n    boost::asio::io_context io;\n    boost::asio::steady_timer t(io, std::chrono::seconds(1));\n    t.async_wait([](const boost::system::error_code&) {});\n    io.run();\n    return 0;\n}`,
        [/io_context/, /steady_timer/, /async_wait/, /io\.run/],
        'Асинхронный цикл событий запущен.',
      ),
      addonTopic(
        'cpp_asio',
        'cpp_add_asio_tcp',
        'Boost.Asio: TCP acceptor на порту',
        'Продвинутый',
        'leaderboard_cpp/addons/asio/server.cpp',
        'tcp::acceptor принимает входящие соединения на заданном порту, чтобы передавать их в неблокирующие сессии.',
        `boost::asio::ip::tcp::acceptor acc(io, {boost::asio::ip::tcp::v4(), 9000});`,
        'Объявите `tcp::acceptor` на `tcp::v4()` и порту `8085`.',
        `// создайте TCP acceptor`,
        `boost::asio::ip::tcp::acceptor acceptor(io, {boost::asio::ip::tcp::v4(), 8085});`,
        [/tcp::acceptor/, /8085/],
        'Сервер слушает входящие TCP-подключения.',
      ),
    ],
  },
  {
    id: 'cpp_gtest',
    langId: 'cpp',
    name: 'GoogleTest',
    tagline: 'Юнит-тесты и проверка инвариантов',
    color: '#16a34a',
    softBg: 'rgba(22, 163, 74, 0.12)',
    border: 'rgba(22, 163, 74, 0.38)',
    parentId: null,
    sources: [
      { name: 'GoogleTest Primer', url: 'https://google.github.io/googletest/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'cpp_gtest',
        'cpp_add_gtest_case',
        'GoogleTest: TEST() и EXPECT_EQ',
        'Средний',
        'leaderboard_cpp/addons/gtest/score_test.cpp',
        'Макрос TEST(Suite, Name) изолирует каждый сценарий. EXPECT_EQ проверяет значение и продолжает тест, а ASSERT_EQ останавливает при критическом сбое.',
        `#include <gtest/gtest.h>\nTEST(MathSuite, Adds) {\n  EXPECT_EQ(2 + 2, 4);\n}`,
        'Напишите `TEST(Leaderboard, TopScore)` с проверкой `EXPECT_EQ(score, 100)`.',
        `#include <gtest/gtest.h>\n`,
        `#include <gtest/gtest.h>\n\nTEST(Leaderboard, TopScore) {\n    int score = 100;\n    EXPECT_EQ(score, 100);\n}`,
        [/TEST\s*\(\s*Leaderboard/, /EXPECT_EQ/],
        'Тест проверяет инвариант рейтинга.',
      ),
      addonTopic(
        'cpp_gtest',
        'cpp_add_gtest_float',
        'GoogleTest: EXPECT_NEAR для физики',
        'Средний',
        'leaderboard_cpp/addons/gtest/physics_test.cpp',
        'Числа с плавающей точкой нельзя сравнивать точным ==. EXPECT_NEAR проверяет результат с заданным допуском epsilon.',
        `EXPECT_NEAR(velocity, 9.81, 0.01);`,
        'Проверьте приближённое равенство `energy` к `1.0` с допуском `1e-3` через `EXPECT_NEAR`.',
        `// проверка сохранения энергии`,
        `TEST(Physics, Energy) {\n    double energy = 1.0002;\n    EXPECT_NEAR(energy, 1.0, 1e-3);\n}`,
        [/EXPECT_NEAR\s*\(/, /1e-3|0\.001/],
        'Численный тест устойчив к ошибкам округления.',
      ),
    ],
  },
  {
    id: 'cpp_opengl',
    langId: 'cpp',
    name: 'OpenGL',
    tagline: 'Шейдеры, буферы и рендер-цикл',
    color: '#e11d48',
    softBg: 'rgba(225, 29, 72, 0.12)',
    border: 'rgba(225, 29, 72, 0.38)',
    parentId: null,
    sources: [
      { name: 'LearnOpenGL', url: 'https://learnopengl.com/', kind: 'Учебник' },
    ],
    topics: [
      addonTopic(
        'cpp_opengl',
        'cpp_add_gl_vbo',
        'OpenGL: создание VBO и массива вершин',
        'Продвинутый',
        'leaderboard_cpp/addons/opengl/mesh.cpp',
        'Вершины отправляются на видеокарту батчем через VBO (Vertex Buffer Object) — это в тысячи раз быстрее попиксельной отрисовки на CPU.',
        `unsigned int vbo = 0;\nglGenBuffers(1, &vbo);\nglBindBuffer(GL_ARRAY_BUFFER, vbo);`,
        'Объявите `unsigned int vbo`, вызовите `glGenBuffers(1, &vbo)` и `glBindBuffer(GL_ARRAY_BUFFER, vbo)`.',
        `// настройка буфера вершин`,
        `unsigned int vbo = 0;\nglGenBuffers(1, &vbo);\nglBindBuffer(GL_ARRAY_BUFFER, vbo);`,
        [/glGenBuffers/, /glBindBuffer\s*\(\s*GL_ARRAY_BUFFER/],
        'Буфер вершин готов к загрузке геометрии на GPU.',
      ),
      addonTopic(
        'cpp_opengl',
        'cpp_add_gl_shader',
        'OpenGL: базовый фрагментный шейдер GLSL',
        'Продвинутый',
        'leaderboard_cpp/addons/opengl/shader.glsl',
        'Фрагментный шейдер выполняется параллельно для каждого пикселя и задаёт итоговый цвет поверхности через выходной vec4.',
        `#version 330 core\nout vec4 FragColor;\nvoid main() { FragColor = vec4(0.1, 0.6, 0.9, 1.0); }`,
        'Напишите GLSL-шейдер `#version 330 core` с `out vec4 FragColor;` внутри `void main()`.',
        `// фрагментный шейдер`,
        `#version 330 core\nout vec4 FragColor;\nvoid main() {\n    FragColor = vec4(0.2, 0.7, 0.6, 1.0);\n}`,
        [/#version\s+330/, /out\s+vec4\s+FragColor/, /void\s+main\s*\(/],
        'Шейдер окрашивает пиксели сцены на видеокарте.',
      ),
    ],
  },

  // ===================== JAVA =====================
  {
    id: 'java_spring',
    langId: 'java',
    name: 'Spring Boot',
    tagline: 'REST-контроллеры, DI и автоконфигурация',
    color: '#16a34a',
    softBg: 'rgba(22, 163, 74, 0.12)',
    border: 'rgba(22, 163, 74, 0.38)',
    parentId: null,
    sources: [
      { name: 'Spring Boot Docs', url: 'https://docs.spring.io/spring-boot/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'java_spring',
        'java_add_spring_rest',
        'Spring Boot: @RestController и @GetMapping',
        'Средний',
        'edu_service/addons/spring/CourseController.java',
        '@RestController объединяет контроллер и сериализацию в JSON через Jackson. Аннотации @RequestMapping и @GetMapping связывают URL с Java-методами.',
        `@RestController\n@RequestMapping("/api/health")\npublic class HealthController {\n  @GetMapping public String ok() { return "ok"; }\n}`,
        'Создайте `@RestController` класс `CourseController` с `@GetMapping("/courses") public List<String> list()`.',
        `// опишите CourseController`,
        `@RestController\npublic class CourseController {\n    @GetMapping("/courses")\n    public List<String> list() {\n        return List.of("Java", "Spring");\n    }\n}`,
        [/@RestController/, /class\s+CourseController/, /@GetMapping/],
        'REST-контроллер курсов готов к работе.',
      ),
      addonTopic(
        'java_spring',
        'java_add_spring_service',
        'Spring Boot: @Service и внедрение через конструктор',
        'Продвинутый',
        'edu_service/addons/spring/CourseService.java',
        'Инъекция зависимостей через final-поле и конструктор делает зависимости явными и упрощает создание unit-тестов без поднятия контекста Spring.',
        `@Service\npublic class CourseService {\n  public String status() { return "active"; }\n}`,
        'Объявите `@Service public class EnrollmentService` с методом `enroll(String user)`.',
        `// опишите EnrollmentService`,
        `@Service\npublic class EnrollmentService {\n    public String enroll(String user) {\n        return "enrolled:" + user;\n    }\n}`,
        [/@Service/, /class\s+EnrollmentService/, /enroll\s*\(\s*String\s+user\s*\)/],
        'Бизнес-логика зачисления изолирована в сервисе.',
      ),
    ],
  },
  {
    id: 'java_hibernate',
    langId: 'java',
    name: 'Hibernate',
    tagline: 'JPA-сущности, связи и транзакции',
    color: '#ca8a04',
    softBg: 'rgba(202, 138, 4, 0.12)',
    border: 'rgba(202, 138, 4, 0.38)',
    parentId: 'java_spring',
    sources: [
      { name: 'Hibernate ORM Docs', url: 'https://hibernate.org/orm/documentation/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'java_hibernate',
        'java_add_hib_entity',
        'Hibernate: @Entity и @Id',
        'Продвинутый',
        'edu_service/addons/hibernate/BookingEntity.java',
        'Аннотация @Entity связывает Java-класс с таблицей БД, а @Id и @GeneratedValue управляют первичным ключом.',
        `@Entity\npublic class UserEntity {\n  @Id\n  private Long id;\n}`,
        'Опишите `@Entity public class BookingEntity` с `@Id private Long id;` и `private String resource;`.',
        `// опишите JPA-сущность`,
        `@Entity\npublic class BookingEntity {\n    @Id\n    private Long id;\n    private String resource;\n}`,
        [/@Entity/, /class\s+BookingEntity/, /@Id/],
        'Сущность бронирования привязана к таблице БД.',
      ),
      addonTopic(
        'java_hibernate',
        'java_add_hib_tx',
        'Hibernate: @Transactional сервис',
        'Продвинутый',
        'edu_service/addons/hibernate/BookingTxService.java',
        '@Transactional автоматически открывает транзакцию перед методом, коммитит при успехе и откатывает все изменения при RuntimeException.',
        `@Transactional\npublic void reserve(Long id) { }`,
        'Пометьте метод `public void confirm(Long id)` аннотацией `@Transactional`.',
        `// добавьте транзакционный метод`,
        `@Transactional\npublic void confirm(Long id) {\n    if (id == null) throw new IllegalArgumentException();\n}`,
        [/@Transactional/, /public\s+void\s+confirm\s*\(\s*Long\s+id\s*\)/],
        'Операция подтверждения выполняется атомарно.',
      ),
    ],
  },
  {
    id: 'java_kafka',
    langId: 'java',
    name: 'Kafka',
    tagline: 'Топики событий и консьюмеры',
    color: '#7c3aed',
    softBg: 'rgba(124, 58, 237, 0.12)',
    border: 'rgba(124, 58, 237, 0.38)',
    parentId: null,
    sources: [
      { name: 'Apache Kafka Docs', url: 'https://kafka.apache.org/documentation/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'java_kafka',
        'java_add_kafka_listen',
        'Kafka: @KafkaListener консьюмер',
        'Продвинутый',
        'edu_service/addons/kafka/OrderConsumer.java',
        '@KafkaListener подписывает метод на топик сообщений, распределяя партиции между всеми экземплярами сервиса внутри consumer group.',
        `@KafkaListener(topics = "payments", groupId = "billing")\npublic void onPayment(String payload) {}`,
        'Напишите слушатель `@KafkaListener(topics = "orders", groupId = "audit")` с методом `onOrder(String msg)`.',
        `// создайте consumer Kafka`,
        `@KafkaListener(topics = "orders", groupId = "audit")\npublic void onOrder(String msg) {\n    System.out.println(msg);\n}`,
        [/@KafkaListener/, /topics\s*=\s*"orders"/, /onOrder\s*\(\s*String/],
        'Сервис асинхронно читает события заказов.',
      ),
      addonTopic(
        'java_kafka',
        'java_add_kafka_send',
        'Kafka: KafkaTemplate публикация',
        'Продвинутый',
        'edu_service/addons/kafka/OrderProducer.java',
        'KafkaTemplate.send(topic, key, payload) публикует сообщение в нужную партицию по ключу — это сохраняет порядок событий одного клиента.',
        `kafkaTemplate.send("payments", orderId, json);`,
        'Напишите метод `publish(String key, String event)`, вызывающий `kafkaTemplate.send("orders", key, event)`.',
        `// отправьте событие в топик`,
        `public void publish(String key, String event) {\n    kafkaTemplate.send("orders", key, event);\n}`,
        [/kafkaTemplate\.send\s*\(\s*"orders"/],
        'Событие публикуется с ключом партиционирования.',
      ),
    ],
  },
  {
    id: 'java_junit',
    langId: 'java',
    name: 'JUnit 5',
    tagline: 'Автотесты, Assertions и качество',
    color: '#dc2626',
    softBg: 'rgba(220, 38, 38, 0.12)',
    border: 'rgba(220, 38, 38, 0.38)',
    parentId: null,
    sources: [
      { name: 'JUnit 5 User Guide', url: 'https://junit.org/junit5/docs/current/user-guide/', kind: 'Официальная' },
    ],
    topics: [
      addonTopic(
        'java_junit',
        'java_add_junit_test',
        'JUnit 5: @Test и assertEquals',
        'Средний',
        'edu_service/addons/junit/CourseTest.java',
        'В JUnit 5 тестовые методы помечаются @Test и не обязаны быть public. Assertions.assertEquals чётко показывает ожидаемое и фактическое значение.',
        `@Test\nvoid addsCorrectly() {\n  assertEquals(4, 2 + 2);\n}`,
        'Напишите `@Test void calculatesTotal()` с проверкой `assertEquals(150, 100 + 50)`.',
        `// создайте JUnit 5 тест`,
        `@Test\nvoid calculatesTotal() {\n    assertEquals(150, 100 + 50);\n}`,
        [/@Test/, /void\s+calculatesTotal/, /assertEquals\s*\(/],
        'Модульный тест подтверждает расчёт суммы.',
      ),
      addonTopic(
        'java_junit',
        'java_add_junit_throws',
        'JUnit 5: assertThrows для ошибок',
        'Средний',
        'edu_service/addons/junit/ValidationTest.java',
        'Хорошие тесты проверяют не только happy path, но и отказ при некорректных данных через assertThrows(Exception.class, () -> ...).',
        `assertThrows(IllegalArgumentException.class, () -> parse(-1));`,
        'Проверьте выброс `IllegalArgumentException.class` через `assertThrows(...)`.',
        `// проверьте негативный сценарий`,
        `@Test\nvoid rejectsNull() {\n    assertThrows(IllegalArgumentException.class, () -> {\n        throw new IllegalArgumentException();\n    });\n}`,
        [/assertThrows\s*\(\s*IllegalArgumentException\.class/],
        'Ошибочные сценарии защищены автотестом.',
      ),
    ],
  },
];

// Подключаем расширенные практические главы (+4 к каждому из 30 дополнений → по 6 глав на стек)
for (const addon of LANG_ADDONS) {
  const extras = EXTRA_ADDON_TOPICS[addon.id];
  if (extras && extras.length > 0) {
    addon.topics = [...addon.topics, ...extras];
  }
}

export function getAddonsForLanguage(langId: ProgLangId): LangAddon[] {
  return LANG_ADDONS.filter((a) => a.langId === langId);
}

export function getAddonById(addonId: string): LangAddon | null {
  return LANG_ADDONS.find((a) => a.id === addonId) ?? null;
}

const scopedAddonKey = (learnerScope: string) => 'spriq_lang_addons_v2:' + encodeURIComponent(learnerScope);
export function getAllSelectedAddonsMap(learnerScope = 'guest'): Record<string, string[]> {
  try {
    const raw = window.localStorage.getItem(scopedAddonKey(learnerScope))
      ?? (learnerScope === 'guest' ? window.localStorage.getItem(ADDONS_STORAGE_KEY) : null);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([lang, ids]) => ['python','sql','typescript','go','rust','cpp','java'].includes(lang) && Array.isArray(ids)).map(([lang, ids]) => [lang, [...new Set((ids as unknown[]).filter((id): id is string => typeof id === 'string'))].filter(id => getAddonsForLanguage(lang as ProgLangId).some(addon=>addon.id===id))]));
  } catch {
    return {};
  }
}

export function getSelectedAddonIds(langId: ProgLangId, learnerScope = 'guest'): string[] {
  const map = getAllSelectedAddonsMap(learnerScope);
  return Array.isArray(map[langId]) ? map[langId] : [];
}

function saveSelectedAddonIds(langId: ProgLangId, ids: string[], learnerScope: string): void {
  const map = getAllSelectedAddonsMap(learnerScope);
  map[langId] = Array.from(new Set(ids));
  const key=scopedAddonKey(learnerScope),existing=window.localStorage.getItem(key);
  if(existing!==null){try{const old=JSON.parse(existing);if(!old||typeof old!=='object'||Array.isArray(old))throw Error();}catch{throw new Error('Существующие ветки дополнений повреждены. Исходная копия сохранена.');}}
  window.localStorage.setItem(key, JSON.stringify(map));
}

/**
 * Переключает дополнение с сохранением целостности дерева:
 * - при включении автоматически включаются все родители;
 * - при выключении автоматически выключаются все дочерние ветки.
 */
export function toggleAddonId(langId: ProgLangId, addonId: string, learnerScope = 'guest'): string[] {
  const langAddons = getAddonsForLanguage(langId);
  const byId = new Map(langAddons.map((a) => [a.id, a]));
  const current = new Set(getSelectedAddonIds(langId, learnerScope));
  if (!byId.has(addonId)) return [...current];

  if (current.has(addonId)) {
    const queue = [addonId];
    while (queue.length > 0) {
      const id = queue.shift()!;
      current.delete(id);
      for (const item of langAddons) {
        if (item.parentId === id && current.has(item.id)) {
          queue.push(item.id);
        }
      }
    }
  } else {
    let cursor: string | null = addonId;
    while (cursor) {
      current.add(cursor);
      cursor = byId.get(cursor)?.parentId ?? null;
    }
  }

  // Сохраняем детерминированный порядок обхода дерева
  const ordered = langAddons.filter((a) => current.has(a.id)).map((a) => a.id);
  saveSelectedAddonIds(langId, ordered, learnerScope);
  return ordered;
}

export interface MergedLanguageResult {
  mergedLanguage: ProgLanguage;
  selectedAddons: LangAddon[];
  addonByTopicId: Record<string, LangAddon>;
}

export function mergeLanguageWithAddons(
  baseLang: ProgLanguage,
  selectedAddonIds: string[],
  activePetProject?: PetProjectOption | null,
): MergedLanguageResult {
  const langAddons = getAddonsForLanguage(baseLang.id);
  const selectedSet = new Set(selectedAddonIds);
  const selectedAddons = langAddons.filter((a) => selectedSet.has(a.id));

  const addonTopics: ProgTopic[] = [];
  const addonByTopicId: Record<string, LangAddon> = {};
  for (const addon of selectedAddons) {
    for (const t of addon.topics) {
      addonTopics.push(t);
      addonByTopicId[t.id] = addon;
    }
  }

  const mergedLanguage: ProgLanguage = {
    ...baseLang,
    capstoneTitle: activePetProject
      ? `Пет-проект: ${activePetProject.title}`
      : baseLang.capstoneTitle,
    petProject: activePetProject
      ? {
          title: activePetProject.title,
          summary: activePetProject.summary,
          features: activePetProject.features,
          outcome: activePetProject.outcome,
        }
      : baseLang.petProject,
    topics: [...baseLang.topics, ...addonTopics],
  };

  return { mergedLanguage, selectedAddons, addonByTopicId };
}
