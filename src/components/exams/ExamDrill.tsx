import {recordPractice} from '../../services/adaptiveExam';
import type {VariantSummary} from '../../data/examCatalog';
import {useEffect,useMemo,useState,useRef} from 'react';
import {ArrowRight,Shuffle} from 'lucide-react';
import {ExamMaterials,ExamResponse,type ExamTask} from './ExamMaterials';
import {loadExamValue,scoreAnswer,nextVariation} from './examAttempt';
type Row={input:string;checked:boolean};
function read(key:string):Record<string,Row>{
  try{const x=JSON.parse(loadExamValue(key)??'{}');if(!x||typeof x!=='object'||Array.isArray(x))return {};return Object.fromEntries(Object.entries(x).filter(([,v])=>v&&typeof v==='object'&&'input' in v&&typeof v.input==='string'&&v.input.length<=30000&&'checked' in v&&typeof v.checked==='boolean')) as Record<string,Row>;}catch{return {}}
}
export function ExamDrill({tasks,scope,variant,storeKey,variantKeys,variation,selected,onSelect,onVariation,onAnswer}:{tasks:ExamTask[];scope:string;variant:VariantSummary;storeKey:string;variantKeys:string[];variation:number;selected:number;onSelect:(n:number)=>void;onVariation:(n:number)=>void;onAnswer:(b:boolean)=>void}){
  const [rows,setRows]=useState(()=>read(storeKey)),[warning,setWarning]=useState('');
  const saved=useRef(rows);
  useEffect(()=>{const refresh=()=>{const r=read(storeKey);saved.current=r;setRows(r);};const changed=(e:StorageEvent)=>{if(e.key===storeKey||e.key===null)refresh()};const remote=(e:Event)=>{if((e as CustomEvent).detail?.scope===scope&&(e as CustomEvent).detail?.keys?.includes(storeKey))refresh();};window.addEventListener('storage',changed);window.addEventListener('spriq:private-study-remote',remote);return()=>{window.removeEventListener('storage',changed);window.removeEventListener('spriq:private-study-remote',remote)}},[storeKey,scope]);
  const checkedFlags=useMemo(()=>variantKeys.map(k=>k!==storeKey&&!!read(k)[selected]?.checked),[variantKeys,storeKey,selected]);
  const checkedOther=checkedFlags.filter(Boolean).length;
  function changeVariation(n:number){if(!warning||window.confirm('Этот черновик не сохранён. Перейти к другой вариации?'))onVariation(n);}
  const t=tasks.find(t=>t.taskNumber===selected)??tasks[0];if(!t)return null;
  const row=rows[t.taskNumber]??{input:'',checked:false},s=scoreAnswer(t,row.input);
  function put(next:Row){const latest=read(storeKey),num=t.taskNumber;if(JSON.stringify(latest[num])!==JSON.stringify(saved.current[num])){saved.current=latest;setRows(latest);setWarning('Сохранена другая версия ответа. Она загружена; проверьте её перед продолжением.');return false;}const updated={...latest,[num]:next};setRows(updated);try{localStorage.setItem(storeKey,JSON.stringify(updated));saved.current=updated;setWarning('');return true;}catch{setWarning('Браузер не смог сохранить черновик. Скопируйте ответ перед выходом.');return false;}}
  return <section className="exam-drill"><label className="exam-field exam-field-short">Номер задания<select className="select" value={t.taskNumber} onChange={e=>onSelect(+e.target.value)}>{tasks.map(x=><option key={x.id} value={x.taskNumber}>№ {x.taskNumber} · {x.topic}</option>)}</select></label>
    <div className="exam-actions"><label className="exam-variation-picker">Вариация <select className="select" aria-label="Вариация задания" value={variation} onChange={e=>changeVariation(+e.target.value)}>{variantKeys.map((_,i)=><option key={i} value={i+1}>{i+1} из {variantKeys.length}{(i+1===variation?row.checked:checkedFlags[i])?' ✓':''}</option>)}</select></label><small>Проверено: {checkedOther+(row.checked?1:0)} / {variantKeys.length}</small><button type="button" className="btn btn-secondary btn-sm" disabled={variantKeys.length<2} onClick={()=>changeVariation(nextVariation(variation,checkedFlags))}><Shuffle size={14}/> Другая вариация № {t.taskNumber}</button></div>
    {warning&&<p role="alert">{warning}</p>}<article className="card exam-task" key={t.id}><span className="learning-kicker">ПРАКТИКА ПО НОМЕРУ · № {t.taskNumber}</span><h3>{t.topic}</h3><div className="exam-pre">{t.prompt}</div>
    <ExamMaterials task={t} review={row.checked}/><ExamResponse task={t} input={row.input} setInput={input=>put({input,checked:false})} disabled={row.checked}/>
    {!row.checked?<button type="button" className="btn btn-primary" disabled={!row.input.trim()} onClick={()=>{if(!put({...row,checked:true}))return;try{if(!recordPractice(scope,variant,t,row.input,'drill'))setWarning('Результат не записан в историю навыков.');}catch{setWarning('Результат не записан в историю навыков.');}if(t.correctAnswer&&!s.pending&&s.status!=='partial')onAnswer(s.status==='correct')}}>{t.correctAnswer?'Проверить ответ':'Сверить с образцом'}</button>:
    <div className="card-subtle exam-worked" role="status"><strong>{!t.correctAnswer?'Образец для самопроверки':s.status==='correct'?'Верно':s.status==='partial'?'Частично верно':'Не совпало с ключом'}</strong>{t.correctAnswer&&<p>Ключ: {t.correctAnswer}</p>}<p className="exam-pre">{t.solutionText}</p>{t.manualReason&&<p>{t.manualReason}</p>}
      <div className="exam-actions"><button type="button" className="btn btn-secondary btn-sm" onClick={()=>put({input:'',checked:false})}>Попробовать ещё раз</button>{t.taskNumber<tasks.length&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>onSelect(t.taskNumber+1)}>Следующий номер <ArrowRight size={14}/></button>}</div></div>}</article></section>;
}
