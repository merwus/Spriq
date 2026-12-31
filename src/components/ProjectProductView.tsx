import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { ProgLanguage } from '../data/programmingCurriculum';
import { getProjectRootSlug } from '../data/petProjectTrees';
import { assembleProjectFiles } from '../services/projectFilesStore';
import { runPythonInPyodide } from '../services/pyodideRunner';
import { triggerDownloadZip } from '../services/projectZipExport';
import { runSqlTask } from '../services/sqlRunner';
import { transpileTypeScriptToJs } from '../services/tsTranspiler';

interface ProjectProductViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  onOpenLearning: () => void;
  onOpenTopicPractice: (topicId: string) => void;
}

interface SqlPreviewTable {
  filename: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
}

interface CachedBuild {
  langId: string;
  projectTitle: string;
  timestamp: string;
  status: 'ok' | 'warn' | 'error';
  engine: string;
  durationMs: number;
  compiledFiles: string[];
  userFileCount: number;
  generatedFileCount: number;
  stdout: string;
  stderr: string;
  symbols: string[];
  sqlTables?: SqlPreviewTable[];
  executableSrcDoc?: string;
}

const BUILD_CACHE_KEY = 'spriq_last_compile_v2';

function readBuildCache(langId: string, projectTitle: string): CachedBuild | null {
  try {
    const raw = window.localStorage.getItem(BUILD_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CachedBuild>;
    const hit = map[`${langId}::${projectTitle}`];
    return hit ?? null;
  } catch {
    return null;
  }
}

function saveBuildCache(build: CachedBuild): void {
  try {
    const raw = window.localStorage.getItem(BUILD_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, CachedBuild>) : {};
    map[`${build.langId}::${build.projectTitle}`] = build;
    window.localStorage.setItem(BUILD_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function extractSymbols(files: Array<{ path: string; code: string }>): string[] {
  const symbols: string[] = [];
  for (const f of files) {
    const found = f.code.matchAll(
      /\b(?:def|class|func|fn|struct|interface|type|record)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
    );
    for (const m of found) {
      if (m[1] && !symbols.includes(m[1])) symbols.push(m[1]);
    }
  }
  return symbols.slice(0, 24);
}

function localStaticCheck(files: Array<{ path: string; code: string }>): {
  status: 'ok' | 'warn' | 'error';
  stdout: string;
  stderr: string;
  symbols: string[];
} {
  const errors: string[] = [];
  const out: string[] = [];

  for (const f of files) {
    const openP = (f.code.match(/\(/g) ?? []).length;
    const closeP = (f.code.match(/\)/g) ?? []).length;
    const openB = (f.code.match(/\{/g) ?? []).length;
    const closeB = (f.code.match(/\}/g) ?? []).length;

    if (openP !== closeP) {
      errors.push(`[Syntax] ${f.path}: несбалансированные круглые скобки (${openP} vs ${closeP})`);
    }
    if (openB !== closeB) {
      errors.push(`[Syntax] ${f.path}: несбалансированные фигурные скобки (${openB} vs ${closeB})`);
    }
    out.push(`[CHECK] ${f.path} (${f.code.split('\n').length} строк)`);
  }

  return {
    status: errors.length > 0 ? 'error' : 'ok',
    stdout: out.join('\n'),
    stderr: errors.join('\n'),
    symbols: extractSymbols(files),
  };
}

function buildRealJsRunnerDoc(
  title: string,
  files: Array<{ path: string; code: string; origin: string }>,
): string {
  const transpiledChunks = files.map((f) => {
    const js = transpileTypeScriptToJs(f.code);
    return `// === ${f.path} (${f.origin}) ===\ntry {\n${js}\n} catch (_err) {\n  _append('err', '${f.path}: ' + (_err && _err.message ? _err.message : _err));\n}`;
  });
  const combinedScript = transpiledChunks.join('\n\n').replace(/<\/script/gi, '<\\/script');
  const safeTitle = title.replace(/[<>&"]/g, '');

  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<style>
  body{font-family:Inter,system-ui,sans-serif;margin:0;padding:16px;background:#0f1419;color:#e5e7eb}
  .top{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #26303d;padding-bottom:10px;margin-bottom:12px}
  .badge{background:#0c5866;color:#fff;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px}
  .out{font-family:JetBrains Mono,ui-monospace,monospace;font-size:12.5px;line-height:1.55;white-space:pre-wrap}
  .log{color:#e2e8f0;padding:2px 0}
  .err{color:#f87171;padding:2px 0}
  .ok{color:#34d399;padding:4px 0;font-weight:600}
  .empty{color:#94a3b8;font-style:italic}
  #app{margin-top:12px;padding:10px 12px;border:1px solid #26303d;border-radius:8px;background:#151c24}
</style></head>
<body>
  <div class="top">
    <div><strong>${safeTitle}</strong> <span style="color:#94a3b8;font-size:12px">• реальный запуск в sandbox iframe</span></div>
    <span class="badge">TypeScript → JS</span>
  </div>
  <div id="console" class="out"></div>
  <div id="app" style="display:none"></div>
  <script>
    const _con = document.getElementById('console');
    let _count = 0;
    let _errs = 0;
    function _fmt(v){ if(typeof v === 'string') return v; try { return JSON.stringify(v, null, 2); } catch { return String(v); } }
    function _append(cls, text){
      _count++;
      if(cls === 'err') _errs++;
      const d = document.createElement('div');
      d.className = cls;
      d.textContent = text;
      _con.appendChild(d);
    }
    const console = {
      log: (...a) => _append('log', a.map(_fmt).join(' ')),
      info: (...a) => _append('log', a.map(_fmt).join(' ')),
      warn: (...a) => _append('log', '[warn] ' + a.map(_fmt).join(' ')),
      error: (...a) => _append('err', '[error] ' + a.map(_fmt).join(' ')),
    };
    ${combinedScript}
    if (_count === 0) {
      _append('empty', 'Код выполнился без ошибок, но console.log() не вызывался. Добавьте вывод в последнем модуле, чтобы увидеть результат работы.');
    } else if (_errs === 0) {
      _append('ok', '✓ Выполнено модулей: ${files.length}, ошибок runtime: 0');
    }
  </script>
</body></html>`;
}

function buildReadme(language: ProgLanguage, files: Array<{ path: string; origin: string }>): string {
  const root = getProjectRootSlug(language.id, language.petProject.title);
  const runCmd: Record<string, string> = {
    python: `python ${files[files.length - 1]?.path ?? `${root}/app/main.py`}`,
    typescript: `npx tsx ${files[files.length - 1]?.path ?? `${root}/src/index.ts`}`,
    sql: `sqlite3 spriq.db < ${files[0]?.path ?? `${root}/queries/01_select/attempts.sql`}`,
    go: `go run ./${root}/cmd/app`,
    rust: `cargo run`,
    cpp: `cmake -S ${root} -B build && cmake --build build`,
    java: `mvn -f ${root}/pom.xml test`,
  };
  return [
    `# ${language.petProject.title}`,
    '',
    `Учебный проект на **${language.name}**, собранный в Spriq.`,
    '',
    `## Структура (${files.length} файлов)`,
    ...files.map((f) => `- \`${f.path}\` (${f.origin === 'user' ? 'написано пользователем' : 'сгенерированный каркас'})`),
    '',
    '## Локальный запуск',
    '```bash',
    runCmd[language.id] ?? '# см. документацию языка',
    '```',
    '',
    '## Чек-лист готовности к публикации',
    '- [ ] Проверены крайние случаи и обработка ошибок',
    '- [ ] Все модули написаны самостоятельно (без заглушек)',
    '- [ ] Добавлены модульные тесты',
    '- [ ] Проект залит в Git-репозиторий с описанием архитектуры',
  ].join('\n');
}

export function ProjectProductView({
  language,
  solvedIds,
  onOpenLearning,
}: ProjectProductViewProps) {
  const assembled = useMemo(
    () => assembleProjectFiles(language, solvedIds),
    [language, solvedIds],
  );
  const projectFiles = assembled.files;
  const userFileCount = projectFiles.filter((f) => f.origin === 'user').length;
  const generatedFileCount = projectFiles.filter((f) => f.origin === 'generated').length;
  const rootSlug = getProjectRootSlug(language.id, language.petProject.title);

  const [build, setBuild] = useState<CachedBuild | null>(() =>
    readBuildCache(language.id, language.petProject.title),
  );
  const [compiling, setCompiling] = useState(false);

  const hasErrorHandling = projectFiles.some((f) =>
    /\b(try|except|catch|Result|Option|error|if\s+err\s*!=\s*nil)\b/.test(f.code),
  );
  const allUserWritten = projectFiles.length > 0 && generatedFileCount === 0;
  const buildClean = build?.status === 'ok';

  async function handleCompile() {
    if (projectFiles.length === 0) return;
    setCompiling(true);
    const t0 = performance.now();
    const nowTime = new Date().toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    let nextBuild: CachedBuild;

    if (language.id === 'sql') {
      const tables: SqlPreviewTable[] = [];
      const outLines: string[] = [];
      const errLines: string[] = [];
      let status: 'ok' | 'warn' | 'error' = 'ok';

      for (const f of projectFiles) {
        const res = await runSqlTask(f.code, f.code);
        const tag = f.origin === 'generated' ? 'каркас' : 'ваш файл';
        if (res.ok) {
          outLines.push(`[OK] ${f.path} (${tag}): строк — ${res.rows.length}`);
          if (res.columns.length > 0) {
            tables.push({ filename: `${f.path} • ${tag}`, columns: res.columns, rows: res.rows });
          }
        } else {
          status = 'error';
          errLines.push(`[SQL Error] ${f.path} (${tag}): ${res.error}`);
        }
      }

      nextBuild = {
        langId: language.id,
        projectTitle: language.petProject.title,
        timestamp: nowTime,
        status,
        engine: 'SQLite WASM (в браузере)',
        durationMs: Math.round(performance.now() - t0),
        compiledFiles: projectFiles.map((f) => f.path),
        userFileCount,
        generatedFileCount,
        stdout: outLines.join('\n'),
        stderr: errLines.join('\n'),
        symbols: [],
        sqlTables: tables,
      };
    } else if (language.id === 'python') {
      const payloadFiles = projectFiles.map((f) => ({ path: f.path, code: f.code }));
      const pyRes = await runPythonInPyodide('', {
        files: payloadFiles,
        entryPath: payloadFiles[payloadFiles.length - 1].path,
      });

      if (pyRes.available) {
        nextBuild = {
          langId: language.id,
          projectTitle: language.petProject.title,
          timestamp: nowTime,
          status: pyRes.exitCode === 0 ? 'ok' : 'error',
          engine: 'Pyodide WASM (реальный CPython в браузере)',
          durationMs: pyRes.durationMs,
          compiledFiles: projectFiles.map((f) => f.path),
          userFileCount,
          generatedFileCount,
          stdout:
            pyRes.stdout ||
            `[OK] Проект выполнен без ошибок (файлов: ${projectFiles.length}). Точка входа: ${payloadFiles[payloadFiles.length - 1].path}`,
          stderr: pyRes.stderr,
          symbols: extractSymbols(payloadFiles),
        };
      } else {
        const local = localStaticCheck(payloadFiles);
        nextBuild = {
          langId: language.id,
          projectTitle: language.petProject.title,
          timestamp: nowTime,
          status: local.status === 'error' ? 'error' : 'warn',
          engine: 'Статическая проверка (Pyodide офлайн)',
          durationMs: Math.round(performance.now() - t0),
          compiledFiles: projectFiles.map((f) => f.path),
          userFileCount,
          generatedFileCount,
          stdout: local.stdout,
          stderr: [pyRes.stderr, local.stderr].filter(Boolean).join('\n'),
          symbols: local.symbols,
        };
      }
    } else if (language.id === 'typescript') {
      const payloadFiles = projectFiles.map((f) => ({ path: f.path, code: f.code }));
      const local = localStaticCheck(payloadFiles);
      const doc = buildRealJsRunnerDoc(language.petProject.title, projectFiles);
      nextBuild = {
        langId: language.id,
        projectTitle: language.petProject.title,
        timestamp: nowTime,
        status: local.status,
        engine: 'TypeScript → JS (sandbox iframe)',
        durationMs: Math.round(performance.now() - t0),
        compiledFiles: projectFiles.map((f) => f.path),
        userFileCount,
        generatedFileCount,
        stdout: local.stdout,
        stderr: local.stderr,
        symbols: local.symbols,
        executableSrcDoc: doc,
      };
    } else {
      // Go / Rust / C++ / Java: честный структурный анализ + защищённая проверка бэкенда (если вошли в аккаунт)
      const payloadFiles = projectFiles.map((f) => ({ path: f.path, code: f.code }));
      const local = localStaticCheck(payloadFiles);
      let status: 'ok' | 'warn' | 'error' = local.status === 'error' ? 'error' : 'warn';
      let stdout = local.stdout;
      let stderr =
        local.stderr ||
        `Для ${language.name} браузерного рантайма нет — выполнена структурная проверка скобок и объявлений (для компиляции используйте выгрузку ZIP ниже).`;
      let engine = `Статический анализ (${language.name})`;

      try {
        const res = await fetch('/api/project/compile', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lang: language.id, files: payloadFiles }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            status: 'ok' | 'warn' | 'error';
            engine: string;
            durationMs: number;
            stdout: string;
            stderr: string;
          };
          status = data.status;
          stdout = data.stdout;
          stderr = data.stderr;
          engine = data.engine;
        }
      } catch {
        // Offline fallback already computed
      }

      nextBuild = {
        langId: language.id,
        projectTitle: language.petProject.title,
        timestamp: nowTime,
        status,
        engine,
        durationMs: Math.round(performance.now() - t0),
        compiledFiles: projectFiles.map((f) => f.path),
        userFileCount,
        generatedFileCount,
        stdout,
        stderr,
        symbols: local.symbols,
      };
    }

    saveBuildCache(nextBuild);
    setBuild(nextBuild);
    setCompiling(false);
  }

  function handleExportZip() {
    if (projectFiles.length === 0) return;
    const entries = [
      ...projectFiles.map((f) => ({ path: f.path, content: f.code })),
      { path: `${rootSlug}/README.md`, content: buildReadme(language, projectFiles) },
    ];
    triggerDownloadZip(`${rootSlug}.zip`, entries);
  }

  return (
    <div className="project-product" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Панель управления сборкой и выгрузкой */}
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <span className="learning-kicker"><Terminal size={15}/> МАСТЕРСКАЯ ПРОЕКТА</span><strong className="project-product-title">{language.petProject.title}</strong>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Каталог <code className="mono">{rootSlug}/</code> •{' '}
            {projectFiles.length === 0
              ? 'выполните первый этап в разделе «Обучение».'
              : build
                ? `сборка ${build.timestamp} (${build.durationMs} мс) • файлов: ${build.compiledFiles.length} (ваших: ${build.userFileCount}, каркас: ${build.generatedFileCount})`
                : `готово файлов: ${projectFiles.length} (ваших: ${userFileCount}, каркас: ${generatedFileCount}).`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {projectFiles.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={handleExportZip}>
              <Download size={15} /> Скачать ZIP + README
            </button>
          )}
          {projectFiles.length === 0 ? (
            <button type="button" className="btn btn-primary" onClick={onOpenLearning}>
              Открыть Обучение <ArrowRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleCompile()}
              disabled={compiling}
            >
              {compiling ? (
                <>
                  <Loader2 size={15} className="spin" /> Запуск…
                </>
              ) : build ? (
                <>
                  <RefreshCw size={15} /> Перезапустить
                </>
              ) : (
                <>
                  <Play size={15} /> Запустить проект
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Чек-лист готовности к самостоятельной публикации */}
      {projectFiles.length > 0 && (
        <div className="card-subtle project-readiness" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
            <ShieldCheck size={15} color="var(--accent)" /> Чек-лист готовности:
          </span>
          <span className={`badge ${buildClean ? 'badge-success' : 'badge-warning'}`}>
            {buildClean ? '✓' : '○'} Сборка без ошибок
          </span>
          <span className={`badge ${allUserWritten ? 'badge-success' : ''}`}>
            {allUserWritten ? '✓' : '○'} Все файлы написаны вами ({userFileCount}/{projectFiles.length})
          </span>
          <span className={`badge ${hasErrorHandling ? 'badge-success' : ''}`}>
            {hasErrorHandling ? '✓' : '○'} Есть обработка ошибок
          </span>
        </div>
      )}

      {/* Терминал реального вывода */}
      {build && (
        <div className="card project-build-result learning-state-enter" key={build.timestamp} style={{ padding: 0, overflow: 'hidden', border: '1px solid #2a2f38' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              padding: '10px 14px',
              background: '#1a1d23',
              borderBottom: '1px solid #2a2f38',
              color: '#f3f4f6',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Terminal size={15} color="#2dd4bf" />
              <strong className="mono" style={{ fontSize: 12.5 }}>
                Вывод ({build.engine})
              </strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                className="mono"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11,
                  fontWeight: 700,
                  color:
                    build.status === 'ok'
                      ? '#34d399'
                      : build.status === 'warn'
                        ? '#fbbf24'
                        : '#f87171',
                }}
              >
                {build.status === 'ok' && <CheckCircle2 size={13} />}
                {build.status === 'warn' && <AlertTriangle size={13} />}
                {build.status === 'error' && <XCircle size={13} />}
                {build.status === 'ok'
                  ? 'Выполнено'
                  : build.status === 'warn'
                    ? 'Статическая проверка'
                    : 'Ошибка'}
              </span>
              <span className="mono" style={{ fontSize: 11, color: '#9ca3af' }}>
                {build.timestamp}
              </span>
            </div>
          </div>

          <div style={{ padding: 16, background: '#111315', color: '#e5e7eb' }}>
            {build.stdout && (
              <pre className="mono" style={{ margin: 0, fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {build.stdout}
              </pre>
            )}
            {build.stderr && (
              <pre
                className="mono"
                style={{
                  margin: build.stdout ? '12px 0 0' : 0,
                  fontSize: 12.5,
                  lineHeight: 1.55,
                  color: build.status === 'error' ? '#f87171' : '#fbbf24',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {build.stderr}
              </pre>
            )}
            {build.symbols.length > 0 && (
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #2a2f38' }}>
                <div className="mono" style={{ fontSize: 11, color: '#9ca3af', marginBottom: 6 }}>
                  Обнаруженные символы проекта:
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {build.symbols.map((sym) => (
                    <span
                      key={sym}
                      className="mono"
                      style={{
                        fontSize: 11.5,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: 'rgba(45,212,191,0.14)',
                        color: '#2dd4bf',
                      }}
                    >
                      {sym}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Настоящий sandboxed iframe-запуск (только для TypeScript — реально исполняет код пользователя!) */}
      {build?.executableSrcDoc && language.id === 'typescript' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '9px 14px',
              background: 'var(--surface-subtle)',
              borderBottom: '1px solid var(--border)',
              fontSize: 12.5,
            }}
          >
            <strong>Выполнение TypeScript-модулей (sandbox iframe)</strong>
            <span className="badge mono">{projectFiles.length} файлов</span>
          </div>
          <iframe
            title={`Запуск ${language.petProject.title}`}
            sandbox="allow-scripts"
            style={{ width: '100%', height: 260, border: 'none', background: '#0f1419', display: 'block' }}
            srcDoc={build.executableSrcDoc}
          />
        </div>
      )}

      {/* Реальные таблицы SQLite */}
      {build?.sqlTables && build.sqlTables.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {build.sqlTables.map((tbl) => (
            <div key={tbl.filename} className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div
                className="mono"
                style={{
                  padding: '9px 14px',
                  fontSize: 12,
                  fontWeight: 700,
                  background: 'var(--surface-subtle)',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                {tbl.filename} ({tbl.rows.length} строк)
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }} className="mono">
                  <thead>
                    <tr>
                      {tbl.columns.map((c) => (
                        <th key={c} style={{ textAlign: 'left', padding: '8px 12px', borderBottom: '1px solid var(--border)' }}>
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tbl.rows.map((r, ri) => (
                      <tr key={ri}>
                        {r.map((cell, ci) => (
                          <td
                            key={ci}
                            style={{
                              padding: '7px 12px',
                              borderBottom: ri === tbl.rows.length - 1 ? 'none' : '1px solid var(--border)',
                            }}
                          >
                            {cell === null ? 'NULL' : String(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
