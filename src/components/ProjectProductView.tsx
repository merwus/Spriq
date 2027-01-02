import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Download, FileCode2, Loader2, Play, RefreshCw, ShieldCheck, Terminal, XCircle } from 'lucide-react';
import type { ProgLanguage } from '../data/programmingCurriculum';
import type { ProjectRoutePlan } from '../data/projectRoutes/types';
import { ProjectRouteProductView } from './ProjectRouteProductView';
import { getProjectRootSlug } from '../data/petProjectTrees';
import { assembleProjectFiles, type ProjectScope } from '../services/projectFilesStore';
import type { CustomPetPreset } from '../services/customPetProjectsStore';
import { normalizeProjectScope } from '../services/projectStorageScope';
import { triggerDownloadZip } from '../services/projectZipExport';
import {
  executeProductEntry, isBrowserProjectLanguage,
  productCacheKey, projectExportReadme, productFingerprint, productSnapshot, readProductBuild,
  savedRunnableFiles, saveProductBuild, type ProductBuild, type ProjectBuildAction,
} from '../services/projectProduct';
import { ProjectVisualWorkspace } from './ProjectVisualWorkspace';
import './projectProduct.css';

interface ProjectProductViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  scope?: ProjectScope;
  customPreset?: CustomPetPreset | null;
  route?: ProjectRoutePlan;
  autoPreview?:boolean;
  onAutoPreviewConsumed?:()=>void;
  onOpenRouteCheckpoint?: (checkpointId: string) => void;
  onOpenLearning: () => void;
  onOpenTopicPractice: (topicId: string) => void;
}

const BUILD_LABEL = {
  ok: 'Выполнено без ошибки', compiled: 'Скомпилировано', warn: 'Требуется проверка',
  error: 'Ошибка', unavailable: 'Среда недоступна',
} as const;

export function ProjectProductView(props: ProjectProductViewProps) {
  const scope = normalizeProjectScope(props.language.id, props.scope);
  if (props.route) {
    if(props.route.langId!==props.language.id||props.route.projectId!==scope.projectId)
      return <section className="card" role="alert">Маршрут не соответствует выбранному проекту. Запуск заблокирован, чтобы не смешать исходники.</section>;
    return <ProjectRouteProductView key={JSON.stringify([scope.learnerScope,scope.projectId,props.route.langId])}
      language={props.language} solvedIds={props.solvedIds} scope={scope} route={props.route}
      onOpenLearning={props.onOpenLearning} onOpenRouteCheckpoint={props.onOpenRouteCheckpoint} autoPreview={props.autoPreview} onAutoPreviewConsumed={props.onAutoPreviewConsumed}/>;
  }
  const key = productCacheKey(props.language.id, scope);
  // A switched project or account cannot inherit an old run, preview, output, or cancellation token.
  return <ProjectProductInner key={key} {...props} scope={scope} cacheKey={key} />;
}

