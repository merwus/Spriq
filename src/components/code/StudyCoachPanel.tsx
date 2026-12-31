import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Lightbulb, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { ProgLangId } from '../../data/programmingCurriculum';
import type { CustomPetSpec } from '../../services/customPetProjectsStore';
import {
  COACH_CODE_MAX,COACH_GOAL_QUESTION_MAX,COACH_QUESTION_MAX,COACH_TASK_MAX,
  coachChars,goalAdviceSpec,requestCodeMentor,requestGoalAdvice,type CoachReply,
} from '../../services/studyCoachApi';
import './studyCoach.css';

type Result={signature:string;value:CoachReply};
function useCoachRequest(identity:string){
  const active=useRef<AbortController|null>(null);
  const [loading,setLoading]=useState(false);
  const [result,setResult]=useState<Result|null>(null);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    // Scope/topic changes never inherit another learner's or task's advice.
    active.current?.abort();active.current=null;
    setLoading(false);setResult(null);setNotice('');
    return()=>{active.current?.abort();active.current=null;};
  },[identity]);
  function cancel(){
    if(!active.current)return;
    active.current.abort();active.current=null;setLoading(false);setNotice('Запрос отменён.');
  }
  async function ask(signature:string,request:(signal:AbortSignal)=>Promise<CoachReply>){
    if(active.current)return;
    const controller=new AbortController();active.current=controller;setLoading(true);setResult(null);setNotice('');
    try{
      const value=await request(controller.signal);
      if(controller.signal.aborted||active.current!==controller)return;
      setResult({signature,value});
    }catch(error){
      if(controller.signal.aborted||active.current!==controller)return;
      setNotice(error instanceof Error?error.message:'Не удалось получить совет.');
    }finally{
      if(active.current===controller){active.current=null;setLoading(false);}
    }
  }
  return {loading,result,notice,ask,cancel};
}

function CoachResponse({result,signature,loading,notice,cancel,kind}:{result:Result|null;signature:string;loading:boolean;notice:string;cancel:()=>void;kind:'mentor'|'goal'}){
  return <>
    {loading&&<div className="study-coach-status" role="status"><Loader2 size={17} className="spin"/>
      <span>Локальная модель готовит совет. Первое обращение может занять больше времени.</span>
      <button type="button" className="btn btn-ghost btn-sm" aria-label="Отменить запрос ИИ" data-testid={kind+'-cancel'} onClick={cancel}><X size={15}/> Отмена</button>
    </div>}
    {notice&&<p className="study-coach-note" role="status">{notice}</p>}
    {result&&<div className={'study-coach-result '+(result.value.status==='generated'?'study-coach-generated':'study-coach-unavailable')}
      data-testid={kind+'-result'} data-coach-status={result.value.status} aria-live="polite">
      <div className="study-coach-result-head">
        {result.value.status==='generated'?<Sparkles size={16}/>:<AlertCircle size={16}/>}
        <strong>{result.value.status==='generated'?'Совет локального ИИ':'Совет ИИ не получен'}</strong>
        {result.value.status==='generated'&&result.value.model&&<span className="badge" data-testid={kind+'-model'}>{result.value.model}</span>}
      </div>
      {result.signature!==signature&&<div className="study-coach-stale" role="status">Данные изменились после запроса. Этот совет относится к предыдущей версии.</div>}
      {result.value.status==='generated'?<><p className="study-coach-answer" data-testid={kind+'-reply'}>{result.value.reply}</p>
        <p className="study-coach-note">{kind==='goal'?'Решение за вами: паспорт, маршрут и файлы не изменены.':'Это рекомендация для самостоятельного рассуждения, не результат тестов и не готовое решение. Код не изменён.'}</p></>:
        <><p className="study-coach-note">{result.value.reason}</p><p className="study-coach-note">{kind==='goal'?'Пошаговые вопросы и ручное редактирование паспорта работают без ИИ.':'Используйте обычные подсказки задания и фактическую проверку кода. Они не зависят от ИИ.'}</p></>}
    </div>}
  </>;
}

