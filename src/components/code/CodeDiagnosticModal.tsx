import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Compass, ExternalLink, Rocket, RotateCcw, X } from 'lucide-react';
import { DIAGNOSTIC_SOURCES, PROG_DIAGNOSTICS } from '../../data/programmingDiagnostics.ts';
import { DIAGNOSTIC_GOALS, diagnosticReport } from '../../data/programmingDiagnosticPlan.ts';
import type { ProgLangId } from '../../data/programmingCurriculum.ts';
import { diagnosticKey, newDiagnosticAttempt, readDiagnostic, resetDiagnostic, writeDiagnostic, type DiagnosticAttempt, type DiagnosticSnapshot } from '../../services/programmingDiagnosticStore.ts';
import { useDialogFocus } from '../useDialogFocus';
import { LearningProgress } from '../LearningProgress';
import './codeDiagnostic.css';

interface CodeDiagnosticModalProps {
  langId: ProgLangId;langName:string;learnerScope:string;
  onClose:()=>void;onOpenTopic:(id:string)=>void;onChooseProject:(id:string)=>void;
  activeProjectId?:string;
}
function initial(scope:string,lang:ProgLangId):{snapshot:DiagnosticSnapshot;error:string} {
  try{return {snapshot:readDiagnostic(window.localStorage,scope,lang),error:''};}
  catch(error){return {snapshot:{raw:null,attempt:newDiagnosticAttempt()},error:error instanceof Error?error.message:'Не удалось прочитать диагностику.'};}
}
export function CodeDiagnosticModal({langId,langName,learnerScope,onClose,onOpenTopic,onChooseProject,activeProjectId}:CodeDiagnosticModalProps){
  const [loaded]=useState(()=>initial(learnerScope,langId));
  const saved=useRef(loaded.snapshot);
  const [attempt,setAttempt]=useState<DiagnosticAttempt>(loaded.snapshot.attempt);
  const [storageError,setStorageError]=useState(loaded.error);
  const [dirty,setDirty]=useState(false);
  const [warnExternal,setWarnExternal]=useState(false);
  const heading=useRef<HTMLElement|null>(null);
  const questions=PROG_DIAGNOSTICS[langId],current=questions[attempt.current];
  const answered=Object.keys(attempt.answers).length;
  const report=attempt.finished?diagnosticReport(langId,attempt.answers,attempt.goal):null;
  const selected=attempt.answers[current.id];
  function canLeave(){
    return !dirty||window.confirm('Последние изменения диагностики не сохранены. Закрыть и оставить прежнюю сохранённую версию?');
  }
  function dismiss(){if(canLeave())onClose();}
  const panel=useDialogFocus(true,dismiss);
  useEffect(()=>{
    // Change the question, not the editor or underlying route. Move focus to
    // the new task/result rather than losing it when the old button disappears.
    heading.current?.focus({preventScroll:true});
    if(panel.current)panel.current.scrollTop=0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[attempt.started,attempt.finished,attempt.current]);
  useEffect(()=>{
    function external(event:StorageEvent){if(event.key===diagnosticKey(learnerScope,langId)||event.key===null)setWarnExternal(true);}
    window.addEventListener('storage',external);
    return()=>window.removeEventListener('storage',external);
  },[learnerScope,langId]);
  function persist(next:DiagnosticAttempt){
    setAttempt(next);
    try{
      saved.current=writeDiagnostic(window.localStorage,learnerScope,langId,saved.current,next);
      setStorageError('');setDirty(false);setWarnExternal(false);
    }catch(error){setDirty(true);setStorageError(error instanceof Error?error.message:'Не удалось сохранить ответ.');}
  }
  function reload(){
    if(dirty&&!window.confirm('Загрузить сохранённую диагностику? Несохранённые ответы этой вкладки будут заменены.'))return;
    const value=initial(learnerScope,langId);saved.current=value.snapshot;
    setAttempt(value.snapshot.attempt);setStorageError(value.error);setDirty(false);setWarnExternal(false);
  }
  function reset(){
    if(!window.confirm('Начать эту диагностику заново? Удалятся только её текущие ответы и рекомендации; курс, проекты и результаты уроков останутся.'))return;
    try{
      saved.current=resetDiagnostic(window.localStorage,learnerScope,langId);
      setAttempt(saved.current.attempt);setStorageError('');setDirty(false);setWarnExternal(false);
    }catch(error){setStorageError(error instanceof Error?error.message:'Не удалось сбросить диагностику.');}
  }
  function pick(index:number){
    if(attempt.finished)return;
    persist({...attempt,answers:{...attempt.answers,[current.id]:index}});
  }
  function next(){
    if(selected===undefined)return;
    if(attempt.current===questions.length-1){
      if(answered===questions.length)persist({...attempt,finished:true});
    }else persist({...attempt,current:attempt.current+1});
  }
  return <div className="code-diagnostic-overlay" role="dialog" aria-modal="true" aria-label={'Диагностика знаний '+langName} onClick={dismiss}>
    <div className="card code-diagnostic-panel code-diagnostic-v2" ref={panel} tabIndex={-1} onClick={event=>event.stopPropagation()}>
      <header className="code-diag-header">
        <div><span className="learning-kicker"><Compass size={15}/> ВХОДНАЯ ДИАГНОСТИКА</span><strong>{langName}</strong></div>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Закрыть диагностику" onClick={dismiss}><X size={20}/></button>
      </header>
      {(storageError||warnExternal)&&<div className="code-diag-warning" role="alert">
        <strong>{warnExternal?'Сохранённая версия изменилась в другой вкладке.':storageError}</strong>
        {dirty&&<p>Последние ответы остались в этой вкладке, но не записаны.</p>}
        <div className="code-diag-actions"><button type="button" className="btn btn-secondary btn-sm" onClick={reload}>Загрузить сохранённое</button>
          {dirty&&!warnExternal&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>persist(attempt)}>Повторить сохранение</button>}
          {!attempt.started&&<button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Сбросить запись</button>}</div>
      </div>}
      {!attempt.started?<section className="code-diag-intro learning-state-enter">
        <h2 tabIndex={0} ref={element=>{heading.current=element;}}>Найдите свою точку старта</h2>
        <p>12 коротких ситуаций на чтение кода, границы данных и отладку. Отметьте «Не знаю», если нужно вернуться к теме. По ответам покажем до трёх конкретных уроков и проект под вашу цель.</p>
        <label className="code-diag-goal"><span>Что хотите сделать на {langName}?</span>
          <select data-testid="diagnostic-goal" value={attempt.goal} onChange={event=>persist({...attempt,goal:event.target.value})}>{DIAGNOSTIC_GOALS[langId].map(goal=><option key={goal.id} value={goal.id}>{goal.label}</option>)}</select>
        </label>
        <p className="learning-muted">Это подсказка, а не экзамен, уровень трудоустройства или автоматический зачёт. Ответы проверяются по учебному ключу, фрагменты кода не запускаются. Предполагаются необходимые импорты; части программ показаны в контексте обычной функции или модуля{langId==='cpp'?' C++20':langId==='java'?' Java 21':''}. Ответы хранятся на этом устройстве отдельно для вашего профиля.</p>
        <button type="button" className="btn btn-primary" data-testid="diagnostic-start" onClick={()=>persist({...attempt,started:true})}>Начать диагностику <ArrowRight size={16}/></button>
      </section>:!report?<section className="code-diag-question" aria-label="Вопрос диагностики">
        <div className="code-diag-progress"><span>Вопрос {attempt.current+1} из {questions.length}</span><small>{answered}/{questions.length} ответов</small></div>
        <LearningProgress aria-label="Ответы диагностики" max={questions.length} value={answered}/>
        <div className="learning-state-enter" key={current.id}>
          <h2 tabIndex={0} ref={element=>{heading.current=element;}} data-testid="diagnostic-question" data-question-id={current.id}>{current.prompt}</h2>
          {current.code&&<pre className="code-diag-snippet" tabIndex={0} aria-label="Фрагмент для анализа"><code>{current.code}</code></pre>}
        </div>
        <div className="code-diag-options" role="group" aria-label="Выберите ответ">
          {current.options.map((option,index)=><button type="button" key={option} data-testid={'diagnostic-answer-'+index} className="code-diag-option" aria-pressed={selected===index} onClick={()=>pick(index)}>
            <span className="code-diag-letter" aria-hidden="true">{String.fromCharCode(65+index)}</span><span>{option}</span>
          </button>)}
          <button type="button" className="code-diag-unknown" data-testid="diagnostic-answer-unknown" aria-pressed={selected===-1} onClick={()=>pick(-1)}>Не знаю / хочу повторить</button>
        </div>
        <div className="code-diag-actions code-diag-nav">
          <button className="btn btn-ghost" type="button" data-testid="diagnostic-back" disabled={attempt.current===0} onClick={()=>persist({...attempt,current:attempt.current-1})}><ArrowLeft size={15}/> Назад</button>
          <button className="btn btn-primary" type="button" data-testid="diagnostic-next" disabled={selected===undefined} onClick={next}>{attempt.current===questions.length-1?'Показать рекомендации':'Далее'}<ArrowRight size={16}/></button>
        </div>
        <p className="learning-muted code-diag-save" role="status">{dirty?'Изменения не сохранены.':answered?'Ответы сохранены на устройстве.':'Можно закрыть и продолжить позднее.'}</p>
      </section>:<section className="code-diag-report learning-state-enter" data-testid="diagnostic-result">
        <h2 tabIndex={0} ref={element=>{heading.current=element;}}>Ваши рекомендации</h2>
        <div className="code-diag-score"><strong data-testid="diagnostic-score">{report.score}/{report.total}</strong><div><span>верных ответов</span><small>Это результат только этих вопросов. Прогресс курса не изменился.</small></div></div>
        <div className="code-diag-skill-grid">{report.area.map(area=><div key={area.id}><span>{area.label}</span><strong>{area.correct}/{area.total}</strong><LearningProgress aria-label={area.label} max={area.total} value={area.correct}/></div>)}</div>
        <div className="code-diag-recs"><h3>С чего начать</h3><p className="learning-muted">Откройте теорию, затем решите упражнение без подсказки. Все уроки курса остаются доступными.</p>
          {report.recs.map((item,index)=><button type="button" key={item.topicId} className={'code-diag-recommendation'+(index===0?' first':'')} data-testid={'diagnostic-topic-'+item.topicId}
            onClick={()=>{if(canLeave())onOpenTopic(item.topicId);}}><BookOpen size={18}/><span><strong>{item.title}</strong><small>{item.reason}</small></span><ArrowRight size={15}/></button>)}</div>
        {report.project&&<div className="code-diag-project"><div className="learning-kicker"><Rocket size={15}/> ПРОЕКТ ПОД ЦЕЛЬ</div><h3>{report.project.title}</h3>
          <p>{report.project.reason}</p><small>{report.project.stageCount} этапов · {report.project.outcome}</small>
          <label className="code-diag-goal"><span>Изменить интерес</span><select data-testid="diagnostic-result-goal" value={attempt.goal} onChange={event=>persist({...attempt,goal:event.target.value})}>{DIAGNOSTIC_GOALS[langId].map(goal=><option key={goal.id} value={goal.id}>{goal.label}</option>)}</select></label>
          <button type="button" className="btn btn-secondary" data-testid={'diagnostic-project-'+report.project.id} onClick={()=>{if(canLeave())onChooseProject(report.project!.id);}}>{activeProjectId===report.project.id?'Открыть выбранный проект':'Выбрать рекомендованный проект'} <ArrowRight size={15}/></button>
          <p className="learning-muted">Смена цели не удаляет файлы прежнего проекта. Нативные Go, Rust, C++ и Java требуют доступной изолированной среды или локальной самопроверки.</p>
        </div>}
        <details className="code-diag-review"><summary>Разбор всех ответов ({report.total})</summary>
          {report.checked.map(({question,answer,correct})=><article key={question.id} className="code-diag-review-item" data-status={correct?'correct':'wrong'}>
            <div><strong>{correct?'✓ Верно':'Нужно повторить'}</strong><h4>{question.prompt}</h4></div>
            {question.code&&<pre className="code-diag-snippet"><code>{question.code}</code></pre>}
            <p>Ваш ответ: {answer===-1?'Не знаю':question.options[answer]??'Нет ответа'}</p><p><strong>Правильный ответ:</strong> {question.options[question.correctIndex]}</p><p>{question.explanation}</p>
          </article>)}
        </details>
        <details className="code-diag-review"><summary>Документация для углубления</summary><ul>{DIAGNOSTIC_SOURCES[langId].map(src=><li key={src.url}><a href={src.url} target="_blank" rel="noreferrer">{src.title} <ExternalLink size={12}/></a></li>)}</ul></details>
        <button type="button" className="btn btn-ghost" data-testid="diagnostic-reset" onClick={reset}><RotateCcw size={15}/> Начать заново</button>
      </section>}
      {attempt.started&&!attempt.finished&&<div className="code-diag-footer"><button type="button" className="btn btn-ghost btn-sm" data-testid="diagnostic-reset" onClick={reset}><RotateCcw size={13}/> Начать заново</button></div>}
    </div>
  </div>;
}
