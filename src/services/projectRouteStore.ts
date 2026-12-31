import type { ProjectRoutePlan, ProjectRouteMilestone } from '../data/projectRoutes/types';
import type { ProjectScope } from './projectStorageScope';
import {
  isRecord, normalizeProjectScope, readProjectRecord, storageKey, writeProjectRecord, validProjectId,
} from './projectStorageScope.ts';
import { safeProjectPath, reserveProjectPath } from './projectPaths.ts';

/** Independent from generic course progress and legacy files. */
export const PROJECT_ROUTE_STORE_PREFIX = 'spriq_project_route_v1';
export const PROJECT_ROUTE_CHANGED_EVENT = 'spriq:project-route-changed';
const MAX_SOURCE_CHARS = 500_000;
const MAX_ROUTE_REVISIONS = 1000;
const VALID_LANGS = new Set(['python','typescript','sql','go','rust','cpp','java']);
export type RouteVerification = 'executed' | 'type-checked' | 'manual';

export interface RouteSnapshot {
  revision: number;
  routeVersion: string;
  milestoneId: string;
  milestoneIndex: number;
  path: string;
  code: string;
  verification: RouteVerification;
  assisted: boolean;
  updatedAt: string;
  prerequisiteRevisions: number[];
}
export interface RouteWorkspaceFile {
  path: string;
  code: string;
  origin: 'user' | 'support';
  verification?: RouteVerification;
  milestoneIndex?: number;
  milestoneId?: string;
  revision?: number;
  assisted?: boolean;
}
interface StoredRoute {
  schemaVersion: 1;
  langId: string;
  projectId: string;
  routeVersion: string;
  revision: number;
  activeRevisions: number[];
  history: RouteSnapshot[];
}
type StoredRouteMap = Record<string, StoredRoute>;
export interface ProjectRouteState {
  routeVersion: string;
  revision: number;
  history: RouteSnapshot[];
  activeSnapshots: RouteSnapshot[];
  /** Only actual runtime/compile checks, not manual approvals. */
  completedCount: number;
  /** Saved, reviewed actual stages; includes manual stages. */
  reviewedCount: number;
  nextIndex: number;
  staleMilestoneIds: string[];
  files: RouteWorkspaceFile[];
  versionChanged: boolean;
  storageError?: string;
}
export interface SaveRouteMilestoneOptions {
  assisted?: boolean;
  /** Protect against another tab/check finishing over newer actual source. */
  expectedRevision?: number;
}

const keyFor = (langId:string, projectId:string) => JSON.stringify([langId,projectId]);
const safeVersion = (value:unknown):value is string => typeof value === 'string' && /^r1-[0-9a-f]{16}$/.test(value);
const safeRevision = (value:unknown):value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
const safeIndex = (value:unknown):value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const validVerification = (value:unknown):value is RouteVerification => value === 'executed' || value === 'type-checked' || value === 'manual';

/** Version changes whenever a stage's execution contract, topic mapping, or infrastructure changes.
 * Human-facing descriptions/hints can be revised without invalidating known verified code.
 * FNV-1a is a deterministic contract fingerprint, not a security claim. */
const versionCache = new WeakMap<ProjectRoutePlan,string>();
export function getProjectRouteVersion(plan: ProjectRoutePlan): string {
  // Registry plans are deeply frozen; ad hoc fixture/dynamic plans are recalculated.
  const cacheable=Object.isFrozen(plan);
  const cached=cacheable?versionCache.get(plan):undefined;
  if (cached) return cached;
  const serialized = JSON.stringify({
    id: plan.projectId, template:plan.baseTemplateId??null, lang: plan.langId, mode: plan.mode, entryPath: plan.entryPath,
    support: plan.supportFiles ?? [], run: plan.runCommands,
    milestones: plan.milestones.map(m => ({
      id:m.id, topics:m.topicIds, path:m.path, starter:m.starter, reference:m.reference,
      testCode:m.testCode ?? null, expectedOutput:m.expectedOutput ?? null,
      inputCases:m.inputCases ?? [], sqlCheck:m.sqlCheck ?? null, sqlExpected:m.sqlExpected ?? null,
      checkEntryPath:m.checkEntryPath ?? null, acceptance:m.acceptance,
    })),
  });
  let hash = 0xcbf29ce484222325n;
  const bytes = new TextEncoder().encode(serialized);
  for (const byte of bytes) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  const version = 'r1-' + hash.toString(16).padStart(16,'0');
  if(cacheable)versionCache.set(plan,version);
  return version;
}

