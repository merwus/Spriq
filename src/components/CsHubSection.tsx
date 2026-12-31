import { useMemo, useState } from 'react';
import { LearningProgress } from './LearningProgress';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  ExternalLink,
  HelpCircle,
  Layers,
  XCircle,
} from 'lucide-react';
import { acceptsCsAnswer } from '../data/cs/csEnrich';
import { courseGuides } from '../data/cs/courseGuides';
import { getHubMeta, getLessonsForSection } from '../data/cs/csHubCatalog';
import type { ProgrammingHubTab } from '../data/cs/csTypes';
import { AlgoVisualizer } from './AlgoVisualizer';
import { SystemDesignCalculator } from './SystemDesignCalculator';

interface CsHubSectionProps {
  section: Exclude<ProgrammingHubTab, 'languages'>;
  selectedLessonId: string | null;
  solvedIds: string[];
  onSelectLesson: (id: string | null) => void;
  onBackToHub: () => void;
  onSolve: (id: string) => void;
}

export function CsHubSection({
  section,
  selectedLessonId,
  solvedIds,
  onSelectLesson,
  onBackToHub,
  onSolve,
}: CsHubSectionProps) {
  const meta = useMemo(() => getHubMeta(section), [section]);
  const lessons = useMemo(() => getLessonsForSection(section), [section]);
  const [search, setSearch] = useState('');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [written, setWritten] = useState<Record<string, string>>({});
  const [rubrics, setRubrics] = useState<Record<string, boolean>>({});
  const [checkedQuiz, setCheckedQuiz] = useState<Record<string, boolean>>({});

  const activeLesson = useMemo(
    () => (selectedLessonId ? lessons.find((l) => l.id === selectedLessonId) ?? null : null),
    [lessons, selectedLessonId],
  );

  const filtered = useMemo(() => {
    if (!search.trim()) return lessons;
    const q = search.trim().toLowerCase();
    return lessons.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        l.group.toLowerCase().includes(q) ||
        l.level.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q),
    );
  }, [lessons, search]);

  const solvedCount = lessons.filter((l) => solvedIds.includes(l.id)).length;

  function checkQuiz(lessonId: string) {
    setCheckedQuiz((prev) => ({ ...prev, [lessonId]: true }));
    const lesson = lessons.find((l) => l.id === lessonId);
    if (!lesson) return;
    const allRight = lesson.quiz.every(
      (q, i) => answers[`${lessonId}_${i}`] === q.correctIndex,
    );
    if (allRight && acceptsCsAnswer(lesson.workshop.drill, written[lessonId] ?? '') &&
      (!lesson.project || lesson.project.rubric.every((_, i) => rubrics[lessonId + ':' + i])) && !solvedIds.includes(lessonId)) {
      onSolve(lessonId);
    }
  }

  if (activeLesson) {
    const idx = lessons.findIndex((l) => l.id === activeLesson.id);
    const isSolved = solvedIds.includes(activeLesson.id);
    const isChecked = Boolean(checkedQuiz[activeLesson.id]);
    const { workshop, project } = activeLesson;
    const input = written[activeLesson.id] ?? '';
    const correctDrill = acceptsCsAnswer(workshop.drill, input);
    const rubricDone = !project || project.rubric.every((_, i) => rubrics[activeLesson.id + ':' + i]);
    const answered = activeLesson.quiz.filter((_, i) => answers[activeLesson.id + '_' + i] !== undefined).length;
    const ready = Boolean(input.trim()) && answered === activeLesson.quiz.length && rubricDone;
    const allRight = correctDrill && rubricDone && activeLesson.quiz.every(
      (q, i) => answers[`${activeLesson.id}_${i}`] === q.correctIndex,
    );

    return (
      <div className="cs-lesson" key={activeLesson.id} style={{ width: '100%', maxWidth: 960, minWidth: 0, overflowWrap: 'anywhere', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onSelectLesson(null)}
          >
            <ArrowLeft size={14} /> К списку ({meta.title})
          </button>
          <span className="badge mono" style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }}>
            Глава {idx + 1} / {lessons.length}
          </span>
        </div>

        <div className="card code-theory-sheet cs-lesson-sheet" style={{ borderColor: 'var(--border)' }}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span className="badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', borderColor: 'var(--accent-border)' }}>
              {activeLesson.group}
            </span>
            <span className="badge">{activeLesson.level}</span>
            {isSolved && <span className="badge badge-success"><CheckCircle2 size={12} /> Освоено</span>}
          </div>

          <h2 style={{ fontSize: 23, fontWeight: 700, margin: '0 0 8px' }}>{activeLesson.title}</h2>
          <p style={{ fontSize: 14.5, color: 'var(--text-secondary)', margin: '0 0 18px', lineHeight: 1.6 }}>
            {activeLesson.summary}
          </p>

          <p style={{ lineHeight: 1.6 }}><strong>После главы вы сможете:</strong> {workshop.goal}</p>

          <div className="card-subtle" style={{ marginBottom: 16, background: 'var(--accent-soft)', borderColor: 'var(--accent-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent)', marginBottom: 8 }}>
              <BookOpen size={13} /> 1. Основная идея
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeLesson.theory.map((p, i) => (
                <p key={i} style={{ fontSize: 14.5, lineHeight: 1.72, margin: 0 }}>{p}</p>
              ))}
            </div>
          </div>

          <div className="card-subtle" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
              <Cpu size={13} /> 2. Под капотом / инженерная реальность
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.68, color: 'var(--text-secondary)', margin: 0 }}>
              {activeLesson.internals}
            </p>
          </div>

          {activeLesson.complexityOrTradeoffs && (
            <div className="card-subtle" style={{ marginBottom: 16, borderColor: meta.border }}>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 4 }}>
                Сложность и компромиссы
              </div>
              <div className="mono" style={{ fontSize: 13 }}>{activeLesson.complexityOrTradeoffs}</div>
            </div>
          )}

          {!project && <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
              3. Ключевые правила
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.65 }}>
              {activeLesson.keyRules.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>}

          {activeLesson.badCode && activeLesson.goodCode && (
            <div className="grid-2" style={{ gap: 10, marginBottom: 16 }}>
              <div className="card-subtle" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-soft)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--danger)', marginBottom: 6 }}>
                  {activeLesson.badLabel ?? 'Антипаттерн'}
                </div>
                <pre className="mono" style={{ margin: 0, fontSize: 12, lineHeight: 1.55, overflowX: 'auto' }}>
                  {activeLesson.badCode}
                </pre>
              </div>
              <div className="card-subtle" style={{ borderColor: 'var(--success-border)', background: 'var(--success-soft)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--success)', marginBottom: 6 }}>
                  {activeLesson.goodLabel ?? 'Идиоматичное решение'}
                </div>
                <pre className="mono" style={{ margin: 0, fontSize: 12, lineHeight: 1.55, overflowX: 'auto' }}>
                  {activeLesson.goodCode}
                </pre>
              </div>
            </div>
          )}

          {activeLesson.exampleCode && (
            <pre
              className="mono"
              style={{
                fontSize: 13,
                lineHeight: 1.6,
                overflowX: 'auto',
                margin: '0 0 16px',
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: '#111315',
                color: '#f3f4f6',
                borderLeft: `3px solid ${meta.color}`,
              }}
            >
              {activeLesson.exampleCode}
            </pre>
          )}

          {activeLesson.pitfalls.length > 0 && <div className="card-subtle" style={{ marginBottom: 16, borderColor: 'var(--warning-border)', background: 'var(--warning-soft)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
              <AlertCircle size={14} /> Частые ошибки и ловушки
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
              {activeLesson.pitfalls.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>}

          {activeLesson.realWorldCases.length > 0 && <div className="card-subtle" style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--accent)', marginBottom: 6 }}>
              <Layers size={14} /> Где применяется в продакшене
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
              {activeLesson.realWorldCases.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>}

          <section className="card-subtle" style={{ marginBottom: 16, lineHeight: 1.65 }}>
            <h3 style={{ margin: '0 0 6px', fontSize: 17 }}>Разбор на примере</h3>
            <p>{workshop.scenario}</p><p style={{ marginBottom: 0 }}>{workshop.walkthrough}</p>
          </section>

          <section className="card-subtle" style={{ lineHeight: 1.65, marginBottom: 16 }}>
            <h3 style={{ margin: '0 0 6px', fontSize: 17 }}>Проверьте себя на другом случае</h3>
            <p>{activeLesson.extension.prompt}</p>
            <details><summary style={{ cursor: 'pointer' }}>Сверить ход рассуждений</summary><p>{activeLesson.extension.solution}</p></details>
          </section>

          {project && <section className="card-subtle" style={{ lineHeight: 1.6, marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>Проектная работа</h3>
            <p>{project.brief}</p>
            <p><strong>Критерии самопроверки.</strong> Подготовьте решение в своих заметках и отметьте критерии, которые оно выполняет. Само решение не отправляется и не оценивается автоматически.</p>
            {project.rubric.map((criterion, i) => {
              const key = activeLesson.id + ':' + i;
              return <label key={key} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '4px 0' }}>
                <input type="checkbox" checked={Boolean(rubrics[key])} onChange={e => {
                  const value = e.currentTarget.checked;
                  setRubrics(prev => ({ ...prev, [key]: value }));
                  setCheckedQuiz(prev => ({ ...prev, [activeLesson.id]: false }));
                }} />{criterion}
              </label>;
            })}
            <details style={{ marginTop: 12 }}><summary style={{ cursor: 'pointer' }}>Сверить своё решение с разбором</summary><p>{project.example}</p></details>
          </section>}

          {/* Практическая проверка понимания */}
          <div className="card-subtle" style={{ marginBottom: 16, borderColor: meta.border }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--accent)', marginBottom: 10 }}>
              <HelpCircle size={14} /> Проверка понимания: короткий ответ и выбор вариантов
            </div>

            <div style={{ lineHeight: 1.6, marginBottom: 16 }}>
              <label htmlFor="cs-drill"><strong>Самостоятельно.</strong> {workshop.drill.prompt}</label>
              <input id="cs-drill" autoComplete="off" className="input" style={{ display: 'block', maxWidth: 360, margin: '7px 0' }} value={input} onChange={e => {
                const value = e.currentTarget.value;
                setWritten(prev => ({ ...prev, [activeLesson.id]: value }));
                setCheckedQuiz(prev => ({ ...prev, [activeLesson.id]: false }));
              }} />
              <details><summary style={{ cursor: 'pointer' }}>Подсказка</summary><div>{workshop.drill.hint}</div></details>
              {isChecked && <div role="status" className="learning-feedback-enter" style={{ marginTop: 6 }}>
                <strong>{correctDrill ? 'Короткий ответ верен. ' : 'Короткий ответ пока неверен. '}</strong>{correctDrill ? workshop.drill.solution : workshop.drill.hint}
                {!correctDrill && <details><summary style={{ cursor: 'pointer' }}>Открыть решение</summary>{workshop.drill.solution}</details>}
              </div>}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {activeLesson.quiz.map((q, qIdx) => {
                const key = `${activeLesson.id}_${qIdx}`;
                const picked = answers[key];
                return (
                  <div key={key} role="group" aria-labelledby={key}>
                    <div id={key} style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>
                      {qIdx + 1}. {q.prompt}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {q.options.map((opt, optIdx) => {
                        const isPicked = picked === optIdx;
                        const isRightOpt = optIdx === q.correctIndex;
                        return (
                          <button
                            key={optIdx}
                            className="cs-quiz-option"
                            data-answer-state={isChecked ? isRightOpt ? 'correct' : isPicked ? 'incorrect' : 'other' : undefined}
                            aria-pressed={isPicked}
                            type="button"
                            onClick={() => {
                              setAnswers((prev) => ({ ...prev, [key]: optIdx }));
                              setCheckedQuiz((prev) => ({ ...prev, [activeLesson.id]: false }));
                            }}
                            style={{
                              textAlign: 'left',
                              padding: '9px 12px',
                              borderRadius: 'var(--radius-sm)',
                              cursor: 'pointer',
                              fontSize: 13.5,
                              border: `1.5px solid ${
                                isChecked
                                  ? isRightOpt
                                    ? 'var(--success)'
                                    : isPicked
                                      ? 'var(--danger)'
                                      : 'var(--border)'
                                  : isPicked
                                    ? meta.color
                                    : 'var(--border)'
                              }`,
                              background: isChecked
                                ? isRightOpt
                                  ? 'var(--success-soft)'
                                  : isPicked
                                    ? 'var(--danger-soft)'
                                    : 'var(--surface)'
                                : isPicked
                                  ? 'var(--accent-soft)'
                                  : 'var(--surface)',
                            }}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {isChecked && (
                      <div className={`learning-feedback-enter${picked === q.correctIndex ? ' learning-success' : ''}`} style={{ marginTop: 6, fontSize: 12.5, color: picked === q.correctIndex ? 'var(--success)' : 'var(--danger)', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                        {picked === q.correctIndex ? <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} /> : <XCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />}
                        <span><strong>{picked === q.correctIndex ? 'Верно. ' : 'Пока неверно. '}</strong>{q.explanation}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{}}
                disabled={!ready}
                onClick={() => checkQuiz(activeLesson.id)}
              >
                Проверить ответы
              </button>
              {!ready && <small>Заполните короткий ответ и все вопросы ({answered}/{activeLesson.quiz.length}){project ? ', отметьте критерии проекта' : ''}.</small>}
              {isChecked && !allRight && <span role="status">Посмотрите пояснения и повторите проверку.</span>}
              {isChecked && allRight && (
                <span className="badge badge-success">
                  <CheckCircle2 size={13} /> Глава засчитана как освоенная!
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>
              {activeLesson.references.map((ref) => (
                <a
                  key={ref.url}
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer"
                  className="badge badge-info"
                  style={{ textDecoration: 'none', whiteSpace: 'normal', maxWidth: '100%', overflowWrap: 'anywhere' }}
                >
                  {ref.name} <ExternalLink size={10} />
                </a>
              ))}
            </div>
            {idx + 1 < lessons.length && (
              <button
                type="button"
                className="btn btn-ink btn-sm"
                onClick={() => onSelectLesson(lessons[idx + 1].id)}
              >
                Следующая глава <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="cs-catalog" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="learning-lesson-nav" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToHub}>
          <ArrowLeft size={14} /> К разделам программирования
        </button>
        <span className="badge tabular" style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }}>
          Освоено: {solvedCount} / {lessons.length}
        </span>
      </div>

      <article className="card learning-course-summary cs-course-summary">
        <span className="learning-kicker"><BookOpen size={16}/> УЧЕБНЫЙ МАРШРУТ</span><h2>{meta.title}</h2>
        <p>{meta.description}</p><LearningProgress aria-label={`Прогресс — ${meta.title}`} max={Math.max(1,lessons.length)} value={solvedCount}/><div className="learning-section-head"><span className="learning-muted">{solvedCount} из {lessons.length} глав освоено</span>{lessons.length>0&&<button type="button" className="btn btn-primary" onClick={()=>onSelectLesson((lessons.find(l=>!solvedIds.includes(l.id))??lessons[0]).id)}>{solvedCount===0?'Начать обучение':solvedCount===lessons.length?'Повторить раздел':'Продолжить обучение'} <ArrowRight size={16}/></button>}</div>
      </article>

      <section className="card-subtle" style={{ lineHeight: 1.65 }}>
        <strong>Перед началом:</strong> {courseGuides[section].before}
        <p><strong>Как заниматься:</strong> {courseGuides[section].method}</p>
        <a href={courseGuides[section].url} target="_blank" rel="noreferrer">{courseGuides[section].source}</a>
      </section>
      {section === 'algorithms' && <AlgoVisualizer />}
      {section === 'system_design' && <SystemDesignCalculator />}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <strong style={{ fontSize: 15 }}>Программа раздела ({filtered.length})</strong>
          <input
            className="input"
            style={{ maxWidth: 260 }}
            aria-label="Поиск глав в разделе"
            placeholder="Поиск темы, уровня…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.length === 0 && <p role="status">Таких глав нет. <button className="btn btn-secondary btn-sm" onClick={() => setSearch('')}>Сбросить поиск</button></p>}
          {filtered.map((lesson) => {
            const globalIdx = lessons.findIndex((x) => x.id === lesson.id) + 1;
            const isSolved = solvedIds.includes(lesson.id);
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => onSelectLesson(lesson.id)}
                className="card-interactive code-topic-row cs-lesson-row"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '13px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: `1px solid ${isSolved ? 'var(--success-border)' : meta.border}`,
                  borderLeft: `4px solid ${isSolved ? 'var(--success)' : meta.color}`,
                  background: isSolved ? 'var(--success-soft)' : 'var(--surface)',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <span
                    className="mono"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: isSolved ? 'var(--success-soft)' : 'var(--accent-soft)',
                      color: isSolved ? 'var(--success)' : 'var(--accent)',
                      fontSize: 12,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    {globalIdx}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 650, fontSize: 14.5, color: 'var(--text)' }}>
                      {lesson.title}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {lesson.group} • {lesson.level} • {lesson.summary}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  {isSolved ? (
                    <span className="badge badge-success"><CheckCircle2 size={12} /> Освоено</span>
                  ) : (
                    <span className="badge">{lesson.level}</span>
                  )}
                  <ArrowRight size={16} color={meta.color} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
