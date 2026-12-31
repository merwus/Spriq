import type { ProjectRoutePlan, ProjectRouteMilestone } from '../data/projectRoutes/types';
import type { AssembledProjectFile, ProjectScope } from './projectFilesStore';
import type { ProjectRouteState, RouteWorkspaceFile } from './projectRouteStore';
import { runSandboxCode } from './codeSandbox';
import { executeNativeProjectFiles, fromSandbox, type BuildOutput, type ProjectBuildAction } from './projectProduct';
import { safeProjectPath, reserveProjectPath } from './projectPaths';
import type { ZipEntry } from './projectZipExport';

export const ROUTE_PRODUCT_CACHE_PREFIX='spriq_route_product_build_v1:';
export function routeProductCacheKey(plan:ProjectRoutePlan,scope:ProjectScope):string {
  return ROUTE_PRODUCT_CACHE_PREFIX+JSON.stringify([scope.learnerScope,plan.langId,plan.projectId]);
}
export function routeProductRevision(plan:ProjectRoutePlan,state:ProjectRouteState):string {
  return JSON.stringify([plan.projectId,state.routeVersion,state.revision,state.activeSnapshots.map(s=>s.revision),
    state.files.map(f=>[f.path,f.code,f.origin,f.revision??null,f.verification??null])]);
}
export function isRouteFinalContract(milestone:ProjectRouteMilestone|undefined):boolean {
  return !!milestone&&(Boolean(milestone.testCode?.trim())||milestone.expectedOutput!==undefined||
    Boolean(milestone.inputCases?.length)||Boolean(milestone.sqlCheck?.trim()&&milestone.sqlExpected?.trim()));
}

/** The accepted final revision is evidence only when its current prerequisite chain is intact and it executed a real test. */
export function hasAcceptedFinalTest(plan:ProjectRoutePlan,state:ProjectRouteState):boolean {
  const final=plan.milestones.at(-1),snapshot=state.activeSnapshots.at(-1);
  return !state.storageError && state.reviewedCount===plan.milestones.length &&
    snapshot?.milestoneId===final?.id && snapshot?.verification==='executed' && isRouteFinalContract(final);
}

export function routeRuntimeEntry(plan:ProjectRoutePlan,files:RouteWorkspaceFile[]):string|null {
  if(!files.some(file=>file.origin==='user'&&Boolean(file.code.trim())))return null;
  if(plan.mode==='sql-script')return files.findLast(file=>file.origin==='user'&&/\.sql$/i.test(file.path))?.path??null;
  return files.some(file=>file.path===plan.entryPath&&Boolean(file.code.trim()))?plan.entryPath:null;
}

export async function executeRouteRuntime(
  plan:ProjectRoutePlan, files:RouteWorkspaceFile[], action:ProjectBuildAction, signal:AbortSignal, input='',
):Promise<BuildOutput> {
  const started=performance.now();
  const unavailable=(stderr:string):BuildOutput=>({status:'unavailable',engine:'Среда проекта',durationMs:Math.round(performance.now()-started),stdout:'',stderr,checkedPaths:[]});
  const entryPath=routeRuntimeEntry(plan,files);
  if(!entryPath||signal.aborted)return unavailable('Пока нет реальной точки входа. Пройдите соответствующие контрольные этапы.');
  try {
    if(plan.langId==='sql') {
      // State materializes support scripts first, then actual learner scripts in milestone order.
      // No lesson references, expected SQL, or fabricated test data are injected into the product.
      const scripts=files.filter(f=>/\.sql$/i.test(f.path));
      if(!scripts.length)return unavailable('Нет сохранённых SQL-скриптов.');
      const sql=scripts.map(f=>f.code).join('\n;\n');
      const run=await runSandboxCode('sql',sql,undefined,{signal});
      return fromSandbox(run,scripts.map(f=>f.path));
    }
    const payload=files.map(f=>({path:f.path,code:f.code}));
    if(plan.langId==='python'||plan.langId==='typescript'){
      const entry=payload.find(f=>f.path===entryPath);
      if(!entry)return unavailable('Точка входа не найдена.');
      const runtimeFiles=plan.langId==='typescript'?payload.filter(f=>/\.(?:[cm]?ts|tsx|[cm]?js|jsx)$/i.test(f.path)):payload;
      const run=await runSandboxCode(plan.langId,entry.code,undefined,{files:runtimeFiles,entryPath,input,signal});
      return fromSandbox(run,runtimeFiles.map(f=>f.path));
    }
    return await executeNativeProjectFiles(plan.langId,payload,entryPath,action,signal,input,true);
  }catch{return unavailable(signal.aborted?'Запуск отменён.':'Не удалось выполнить накопленный проект. Проверьте среду и исходники.');}
}

export function routeVisualFiles(root:string,state:ProjectRouteState,workspace:AssembledProjectFile[]):AssembledProjectFile[] {
  return [
    ...state.files.map(file=>({path:root+'/'+file.path,code:file.code,origin:file.origin==='user'?'user' as const:'generated' as const,
      topicIndex:file.milestoneIndex??-1,topicTitle:file.path,verification:file.verification,assisted:file.assisted})),
    ...workspace.filter(f=>f.origin==='user'&&!!f.workspaceId),
  ];
}

const describe=(file:RouteWorkspaceFile)=>file.origin==='support'?'инфраструктурный файл (не пользовательское решение)':
  file.verification==='manual'?'сохранённый код · ручная проверка':
  file.verification==='type-checked'?'сохранённый код · проверен компилятором без выполнения':
  'сохранённый код · выполнена учебная проверка';
