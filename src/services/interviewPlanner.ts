import type { InterviewOpenQ, InterviewQuestion, InterviewTrack } from '../data/interviewCatalog';

export type InterviewLevel = 'any' | InterviewQuestion['level'];
export type RoundMode = 'practice' | 'mock';
export type InterviewTaskKind='all'|'code'|'workspace'|'open';
export type RoundPlan = { level: InterviewLevel; competency: string; size: 3 | 6 | 10 | 'all';kind?:InterviewTaskKind };
export const DEFAULT_ROUND: RoundPlan = { level: 'any', competency: '', size: 6 };
export const FORMAT_LABELS: Record<InterviewQuestion['type'],string> = {
  single: 'один ответ', multi: 'несколько ответов', matching: 'сопоставление', ordering: 'порядок действий', open: 'развёрнутый ответ', code: 'код',
};
const order = {Junior:0,Middle:1,Senior:2};
export function levelPool(track: InterviewTrack, level: InterviewLevel, kind:InterviewTaskKind='all') {
  return track.questions.filter(q => (level==='any' || q.level===level) && (kind==='all'||kind==='open'&&q.type==='open'&&!q.manualCode||kind==='code'&&(q.type==='code'||q.type==='open'&&Boolean(q.manualCode))||kind==='workspace'&&(q.type==='code'&&Boolean(q.workspace)||q.type==='open'&&Boolean(q.manualCode?.workspace))));
}
/** Prioritize previously unseen prompts, then diversify competencies and formats. Ties follow the authored order. */
export function composeRound(track: InterviewTrack, plan: RoundPlan, seen: ReadonlySet<string> = new Set()): InterviewQuestion[] {
  const pool = levelPool(track,plan.level,plan.kind).filter(q => !plan.competency || q.competency===plan.competency);
  const count = plan.size==='all'?pool.length:Math.min(plan.size,pool.length);
  const picked: InterviewQuestion[] = [], skills = new Map<string,number>(), types = new Map<string,number>();
  while (picked.length<count && pool.length) {
    const priority = (q:InterviewQuestion) => (seen.has(q.id)?2000:0) + 32*(skills.get(q.competency)??0) + 8*(types.get(q.type)??0) + order[q.level];
    let best=0; for(let i=1;i<pool.length;i++) if(priority(pool[i])<priority(pool[best]))best=i;
    const [q]=pool.splice(best,1); picked.push(q);skills.set(q.competency,(skills.get(q.competency)??0)+1);types.set(q.type,(types.get(q.type)??0)+1);
  }
  return picked.sort((a,b)=>order[a.level]-order[b.level]);
}
export function questionCount(n:number) {const last=n%10,teens=n%100;return `${n} ${last===1&&teens!==11?'вопрос':last>=2&&last<=4&&!(teens>=12&&teens<=14)?'вопроса':'вопросов'}`;}
export function estimateRound(qs:InterviewQuestion[]) {return qs.reduce((sum,q)=>sum+((q.type==='code'&&q.workspace||q.type==='open'&&q.manualCode?.workspace)?14:q.type==='open'&&q.manualCode?7:{single:1,multi:2,ordering:2,matching:3,open:4,code:7}[q.type]),0);}

