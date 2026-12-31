import { useState } from 'react';
import { ArrowRight, Check, Copy, FileCode2, Layers } from 'lucide-react';
import type { ProgLanguage } from '../data/programmingCurriculum';
import type { ProjectRoutePlan } from '../data/projectRoutes/types';
import type { LangAddon } from '../data/langAddonsCatalog';
import type { ProjectScope } from '../services/projectFilesStore';
import { assembleProjectFiles } from '../services/projectFilesStore';
import { RouteFileGraph, RouteMilestones, routeFileGraph, useProjectRouteState } from './ProjectRouteProgress';
import { SkillTreeView } from './SkillTreeView';
import './projectProduct.css';

interface Props{
  language:ProgLanguage;
  solvedIds:string[];
  route:ProjectRoutePlan;
  scope:ProjectScope;
  addons:LangAddon[];
  selectedAddonIds:string[];
  recommendedAddonIds?:string[];
  onToggleAddon:(id:string)=>void;
  onOpenRouteCheckpoint?:(id:string)=>void;
}
export function ProjectRouteSchemaView({language,solvedIds,route,scope,addons,selectedAddonIds,recommendedAddonIds,onToggleAddon,onOpenRouteCheckpoint}:Props){
  const state=useProjectRouteState(route,scope);
  const items=routeFileGraph(route,state);
  const [picked,setPicked]=useState<string|null>(null);
  const [copied,setCopied]=useState(false);
  const selected=items.find(item=>item.path===picked)??items.find(item=>item.path===route.entryPath&&item.file)??items.find(item=>item.file?.origin==='user')??items.find(item=>item.path===route.entryPath)??items[0];
  const file=selected?.file;
  const previous=assembleProjectFiles(language,solvedIds,scope).files.filter(f=>f.origin==='user');
  const archived=previous.filter(f=>!f.workspaceId);
  const workspace=previous.filter(f=>!!f.workspaceId);
  const checkpoint=selected?.milestoneIndices.findLast(i=>i<state.reviewedCount)??selected?.milestoneIndices.find(i=>i===state.nextIndex);
  async function copy(){
    if(!file)return;
    try{await navigator.clipboard.writeText(file.code);setCopied(true);setTimeout(()=>setCopied(false),1500);}catch{/* manual selection still available */}
  }
  return <div className="project-schema project-route-schema" data-testid="route-schema">
    <section className="card-subtle route-schema-head">
      <h3><Layers size={18}/> {route.title}</h3>
      <p>Связанный проект состоит из версий исходников, а не количества изученных тем. Точка входа: <code>{route.entryPath}</code>.</p>
      <p>Сохранено контрольных этапов: {state.reviewedCount}/{route.milestones.length}; автоматически подтверждено: {state.completedCount}.</p>
    </section>
    <section className="card"><RouteMilestones plan={route} state={state} onOpen={onOpenRouteCheckpoint}/></section>
    <section className="card">
      <h3><FileCode2 size={17}/> Файлы текущей версии</h3>
      <RouteFileGraph plan={route} state={state} selectedPath={selected?.path} onSelectPath={path=>{setPicked(path);setCopied(false);}}/>
      {selected&&<div className="route-code-view" data-testid="route-file-view">
        <header><div><strong><code>{selected.path}</code></strong>
          <p>{file?.origin==='support'?'Инфраструктурный файл, не пользовательское решение':file?
            'Ревизия '+file.revision+' · '+(file.verification==='manual'?'ручная проверка':file.verification==='type-checked'?'компилятор без запуска':'автоматическая проверка'):
            'Файл ещё не сохранён в текущей версии'}</p></div>
          <div className="project-product-actions">
            {file&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>void copy()}>{copied?<Check size={14}/>:<Copy size={14}/>} {copied?'Скопировано':'Копировать код'}</button>}
            {checkpoint!==undefined&&onOpenRouteCheckpoint&&<button type="button" className="btn btn-primary btn-sm" onClick={()=>onOpenRouteCheckpoint(route.milestones[checkpoint].id)}>Открыть этап <ArrowRight size={14}/></button>}
          </div>
        </header>
        {file?<pre tabIndex={0} aria-label={'Сохранённый код '+selected.path} data-testid="route-source-code">{file.code}</pre>:
          <p className="route-missing-source">Исходник не создан. Напишите и проверьте его на соответствующем этапе. Эталон не подставляется вместо вашей работы.</p>}
      </div>}
    </section>
    {workspace.length>0&&<details className="card-subtle route-schema-aux"><summary>Ваши дополнительные файлы ({workspace.length})</summary>
      <p className="project-muted">Файлы рабочей области включены в ZIP отдельно; они не подключаются к маршруту автоматически.</p>
      {workspace.map(f=><details key={f.path}><summary><code>{f.path}</code></summary><pre className="mono">{f.code}</pre></details>)}
    </details>}
    {(archived.length>0||state.history.length>0)&&<details className="card-subtle route-schema-aux"><summary>История и отдельные упражнения</summary>
      <p className="project-muted">Только сохранённые версии. Старый код не подменяет действующий граф.</p>
      {archived.map(f=><details key={f.path}><summary><code>{f.path}</code> · старое упражнение</summary><pre className="mono">{f.code}</pre></details>)}
      {[...state.history].reverse().map(snapshot=><details key={snapshot.revision}><summary>r{snapshot.revision} · <code>{snapshot.path}</code>{state.activeSnapshots.some(s=>s.revision===snapshot.revision)?' · актуальная контрольная точка':' · историческая'}</summary><pre className="mono">{snapshot.code}</pre></details>)}
    </details>}
    {addons.length>0&&<details className="card-subtle route-schema-aux">
      <summary>Дополнительные технологии курса</summary><p className="project-muted">Изучение дополнительных тем не добавляет модули в накопленный проект автоматически.</p>
      <SkillTreeView language={language} addons={addons} selectedAddonIds={selectedAddonIds} recommendedAddonIds={recommendedAddonIds??[]} solvedIds={solvedIds} onToggleAddon={onToggleAddon}/>
    </details>}
  </div>;
}
