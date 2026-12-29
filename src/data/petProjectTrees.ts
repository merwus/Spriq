import type { ProgLangId, ProgTopic } from './programmingCurriculum';

export interface ProjectTreeNode {
  name: string;
  kind: 'folder' | 'file';
  path: string;
  fileType?: 'code' | 'config' | 'data' | 'doc';
  topicIndex?: number; // привязка к этапу курса (0-based)
  children?: ProjectTreeNode[];
}

const PYTHON_PATHS = [
  'habit_tracker/app/config.py',
  'habit_tracker/app/cli/parser.py',
  'habit_tracker/app/rules/validators.py',
  'habit_tracker/app/cli/menu.py',
  'habit_tracker/app/cli/loop.py',
  'habit_tracker/app/utils/text.py',
  'habit_tracker/app/core/items.py',
  'habit_tracker/app/core/filters.py',
  'habit_tracker/app/core/coords.py',
  'habit_tracker/app/core/tags.py',
  'habit_tracker/app/services/stats.py',
  'habit_tracker/app/cli/greeter.py',
  'habit_tracker/app/services/sorter.py',
  'habit_tracker/app/utils/errors.py',
  'habit_tracker/app/storage/file_store.py',
  'habit_tracker/app/services/stream.py',
  'habit_tracker/app/models/task.py',
  'habit_tracker/app/main.py',
];

const SQL_PATHS = [
  'spriq_analytics/queries/01_select/attempts.sql',
  'spriq_analytics/queries/01_select/where_score.sql',
  'spriq_analytics/queries/01_select/and_or.sql',
  'spriq_analytics/queries/01_select/in_between.sql',
  'spriq_analytics/queries/01_select/like_search.sql',
  'spriq_analytics/queries/01_select/top_results.sql',
  'spriq_analytics/queries/01_select/distinct_modules.sql',
  'spriq_analytics/queries/02_aggregates/count_total.sql',
  'spriq_analytics/queries/02_aggregates/group_module.sql',
  'spriq_analytics/queries/02_aggregates/having_active.sql',
  'spriq_analytics/queries/03_reports/case_status.sql',
  'spriq_analytics/queries/03_reports/subquery_avg.sql',
  'spriq_analytics/queries/03_reports/cte_high_scores.sql',
  'spriq_analytics/queries/04_windows/row_number.sql',
  'spriq_analytics/queries/04_windows/dense_rank.sql',
  'spriq_analytics/queries/04_windows/running_sum.sql',
];

const TS_PATHS = [
  'todo_core/src/config/constants.ts',
  'todo_core/src/types/tags.ts',
  'todo_core/src/types/coords.ts',
  'todo_core/src/types/user.ts',
  'todo_core/src/config/server.ts',
  'todo_core/src/types/roles.ts',
  'todo_core/src/utils/math.ts',
  'todo_core/src/utils/size.ts',
  'todo_core/src/utils/array.ts',
  'todo_core/src/types/drafts.ts',
  'todo_core/src/types/previews.ts',
  'todo_core/src/store/counts.ts',
  'todo_core/src/types/state.ts',
  'todo_core/src/api/client.ts',
  'todo_core/src/utils/guards.ts',
  'todo_core/src/config/tabs.ts',
];

const GO_PATHS = [
  'health_checker/cmd/app/config.go',
  'health_checker/internal/math/calc.go',
  'health_checker/internal/math/swap.go',
  'health_checker/internal/rules/score.go',
  'health_checker/internal/worker/loop.go',
  'health_checker/internal/store/slice.go',
  'health_checker/internal/store/cache.go',
  'health_checker/internal/stats/sum.go',
  'health_checker/internal/models/user.go',
  'health_checker/internal/models/methods.go',
  'health_checker/internal/utils/pointer.go',
  'health_checker/internal/runner/iface.go',
  'health_checker/internal/errors/handle.go',
  'health_checker/internal/storage/close.go',
  'health_checker/internal/worker/spawn.go',
  'health_checker/internal/queue/channel.go',
];

const RUST_PATHS = [
  'note_analyzer/src/core/score.rs',
  'note_analyzer/src/core/types.rs',
  'note_analyzer/src/utils/math.rs',
  'note_analyzer/src/utils/sign.rs',
  'note_analyzer/src/cli/loop.rs',
  'note_analyzer/src/parser/text.rs',
  'note_analyzer/src/parser/borrow.rs',
  'note_analyzer/src/models/user.rs',
  'note_analyzer/src/models/user_impl.rs',
  'note_analyzer/src/models/state.rs',
  'note_analyzer/src/parser/option.rs',
  'note_analyzer/src/storage/vec_buf.rs',
  'note_analyzer/src/parser/numbers.rs',
  'note_analyzer/src/render/traits.rs',
  'note_analyzer/src/stats/iter.rs',
  'note_analyzer/src/stats/closures.rs',
];

