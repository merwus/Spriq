import type { ProgLangId } from '../data/programmingCurriculum.ts';
import { DIAGNOSTIC_VERSION, DIAGNOSTIC_QUESTION_IDS, validDiagnosticGoal } from '../data/programmingDiagnosticIdentity.ts';
import type { DiagnosticAnswers } from '../data/programmingDiagnosticPlan.ts';

export const CODE_DIAGNOSTIC_PREFIX='spriq_code_diagnostic_v1:';
export interface DiagnosticAttempt {
  version:string; goal:string; current:number; answers:DiagnosticAnswers;
  finished:boolean; started:boolean;
}
export interface DiagnosticSnapshot {attempt:DiagnosticAttempt; raw:string|null}
type StoragePort=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const own=(o:object,k:string)=>Object.hasOwn(o,k);
export function diagnosticKey(scope:string,lang:ProgLangId){
  if(!/^(guest|account:[1-9]\d*)$/.test(scope)||!own(DIAGNOSTIC_QUESTION_IDS,lang))throw Error('Некорректный профиль диагностики.');
  return CODE_DIAGNOSTIC_PREFIX+JSON.stringify([scope,lang,DIAGNOSTIC_VERSION]);
}
export function diagnosticKeyParts(key:string):{scope:string;lang:ProgLangId;version:string}|null {
  if(!key.startsWith(CODE_DIAGNOSTIC_PREFIX)||key.length>250)return null;
  try{
    const parts:unknown=JSON.parse(key.slice(CODE_DIAGNOSTIC_PREFIX.length));
    if(!Array.isArray(parts)||parts.length!==3||!parts.every(p=>typeof p==='string'))return null;
    const [scope,lang,version]=parts;
    if(!/^(guest|account:[1-9]\d*)$/.test(scope)||!own(DIAGNOSTIC_QUESTION_IDS,lang)||!/^\d{4}-\d{2}-\d{2}\.\d+$/.test(version)||CODE_DIAGNOSTIC_PREFIX+JSON.stringify(parts)!==key)return null;
    return {scope,lang:lang as ProgLangId,version};
  }catch{return null;}
}
export function newDiagnosticAttempt():DiagnosticAttempt {
  return {version:DIAGNOSTIC_VERSION,goal:'explore',current:0,answers:{},finished:false,started:false};
}
export function parseDiagnosticAttempt(lang:ProgLangId,raw:string):DiagnosticAttempt|null{
  if(raw.length>10000)return null;
  try{
    const value=JSON.parse(raw);
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='answers,current,finished,goal,started,version')return null;
    const questions=DIAGNOSTIC_QUESTION_IDS[lang],ids=new Set(questions);
    if(value.version!==DIAGNOSTIC_VERSION||!validDiagnosticGoal(lang,value.goal)||typeof value.started!=='boolean'||typeof value.finished!=='boolean'||
       !Number.isInteger(value.current)||value.current<0||value.current>=questions.length||
       !value.answers||typeof value.answers!=='object'||Array.isArray(value.answers))return null;
    const answers:DiagnosticAnswers={};
    for(const [id,index] of Object.entries(value.answers)){
      if(!ids.has(id)||typeof index!=='number'||!Number.isInteger(index)||index<-1||index>=4)return null;
      answers[id]=index;
    }
    const n=Object.keys(answers).length;
    if((!value.started&&(n||value.finished||value.current!==0))||(value.finished&&(n!==questions.length||value.current!==questions.length-1))||
      questions.slice(0,value.current).some(q=>!own(answers,q)))return null;
    return {...value,answers} as DiagnosticAttempt;
  }catch{return null;}
}
export function validateDiagnosticBackup(key:string,raw:string):boolean{
  const parts=diagnosticKeyParts(key);
  return !!parts&&parts.version===DIAGNOSTIC_VERSION&&!!parseDiagnosticAttempt(parts.lang,raw);
}
export function readDiagnostic(storage:StoragePort,scope:string,lang:ProgLangId):DiagnosticSnapshot {
  const raw=storage.getItem(diagnosticKey(scope,lang));
  if(raw===null)return {raw:null,attempt:newDiagnosticAttempt()};
  const attempt=parseDiagnosticAttempt(lang,raw);
  if(!attempt)throw Error('Сохранённая диагностика имеет неизвестный формат. Исходная запись не изменена.');
  return {attempt,raw};
}
export function writeDiagnostic(storage:StoragePort,scope:string,lang:ProgLangId,snapshot:DiagnosticSnapshot,attempt:DiagnosticAttempt):DiagnosticSnapshot {
  const key=diagnosticKey(scope,lang),raw=JSON.stringify(attempt);
  if(!parseDiagnosticAttempt(lang,raw))throw Error('Некорректное состояние диагностики.');
  if(storage.getItem(key)!==snapshot.raw)throw Error('Диагностика изменилась в другой вкладке. Загрузите сохранённую версию.');
  storage.setItem(key,raw);
  return {attempt,raw};
}
export function resetDiagnostic(storage:StoragePort,scope:string,lang:ProgLangId):DiagnosticSnapshot {
  // Caller must request an explicit confirmation; only this exact key is removed.
  storage.removeItem(diagnosticKey(scope,lang));
  return {attempt:newDiagnosticAttempt(),raw:null};
}
