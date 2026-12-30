import type { ProgTopic } from './programmingCurriculum';

function exTopic(
  addonId: string,
  suffix: string,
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
  hintQuestion: string,
): ProgTopic {
  return {
    id: `${addonId}_ex_${suffix}`,
    title,
    level,
    theory,
    example,
    taskPrompt,
    starterCode,
    solutionCode,
    requiredPatterns,
    expectedSummary,
    hintNotes: [hintQuestion],
    addonId,
    filePath,
  };
}

/**
 * Дополнительные практические главы (+4 к каждому из 30 дополнений = +120 глав),
 * чтобы каждый стек покрывал архитектуру, обработку ошибок, тестирование и эксплуатацию.
 */
export const EXTRA_ADDON_TOPICS: Record<string, ProgTopic[]> = {
  py_fastapi: [
    exTopic('py_fastapi', 'di', 'FastAPI: Depends и внедрение зависимостей', 'Средний', 'app/addons/fastapi/deps.py',
      'Механизм Depends() выделяет общую логику (текущий пользователь, сессия БД, пагинация) из обработчиков. Зависимости легко подменять в тестах через app.dependency_overrides.',
      'from fastapi import Depends\n\ndef get_limit(limit: int = 20) -> int:\n    return min(max(limit, 1), 100)',
      'Создайте зависимость `get_pagination(limit: int = 20, offset: int = 0)` и подключите её через `Depends`.',
      'from fastapi import Depends, FastAPI\n\napp = FastAPI()\n# реализуйте get_pagination и маршрут /search',
      'from fastapi import Depends, FastAPI\n\napp = FastAPI()\n\ndef get_pagination(limit: int = 20, offset: int = 0):\n    return {"limit": min(max(limit, 1), 100), "offset": max(offset, 0)}\n\n@app.get("/search")\nasync def search(page: dict = Depends(get_pagination)):\n    return page',
      [/def\s+get_pagination/, /Depends\s*\(\s*get_pagination\s*\)/, /@app\.get/],
      'Пагинация вынесена в переиспользуемую зависимость FastAPI.',
      'Как ограничить limit сверху и передать словарь из зависимости в обработчик?'),
    exTopic('py_fastapi', 'errors', 'FastAPI: HTTPException и обработчики ошибок', 'Средний', 'app/addons/fastapi/errors.py',
      'Не возвращайте 200 OK с полем error в теле. Для отсутствующих ресурсов используйте 404, для ошибок прав — 403, а неожиданные сбои перехватывайте глобальным exception handler без утечки стектрейсов.',
      'from fastapi import HTTPException\nraise HTTPException(status_code=404, detail="Не найдено")',
      'В маршруте `@app.get("/items/{item_id}")` выбрасывайте `HTTPException(404)` если `item_id` отсутствует в словаре `ITEMS`.',
      'from fastapi import FastAPI, HTTPException\napp = FastAPI()\nITEMS = {1: "book"}',
      'from fastapi import FastAPI, HTTPException\napp = FastAPI()\nITEMS = {1: "book"}\n\n@app.get("/items/{item_id}")\nasync def get_item(item_id: int):\n    if item_id not in ITEMS:\n        raise HTTPException(status_code=404, detail="Item not found")\n    return {"id": item_id, "name": ITEMS[item_id]}',
      [/HTTPException\s*\(/, /status_code\s*=\s*404/, /item_id\s+not\s+in\s+ITEMS/],
      'Контракт API корректно различает успешный ответ и отсутствие ресурса.',
      'Какое исключение FastAPI преобразуется в HTTP-статус ответа?'),
    exTopic('py_fastapi', 'mw', 'FastAPI: Middleware и X-Request-ID', 'Продвинутый', 'app/addons/fastapi/middleware.py',
      'HTTP middleware оборачивает каждый запрос: удобно измерять латентность, проставлять correlation-id для логов и добавлять заголовки безопасности (X-Content-Type-Options).',
      '@app.middleware("http")\nasync def timer(request, call_next):\n    resp = await call_next(request)\n    return resp',
      'Напишите middleware, добавляющий заголовок `X-Process-Time-Ms` к каждому ответу.',
      'import time\nfrom fastapi import FastAPI, Request\napp = FastAPI()',
      'import time\nfrom fastapi import FastAPI, Request\napp = FastAPI()\n\n@app.middleware("http")\nasync def add_timing(request: Request, call_next):\n    t0 = time.perf_counter()\n    response = await call_next(request)\n    ms = round((time.perf_counter() - t0) * 1000, 2)\n    response.headers["X-Process-Time-Ms"] = str(ms)\n    return response',
      [/@app\.middleware/, /call_next\s*\(/, /headers\[/],
      'Каждый HTTP-ответ содержит время обработки для наблюдаемости.',
      'В какой момент нужно вычислять разницу perf_counter(): до или после call_next?'),
    exTopic('py_fastapi', 'test', 'FastAPI: тестирование через TestClient', 'Продвинутый', 'app/addons/fastapi/test_api.py',
      'FastAPI отлично тестируется через httpx/TestClient без поднятия реального сокета: проверяйте коды статусов, схему JSON и негативные ветки (400/401/404/422).',
      'from fastapi.testclient import TestClient\nclient = TestClient(app)\nassert client.get("/health").status_code == 200',
      'Напишите тест `test_health_ok(client)`, проверяющий статус 200 и JSON `{"status": "ok"}`.',
      'def test_health_ok(client):\n    # проверьте ответ /health',
      'def test_health_ok(client):\n    resp = client.get("/health")\n    assert resp.status_code == 200\n    assert resp.json() == {"status": "ok"}',
      [/def\s+test_health_ok/, /status_code\s*==\s*200/, /\.json\s*\(\)/],
      'Интеграционный smoke-тест проверяет и статус, и тело ответа.',
      'Почему недостаточно проверить только status_code == 200?'),
  ],
  py_sqlalchemy: [
    exTopic('py_sqlalchemy', 'rel', 'SQLAlchemy: связи relationship и N+1', 'Средний', 'app/addons/sqlalchemy/relations.py',
      'Ленивая загрузка связей в цикле порождает проблему N+1 (десятки лишних запросов). Используйте selectinload/joinedload в запросе select().',
      'from sqlalchemy.orm import selectinload\nstmt = select(User).options(selectinload(User.orders))',
      'Постройте запрос `select(User)` с жадной загрузкой `User.orders` через `selectinload`.',
      'from sqlalchemy import select\nfrom sqlalchemy.orm import selectinload',
      'from sqlalchemy import select\nfrom sqlalchemy.orm import selectinload\n\nstmt = select(User).options(selectinload(User.orders))',
      [/select\s*\(\s*User\s*\)/, /selectinload\s*\(/, /\.options\s*\(/],
      'Устранена проблема N+1 при чтении родительских и дочерних записей.',
      'Какая опция SQLAlchemy загружает коллекции вторым пакетным запросом IN (...)?'),
    exTopic('py_sqlalchemy', 'tx', 'SQLAlchemy: транзакции и rollback', 'Средний', 'app/addons/sqlalchemy/tx.py',
      'Атомарная бизнес-операция (списание + зачисление) обязана выполняться в одной транзакции: `with session.begin():` автоматически сделает commit или rollback при ошибке.',
      'with session.begin():\n    session.add(entry)',
      'Реализуйте функцию `transfer(session, src, dst, amount)` внутри блока `with session.begin():` с проверкой баланса.',
      'def transfer(session, src, dst, amount):\n    # перенесите средства атомарно',
      'def transfer(session, src, dst, amount):\n    if amount <= 0:\n        raise ValueError("amount must be positive")\n    with session.begin():\n        if src.balance < amount:\n            raise ValueError("insufficient funds")\n        src.balance -= amount\n        dst.balance += amount',
      [/with\s+session\.begin\s*\(\)/, /raise\s+ValueError/, /balance\s*-=/],
      'Денежный перевод защищён транзакцией и проверкой инвариантов.',
      'Что произойдёт с src.balance, если исключение возникнет внутри with session.begin()?'),
    exTopic('py_sqlalchemy', 'idx', 'SQLAlchemy: индексы и уникальные ограничения', 'Продвинутый', 'app/addons/sqlalchemy/indexes.py',
      'Бизнес-инварианты (уникальность email, составной индекс status + created_at) должны жить в схеме БД, а не только в Python-проверках — это спасает от гонок.',
      '__table_args__ = (Index("ix_orders_status_dt", "status", "created_at"),)',
      'Объявите `UniqueConstraint` для пары `(user_id, slug)` в `__table_args__`.',
      'from sqlalchemy import UniqueConstraint\n# добавьте __table_args__',
      'from sqlalchemy import UniqueConstraint\n\n__table_args__ = (UniqueConstraint("user_id", "slug", name="uq_user_slug"),)',
      [/__table_args__/, /UniqueConstraint\s*\(/, /user_id/],
      'Гарантия уникальности закреплена на уровне СУБД.',
      'Почему одной проверки `if not exists` в коде недостаточно при параллельных запросах?'),
    exTopic('py_sqlalchemy', 'mig', 'SQLAlchemy: безопасные миграции Alembic', 'Продвинутый', 'app/addons/sqlalchemy/migrations.py',
      'Zero-downtime миграции делят изменение схемы на expand (добавить nullable-колонку, бэкфилл) и contract (убрать старое после деплоя кода).',
      'def upgrade():\n    op.add_column("users", sa.Column("bio", sa.Text(), nullable=True))',
      'Опишите `upgrade()` и `downgrade()`, безопасно добавляющие nullable-колонку `phone` в `users`.',
      'from alembic import op\nimport sqlalchemy as sa',
      'from alembic import op\nimport sqlalchemy as sa\n\ndef upgrade():\n    op.add_column("users", sa.Column("phone", sa.String(32), nullable=True))\n\ndef downgrade():\n    op.drop_column("users", "phone")',
      [/def\s+upgrade/, /add_column/, /nullable\s*=\s*True/, /def\s+downgrade/],
      'Миграция обратима и не блокирует текущую версию приложения.',
      'Почему новая колонка в боевой таблице сначала добавляется как nullable=True?'),
  ],
  py_pytest: [
    exTopic('py_pytest', 'param', 'Pytest: параметризация краевых случаев', 'Базовый', 'app/addons/pytest/test_param.py',
      '@pytest.mark.parametrize запускает одну тестовую функцию на десятке входов (пусто, ноль, отрицательные, границы), не дублируя код тестов.',
      '@pytest.mark.parametrize("a,b,exp", [(1,2,3),(0,0,0)])\ndef test_add(a, b, exp): assert a + b == exp',
      'Напишите параметризованный тест `test_abs` для `-5`, `0` и `7`.',
      'import pytest\n# добавьте parametrize',
      'import pytest\n\n@pytest.mark.parametrize("x,expected", [(-5, 5), (0, 0), (7, 7)])\ndef test_abs(x, expected):\n    assert abs(x) == expected',
      [/@pytest\.mark\.parametrize/, /def\s+test_abs/, /assert\s+/],
      'Тест проверяет все ключевые классы эквивалентности без дублирования.',
      'Какие три границы обязательно включать для числовой функции?'),
    exTopic('py_pytest', 'fix', 'Pytest: фикстуры и очистка ресурсов', 'Средний', 'app/addons/pytest/conftest.py',
      'Фикстуры с `yield` дают чистый setup и гарантированный teardown: временная БД, директория tmp_path, настроенный клиент API.',
      '@pytest.fixture\ndef items():\n    data = [1, 2]\n    yield data\n    data.clear()',
      'Создайте фикстуру `temp_store` с `yield`, возвращающую словарь и очищающую его после теста.',
      'import pytest\n# создайте фикстуру temp_store',
      'import pytest\n\n@pytest.fixture\ndef temp_store():\n    store = {}\n    yield store\n    store.clear()',
      [/@pytest\.fixture/, /yield\s+store/, /\.clear\s*\(\)/],
      'Состояние тестов изолировано и не протекает между запусками.',
      'Чем yield-фикстура надёжнее return для временных файлов и подключений?'),
    exTopic('py_pytest', 'exc', 'Pytest: проверка исключений pytest.raises', 'Средний', 'app/addons/pytest/test_errors.py',
      'Негативные сценарии не менее важны, чем позитивные: `with pytest.raises(ValueError, match=...):` проверяет и тип ошибки, и осмысленное сообщение.',
      'with pytest.raises(ZeroDivisionError):\n    _ = 1 / 0',
      'Напишите тест `test_div_zero`, проверяющий `ZeroDivisionError` через `pytest.raises`.',
      'import pytest\n\ndef test_div_zero():\n    pass',
      'import pytest\n\ndef test_div_zero():\n    with pytest.raises(ZeroDivisionError):\n        _ = 10 / 0',
      [/pytest\.raises\s*\(\s*ZeroDivisionError/, /def\s+test_div_zero/],
      'Негативное поведение явно зафиксировано контрактом теста.',
      'Зачем в pytest.raises добавлять аргумент match?'),
    exTopic('py_pytest', 'mock', 'Pytest: monkeypatch внешних вызовов', 'Продвинутый', 'app/addons/pytest/test_mock.py',
      'Модульные тесты должны быть быстрыми и детерминированными: заменяйте HTTP-клиенты, часы и переменные окружения через monkeypatch.',
      'monkeypatch.setenv("API_KEY", "test-key")',
      'Используйте `monkeypatch.setenv` в тесте, чтобы задать `MODE="test"` и проверить `os.getenv`.',
      'import os\n\ndef test_env(monkeypatch):\n    pass',
      'import os\n\ndef test_env(monkeypatch):\n    monkeypatch.setenv("MODE", "test")\n    assert os.getenv("MODE") == "test"',
      [/monkeypatch\.setenv/, /os\.getenv/, /assert\s+/],
      'Переменные окружения безопасно изолированы и автоматически восстанавливаются.',
      'Почему изменение os.environ напрямую без monkeypatch ломает соседние тесты?'),
  ],
};

// Универсальные инженерные практические главы для остальных дополнений (по 4 главы на стек)
interface AddonSpec {
  id: string;
  lang: 'python' | 'typescript' | 'sql' | 'go' | 'rust' | 'cpp' | 'java';
  name: string;
  folder: string;
  ext: string;
}

const OTHER_ADDONS: AddonSpec[] = [
  { id: 'py_celery', lang: 'python', name: 'Celery', folder: 'celery', ext: 'py' },
  { id: 'py_pandas', lang: 'python', name: 'Pandas', folder: 'pandas', ext: 'py' },
  { id: 'ts_react', lang: 'typescript', name: 'React', folder: 'react', ext: 'ts' },
  { id: 'ts_nextjs', lang: 'typescript', name: 'Next.js', folder: 'nextjs', ext: 'ts' },
  { id: 'ts_node', lang: 'typescript', name: 'Node.js', folder: 'node', ext: 'ts' },
  { id: 'ts_nestjs', lang: 'typescript', name: 'NestJS', folder: 'nestjs', ext: 'ts' },
  { id: 'ts_zod', lang: 'typescript', name: 'Zod', folder: 'zod', ext: 'ts' },
  { id: 'sql_dbt', lang: 'sql', name: 'dbt', folder: 'dbt', ext: 'sql' },
  { id: 'sql_airflow', lang: 'sql', name: 'Airflow', folder: 'airflow', ext: 'sql' },
  { id: 'sql_clickhouse', lang: 'sql', name: 'ClickHouse', folder: 'clickhouse', ext: 'sql' },
  { id: 'sql_bi', lang: 'sql', name: 'BI-визуализация', folder: 'bi', ext: 'sql' },
  { id: 'go_gin', lang: 'go', name: 'Gin', folder: 'gin', ext: 'go' },
  { id: 'go_grpc', lang: 'go', name: 'gRPC', folder: 'grpc', ext: 'go' },
  { id: 'go_pg', lang: 'go', name: 'PostgreSQL', folder: 'pg', ext: 'go' },
  { id: 'go_docker', lang: 'go', name: 'Docker', folder: 'docker', ext: 'go' },
  { id: 'rust_tokio', lang: 'rust', name: 'Tokio', folder: 'tokio', ext: 'rs' },
  { id: 'rust_axum', lang: 'rust', name: 'Axum', folder: 'axum', ext: 'rs' },
  { id: 'rust_serde', lang: 'rust', name: 'Serde', folder: 'serde', ext: 'rs' },
  { id: 'rust_sqlx', lang: 'rust', name: 'SQLx', folder: 'sqlx', ext: 'rs' },
  { id: 'cpp_cmake', lang: 'cpp', name: 'CMake', folder: 'cmake', ext: 'cpp' },
  { id: 'cpp_asio', lang: 'cpp', name: 'Boost.Asio', folder: 'asio', ext: 'cpp' },
  { id: 'cpp_gtest', lang: 'cpp', name: 'GoogleTest', folder: 'gtest', ext: 'cpp' },
  { id: 'cpp_opengl', lang: 'cpp', name: 'OpenGL', folder: 'opengl', ext: 'cpp' },
  { id: 'java_spring', lang: 'java', name: 'Spring Boot', folder: 'spring', ext: 'java' },
  { id: 'java_hibernate', lang: 'java', name: 'Hibernate', folder: 'hibernate', ext: 'java' },
  { id: 'java_kafka', lang: 'java', name: 'Kafka', folder: 'kafka', ext: 'java' },
  { id: 'java_junit', lang: 'java', name: 'JUnit 5', folder: 'junit', ext: 'java' },
];

function buildSnippets(spec: AddonSpec) {
  const cmt = spec.lang === 'python' ? '#' : spec.lang === 'sql' ? '--' : '//';
  const cfgCode =
    spec.lang === 'python'
      ? `def build_config(env: str = "prod") -> dict:\n    return {"service": "${spec.folder}", "timeout_sec": 10, "env": env}`
      : spec.lang === 'sql'
        ? `SELECT '${spec.folder}' AS module, COUNT(*) AS total_rows\nFROM attempts\nWHERE score >= 0;`
        : spec.lang === 'typescript'
          ? `export interface ModuleConfig { name: string; timeoutMs: number; retries: number; }\nexport const defaultConfig: ModuleConfig = { name: "${spec.folder}", timeoutMs: 5000, retries: 2 };`
          : spec.lang === 'go'
            ? `type Config struct { Service string; TimeoutSec int }\nfunc DefaultConfig() Config { return Config{Service: "${spec.folder}", TimeoutSec: 10} }`
            : spec.lang === 'rust'
              ? `pub struct Config { pub service: String, pub timeout_sec: u64 }\npub fn default_config() -> Config { Config { service: "${spec.folder}".into(), timeout_sec: 10 } }`
              : spec.lang === 'cpp'
                ? `struct Config { const char* service = "${spec.folder}"; int timeout_ms = 5000; };`
                : `record Config(String service, int timeoutMs) { static Config defaults() { return new Config("${spec.folder}", 5000); } }`;

  const errCode =
    spec.lang === 'python'
      ? `def validate_payload(payload: dict) -> dict:\n    if not payload or "id" not in payload:\n        raise ValueError("missing id")\n    return payload`
      : spec.lang === 'sql'
        ? `SELECT COALESCE(module, 'unknown') AS module, COUNT(*) AS cnt\nFROM attempts\nGROUP BY 1\nHAVING COUNT(*) > 0;`
        : spec.lang === 'typescript'
          ? `export function requireId(obj: { id?: string }): string {\n  if (!obj.id || !obj.id.trim()) throw new Error("Missing id");\n  return obj.id.trim();\n}`
          : spec.lang === 'go'
            ? `func ValidateID(id string) (string, error) {\n  if id == "" { return "", fmt.Errorf("empty id") }\n  return id, nil\n}`
            : spec.lang === 'rust'
              ? `pub fn validate_id(id: &str) -> Result<&str, &'static str> {\n  if id.trim().is_empty() { Err("empty id") } else { Ok(id.trim()) }\n}`
              : spec.lang === 'cpp'
                ? `inline bool is_valid_id(int id) { return id > 0; }`
                : `static String requireId(String id) { if (id == null || id.isBlank()) throw new IllegalArgumentException("empty id"); return id.trim(); }`;

  const testCode =
    spec.lang === 'python'
      ? `def test_${spec.folder}_contract():\n    cfg = build_config("test")\n    assert cfg["timeout_sec"] > 0`
      : spec.lang === 'sql'
        ? `SELECT CASE WHEN COUNT(*) >= 0 THEN 'PASS' ELSE 'FAIL' END AS test_status\nFROM attempts;`
        : spec.lang === 'typescript'
          ? `const ok = defaultConfig.timeoutMs > 0 && defaultConfig.retries >= 0;\nif (!ok) throw new Error("Invalid config");\nconsole.log("PASS");`
          : spec.lang === 'go'
            ? `func TestConfigValid() bool { c := DefaultConfig(); return c.TimeoutSec > 0 }`
            : spec.lang === 'rust'
              ? `pub fn check_config() -> bool { default_config().timeout_sec > 0 }`
              : spec.lang === 'cpp'
                ? `inline bool check_config() { Config c; return c.timeout_ms > 0; }`
                : `static boolean checkConfig() { return Config.defaults().timeoutMs() > 0; }`;

  const obsCode =
    spec.lang === 'python'
      ? `def format_metric(name: str, ms: float, ok: bool) -> str:\n    return f"${spec.folder}.{name} status={'ok' if ok else 'err'} ms={ms:.1f}"`
      : spec.lang === 'sql'
        ? `SELECT module, AVG(score) AS avg_score, MAX(score) AS max_score\nFROM attempts\nGROUP BY module\nORDER BY avg_score DESC;`
        : spec.lang === 'typescript'
          ? `export function formatMetric(op: string, ms: number, ok: boolean): string {\n  return \`${spec.folder}.\${op} ok=\${ok} ms=\${ms}\`;\n}`
          : spec.lang === 'go'
            ? `func FormatMetric(op string, ms int64, ok bool) string { return fmt.Sprintf("${spec.folder}.%s ok=%v ms=%d", op, ok, ms) }`
            : spec.lang === 'rust'
              ? `pub fn format_metric(op: &str, ms: u128, ok: bool) -> String { format!("${spec.folder}.{op} ok={ok} ms={ms}") }`
              : spec.lang === 'cpp'
                ? `inline const char* metric_name() { return "${spec.folder}.latency_ms"; }`
                : `static String formatMetric(String op, long ms, boolean ok) { return "${spec.folder}." + op + " ok=" + ok + " ms=" + ms; }`;

  return { cmt, cfgCode, errCode, testCode, obsCode };
}

for (const spec of OTHER_ADDONS) {
  const s = buildSnippets(spec);
  EXTRA_ADDON_TOPICS[spec.id] = [
    exTopic(
      spec.id,
      'cfg',
      `${spec.name}: конфигурация и границы модуля`,
      'Средний',
      `app/addons/${spec.folder}/config.${spec.ext}`,
      `Любая промышленная интеграция ${spec.name} начинается с явной конфигурации (таймауты, лимиты повторов, окружение) и отделения параметров от бизнес-логики. Не хардкодьте секреты и URL внутри рабочих функций.`,
      s.cfgCode,
      `Опишите минимальную конфигурацию для модуля ${spec.name} с таймаутом и явным именем сервиса.`,
      `${s.cmt} Опишите конфигурацию ${spec.name} без магических чисел`,
      s.cfgCode,
      spec.lang === 'sql' ? [/SELECT/i, /FROM/i] : [new RegExp(spec.folder, 'i')],
      `Конфигурация ${spec.name} отделена от доменной логики.`,
      `Какие параметры интеграции ${spec.name} обязательно выносить в конфигурацию?`,
    ),
    exTopic(
      spec.id,
      'err',
      `${spec.name}: валидация входов и обработка отказов`,
      'Средний',
      `app/addons/${spec.folder}/validation.${spec.ext}`,
      `Внешние данные, очереди и HTTP-вызовы могут прийти пустыми или повреждёнными. Проверяйте инварианты на границе ${spec.name} и возвращайте структурированную ошибку с контекстом.`,
      s.errCode,
      `Добавьте проверку пустого идентификатора / NULL на границе модуля ${spec.name}.`,
      `${s.cmt} Проверьте граничное условие входа и обработайте отказ`,
      s.errCode,
      spec.lang === 'sql' ? [/COALESCE|HAVING|CASE/i] : [/if\b|id/i],
      `Граничный ввод безопасно отклоняется на входе в ${spec.name}.`,
      `Почему важно отклонять некорректные данные сразу на границе модуля?`,
    ),
    exTopic(
      spec.id,
      'test',
      `${spec.name}: модульные тесты контракта`,
      'Продвинутый',
      `app/addons/${spec.folder}/contract_test.${spec.ext}`,
      `Без автоматических проверок любое обновление ${spec.name} превращается в ручную лотерею. Фиксируйте ключевой контракт и негативные ветки быстрым тестом.`,
      s.testCode,
      `Напишите проверку контракта конфигурации ${spec.name} (таймаут больше нуля).`,
      `${s.cmt} Проверьте ключевой инвариант модуля`,
      s.testCode,
      spec.lang === 'sql' ? [/SELECT/i, /CASE|COUNT/i] : [/>\s*0/],
      `Контракт ${spec.name} зафиксирован автоматической проверкой.`,
      `Какую минимальную проверку стоит написать до первого деплоя?`,
    ),
    exTopic(
      spec.id,
      'obs',
      `${spec.name}: метрики, логи и наблюдаемость`,
      'Продвинутый',
      `app/addons/${spec.folder}/telemetry.${spec.ext}`,
      `В эксплуатации важно видеть latency, долю ошибок и пропускную способность ${spec.name}. Структурированное сообщение с именем операции, статусом и временем ускоряет разбор инцидентов в разы.`,
      s.obsCode,
      `Реализуйте форматирование метрики или агрегирующий отчёт для ${spec.name}.`,
      `${s.cmt} Сформируйте структурированную метрику операции`,
      s.obsCode,
      spec.lang === 'sql' ? [/AVG|COUNT|MAX/i] : [/metric|latency|ok/i],
      `Интеграция ${spec.name} готова к диагностике в продакшене.`,
      `Какие три метрики (golden signals) нужно собирать для любого модуля?`,
    ),
  ];
}