function isSnapshot(value:unknown):value is RouteSnapshot {
  if (!isRecord(value) || !safeRevision(value.revision) || !safeVersion(value.routeVersion) ||
      !validProjectId(value.milestoneId) || !safeIndex(value.milestoneIndex) || value.milestoneIndex > 99 ||
      typeof value.code !== 'string' || value.code.length > MAX_SOURCE_CHARS ||
      !validVerification(value.verification) || typeof value.assisted !== 'boolean' ||
      typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt)) ||
      !Array.isArray(value.prerequisiteRevisions) || value.prerequisiteRevisions.length !== value.milestoneIndex ||
      !value.prerequisiteRevisions.every(safeRevision)) return false;
  try { return safeProjectPath(value.path) === value.path; } catch { return false; }
}

function samePrerequisite(actual:RouteSnapshot, checked:RouteSnapshot):boolean {
  return actual.routeVersion === checked.routeVersion && actual.milestoneIndex === checked.milestoneIndex &&
    actual.milestoneId === checked.milestoneId && actual.path === checked.path && actual.code === checked.code;
}

/** Pure decoder used both by actual storage and scoped backup validation. */
export function isStoredProjectRoute(value:unknown): value is StoredRoute {
  if (!isRecord(value) || value.schemaVersion !== 1 || typeof value.langId !== 'string' || !VALID_LANGS.has(value.langId) ||
      !validProjectId(value.projectId) || !safeVersion(value.routeVersion) ||
      !safeIndex(value.revision) || !Array.isArray(value.history) ||
      value.history.length > MAX_ROUTE_REVISIONS || value.history.length !== value.revision ||
      !Array.isArray(value.activeRevisions) || value.activeRevisions.length > 100 || !value.activeRevisions.every(safeRevision)) return false;
  const history:RouteSnapshot[] = [];
  for (let i=0;i<value.history.length;i++) {
    const snapshot:unknown = value.history[i];
    if (!isSnapshot(snapshot) || snapshot.revision !== i+1) return false;
    for (let j=0;j<snapshot.prerequisiteRevisions.length;j++) {
      const checked = history[snapshot.prerequisiteRevisions[j]-1];
      if (!checked || checked.milestoneIndex !== j || checked.routeVersion !== snapshot.routeVersion) return false;
      // The exact earlier check's chain must agree with the new snapshot's chain (same content permits verification upgrade).
      for(let k=0;k<j;k++){
        const a=history[checked.prerequisiteRevisions[k]-1], b=history[snapshot.prerequisiteRevisions[k]-1];
        if(!a || !b || !samePrerequisite(a,b))return false;
      }
    }
    history.push(snapshot);
  }
  const active:RouteSnapshot[] = [];
  for (let i=0;i<value.activeRevisions.length;i++) {
    const snapshot = history[value.activeRevisions[i]-1];
    if (!snapshot || snapshot.routeVersion !== value.routeVersion || snapshot.milestoneIndex !== i) return false;
    for(let j=0;j<i;j++){
      const checked=history[snapshot.prerequisiteRevisions[j]-1];
      if(!checked || !samePrerequisite(active[j],checked))return false;
    }
    active.push(snapshot);
  }
  return true;
}

export function validateProjectRouteBackup(value:unknown):boolean {
  return isRecord(value) && Object.entries(value).every(([key,route]) =>
    isStoredProjectRoute(route) && key === keyFor(route.langId,route.projectId));
}

