import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Code2, Expand, FileCode2, LayoutTemplate, Monitor, Smartphone, X } from 'lucide-react';
import type { ProgLanguage } from '../data/programmingCurriculum';
import type { AssembledProjectFile, ProjectScope } from '../services/projectFilesStore';
import { saveWorkspaceFile } from '../services/projectFilesStore';
import { CaptureProduct } from '../features/portfolio/CaptureProduct';
import type { CheckInput } from '../features/portfolio/model';
import { looksLikeHtml, makeStaticProjectPreview, type ProductBuild } from '../services/projectProduct';

interface Props {
  language: ProgLanguage;
  scope: ProjectScope;
  files: AssembledProjectFile[];
  result: ProductBuild | null;
  busy: boolean;
  stale: boolean;
  canRun: boolean;
  rootSlug: string;
  onRun: () => void;
  onOpenLearning: () => void;
  projectTitle?:string;
  portfolioChecks?:CheckInput[];
  pendingProject?: ReactNode;
  runControls?: ReactNode;
}
type DocumentText = { html: string; css: string };
type Draft = DocumentText & { baseHtml: string; baseCss: string };
type Size = 'desktop' | 'mobile';
const EXAMPLE_HTML = '<main class="panel">\n  <h1>Мои задачи</h1>\n  <p>План на сегодня</p>\n  <ul>\n    <li>Изучить тему</li>\n    <li>Проверить код</li>\n  </ul>\n  <button>Добавить задачу</button>\n</main>\n<link rel="stylesheet" href="styles.css">';
const EXAMPLE_CSS = 'body { background: #eaf3f0; color: #173c3b; }\n.panel { max-width: 520px; margin: 24px auto; padding: 24px; background: white; border-radius: 16px; }\nh1 { margin-top: 0; }\nli { padding: 8px; border-bottom: 1px solid #dfece7; }\nbutton { padding: 10px 16px; background: #075b59; color: white; border: 0; border-radius: 8px; }\n@media (max-width: 480px) { .panel { margin: 4px; padding: 16px; } }';
const plain = (value: string) => value.length <= 500000;
function loadDraft(key: string, saved: DocumentText): Draft {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) || 'null') as Partial<Draft> | null;
    if (draft && (['html','css','baseHtml','baseCss'] as const).every(k => typeof draft[k] === 'string' && plain(draft[k]!))) {
      return draft as Draft;
    }
  } catch { /* A session draft is optional; the actual saved source remains available. */ }
  return { ...saved, baseHtml: saved.html, baseCss: saved.css };
}
function isDirty(draft: Draft): boolean { return draft.html !== draft.baseHtml || draft.css !== draft.baseCss; }

function showCell(value: unknown): string {
  if (value === null) return 'NULL';
  if (typeof value === 'string') return value.slice(0, 1000);
  try { return (JSON.stringify(value) ?? String(value)).slice(0, 1000); }
  catch { return String(value).slice(0, 1000); }
}