const limit=(text:string,n:number)=>Array.from(text).slice(0,n).join('');
interface MentorProps{
  identity:string;
  lang:ProgLangId;
  topicTitle:string;
  taskPrompt:string;
  userCode:string;
  disabled?:boolean;
}
type CodeContext='none'|'current'|'excerpt';

export function CodeMentorPanel({identity,lang,topicTitle,taskPrompt,userCode,disabled=false}:MentorProps){
  const [context,setContext]=useState<CodeContext>('none');
  const [question,setQuestion]=useState('');
  const [excerpt,setExcerpt]=useState('');
  const coach=useCoachRequest(identity);
  useEffect(()=>{if(disabled&&coach.loading)coach.cancel();},[disabled,coach.loading]);
  const currentLength=coachChars(userCode);
  const codeText=context==='current'?userCode:context==='excerpt'?excerpt:'';
  const codeLength=coachChars(codeText);
  const boundedTitle=limit(topicTitle,160),boundedPrompt=limit(taskPrompt,COACH_TASK_MAX);
  const clipped=boundedTitle!==topicTitle||boundedPrompt!==taskPrompt;
  const signature=JSON.stringify([lang,boundedTitle,boundedPrompt,codeText,question]);
  const invalidCode=codeLength>COACH_CODE_MAX||(context!=='none'&&!codeText.trim());
  useEffect(()=>{setContext('none');setQuestion('');setExcerpt('');},[identity]);

  function ask(){
    if(disabled||coach.loading||invalidCode||!boundedPrompt.trim()||coachChars(question)>COACH_QUESTION_MAX)return;
    void coach.ask(signature,signal=>requestCodeMentor({lang,topicTitle:boundedTitle,taskPrompt:boundedPrompt,userCode:codeText,question},signal));
  }
  return <details className="study-coach-panel" data-testid="code-mentor" onToggle={event=>{if(!event.currentTarget.open)coach.cancel();}}>
    <summary><Lightbulb size={17}/><span>ИИ-наставник</span><small>необязательно · без зачёта</small></summary>
    <div className="study-coach-body">
      <p className="study-coach-disclosure"><ShieldCheck size={16}/> На локальный сервер SPRIQ отправятся название и условие этого задания, ваш вопрос и только тот код, который вы явно выберете. Не отправляйте ключи, пароли и личные данные.</p>
      {clipped&&<p className="study-coach-note">Условие слишком длинное для модели: будет отправлено его начало (до {COACH_TASK_MAX} символов). Уточните нужную часть в вопросе.</p>}
      <label className="study-coach-field"><span>Что неясно? (необязательно)</span>
        <textarea rows={2} placeholder="Например, какой граничный случай стоит проверить?" data-testid="mentor-question"
          value={question} maxLength={COACH_QUESTION_MAX*2} disabled={disabled||coach.loading} onChange={event=>setQuestion(event.target.value)}/>
        <small>{coachChars(question)}/{COACH_QUESTION_MAX}</small>
      </label>
      <label className="study-coach-field"><span>Контекст кода</span>
        <select value={context} data-testid="mentor-context" disabled={disabled||coach.loading} onChange={event=>setContext(event.target.value as CodeContext)}>
          <option value="none">Не отправлять код</option>
          <option value="current" disabled={currentLength>COACH_CODE_MAX||!userCode.trim()}>Текущий черновик ({currentLength} символов)</option>
          <option value="excerpt">Вставить фрагмент вручную</option>
        </select>
      </label>
      {currentLength>COACH_CODE_MAX&&<p className="study-coach-note">Черновик длиннее {COACH_CODE_MAX} символов. Вы можете вставить нужный фрагмент вручную; код не обрезается автоматически.</p>}
      {context==='current'&&<p className="study-coach-note">В запрос войдёт полный текущий черновик ({currentLength} символов). Другие файлы не отправляются.</p>}
      {context==='excerpt'&&<label className="study-coach-field"><span>Фрагмент кода (до {COACH_CODE_MAX} символов)</span>
        <textarea className="mono study-coach-excerpt" rows={4} data-testid="mentor-excerpt" placeholder="Вставьте только нужные строки без секретов"
          value={excerpt} maxLength={COACH_CODE_MAX*2} disabled={disabled||coach.loading} onChange={event=>setExcerpt(event.target.value)}/>
        <small>{codeLength}/{COACH_CODE_MAX}</small>
      </label>}
      {invalidCode&&<p className="study-coach-note">Выберите непустой фрагмент в пределах лимита или задайте вопрос без отправки кода.</p>}
      <div className="study-coach-actions"><button type="button" className="btn btn-secondary" data-testid="mentor-ask"
        disabled={disabled||coach.loading||invalidCode||coachChars(question)>COACH_QUESTION_MAX||!boundedPrompt.trim()} onClick={ask}>
        {coach.loading?<Loader2 size={16} className="spin"/>:<Sparkles size={16}/>} Спросить ИИ
      </button><span className="study-coach-note">Обычные подсказки и автотесты работают независимо.</span></div>
      <CoachResponse result={coach.result} signature={signature} loading={coach.loading} notice={coach.notice} cancel={coach.cancel} kind="mentor"/>
    </div>
  </details>;
}

