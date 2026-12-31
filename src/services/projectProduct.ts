import type { ProgLangId, ProgLanguage } from '../data/programmingCurriculum';
import type { AssembledProjectFile, ProjectScope } from './projectFilesStore';
import { runSandboxCode, type SandboxRunResult } from './codeSandbox';

export type ProjectBuildStatus = 'ok' | 'compiled' | 'warn' | 'error' | 'unavailable';
export type ProjectBuildAction = 'run' | 'compile';
export interface ProjectSqlTable {
  columns: string[];
  rows: Array<Array<string | number | null>>;
}
export interface ProductBuild {
  version: 3;
  fingerprint: string;
  entryPath: string;
  action: ProjectBuildAction;
  includeProjectFiles: boolean;
  timestamp: string;
  status: ProjectBuildStatus;
  engine: string;
  durationMs: number;
  stdout: string;
  stderr: string;
  checkedPaths: string[];
  sqlTable?: ProjectSqlTable;
}

export const PRODUCT_CACHE_PREFIX = 'spriq_last_compile_v3:';
export function productCacheKey(lang: ProgLangId, scope: ProjectScope): string {
  return PRODUCT_CACHE_PREFIX + JSON.stringify([scope.learnerScope, lang, scope.projectId]);
}

// A file revision includes the actual saved path, text, provenance, ordered entry graph and scaffold.
export function productSnapshot(files: AssembledProjectFile[]): string {
  return JSON.stringify(files.map(file => [file.path, file.origin, file.code, file.topicIndex, file.verification ?? null, file.assisted ?? false]));
}

export async function productFingerprint(snapshot: string): Promise<string | null> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(snapshot));
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Without a trustworthy digest, only the present component instance can use its in-memory result.
    return null;
  }
}

function boundedText(value: unknown, length = 20000): string {
  return typeof value === 'string' ? value.slice(0, length) : '';
}

function normalizeTable(value: unknown): ProjectSqlTable | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { columns, rows } = value as Partial<ProjectSqlTable>;
  if (!Array.isArray(columns) || !columns.length || !columns.every(c => typeof c === 'string') || !Array.isArray(rows)) return undefined;
  const safeColumns = columns.slice(0, 40).map(c => c.slice(0, 300));
  return {
    columns: safeColumns,
    rows: rows.slice(0, 100).filter(Array.isArray).map(row => row.slice(0, safeColumns.length).map(cell =>
      cell === null || typeof cell === 'number' ? cell : boundedText(cell, 1000))),
  };
}

export function readProductBuild(key: string): ProductBuild | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null') as Partial<ProductBuild> | null;
    if (!value || value.version !== 3 || typeof value.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.fingerprint) ||
        typeof value.entryPath !== 'string' || typeof value.timestamp !== 'string' ||
        !['run', 'compile'].includes(value.action ?? '') ||
        !['ok', 'compiled', 'warn', 'error', 'unavailable'].includes(value.status ?? '') ||
        !Array.isArray(value.checkedPaths) || !value.checkedPaths.every(p => typeof p === 'string')) return null;
    // Explicit allowlist: never hydrate executableSrcDoc or arbitrary markup from any cache.
    return {
      version: 3, fingerprint: value.fingerprint, entryPath: boundedText(value.entryPath, 500),
      timestamp: boundedText(value.timestamp, 80), action: value.action!, includeProjectFiles: value.includeProjectFiles === true, status: value.status!,
      engine: boundedText(value.engine, 200), durationMs: Math.max(0, Math.round(Number(value.durationMs) || 0)),
      stdout: boundedText(value.stdout), stderr: boundedText(value.stderr, 12000),
      checkedPaths: value.checkedPaths.slice(0, 150).map(p => boundedText(p, 500)), sqlTable: normalizeTable(value.sqlTable),
    };
  } catch { return null; }
}

export function saveProductBuild(key: string, value: ProductBuild): void {
  if (!/^[a-f0-9]{64}$/.test(value.fingerprint)) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Build result remains visible in memory if storage is disabled/full. */ }
}

export function isBrowserProjectLanguage(lang: ProgLangId): lang is 'typescript' | 'python' | 'sql' {
  return lang === 'typescript' || lang === 'python' || lang === 'sql';
}

export function savedRunnableFiles(lang: ProgLangId, files: AssembledProjectFile[]): AssembledProjectFile[] {
  const pattern: Record<ProgLangId, RegExp> = {
    python: /\.py$/i, typescript: /\.(?:tsx?|jsx?|mjs|cjs)$/i, sql: /\.sql$/i, go: /\.go$/i,
    rust: /\.rs$/i, cpp: /\.(?:cpp|cc|cxx|c)$/i, java: /\.java$/i,
  };
  return files.filter(file => file.origin === 'user' && pattern[lang].test(file.path) && Boolean(file.code.trim()));
}

