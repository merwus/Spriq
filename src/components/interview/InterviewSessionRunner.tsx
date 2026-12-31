import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Play,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import type { InterviewQuestion, InterviewTrack } from '../../data/interviewCatalog';
import { runSandboxCode, type SandboxRunResult } from '../../services/codeSandbox';
import { CodeEditor } from '../CodeEditor';

interface InterviewSessionRunnerProps {
  track: InterviewTrack;
  onExit: () => void;
  onFinish: (scorePct: number, trackTitle: string) => void;
}

function deterministicShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const j = Math.abs(h) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const TYPE_LABELS: Record<InterviewQuestion['type'], string> = {
  single: 'Один ответ',
  multi: 'Несколько ответов',
  matching: 'Сопоставление',
  ordering: 'Очерёдность',
  open: 'Развёрнутый / STAR',
  code: 'Задача с кодом',
};

export function InterviewSessionRunner({
  track,
  onExit,
  onFinish,
}: InterviewSessionRunnerProps) {
  const [queue, setQueue] = useState<InterviewQuestion[]>(track.questions);
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [finished, setFinished] = useState(false);

  // Per-question state
  const [singlePick, setSinglePick] = useState<number | null>(null);
  const [multiPick, setMultiPick] = useState<number[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedLefts, setMatchedLefts] = useState<string[]>([]);
  const [matchingMistakes, setMatchingMistakes] = useState(0);
  const [matchingMessage, setMatchingMessage] = useState('');
  const [orderList, setOrderList] = useState<string[]>(() => {
    const first = track.questions[0];
    return first?.type === 'ordering' ? deterministicShuffle(first.orderedItems, `${first.id}_ord`) : [];
  });
  const [openText, setOpenText] = useState('');
  const [codeValue, setCodeValue] = useState(() => {
    const first = track.questions[0];
    return first?.type === 'code' ? first.starterCode : '';
  });
  const [codeRunning, setCodeRunning] = useState(false);
  const [codeResult, setCodeResult] = useState<SandboxRunResult | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; note: string } | null>(null);

  const q = queue[idx];

  const rightPool = useMemo(() => {
    if (!q || q.type !== 'matching') return [];
    return deterministicShuffle(
      q.pairs.map((p) => p.right),
      q.id,
    );
  }, [q]);

  function resetQuestionState(nextQ?: InterviewQuestion) {
    setSinglePick(null);
    setMultiPick([]);
    setSelectedLeft(null);
    setMatchedLefts([]);
    setMatchingMistakes(0);
    setMatchingMessage('');
    setOrderList(nextQ && nextQ.type === 'ordering' ? deterministicShuffle(nextQ.orderedItems, `${nextQ.id}_ord`) : []);
    setOpenText('');
    setCodeValue(nextQ && nextQ.type === 'code' ? nextQ.starterCode : '');
    setCodeResult(null);
    setShowHint(false);
    setFeedback(null);
  }

  function record(ok: boolean, note: string) {
    setResults((prev) => ({ ...prev, [q.id]: ok }));
    setFeedback({ ok, note });
  }

  async function checkAnswer() {
    if (!q || feedback || codeRunning) return;
    if (q.type === 'single') {
      const ok = singlePick === q.correctIndex;
      record(ok, ok ? q.explanation : `Верный вариант: «${q.options[q.correctIndex]}». ${q.explanation}`);
    } else if (q.type === 'multi') {
      const a = [...multiPick].sort().join(',');
      const b = [...q.correctIndices].sort().join(',');
      const ok = a === b;
      const rightLabels = q.correctIndices.map((i) => `«${q.options[i]}»`).join(', ');
      record(ok, ok ? q.explanation : `Верный набор: ${rightLabels}. ${q.explanation}`);
    } else if (q.type === 'ordering') {
      const ok = orderList.length === q.orderedItems.length && orderList.every((item, i) => item === q.orderedItems[i]);
      record(
        ok,
        ok
          ? q.explanation
          : `Правильный порядок: ${q.orderedItems.map((x, i) => `${i + 1}) ${x}`).join(' → ')}`,
      );
    } else if (q.type === 'open') {
      const words = openText.trim() ? openText.trim().split(/\s+/).length : 0;
      const low = openText.toLowerCase();
      const hits = q.keywords.filter((kw) => low.includes(kw.toLowerCase()));
      const ok = words >= q.minWords && hits.length >= Math.min(2, q.keywords.length);
      record(
        ok,
        q.keywords.length === 0
          ? `Оценка только по объёму: ${words} из ${q.minWords} слов. Маркеры не заданы; содержание не оценивалось. Пример ответа: ${q.modelAnswer}`
          : ok
          ? `Объём (${words} слов) и ключевые тезисы (${hits.length}/${q.keywords.length}) на месте. Пример: ${q.modelAnswer}`
          : `Нужно раскрыть подробнее (${words}/${q.minWords} слов, совпало маркеров: ${hits.length}/${q.keywords.length}). Сильный пример: ${q.modelAnswer}`,
      );
    } else if (q.type === 'code') {
      setCodeRunning(true);
      let res: SandboxRunResult;
      try { res = await runSandboxCode(q.lang, codeValue, q.expectedOutput, {
        testCode: q.testCode,
        sqlSolution: q.sqlSolution,
      }); } catch {
        res = { ok: false, exitCode: 1, durationMs: 0, stdout: '', stderr: 'Не удалось запустить среду проверки. Повторите попытку.', engine: 'Среда недоступна' };
      } finally { setCodeRunning(false); }
      setCodeResult(res);
      if (res.passedTest === undefined) return;
      const passed = res.ok && res.exitCode === 0 && res.passedTest === true;
      record(
        passed,
        passed
          ? `Код прошёл проверку (${res.engine})! ${q.explanation}`
          : res.stderr || res.testNote || 'Результат пока не совпадает с ожидаемым.',
      );
    }
  }

  function handleNext() {
    if (idx + 1 >= queue.length) {
      const total = queue.length;
      const okCount = queue.filter((qq) => results[qq.id]).length;
      const pct = Math.round((okCount / Math.max(1, total)) * 100);
      setFinished(true);
      onFinish(pct, track.title);
      return;
    }
    const nextQ = queue[idx + 1];
    setIdx((i) => i + 1);
    resetQuestionState(nextQ);
  }

  if (finished) {
    const okCount = queue.filter((qq) => results[qq.id]).length;
    const pct = Math.round((okCount / Math.max(1, queue.length)) * 100);
    const missed = queue.filter((qq) => !results[qq.id]);

    return (
      <div className="card tools-feedback" style={{ maxWidth: 600, margin: '18px auto', textAlign: 'center', padding: '34px 24px', display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
        <Award size={42} color={pct >= 70 ? 'var(--success)' : 'var(--warning)'} />
        <span className="badge badge-accent">{track.title}</span>
        <h2 style={{ margin: 0, fontSize: 24 }}>Результат тренировки: {pct}%</h2>
        <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Зачтено {okCount} из {queue.length} заданий. Это учебная оценка, а не прогноз реального собеседования.
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {missed.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setQueue(missed);
                setIdx(0);
                setResults({});
                setFinished(false);
                resetQuestionState(missed[0]);
              }}
            >
              <RotateCcw size={15} /> Повторить ошибки ({missed.length})
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onExit}>
            К списку направлений
          </button>
        </div>
      </div>
    );
  }

  if (!q) return null;
  const pct = Math.round((idx / queue.length) * 100);

  return (
    <div className="tools-interview-session" style={{ maxWidth: 850, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Прогресс */}
      <div className="tools-question-progress" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExit} aria-label="Выйти">
          <X size={20} />
        </button>
        <div className="progress-track tools-progress" style={{ flex: 1, height: 8 }}>
          <div className="tools-progress-fill" style={{ transform: `scaleX(${Math.max(5, pct)/100})`, background: 'var(--accent)' }} />
        </div>
        <span className="badge mono">{idx + 1} / {queue.length}</span>
      </div>

      {/* Карточка вопроса */}
      <div key={q.id} className="card tools-interview-question" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '22px 24px' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="badge badge-accent mono">
            {TYPE_LABELS[q.type]}
          </span>
          <span className="badge">{q.competency}</span>
          <span className="badge">{q.level}</span>
        </div>

        <h2 style={{ margin: 0, fontSize: 18, lineHeight: 1.48 }}>{q.prompt}</h2>

        {/* SINGLE */}
        {q.type === 'single' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {q.options.map((opt, oi) => (
              <button
                key={oi}
                type="button"
                className="tools-answer"
                aria-pressed={singlePick === oi}
                disabled={Boolean(feedback)}
                onClick={() => setSinglePick(oi)}
                style={{
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  border: `1.5px solid ${singlePick === oi ? 'var(--accent)' : 'var(--border)'}`,
                  background: singlePick === oi ? 'var(--accent-soft)' : 'var(--surface)',
                  cursor: feedback ? 'default' : 'pointer',
                  fontSize: 14.5,
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {/* MULTI */}
        {q.type === 'multi' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Отметьте все подходящие варианты:</span>
            {q.options.map((opt, oi) => {
              const checked = multiPick.includes(oi);
              return (
                <label
                  key={oi}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '11px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: `1.5px solid ${checked ? 'var(--accent)' : 'var(--border)'}`,
                    background: checked ? 'var(--accent-soft)' : 'var(--surface)',
                    cursor: feedback ? 'default' : 'pointer',
                    fontSize: 14.5,
                  }}
                >
                  <input
                    type="checkbox"
                    disabled={Boolean(feedback)}
                    checked={checked}
                    onChange={() =>
                      setMultiPick((prev) =>
                        prev.includes(oi) ? prev.filter((x) => x !== oi) : [...prev, oi],
                      )
                    }
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
          </div>
        )}

        {/* MATCHING */}
        {q.type === 'matching' && (
          <div className="grid-2" style={{ gap: 10 }}>
            <p role="status" style={{ gridColumn: '1 / -1', margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>{matchingMessage || 'Выберите понятие слева, затем соответствие справа. Ошибочные пары учитываются в результате.'}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {q.pairs.map((p) => {
                const done = matchedLefts.includes(p.left);
                return (
                  <button
                    key={p.left}
                    type="button"
                    disabled={done || Boolean(feedback)}
                    onClick={() => setSelectedLeft(p.left)}
                    className="btn btn-secondary"
                    style={{
                      justifyContent: 'flex-start',
                      textAlign: 'left',
                      whiteSpace: 'normal',
                      height: 'auto',
                      minHeight: 42,
                      padding: '8px 12px',
                      opacity: done ? 0.55 : 1,
                      borderColor: selectedLeft === p.left ? 'var(--accent)' : undefined,
                      background: selectedLeft === p.left ? 'var(--accent-soft)' : undefined,
                    }}
                  >
                    {done ? '✓ ' : ''}{p.left}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {rightPool.map((rText) => {
                const owner = q.pairs.find((p) => p.right === rText);
                const done = owner ? matchedLefts.includes(owner.left) : false;
                return (
                  <button
                    key={rText}
                    type="button"
                    disabled={done || Boolean(feedback) || !selectedLeft}
                    className="btn btn-secondary"
                    style={{
                      justifyContent: 'flex-start',
                      textAlign: 'left',
                      whiteSpace: 'normal',
                      height: 'auto',
                      minHeight: 42,
                      padding: '8px 12px',
                      opacity: done ? 0.55 : 1,
                    }}
                    onClick={() => {
                      if (!selectedLeft) return;
                      if (owner && owner.left === selectedLeft) {
                        const next = [...matchedLefts, selectedLeft];
                        setMatchedLefts(next);
                        setSelectedLeft(null);
                        setMatchingMessage(`Верно! Сопоставлено ${next.length} из ${q.pairs.length}.`);
                        if (next.length === q.pairs.length) {
                          record(matchingMistakes === 0, matchingMistakes === 0 ? `Все пары сопоставлены верно! ${q.explanation}` : `Пары найдены, но допущено ошибок: ${matchingMistakes}. ${q.explanation}`);
                        }
                      } else {
                        setMatchingMistakes((n) => n + 1);
                        setMatchingMessage('Не совпадает. Выберите другое соответствие.');
                      }
                    }}
                  >
                    {done ? '✓ ' : ''}{rText}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ORDERING */}
        {q.type === 'ordering' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Перемещайте шаги стрелками в верный порядок (1 → {q.orderedItems.length}):</span>
            {orderList.map((item, oi) => (
              <div
                key={item}
                className="card-subtle"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px' }}
              >
                <span style={{ fontSize: 14 }}>
                  <strong className="mono" style={{ marginRight: 8, color: 'var(--accent)' }}>{oi + 1}.</strong>
                  {item}
                </span>
                {!feedback && (
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: 4 }}
                      aria-label={`Переместить шаг ${oi + 1} вверх`}
                      disabled={oi === 0}
                      onClick={() => {
                        const copy = [...orderList];
                        [copy[oi - 1], copy[oi]] = [copy[oi], copy[oi - 1]];
                        setOrderList(copy);
                      }}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: 4 }}
                      aria-label={`Переместить шаг ${oi + 1} вниз`}
                      disabled={oi === orderList.length - 1}
                      onClick={() => {
                        const copy = [...orderList];
                        [copy[oi + 1], copy[oi]] = [copy[oi], copy[oi + 1]];
                        setOrderList(copy);
                      }}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* OPEN / STAR */}
        {q.type === 'open' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <textarea
              className="textarea"
              style={{ minHeight: 130, fontSize: 14.5, lineHeight: 1.6 }}
              disabled={Boolean(feedback)}
              value={openText}
              onChange={(e) => setOpenText(e.target.value)}
              aria-label="Развёрнутый ответ"
              placeholder="Изложите ход мысли или кейс по шагам…"
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
              <span>Критерии сильного ответа: {q.rubric.join(' • ')}. Оценка по объёму и ключевым словам приблизительна.</span>
              <span className="mono">{openText.trim() ? openText.trim().split(/\s+/).length : 0} / {q.minWords} слов</span>
            </div>
          </div>
        )}

        {/* LIVE CODE */}
        {q.type === 'code' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid #2a2f38', background: '#111315' }}>
              <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 12px', background: '#1a1d23', color: '#e5e7eb', fontSize: 12 }}>
                <span>solution.{q.lang === 'python' ? 'py' : q.lang === 'sql' ? 'sql' : 'js'}</span>
                <button type="button" className="btn btn-ghost btn-sm" style={{ color: '#9ca3af', padding: '2px 8px' }} onClick={() => setShowHint((h) => !h)}>
                  {showHint ? 'Скрыть подсказку' : 'Подсказка'}
                </button>
              </div>
              <CodeEditor
                value={codeValue}
                lang={q.lang === 'javascript' ? 'typescript' : q.lang}
                minHeight={190}
                onChange={setCodeValue}
                onRun={() => void checkAnswer()}
              />
            </div>

            {showHint && (
              <div className="card-subtle" style={{ fontSize: 12.5, background: 'var(--warning-soft)', borderColor: 'var(--warning-border)' }}>
                {q.hint}
              </div>
            )}

            {codeResult && (
              <div style={{ borderRadius: 'var(--radius-sm)', background: '#0b0d10', color: '#e5e7eb', padding: '10px 12px' }}>
                <div className="mono" style={{ fontSize: 11, color: '#9ca3af', marginBottom: 4 }}>
                  {codeResult.engine} • exit {codeResult.exitCode} • {codeResult.durationMs} мс
                </div>
                <pre className="mono" style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap' }}>
                  {[codeResult.stdout, codeResult.stderr, codeResult.passedTest === undefined ? codeResult.testNote : ''].filter(Boolean).join('\n') || '(вывод пуст)'}
                </pre>
                {codeResult.passedTest === undefined && <button className="btn btn-secondary btn-sm" type="button" onClick={() => record(false, 'Задание пропущено без балла: выполнение не удалось проверить. Вы сможете вернуться к нему в конце тренировки.')}>Пропустить без балла</button>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Обратная связь / Кнопка проверки */}
      {feedback ? (
        <div
          className="card tools-feedback"
          data-feedback={feedback.ok?'correct':'incorrect'}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 14,
            flexWrap: 'wrap',
            background: feedback.ok ? 'var(--success-soft)' : 'var(--danger-soft)',
            borderColor: feedback.ok ? 'var(--success-border)' : 'var(--danger-border)',
          }}
        >
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: feedback.ok ? 'var(--success)' : 'var(--danger)', marginBottom: 3 }}>
              {feedback.ok ? <CheckCircle2 className="tools-feedback-icon" size={18} /> : <XCircle className="tools-feedback-icon" size={18} />}
              {feedback.ok ? 'Зачтено!' : 'Нужно доработать'}
            </div>
            <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>{feedback.note}</div>
          </div>
          <button type="button" className="btn btn-primary" onClick={handleNext}>
            {idx + 1 >= queue.length ? 'К результатам' : 'Следующий вопрос'} <ChevronRight size={15} />
          </button>
        </div>
      ) : (
        q.type !== 'matching' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: 'var(--accent)', borderColor: 'var(--accent)' }}
              disabled={
                codeRunning ||
                (q.type === 'single' && singlePick === null) ||
                (q.type === 'multi' && multiPick.length === 0) ||
                (q.type === 'open' && !openText.trim())
              }
              onClick={() => void checkAnswer()}
            >
              {codeRunning ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
              {q.type === 'code' ? 'Запустить и проверить' : 'Проверить'}
            </button>
          </div>
        )
      )}
    </div>
  );
}