// Keep pointers/history device-local by design; vacancy descriptions and written answers do not belong in history.
export type RoundPointer = {sessionId:string;trackId:string;trackTitle:string;mode:RoundMode;questionIds:string[];startedAt:number;limitMinutes:number;extras?:InterviewOpenQ[]};
export type RoundAttempt = Omit<RoundPointer,'extras'> & {finishedAt:number;scorePct:number|null;checked:number;correct:number;manual:number;skipped:number;unavailable:number;missedIds:string[]};
const key=(scope:string,slot:'active'|'history')=>`spriq_interview_${slot}_v2:${encodeURIComponent(scope)}`;
const text=(x:unknown,n=260):x is string=>typeof x==='string'&&x.length>0&&x.length<=n;
const strings=(x:unknown,max=350,size=240):x is string[]=>Array.isArray(x)&&x.length<=max&&x.every(s=>text(s,size));
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const timestamp=(x:unknown):x is number=>num(x)&&x<=8640000000000000;
function validExtra(q:unknown):q is InterviewOpenQ {return obj(q)&&q.type==='open'&&text(q.id)&&q.id.startsWith('custom_open_')&&text(q.prompt,1800)&&text(q.competency)&&['Junior','Middle','Senior'].includes(String(q.level))&&num(q.minWords)&&strings(q.keywords,50)&&strings(q.rubric,20,900)&&strings(q.tags,15)&&text(q.modelAnswer,5000)&&text(q.explanation,2200);}
function validPointer(p:unknown):p is RoundPointer {return obj(p)&&text(p.sessionId)&&text(p.trackId)&&text(p.trackTitle)&&timestamp(p.startedAt)&&num(p.limitMinutes)&&p.limitMinutes<=180&&(p.mode==='practice'||p.mode==='mock')&&strings(p.questionIds)&&p.questionIds.length>0&&new Set(p.questionIds).size===p.questionIds.length&&(p.extras===undefined||(Array.isArray(p.extras)&&p.extras.length<=2&&p.extras.every(validExtra)));}
function validAttempt(p:unknown):p is RoundAttempt {if(!validPointer(p))return false;const a=p as unknown as Record<string,unknown>;return timestamp(a.finishedAt)&&(a.scorePct===null||(num(a.scorePct)&&a.scorePct<=100))&&[a.correct,a.checked,a.manual,a.skipped,a.unavailable].every(num)&&strings(a.missedIds);}
const read=(scope:string,slot:'active'|'history'):unknown=>{try{return JSON.parse(localStorage.getItem(key(scope,slot))||'null');}catch{return null;}};
export function loadActiveRound(scope:string):RoundPointer|null {const v=read(scope,'active');return validPointer(v)?v:null;}
export function storeActiveRound(scope:string,v:RoundPointer|null):boolean {try{if(v)localStorage.setItem(key(scope,'active'),JSON.stringify(v));else localStorage.removeItem(key(scope,'active'));return true;}catch{return false;}}
export function loadAttempts(scope:string):RoundAttempt[] {const v=read(scope,'history');return Array.isArray(v)?v.filter(validAttempt).slice(0,20):[];}
export function storeAttempt(scope:string,a:RoundAttempt):boolean {try{localStorage.setItem(key(scope,'history'),JSON.stringify([a,...loadAttempts(scope).filter(h=>h.sessionId!==a.sessionId)].slice(0,20)));return true;}catch{return false;}}
export function describeRound(track:InterviewTrack,mode:RoundMode,limitMinutes=0):RoundPointer {
  const extras=track.questions.filter((q):q is InterviewOpenQ=>q.type==='open'&&q.id.startsWith('custom_open_'));
  return {sessionId:globalThis.crypto?.randomUUID?.()??`s_${Date.now()}_${Math.random().toString(36).slice(2)}`,trackId:track.id,trackTitle:track.title.slice(0,240),mode,limitMinutes:mode==='mock'?limitMinutes:0,startedAt:Date.now(),questionIds:track.questions.map(q=>q.id),...(extras.length?{extras}:{})};
}
export function restoreRound(pointer:RoundPointer,catalog:InterviewTrack[]):InterviewTrack|null {
  const custom=pointer.trackId.startsWith('custom_');
  const base=catalog.find(t=>t.id===pointer.trackId);
  if(!base&&!custom)return null;
  const possible=base?.questions??[...catalog.flatMap(t=>t.questions),...(pointer.extras??[])];
  const byId=new Map(possible.map(q=>[q.id,q]));const questions=pointer.questionIds.map(id=>byId.get(id));
  if (!questions.length || questions.some(q=>!q))return null;
  return {...(base??{id:pointer.trackId,title:pointer.trackTitle,subtitle:'Вопросы по выбранной вакансии',accent:'var(--accent)',softBg:'var(--accent-soft)',border:'var(--accent-border)'}),questions:questions as InterviewQuestion[]};
}
export type HubPreferences={roleId:string;specialization:string;plan:RoundPlan;mode:RoundMode;limit:number};
const settingsKey=(scope:string)=>'spriq_interview_setup_v2:'+encodeURIComponent(scope);
export function loadHubPreferences(scope:string,catalog:InterviewTrack[],roles:InterviewTrack[],defaultRole:string):HubPreferences {
  const defaults:HubPreferences={roleId:defaultRole,specialization:'it_backend',plan:{...DEFAULT_ROUND},mode:'practice',limit:0};
  try {const v:unknown=JSON.parse(localStorage.getItem(settingsKey(scope))||'null');if(!obj(v)||!obj(v.plan))return defaults;
    const rawPlan=v.plan;const role=roles.find(t=>t.id===v.roleId)??roles.find(t=>t.id===defaultRole)!;const spec=catalog.find(t=>t.id===v.specialization&&(t.id==='it_backend'||!roles.some(r=>r.id===t.id)))?.id??'it_backend';
    const tr=role.id==='it_backend'?catalog.find(t=>t.id===spec)??role:role;
    const lv=tr.questions.some(q=>q.level===rawPlan.level)?v.plan.level as InterviewLevel:'any';
    const size=[3,6,10,'all'].includes(v.plan.size as number|'all')?v.plan.size as RoundPlan['size']:DEFAULT_ROUND.size;
    const chosenKind=typeof rawPlan.kind==='string'&&['all','code','workspace','open'].includes(rawPlan.kind)?rawPlan.kind as InterviewTaskKind:undefined;
    const kind=chosenKind&&levelPool(tr,lv,chosenKind).length?chosenKind:undefined;
    return {roleId:role.id,specialization:spec,plan:{level:lv,size,...(kind?{kind}:{}),competency:levelPool(tr,lv,kind).some(q=>q.competency===rawPlan.competency)?String(v.plan.competency):''},mode:v.mode==='mock'?'mock':'practice',limit:[10,25,45].includes(Number(v.limit))?Number(v.limit):0};
  }catch{return defaults;}
}
export function saveHubPreferences(scope:string,p:HubPreferences){try{localStorage.setItem(settingsKey(scope),JSON.stringify(p));}catch{/* The session write itself reports unavailable local storage. */}}
