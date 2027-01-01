import {ContextTutor} from '../learning/ContextTutor';
import { useState } from 'react';
import { BookOpen, CheckCircle2, Code2, Lightbulb } from 'lucide-react';
import type { ApplicationCase, LessonWorkshop } from '../../data/programming-workshops/types';

const codeStyle = { whiteSpace: 'pre-wrap' as const, overflowWrap: 'anywhere' as const, padding: 14, margin: '8px 0', background: '#111315', color: '#f3f4f6', borderRadius: 'var(--radius-md)', lineHeight: 1.65, fontSize: 13.5, maxWidth: '100%', overflowX: 'auto' as const };

export function ApplicationCasePanel({ item, heading = 'Самостоятельная проверка' }: { item: ApplicationCase; heading?: string }) {
  return <section className="card-subtle learning-reading-section" style={{ marginBottom: 14, minWidth: 0 }}>
    <h3 style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 15, margin: '0 0 8px' }}><Lightbulb size={17} /> {heading}</h3>
    <p style={{ margin: '0 0 10px', lineHeight: 1.65 }}>{item.challenge}</p>
    <details style={{ borderTop: '1px solid var(--border)', paddingTop: 9 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>Сверить решение и критерии</summary>
      <pre className="mono" style={codeStyle}>{item.answer}</pre>
    </details>
  </section>;
}

export function LessonWorkshopPanel({ item, lang, title, onSimilar }: { item: LessonWorkshop; lang: string;title?:string;onSimilar?:()=>void }) {
  const localContext = lang === 'cpp' ? 'Фрагмент C++17/20: используйте main() для исполняемых строк и подключите указанные стандартные заголовки.'
    : lang === 'go' ? 'Фрагмент Go: объявления функций — на уровне пакета; исполняемые строки — внутри main(), подключите необходимые импорты.'
    : lang === 'rust' ? 'Фрагмент Rust 2021+: объявления — на уровне модуля; исполняемые строки — внутри main().'
    : lang === 'java' ? 'Фрагмент Java 17+: исполняемые строки помещаются внутрь main(), объявления — в подходящий класс.'
    : lang === 'sql' ? 'Пример использует собственные учебные данные через VALUES; сокращения в решениях относятся к этому набору.'
    : 'В примере и самостоятельном упражнении используются указанные входные данные. Сначала предскажите результат.';
  return <>
    <section className="card-subtle learning-reading-section" style={{ marginBottom: 14, minWidth: 0 }}>
      <h3 style={{ display: 'flex', alignItems: 'center', gap: 7, margin: '0 0 8px', fontSize: 15 }}><BookOpen size={17} /> Как это работает</h3>
      <p style={{ margin: '0 0 10px', lineHeight: 1.75 }}>{item.concept}</p>
      <h4 style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, margin: '14px 0 5px' }}><Code2 size={16}/> Разберите пример</h4>
      <p style={{ margin: '0 0 8px', color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.5 }}>{localContext}</p>
      <pre aria-label="Учебный пример кода" className="mono" style={codeStyle}>{item.example}</pre>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--accent)', fontSize: 13.5 }}>Показать ожидаемый результат и объяснение</summary>
        <p style={{ margin: '8px 0 0', lineHeight: 1.65 }}><CheckCircle2 size={14} color="var(--success)" style={{ verticalAlign: 'text-bottom', marginRight: 6 }}/>{item.result}</p>
      </details>
    </section>
    <section className="card-subtle" style={{ marginBottom: 14, borderColor: 'var(--warning-border)', background: 'var(--warning-soft)' }}>
      <h3 style={{ margin: '0 0 5px', fontSize: 15 }}>Типичная ошибка</h3>
      <p style={{ margin: 0, lineHeight: 1.65 }}>{item.pitfall}</p>
    </section>
    <ApplicationCasePanel item={item} heading="Попробуйте сами: измените пример" />
    <ContextTutor identity={lang+item.challenge} title={title??lang} prompt={item.challenge} hints={[item.concept,item.pitfall]} onSimilar={onSimilar}/>
  </>;
}

/** Framework-dependent labs are explicit self-assessment, never a fake sandbox pass. */
export function ExternalReviewPanel({ item, complete, onComplete, deployed = false, draft: storedDraft, onDraftChange, revealed: storedReveal, onRevealChange }: {
  item: ApplicationCase; complete: boolean; onComplete: () => void; deployed?: boolean;
  draft?: string; onDraftChange?: (text:string)=>void; revealed?: boolean; onRevealChange?: (revealed:boolean)=>void;
}) {
  const [localDraft, setDraft] = useState('');
  const [revealed, setRevealed] = useState(storedReveal??false);
  const draft=storedDraft??localDraft;
  const changeDraft=(text:string)=>{if(onDraftChange)onDraftChange(text);else setDraft(text);};
  return <section className="card code-theory-sheet external-lab" style={{ maxWidth: 880, minWidth: 0 }}>
    <span className="badge badge-info">Лабораторная работа · самопроверка</span>
    <h3 style={{ margin: '12px 0 8px', fontSize: 18 }}>Решите инженерный сценарий</h3>
    <p style={{ lineHeight: 1.65 }}>{item.challenge}</p>
    <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>Эта задача зависит от реальной среды, библиотек или серверов. Spriq не запускает эту интеграцию и не может выставить автоматическую оценку. Используйте изолированный учебный проект; никогда не production.</p>
    <label htmlFor="lab-answer-input" style={{ display: 'block', margin: '12px 0 6px', fontWeight: 600, fontSize: 13.5 }}>Ваш ход решения, фрагмент кода и наблюдаемый результат</label>
    <textarea id="lab-answer-input" className="input mono" rows={8} style={{ width: '100%', resize: 'vertical' }} value={draft} onChange={e => changeDraft(e.target.value)} placeholder="Опишите реализацию и проверки..." />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
      <button type="button" className="btn btn-secondary" disabled={!draft.trim() && !revealed} onClick={() => {setRevealed(v=>!v);if(!revealed)onRevealChange?.(true);}}>{revealed ? 'Скрыть эталон' : 'Сверить с разбором'}</button>
      {revealed && <button type="button" className="btn btn-primary" disabled={!draft.trim()} onClick={()=>{if(window.confirm('Вы самостоятельно сверили решение и наблюдаемый результат с критериями? Это не автоматический тест.'))onComplete();}}><CheckCircle2 size={15}/>{complete ? 'Подтвердить повторение' : 'Я сверил решение'}</button>}
    </div>
    {revealed && <pre className="mono learning-state-enter" style={codeStyle}>{item.answer}</pre>}
    {complete && <p role="status" style={{ color: 'var(--success)', marginBottom: 0 }}>В вашем учебном прогрессе сценарий отмечен как самостоятельно проверенный{deployed ? ' на локальной среде' : ''}. Автоматический запуск не выполнялся.</p>}
  </section>;
}
