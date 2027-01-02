/** A small, account-scoped evidence journal. Never use a viewed page or an official task number as proof of skill. */
import {privateStudyKey,privateStudyKeys} from './privateStudyKey.ts';
import {readRun,scoreAnswer, type ExamRun} from '../components/exams/examAttempt.ts';
import type {EgeFullTask} from '../data/egeCatalog.ts';
import type {ExamKind,VariantSummary} from '../data/examCatalog.ts';

export const ADAPTIVE_VERSION='mock2027.1';
export type SkillTag={id:string;label:string;family:string;curated:boolean};
const infTopics:Record<string,string>={
 'Граф и таблица дорог':'graph-match','Логика и таблицы истинности':'truth-table','Запрос к связанной базе':'join-aggregate','Префиксный код':'prefix-tree','Вычислительный алгоритм':'integer-transform','Исполнитель на плоскости':'planar-motion','Растровое кодирование':'raster-size','Перебор слов':'word-enumeration','Электронная таблица':'spreadsheet-rows','Поиск в тексте':'text-search','Хранение идентификаторов':'record-size','Машина Тьюринга':'tape-trace','Машина Тьюринга: состояния':'tape-trace','IP-адресация':'network-mask','Позиционные системы':'base-conversion','Тождественная истинность':'logical-identity','Рекурсивное определение':'recurrence','Последовательности в файле':'adjacent-pairs','Динамика на клетчатом поле':'grid-dp','Игровое дерево: первый ход':'game-first','Игровое дерево: стратегия':'game-strategy','Игровое дерево: второй игрок':'game-reply','Параллельные процессы':'dependency-time','Количество программ исполнителя':'program-count-checkpoint','Кратчайший путь через вершину':'shortest-path-checkpoint','Потоковая обработка строки':'string-runs','Маска и кратность':'pattern-divisibility','Отбор непересекающихся интервалов':'interval-selection','Кластеризация измерений':'cluster-centres',
};
const normalize=(s:string)=>s.normalize('NFC').trim().toLowerCase().replace(/\s+/gu,' ');
export function skillTag(exam:ExamKind,subject:string,t:Pick<EgeFullTask,'taskNumber'|'topic'>):SkillTag{
 const topic=normalize(t.topic);
 const explicit=exam==='ege'&&subject==='informatics'?infTopics[t.topic]:null;
 // Unreviewed catalogs stay in exact topic + slot buckets. Never infer transfer from a renamed exercise.
 return {id:exam+':'+subject+':'+(explicit??('topic:'+t.taskNumber+':'+topic)),label:explicit==='tape-trace'?'Выполнение команд машины Тьюринга':t.topic,
 family:ADAPTIVE_VERSION+':'+subject+':'+t.taskNumber+':'+topic,curated:!!explicit};
}
export type Evidence={task:string;number:number;skill:SkillTag;status:'correct'|'incorrect'|'partial'|'manual'|'empty';points:number;max:number;pending:number;input?:string};
export type Attempt={v:1;type:'attempt';sourceVersion:string;id:string;exam:ExamKind;subject:string;paper:number;started:number;ended:number;possible:number;sharedPending:number;items:Evidence[]};
export type Practice={v:1;type:'practice-event';sourceVersion:string;id:string;exam:ExamKind;subject:string;paper:number;at:number;mode:'drill'|'review'|'diagnosis';item:Evidence};
export type SessionChoice='auto'|'practice'|'review'|'mock'|'rest';
export type StudyPlan={v:1;exam:ExamKind;subject:string;name:string;target:string;deadline:string;minutes:15|30|60;days:number[];intervals:[number,number,number];snooze:string|null;sessions?:Record<string,SessionChoice>};
export type LearningState={attempts:Attempt[];practices:Practice[];plan:StudyPlan|null};
type Store=Pick<Storage,'length'|'key'|'getItem'|'setItem'>;
const empty=():LearningState=>({attempts:[],practices:[],plan:null});
function put(store:Store,key:string,data:unknown,immutable=false){
 try{const raw=JSON.stringify(data);const old=store.getItem(key);if(immutable&&old!==null)return old===raw;
 store.setItem(key,raw);if(typeof window!=='undefined')window.dispatchEvent(new Event('spriq:private-study-edited'));return true;}catch{return false;}
}
const validDate=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&dayKey(new Date(x+'T12:00:00'))===x;
export const dayKey=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export function dayAfter(date:string,n:number){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+n);return dayKey(d);}
function validScopeRow(x:Record<string,unknown>){return x.v===1&&(x.exam==='ege'||x.exam==='oge')&&typeof x.subject==='string'&&/^[a-z0-9_]{1,60}$/u.test(x.subject);}
export function validPlan(p:StudyPlan){return !!p&&validScopeRow(p)&&typeof p.name==='string'&&p.name.length<=100&&typeof p.target==='string'&&p.target.length<=160&&validDate(p.deadline)&&[15,30,60].includes(p.minutes)&&Array.isArray(p.days)&&p.days.length>0&&p.days.length<=7&&new Set(p.days).size===p.days.length&&p.days.every(n=>Number.isInteger(n)&&n>=0&&n<=6)&&Array.isArray(p.intervals)&&p.intervals.length===3&&p.intervals.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=90&&(!i||n>p.intervals[i-1]))&&(p.snooze===null||validDate(p.snooze))&&(p.sessions===undefined||p.sessions!==null&&typeof p.sessions==='object'&&!Array.isArray(p.sessions)&&Object.keys(p.sessions).length<=35&&Object.entries(p.sessions).every(([d,c])=>validDate(d)&&['auto','practice','review','mock','rest'].includes(c)));}
function validItem(e:Evidence){
 if(!e||typeof e.task!=='string'||!e.task||!Number.isInteger(e.number)||e.number<1||e.number>=150||typeof e.skill?.id!=='string'||typeof e.skill.label!=='string'||typeof e.skill.family!=='string'||typeof e.skill.curated!=='boolean'||![e.max,e.points,e.pending].every(n=>Number.isInteger(n)&&n>=0&&n<200)||e.points+e.pending>e.max||(e.input!==undefined&&(typeof e.input!=='string'||e.input.length>30000)))return false;
 switch(e.status){
   case 'correct':return e.points===e.max&&e.pending===0;
   case 'partial':return e.points>0&&e.points<e.max&&e.pending===0;
   case 'incorrect':return e.points===0&&(e.pending===0||e.pending===e.max);
   case 'manual':return e.points===0&&e.pending===e.max;
   case 'empty':return e.points===0&&e.pending===0;
   default:return false;
 }
}
function validAttempt(x:Attempt){
 return !!x&&validScopeRow(x)&&x.type==='attempt'&&typeof x.id==='string'&&typeof x.sourceVersion==='string'&&Number.isFinite(x.started)&&x.started>0&&Number.isFinite(x.ended)&&x.ended>=x.started&&Number.isInteger(x.paper)&&x.paper>0&&Number.isInteger(x.possible)&&x.possible>=0&&Number.isInteger(x.sharedPending)&&x.sharedPending>=0&&Array.isArray(x.items)&&x.items.length<=150&&x.items.every(validItem)&&new Set(x.items.map(i=>i.number)).size===x.items.length&&new Set(x.items.map(i=>i.task)).size===x.items.length&&x.items.reduce((z,i)=>z+i.max,x.sharedPending)<=x.possible;
}
function validPractice(x:Practice){return !!x&&validScopeRow(x)&&x.type==='practice-event'&&typeof x.id==='string'&&typeof x.sourceVersion==='string'&&Number.isFinite(x.at)&&x.at>0&&Number.isInteger(x.paper)&&x.paper>0&&['drill','review','diagnosis'].includes(x.mode)&&validItem(x.item);}
export function readLearning(scope:string,store?:Store):LearningState{
 const state=empty();try{const s=store??localStorage;
 for(const [kind,ok] of [['attempt',validAttempt],['practice-event',validPractice]] as const){
 for(const k of privateStudyKeys(s,scope,kind)){try{const x=JSON.parse(s.getItem(k)??'null');if(ok(x)&&privateStudyKey(scope,kind,x.id)===k){if(kind==='attempt')state.attempts.push(x);else state.practices.push(x);}}catch{/* isolate corrupt entry */}}}
 const p=JSON.parse(s.getItem(privateStudyKey(scope,'plan','personal-week'))??'null');if(validPlan(p))state.plan=p;
 }catch{/* no durable storage */}state.attempts.sort((a,b)=>a.ended-b.ended);state.practices.sort((a,b)=>a.at-b.at);return state;
}
export function savePlan(scope:string,plan:StudyPlan,store:Store=localStorage){return validPlan(plan)&&put(store,privateStudyKey(scope,'plan','personal-week'),plan);}
export function evidence(exam:ExamKind,subject:string,t:EgeFullTask,input:string='',tag=skillTag(exam,subject,t)):Evidence{
 return {task:t.id,number:t.taskNumber,skill:tag,...scoreAnswer(t,input),max:t.maxPoints,...(input?{input}:{})};
}
export function archive(scope:string,v:VariantSummary,tasks:EgeFullTask[],run:ExamRun,store:Store=localStorage):boolean{
 if(run.ended===null)return false;
 if(run.languagePhase){const numbered=new Set(tasks.map(t=>t.taskNumber));if(run.languagePhase.stage!=='oral'||!readRun(JSON.stringify(run))||!tasks.some(t=>t.taskNumber===run.cursor&&t.part===2)||Object.keys(run.answers).some(k=>!numbered.has(+k)))return false;}
 const id=v.id+'-'+(run.id??run.started),key=privateStudyKey(scope,'attempt',id);
 // Existing immutable checkpoints are never rewritten, including after a later curriculum revision.
 const prior=store.getItem(key);if(prior!==null){try{const x=JSON.parse(prior);return validAttempt(x)&&x.id===id&&x.exam===v.exam&&x.subject===v.subjectId&&x.ended===run.ended;}catch{return false;}}
 const items=tasks.map(t=>evidence(v.exam,v.subjectId,t,run.answers[t.taskNumber]));
 const x:Attempt={v:1,type:'attempt',sourceVersion:ADAPTIVE_VERSION,id,exam:v.exam,subject:v.subjectId,paper:v.number,started:run.started,ended:run.ended,possible:v.maxPrimary,sharedPending:items.some(i=>i.status==='manual')?(v.sharedManualPoints??0):0,items};
 return put(store,key,x,true);
}
export function recordPractice(scope:string,v:VariantSummary,t:EgeFullTask,input:string,mode:Practice['mode'],tag=skillTag(v.exam,v.subjectId,t),at=Date.now(),store:Store=localStorage){
 const id='exam-'+(globalThis.crypto?.randomUUID?.()??(at+'-'+Math.random().toString(36).slice(2)));
 const event:Practice={v:1,type:'practice-event',sourceVersion:ADAPTIVE_VERSION,id,exam:v.exam,subject:v.subjectId,paper:v.number,at,mode,item:evidence(v.exam,v.subjectId,t,input,tag)};
 return put(store,privateStudyKey(scope,'practice-event',id),event,true);
}
export type Obs=Evidence&{at:number;paper:number};
export function observations(state:LearningState,exam:ExamKind,subject:string):Obs[]{
 return [...state.attempts.filter(x=>x.exam===exam&&x.subject===subject).flatMap(a=>a.items.map(item=>({...item,at:a.ended,paper:a.paper}))),
 ...state.practices.filter(x=>x.exam===exam&&x.subject===subject).map(x=>({...x.item,at:x.at,paper:x.paper}))].sort((a,b)=>a.at-b.at);
}
export type SkillRow={tag:SkillTag;sample:Obs;errors:number;correct:number;seen:Set<string>;families:Set<string>;due:string|null;stage:number;transfer:boolean};
export function skillRows(obs:Obs[],intervals=[1,3,7]):SkillRow[]{
 const map=new Map<string,SkillRow>();for(const o of obs){
 const id=o.skill.id, prior=map.get(id),row:SkillRow=prior??{tag:o.skill,sample:o,errors:0,correct:0,seen:new Set(),families:new Set(),due:null,stage:0,transfer:false};
 const newTask=!row.seen.has(o.task),different=!row.families.has(o.skill.family),date=dayKey(new Date(o.at));
 row.seen.add(o.task); // A submitted paper can reveal ALL solutions. Unanswered items are not errors.
 if(o.status==='empty'||o.status==='manual'||o.pending>0){row.families.add(o.skill.family);map.set(id,row);continue;}
 if(o.status==='incorrect'||o.status==='partial'){row.errors++;row.stage=0;row.transfer=false;row.due=date;row.sample=o;}
 else if(o.status==='correct'){row.correct++;if(row.errors&&newTask&&(!row.due||date>=row.due)){
 const delayed=o.at-row.sample.at>=86400000;
 if(delayed&&different&&row.tag.curated)row.transfer=true;
 row.due=row.stage>=intervals.length?null:dayAfter(date,intervals[row.stage]);row.stage=Math.min(row.stage+1,intervals.length);
 }}
 row.families.add(o.skill.family);map.set(id,row);
 }return [...map.values()].filter(r=>r.errors||r.correct).sort((a,b)=>(a.due??'9999').localeCompare(b.due??'9999')||b.errors-a.errors||a.tag.label.localeCompare(b.tag.label,'ru'));
}
export function upcomingWeek(plan:StudyPlan,from:string){
 return Array.from({length:7},(_,i)=>{const date=dayAfter(from,i),d=new Date(date+'T12:00:00');const choice=plan.sessions?.[date]??'auto';return {date,choice,active:choice!=='rest'&&date<=plan.deadline&&(!plan.snooze||date>=plan.snooze)&&(choice!=='auto'||plan.days.includes(d.getDay()))};});
}
export function nextStep(state:LearningState,plan:StudyPlan,today:string){
 const obs=observations(state,plan.exam,plan.subject),rows=skillRows(obs,plan.intervals),due=rows.find(x=>x.due&&x.due<=today);
 const choice=plan.sessions?.[today]??'auto';
 if(choice==='mock')return {kind:'mock' as const,id:'',label:'Открыть пробный вариант',why:'На этот день вы выбрали работу целиком. Её можно начать без таймера и продолжить позже.'};
 if(due&&choice!=='practice')return {kind:'review' as const,id:due.tag.id,label:'Повторить: '+due.tag.label,why:'В прежнем ответе была ошибка. На этот раз будет новое условие.'};
 const n=obs.filter(x=>!['empty','manual'].includes(x.status)).length;
 return choice==='review'&&!due?{kind:'diagnosis' as const,id:'',label:'Проверить себя на новой задаче',why:'Повторять ошибки сегодня не требуется; доступна самостоятельная практика.'}:n<3?{kind:'diagnosis' as const,id:'',label:'Пройти короткую диагностику',why:'Три разных задания помогут выбрать, с чего начать.'}:
 {kind:'diagnosis' as const,id:'',label:'Решить следующую подборку',why:'Срочных повторений нет. Продолжите с ещё не решённых заданий.'};
}
