import { useId, useRef, useState } from 'react';
import { STUDY_COURSES, STUDY_SOURCES, type StudyCourse } from '../data/studyPlaybooks';
import './StudyPlaybook.css';

function CourseReader({ course }: { course: StudyCourse }) {
  const instance = useId();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const [capChecks, setCapChecks] = useState<number[]>([]);
  const unit = course.units[step];
  const answer = unit && answers[unit.id];
  const passed = course.units.filter(u => answers[u.id] === u.key).length;
  function goTo(index: number) {
    setStep(index);
    requestAnimationFrame(() => heading.current?.focus());
  }
  return <section className="study-reader" aria-label={course.title}>
    <p className="study-goal"><b>Результат маршрута.</b> {course.goal}</p>
    <p className="study-prereq"><b>На старте:</b> {course.pre}</p>
    <div className="study-reader-layout">
    <aside className="study-rail"><h4>Шаги маршрута</h4>
    <nav className="study-steps" aria-label="Шаги учебного маршрута">
      {course.units.map((u, i) => <button type="button" className={'btn btn-sm ' + (step === i ? 'btn-primary' : 'btn-secondary')} aria-current={step === i ? 'step' : undefined} onClick={() => goTo(i)} key={u.id}>
        {i + 1}. {u.title}{answers[u.id] === u.key ? ' ✓' : ''}
      </button>)}
      <button type="button" className={'btn btn-sm ' + (step === course.units.length ? 'btn-primary' : 'btn-secondary')} aria-current={step === course.units.length ? 'step' : undefined} onClick={() => goTo(course.units.length)}>Итоговая работа</button>
    </nav>
    <div className="study-progress" aria-hidden="true"><span style={{transform:`scaleX(${passed/course.units.length})`}}/></div>
    <p className="study-counter" aria-live="polite">Верных проверок в этом занятии: {passed} из {course.units.length}.</p></aside><div className="study-main">
    {unit ? <article className="study-lesson" key={unit.id}>
      <h3 ref={heading} tabIndex={-1}>{step + 1}. {unit.title}</h3>
      <p>{unit.principle}</p>
      <div className="study-example"><h4>Разобранный пример</h4><p>{unit.example}</p></div>
      <h4>Теперь самостоятельно</h4><p>{unit.challenge}</p>
      <label className="study-draft">Ваш ответ <span>(по желанию, только пока открыт маршрут)</span>
        <textarea rows={3} value={drafts[unit.id] ?? ''} onChange={e => setDrafts(d => ({...d, [unit.id]: e.target.value}))} />
      </label>
      <button type="button" className="btn btn-secondary btn-sm" aria-expanded={!!revealed[unit.id]} aria-controls={instance + '-model'} onClick={() => setRevealed(v => ({...v, [unit.id]:!v[unit.id]}))}>
        {revealed[unit.id] ? 'Скрыть разбор' : 'Свериться с разбором'}
      </button>
      {revealed[unit.id] && <p id={instance + '-model'} className="study-model">{unit.review}</p>}
      <fieldset className="study-check"><legend>Проверка без конспекта</legend>
        <p>{unit.question}</p>
        <div className="study-options">{unit.options.map((o, i) => <button type="button" className={'btn btn-sm '+(answer === i ? 'btn-primary' : 'btn-secondary')} aria-pressed={answer === i} onClick={() => setAnswers(v => ({...v, [unit.id]:i}))} key={o}>{o}</button>)}</div>
        {answer !== undefined && <p key={'feedback_'+answer} role="status" className={'study-feedback '+(answer===unit.key?'is-correct':'is-incorrect')}><b>{answer === unit.key ? 'Верно. ' : 'Пока нет. '}</b>{unit.why}{answer !== unit.key ? ' Выберите вариант ещё раз.' : ''}</p>}
      </fieldset>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => goTo(step + 1)}>{step + 1 === course.units.length ? 'К итоговой работе' : 'Следующий шаг'}</button>
    </article> : <article className="study-lesson">
      <h3 ref={heading} tabIndex={-1}>Итоговая работа</h3><p>{course.cap}</p>
      <label className="study-draft">Черновик итоговой работы <span>(только пока открыт маршрут)</span>
        <textarea rows={5} value={drafts.capstone ?? ''} onChange={e => setDrafts(d => ({...d, capstone: e.target.value}))} />
      </label>
      <fieldset className="study-check"><legend>Самооценка по критериям</legend><p>Поставьте отметку, только если можете показать это в своей работе.</p>
        {course.rubric.map((criterion,i)=><label className="study-criterion" key={criterion}><input type="checkbox" checked={capChecks.includes(i)} onChange={()=>setCapChecks(v=>v.includes(i)?v.filter(x=>x!==i):[...v,i])}/>{criterion}</label>)}
        <p aria-live="polite">{capChecks.length} из {course.rubric.length} критериев отмечено.</p>
      </fieldset>
      <p><b>Повторение.</b> На следующем занятии разберите новый пример без подсказок. Если застряли, вернитесь к конкретному шагу, а не перечитывайте всё подряд.</p>
    </article>}
    </div></div>
    <details className="study-refs"><summary>Источники и методика</summary>
      <p>Примеры, задания и разборы написаны для SPRIQ. Ниже учебные ориентиры, а не банки готовых ответов.</p>
      <ul>{course.sources.map(id=>{const [label,url,method]=STUDY_SOURCES[id]; return <li key={id}><a href={url} target="_blank" rel="noreferrer">{label}</a><span> · {method}</span></li>;})}</ul>
    </details>
  </section>;
}

export function StudyPlaybook({ courseId, standalone = false }: { courseId: string; standalone?: boolean }) {
  const course = STUDY_COURSES.find(c => c.id === courseId);
  if (!course) return null;
  if (standalone) return <div className="card study-course-card"><h2>{course.title}</h2><CourseReader key={course.id} course={course} /></div>;
  return <details className="card no-print study-course-card study-disclosure"><summary><strong>Учебный маршрут: {course.title}</strong><span>{course.units.length} урока · практика и итоговая работа</span></summary><CourseReader key={course.id} course={course} /></details>;
}
