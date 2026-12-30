import type { ProgLangId, ProgTopic } from './programmingCurriculum';

export interface ProjectTreeNode {
  name: string;
  kind: 'folder' | 'file';
  path: string;
  fileType?: 'code' | 'config' | 'data' | 'doc';
  topicIndex?: number; // привязка к этапу курса (0-based)
  children?: ProjectTreeNode[];
}

/**
 * Точные директории для всех 35 встроенных целевых пет-проектов.
 * Используются вместо старых жёстко прошитых папок (habit_tracker / todo_core / ...).
 */
const TITLE_TO_SLUG: Record<string, string> = {
  // Python
  'оркестратор ии-пайплайнов и dag-задач': 'dag_orchestrator',
  'асинхронный маркетплейс и платёжный api': 'fastapi_market',
  'лаборатория бэктестинга и аналитики портфеля': 'quant_analytics',
  'диспетчер вебхуков и фоновых очередей': 'webhook_hub',
  'платформа автотестирования rest api и контрактов': 'qa_platform',
  // SQL
  'аналитическое хранилище edtech-платформы': 'edtech_dwh',
  'движок кликстрима и когорт e-commerce': 'ecom_clickstream',
  'витрина антифрода и детекции аномалий': 'fintech_fraud_mart',
  'оркестрируемый elt-пайплайн на dbt и airflow': 'elt_airflow_dbt',
  'система расчёта mrr, churn и юнит-экономики': 'saas_mrr_analytics',
  // TypeScript
  'командный kanban-трекер и доска спринтов': 'kanban_workspace',
  'fullstack-платформа онлайн-курсов (lms)': 'lms_platform',
  'micro-crm с воронками сделок и вебхуками': 'micro_crm',
  'студия дизайн-токенов и генератор ui-темы': 'design_token_studio',
  'мультитенантный api-шлюз и bff-сервер': 'api_gateway_bff',
  // Go
  'распределённый health-checker и система алертов': 'health_mesh',
  'grpc-маршрутизатор заказов и биллинга': 'grpc_orders',
  'api-шлюз с rate limiting и квотами клиентов': 'go_api_gateway',
  'агрегатор логов и детектор всплесков ошибок': 'log_aggregator',
  'диспетчер уведомлений (email / webhook / sse)': 'notify_hub',
  // Rust
  'движок полнотекстового поиска по заметкам': 'search_engine',
  'асинхронный http-прокси и роутер метрик': 'axum_proxy',
  'статический анализатор конфигов и схем (cli)': 'config_linter',
  'журнал событий (event store) с sqlx': 'event_store',
  'коллектор телеметрии с батч-записью': 'telemetry_collector',
  // C++
  'высокоскоростной leaderboard и матчинг-движок': 'matching_engine',
  'мини-движок 2d/3d сцены и шейдеров': 'scene_engine',
  'асинхронный tcp-сервер телеметрии': 'asio_telemetry',
  'кросс-платформенный набор алгоритмов и бенчмарков': 'algo_benchmarks',
  'детерминированный симулятор физики частиц': 'particle_physics',
  // Java
  'корпоративный сервис управления обучением (lms)': 'enterprise_lms',
  'событийный биллинг и реестр заказов (kafka)': 'kafka_billing',
  'сервис бронирования и инвентаризации ресурсов': 'booking_service',
  'потоковый аудитор и детектор аномалий': 'fraud_auditor',
  'модульный шаблон сервиса с контролем качества': 'quality_service',
};

const RU_TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function getProjectRootSlug(langId: ProgLangId, projectTitle?: string): string {
  const norm = (projectTitle ?? '').trim().toLowerCase();
  if (norm && TITLE_TO_SLUG[norm]) return TITLE_TO_SLUG[norm];
  if (norm) {
    const translit = Array.from(norm)
      .map((ch) => RU_TRANSLIT[ch] ?? ch)
      .join('')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28);
    if (translit.length >= 3) return translit;
  }
  const fallback: Record<ProgLangId, string> = {
    python: 'python_app',
    sql: 'sql_analytics',
    typescript: 'ts_workspace',
    go: 'go_service',
    rust: 'rust_engine',
    cpp: 'cpp_core',
    java: 'java_service',
  };
  return fallback[langId];
}

const PYTHON_REL_PATHS = [
  'app/config.py',
  'app/cli/parser.py',
  'app/domain/validators.py',
  'app/cli/commands.py',
  'app/engine/loop.py',
  'app/utils/text.py',
  'app/core/items.py',
  'app/core/filters.py',
  'app/core/coords.py',
  'app/core/tags.py',
  'app/services/stats.py',
  'app/cli/presenter.py',
  'app/services/sorter.py',
  'app/utils/errors.py',
  'app/storage/repository.py',
  'app/services/pipeline.py',
  'app/models/entities.py',
  'app/main.py',
];

