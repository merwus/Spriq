import { lazy, Suspense, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { InterviewVoiceAnswer } from './InterviewVoiceAnswer';
import { InterviewWorkspace } from './InterviewWorkspace';
import type { InterviewQuestion } from '../../data/interviewCatalog';
import { shuffledIndices, type InterviewAnswer } from '../../services/interviewSession';
const Editor = lazy(() => import('../CodeEditor').then(m=>({default:m.CodeEditor})));
export const TYPE_LABELS:Record<InterviewQuestion['type'],string> = {single:'Один ответ',multi:'Несколько ответов',matching:'Соответствия',ordering:'Порядок шагов',open:'Развёрнутый ответ',code:'Практика с кодом'};
export const VERDICT_LABELS = {correct:'Верно',incorrect:'Нужно доработать',manual:'Самопроверка',unavailable:'Без автопроверки',skipped:'Не отправлено'};
export function formatAnswer(q:InterviewQuestion,a:InterviewAnswer): string {
  if(q.type==='single'||q.type==='multi') return a.selected?.map(i=>q.options[i]).join('; ') || '';
  if((q.type==='code'&&q.workspace)||(q.type==='open'&&q.manualCode?.workspace)) return a.workspace? a.workspace.files.length+' файлов проекта':'';
  if(q.type==='open'&&q.manualCode)return a.text??(a.verdict?q.manualCode.starterCode:'');
  if(q.type==='open'||q.type==='code') return a.text ?? (q.type==='code' && a.verdict ? q.starterCode : '');
  if(q.type==='matching') return q.pairs.map((p,i)=> { const j=a.pairs?.[i];return j==null?'':p.left+' → '+q.pairs[j]?.right; }).filter(Boolean).join('\n');
  if(q.type==='ordering' && (a.order||a.verdict)) return (a.order ?? shuffledIndices(q.orderedItems.length,q.id)).map((j,i)=>(i+1)+'. '+q.orderedItems[j]).join('\n');
  return '';
}
function answerKey(q:InterviewQuestion) {
  switch(q.type) {
    case 'single': return q.options[q.correctIndex];
    case 'multi': return q.correctIndices.map(i=>q.options[i]).join('; ');
    case 'matching': return q.pairs.map(p=>p.left+' → '+p.right).join('\n');
    case 'ordering': return q.orderedItems.map((s,i)=>(i+1)+'. '+s).join('\n');
    case 'open': return q.modelAnswer;
    case 'code': return q.hint;
  }
}
export function Explanation({q,a,updateRubric}:{q:InterviewQuestion;a:InterviewAnswer;updateRubric?:(rubric:number[])=>void}) {
  const checked=a.rubric??[];
  return <div className="iv-feedback-body">
    <strong>{q.type==='open'&&q.manualCode?'Возможная реализация':q.type==='open'?'Возможный ход ответа':q.type==='code'?'Подход к решению':'Разбор ответа'}</strong>
    <p className="iv-lines">{answerKey(q)}</p>
    <p>{q.explanation}</p>
    {q.type==='code' && <><p className="iv-muted">{q.workspace?'Проверяется фактическое исполнение проекта из всех файлов, включая заданные тесты.':q.testCode?'Проверяются исполнение программы и заданные тесты.':q.sqlCases?.length?'Проверяются результаты запроса относительно эталона, на основном и дополнительных наборах данных.':q.sqlSolution?'Проверяются данные запроса относительно эталона.':'Проверяется фактический вывод для примера, не общее поведение алгоритма.'}</p>{a.evidence&&<details><summary>Протокол запуска</summary><pre>{a.evidence}</pre></details>}</>}
    {q.type==='open' && <fieldset className="iv-rubric"><legend>Сверьте свой ответ</legend><p className="iv-muted">Отметьте только то, для чего в вашем ответе есть конкретный пример. Это самооценка, не автоматический балл.</p>
      {q.rubric.map((r,i)=><label key={i}><input type="checkbox" checked={checked.includes(i)} disabled={!updateRubric} onChange={()=>updateRubric?.(checked.includes(i)?checked.filter(n=>n!==i):[...checked,i])}/>{r}</label>)}
      <small>Подтверждено вами: {checked.length} из {q.rubric.length}</small></fieldset>}
  </div>;
}
export function InterviewResponse({q,a,update,locked,practice,onRun}:{q:InterviewQuestion;a:InterviewAnswer;update:(patch:Partial<InterviewAnswer>)=>void;locked:boolean;practice:boolean;onRun:()=>void}) {
  const [hint,setHint]=useState(false);
  if(q.type==='single'||q.type==='multi') return <div className="iv-options" role="group" aria-label={TYPE_LABELS[q.type]}>
    {q.options.map((s,i)=>{
      const selected=Boolean(a.selected?.includes(i));
      return <button type="button" className="tools-answer iv-option" key={i} aria-pressed={selected} disabled={locked} onClick={()=>update({selected:q.type==='single'?[i]:selected?a.selected!.filter(n=>n!==i):[...(a.selected??[]),i]})}>
        <span aria-hidden="true" className={'iv-option-mark '+(q.type==='multi'?'iv-square':'')}>{selected?'✓':''}</span><span>{s}</span></button>;})}
  </div>;
  if(q.type==='matching') {
    const pool=shuffledIndices(q.pairs.length,q.id);
    return <div className="iv-options"><p className="iv-muted">Подберите соответствие каждому понятию. Повторный выбор меняет две пары местами.</p>{q.pairs.map((p,i)=><label className="iv-pair" key={i}><span>{p.left}</span>
      <select className="select" disabled={locked} value={a.pairs?.[i]??''} onChange={e=>{
        const pairs={...a.pairs};
        if(e.target.value==='') delete pairs[i]; else {
          const selected=Number(e.target.value);
          const owner=Object.entries(pairs).find(([k,v])=>Number(k)!==i&&v===selected);
          if(owner){const other=Number(owner[0]);if(pairs[i]===undefined)delete pairs[other];else pairs[other]=pairs[i];}
          pairs[i]=selected;
        } update({pairs});
      }}><option value="">Выберите соответствие</option>{pool.map(j=><option value={j} key={j}>{q.pairs[j].right}</option>)}</select></label>)}</div>;
  }
  if(q.type==='ordering') {
    const order=a.order??shuffledIndices(q.orderedItems.length,q.id);
    const move=(i:number,delta:number)=>{const arr=[...order];[arr[i],arr[i+delta]]=[arr[i+delta],arr[i]];update({order:arr});};
    return <ol className="iv-order">{order.map((j,i)=><li key={j}><span><b>{i+1}.</b> {q.orderedItems[j]}</span><div>
      <button type="button" className="btn btn-ghost btn-sm" aria-label={'Переместить шаг '+(i+1)+' вверх'} disabled={locked||i===0} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button>
      <button type="button" className="btn btn-ghost btn-sm" aria-label={'Переместить шаг '+(i+1)+' вниз'} disabled={locked||i===order.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></button></div></li>)}</ol>;
  }
  if(q.type==='open'&&q.manualCode){
    const manual=q.manualCode;
    if(manual.workspace)return <InterviewWorkspace q={{id:q.id,lang:manual.lang,workspace:manual.workspace}} state={a.workspace} update={workspace=>update({workspace})} locked={locked} onRun={onRun} manual/>;
    return <div className="iv-editor"><div className="iv-editor-head"><span className="mono">{manual.lang}</span><small>Самопроверка кода</small></div>
      {locked?<pre tabIndex={0} aria-label="Отправленный код">{a.text??manual.starterCode}</pre>:<Suspense fallback={<p role="status">Открываем редактор…</p>}><Editor documentKey={q.id} lang={manual.lang} value={a.text??manual.starterCode} onChange={s=>update({text:s.slice(0,32000)})} minHeight={226}/></Suspense>}
      <small>Код не компилируется автоматически. После отправки сравните решение с примером и критериями.</small>
    </div>;
  }
  if(q.type==='open') return <div className="iv-options"><label className="iv-text"><span>Ваш ответ</span><textarea rows={7} className="textarea" aria-label="Развёрнутый ответ" placeholder="Сформулируйте решение и объясните его на примере…" maxLength={12000} readOnly={locked} value={a.text??''} onChange={e=>update({text:e.target.value})}/><small>Текст оцениваете вы по критериям. Количество слов не влияет на результат.</small></label>{!locked&&<InterviewVoiceAnswer key={q.id} value={a.text??''} onChange={s=>update({text:s.slice(0,12000)})}/>}</div>;
  if(q.workspace)return <div className="iv-editor">
    {practice&&<button type="button" className="btn btn-ghost btn-sm" aria-expanded={hint} onClick={()=>setHint(!hint)}>Подсказка</button>}
    {hint&&<p>{q.hint}</p>}
    <InterviewWorkspace q={{id:q.id,lang:q.lang,workspace:q.workspace}} state={a.workspace} update={workspace=>update({workspace})} locked={locked} onRun={onRun}/>
  </div>;
  return <div className="iv-editor"><div className="iv-editor-head"><span className="mono">{q.lang}</span>{practice&&<button type="button" className="btn btn-ghost btn-sm" aria-expanded={hint} onClick={()=>setHint(!hint)}>Подсказка</button>}</div>
    {hint&&<p>{q.hint}</p>}
    {locked?<pre tabIndex={0} aria-label="Отправленный код">{a.text??q.starterCode}</pre>:
      <Suspense fallback={<p role="status">Открываем редактор…</p>}><Editor documentKey={q.id} lang={q.lang} value={a.text??q.starterCode} onChange={s=>update({text:s.slice(0,32000)})} minHeight={170} onRun={onRun}/></Suspense>}
    <small>Ctrl/⌘ + Enter — пробный запуск без оценки. Для зачёта отправьте решение.</small></div>;
}
