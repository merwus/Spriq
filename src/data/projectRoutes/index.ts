import type { ProgLangId } from '../programmingCurriculum';
import type { ProjectRoutePlan, ProjectRouteMilestone } from './types';
import type { CustomPetPreset } from '../../services/customPetProjectsStore';
import { PYTHON_PROJECT_ROUTES } from './python';
import { TYPESCRIPT_PROJECT_ROUTES } from './typescript';
import { SQL_PROJECT_ROUTES } from './sql';
import { NATIVE_PROJECT_ROUTES } from './native';
import { safeProjectPath, reserveProjectPath } from '../../services/projectPaths.ts';
import { validProjectId } from '../../services/projectStorageScope.ts';

export type { ProjectRoutePlan, ProjectRouteMilestone } from './types';
function deepFreeze<T>(value:T):T {
  if(value!==null&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const child of Object.values(value))deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
export const PROJECT_ROUTES: readonly ProjectRoutePlan[] = deepFreeze([
  ...PYTHON_PROJECT_ROUTES,...TYPESCRIPT_PROJECT_ROUTES,...SQL_PROJECT_ROUTES,...NATIVE_PROJECT_ROUTES,
]);
const byId = new Map<string,ProjectRoutePlan>();

/** Runtime content-contract validation: catches mistaken path alias, missing acceptance, duplicate IDs and invalid checking entry. */
export function validateProjectRoutePlan(plan:ProjectRoutePlan): string[] {
  const issues:string[]=[];
  if(!validProjectId(plan.projectId)) issues.push('Неверный ID проекта.');
  if(!plan.title.trim()||!plan.summary.trim()||!plan.outcome.trim()||!plan.features.length) issues.push('Не заполнено описание MVP.');
  if(!plan.runCommands.length||!plan.runCommands.every(c=>c.trim()))issues.push('Не указаны команды запуска.');
  if(!plan.milestones.length||plan.milestones.length>100)issues.push('Должно быть от 1 до 100 этапов.');
  const ids=new Set<string>(), topics=new Set<string>(), names=new Set<string>(), exactPaths=new Set<string>();
  for(const file of plan.supportFiles??[]){
    try{reserveProjectPath(file.path,names);if(!file.code.trim())issues.push('Пустой инфраструктурный файл: '+file.path);}
    catch{issues.push('Некорректный инфраструктурный путь: '+file.path);}
  }
  for(const m of plan.milestones){
    if(!validProjectId(m.id)||ids.has(m.id))issues.push('Некорректный или повторный ID этапа: '+m.id);
    ids.add(m.id);
    if(!m.title.trim()||!m.prompt.trim()||!m.reference.trim()||!m.hints.length||!m.acceptance.length||!m.topicIds.length)
      issues.push('Не заполнен учебный контракт: '+m.id);
    for(const id of m.topicIds){
      if(!validProjectId(id)||topics.has(id))issues.push('Тема повторяется или невалидна: '+id);
      topics.add(id);
    }
    try{
      if(safeProjectPath(m.path)!==m.path)throw Error('noncanonical');
      if(!exactPaths.has(m.path)){reserveProjectPath(m.path,names);exactPaths.add(m.path);}
      else if(plan.mode==='sql-script')issues.push('SQL-этапы должны иметь разные пути: '+m.path);
      if(m.checkEntryPath && !exactPaths.has(m.checkEntryPath) && !(plan.supportFiles??[]).some(f=>f.path===m.checkEntryPath))
        issues.push('Проверочный entry path ещё не создан: '+m.checkEntryPath);
    }catch{issues.push('Некорректный или конфликтующий путь этапа: '+m.path);}
    if(plan.mode==='sql-script'){
      if(!m.sqlCheck?.trim()||!m.sqlExpected?.trim())issues.push('Не указан проверочный SQL-контракт: '+m.id);
    }else if(!m.testCode?.trim()&&m.expectedOutput===undefined&&!m.inputCases?.length)
      issues.push('Не указан проверочный контракт выполнения: '+m.id);
    if(m.inputCases?.some(c=>!c.name.trim()||typeof c.input!=='string'||typeof c.expectedOutput!=='string'))
      issues.push('Некорректный проверочный случай: '+m.id);
  }
  try{
    if(safeProjectPath(plan.entryPath)!==plan.entryPath||(!exactPaths.has(plan.entryPath)&&!(plan.supportFiles??[]).some(f=>f.path===plan.entryPath)))
      issues.push('Точка входа не найдена в проекте.');
  }catch{issues.push('Некорректный путь точки входа.');}
  return issues;
}
for(const plan of PROJECT_ROUTES){
  // Duplicate project IDs must never silently select the wrong route.
  if(byId.has(plan.projectId))throw new Error('Duplicate project route ID: '+plan.projectId);
  byId.set(plan.projectId,plan);
}

export function getProjectRoute(projectId:string|null|undefined):ProjectRoutePlan|null;
export function getProjectRoute(langId:ProgLangId,projectId:string|null|undefined):ProjectRoutePlan|null;
export function getProjectRoute(langOrId:string|null|undefined,projectId?:string|null):ProjectRoutePlan|null{
  const explicit=arguments.length>1;
  const id=explicit?projectId:langOrId;
  if(!id)return null;
  const plan=byId.get(id)??null;
  return plan&&(!explicit||plan.langId===langOrId)?plan:null;
}
export function getProjectRouteMilestoneForTopic(plan:ProjectRoutePlan,topicId:string):{milestone:ProjectRouteMilestone;index:number}|null{
  const index=plan.milestones.findIndex(m=>m.topicIds.includes(topicId));
  return index<0?null:{milestone:plan.milestones[index],index};
}
export function getProjectRoutesForLanguage(langId:ProgLangId):ProjectRoutePlan[]{
  return PROJECT_ROUTES.filter(plan=>plan.langId===langId);
}

/** Opt-in adaptation: checks remain the actual template contract, not invented validation for any idea. */
const customRoutes = new WeakMap<CustomPetPreset,ProjectRoutePlan>();
export function getCustomProjectRoute(preset:CustomPetPreset|null|undefined):ProjectRoutePlan|null {
  if(!preset?.isCustom||!preset.baseRouteId||!validProjectId(preset.id))return null;
  const base=getProjectRoute(preset.langId,preset.baseRouteId);
  if(!base)return null;
  const existing=customRoutes.get(preset);
  if(existing?.baseTemplateId===base.projectId)return existing;
  const plan:ProjectRoutePlan={
    ...base,projectId:preset.id,baseTemplateId:base.projectId,
    title:`Шаблон: ${base.title}`,
    summary:`Проверяемая основа для цели «${preset.title}»: ${base.summary} Автоматические проверки относятся к контрактам этого шаблона, а не ко всем пожеланиям собственного проекта.`,
    outcome:`${base.outcome} Адаптацию интерфейса и предметной области вашей цели проверяйте отдельно.`,
    extensions:[...base.extensions,'Самостоятельная адаптация шаблона под собственную цель; проверки шаблона остаются неизменными.'],
  };
  deepFreeze(plan);
  customRoutes.set(preset,plan);
  return plan;
}
