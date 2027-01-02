import {recordPractice} from '../../services/adaptiveExam';
import type {VariantSummary} from '../../data/examCatalog';
import {getLanguageExamFormat} from '../../data/languageExamFormat';
import {useEffect,useMemo,useState,useRef} from 'react';
import {ArrowRight,Shuffle} from 'lucide-react';
import {ExamMaterials,ExamResponse,type ExamTask} from './ExamMaterials';
import {loadExamValue,scoreAnswer,nextVariation} from './examAttempt';
type Row={input:string;checked:boolean};
function read(key:string,strict=false):Record<string,Row>{
  try{const x=JSON.parse((strict?localStorage.getItem(key):loadExamValue(key))??'{}');if(!x||typeof x!=='object'||Array.isArray(x))return {};return Object.fromEntries(Object.entries(x).filter(([,v])=>v&&typeof v==='object'&&'input' in v&&typeof v.input==='string'&&v.input.length<=30000&&'checked' in v&&typeof v.checked==='boolean')) as Record<string,Row>;}catch(error){if(strict)throw error;return {}}
}
export function ExamDrill({tasks,scope,variant,storeKey,variantKeys,variation,selected,onSelect,onVariation,onAnswer,focusOnMount=false}:{tasks:ExamTask[];scope:string;variant:VariantSummary;focusOnMount?:false|'task'|'variation';storeKey:string;variantKeys:string[];variation:number;selected:number;onSelect:(n:number)=>void;onVariation:(n:number,destination?:'task'|'variation')=>void;onAnswer:(b:boolean)=>void}){
  const [rows,setRows]=useState(()=>read(storeKey)),[warning,setWarning]=useState('');
  const saved=useRef(rows),local=useRef(rows),dirty=useRef(new Set<number>()),[otherRevision,bumpOther]=useState(0);
  useEffect(()=>{const refresh=()=>{const r=read(storeKey);if(dirty.current.size){if([...dirty.current].some(n=>JSON.stringify(r[n])!==JSON.stringify(saved.current[n])&&JSON.stringify(r[n])!==JSON.stringify(local.current[n])))setWarning('Ответ изменён в другой вкладке. Ваш несохранённый текст оставлен здесь.');return;}saved.current=r;local.current=r;setRows(r);};const changed=(e:StorageEvent)=>{if(e.key===storeKey||e.key===null)refresh();if(e.key===null||e.key&&variantKeys.includes(e.key))bumpOther(n=>n+1);};const remote=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.scope===scope){if(d.keys?.includes(storeKey))refresh();if(d.keys?.some((k:string)=>variantKeys.includes(k)))bumpOther(n=>n+1);}};window.addEventListener('storage',changed);window.addEventListener('spriq:private-study-remote',remote);return()=>{window.removeEventListener('storage',changed);window.removeEventListener('spriq:private-study-remote',remote)}},[storeKey,scope,variantKeys]);
  const checkedFlags=useMemo(()=>variantKeys.map(k=>k!==storeKey&&!!read(k)[selected]?.checked),[variantKeys,storeKey,selected,otherRevision]);
  const checkedOther=checkedFlags.filter(Boolean).length;
  function changeVariation(n:number,destination:'task'|'variation'='task'){if(!dirty.current.size||window.confirm('Этот черновик не сохранён. Перейти к другой вариации?'))onVariation(n,destination);}
  const t=tasks.find(t=>t.taskNumber===selected)??tasks[0];
  const heading=useRef<HTMLHeadingElement>(null),feedback=useRef<HTMLDivElement>(null),variationSelect=useRef<HTMLSelectElement>(null),focusTask=useRef(focusOnMount),focusFeedback=useRef(false);
  useEffect(()=>{if(focusTask.current){const to=focusTask.current;focusTask.current=false;if(to==='variation')variationSelect.current?.focus({preventScroll:true});else heading.current?.focus()}},[t?.id]);
  function selectTask(n:number){focusTask.current='task';onSelect(n)}
  if(!t)return null;
  const row=rows[t.taskNumber]??{input:'',checked:false},s=scoreAnswer(t,row.input),format=getLanguageExamFormat(variant.exam,variant.subjectId);
  function persist(candidate=local.current,keys=dirty.current){
    try{
      const latest=read(storeKey,true);
      if([...keys].some(n=>JSON.stringify(latest[n])!==JSON.stringify(saved.current[n])&&JSON.stringify(latest[n])!==JSON.stringify(candidate[n]))){setWarning('Сохранена другая версия ответа. Ваш несохранённый текст оставлен здесь; скопируйте его перед загрузкой другой версии.');return false;}
      const updated={...latest};for(const num of keys)updated[num]=candidate[num];
      localStorage.setItem(storeKey,JSON.stringify(updated));window.dispatchEvent(new Event('spriq:private-study-edited'));saved.current=updated;local.current=updated;dirty.current.clear();setRows(updated);setWarning('');return true;
    }catch{setWarning('Браузер не смог сохранить черновик. Скопируйте ответ перед выходом.');return false;}
  }
  function put(next:Row){
    const num=t.taskNumber,updated={...local.current,[num]:next};
    if(next.checked)return persist(updated,new Set([...dirty.current,num]));
    local.current=updated;dirty.current.add(num);setRows(updated);return persist();
  }
  function reloadSaved(){
    if(dirty.current.size&&!window.confirm('Заменить несохранённые ответы сохранённой версией?'))return;
    const latest=read(storeKey);saved.current=latest;local.current=latest;dirty.current.clear();setRows(latest);setWarning('');
  }
  return <section className="exam-drill"><div className="card exam-drill-settings"><label className="exam-field exam-field-short">Номер задания<select className="select" value={t.taskNumber} onChange={e=>onSelect(+e.target.value)}>{tasks.map(x=><option key={x.id} value={x.taskNumber}>№ {x.taskNumber}{format&&x.taskNumber>format.writtenTasks?' (устное № '+(x.taskNumber-format.writtenTasks)+')':''} · {x.topic}</option>)}</select></label>
    <div className="exam-actions"><label className="exam-variation-picker">Вариация <select ref={variationSelect} className="select" aria-label="Вариация задания" value={variation} onChange={e=>changeVariation(+e.target.value,'variation')}>{variantKeys.map((_,i)=><option key={i} value={i+1}>{i+1} из {variantKeys.length}{(i+1===variation?row.checked:checkedFlags[i])?' ✓':''}</option>)}</select></label><small>Проверено: {checkedOther+(row.checked?1:0)} / {variantKeys.length}</small>{!row.checked&&<button type="button" className="btn btn-ghost btn-sm" disabled={variantKeys.length<2} onClick={()=>changeVariation(nextVariation(variation,checkedFlags))}><Shuffle size={14}/> Другая вариация № {t.taskNumber}</button>}</div><progress className="exam-drill-progress" max={variantKeys.length} value={checkedOther+(row.checked?1:0)} aria-label="Проверено вариаций выбранного номера"/></div>
    {warning&&<div role="alert" className="card-subtle"><p>{warning}</p>{dirty.current.size>0&&<div className="exam-actions"><button type="button" className="btn btn-secondary btn-sm" onClick={()=>persist()}>Повторить сохранение</button><button type="button" className="btn btn-secondary btn-sm" onClick={reloadSaved}>Загрузить сохранённую версию</button></div>}</div>}<article className="card exam-task" key={t.id}><span className="learning-kicker">ПРАКТИКА ПО НОМЕРУ · № {t.taskNumber}{format&&t.taskNumber>format.writtenTasks?' · Устное № '+(t.taskNumber-format.writtenTasks):''}</span><h3 ref={heading} tabIndex={-1}>{t.topic}</h3><div className="exam-pre">{t.prompt}</div>
    <ExamMaterials task={t} review={row.checked}/><ExamResponse task={t} input={row.input} setInput={input=>put({input,checked:false})} disabled={row.checked}/>
    {!row.checked?<button type="button" className="btn btn-primary" disabled={!row.input.trim()} onClick={()=>{if(!put({...row,checked:true}))return;focusFeedback.current=true;requestAnimationFrame(()=>{if(focusFeedback.current){focusFeedback.current=false;feedback.current?.focus()}});try{if(!recordPractice(scope,variant,t,row.input,'drill'))setWarning('Результат не записан в историю навыков.');}catch{setWarning('Результат не записан в историю навыков.');}if(t.correctAnswer&&!s.pending&&s.status!=='partial')onAnswer(s.status==='correct')}}>{t.correctAnswer?'Проверить ответ':'Сверить с образцом'}</button>:
    <div className="card-subtle exam-worked" ref={feedback} tabIndex={-1} role="status"><strong>{!t.correctAnswer?'Образец для самопроверки':s.status==='correct'?'Верно':s.status==='partial'?'Частично верно':'Не совпало с ключом'}</strong>{t.correctAnswer&&<p>Ключ: {t.correctAnswer}</p>}<p className="exam-pre">{t.solutionText}</p>{t.manualReason&&<p>{t.manualReason}</p>}
      <div className="exam-actions"><button type="button" className="btn btn-primary" disabled={variantKeys.length<2} onClick={()=>changeVariation(nextVariation(variation,checkedFlags))}><Shuffle size={15}/> Другая вариация № {t.taskNumber}</button><button type="button" className="btn btn-secondary btn-sm" onClick={()=>{put({input:'',checked:false});requestAnimationFrame(()=>heading.current?.focus())}}>Попробовать ещё раз</button>{t.taskNumber<tasks.length&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>selectTask(t.taskNumber+1)}>Следующий номер <ArrowRight size={14}/></button>}</div></div>}</article></section>;
}