function structuredResult(output: string): { columns: string[]; rows: string[][] } | null {
  if (!/^\s*[\[{]/.test(output)) return null;
  try {
    const value: unknown = JSON.parse(output);
    if (!value || typeof value !== 'object') return null;
    if (Array.isArray(value)) {
      if (value.length && value.slice(0, 100).every(row => row && typeof row === 'object' && !Array.isArray(row))) {
        const records = value.slice(0, 100) as Record<string, unknown>[];
        const columns = [...new Set(records.flatMap(row => Object.keys(row)))].slice(0, 12);
        if (columns.length) return { columns, rows: records.map(row => columns.map(c => Object.hasOwn(row, c) ? showCell(row[c]) : '')) };
      }
      return { columns: ['Значение'], rows: value.slice(0, 100).map(row => [showCell(row)]) };
    }
    return { columns: ['Поле', 'Значение'], rows: Object.entries(value).slice(0, 100).map(([k,v]) => [k, showCell(v)]) };
  } catch { return null; }
}

function DataTable({ columns, rows, label, testId }: { columns:string[]; rows: Array<Array<string | number | null>>; label:string; testId?:string }) {
  return <div className="project-preview-data" data-testid={testId}>
    <p className="project-muted">{label} · {rows.length} строк в предпросмотре.</p>
    <div className="project-table-scroll" tabIndex={0} role="region" aria-label="Таблица результата">
      <table><thead><tr>{columns.map((c,i) => <th scope="col" key={i}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r,i) => <tr key={i}>{r.map((v,j) => <td key={j}>{v === null ? 'NULL' : String(v)}</td>)}</tr>)}</tbody>
      </table>
    </div>
    <p className="project-muted">Показана ограниченная часть результата; исходный вывод доступен в деталях выполнения.</p>
  </div>;
}

export function ProjectVisualWorkspace({language, scope, files, result, busy, stale, canRun, rootSlug, onRun, onOpenLearning, pendingProject, runControls,projectTitle,portfolioChecks}: Props) {
  const localHtmlPath = rootSlug + '/workspace/index.html';
  const localCssPath = rootSlug + '/workspace/styles.css';
  const savedHtmlFile = files.find(f => f.origin === 'user' && f.path === localHtmlPath);
  const savedCssFile = files.find(f => f.origin === 'user' && f.path === localCssPath);
  const saved = { html: savedHtmlFile?.code ?? '', css: savedCssFile?.code ?? '' };
  const draftKey = 'spriq_product_web_draft_v1:' + JSON.stringify([scope.learnerScope, language.id, scope.projectId]);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(draftKey, saved));
  const [editing, setEditing] = useState(() => isDirty(draft));
  const [previewDraft, setPreviewDraft] = useState<DocumentText>({html:draft.html,css:draft.css});
  const [tab, setTab] = useState<'html'|'css'>('html');
  const [source, setSource] = useState<string>('auto');
  const [size, setSize] = useState<Size>('desktop');
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState(false);
  const [discarded, setDiscarded] = useState<Draft|null>(null);
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const dirty = isDirty(draft);
  const conflict = (draft.html !== draft.baseHtml && saved.html !== draft.baseHtml && saved.html !== draft.html) ||
    (draft.css !== draft.baseCss && saved.css !== draft.baseCss && saved.css !== draft.css);
  useEffect(() => {
    setDraft(old => ({
      html: old.html === old.baseHtml || old.html === saved.html ? saved.html : old.html,
      css: old.css === old.baseCss || old.css === saved.css ? saved.css : old.css,
      baseHtml: old.html === old.baseHtml || old.html === saved.html ? saved.html : old.baseHtml,
      baseCss: old.css === old.baseCss || old.css === saved.css ? saved.css : old.baseCss,
    }));
  }, [saved.html, saved.css]);
  useEffect(() => {
    try { if (isDirty(draft)) sessionStorage.setItem(draftKey, JSON.stringify(draft)); else sessionStorage.removeItem(draftKey); }
    catch { /* Draft remains in the current editor until explicitly saved. */ }
  }, [draftKey, draft]);

  useEffect(() => {
    const timer = window.setTimeout(() => setPreviewDraft({html:draft.html,css:draft.css}), 180);
    return () => window.clearTimeout(timer);
  }, [draft.html,draft.css]);

  useEffect(() => {
    if (busy) setSource('run');
  }, [busy]);

  useEffect(() => {
    if (expanded && dialog.current && !dialog.current.open) dialog.current.showModal();
    else if (!expanded && dialog.current?.open) dialog.current.close();
  }, [expanded]);
  function closeExpanded() {
    setExpanded(false);
    expandButton.current?.focus();
  }

  const otherHtml = files.filter(f => f.origin === 'user' && /\.html?$/i.test(f.path) && f.path !== localHtmlPath && Boolean(f.code.trim()));
  const hasWorkspace = Boolean(savedHtmlFile || savedCssFile || draft.html.trim() || draft.css.trim() || editing);
  const defaultSource = draft.html.trim() || editing || dirty ? 'workspace' : otherHtml[0]?.path ?? 'run';
  const visibleSource = source === 'auto' ? defaultSource :
    (source === 'workspace' && hasWorkspace) || source === 'run' || otherHtml.some(f=>f.path===source) ? source : defaultSource;
  const isWorkspace = visibleSource === 'workspace';
  const isRuntime = visibleSource === 'run';
  const htmlFile = otherHtml.find(f => f.path === visibleSource);
  const actualStyles = files.filter(f => f.origin === 'user' && /\.css$/i.test(f.path));
  const runtimeHtml = result && result.action === 'run' && (result.status === 'ok' || result.status === 'warn') && looksLikeHtml(result.stdout)
    ? result.stdout : '';
  const shownHtml = isWorkspace ? previewDraft.html : isRuntime ? runtimeHtml : htmlFile?.code ?? '';
  const src = useMemo(() => {
    if (!shownHtml.trim()) return null;
    const styles = actualStyles.map(f => ({path:f.path,code:f.code}));
    if (isWorkspace) {
      const i = styles.findIndex(f=>f.path===localCssPath);
      if (i>=0) styles[i]={path:localCssPath,code:previewDraft.css};
      else styles.push({path:localCssPath,code:previewDraft.css});
    }
    return makeStaticProjectPreview(shownHtml, isWorkspace ? localHtmlPath : isRuntime ? result?.entryPath : htmlFile?.path, styles);
  }, [shownHtml, files, isWorkspace, isRuntime, localHtmlPath, localCssPath, previewDraft.css, result?.entryPath, htmlFile?.path]);
  const data = isRuntime && result?.status === 'ok' && !src && !result.sqlTable
    ? structuredResult(result.stdout) : null;

  const hasDisplay = Boolean(src || (isRuntime && (result?.sqlTable?.columns.length || data || (result?.action === 'run' && result.stdout && ['ok','warn'].includes(result.status)))));
  const chooseSource = hasWorkspace || otherHtml.length > 0;

  function beginEdit() { setEditing(true); setSource('workspace'); setSaveMessage(''); }
  function update(field: keyof DocumentText, value: string) {
    setDiscarded(null);
    setDraft(old => ({ ...old, [field]: value }));
    setSource('workspace');
    setSaveMessage('');
  }
  function resetEditor() {
    setDiscarded(draft);
    setDraft({ ...saved, baseHtml:saved.html, baseCss:saved.css });
    setSaveMessage('Восстановлены сохранённые файлы.');
    setSaveError(false);
  }
  function applyExample() {
    setDiscarded(null);
    setEditing(true);
    setSource('workspace');
    setDraft(old=>({ ...old, html:EXAMPLE_HTML, css:EXAMPLE_CSS }));
    setSaveError(false);
    setSaveMessage('Учебный пример добавлен в черновик. Измените его под свою задачу; файлы пока не сохранены.');
  }
  function save() {
    setDiscarded(null);
    if (conflict) { setSaveError(true);setSaveMessage('Сохранённый файл изменился вне этого редактора. Загрузите актуальную версию, чтобы не потерять изменения.');return; }
    let baseHtml = draft.baseHtml, baseCss = draft.baseCss;
    const failures: string[] = [];
    for (const field of ['html','css'] as const) {
      if (draft[field]===saved[field]) {
        if(field==='html')baseHtml=draft.html;else baseCss=draft.css;
        continue;
      }
      try {
        saveWorkspaceFile(language.id,scope,field==='html'?'index.html':'styles.css',draft[field],(field==='html'?savedHtmlFile:savedCssFile)?.workspaceId);
        if (field==='html') baseHtml=draft.html;else baseCss=draft.css;
      } catch (error) {
        failures.push((field==='html'?'HTML':'CSS')+': '+(error instanceof Error?error.message:'не удалось сохранить'));
      }
    }
    setDraft(old=>({...old,baseHtml,baseCss}));
    setSaveError(failures.length>0);
    setSaveMessage(failures.length?failures.join(' · ')+' Несохранённые изменения остались в черновике.':'HTML/CSS сохранены в этом проекте. Они войдут в ZIP; прогресс обучения не изменён.');
  }

  function previewBody(modal=false) {
    if (src) return <>
      <div className="project-preview-canvas" data-preview-size={size}>
        <iframe key={visibleSource+(modal?':modal':'')} title={modal?'Увеличенное статическое представление':'Статическое представление вашего продукта'}
          sandbox="" referrerPolicy="no-referrer" srcDoc={src} data-testid={modal?'project-static-html-expanded':'project-static-html'}/>
      </div>
      <p className="project-preview-safety">Статический HTML/CSS · без скриптов, активных форм, внешних ресурсов и доступа к данным SPRIQ. Ограниченный размер предпросмотра (HTML 200 000, CSS 20 000 символов).</p>
    </>;
    if (isRuntime && busy) return <div className="project-preview-placeholder" role="status"><Code2 size={26}/><strong>Выполняем сохранённый код</strong><p>Фактический результат появится здесь после завершения проверки.</p></div>;
    if (isRuntime && result?.status==='error') return <div className="project-preview-placeholder project-preview-failure" role="alert"><strong>{result.action==='compile'?'Ошибка компиляции':'Ошибка выполнения'}</strong><p>Продукт не сформирован. Исправьте код и повторите запуск.</p>{result.stderr&&<pre>{result.stderr}</pre>}</div>;
    if (isRuntime && result?.status==='unavailable') return <div className="project-preview-placeholder" role="status"><strong>Среда выполнения недоступна</strong><p>Успешный запуск не подтверждён. Можно скачать проект или открыть статический интерфейс.</p></div>;
    if (isRuntime && result?.sqlTable?.columns.length) return <DataTable columns={result.sqlTable.columns} rows={result.sqlTable.rows} label="Реальные данные SQLite" testId={modal?undefined:'project-sql-table'}/>;
    if (isRuntime && data) return <DataTable {...data} label="Структурированные данные из фактического JSON-вывода" testId={modal?undefined:'project-json-table'}/>;
    if (isRuntime && result?.action==='run' && result.stdout) return <div className="project-preview-cli"><p className="project-muted">Фактический текстовый вывод приложения</p><pre data-testid={modal?undefined:'project-display-output'}>{result.stdout}</pre></div>;
    if (isRuntime && result?.action==='compile' && (result.status==='compiled'||result.status==='warn')) return <div className="project-preview-placeholder"><strong>{result.status==='compiled'?'Компиляция завершилась':'Компиляция требует проверки'}</strong><p>Приложение ещё не выполнено, поэтому визуальный или текстовый результат не сформирован.</p>{!runControls&&<button className="btn btn-primary" type="button" onClick={onRun}>Запустить сохранённый файл</button>}</div>;
    if (isRuntime && result && (result.status==='ok'||result.status==='warn')) return <div className="project-preview-placeholder"><strong>Программа завершилась без видимого результата</strong><p>Добавьте вывод, таблицу, HTML или JSON, если нужно показать результат пользователю.</p></div>;
    if (isRuntime && pendingProject) return pendingProject;
    return <div className="project-preview-placeholder" data-testid="project-preview-empty">
      <LayoutTemplate size={32}/><strong>{isRuntime && stale?'Результат устарел — запустите снова':isWorkspace?'Добавьте разметку HTML':canRun?'Проект готов к запуску':'Пока нет результата для показа'}</strong>
      <p>{isRuntime && stale?'Исходники, точка входа или состав запуска изменились. Старый результат скрыт, чтобы не вводить в заблуждение.':isWorkspace?'Введённый HTML появится в этом окне сразу. CSS подключается ссылкой на styles.css.':'Запустите свою программу. Здесь появится её интерфейс, таблица или текстовый вывод.'}</p>
      <div className="project-product-actions">
        {isRuntime && canRun && !runControls && <button className="btn btn-primary" type="button" disabled={busy} onClick={onRun}>Показать результат запуска</button>}
        {!canRun && !runControls && !editing && <button className="btn btn-ghost" type="button" onClick={onOpenLearning}>Перейти к обучению</button>}
      </div>
    </div>;
  }

  return <section className="card project-visual-workspace learning-state-enter" data-testid="project-visual-workspace">
    <header className="project-visual-head">
      <div><span className="learning-kicker"><LayoutTemplate size={15}/> ВАШ ПРОДУКТ</span><h2>Результат работы</h2><p className="project-muted">Ваш код и его результат.</p></div>
      <button type="button" className="btn btn-secondary" data-testid="project-editor-toggle" aria-expanded={editing}
        onClick={()=>editing?setEditing(false):beginEdit()}><FileCode2 size={16}/>{editing?'Скрыть редактор':'Редактор интерфейса'}</button>
    </header>
    <div className={'project-visual-grid'+(editing?' project-visual-editing':'')}>
      {editing && <section className="project-web-editor" aria-label="Редактор HTML и CSS">
        <div className="project-web-editor-head"><strong>Файлы интерфейса</strong><span className={'badge '+(dirty?'badge-warning':'badge-accent')}>{dirty?'Черновик · не сохранён':savedHtmlFile||savedCssFile?'Сохранённая версия':'Новый черновик'}</span></div>
        <p className="project-muted">Эти файлы относятся только к выбранному проекту и не засчитывают учебный этап. Чтобы применить CSS, добавьте в HTML <code>&lt;link rel="stylesheet" href="styles.css"&gt;</code>.</p>
        <div className="project-web-file-tabs" role="group" aria-label="Файлы интерфейса">
          <button type="button" className="btn btn-ghost" aria-pressed={tab==='html'} onClick={()=>setTab('html')}>index.html</button>
          <button type="button" className="btn btn-ghost" aria-pressed={tab==='css'} onClick={()=>setTab('css')}>styles.css</button>
        </div>
        <label htmlFor="project-web-source" className="project-web-source-label">{tab==='html'?'Разметка HTML':'Стили CSS'}</label>
        <textarea id="project-web-source" data-testid={'project-editor-'+tab} className="mono" spellCheck={false} autoCapitalize="off" autoCorrect="off"
          value={draft[tab]} maxLength={500000} rows={12} onChange={event=>update(tab,event.target.value)}/>
        {conflict && <p role="alert" className="project-web-error">Сохранённая версия поменялась вне этого окна. Загрузите актуальные файлы перед сохранением.</p>}
        <div className="project-product-actions">
          <button type="button" className="btn btn-primary" data-testid="project-save-web" disabled={!dirty||conflict} onClick={save}>Сохранить файлы</button>
          {(!draft.html.trim()&&!draft.css.trim())&&<button type="button" className="btn btn-secondary" data-testid="project-load-web-example" onClick={applyExample}>Начать с примера</button>}
          {discarded&&<button type="button" className="btn btn-ghost" onClick={()=>{setDraft(discarded);setDiscarded(null);setSaveError(false);setSaveMessage('Черновик восстановлен.');}}>Отменить сброс</button>}
          {dirty&&<button type="button" className="btn btn-ghost" onClick={resetEditor}>Вернуть сохранённое</button>}
        </div>
        {saveMessage&&<p role={saveError?'alert':'status'} className={saveError?'project-web-error':'project-muted'}>{saveMessage}</p>}
      </section>}
      <div className="project-preview-pane">
        {(chooseSource || hasDisplay) && <div className="project-preview-toolbar">
          {chooseSource && <div className="project-preview-source">
            <label htmlFor="project-preview-source">Источник</label>
            <select id="project-preview-source" data-testid="project-preview-source" value={visibleSource} onChange={e=>setSource(e.target.value)}>
              <option value="run">Вывод программы</option>
              {hasWorkspace&&<option value="workspace">{dirty?'HTML/CSS · черновик':'HTML/CSS · файлы интерфейса'}</option>}
              {otherHtml.map(f=><option key={f.path} value={f.path}>{f.path}</option>)}
            </select>
          </div>}
          {hasDisplay && <div className="project-preview-controls" role="group" aria-label="Размер предпросмотра">
            {src && <><button type="button" className="btn btn-ghost" aria-label="Широкий экран по доступной ширине" aria-pressed={size==='desktop'} onClick={()=>setSize('desktop')}><Monitor size={18}/></button>
            <button type="button" className="btn btn-ghost" aria-label="Мобильный экран 390 пикселей" aria-pressed={size==='mobile'} onClick={()=>setSize('mobile')}><Smartphone size={18}/></button></>}
            <button type="button" className="btn btn-ghost" aria-label="Увеличить предпросмотр" ref={expandButton} onClick={()=>setExpanded(true)}><Expand size={18}/></button>
          </div>}
        </div>}
        {isWorkspace&&<p className="project-preview-provenance">{dirty?'Черновик: ваши изменения видны сразу, но ещё не сохранены.':savedHtmlFile||savedCssFile?'Сохранённые файлы проекта: index.html и styles.css.':'Новый редактор; файлы пока не созданы.'}</p>}
        {isRuntime&&result&&<p className="project-preview-provenance">Выбранный запуск: <code>{result.entryPath}</code>{result.status==='warn'?' · есть предупреждения':''}</p>}
        {htmlFile&&<p className="project-preview-provenance">Сохранённый файл: <code>{htmlFile.path}</code></p>}
        {previewBody()}
        {isRuntime && runControls}
      </div>
    </div>
    <CaptureProduct scope={scope.learnerScope} input={{project:language.id+':'+scope.projectId,title:projectTitle??language.petProject.title,
      files,html:src,result:isRuntime?result:null,checks:portfolioChecks,width:size==='mobile'?390:820}}
      unavailable={busy?'Дождитесь окончания запуска.':isWorkspace&&dirty?'Сначала сохраните изменения HTML/CSS.':
        isWorkspace&&(previewDraft.html!==saved.html||previewDraft.css!==saved.css)?'Обновляем предпросмотр сохранённых файлов…':
        !hasDisplay?'Сначала покажите сохранённый интерфейс или запустите программу.':undefined}/>
    <dialog ref={dialog} className="project-preview-dialog" aria-label="Предпросмотр продукта" onClose={closeExpanded} onCancel={()=>setExpanded(false)}>
      <header><strong>Предпросмотр продукта</strong><button type="button" className="btn btn-ghost" aria-label="Закрыть увеличенный предпросмотр" onClick={closeExpanded}><X size={20}/></button></header>
      {expanded&&previewBody(true)}
    </dialog>
  </section>;
}