function readAll(learnerScope:string): StoredRouteMap {
  const raw = readProjectRecord(storageKey(PROJECT_ROUTE_STORE_PREFIX,learnerScope),true) ?? {};
  if (!validateProjectRouteBackup(raw)) throw new Error('Хранилище маршрутов повреждено. Исходные данные не изменены.');
  return raw as StoredRouteMap;
}
function checkedScope(plan:ProjectRoutePlan, scope:ProjectScope):ProjectScope {
  if (!scope) throw new Error('Выберите область хранения проекта.');
  const result=normalizeProjectScope(plan.langId,scope);
  if (result.projectId !== plan.projectId) throw new Error('Маршрут не соответствует выбранному проекту.');
  return result;
}
function newStore(plan:ProjectRoutePlan,version:string):StoredRoute {
  return { schemaVersion:1,langId:plan.langId,projectId:plan.projectId,routeVersion:version,revision:0,activeRevisions:[],history:[] };
}
function activeFor(plan:ProjectRoutePlan,stored:StoredRoute,version:string):RouteSnapshot[] {
  if (stored.routeVersion !== version) return [];
  const active:RouteSnapshot[]=[];
  for(const [index,rev] of stored.activeRevisions.entries()){
    const snapshot=stored.history[rev-1], milestone=plan.milestones[index];
    if (!milestone || snapshot.milestoneId!==milestone.id || snapshot.path!==milestone.path) {
      // A damaged record must not appear verified even if its claimed version matches.
      throw new Error('Сохранённый этап не соответствует контракту маршрута. Исходные данные не изменены.');
    }
    active.push(snapshot);
  }
  return active;
}
function materialize(plan:ProjectRoutePlan,active:RouteSnapshot[],throughIndex=Number.POSITIVE_INFINITY):RouteWorkspaceFile[] {
  const files:RouteWorkspaceFile[]=[];
  const names=new Set<string>();
  for (const file of plan.supportFiles ?? []) {
    const path=reserveProjectPath(file.path,names);
    files.push({path,code:file.code,origin:'support'});
  }
  const current=new Map<string,RouteSnapshot>();
  for(const snapshot of active) if(snapshot.milestoneIndex<=throughIndex) current.set(snapshot.path,snapshot);
  // Latest revision per path; ordered by the last milestone providing it (important for SQL).
  for(const snapshot of [...current.values()].sort((a,b)=>a.milestoneIndex-b.milestoneIndex)){
    const path=reserveProjectPath(snapshot.path,names);
    files.push({
      path,code:snapshot.code,origin:'user',verification:snapshot.verification,
      milestoneIndex:snapshot.milestoneIndex,milestoneId:snapshot.milestoneId,
      revision:snapshot.revision,assisted:snapshot.assisted,
    });
  }
  return files;
}
function buildState(plan:ProjectRoutePlan,stored:StoredRoute,version:string,storageError?:string):ProjectRouteState {
  const active=activeFor(plan,stored,version);
  const activeIds=new Set(active.map(x=>x.milestoneId));
  const historicalIds=new Set(stored.history.map(x=>x.milestoneId));
  return {
    routeVersion:version,revision:stored.revision,
    history:stored.history,activeSnapshots:active,
    completedCount:active.filter(x=>x.verification==='executed'||x.verification==='type-checked').length,
    reviewedCount:active.length,nextIndex:active.length,
    staleMilestoneIds:plan.milestones.filter(m=>historicalIds.has(m.id)&&!activeIds.has(m.id)).map(m=>m.id),
    files:materialize(plan,active),
    versionChanged:stored.routeVersion!==version,
    ...(storageError?{storageError}:{}),
  };
}
export function getRouteState(plan:ProjectRoutePlan,scope:ProjectScope):ProjectRouteState {
  const resolved=checkedScope(plan,scope),version=getProjectRouteVersion(plan);
  try{
    const stored=readAll(resolved.learnerScope)[keyFor(plan.langId,plan.projectId)] ?? newStore(plan,version);
    return buildState(plan,stored,version);
  }catch(error){
    return buildState(plan,newStore(plan,version),version,error instanceof Error?error.message:'Не удалось прочитать маршрут.');
  }
}
export function getRouteMilestoneStarter(plan:ProjectRoutePlan,scope:ProjectScope,index:number):string {
  const stage=plan.milestones[index];
  if (!stage) throw new Error('Этап проекта не найден.');
  const state=getRouteState(plan,scope);
  const own=state.activeSnapshots[index];
  if (own) return own.code;
  // A stale later snapshot is deliberately not restored automatically after prerequisite changes.
  for(let i=Math.min(index-1,state.activeSnapshots.length-1);i>=0;i--)
    if(state.activeSnapshots[i].path===stage.path)return state.activeSnapshots[i].code;
  return stage.starter;
}
export function getRouteMilestoneState(plan:ProjectRoutePlan,scope:ProjectScope,index:number) {
  const stage=plan.milestones[index];
  if (!stage) return null;
  const state=getRouteState(plan,scope);
  return {
    initialCode:getRouteMilestoneStarter(plan,scope,index),
    completed:state.activeSnapshots[index]??null,
    latestHistorical:[...state.history].reverse().find(s=>s.milestoneId===stage.id)??null,
    blocked:index>state.nextIndex,stale:state.staleMilestoneIds.includes(stage.id),
  };
}
export function assembleRouteWorkspace(plan:ProjectRoutePlan,scope:ProjectScope,throughIndex=Number.POSITIVE_INFINITY):RouteWorkspaceFile[] {
  const state=getRouteState(plan,scope);
  if (state.storageError) throw new Error(state.storageError);
  return materialize(plan,state.activeSnapshots,throughIndex);
}