const SQL_REL_PATHS = [
  'queries/01_select/attempts.sql',
  'queries/01_select/where_score.sql',
  'queries/01_select/and_or.sql',
  'queries/01_select/in_between.sql',
  'queries/01_select/like_search.sql',
  'queries/01_select/top_results.sql',
  'queries/01_select/distinct_modules.sql',
  'queries/02_aggregates/count_total.sql',
  'queries/02_aggregates/group_module.sql',
  'queries/02_aggregates/having_active.sql',
  'queries/03_reports/case_status.sql',
  'queries/03_reports/subquery_avg.sql',
  'queries/03_reports/cte_high_scores.sql',
  'queries/04_windows/row_number.sql',
  'queries/04_windows/dense_rank.sql',
  'queries/04_windows/running_sum.sql',
];

const TS_REL_PATHS = [
  'src/config/constants.ts',
  'src/types/tags.ts',
  'src/types/coords.ts',
  'src/types/user.ts',
  'src/config/server.ts',
  'src/types/roles.ts',
  'src/utils/math.ts',
  'src/utils/size.ts',
  'src/utils/array.ts',
  'src/types/drafts.ts',
  'src/types/previews.ts',
  'src/store/counts.ts',
  'src/types/state.ts',
  'src/api/client.ts',
  'src/utils/guards.ts',
  'src/config/tabs.ts',
];

const GO_REL_PATHS = [
  'cmd/app/config.go',
  'internal/math/calc.go',
  'internal/math/swap.go',
  'internal/rules/score.go',
  'internal/worker/loop.go',
  'internal/store/slice.go',
  'internal/store/cache.go',
  'internal/stats/sum.go',
  'internal/models/user.go',
  'internal/models/methods.go',
  'internal/utils/pointer.go',
  'internal/runner/iface.go',
  'internal/errors/handle.go',
  'internal/storage/close.go',
  'internal/worker/spawn.go',
  'internal/queue/channel.go',
];

const RUST_REL_PATHS = [
  'src/core/score.rs',
  'src/core/types.rs',
  'src/utils/math.rs',
  'src/utils/sign.rs',
  'src/cli/loop.rs',
  'src/parser/text.rs',
  'src/parser/borrow.rs',
  'src/models/user.rs',
  'src/models/user_impl.rs',
  'src/models/state.rs',
  'src/parser/option.rs',
  'src/storage/vec_buf.rs',
  'src/parser/numbers.rs',
  'src/render/traits.rs',
  'src/stats/iter.rs',
  'src/stats/closures.rs',
];

const CPP_REL_PATHS = [
  'src/cli/output.cpp',
  'src/config/constants.cpp',
  'src/core/scores.cpp',
  'src/core/sum_loop.cpp',
  'src/utils/strings.cpp',
  'src/store/freq_map.cpp',
  'src/store/unique_set.cpp',
  'src/utils/binding.cpp',
  'src/engine/sort.cpp',
  'src/engine/lambda.cpp',
  'src/models/point.cpp',
  'src/memory/smart_ptr.cpp',
  'src/utils/optional.cpp',
  'src/core/templates.cpp',
  'src/memory/move_sem.cpp',
  'src/config/limits.cpp',
];

const JAVA_REL_PATHS = [
  'src/main/java/config/AppVars.java',
  'src/main/java/rules/ScoreRule.java',
  'src/main/java/utils/LoopSum.java',
  'src/main/java/repo/NumList.java',
  'src/main/java/repo/CountMap.java',
  'src/main/java/repo/UniqueSet.java',
  'src/main/java/model/User.java',
  'src/main/java/contract/Task.java',
  'src/main/java/model/Level.java',
  'src/main/java/service/FilterStream.java',
  'src/main/java/service/MapStream.java',
  'src/main/java/util/SafeOptional.java',
  'src/main/java/util/ParserTry.java',
  'src/main/java/model/Box.java',
  'src/main/java/model/HashKey.java',
  'src/main/java/async/TaskRunner.java',
];

const REL_PATH_MAPS: Record<ProgLangId, string[]> = {
  python: PYTHON_REL_PATHS,
  sql: SQL_REL_PATHS,
  typescript: TS_REL_PATHS,
  go: GO_REL_PATHS,
  rust: RUST_REL_PATHS,
  cpp: CPP_REL_PATHS,
  java: JAVA_REL_PATHS,
};

