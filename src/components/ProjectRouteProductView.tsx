import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Download, FileCode2, Loader2, Play, ShieldCheck, Terminal, XCircle } from 'lucide-react';
import type { ProgLanguage } from '../data/programmingCurriculum';
import type { ProjectRoutePlan } from '../data/projectRoutes/types';
import { getProjectRootSlug } from '../data/petProjectTrees';
import { assembleProjectFiles, PROJECT_FILES_CHANGED_EVENT, type ProjectScope } from '../services/projectFilesStore';
import { saveRouteMilestone } from '../services/projectRouteStore';
import { checkProjectRouteMilestone, type ProjectRouteCheckResult } from '../services/projectRouteChecker';
import { triggerDownloadZip } from '../services/projectZipExport';
import { productFingerprint, readProductBuild, saveProductBuild, isBrowserProjectLanguage, type ProductBuild, type ProjectBuildAction } from '../services/projectProduct';
import { executeRouteRuntime, hasAcceptedFinalTest, routeHistoryZipEntries, routeProductCacheKey, routeProductRevision, routeRuntimeEntry, routeVisualFiles, routeZipEntries } from '../services/projectRouteProduct';
import { ProjectVisualWorkspace } from './ProjectVisualWorkspace';
import { RouteFileGraph, RouteMilestones, useProjectRouteState } from './ProjectRouteProgress';
import './projectProduct.css';

interface Props{
  language:ProgLanguage;
  solvedIds:string[];
  route:ProjectRoutePlan;
  scope:ProjectScope;
  onOpenLearning:()=>void;
  onOpenRouteCheckpoint?:(id:string)=>void;
  autoPreview?:boolean;
  onAutoPreviewConsumed?:()=>void;
}
const buildLabel={ok:'Выполнено',compiled:'Скомпилировано',warn:'Требуется проверка',error:'Ошибка',unavailable:'Среда недоступна'} as const;