function ProjectProductInner({
  language, solvedIds, scope, customPreset, onOpenLearning, onOpenTopicPractice, cacheKey,
}: ProjectProductViewProps & { scope: ProjectScope; cacheKey: string }) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = (event: Event) => {
      if (event.type === 'spriq:project-files-changed') {
        const detail = (event as CustomEvent<Partial<ProjectScope> & { langId?: string }>).detail;
        if (detail && (detail.learnerScope !== scope.learnerScope || detail.projectId !== scope.projectId || detail.langId !== language.id)) return;
      }
      setRevision(r => r + 1);
    };
    window.addEventListener('spriq:project-files-changed', refresh);
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('spriq:project-files-changed', refresh);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [scope.learnerScope, scope.projectId, language.id]);

  const assembled = useMemo(() => assembleProjectFiles(language, solvedIds, scope, customPreset),
    [language, solvedIds, scope.learnerScope, scope.projectId, customPreset, revision]);
  const files = assembled.files;
  const rootSlug = getProjectRootSlug(language.id, language.petProject.title, scope.projectId);
  const actualCount = files.filter(f => f.origin === 'user').length;
  const scaffoldCount = files.length - actualCount;
  const actualRunnable = useMemo(() => savedRunnableFiles(language.id, files), [language.id, files]);
  const [entry, setEntry] = useState('');
  const [withFiles, setWithFiles] = useState(false);
  const includeProjectFiles = language.id !== 'sql' && actualRunnable.length > 1 && withFiles;
  const entryPath = actualRunnable.some(f => f.path === entry) ? entry : (actualRunnable.findLast(f => f.topicIndex >= 0) ?? actualRunnable.at(-1))?.path ?? '';
  const selectedFile = actualRunnable.find(f => f.path === entryPath);
  const isBrowser = isBrowserProjectLanguage(language.id);
  const snapshot = useMemo(() => productSnapshot(files), [files]);
  const [digest, setDigest] = useState<{ snapshot: string; value: string | null } | null>(null);
  const [build, setBuild] = useState<ProductBuild | null>(() => readProductBuild(cacheKey));
  const [runSnapshot, setRunSnapshot] = useState<string | null>(null);
  const [running, setRunning] = useState<ProjectBuildAction | null>(null);
  const activeRun = useRef<AbortController | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let current = true;
    void productFingerprint(snapshot).then(value => {
      if (current) setDigest({ snapshot, value });
    });
    return () => {
      current = false;
      activeRun.current?.abort();
      activeRun.current = null;
    };
  }, [snapshot]);

  useEffect(() => {
    // When the saved code changes, cancel the pending run instead of claiming a result for the new revision.
    setRunning(null);
  }, [snapshot, entryPath, includeProjectFiles]);

  const fingerprint = digest?.snapshot === snapshot ? digest.value : null;
  const fresh = !!build && (runSnapshot === snapshot || (!!fingerprint && build.fingerprint === fingerprint));
  const verifyingCache = !!build && runSnapshot === null && digest?.snapshot !== snapshot;
  const buildIsForSelected = fresh && build?.entryPath === entryPath && build.includeProjectFiles === includeProjectFiles;
  const terminalResult = buildIsForSelected && !running ? build : null;
  const stale = !!build && !fresh && !verifyingCache;
  function cancelRun() {
    activeRun.current?.abort();
    activeRun.current = null;
    setRunning(null);
    setMessage('Проверка отменена. Сохранённые файлы не изменены.');
  }

  async function handleBuild(action: ProjectBuildAction) {
    if (!selectedFile || activeRun.current) return;
    const controller = new AbortController();
    activeRun.current = controller;
    setRunning(action);
    setMessage('');
    try {
      const currentFingerprint = fingerprint ?? await productFingerprint(snapshot);
      if (controller.signal.aborted) return;
      const result = await executeProductEntry(language.id, files, selectedFile.path, action, controller.signal, includeProjectFiles);
      if (controller.signal.aborted || activeRun.current !== controller) return;
      const next: ProductBuild = {
        version: 3, fingerprint: currentFingerprint || '', entryPath: selectedFile.path, action, includeProjectFiles,
        timestamp: new Date().toISOString(), ...result,
      };
      saveProductBuild(cacheKey, next);
      setRunSnapshot(snapshot);
      setBuild(next);
    } finally {
      if (activeRun.current === controller) {
        activeRun.current = null;
        setRunning(null);
      }
    }
  }

  function handleExportZip() {
    if (!files.length) return;
    try {
      const entries = files.map(f => ({ path: f.path, content: f.code }));
      const used = new Set(entries.map(f => f.path.toLowerCase()));
      let docPath = rootSlug + '/README.md';
      for (let n = 1; used.has(docPath.toLowerCase()); n++) docPath = rootSlug + '/SPRIQ_EXPORT_' + n + '.md';
      entries.push({ path: docPath, content: projectExportReadme(language, files) });
      triggerDownloadZip(rootSlug + '.zip', entries);
      setMessage('ZIP подготовлен. README описывает происхождение файлов и ограничения запуска.');
    } catch (error) {
      setMessage('Не удалось подготовить ZIP: ' + (error instanceof Error ? error.message : 'проверьте имена файлов.'));
    }
  }

  return (
    <div className="project-product">
      <ProjectVisualWorkspace projectTitle={language.petProject.title} language={language} scope={scope} files={files} rootSlug={rootSlug}
        result={buildIsForSelected && !running ? terminalResult : null} busy={Boolean(running)} stale={stale || Boolean(fresh && !buildIsForSelected)}
        canRun={Boolean(selectedFile)} onRun={()=>void handleBuild('run')} onOpenLearning={onOpenLearning}/>

      <section className="card project-product-head">
        <div className="project-product-heading">
          <strong className="project-product-title">Файлы проекта</strong>
          <p>{actualCount} сохранённых файлов · {scaffoldCount} каркасов.</p><details className="route-command-details"><summary>Каталог проекта</summary><p><code>{rootSlug}/</code></p></details>
        </div>
        <div className="project-product-actions">
          {files.length > 0 && <button type="button" className="btn btn-secondary" onClick={handleExportZip} data-testid="project-export">
            <Download size={15}/> Скачать ZIP + README
          </button>}
          <button type="button" className="btn btn-secondary" onClick={onOpenLearning}>Открыть обучение <ArrowRight size={15}/></button>
        </div>
      </section>

      <section className="card-subtle project-readiness">
        <h3><ShieldCheck size={17}/> Состояние учебного проекта</h3>
        <div className="project-product-badges">
          <span className="badge badge-accent">Сохранено вами: {actualCount}</span>
          <span className="badge badge-warning">Каркасы: {scaffoldCount}</span>
          <span className="badge">Этапов в плане: {language.topics.length}</span>
        </div>
        <p>Сохранение этапа не означает, что весь проект готов. Каркасы нужны для структуры, но не считаются реализованными, не запускаются вместо вашего кода и отмечены в ZIP. </p>
        {files.length > 0 && <details className="project-file-inventory">
          <summary>Состав экспорта ({files.length} файлов)</summary>
          <ul>{files.map((file, i) => <li key={file.path + ':' + i}>
            <div className="project-inventory-info"><code>{file.path}</code>
              <span className={'badge ' + (file.origin === 'user' ? 'badge-accent' : 'badge-warning')}>
                {file.origin === 'generated' ? 'Каркас' : file.verification === 'executed' ? 'Сохранён · проверен в задаче' :
                  file.verification === 'type-checked' ? 'Сохранён · компилятор, без запуска' : file.workspaceId ? 'Сохранён · рабочая область' : file.verification === 'manual' ? 'Сохранён · ручная отметка' : 'Сохранён · без подтверждения'}
                {file.origin === 'user' && file.assisted ? ' · с подсказкой' : ''}
              </span>
            </div>
            {file.topicIndex >= 0 && language.topics[file.topicIndex] && <button type="button" className="btn btn-ghost btn-sm"
              onClick={() => onOpenTopicPractice(language.topics[file.topicIndex].id)}>Открыть этап <ArrowRight size={14}/></button>}
          </li>)}</ul>
        </details>}
      </section>

      {actualRunnable.length > 0 ? <section className="card project-run-panel">
        <h3><FileCode2 size={17}/> Запуск сохранённого кода</h3>
        <p className="project-muted">{isBrowser
          ? language.id === 'sql' ? 'Запрос выполняется на отдельной учебной базе SQLite. Это не сравнение с ответом и не проверка всей системы.'
            : 'Выбранный файл выполняется в изолированной среде. Для связанного проекта можно явно подключить другие сохранённые файлы. Это запуск точки входа, а не проверка всех сценариев.'
          : 'Проверяется выбранный исходник в изолированной серверной среде, если она доступна. Этапы курса могут быть самостоятельными программами. Объединяйте исходники только если они действительно образуют одно приложение.'}</p>
        <label htmlFor="project-entrypoint">Точка входа / сохранённый этап</label>
        <select id="project-entrypoint" data-testid="project-entrypoint" value={entryPath} disabled={!!running}
          onChange={event => { setEntry(event.target.value); }}>
          {actualRunnable.map(file => <option value={file.path} key={file.path}>{file.topicTitle} · {file.path}</option>)}
        </select>
        {language.id !== 'sql' && actualRunnable.length > 1 && <label className="project-graph-option">
          <input type="checkbox" checked={includeProjectFiles} disabled={!!running} data-testid="project-use-graph"
            onChange={event => { setWithFiles(event.target.checked); }}/>
          <span><strong>Подключить все сохранённые исходники ({actualRunnable.length})</strong><small>Для связанных модулей и импортов. Оставьте выключенным, если файлы — отдельные учебные программы.</small></span>
        </label>}
        <div className="project-product-actions">
          <button type="button" className="btn btn-primary" data-testid="project-run" disabled={!!running || !selectedFile}
            onClick={() => void handleBuild('run')}>
            {running === 'run' ? <Loader2 className="spin" size={16}/> : buildIsForSelected ? <RefreshCw size={16}/> : <Play size={16}/>}
            {running === 'run' ? 'Выполняется…' : buildIsForSelected ? 'Перезапустить' : 'Запустить выбранный файл'}
          </button>
          {!isBrowser && <button type="button" className="btn btn-secondary" data-testid="project-compile" disabled={!!running}
            onClick={() => void handleBuild('compile')}>{running === 'compile' ? <Loader2 className="spin" size={16}/> : <Terminal size={16}/>}
            Проверить компиляцию</button>}
          {running && <button type="button" className="btn btn-ghost" onClick={cancelRun}>Отменить</button>}
        </div>
        <p role="status" aria-live="polite" className="project-run-status">
          {running ? 'Выполняется выбранный сохранённый файл. Можно отменить проверку.'
            : verifyingCache ? 'Проверяем, соответствует ли сохранённый результат текущим файлам…'
            : stale ? 'Код или состав проекта изменился. Предыдущий результат устарел — запустите проверку снова.'
            : fresh && !buildIsForSelected ? 'Последний результат относится к другой точке входа или составу запуска.'
            : !build ? 'Выберите точку входа и запустите код. Результат появится в области «Результат работы».' : ''}
        </p>
      </section> : <section className="card project-run-panel">
        <h3>Пока нечего запускать</h3>
        <p>{actualCount > 0 ? 'Ваши файлы сохранены. Для запуска программы нужен исполняемый исходник; HTML/CSS уже можно видеть в области результата.' : files.length ? 'Здесь есть каркасы, но нет сохранённого исполняемого исходника. Они не будут запущены вместо готового решения.' :
          'Напишите и сохраните код на первом этапе обучения. После этого здесь появится реальный результат.'}</p>
        <button type="button" className="btn btn-primary" onClick={onOpenLearning}>Продолжить обучение <ArrowRight size={15}/></button>
        {stale && <p role="status">Прошлый результат устарел: сохранённый исходник больше не входит в проект.</p>}
      </section>}

      {message && <p className="project-workshop-message" role="status">{message}</p>}
      {terminalResult && <section className="card project-build-result learning-state-enter" key={terminalResult.timestamp}
        data-testid="project-build-result" data-build-status={terminalResult.status} aria-live="polite">
        <header className="project-terminal-head">
          <div><Terminal size={15}/> <strong>Результат · {terminalResult.engine}</strong></div>
          <span className={'project-status-label project-status-' + terminalResult.status}>
            {terminalResult.status === 'ok' || terminalResult.status === 'compiled' ? <CheckCircle2 size={15}/> :
             terminalResult.status === 'error' ? <XCircle size={15}/> : <AlertTriangle size={15}/>}
            {BUILD_LABEL[terminalResult.status]}
          </span>
        </header>
        <div className="project-terminal-body">
          <p className="project-terminal-meta">{terminalResult.action === 'compile' ? 'Компиляция' : 'Запуск'} <code>{terminalResult.entryPath}</code>
            {' · '}{terminalResult.includeProjectFiles ? 'связанные исходники' : 'один этап'}{' · '}{new Date(terminalResult.timestamp).toLocaleString('ru-RU')} · {terminalResult.durationMs} мс</p>
          {terminalResult.checkedPaths.length > 1 && <details>
            <summary>Переданные в среду исходники ({terminalResult.checkedPaths.length})</summary>
            <ul>{terminalResult.checkedPaths.map(path => <li key={path}><code>{path}</code></li>)}</ul>
          </details>}
          {terminalResult.stdout && <pre data-testid="project-stdout">{terminalResult.stdout}</pre>}
          {terminalResult.stderr && <pre className={terminalResult.status === 'error' ? 'project-error-text' : 'project-warning-text'} data-testid="project-stderr">{terminalResult.stderr}</pre>}
          {!terminalResult.stdout && !terminalResult.stderr && <p>Среда не вернула текстового вывода.</p>}
          <p className="project-terminal-meta">{terminalResult.status === 'compiled' ? 'Компилятор завершил работу. Программа не запускалась.' :
            terminalResult.status === 'unavailable' ? 'Успешное выполнение не подтверждено.' :
            terminalResult.status === 'ok' ? 'Выполнение этой точки входа завершилось. Тесты, корректность всех результатов и готовность приложения не подтверждены.' :
            'Не считайте этот результат подтверждением готовности проекта.'}</p>
        </div>
      </section>}

      {language.id === 'typescript' && <p className="project-muted project-product-note">
        Чтобы показать интерфейс из программы, выведите корректный HTML строкой или JSON через console.log. Проект с DOM, React и сетевым API нужно запускать локально из ZIP. Здесь код не получает доступ к DOM, сети и данным SPRIQ.
      </p>}
    </div>
  );
}