function normalizedRoot(path:string){return safeProjectPath(path).replace(/\/$/,'');}

export function routeZipEntries(
  plan:ProjectRoutePlan,state:ProjectRouteState,rootSlug:string,workspace:AssembledProjectFile[],integrationPassed:boolean,
):ZipEntry[] {
  const root=normalizedRoot(rootSlug),used=new Set<string>(),entries:ZipEntry[]=[];
  const add=(path:string,content:string)=>entries.push({path:reserveProjectPath(path,used),content});
  for(const file of state.files)add(root+'/'+safeProjectPath(file.path),file.code);
  const optional=workspace.filter(f=>f.origin==='user'&&!!f.workspaceId);
  const extraPaths:string[]=[];
  for(const file of optional){
    const rel=file.workspacePath??file.path.split('/workspace/').at(-1);
    if(!rel)continue;
    let name=root+'/workspace/'+safeProjectPath(rel);
    // Keep an unrelated manual UI file if a route legitimately uses the same path; never override route source.
    if(used.has(name.toLowerCase()))name=root+'/auxiliary-workspace/'+safeProjectPath(rel);
    add(name,file.code);
    extraPaths.push(name.slice(root.length+1));
  }
  let readme=root+'/README.md';
  for(let n=1;used.has(readme.toLowerCase());n++)readme=root+'/SPRIQ_ROUTE_README_'+n+'.md';
  const lines=[
    '# '+plan.title,'',plan.summary,'',
    'Снимок накопленного учебного проекта SPRIQ. Это реальные сохранённые версии ваших исходников и отдельные инфраструктурные файлы.',
    'Контрольные этапы сохранены: '+state.reviewedCount+' из '+plan.milestones.length+'. Автоматически проверены: '+state.completedCount+'.',
    'Финальный интеграционный тест текущей версии: '+(integrationPassed?'подтверждён реальным выполнением.':'не подтверждён.'),
    state.reviewedCount===plan.milestones.length?'Все этапы сохранены; проверяйте реальные зависимости, окружение и граничные случаи перед публикацией.':'Маршрут не завершён: часть исходников ещё отсутствует. Команды запуска могут завершиться ошибкой до реализации оставшихся этапов.',
    '', '## Возможности учебного проекта',...plan.features.map(f=>'- '+f),
    '', '## Файлы текущей версии',
    ...state.files.map(f=>'- '+f.path+' — '+describe(f)+(f.revision?' (ревизия '+f.revision+')':'')+(f.assisted?' · с подсказкой':'')),
    ...(extraPaths.length?['','## Дополнительные собственные файлы','Эти файлы рабочей области не входят автоматически в выполнение основного маршрута.',...extraPaths.map(p=>'- '+p)]:[]),
    '', '## Контрольные точки',
    ...plan.milestones.map((stage,index)=>{
      const s=state.activeSnapshots[index];
      const status=s?(s.verification==='manual'?'ручная проверка':s.verification==='type-checked'?'компилятор':'выполнена проверка'):
        state.staleMilestoneIds.includes(stage.id)?'устарело, требуется проверка':'ещё не сохранено';
      return '- '+(index+1)+'. '+stage.title+' — '+stage.path+' — '+status;
    }),
    '', '## Запуск локально','Распакуйте ZIP и перейдите в каталог '+root+'. Используйте зависимости и среду, указанные в файлах проекта.',
    ...plan.runCommands.map(command=>'    '+command),
    ...(plan.mode==='sql-script'?['SQL-сценарии выполняются последовательно в порядке этапов на одной базе данных.']:[]),
    '', '## Что можно добавить позже',...plan.extensions.map(x=>'- '+x),
    '', 'Прошлые версии и отдельные учебные упражнения не подменяют текущие исходники. Эталонные решения не включены автоматически.',
  ];
  add(readme,lines.join('\n'));
  return entries;
}

/** Preserve old standalone exercises and route revisions only in an explicitly separate archive. */
export function routeHistoryZipEntries(
  plan:ProjectRoutePlan,state:ProjectRouteState,rootSlug:string,legacy:AssembledProjectFile[],
):ZipEntry[] {
  const root=normalizedRoot(rootSlug+'_history'),used=new Set<string>(),entries:ZipEntry[]=[];
  const add=(path:string,content:string)=>entries.push({path:reserveProjectPath(path,used),content});
  const legacyFiles=legacy.filter(f=>f.origin==='user'&&!f.workspaceId);
  for(const file of legacyFiles){
    const path=file.path.startsWith(rootSlug+'/')?file.path.slice(rootSlug.length+1):file.path;
    add(root+'/old-exercises/'+safeProjectPath(path),file.code);
  }
  // All historical snapshots, including current revisions, are preserved by exact history ID.
  for(const snapshot of state.history)add(root+'/route-revisions/rev-'+snapshot.revision+'/'+safeProjectPath(snapshot.path),snapshot.code);
  add(root+'/README.md',['# Архив: '+plan.title,'','Этот отдельный архив не является исполняемой сборкой.',
    'Содержит сохранённые старые упражнения и исторические версии контрольных этапов; никакие эталонные решения не генерируются.',
    'Старые упражнения: '+legacyFiles.length+'. Исторические ревизии: '+state.history.length+'.',
    ...state.history.map(s=>'- rev-'+s.revision+' · '+s.milestoneId+' · '+s.path+' · '+s.verification+(s.assisted?' · с подсказкой':'')),
  ].join('\n'));
  return entries;
}
