import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock3, FileCode2, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react';
import type { ProjectRoutePlan } from '../data/projectRoutes/types';
import type { ProjectScope } from '../services/projectFilesStore';
import { PROJECT_ROUTE_CHANGED_EVENT, getRouteState, type ProjectRouteState, type RouteWorkspaceFile } from '../services/projectRouteStore';

import './projectProduct.css';
export function useProjectRouteState(plan:ProjectRoutePlan,scope:ProjectScope):ProjectRouteState {
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const refresh=(event:Event)=>{
      if(event.type===PROJECT_ROUTE_CHANGED_EVENT){
        const detail=(event as CustomEvent<Partial<ProjectScope>&{langId?:string}>).detail;
        if(detail&&(detail.projectId!==scope.projectId||detail.learnerScope!==scope.learnerScope||detail.langId!==plan.langId))return;
      }
      setRevision(value=>value+1);
    };
    window.addEventListener(PROJECT_ROUTE_CHANGED_EVENT,refresh);
    window.addEventListener('storage',refresh);
    window.addEventListener('focus',refresh);
    return()=>{
      window.removeEventListener(PROJECT_ROUTE_CHANGED_EVENT,refresh);
      window.removeEventListener('storage',refresh);
      window.removeEventListener('focus',refresh);
    };
  },[scope.projectId,scope.learnerScope,plan.langId]);
  return useMemo(()=>getRouteState(plan,scope),[plan,scope.projectId,scope.learnerScope,revision]);
}

export type RouteMilestoneStatus='verified'|'manual'|'stale'|'next'|'locked';
export function milestoneStatus(plan:ProjectRoutePlan,state:ProjectRouteState,index:number):RouteMilestoneStatus {
  const current=state.activeSnapshots[index];
  if(current)return current.verification==='manual'?'manual':'verified';
  if(state.staleMilestoneIds.includes(plan.milestones[index]?.id))return 'stale';
  return index===state.nextIndex?'next':'locked';
}
const statusText:Record<RouteMilestoneStatus,string>={
  verified:'Проверено',manual:'Ручная проверка',stale:'Устарело',next:'Следующий этап',locked:'Зависит от предыдущего',
};
export function RouteMilestones({plan,state,onOpen,compact=false}:{plan:ProjectRoutePlan;state:ProjectRouteState;onOpen?:(id:string)=>void;compact?:boolean}) {
  const pct=plan.milestones.length?state.reviewedCount/plan.milestones.length:0;
  return <section className={'route-milestones'+(compact?' route-milestones-compact':'')} aria-label="Контрольные этапы маршрута" data-testid="route-milestones">
    <div className="route-progress-head">
      <div><h3><ShieldCheck size={17}/> Накопительный маршрут</h3>
        <p>Сохранено этапов: <strong data-testid="route-reviewed-count">{state.reviewedCount}/{plan.milestones.length}</strong> · автоматически проверено: <strong data-testid="route-verified-count">{state.completedCount}</strong>.</p>
      </div>
      {state.nextIndex<plan.milestones.length&&onOpen&&!state.storageError&&
        <button type="button" className="btn btn-primary" onClick={()=>onOpen(plan.milestones[state.nextIndex].id)}>Продолжить этап {state.nextIndex+1} <ArrowRight size={15}/></button>}
    </div>
    <div className="route-progress-track" role="progressbar" aria-label="Сохранённые этапы маршрута" aria-valuemin={0} aria-valuemax={plan.milestones.length||1} aria-valuenow={state.reviewedCount}>
      <span style={{transform:'scaleX('+pct+')'}}/>
    </div>
    {state.storageError&&<p role="alert" className="route-error">{state.storageError} Не перезаписывайте исходники до восстановления хранилища.</p>}
    {state.versionChanged&&<p className="route-warning" role="status">Контракт маршрута изменился. Старые исходники сохранены в истории; контрольные точки нужно подтвердить снова.</p>}
    {!state.versionChanged&&state.staleMilestoneIds.length>0&&<p className="route-warning" role="status">Изменились зависимости: {state.staleMilestoneIds.length} этапов устарело. Повторно проверьте их по порядку.</p>}
    <ol className="route-stage-list">
      {plan.milestones.map((stage,index)=>{
        const status=milestoneStatus(plan,state,index),snapshot=state.activeSnapshots[index];
        const canOpen=Boolean(onOpen)&&!state.storageError&&index<=state.nextIndex;
        const icon=status==='verified'?<CheckCircle2 size={16}/>:status==='stale'?<RefreshCw size={16}/>:status==='manual'||status==='next'?<Clock3 size={16}/>:<LockKeyhole size={15}/>;
        return <li className={'route-stage route-stage-'+status} key={stage.id} data-testid="route-stage" data-stage-status={status}>
          <div className="route-stage-number" aria-hidden="true">{index+1}</div>
          <div className="route-stage-text">
            <strong>{stage.title}</strong><code>{stage.path}</code>
            <span className="route-stage-status">{icon} {statusText[status]}{snapshot?.verification==='type-checked'?' · компилятор, без запуска':''}{snapshot?.assisted?' · с подсказкой':''}
              {status==='stale'&&index>state.nextIndex?' · сначала проверьте зависимости':''}</span>
            {!compact&&snapshot&&<small>Ревизия {snapshot.revision}</small>}
          </div>
          {canOpen&&<button type="button" className="btn btn-ghost btn-sm" aria-label={status==='verified'||status==='manual'?'Открыть проверенный этап '+(index+1):'Открыть этап '+(index+1)}
            onClick={()=>onOpen!(stage.id)}>{status==='verified'||status==='manual'?'Открыть':status==='stale'?'Перепроверить':'Начать'} <ArrowRight size={14}/></button>}
        </li>;
      })}
    </ol>
  </section>;
}