interface GoalProps{
  identity:string;
  lang:ProgLangId;
  currentTitle:string;
  spec:CustomPetSpec;
  disabled?:boolean;
}
const defaultGoalQuestion='Какой один вопрос поможет уточнить границы проверяемого MVP?';
export function GoalAdvisorPanel({identity,lang,currentTitle,spec,disabled=false}:GoalProps){
  const [question,setQuestion]=useState('');
  const coach=useCoachRequest(identity);
  useEffect(()=>{if(disabled&&coach.loading)coach.cancel();},[disabled,coach.loading]);
  const fields=goalAdviceSpec(spec);
  const message=question.trim()||defaultGoalQuestion;
  const signature=JSON.stringify([lang,currentTitle,fields,message]);
  useEffect(()=>{setQuestion('');},[identity]);
  function ask(){
    if(disabled||coach.loading||coachChars(question)>COACH_GOAL_QUESTION_MAX)return;
    void coach.ask(signature,signal=>requestGoalAdvice({lang,currentTitle,spec:fields,userMessage:message},signal));
  }
  return <details className="study-coach-panel" data-testid="goal-advisor" onToggle={event=>{if(!event.currentTarget.open)coach.cancel();}}>
    <summary><Sparkles size={17}/><span>Совет ИИ</span><small>необязательно</small></summary>
    <div className="study-coach-body">
      <p className="study-coach-disclosure"><ShieldCheck size={16}/> Отправятся только название выбранной цели, шесть полей текущего паспорта и ваш вопрос на локальный сервер SPRIQ. Переписка, файлы и другие проекты не передаются.</p>
      <label className="study-coach-field"><span>Ваш вопрос (необязательно)</span>
        <textarea data-testid="goal-advisor-question" rows={2} value={question} placeholder={defaultGoalQuestion}
          maxLength={COACH_GOAL_QUESTION_MAX*2} disabled={disabled||coach.loading} onChange={event=>setQuestion(event.target.value)}/>
        <small>Без вопроса модель предложит уточнение для MVP. {coachChars(question)}/{COACH_GOAL_QUESTION_MAX}</small>
      </label>
      <div className="study-coach-actions"><button type="button" className="btn btn-secondary" data-testid="goal-ask" onClick={ask}
        disabled={disabled||coach.loading||coachChars(question)>COACH_GOAL_QUESTION_MAX}>
        {coach.loading?<Loader2 size={16} className="spin"/>:<Sparkles size={16}/>} Получить совет ИИ
      </button><span className="study-coach-note">Совет ничего не меняет автоматически.</span></div>
      <CoachResponse result={coach.result} signature={signature} loading={coach.loading} notice={coach.notice} cancel={coach.cancel} kind="goal"/>
    </div>
  </details>;
}