export function ProjectRouteProductView({language,solvedIds,route,scope,onOpenLearning,onOpenRouteCheckpoint,autoPreview,onAutoPreviewConsumed}:Props){
  const state=useProjectRouteState(route,scope);
  const [legacyRevision,setLegacyRevision]=useState(0);
  useEffect(()=>{
    const refresh=(event:Event)=>{
      if(event.type===PROJECT_FILES_CHANGED_EVENT){
        const detail=(event as CustomEvent<Partial<ProjectScope>&{langId?:string}>).detail;
        if(detail&&(detail.projectId!==scope.projectId||detail.learnerScope!==scope.learnerScope||detail.langId!==route.langId))return;
      }
      setLegacyRevision(v=>v+1);
    };
    window.addEventListener(PROJECT_FILES_CHANGED_EVENT,refresh);
    window.addEventListener('storage',refresh);
    window.addEventListener('focus',refresh);
    return()=>{
      window.removeEventListener(PROJECT_FILES_CHANGED_EVENT,refresh);
      window.removeEventListener('storage',refresh);
      window.removeEventListener('focus',refresh);
    };
  },[scope.projectId,scope.learnerScope,route.langId]);
  const legacy=useMemo(()=>assembleProjectFiles(language,solvedIds,scope).files,[language,solvedIds,scope.projectId,scope.learnerScope,legacyRevision]);
  const root=getProjectRootSlug(language.id,language.petProject.title,scope.projectId);
  const actualCount=state.files.filter(file=>file.origin==='user').length;
  const supportCount=state.files.length-actualCount;
  const oldFiles=legacy.filter(f=>f.origin==='user'&&!f.workspaceId);
  const workspace=legacy.filter(f=>f.origin==='user'&&Boolean(f.workspaceId));
  const visualFiles=useMemo(()=>routeVisualFiles(root,state,workspace),[root,state,legacy]);
  const signature=useMemo(()=>routeProductRevision(route,state),[route,state]);
  const sampleCases=route.milestones.at(-1)?.inputCases??[];
  const dataFiles=useMemo(()=>(route.langId==='python'||route.langId==='typescript')
    ? (route.supportFiles??[]).filter(f=>(route.langId==='typescript'?/\.json$/i:/\.(?:json|jsonl|csv|tsv|txt|log)$/i).test(f.path)&&!/^readme\b/i.test(f.path.split('/').at(-1)??''))
    : [],[route]);
  const defaultData=useMemo(()=>Object.fromEntries(dataFiles.map(f=>[f.path,f.code])),[dataFiles]);
  const [dataDrafts,setDataDrafts]=useState<Record<string,string>>(defaultData);
  const [dataPath,setDataPath]=useState(dataFiles[0]?.path??'');
  const currentDataPath=dataFiles.some(f=>f.path===dataPath)?dataPath:dataFiles[0]?.path??'';
  const [inputCase,setInputCase]=useState(sampleCases.length?'0':'custom');
  const [input,setInput]=useState(sampleCases[0]?.input??'');
  const jsonData=route.langId==='typescript'&&sampleCases.length===0?dataFiles.find(f=>/\.json$/i.test(f.path)):undefined;
  const dataText=(path:string)=>dataDrafts[path]??defaultData[path]??'';
  let inputError='';
  let effectiveInput=input;
  if(jsonData){
    try{effectiveInput=JSON.stringify(JSON.parse(dataText(jsonData.path)));}
    catch{inputError='Исправьте JSON: программа принимает один корректный объект или массив.';}
  }
  const activeData=dataFiles.map(f=>[f.path,dataText(f.path)]);
  const runSignature=JSON.stringify([signature,effectiveInput,activeData]);
  const runtimeFiles=useMemo(()=>state.files.map(file=>file.origin==='support'&&Object.hasOwn(defaultData,file.path)?
    {...file,code:dataDrafts[file.path]??defaultData[file.path]}:file),[state.files,defaultData,dataDrafts]);
  const cacheKey=routeProductCacheKey(route,scope);
  const [digest,setDigest]=useState<{signature:string;value:string|null}|null>(null);
  const [build,setBuild]=useState<ProductBuild|null>(()=>readProductBuild(cacheKey));
  const [buildSignature,setBuildSignature]=useState<string|null>(null);
  const [integration,setIntegration]=useState<{signature:string;result:ProjectRouteCheckResult}|null>(null);
  const [busy,setBusy]=useState<'run'|'compile'|'integration'|null>(null);
  const [message,setMessage]=useState('');
  const active=useRef<AbortController|null>(null);
  const entry=routeRuntimeEntry(route,state.files);
  const canRun=Boolean(entry)&&!state.storageError&&!inputError;
  const allReviewed=state.reviewedCount===route.milestones.length&&!state.storageError;
  const acceptedFinal=hasAcceptedFinalTest(route,state);
  const integrationResult=integration?.signature===signature?integration.result:null;
  const integrationPassed=integrationResult?.status==='pass'||(acceptedFinal&&integrationResult?.status!=='fail');
  const currentDigest=digest?.signature===runSignature?digest.value:null;
  const freshBuild=!!build&&(buildSignature===runSignature||Boolean(currentDigest&&build.fingerprint===currentDigest));
  const verifyingCache=!!build&&buildSignature===null&&digest?.signature!==runSignature;
  const staleBuild=!!build&&!freshBuild&&!verifyingCache;
  const visibleBuild=freshBuild&&busy!=='run'&&busy!=='compile'?build:null;
  useEffect(()=>{
    let current=true;
    void productFingerprint(runSignature).then(value=>{if(current)setDigest({signature:runSignature,value});});
    return()=>{current=false;active.current?.abort();active.current=null;};
  },[runSignature]);
  useEffect(()=>{setBusy(null);},[runSignature]);
  function cancel(){
    active.current?.abort();active.current=null;setBusy(null);
    setMessage('Проверка отменена. Сохранённые ревизии не изменены.');
  }
  async function run(action:ProjectBuildAction){
    if(!canRun||!entry||active.current)return;
    const controller=new AbortController();active.current=controller;setBusy(action);setMessage('');
    try{
      const fingerprint=currentDigest??await productFingerprint(runSignature);
      if(controller.signal.aborted)return;
      const result=await executeRouteRuntime(route,runtimeFiles,action,controller.signal,effectiveInput);
      if(controller.signal.aborted||active.current!==controller)return;
      const next:ProductBuild={version:3,fingerprint:fingerprint??'',entryPath:root+'/'+entry,action,includeProjectFiles:true,
        timestamp:new Date().toISOString(),...result,checkedPaths:result.checkedPaths.map(path=>root+'/'+path)};
      saveProductBuild(cacheKey,next);setBuildSignature(runSignature);setBuild(next);
    }finally{if(active.current===controller){active.current=null;setBusy(null);}}
  }
  // Explicit “Показать продукт” after a stage may launch the real browser-safe
  // entry once. Opening the Product tab or editing settings never auto-runs.
  // Wait one frame so the development StrictMode cleanup cannot start a second run.
  useEffect(()=>{
    if(!autoPreview)return;
    const frame=requestAnimationFrame(()=>{
      onAutoPreviewConsumed?.();
      if(canRun&&isBrowserProjectLanguage(route.langId)&&!freshBuild&&!active.current)void run('run');
    });
    return()=>cancelAnimationFrame(frame);
    // This is a one-shot intent, not an effect of changes to source, settings or input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[autoPreview]);

  async function checkIntegration(){
    if(!allReviewed||active.current)return;
    const controller=new AbortController();active.current=controller;setBusy('integration');setMessage('');
    try{
      const index=route.milestones.length-1;
      const result=await checkProjectRouteMilestone(route,index,state.files.map(f=>({path:f.path,code:f.code})),controller.signal);
      if(controller.signal.aborted||active.current!==controller)return;
      setIntegration({signature,result});
      if(result.status==='pass'){
        const last=state.activeSnapshots[index];
        // Real test evidence on the same saved bytes can upgrade a manual final check; never change author code.
        if(last&&last.verification!=='executed'){
          try{
            saveRouteMilestone(route,scope,index,last.code,'executed',{assisted:last.assisted,expectedRevision:state.revision});
            setMessage('Финальный тест пройден. Сохранённая версия подтверждена реальным выполнением.');
          }catch(error){setMessage('Тест пройден, но не удалось записать подтверждение: '+(error instanceof Error?error.message:'проверьте хранилище.'));}
        }
      }
    }finally{if(active.current===controller){active.current=null;setBusy(null);}}
  }
  function exportCurrent(){
    if(state.storageError)return;
    try{
      triggerDownloadZip(root+'.zip',routeZipEntries(route,state,root,workspace,integrationPassed));
      setMessage('ZIP содержит только текущие исходники маршрута, инфраструктуру и ваши собственные файлы. README фиксирует состояние этапов.');
    }catch(error){setMessage('Не удалось создать ZIP: '+(error instanceof Error?error.message:'проверьте файлы проекта.'));}
  }
  function exportHistory(){
    try{
      triggerDownloadZip(root+'_history.zip',routeHistoryZipEntries(route,state,root,oldFiles));
      setMessage('Отдельный архив старых упражнений и ревизий подготовлен. Он не подменяет текущий продукт.');
    }catch(error){setMessage('Не удалось создать архив: '+(error instanceof Error?error.message:'проверьте хранилище.'));}
  }
  const goNext=()=>state.nextIndex<route.milestones.length&&onOpenRouteCheckpoint?onOpenRouteCheckpoint(route.milestones[state.nextIndex].id):onOpenLearning();

  const latest=state.activeSnapshots.at(-1);
  const next=route.milestones[state.nextIndex];
  const pendingProject=state.storageError?<p className="route-error" role="alert">{state.storageError}</p>:!entry&&<div className="route-product-draft" data-testid="route-product-draft">
    {latest?<><span className="project-muted">Сохранённый код · этап {latest.milestoneIndex+1}</span>
      <h3>{route.milestones[latest.milestoneIndex].title}</h3>
      <p><code>{latest.path}</code> · {latest.verification==='executed'?'проверен тестами этапа':latest.verification==='type-checked'?'проверен компилятором, без запуска':'отмечен после самопроверки'}.</p>
      <pre aria-label="Фрагмент вашего сохранённого кода"><code>{latest.code.split('\n',9).slice(0,8).join('\n').slice(0,850)}</code></pre>
      <p className="project-muted">Это исходник, а не результат запуска. Проект можно будет запустить, когда появится <code>{route.entryPath}</code>.</p>
    </>:<><h3>Начните с первого файла</h3><p>{next?'Выполните '+next.path+', затем здесь появится ваш реальный код.':'В этом маршруте пока нет этапов.'}</p></>}
    {next&&<button type="button" className="btn btn-primary" data-testid="route-product-next" onClick={goNext}>{latest?'Продолжить':'Начать'} этап {state.nextIndex+1}<ArrowRight size={15}/></button>}
  </div>;
  const runControls=<div className="project-product-actions route-run-actions" hidden={!entry}>
        <button type="button" className="btn btn-primary" data-testid="route-run" disabled={!canRun||Boolean(busy)} onClick={()=>void run('run')}>
          {busy==='run'?<Loader2 size={16} className="spin"/>:<Play size={16}/>} {busy==='run'?'Выполняется…':visibleBuild?'Запустить ещё раз':'Запустить проект'}
        </button>
        {!isBrowserProjectLanguage(route.langId)&&<button type="button" className="btn btn-secondary" data-testid="route-compile" disabled={!canRun||Boolean(busy)}
          onClick={()=>void run('compile')}>{busy==='compile'?<Loader2 size={16} className="spin"/>:<Terminal size={16}/>} Проверить компиляцию</button>}
        {(busy==='run'||busy==='compile')&&<button type="button" className="btn btn-ghost" onClick={cancel}>Отменить</button>}
      </div>;

  return <div className="project-product project-route-product" data-testid="route-product" data-project-id={route.projectId}>
    <ProjectVisualWorkspace projectTitle={route.title}
      portfolioChecks={state.activeSnapshots.flatMap(s=>s.verification==='manual'?[]:[{label:route.milestones[s.milestoneIndex].title,
        kind:s.verification,at:s.updatedAt,code:s.code}])}
      language={language} scope={scope} files={visualFiles} rootSlug={root}
      result={visibleBuild} busy={busy==='run'||busy==='compile'} stale={staleBuild}
      canRun={canRun&&!busy} onRun={()=>void run('run')} onOpenLearning={goNext} pendingProject={pendingProject} runControls={runControls}/>

    <section className="card project-product-head">
      <div className="project-product-heading">
        <strong className="project-product-title">Файлы проекта</strong>
        <p>Ваших исходников: {actualCount} · инфраструктура: {supportCount}.</p>
        <details className="route-command-details"><summary>Описание проекта и каталог</summary><p>{route.summary}</p><p><code>{root}/</code></p></details>
      </div>
      <div className="project-product-actions">
        <button type="button" className="btn btn-secondary" data-testid="route-export-current" disabled={Boolean(state.storageError)||(!state.files.length&&!workspace.length)}
          onClick={exportCurrent}><Download size={15}/> Скачать текущий ZIP</button>
      </div>
    </section>
    <section className="card route-readiness" aria-label="Готовность накопленного проекта">
      <div><h3><ShieldCheck size={18}/> Готовность продукта</h3>
        <span className={'badge '+(integrationPassed?'badge-success':'badge-warning')} data-testid="route-final-status" data-final-status={integrationPassed?'verified':allReviewed?'needs-check':'incomplete'}>
          {integrationPassed?'Финальный тест пройден':allReviewed?'Нужна интеграционная проверка':'Маршрут не завершён'}
        </span>
      </div>
      <p>Автоматически подтверждено {state.completedCount} из {route.milestones.length} контрольных этапов.
        {state.reviewedCount>state.completedCount?' Ручных подтверждений: '+(state.reviewedCount-state.completedCount)+'.':''}
        {integrationPassed?' Финальный критерий текущей версии подтверждён реальным запуском. Это не гарантия всех возможных сценариев и готовности к публикации.':
          ' Пройденные этапы, видимый макет и наличие файлов сами по себе не подтверждают интеграцию.'}</p>
      {allReviewed&&<button type="button" className="btn btn-secondary" data-testid="route-integrated-check" disabled={Boolean(busy)} onClick={()=>void checkIntegration()}>
        {busy==='integration'?<Loader2 className="spin" size={16}/>:<ShieldCheck size={16}/>} Проверить интеграцию
      </button>}
      {busy==='integration'&&<button type="button" className="btn btn-ghost" onClick={cancel}>Отменить проверку</button>}
      {integrationResult&&<div className="route-integration-result" role="status" data-testid="route-integration-result" data-check-status={integrationResult.status}>
        <strong>{integrationResult.status==='pass'?'Автотесты пройдены':integrationResult.status==='fail'?'Интеграционный тест не пройден':integrationResult.status==='unavailable'?'Среда проверки недоступна':'Нужна дополнительная проверка'}</strong>
        <p>{integrationResult.feedback}</p>
        {sampleCases.length>1&&<p className="project-muted">В интеграции проверяются все {sampleCases.length} набора данных. Предпросмотр показывает отдельный запуск с выбранным вами вводом.</p>}
        {Boolean(integrationResult.run?.testResults?.length)&&<ul>{integrationResult.run?.testResults?.map((t,i)=><li key={i}>{t.passed?'✓':'×'} {t.name}: {t.detail}</li>)}</ul>}
      </div>}
    </section>

    <details className="card project-run-panel route-runtime-settings">
      <summary>Параметры запуска <span className="project-muted">· входные данные и файлы</span></summary>
      <p className="project-muted">{route.mode==='sql-script'?'Реальные накопленные SQL-скрипты выполняются в порядке этапов на одной учебной базе.':
        'Выполняется точка входа текущего графа файлов: последние сохранённые версии модулей и инфраструктура. Старые упражнения и эталоны не запускаются.'}</p>
      <p><strong>Точка входа:</strong> <code>{route.mode==='sql-script'?entry??'первый SQL-сценарий':route.entryPath}</code></p>
      {!canRun&&<p role="status">{inputError||'Пока нет сохранённой точки входа. Пройдите следующий контрольный этап.'}</p>}
      {dataFiles.length>0&&<details className="route-input-details" open>
        <summary>Данные примера для текущего запуска</summary>
        <p className="project-muted">Это копия реальных входных файлов проекта. Меняйте значения и перезапускайте программу. Исходные учебные данные в ZIP и интеграционной проверке остаются неизменными.</p>
        <label htmlFor="route-data-file">Входной файл</label>
        <select id="route-data-file" data-testid="route-data-file" value={currentDataPath} disabled={Boolean(busy)} onChange={event=>setDataPath(event.target.value)}>
          {dataFiles.map(file=><option key={file.path} value={file.path}>{file.path}</option>)}
        </select>
        <label htmlFor="route-data-input">Содержимое файла</label>
        <textarea id="route-data-input" data-testid="route-data-input" value={dataText(currentDataPath)} rows={7} maxLength={32000} disabled={Boolean(busy)}
          onChange={event=>setDataDrafts(old=>({...old,[currentDataPath]:event.target.value}))}/>
        <button type="button" className="btn btn-ghost btn-sm" disabled={Boolean(busy)} onClick={()=>setDataDrafts({...defaultData})}>Вернуть исходный пример</button>
        {jsonData&&<p className="project-muted">JSON передаётся TypeScript-программе одной строкой, с сохранением всех значений.</p>}
      </details>}
      {route.mode!=='sql-script'&&!jsonData&&<details className="route-input-details" open={sampleCases.length>0||undefined}>
        <summary>Входные данные для запуска</summary>
        {sampleCases.length>0&&<><label htmlFor="route-input-case">Набор данных</label>
          <select id="route-input-case" data-testid="route-input-case" value={inputCase} disabled={Boolean(busy)} onChange={event=>{
            const value=event.target.value;setInputCase(value);if(value!=='custom')setInput(sampleCases[Number(value)]?.input??'');
          }}>{sampleCases.map((c,i)=><option value={String(i)} key={i}>{c.name}</option>)}<option value="custom">Свой ввод</option></select></>}
        <label htmlFor="route-stdin">Текст входных данных (stdin)</label>
        <textarea id="route-stdin" data-testid="route-stdin" value={input} rows={4} maxLength={32000} disabled={Boolean(busy)} onChange={event=>{setInput(event.target.value);setInputCase('custom');}}/>
        <p className="project-muted">Этот ввод передаётся реальной программе. Можно менять данные и повторять запуск; это не автоматический зачёт.</p>
      </details>}
      {verifyingCache&&<p role="status">Проверяем актуальность предыдущего выполнения…</p>}
      {!allReviewed&&canRun&&<p className="project-muted">Это частичный продукт: оставшиеся этапы ещё не сохранены. Успешный запуск не означает полную готовность.</p>}
    </details>
    {inputError&&<p role="alert" className="route-error">{inputError} Откройте параметры запуска, чтобы исправить данные.</p>}
    {staleBuild&&<p className="route-warning" role="status" data-testid="route-build-stale">Граф, ревизии или входные данные изменились. Старый результат скрыт; выполните повторный запуск.</p>}

    {visibleBuild&&<section className="card project-build-result learning-state-enter" data-testid="route-build-result" data-build-status={visibleBuild.status}>
      <header className="project-terminal-head"><div><Terminal size={15}/><strong>Фактический результат · {visibleBuild.engine}</strong></div>
        <span className={'project-status-label project-status-'+visibleBuild.status}>{visibleBuild.status==='ok'||visibleBuild.status==='compiled'?<CheckCircle2 size={15}/>:visibleBuild.status==='error'?<XCircle size={15}/>:<AlertTriangle size={15}/>}
          {buildLabel[visibleBuild.status]}</span></header>
      <div className="project-terminal-body">
        <p className="project-terminal-meta">{visibleBuild.action==='compile'?'Компиляция':'Выполнение'} · <code>{visibleBuild.entryPath}</code> · {visibleBuild.durationMs} мс</p>
        {visibleBuild.stdout&&<pre data-testid="route-stdout">{visibleBuild.stdout}</pre>}
        {visibleBuild.stderr&&<pre className={visibleBuild.status==='error'?'project-error-text':'project-warning-text'} data-testid="route-stderr">{visibleBuild.stderr}</pre>}
        {!visibleBuild.stdout&&!visibleBuild.stderr&&<p>Среда не вернула текстового вывода.</p>}
        <details><summary>Фактически переданные файлы ({visibleBuild.checkedPaths.length})</summary><ul>{visibleBuild.checkedPaths.map(path=><li key={path}><code>{path}</code></li>)}</ul></details>
        <p className="project-terminal-meta">Запуск показывает результат выбранных входных данных. Интеграционная проверка использует собственные учебные критерии и исходные данные шаблона. Простой запуск не засчитывает контрольные этапы.</p>
      </div>
    </section>}

    <section className="card"><RouteMilestones plan={route} state={state} onOpen={onOpenRouteCheckpoint}/></section>
    <section className="card"><h3><FileCode2 size={17}/> Граф исходников</h3><RouteFileGraph plan={route} state={state} onOpen={onOpenRouteCheckpoint}/>
      {workspace.length>0&&<p className="project-muted">Дополнительных собственных файлов: {workspace.length}. Они входят в ZIP отдельно и автоматически не исполняются маршрутом.</p>}
      <details className="route-command-details"><summary>Локальный запуск из распакованного ZIP</summary>
        <p className="project-muted">Команды подготовлены для полного проекта. До завершения маршрута они могут не сработать.</p>
        <pre className="mono">{route.runCommands.join('\n')}</pre>
      </details>
    </section>
    {(oldFiles.length>0||state.history.length>0)&&<section className="card-subtle route-history-panel">
      <h3>Архив работы</h3>
      <p>Самостоятельные старые упражнения: {oldFiles.length}. Исторические ревизии маршрута: {state.history.length}.
        Они сохранены, но не входят в исполняемый граф текущего проекта.</p>
      <button type="button" className="btn btn-secondary" data-testid="route-export-history" onClick={exportHistory}><Download size={15}/> Скачать отдельный архив</button>
      <details><summary>История сохранённых ревизий</summary><ul>
        {[...state.history].reverse().map(snapshot=><li key={snapshot.revision}><code>r{snapshot.revision} · {snapshot.path}</code> · {snapshot.verification==='manual'?'ручная проверка':snapshot.verification==='type-checked'?'проверен компилятором':'выполнена проверка'}</li>)}
      </ul></details>
    </section>}
    {message&&<p className="project-workshop-message" role="status">{message}</p>}
    <p className="project-muted project-product-note">Визуальный интерфейс показывает ваши реальные HTML/CSS или фактический вывод. Встроенный запуск не получает доступ к DOM, сети и данным SPRIQ; динамические веб-приложения и внешние сервисы требуют собственной локальной среды.</p>
  </div>;
}