export interface RouteGraphItem { path:string;file?:RouteWorkspaceFile;milestoneIndices:number[] }
export function routeFileGraph(plan:ProjectRoutePlan,state:ProjectRouteState):RouteGraphItem[]{
  const map=new Map<string,RouteGraphItem>();
  for(const file of state.files)map.set(file.path,{path:file.path,file,milestoneIndices:[]});
  plan.milestones.forEach((stage,index)=>{
    const row=map.get(stage.path)??{path:stage.path,milestoneIndices:[]};
    row.milestoneIndices.push(index);
    map.set(stage.path,row);
  });
  return [...map.values()].sort((a,b)=>a.path.localeCompare(b.path,'en'));
}
export function RouteFileGraph({plan,state,selectedPath,onSelectPath,onOpen}:{plan:ProjectRoutePlan;state:ProjectRouteState;selectedPath?:string;onSelectPath?:(path:string)=>void;onOpen?:(id:string)=>void}) {
  const items=routeFileGraph(plan,state);
  return <div className="route-file-graph" data-testid="route-file-graph">
    <p className="project-muted">Текущий граф файлов. Повторные этапы изменяют одну и ту же версию файла, а не создают независимые программы.</p>
    <ul className="route-file-list">{items.map(row=>{
      const file=row.file;
      const status=file?.origin==='support'?'support':file?'saved':'missing';
      const lastIndex=row.milestoneIndices.findLast(i=>i<state.reviewedCount)??row.milestoneIndices[0];
      const click=onSelectPath?()=>onSelectPath(row.path):onOpen&&lastIndex!==undefined&&lastIndex<=state.nextIndex?()=>onOpen(plan.milestones[lastIndex].id):undefined;
      const inner=<><FileCode2 size={15}/><span className="route-file-path"><code>{row.path}</code>
        <small>{row.path===plan.entryPath?'Точка входа · ':''}{row.milestoneIndices.length?'Этапы '+row.milestoneIndices.map(i=>i+1).join(', '):'Инфраструктура'}</small></span>
        <span className={'badge '+(status==='saved'?'badge-accent':status==='missing'?'badge-warning':'')}>
          {status==='support'?'Поддержка':status==='saved'?'Сохранён · r'+file?.revision:'Не создан'}</span></>;
      return <li key={row.path} data-file-origin={file?.origin??'missing'}>{click?
        <button className="route-file-row" type="button" onClick={click} aria-current={row.path===selectedPath?'true':undefined}>{inner}</button>:
        <div className="route-file-row">{inner}</div>}</li>;
    })}</ul>
  </div>;
}
