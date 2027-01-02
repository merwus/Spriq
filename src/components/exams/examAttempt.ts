/** Local exam documents never contain answer keys. One attempt per learner and versioned variant. */
export const EXAM_PREFIX='spriq_exam_v3:';
export const MAX_ANSWER=30000;
export const examKey=(scope:string,exam:string,slot:string)=>EXAM_PREFIX+JSON.stringify([scope,exam,slot]);
/** Prefer an unfinished variation, including an existing draft. Never repeat the current problem if another exists. */
export function nextVariation(current:number,checked:readonly boolean[]):number{
  if(checked.length<=1)return 1;
  for(let offset=1;offset<checked.length;offset++){const i=(current-1+offset)%checked.length;if(!checked[i])return i+1;}
  return current%checked.length+1;
}
export interface ScoreTask {taskNumber:number;correctAnswer?:string|null;answerAliases?:string[];maxPoints:number;caseSensitive?:boolean;scoring?:'positional'|'pair'|'exact'}
export interface LanguagePhase {stage:'written'|'awaiting-oral'|'oral';writtenEndedAt:number|null;writtenExpired:boolean}
export interface ExamRun {languagePhase?:LanguagePhase;v:1;id?:string;revision:number;started:number;deadline:number|null;ended:number|null;expired:boolean;cursor:number;answers:Record<string,string>}
export function newRun(now:number,minutes:number|null):ExamRun {
  const id=globalThis.crypto?.randomUUID?.()??now.toString(36)+'-'+Math.random().toString(36).slice(2,14);
  return {v:1,id,revision:0,started:now,deadline:minutes!==null&&Number.isFinite(minutes)&&minutes>0?now+Math.round(minutes*60000):null,ended:null,expired:false,cursor:1,answers:{}};
}
/** Two independently timed parts for explicitly selected new language attempts. */
export function newPhasedRun(now:number,writtenMinutes:number):ExamRun{return {...newRun(now,writtenMinutes),languagePhase:{stage:'written',writtenEndedAt:null,writtenExpired:false}}}
export function closeWrittenPhase(run:ExamRun,now:number,firstOral:number):ExamRun{
  if(run.ended!==null||run.languagePhase?.stage!=='written'||run.deadline===null)return run;
  const expired=now>=run.deadline;
  return {...run,deadline:null,cursor:firstOral,languagePhase:{stage:'awaiting-oral',writtenEndedAt:Math.max(run.started,expired?run.deadline:now),writtenExpired:expired},revision:run.revision+1};
}
export function openOralPhase(run:ExamRun,now:number,minutes:number):ExamRun{
  if(run.ended!==null||run.languagePhase?.stage!=='awaiting-oral'||run.languagePhase.writtenEndedAt===null||now<run.languagePhase.writtenEndedAt||!Number.isFinite(minutes)||minutes<=0)return run;
  return {...run,deadline:now+Math.round(minutes*60000),languagePhase:{...run.languagePhase,stage:'oral'},revision:run.revision+1};
}
/** The clock is checked at the point of submission, not only on the next timer tick. */
export function completeExamRun(run:ExamRun,now:number):ExamRun{
  if(run.ended!==null||run.languagePhase&&run.languagePhase.stage!=='oral')return run;
  const expired=run.deadline!==null&&now>=run.deadline;
  return {...run,ended:Math.max(run.started,expired?run.deadline!:now),expired,revision:run.revision+1};
}
export function readRun(raw:string|null):ExamRun|null {
  if(!raw)return null;
  try {
    const v=JSON.parse(raw);
    if(v?.v!==1||(v.id!==undefined&&(typeof v.id!=='string'||!/^[-a-z0-9]{5,64}$/i.test(v.id)))||!Number.isSafeInteger(v.revision)||v.revision<0||!Number.isFinite(v.started)||v.started<=0||
      !(v.ended===null||(Number.isFinite(v.ended)&&v.ended>=v.started))||
      !(v.deadline===null||(Number.isFinite(v.deadline)&&v.deadline>=v.started))||
      typeof v.expired!=='boolean'||!Number.isInteger(v.cursor)||v.cursor<1||v.cursor>150||
      typeof v.answers!=='object'||!v.answers||Array.isArray(v.answers)||Object.keys(v.answers).length>150) return null;
    if(v.languagePhase!==undefined){const p=v.languagePhase;
      if(!p||!['written','awaiting-oral','oral'].includes(p.stage)||typeof p.writtenExpired!=='boolean'||(v.ended===null&&v.expired)||(v.ended!==null&&v.deadline!==null&&(v.ended>v.deadline||v.expired&&v.ended!==v.deadline))||
        (p.stage==='written'?(p.writtenEndedAt!==null||p.writtenExpired||v.deadline===null||v.ended!==null):!Number.isFinite(p.writtenEndedAt)||p.writtenEndedAt<v.started)||
        (p.stage==='awaiting-oral'&&(v.deadline!==null||v.ended!==null))||
        (p.stage==='oral'&&(v.deadline===null||v.deadline<p.writtenEndedAt||(v.ended!==null&&v.ended<p.writtenEndedAt))))return null;
    }
    if(!Object.entries(v.answers).every(([k,s])=>/^[1-9]\d{0,2}$/.test(k)&&typeof s==='string'&&s.length<=MAX_ANSWER))return null;
    return v;
  }catch{return null;}
}
export function loadExamValue(key:string):string|null {try{return localStorage.getItem(key);}catch{return null;}}
/** Coordinates active tabs. A conflict is never silently resolved by replacing a newer answer. */
export function saveRun(storage:Pick<Storage,'getItem'|'setItem'>,key:string,expected:string|null,run:ExamRun){
  const raw=JSON.stringify(run);
  try{
    if(storage.getItem(key)!==expected)return {state:'conflict' as const,raw:expected};
    storage.setItem(key,raw);return {state:'saved' as const,raw};
  }catch{return {state:'unavailable' as const,raw:expected};}
}
const normalize=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/−/g,'-');
export function answerMatches(input:string,answer:string){
  const a=normalize(input),b=normalize(answer);
  if(!a||!b)return false;
  if(a===b)return true;
  // Code strings such as 0010 must retain leading zeroes; never coerce huge integer strings with Number().
  const decimal=/^[+-]?(?:0|[1-9]\d*)(?:[.,]\d+)?$/;
  if(!decimal.test(a)||!decimal.test(b))return false;
  const canonical=(s:string)=>{let [i,f='']=s.replace(',','.').replace(/^\+/,'').split('.');f=f.replace(/0+$/,'');if(i==='-0'&&!f)i='0';return i+(f?'.'+f:'');};
  return canonical(a)===canonical(b);
}
export function scoreAnswer(task:ScoreTask,input:string=''){
  const max=Math.max(0,task.maxPoints);
  if(!input.trim())return {status:'empty' as const,points:0,pending:0};
  if(!task.correctAnswer?.trim())return {status:'manual' as const,points:0,pending:max};
  if(task.scoring==='pair'){
    const expected=task.correctAnswer.trim().split(/\s+/u),given=input.trim().split(/\s+/u);
    if(given.length>2||expected.length!==2||!given.every(x=>/^-?\d+$/.test(x)))return {status:'incorrect' as const,points:0,pending:0};
    const [a,b]=expected,[x,y]=given;
    if(a===x&&b===y)return {status:'correct' as const,points:max,pending:0};
    const partial=a===x||b===y||(a===y&&b===x);return {status:partial?'partial' as const:'incorrect' as const,points:partial?1:0,pending:0};
  }
  if(task.scoring==='positional'){
    const key=task.correctAnswer.replace(/\s+/gu,''),given=input.replace(/\s+/gu,'');
    if(!/^\d+$/.test(given)||given.length>key.length)return {status:'incorrect' as const,points:0,pending:0};
    const errors=Array.from(key).filter((digit,i)=>given[i]!==digit).length;
    const points=Math.max(0,max-errors);
    return {status:!errors?'correct' as const:points?'partial' as const:'incorrect' as const,points,pending:0};
  }
  // Capital letters distinguish alleles at the same locus (AA, Aa, aa). Other case-sensitive formats must declare the flag.
  const key=task.correctAnswer,genotype=/^[A-Za-z]{2,16}$/.test(key)&&key.length%2===0&&Array.from({length:key.length/2},(_,i)=>key[2*i].toLowerCase()===key[2*i+1].toLowerCase()).every(Boolean);
  const eq=task.caseSensitive||genotype?(s:string,a:string)=>s.trim().normalize('NFC')===a.trim().normalize('NFC'):answerMatches;
  if([key,...(task.answerAliases??[])].some(a=>eq(input,a)))return {status:'correct' as const,points:max,pending:0};
  return {status:'incorrect' as const,points:0,pending:max>1?max:0};
}
export function summarizeRun(tasks:ScoreTask[],answers:Record<string,string>){
  let answered=0,auto=0,points=0,manual=0,pending=0,partial=0,wrong=0;
  for(const t of tasks){const s=scoreAnswer(t,answers[t.taskNumber]);if(s.status!=='empty')answered++;
    if(s.status==='manual')manual++;if(s.status==='partial')partial++;if(s.status==='incorrect')wrong++;
    if(t.correctAnswer)auto+=t.maxPoints;points+=s.points;pending+=s.pending;
  }
  return {answered,auto,points,manual,pending,partial,wrong,skipped:tasks.length-answered};
}