const CPP_PATHS = [
  'leaderboard_cpp/src/cli/output.cpp',
  'leaderboard_cpp/src/config/constants.cpp',
  'leaderboard_cpp/src/core/scores.cpp',
  'leaderboard_cpp/src/core/sum_loop.cpp',
  'leaderboard_cpp/src/utils/strings.cpp',
  'leaderboard_cpp/src/store/freq_map.cpp',
  'leaderboard_cpp/src/store/unique_set.cpp',
  'leaderboard_cpp/src/utils/binding.cpp',
  'leaderboard_cpp/src/engine/sort.cpp',
  'leaderboard_cpp/src/engine/lambda.cpp',
  'leaderboard_cpp/src/models/point.cpp',
  'leaderboard_cpp/src/memory/smart_ptr.cpp',
  'leaderboard_cpp/src/utils/optional.cpp',
  'leaderboard_cpp/src/core/templates.cpp',
  'leaderboard_cpp/src/memory/move_sem.cpp',
  'leaderboard_cpp/src/config/limits.cpp',
];

const JAVA_PATHS = [
  'edu_service/src/main/java/config/AppVars.java',
  'edu_service/src/main/java/rules/ScoreRule.java',
  'edu_service/src/main/java/utils/LoopSum.java',
  'edu_service/src/main/java/repo/NumList.java',
  'edu_service/src/main/java/repo/CountMap.java',
  'edu_service/src/main/java/repo/UniqueSet.java',
  'edu_service/src/main/java/model/User.java',
  'edu_service/src/main/java/contract/Task.java',
  'edu_service/src/main/java/model/Level.java',
  'edu_service/src/main/java/service/FilterStream.java',
  'edu_service/src/main/java/service/MapStream.java',
  'edu_service/src/main/java/util/SafeOptional.java',
  'edu_service/src/main/java/util/ParserTry.java',
  'edu_service/src/main/java/model/Box.java',
  'edu_service/src/main/java/model/HashKey.java',
  'edu_service/src/main/java/async/TaskRunner.java',
];

const PATH_MAPS: Record<ProgLangId, string[]> = {
  python: PYTHON_PATHS,
  sql: SQL_PATHS,
  typescript: TS_PATHS,
  go: GO_PATHS,
  rust: RUST_PATHS,
  cpp: CPP_PATHS,
  java: JAVA_PATHS,
};

const EXTRA_PROJECT_FILES: Record<ProgLangId, Array<{ path: string; fileType: 'config' | 'data' | 'doc' }>> = {
  python: [
    { path: 'habit_tracker/pyproject.toml', fileType: 'config' },
    { path: 'habit_tracker/data/habits.json', fileType: 'data' },
    { path: 'habit_tracker/README.md', fileType: 'doc' },
  ],
  sql: [
    { path: 'spriq_analytics/schema/00_attempts.sql', fileType: 'data' },
    { path: 'spriq_analytics/config/db.env.example', fileType: 'config' },
    { path: 'spriq_analytics/README.md', fileType: 'doc' },
  ],
  typescript: [
    { path: 'todo_core/package.json', fileType: 'config' },
    { path: 'todo_core/tsconfig.json', fileType: 'config' },
    { path: 'todo_core/README.md', fileType: 'doc' },
  ],
  go: [
    { path: 'health_checker/go.mod', fileType: 'config' },
    { path: 'health_checker/configs/urls.yaml', fileType: 'data' },
    { path: 'health_checker/README.md', fileType: 'doc' },
  ],
  rust: [
    { path: 'note_analyzer/Cargo.toml', fileType: 'config' },
    { path: 'note_analyzer/samples/notes.txt', fileType: 'data' },
    { path: 'note_analyzer/README.md', fileType: 'doc' },
  ],
  cpp: [
    { path: 'leaderboard_cpp/CMakeLists.txt', fileType: 'config' },
    { path: 'leaderboard_cpp/data/players.csv', fileType: 'data' },
    { path: 'leaderboard_cpp/README.md', fileType: 'doc' },
  ],
  java: [
    { path: 'edu_service/pom.xml', fileType: 'config' },
    { path: 'edu_service/src/main/resources/application.properties', fileType: 'config' },
    { path: 'edu_service/README.md', fileType: 'doc' },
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

export function getRealProjectPath(langId: ProgLangId, topic: ProgTopic, index: number): string {
  if (topic.filePath) return topic.filePath;
  const list = PATH_MAPS[langId];
  if (list && list[index] && !topic.addonId) return list[index];
  const slug = topic.id.replace(/^[a-z]+_/, '');
  const ext = DEFAULT_EXT[langId] ?? 'txt';
  if (topic.addonId) {
    return `${langId}_project/addons/${topic.addonId}/${slug}.${ext}`;
  }
  return `${langId}_project/src/${String(index + 1).padStart(2, '0')}_${slug}.${ext}`;
}

export function buildProjectTree(
  langId: ProgLangId,
  topics: ProgTopic[],
): ProjectTreeNode[] {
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

  for (const extra of EXTRA_PROJECT_FILES[langId] ?? []) {
    ensurePath(extra.path, extra.fileType);
  }
  topics.forEach((t, idx) => {
    ensurePath(getRealProjectPath(langId, t, idx), 'code', idx);
  });

  return Array.from(rootMap.values());
}
