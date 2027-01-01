import {isAiRefusalError} from '../../services/aiRefusal';
import {useEffect,useRef,useState} from 'react';
import {Lightbulb} from 'lucide-react';
import {selectTutorExcerpt,tutorExcerpts} from '../../services/lessonTutor';
import './contextTutor.css';

export interface ContextTutorProps {
  identity:string; title:string; prompt:string; hints:readonly string[]; learnerInput?:string;
  /** Supply only AFTER checking. Never send or display an unseen answer key. */
  feedback?:string; onSimilar?:()=>void; onHelp?:()=>void;
}
export function ContextTutor(props:ContextTutorProps){return <TutorPanel key={props.identity} {...props}/>;}
function TutorPanel({title,prompt,hints,learnerInput='',feedback='',onSimilar,onHelp}:ContextTutorProps){
  const [shown,setShown]=useState(0),[result,setResult]=useState(''),[label,setLabel]=useState(''),[waiting,setWaiting]=useState(false);
  const [question,setQuestion]=useState('');
  const context=learnerInput.trim()||question.trim();
  const control=useRef<AbortController|null>(null);
  useEffect(()=>()=>{control.current?.abort();},[]);
  useEffect(()=>{control.current?.abort();setResult('');setLabel('');setWaiting(false);},[context,feedback]);
  const ordered=tutorExcerpts(hints);
  async function explain(){
    control.current?.abort();const req=new AbortController();control.current=req;
    const parts=tutorExcerpts([feedback,...hints].filter(Boolean)).slice(0,5);
    if(!parts.length)return;
    setWaiting(true);setResult('');setLabel('');
    try{
      const answer=await selectTutorExcerpt(title,prompt,context,parts,req.signal);
      if(req.signal.aborted)return;
      onHelp?.();setLabel(answer.engine==='local-ai'?'Локальный ИИ подобрал фрагмент курса':'Разбор по материалу курса');
      setResult(parts[answer.index]);
    }catch(error){if(!req.signal.aborted){setResult(error instanceof Error?error.message:'Не удалось получить пояснение. Попробуйте ещё раз.');setLabel(isAiRefusalError(error)?'Запрос не выполнен':'Пояснение недоступно');}}finally{if(!req.signal.aborted)setWaiting(false);}
  }
  if(!ordered.length&&!feedback&&!onSimilar)return null;
  return <details className="context-tutor" onToggle={e=>{if(!e.currentTarget.open){control.current?.abort();setWaiting(false);}}}>
    <summary><Lightbulb size={15} aria-hidden="true"/> Помощь с этим заданием</summary>
    <div className="tutor-content">
      {!learnerInput.trim()&&<label>На каком шаге нужна помощь? <input className="input" placeholder="Необязательно" maxLength={400} value={question} onChange={e=>setQuestion(e.target.value)}/></label>}
      {!!shown&&<ol>{ordered.slice(0,shown).map((text,index)=><li key={index}>{text}</li>)}</ol>}
      <div className="tutor-actions">
        {shown<ordered.length&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>{onHelp?.();setShown(v=>v+1);}}>{shown?'Следующий намёк':'Дать намёк'}</button>}
        {(feedback||context)&&<button type="button" className="btn btn-secondary btn-sm" disabled={waiting} onClick={()=>void explain()}>{waiting?'Подбираем фрагмент…':'Разобрать мой ответ'}</button>}
        {onSimilar&&<button type="button" className="btn btn-secondary btn-sm" onClick={onSimilar}>Похожая практика</button>}
      </div>
      {waiting&&<p role="status">Локальная модель подбирает пояснение. Оценку выставляет не ИИ.</p>}
      {result&&<div className="card-subtle" role="status"><strong>{label}</strong><p>{result}</p></div>}
      {!waiting&&!result&&(feedback||context)&&<small>По запросу сервер SPRIQ получит только это задание, короткий ответ и фрагменты урока. Без внешнего ИИ.</small>}
    </div>
  </details>;
}
export default ContextTutor;
