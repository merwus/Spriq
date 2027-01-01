import { ArrowLeft, RotateCcw } from 'lucide-react';
import type { InterviewTrack } from '../../data/interviewCatalog';
import type { InterviewDraft, InterviewSessionSummary } from '../../services/interviewSession';
import { Explanation, formatAnswer, VERDICT_LABELS } from './InterviewResponse';

export function InterviewDebrief({track,draft,report,onExit,retry,updateRubric}:{track:InterviewTrack;draft:InterviewDraft;report:InterviewSessionSummary;onExit:()=>void;retry:(ids:string[])=>void;updateRubric:(id:string,r:number[])=>void}) {
  const weak=report.competencies.filter(g=>g.checked>g.correct).sort((a,b)=>(b.checked-b.correct)-(a.checked-a.correct))[0];
  const pending=track.questions.filter(q=>!draft.answers[q.id]?.verdict||draft.answers[q.id].verdict==='unavailable');
  const firstOpen=track.questions.find(q=>q.type==='open'&&draft.answers[q.id]?.verdict==='manual');
  return <section className="tools-interview-session iv-runner iv-debrief" aria-labelledby="iv-report-heading">
    <article className="card iv-sheet"><span className="iv-kicker">{track.title} · {report.mode==='practice'?'Практика':'Репетиция'}</span>
      <h2 tabIndex={-1} id="iv-report-heading">Разбор собеседования</h2>
      <p className="iv-lede">{report.checked ? 'Верно '+report.correct+' из '+report.checked+' автоматически проверенных.' : 'Автоматически проверенных ответов нет.'}</p>
      <p className="iv-muted">Всего вопросов: {report.total}. Для самопроверки: {report.manual}. Не отправлено: {report.skipped}. Среда недоступна: {report.unavailable}. Это результаты этой попытки, а не процент готовности к найму.</p>
      <h3>Что сделать дальше</h3>
      <p>{weak?'Начните с темы «'+weak.name+'»: разберите, на каком шаге изменился ваш ответ, и решите эти задания без подсказки.':pending.length?'Вернитесь к заданиям, которые ещё не удалось проверить. Они не записаны как ошибки.':firstOpen?'Сверьте ответ на «'+firstOpen.competency+'» с критериями ниже. Затем повторите его вслух, не подглядывая.':'Объясните одно из решений вслух: какое допущение вы сделали и как проверили бы граничный случай?'}</p>
      <div className="iv-actions">{report.missedQuestionIds.length>0&&<button type="button" className="btn btn-primary" onClick={()=>retry(report.missedQuestionIds)}><RotateCcw size={15}/>Повторить ошибки ({report.missedQuestionIds.length})</button>}
        {pending.length>0&&<button type="button" className="btn btn-secondary" onClick={()=>retry(pending.map(q=>q.id))}>Дорешать без оценки ({pending.length})</button>}
        <button type="button" className="btn btn-secondary" onClick={onExit}><ArrowLeft size={15}/>К выбору тренировки</button></div>
    </article>
    <details className="card iv-sheet"><summary>По компетенциям · {report.competencies.length}</summary>
      <ul className="iv-skills">{report.competencies.map(s=><li key={s.name}><strong>{s.name}</strong><span>{[s.checked&&s.correct+' из '+s.checked+' верно',s.manual&&s.manual+' на самопроверку',s.skipped&&s.skipped+' без ответа',s.unavailable&&s.unavailable+' без проверки'].filter(Boolean).join(' · ')}</span></li>)}</ul>
    </details>
    <section className="card iv-sheet"><h3>Ответы и объяснения</h3><div className="iv-items">{track.questions.map((q,i)=>{
      const a=draft.answers[q.id]??{}, userAnswer=formatAnswer(q,a);
      return <details key={q.id}><summary><span className="iv-listno">{i+1}.</span><span>{q.prompt}</span><small>{VERDICT_LABELS[a.verdict??'skipped']}</small></summary>
        <div className="iv-review-detail"><strong>{!a.verdict&&userAnswer?'Ваш черновик (не отправлен)':'Ваш ответ'}</strong>
          {((q.type==='code'&&q.workspace)||(q.type==='open'&&q.manualCode?.workspace))&&a.workspace?<div className="ivw-review">
            {a.workspace.files.length===0?<p className="iv-muted">В проекте нет файлов.</p>:a.workspace.files.map(file=><details key={file.path}><summary>{file.path}</summary><pre>{file.code||'(пусто)'}</pre></details>)}
          </div>:userAnswer?<pre>{userAnswer}</pre>:<p className="iv-muted">Ответ не отправлен.</p>}
          <Explanation q={q} a={a} updateRubric={a.verdict==='manual'?r=>updateRubric(q.id,r):undefined}/></div>
      </details>;})}</div></section>
  </section>;
}
