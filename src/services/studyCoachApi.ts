import {throwIfAiRefusal,isAiRefusalError} from './aiRefusal.ts';
/** Optional local AI advice. No reference answer, code mutation, grading or progress changes. */
import type { ProgLangId } from '../data/programmingCurriculum';
import type { CustomPetSpec } from './customPetProjectsStore';

export const COACH_CODE_MAX = 1800;
export const COACH_TASK_MAX = 1200;
export const COACH_QUESTION_MAX = 500;
export const COACH_GOAL_FIELD_MAX = 800;
export const COACH_GOAL_QUESTION_MAX = 1000;
export const GOAL_ADVICE_FIELDS = ['problem','targetUsers','interfaceType','dataStorage','architecture','constraints'] as const;
export type GoalAdviceSpec = Pick<CustomPetSpec, typeof GOAL_ADVICE_FIELDS[number]>;
export interface CodeMentorRequest {
  lang:ProgLangId;
  topicTitle:string;
  taskPrompt:string;
  userCode:string;
  question?:string;
}
export interface GoalAdvisorRequest {
  lang:ProgLangId;
  currentTitle:string;
  spec:GoalAdviceSpec;
  userMessage:string;
}
export type CoachFallback = 'local-curriculum'|'local-architect';
export interface CoachReply {
  status:'generated'|'unavailable';
  engine:'local-ai'|CoachFallback;
  model:string|null;
  reply:string;
  reason:string|null;
}
const MAX_REPLY=4000;
const TIMEOUT_MS=120000;
function object(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
const clean=(value:unknown,max:number):string=>typeof value==='string'?Array.from(value.trim()).slice(0,max).join(''):'';
export const coachChars=(value:string)=>Array.from(value).length;

export function goalAdviceSpec(spec:CustomPetSpec):GoalAdviceSpec {
  // Explicit field allowlist: never send history, generated blueprints, source files, or other user data.
  return Object.fromEntries(GOAL_ADVICE_FIELDS.map(key=>[key,spec[key]??''])) as GoalAdviceSpec;
}
function unavailable(engine:CoachFallback,reason:string):CoachReply{
  return {status:'unavailable',engine,model:null,reply:'',reason};
}
export function normalizeCoachReply(value:unknown,fallback:CoachFallback):CoachReply{
  if(!object(value))return unavailable(fallback,'Сервер не подтвердил ответ локальной модели.');
  // The backend's public AI identifier is local-ai; llama.cpp is a recognized
  // legacy local runtime identifier, not a generic string claiming AI.
  const real=value.engine==='local-ai'||value.engine==='llama.cpp';
  const reply=clean(value.reply,MAX_REPLY);
  if(real&&reply)return {status:'generated',engine:'local-ai',model:clean(value.model,180)||null,reply,reason:null};
  // Fallback engines do not return a fabricated AI bubble; authored local hints stay separate.
  return unavailable(fallback,clean(value.reason,500)||'Локальная ИИ-модель сейчас не вернула проверенный совет.');
}
function invalid(fallback:CoachFallback,reason:string){return Promise.resolve(unavailable(fallback,reason));}
async function requestAdvice(path:'mentor'|'pet-chat',body:CodeMentorRequest|GoalAdvisorRequest,fallback:CoachFallback,signal:AbortSignal):Promise<CoachReply>{
  if(signal.aborted)throw signal.reason??new DOMException('Запрос отменён','AbortError');
  try{
    const response=await fetch('/api/code/'+path,{
      method:'POST',credentials:'same-origin',cache:'no-store',
      signal:AbortSignal.any([signal,AbortSignal.timeout(TIMEOUT_MS)]),
      headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(body),
    });
    if(signal.aborted)throw signal.reason??new DOMException('Запрос отменён','AbortError');
    await throwIfAiRefusal(response);
    const data:unknown=await response.json().catch(()=>null);
    if(!response.ok){
      const detail=object(data)?data.detail:null;
      const reason=typeof detail==='string'?clean(detail,500):object(detail)?clean(detail.message,500):'';
      return unavailable(fallback,reason||'Не удалось получить совет (HTTP '+response.status+').');
    }
    return normalizeCoachReply(data,fallback);
  }catch(error){
    if(signal.aborted)throw signal.reason??new DOMException('Запрос отменён','AbortError');
    if(isAiRefusalError(error))throw error;
    return unavailable(fallback,error instanceof DOMException&&error.name==='TimeoutError'?'Локальная модель не ответила за допустимое время.':
      'Не удалось соединиться с локальной моделью SPRIQ.');
  }
}
export function requestCodeMentor(body:CodeMentorRequest,signal:AbortSignal):Promise<CoachReply>{
  if(coachChars(body.userCode)>COACH_CODE_MAX)return invalid('local-curriculum','Код длиннее лимита. Задайте вопрос без отправки кода.');
  if(!body.topicTitle.trim()||coachChars(body.topicTitle)>160||!body.taskPrompt.trim()||coachChars(body.taskPrompt)>COACH_TASK_MAX||
     coachChars(body.question??'')>COACH_QUESTION_MAX)return invalid('local-curriculum','Условие или вопрос превышают лимит. Уточните вопрос.');
  const payload:CodeMentorRequest={lang:body.lang,topicTitle:body.topicTitle,taskPrompt:body.taskPrompt,userCode:body.userCode,
    ...(body.question?.trim()?{question:body.question.trim()}:{})};
  return requestAdvice('mentor',payload,'local-curriculum',signal);
}
export function requestGoalAdvice(body:GoalAdvisorRequest,signal:AbortSignal):Promise<CoachReply>{
  if(coachChars(body.currentTitle)>160||!body.userMessage.trim()||coachChars(body.userMessage)>COACH_GOAL_QUESTION_MAX||
    GOAL_ADVICE_FIELDS.some(key=>coachChars(body.spec[key])>COACH_GOAL_FIELD_MAX))return invalid('local-architect','Заполненные поля или вопрос превышают допустимый размер.');
  // Even if a caller passed extra properties in JS, reconstruct the payload.
  const spec=Object.fromEntries(GOAL_ADVICE_FIELDS.map(key=>[key,body.spec[key]])) as GoalAdviceSpec;
  return requestAdvice('pet-chat',{lang:body.lang,currentTitle:body.currentTitle,spec,userMessage:body.userMessage.trim()},'local-architect',signal);
}