export function saveRouteMilestone(
  plan:ProjectRoutePlan,scope:ProjectScope,index:number,code:string,
  verification:RouteVerification,options:SaveRouteMilestoneOptions={},
):ProjectRouteState {
  const resolved=checkedScope(plan,scope), version=getProjectRouteVersion(plan);
  const stage:ProjectRouteMilestone|undefined=plan.milestones[index];
  if (!safeIndex(index)||!stage||typeof code!=='string'||!code.trim()||code.length>MAX_SOURCE_CHARS||!validVerification(verification))
    throw new Error('Некорректный результат этапа. Сохраните собственный непустой код (до 500 000 символов).');
  safeProjectPath(stage.path);
  const map=readAll(resolved.learnerScope), key=keyFor(plan.langId,plan.projectId);
  let stored=map[key]??newStore(plan,version);
  if (options.expectedRevision!==undefined&&stored.revision!==options.expectedRevision)
    throw new Error('Маршрут изменился после начала проверки. Перезагрузите актуальные файлы и проверьте снова.');
  const active=activeFor(plan,stored,version);
  if(index>active.length) throw new Error('Сначала завершите предыдущие этапы маршрута.');
  const existing=active[index];
  const unchanged=existing?.code===code && existing.path===stage.path;
  // Do not downgrade an existing automatic result if a manual review is later made of identical code.
  const effectiveVerification=unchanged&&existing.verification!=='manual'&&verification==='manual' ? existing.verification : verification;
  const assisted=Boolean(options.assisted)||Boolean(unchanged&&existing.assisted);
  if(unchanged&&existing.verification===effectiveVerification&&existing.assisted===assisted) return buildState(plan,stored,version);
  if(stored.history.length>=MAX_ROUTE_REVISIONS)
    throw new Error('История проекта достигла лимита сохранённых этапов. Экспортируйте резервную копию; прежние версии не удалены.');
  const snapshot:RouteSnapshot={
    revision:stored.revision+1,routeVersion:version,milestoneId:stage.id,milestoneIndex:index,
    path:stage.path,code,verification:effectiveVerification,assisted,updatedAt:new Date().toISOString(),
    prerequisiteRevisions:active.slice(0,index).map(s=>s.revision),
  };
  const stillActive=active.slice(0,index).map(s=>s.revision);
  stillActive.push(snapshot.revision);
  if(unchanged) stillActive.push(...active.slice(index+1).map(s=>s.revision));
  stored={
    ...stored,routeVersion:version,revision:snapshot.revision,
    activeRevisions:stillActive,history:[...stored.history,snapshot],
  };
  if(!isStoredProjectRoute(stored)) throw new Error('Нарушена последовательность версий маршрута. Исходные данные не изменены.');
  map[key]=stored;
  // Construct/validate the new actual workspace before committing atomically.
  const result=buildState(plan,stored,version);
  writeProjectRecord(storageKey(PROJECT_ROUTE_STORE_PREFIX,resolved.learnerScope),map);
  if(typeof window.dispatchEvent==='function') window.dispatchEvent(new CustomEvent(PROJECT_ROUTE_CHANGED_EVENT,{
    detail:{ ...resolved,langId:plan.langId,milestoneId:stage.id,revision:snapshot.revision },
  }));
  return result;
}