export type BuildOutput = Pick<ProductBuild, 'status' | 'engine' | 'durationMs' | 'stdout' | 'stderr' | 'checkedPaths' | 'sqlTable'>;

export function fromSandbox(result: SandboxRunResult, checkedPaths: string[]): BuildOutput {
  const trustworthy = result.verification === 'executed';
  const sqlTable = normalizeTable((result as SandboxRunResult & { sqlTable?: ProjectSqlTable }).sqlTable);
  return {
    status: !trustworthy ? 'unavailable' : result.ok && result.exitCode === 0 ? (result.stderr.trim() ? 'warn' : 'ok') : 'error',
    engine: boundedText(result.engine, 200), durationMs: result.durationMs, stdout: boundedText(result.stdout),
    stderr: boundedText(result.stderr, 12000), checkedPaths: trustworthy ? checkedPaths : [], sqlTable: trustworthy ? sqlTable : undefined,
  };
}

interface NativeResult {
  status?: 'ok' | 'warn' | 'error';
  available?: boolean;
  verified?: boolean;
  ok?: boolean;
  exitCode?: number | null;
  engine?: string;
  stdout?: string;
  stderr?: string;
  durationMs?: number;
  reason?: string;
  timedOut?: boolean;
  truncated?: boolean;
  action?: string;
}

export async function executeProductEntry(
  lang: ProgLangId,
  files: AssembledProjectFile[],
  entryPath: string,
  action: ProjectBuildAction,
  signal: AbortSignal,
  includeProjectFiles = false,
): Promise<BuildOutput> {
  const t0 = performance.now();
  const actual = savedRunnableFiles(lang, files);
  const entry = actual.find(f => f.path === entryPath);
  const unavailable = (message: string): BuildOutput => ({
    status: 'unavailable', engine: 'Среда выполнения', durationMs: Math.round(performance.now() - t0),
    stdout: '', stderr: message, checkedPaths: [],
  });
  if (!entry || signal.aborted) return unavailable('Выбранный сохранённый файл недоступен.');

  try {
    if (isBrowserProjectLanguage(lang)) {
      // Python and TS runners use the virtual saved file graph (actual dependencies only).
      // SQL executes a single query file against its own isolated training database.
      // Other language snapshots are not automatically concatenated into a fabricated app.
      const payload = (lang === 'sql' || !includeProjectFiles ? [entry] : actual).map(f => ({ path: f.path, code: f.code }));
      const result = await runSandboxCode(lang, entry.code, undefined, { files: payload, entryPath, signal });
      return fromSandbox(result, payload.map(f => f.path));
    }
    // Independent exercises do not automatically become the route's integrated project.
    return await executeNativeProjectFiles(lang, (includeProjectFiles ? actual : [entry]).map(file => ({path:file.path,code:file.code})), entryPath, action, signal);
  } catch {
    return unavailable(signal.aborted ? 'Проверка отменена.' : 'Среда выполнения не ответила. Повторите попытку или проверьте код локально.');
  }
}


