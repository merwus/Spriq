import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { ProgLanguage } from '../data/programmingCurriculum';
import {
  assembleProjectFiles,
  getLanguageFiles,
} from '../services/projectFilesStore';
import { runSqlTask } from '../services/sqlRunner';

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
}

const BUILD_CACHE_KEY = 'spriq_last_compile_v1';

function readBuildCache(langId: string): CachedBuild | null {
  try {
    const raw = window.localStorage.getItem(BUILD_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CachedBuild>;
    return map[langId] ?? null;
  } catch {
    return null;
  }
}

function saveBuildCache(build: CachedBuild): void {
  try {
    const raw = window.localStorage.getItem(BUILD_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, CachedBuild>) : {};
    map[build.langId] = build;
    window.localStorage.setItem(BUILD_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function localStaticCheck(files: Array<{ path: string; code: string }>): {
  status: 'ok' | 'warn' | 'error';
  stdout: string;
  stderr: string;
  symbols: string[];
} {
  const symbols: string[] = [];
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

    const found = f.code.matchAll(
      /\b(?:def|class|func|fn|struct|interface|type|record)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
    );
    for (const m of found) {
      if (m[1] && !symbols.includes(m[1])) symbols.push(m[1]);
    }
    out.push(`[CHECK] ${f.path} (${f.code.split('\n').length} строк)`);
  }

  return {
    status: errors.length > 0 ? 'error' : 'ok',
    stdout: out.join('\n'),
    stderr: errors.join('\n'),
    symbols: symbols.slice(0, 24),
  };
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

  // Сохраняем ссылку на filesMap чтобы ESLint/TS видели актуальность
  useMemo(() => getLanguageFiles(language.id), [language.id, solvedIds]);

  // По умолчанию показываем ПОСЛЕДНИЙ запомненный результат сборки (без автокомпиляции!)
  const [build, setBuild] = useState<CachedBuild | null>(() => readBuildCache(language.id));
  const [compiling, setCompiling] = useState(false);

  async function handleCompile() {
    if (projectFiles.length === 0) return;
    setCompiling(true);
    const t0 = performance.now();

    let nextBuild: CachedBuild;

    if (language.id === 'sql') {
      const tables: SqlPreviewTable[] = [];
      const outLines: string[] = [];
      const errLines: string[] = [];
      let status: 'ok' | 'warn' | 'error' = 'ok';

      for (const f of projectFiles) {
        const res = await runSqlTask(f.code, f.code);
        const tag = f.origin === 'generated' ? 'сгенерировано' : 'создано пользователем';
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
        timestamp: new Date().toLocaleTimeString('ru-RU', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        status,
        engine: 'sql.js (SQLite WASM)',
        durationMs: Math.round(performance.now() - t0),
        compiledFiles: projectFiles.map((f) => f.path),
        userFileCount,
        generatedFileCount,
        stdout: outLines.join('\n'),
        stderr: errLines.join('\n'),
        symbols: [],
        sqlTables: tables,
      };
    } else {
      let handled = false;
      const payloadFiles = projectFiles.map((f) => ({ path: f.path, code: f.code }));
      try {
        const res = await fetch('/api/project/compile', {
          method: 'POST',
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
            symbols: string[];
          };
          nextBuild = {
            langId: language.id,
            timestamp: new Date().toLocaleTimeString('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
            status: data.status,
            engine: data.engine,
            durationMs: data.durationMs,
            compiledFiles: projectFiles.map((f) => f.path),
            userFileCount,
            generatedFileCount,
            stdout: data.stdout,
            stderr: data.stderr,
            symbols: data.symbols,
          };
          handled = true;
        }
      } catch {
        // Fallback to local static analyzer
      }

      if (!handled) {
        const local = localStaticCheck(payloadFiles);
        nextBuild = {
          langId: language.id,
          timestamp: new Date().toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          status: local.status,
          engine: 'local-static-checker (запустите backend для полного запуска)',
          durationMs: Math.round(performance.now() - t0),
          compiledFiles: projectFiles.map((f) => f.path),
          userFileCount,
          generatedFileCount,
          stdout: local.stdout,
          stderr: local.stderr,
          symbols: local.symbols,
        };
      }
    }

    saveBuildCache(nextBuild!);
    setBuild(nextBuild!);
    setCompiling(false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Панель управления компиляцией (запускается ТОЛЬКО по кнопке) */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <strong style={{ fontSize: 16, display: 'block' }}>{language.petProject.title}</strong>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {projectFiles.length === 0
              ? 'Пока нет пройденных этапов. Выполните первый этап в разделе «Обучение».'
              : build
                ? `Последняя сборка: ${build.timestamp} (${build.durationMs} мс) • всего файлов: ${build.compiledFiles.length} (ваших: ${build.userFileCount ?? userFileCount}, сгенерировано: ${build.generatedFileCount ?? generatedFileCount})`
                : `Готово к компиляции всех файлов проекта: ${projectFiles.length} (ваших: ${userFileCount}, сгенерировано: ${generatedFileCount}).`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
                  <Loader2 size={15} className="spin" /> Компиляция…
                </>
              ) : build ? (
                <>
                  <RefreshCw size={15} /> Пересобрать
                </>
              ) : (
                <>
                  <Play size={15} /> Скомпилировать и запустить
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Окно последнего скомпилированного результата */}
      {build && (
        <div className="card" style={{ padding: 0, overflow: 'hidden', border: '1px solid #2a2f38' }}>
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
                Вывод продукта ({build.engine})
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
                {build.status === 'ok' ? 'Сборка успешна' : build.status === 'warn' ? 'С предупреждением' : 'Ошибка'}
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
                  Собранные модули / символы:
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

      {/* Живой sandboxed iframe предпросмотр (для TypeScript / React / веб-проектов и любых модулей) */}
      {build && language.id !== 'sql' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 14px', background: 'var(--surface-subtle)', borderBottom: '1px solid var(--border)', fontSize: 12.5 }}>
            <strong>Живой предпросмотр продукта (sandbox iframe)</strong>
            <span className="badge mono">{projectFiles.length} файлов</span>
          </div>
          <iframe
            title={`Предпросмотр ${language.petProject.title}`}
            sandbox="allow-scripts"
            style={{ width: '100%', height: 260, border: 'none', background: '#ffffff', display: 'block' }}
            srcDoc={`<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
              body{font-family:Inter,system-ui,sans-serif;margin:0;padding:18px;background:#f8fafc;color:#0f172a}
              .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
              .pill{background:#0f766e;color:#fff;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px}
              .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
              .box{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px}
              .sym{font-family:monospace;font-size:12px;color:#0f766e;font-weight:700}
              .meta{font-size:11px;color:#64748b;margin-top:3px}
              button{margin-top:12px;background:#0f172a;color:#fff;border:none;border-radius:8px;padding:7px 12px;cursor:pointer;font-size:12px}
              #log{margin-top:10px;font-family:monospace;font-size:11px;color:#334155;background:#f1f5f9;padding:8px 10px;border-radius:8px}
            </style></head><body>
              <div class="hdr">
                <div><div style="font-weight:800;font-size:16px">${language.petProject.title.replace(/[<>&"]/g, '')}</div>
                <div style="font-size:12px;color:#64748b">${language.name} • Сборка ${build.timestamp} (${build.durationMs} мс)</div></div>
                <span class="pill">${build.status === 'ok' ? 'LIVE' : build.status.toUpperCase()}</span>
              </div>
              <div class="grid">
                ${(build.symbols.length > 0 ? build.symbols : projectFiles.map((f) => f.path.split('/').pop() ?? f.path))
                  .slice(0, 12)
                  .map(
                    (s) => `<div class="box"><div class="sym">${s.replace(/[<>&"]/g, '')}</div><div class="meta">активный модуль</div></div>`,
                  )
                  .join('')}
              </div>
              <button onclick="document.getElementById('log').textContent='Интерактивный вызов выполнен: ' + new Date().toLocaleTimeString()">Протестировать отклик</button>
              <div id="log">Готово: файлов пользователя — ${build.userFileCount}, автогенерировано — ${build.generatedFileCount}</div>
            </body></html>`}
          />
        </div>
      )}

      {/* Живые таблицы SQLite (если SQL-проект скомпилирован) */}
      {build?.sqlTables && build.sqlTables.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {build.sqlTables.map((tbl) => (
            <div key={tbl.filename} className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="mono" style={{ padding: '9px 14px', fontSize: 12, fontWeight: 700, background: 'var(--surface-subtle)', borderBottom: '1px solid var(--border)' }}>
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
                          <td key={ci} style={{ padding: '7px 12px', borderBottom: ri === tbl.rows.length - 1 ? 'none' : '1px solid var(--border)' }}>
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