const EXTRA_REL_FILES: Record<
  ProgLangId,
  Array<{ rel: string; fileType: 'config' | 'data' | 'doc' }>
> = {
  python: [
    { rel: 'pyproject.toml', fileType: 'config' },
    { rel: 'tests/test_smoke.py', fileType: 'data' },
    { rel: 'README.md', fileType: 'doc' },
  ],
  sql: [
    { rel: 'schema/00_attempts.sql', fileType: 'data' },
    { rel: 'config/db.env.example', fileType: 'config' },
    { rel: 'README.md', fileType: 'doc' },
  ],
  typescript: [
    { rel: 'package.json', fileType: 'config' },
    { rel: 'tsconfig.json', fileType: 'config' },
    { rel: 'README.md', fileType: 'doc' },
  ],
  go: [
    { rel: 'go.mod', fileType: 'config' },
    { rel: 'configs/app.yaml', fileType: 'data' },
    { rel: 'README.md', fileType: 'doc' },
  ],
  rust: [
    { rel: 'Cargo.toml', fileType: 'config' },
    { rel: 'samples/input.txt', fileType: 'data' },
    { rel: 'README.md', fileType: 'doc' },
  ],
  cpp: [
    { rel: 'CMakeLists.txt', fileType: 'config' },
    { rel: 'tests/smoke.cpp', fileType: 'data' },
    { rel: 'README.md', fileType: 'doc' },
  ],
  java: [
    { rel: 'pom.xml', fileType: 'config' },
    { rel: 'src/main/resources/application.properties', fileType: 'config' },
    { rel: 'README.md', fileType: 'doc' },
  ],
};

const DEFAULT_EXT: Record<ProgLangId, string> = {
  python: 'py',
  sql: 'sql',
  typescript: 'ts',
  go: 'go',
  rust: 'rs',
  cpp: 'cpp',
  java: 'java',
};

export function getRealProjectPath(
  langId: ProgLangId,
  topic: ProgTopic,
  index: number,
  projectTitle?: string,
): string {
  const root = getProjectRootSlug(langId, projectTitle);

  if (topic.filePath) {
    // Если путь содержал старую заглушку, заменяем корневой каталог на активный проект
    const parts = topic.filePath.replace(/\\/g, '/').split('/');
    if (parts.length > 1) {
      parts[0] = root;
      return parts.join('/');
    }
    return `${root}/${topic.filePath}`;
  }

  const list = REL_PATH_MAPS[langId];
  if (list && list[index] && !topic.addonId) return `${root}/${list[index]}`;

  const slug = topic.id.replace(/^[a-z]+_/, '');
  const ext = DEFAULT_EXT[langId] ?? 'txt';
  if (topic.addonId) {
    return `${root}/addons/${topic.addonId}/${slug}.${ext}`;
  }
  return `${root}/src/${String(index + 1).padStart(2, '0')}_${slug}.${ext}`;
}

export function buildProjectTree(
  langId: ProgLangId,
  topics: ProgTopic[],
  projectTitle?: string,
): ProjectTreeNode[] {
  const rootSlug = getProjectRootSlug(langId, projectTitle);
  const rootMap = new Map<string, ProjectTreeNode>();

  function ensurePath(
    fullPath: string,
    fileType: 'code' | 'config' | 'data' | 'doc',
    topicIndex?: number,
  ) {
    const parts = fullPath.split('/');
    let currentList: ProjectTreeNode[] | undefined;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isFile = i === parts.length - 1;
      const curPath = parts.slice(0, i + 1).join('/');

      if (i === 0) {
        if (!rootMap.has(part)) {
          rootMap.set(part, {
            name: part,
            kind: isFile ? 'file' : 'folder',
            path: curPath,
            fileType: isFile ? fileType : undefined,
            topicIndex: isFile ? topicIndex : undefined,
            children: isFile ? undefined : [],
          });
        }
        currentList = rootMap.get(part)!.children;
      } else if (currentList) {
        let existing = currentList.find((n) => n.name === part);
        if (!existing) {
          existing = {
            name: part,
            kind: isFile ? 'file' : 'folder',
            path: curPath,
            fileType: isFile ? fileType : undefined,
            topicIndex: isFile ? topicIndex : undefined,
            children: isFile ? undefined : [],
          };
          currentList.push(existing);
        }
        currentList = existing.children;
      }
    }
  }

  for (const extra of EXTRA_REL_FILES[langId] ?? []) {
    ensurePath(`${rootSlug}/${extra.rel}`, extra.fileType);
  }
  topics.forEach((t, idx) => {
    ensurePath(getRealProjectPath(langId, t, idx, projectTitle), 'code', idx);
  });

  return Array.from(rootMap.values());
}