/** Actual isolated native runtime for coherent, user-authored workspaces (including support manifests). */
export async function executeNativeProjectFiles(
  lang: ProgLangId, files: {path:string;code:string}[], entryPath:string,
  action:ProjectBuildAction, signal:AbortSignal, stdin='', allowSingleGuest=false,
):Promise<BuildOutput> {
  const started=performance.now();
  const unavailable=(message:string):BuildOutput=>({status:'unavailable',engine:'Изолированный компилятор',durationMs:Math.round(performance.now()-started),stdout:'',stderr:message,checkedPaths:[]});
  try {
    const single=allowSingleGuest&&files.length===1&&files[0].path===entryPath;
    const response=await fetch(single?'/api/code/run':'/api/project/compile',{
      method:'POST',credentials:'include',signal:AbortSignal.any([signal,AbortSignal.timeout(60000)]),
      headers:{'Content-Type':'application/json'},body:JSON.stringify(single?{lang,code:files[0].code,action,stdin}:{lang,files,action,entryPath,stdin}),
    });
    if(!response.ok)return unavailable(response.status===401||response.status===403
      ? 'Для изолированной компиляции на сервере войдите в аккаунт.'
      : 'Изолированная среда компиляции недоступна (HTTP '+response.status+').');
    const data=await response.json() as NativeResult;
    if(data.available!==true)return unavailable(boundedText(data.stderr||data.reason,12000)||'Изолированный компилятор недоступен. Скачайте проект и проверьте его локально.');
    if(data.action && data.action!==action)return unavailable('Среда вернула результат другого действия; выполнение не подтверждено.');
    const failed=data.status==='error'||data.ok===false||data.timedOut===true||data.truncated===true||(typeof data.exitCode==='number'&&data.exitCode!==0);
    const verified=data.verified===true&&data.ok===true&&data.exitCode===0&&!failed;
    const status:ProjectBuildStatus=failed?'error':verified&&(data.status==='ok'||single&&data.status===undefined)?(action==='compile'?'compiled':'ok'):'warn';
    return {status,engine:boundedText(data.engine,200)||'Изолированный компилятор',durationMs:Math.round(performance.now()-started),
      stdout:boundedText(data.stdout),stderr:boundedText(data.stderr||data.reason,12000),checkedPaths:files.map(f=>f.path)};
  }catch{return unavailable(signal.aborted?'Проверка отменена.':'Среда выполнения не ответила. Повторите попытку или проверьте код локально.');}
}
// Only inert, sanitized markup actually provided by the learner can be previewed; no simulated product.
const STATIC_TAGS = new Set(('article aside b blockquote br button caption code dd details div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i input label legend li main mark nav ol option optgroup p pre s section select small span strong sub summary sup table tbody td th thead tfoot textarea time tr u ul').split(' '));
const DROP_TAGS = new Set(('script link iframe frame object embed svg math canvas audio video source picture img map area meta base noscript template applet portal foreignobject title').split(' '));
const STATIC_CSP = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'";
const ACTIVE_CSS = /url\s*\(|@import|image-set\s*\(|expression\s*\(|-moz-binding|behavior\s*:/i;
export function safeCss(raw: string): string {
  const clipped = raw.slice(0, 20000);
  // '<' can terminate a style element; '>' is a valid child selector. CSP independently denies all remote resources.
  if (clipped.includes('<')) return '';
  if (!ACTIVE_CSS.test(clipped)) return clipped;
  // Constructable sheets remain detached, so parsing a rule cannot load data. Keep unrelated safe rules when possible.
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(clipped);
    return Array.from(sheet.cssRules).map(rule=>rule.cssText).filter(rule=>!ACTIVE_CSS.test(rule)&&!rule.includes('<')).join('\n');
  } catch { return ''; }
}

export function looksLikeHtml(value: string): boolean {
  return /^\s*(?:<!doctype\s+html\b|<html\b|<(?:main|article|section|div|h[1-6]|table|p|form|header|footer|nav|ul|ol|button|span|style|input|label|aside|figure)\b)/i.test(value);
}

export interface SavedPreviewSource { path: string; code: string }
function localStylesheet(basePath: string, href: string, styles: SavedPreviewSource[]): string {
  // Resolve only exact, local, authored CSS files. Do not fetch a URL, even a same-origin URL.
  if (!href || href.length > 500 || !/^[A-Za-z0-9_.\/-]+$/.test(href) || href.startsWith('/') || href.includes('//')) return '';
  const base = basePath.split('/').slice(0, -1);
  const stack = [...base];
  for (const part of href.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { if (stack.length <= 1) return ''; stack.pop(); }
    else stack.push(part);
  }
  const path = stack.join('/');
  return /\.css$/i.test(path) ? safeCss(styles.find(f => f.path === path)?.code || '') : '';
}

export function makeStaticProjectPreview(html: string, basePath = '', styles: SavedPreviewSource[] = []): string {
  // A template's contents stay inert in the parent document during parsing.
  const source = document.createElement('template');
  source.innerHTML = html.slice(0, 200000);
  const target = document.createElement('template');
  let nodes = 0;
  let cssBudget = 60000;
  function appendStyle(css: string, dst: Node): void {
    const text=css.slice(0,cssBudget); cssBudget-=text.length; if (!text) return;
    const style=document.createElement('style'); style.textContent=text; dst.appendChild(style);
  }
  function copy(src: Node, dst: Node, depth = 0): void {
    if (depth > 40 || ++nodes > 4000) return;
    if (src.nodeType === Node.TEXT_NODE) {
      dst.appendChild(document.createTextNode(src.textContent || ''));
      return;
    }
    if (!(src instanceof Element)) return;
    const tag = src.tagName.toLowerCase();
    if (tag === 'link') {
      if ((src.getAttribute('rel') || '').toLowerCase().split(/\s+/).includes('stylesheet')) {
        const css = localStylesheet(basePath, src.getAttribute('href') || '', styles);
        appendStyle(css,dst);
      }
      return;
    }
    if (DROP_TAGS.has(tag)) return;
    if (tag === 'style') {
      const css = safeCss(src.textContent || '');
      appendStyle(css,dst);
      return;
    }
    // Unknown tags (including links) render their text/children, never their attributes or URL.
    const el = STATIC_TAGS.has(tag) ? document.createElement(tag === 'form' ? 'div' : tag) : null;
    const parent = el || dst;
    if (el) {
      for (const attr of ['class', 'id', 'title', 'lang', 'dir', 'colspan', 'rowspan', 'open']) {
        const value = src.getAttribute(attr); if (value !== null) el.setAttribute(attr, value.slice(0, 500));
      }
      const style = safeCss(src.getAttribute('style') || '');
      if (style) el.setAttribute('style', style);
      if (['button', 'input', 'select', 'textarea'].includes(tag)) el.setAttribute('disabled', '');
      if (tag === 'input') {
        const type = src.getAttribute('type') || 'text';
        el.setAttribute('type', ['text','number','range','date','checkbox','radio','email','search','password','tel','color'].includes(type) ? type : 'text');
        for (const attr of ['value', 'placeholder', 'min', 'max', 'step']) {
          const value = src.getAttribute(attr); if (value !== null && type !== 'password') el.setAttribute(attr, value.slice(0, 500));
        }
        if (src.hasAttribute('checked')) el.setAttribute('checked', '');
      }
      if (tag === 'option' && src.hasAttribute('selected')) el.setAttribute('selected', '');
      dst.appendChild(el);
    }
    for (const child of Array.from(src.childNodes)) copy(child, parent, depth + 1);
  }
  for (const child of Array.from(source.content.childNodes)) copy(child, target.content);
  return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
    STATIC_CSP + '"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:12px;overflow-wrap:anywhere;max-width:100%;font-family:system-ui,sans-serif;}table{border-collapse:collapse;max-width:100%;}th,td{border:1px solid #bbb;padding:4px;}pre{white-space:pre-wrap;}</style></head><body>' +
    target.innerHTML + '</body></html>';
}

export function projectExportReadme(language: ProgLanguage, files: AssembledProjectFile[]): string {
  const codeFiles = files.filter(f => f.origin === 'user');
  const generated = files.length - codeFiles.length;
  const instructions: Record<ProgLangId, string> = {
    python: 'Установите Python 3. Запускайте выбранный .py-файл; зависимости и импорты проверьте отдельно.',
    typescript: 'Установите Node.js и TypeScript. Выполните проверку типов и настройте сборку/запуск для нужной точки входа. Для DOM и UI понадобится соответствующая локальная среда.',
    sql: 'Откройте .sql-файлы в SQLite. Установите нужную схему и данные перед выполнением запросов; учебная база SPRIQ не экспортируется.',
    go: 'Установите Go. Для самостоятельного этапа используйте go run с выбранным файлом, для приложения создайте или проверьте go.mod и пакеты.',
    rust: 'Установите Rust. Самостоятельный этап проверьте rustc, для проекта подготовьте Cargo.toml и модули, затем cargo check/test/run.',
    cpp: 'Установите компилятор C++ и необходимые библиотеки. Соберите выбранный исходник или подготовьте CMakeLists.txt для единой сборки.',
    java: 'Установите JDK. Проверьте соответствие имён файлов публичным классам, пакеты и зависимости; скомпилируйте javac или настройте Maven/Gradle.',
  };
  return [
    '# ' + language.petProject.title, '',
    'Снимок учебного проекта SPRIQ на ' + language.name + '.', '',
    'Сохранённые файлы учащегося: ' + codeFiles.length + '. Каркасы/заготовки: ' + generated + '.',
    'Этапы могут быть самостоятельными снимками, а не связанным приложением. Экспорт не подтверждает компиляцию или готовность продукта.',
    '', '## Содержимое',
    ...files.map(f => '- ' + f.path + ' — ' + (f.origin === 'generated' ? 'каркас, не выполненная работа' : 'сохранённый код' +
      (f.verification === 'executed' ? ' (проверен в учебной задаче)' : f.verification === 'type-checked' ? ' (проверен компилятором без выполнения)' : f.verification === 'manual' ? ' (ручная отметка)' : ' (проверка не подтверждена)') + (f.assisted ? ', с подсказкой/примером' : ''))),
    '', '## Локальный запуск', instructions[language.id], ...(files.some(f=>f.origin==='user'&&f.workspacePath==='index.html') ? ['Откройте workspace/index.html в браузере для просмотра созданного вами статического интерфейса. Он не подключён автоматически к серверному коду проекта.'] : []), '',
    '## Перед публикацией', '- [ ] Дописать все каркасы и связать модули.', '- [ ] Установить реальные зависимости и конфигурацию.',
    '- [ ] Проверить интеграцию, обработку ошибок, граничные случаи и тесты.', '- [ ] Убедиться, что в файлах нет секретов и приватных данных.',
  ].join('\n');
}
