import { worldMethod } from '../../data/languages/worldMethod.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Lock,
  Mic,
  MicOff,
  RotateCcw,
  Settings2,
  Sparkles,
  Star,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  GENDER_COLORS,
  type WorldDialogue,
  type WorldExercise,
  type WorldLanguagePack,
  type WorldLesson,
  type WorldLevelUnit,
  type WorldVocabItem,
} from '../../data/languages/types';
import {
  bumpWorldStreak,
  gradeWorldWord,
  loadWorldLangProgress,
  loadWorldSrs,
  saveWorldLangProgress,
  summarizeWorldSrs,
  type LangWordSrsMap,
} from '../../services/multiLangSrs';
import {
  checkTypedAnswer,
  isLangSpeechRecognitionAvailable,
  recognizeLangOnce,
  scoreTextMatch,
  speakLangText,
  stopLangSpeech,
} from '../../services/multiLangSpeech';
import { LanguageReadingLab } from './LanguageReadingLab';
import { LanguageSpecialDrill } from './LanguageSpecialDrill';
import { LanguageWritingLab } from './LanguageWritingLab';

interface GenericLanguagePageProps {
  pack: WorldLanguagePack;
  onBack: () => void;
  onLessonSolved: (lessonId: string, xp: number) => void;
  onToast?: (msg: string) => void;
}

type MainTab = 'path' | 'vocab' | 'practice' | 'grammar';
type PracticeSubTab = 'reading' | 'dialogues' | 'writing' | 'drill';

export function GenericLanguagePage({
  pack,
  onBack,
  onLessonSolved,
  onToast,
}: GenericLanguagePageProps) {
  const { meta, units, dialogues, readings, writings, placement, specialDrill } = pack;
  const defaultAccent = meta.accents[0].code;

  const [progress, setProgress] = useState(() => loadWorldLangProgress(meta.id, defaultAccent));
  const [srsMap, setSrsMap] = useState<LangWordSrsMap>(() => loadWorldSrs(meta.id));
  const [tab, setTab] = useState<MainTab>('path');
  const [practiceTab, setPracticeTab] = useState<PracticeSubTab>(
    specialDrill && specialDrill.length > 0 ? 'drill' : 'reading',
  );
  const [practiceLevel, setPracticeLevel] = useState('ALL');
  const levelFits = (item: {level: string}) => practiceLevel === 'ALL' || item.level === practiceLevel;
  const levelReadings = readings.filter(levelFits);
  const levelWritings = writings.filter(levelFits);
  const levelDialogues = dialogues.filter(levelFits);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showPlacement, setShowPlacement] = useState(false);
  const [grammarModalUnit, setGrammarModalUnit] = useState<WorldLevelUnit | null>(null);

  // Vocab JSON
  const [vocab, setVocab] = useState<WorldVocabItem[]>(pack.themeVocab ?? []);
  const [vocabLevel, setVocabLevel] = useState<string>('ALL');
  const [vocabQuery, setVocabQuery] = useState('');
  const [vocabMode, setVocabMode] = useState<'list' | 'cards'>('list');
  const [dueOnly, setDueOnly] = useState(false);
  const [cardIdx, setCardIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Dialogue audio state
  const [activeDlgId, setActiveDlgId] = useState(dialogues[0]?.id ?? '');
  const [hideDlgText, setHideDlgText] = useState(false);
  const [hideDlgRu, setHideDlgRu] = useState(false);

  // Placement state
  const [plIdx, setPlIdx] = useState(0);
  const [plAnswers, setPlAnswers] = useState<Record<string, number>>({});
  const [plDone, setPlDone] = useState(false);

  // Active Lesson session
  const [session, setSession] = useState<{
    unit: WorldLevelUnit;
    lesson: WorldLesson;
    idx: number;
    correct: number;
    finished: boolean;
  } | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [pickedOrder, setPickedOrder] = useState<number[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedKeys, setMatchedKeys] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; almost?: boolean; text: string; right: string } | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [recording, setRecording] = useState(false);
  const stopRecRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(pack.vocabUrl)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: WorldVocabItem[]) => {
        if (alive && Array.isArray(data)) setVocab([...data, ...(pack.themeVocab ?? [])]);
      })
      .catch(() => {
        if (alive) setVocab(pack.themeVocab ?? []);
      });
    return () => {
      alive = false;
      stopLangSpeech();
      stopRecRef.current?.();
    };
  }, [pack.vocabUrl, pack.themeVocab]);

  function updateProg(fn: (prev: typeof progress) => typeof progress) {
    setProgress((prev) => {
      const next = fn(prev);
      saveWorldLangProgress(meta.id, next);
      return next;
    });
  }

  const allLessonsCount = units.reduce((s, u) => s + u.lessons.length, 0);
  const completedLessonsCount = Object.keys(progress.completedLessons).length;
  const srsSummary = useMemo(() => summarizeWorldSrs(srsMap), [srsMap]);
  const dailyPct = Math.min(100, Math.round((progress.dailyXp / progress.dailyGoal) * 100));

  const nextLessonPair = useMemo(() => {
    for (const u of units) {
      for (const l of u.lessons) {
        if (progress.completedLessons[l.id] === undefined) return { unit: u, lesson: l };
      }
    }
    return { unit: units[0], lesson: units[0].lessons[0] };
  }, [units, progress.completedLessons]);

  const currentUnit = units[Math.min(progress.unlockedUnitIndex, units.length - 1)] ?? units[0];

  const filteredVocab = useMemo(() => {
    const q = vocabQuery.trim().toLowerCase();
    return vocab.filter((v) => {
      if (vocabLevel !== 'ALL' && v.level !== vocabLevel) return false;
      if (!q) return true;
      return (
        v.word.toLowerCase().includes(q) || (v.topic ?? '').toLowerCase().includes(q) ||
        v.ru.toLowerCase().includes(q) ||
        (v.reading ?? '').toLowerCase().includes(q)
      );
    });
  }, [vocab, vocabLevel, vocabQuery]);

  const dueCards = filteredVocab.filter(w => srsMap[w.id]?.dueAt <= Date.now()).sort((a,b) => srsMap[a.id].dueAt - srsMap[b.id].dueAt);
  const cardQueue = dueOnly ? dueCards : filteredVocab;
  function resetEx() {
    setShowTranscript(false);
    setChoice(null);
    setTyped('');
    setPickedOrder([]);
    setSelectedLeft(null);
    setMatchedKeys([]);
    setFeedback(null);
    setRecording(false);
    stopRecRef.current?.();
  }

  function startLesson(unit: WorldLevelUnit, lesson: WorldLesson) {
    resetEx();
    setSession({ unit, lesson, idx: 0, correct: 0, finished: false });
  }

  const curEx: WorldExercise | undefined = session?.lesson.exercises[session.idx];
  const orderBank = useMemo(() => {
    if (!curEx || curEx.type !== 'order') return [];
    return [...curEx.tokens, ...(curEx.distractors ?? [])].sort((a, b) => a.localeCompare(b));
  }, [curEx]);

  function checkCurrent() {
    if (!curEx || feedback) return;
    if (curEx.type === 'choice' || curEx.type === 'listen') {
      const ok = choice === curEx.correctIndex;
      setFeedback({ ok, text: curEx.explanation, right: curEx.options[curEx.correctIndex] });
      if (ok) setSession((s) => (s ? { ...s, correct: s.correct + 1 } : s));
    } else if (curEx.type === 'fill') {
      const res = checkTypedAnswer(typed, curEx.answer, curEx.accept);
      setFeedback({ ok: res.ok, almost: res.almost, text: curEx.explanation, right: curEx.answer });
      if (res.ok) setSession((s) => (s ? { ...s, correct: s.correct + 1 } : s));
    } else if (curEx.type === 'order') {
      const built = pickedOrder.map((i) => orderBank[i]).join(' ');
      const expected = curEx.tokens.join(' ');
      const ok = checkTypedAnswer(built, expected).ok;
      setFeedback({ ok, text: curEx.explanation, right: expected });
      if (ok) setSession((s) => (s ? { ...s, correct: s.correct + 1 } : s));
    }
  }

  function advanceLesson() {
    if (!session) return;
    if (session.idx + 1 >= session.lesson.exercises.length) {
      const acc = Math.round((session.correct / session.lesson.exercises.length) * 100);
      const uIdx = units.findIndex((u) => u.id === session.unit.id);
      updateProg((prev) => ({
        ...prev,
        xp: prev.xp + session.lesson.xp,
        dailyXp: prev.dailyXp + session.lesson.xp,
        completedLessons: {
          ...prev.completedLessons,
          [session.lesson.id]: Math.max(prev.completedLessons[session.lesson.id] ?? 0, acc),
        },
        unlockedUnitIndex: Math.max(prev.unlockedUnitIndex, Math.min(units.length - 1, uIdx + 1)),
        ...bumpWorldStreak(prev),
      }));
      onLessonSolved(`${meta.id}_${session.lesson.id}`, session.lesson.xp);
      setSession({ ...session, finished: true });
      resetEx();
    } else {
      setSession({ ...session, idx: session.idx + 1 });
      resetEx();
    }
  }

  // ===== Полноэкранный плеер урока =====
  if (session) {
    if (session.finished) {
      const acc = Math.round((session.correct / session.lesson.exercises.length) * 100);
      return (
        <div className="card" style={{ maxWidth: 500, margin: '24px auto', textAlign: 'center', padding: '36px 24px', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
          <Award size={40} color="var(--success)" />
          <span className="badge badge-accent mono">{session.unit.level} • Урок завершён</span>
          <h2 style={{ margin: 0, fontSize: 22 }}>{session.lesson.title}</h2>
          <div style={{ display: 'flex', gap: 16 }}>
            <span className="badge badge-success mono">Точность: {acc}%</span>
            <span className="badge mono">+{session.lesson.xp} XP</span>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ background: meta.accentColor, borderColor: meta.accentColor }}
            onClick={() => setSession(null)}
          >
            К курсу
          </button>
        </div>
      );
    }

    if (!curEx) return null;
    const pct = Math.round(((session.idx) / session.lesson.exercises.length) * 100);

    return (
      <div style={{ maxWidth: 680, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSession(null)} aria-label="Закрыть">
            <X size={20} />
          </button>
          <div className="progress-track" style={{ flex: 1, height: 8 }}>
            <div style={{ height: '100%', width: `${Math.max(6, pct)}%`, background: meta.accentColor, borderRadius: 999 }} />
          </div>
          <span className="badge mono">{session.idx + 1}/{session.lesson.exercises.length}</span>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '24px 22px' }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{curEx.prompt}</div>

          {(curEx.type === 'choice' || curEx.type === 'listen') && (
            <>
              {curEx.targetText && (
                <div className="card-subtle" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: curEx.type === 'listen' ? 14 : 18, fontWeight: 700 }}>
                      {curEx.type === 'listen' ? 'Нажмите, чтобы прослушать' : curEx.targetText}
                    </div>
                    {curEx.type !== 'listen' && progress.showReading && curEx.reading && (
                      <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>{curEx.reading}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => speakLangText(curEx.targetText!, progress.accentCode, curEx.type === 'listen' ? 0.9 : 0.96)}
                  >
                    <Volume2 size={15} /> Слушать
                  </button>
                </div>
              )}
              {curEx.type === 'listen' && curEx.targetText && <details open={showTranscript} onToggle={e => setShowTranscript(e.currentTarget.open)}>
                <summary style={{cursor: 'pointer'}}>Не могу слушать · текст реплики</summary>
                <p lang={progress.accentCode}>{curEx.targetText}</p>
              </details>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {curEx.options.map((opt, oi) => (
                  <button
                    key={oi}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => setChoice(oi)}
                    style={{
                      textAlign: 'left',
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-md)',
                      border: `1.5px solid ${choice === oi ? meta.accentColor : 'var(--border)'}`,
                      background: choice === oi ? meta.softBg : 'var(--surface)',
                      cursor: feedback ? 'default' : 'pointer',
                      fontSize: 14.5,
                    }}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </>
          )}

          {curEx.type === 'fill' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{curEx.translationRu}</div>
              <div className="card-subtle" style={{ fontSize: 18, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span>{curEx.sentence.split('___')[0]}</span>
                <input
                  className="input mono"
                  style={{ width: 160, fontSize: 16, fontWeight: 700 }}
                  value={typed}
                  disabled={Boolean(feedback)}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && typed.trim() && (feedback ? advanceLesson() : checkCurrent())}
                  placeholder="ответ…"
                />
                <span>{curEx.sentence.split('___')[1]}</span>
              </div>
            </div>
          )}

          {curEx.type === 'order' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="card-subtle" style={{ fontSize: 15.5, fontWeight: 600 }}>{curEx.translationRu}</div>
              <div style={{ minHeight: 54, padding: 10, borderRadius: 12, border: '2px dashed var(--border-strong)', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {pickedOrder.length === 0 ? (
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Соберите фразу из слов ниже…</span>
                ) : (
                  pickedOrder.map((bi) => (
                    <button
                      key={`p_${bi}`}
                      type="button"
                      disabled={Boolean(feedback)}
                      className="btn btn-secondary btn-sm"
                      onClick={() => setPickedOrder((prev) => prev.filter((x) => x !== bi))}
                      style={{ background: meta.softBg, borderColor: meta.border, color: meta.accentColor }}
                    >
                      {orderBank[bi]}
                    </button>
                  ))
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {orderBank.map((tok, i) => (
                  <button
                    key={`b_${i}`}
                    type="button"
                    disabled={pickedOrder.includes(i) || Boolean(feedback)}
                    className="btn btn-secondary btn-sm"
                    style={{ opacity: pickedOrder.includes(i) ? 0.3 : 1 }}
                    onClick={() => setPickedOrder((prev) => [...prev, i])}
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>
          )}

          {curEx.type === 'match' && (
            <div className="grid-2" style={{ gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {curEx.pairs.map((p) => {
                  const done = matchedKeys.includes(p.target);
                  return (
                    <button
                      key={p.target}
                      type="button"
                      disabled={done}
                      className="btn btn-secondary"
                      style={{
                        justifyContent: 'space-between',
                        opacity: done ? 0.5 : 1,
                        borderColor: selectedLeft === p.target ? meta.accentColor : undefined,
                        background: selectedLeft === p.target ? meta.softBg : undefined,
                      }}
                      onClick={() => {
                        speakLangText(p.target, progress.accentCode);
                        setSelectedLeft(p.target);
                      }}
                    >
                      <span>{p.target}</span>
                      {progress.showReading && p.reading && (
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.reading}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {curEx.pairs.map((p) => {
                  const done = matchedKeys.includes(p.target);
                  return (
                    <button
                      key={p.ru}
                      type="button"
                      disabled={done}
                      className="btn btn-secondary"
                      style={{ opacity: done ? 0.5 : 1 }}
                      onClick={() => {
                        if (!selectedLeft) return;
                        if (selectedLeft === p.target) {
                          const next = [...matchedKeys, p.target];
                          setMatchedKeys(next);
                          setSelectedLeft(null);
                          if (next.length === curEx.pairs.length) {
                            setFeedback({ ok: true, text: curEx.explanation, right: 'Все пары верны!' });
                            setSession((s) => (s ? { ...s, correct: s.correct + 1 } : s));
                          }
                        } else {
                          setSelectedLeft(null);
                        }
                      }}
                    >
                      {p.ru}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {curEx.type === 'speak' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', textAlign: 'center' }}>
              <div className="card-subtle" style={{ width: '100%', padding: '20px 18px' }}>
                <div style={{ fontSize: 24, fontWeight: 800 }}>{curEx.phrase}</div>
                {progress.showReading && curEx.reading && (
                  <div className="mono" style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 4 }}>{curEx.reading}</div>
                )}
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4 }}>{curEx.translationRu}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => speakLangText(curEx.phrase, progress.accentCode, 0.92)}>
                  <Volume2 size={14} /> Образец
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => speakLangText(curEx.phrase, progress.accentCode, 0.68)}>
                  Медленно
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ background: meta.accentColor, borderColor: meta.accentColor }}
                  disabled={Boolean(feedback)}
                  onClick={() => {
                    if (recording) {
                      stopRecRef.current?.();
                      setRecording(false);
                      return;
                    }
                    if (!isLangSpeechRecognitionAvailable()) {
                      setFeedback({ ok: true, text: 'Микрофон не поддерживается — засчитано самопроверкой.', right: curEx.phrase });
                      setSession((s) => (s ? { ...s, correct: s.correct + 1 } : s));
                      return;
                    }
                    setRecording(true);
                    stopRecRef.current = recognizeLangOnce(
                      progress.accentCode,
                      (tr) => {
                        setRecording(false);
                        const ratio = scoreTextMatch(tr, curEx.phrase);
                        const ok = ratio >= 0.55;
                        setFeedback({ ok, text: `Распознано: «${tr}». ${curEx.explanation}`, right: curEx.phrase });
                        if (ok) setSession((s) => (s ? { ...s, correct: s.correct + 1 } : s));
                      },
                      (err) => {
                        setRecording(false);
                        onToast?.(err);
                      },
                    );
                  }}
                >
                  {recording ? <MicOff size={14} /> : <Mic size={14} />}
                  {recording ? 'Стоп' : 'Сказать вслух'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={Boolean(feedback)}
                  onClick={() => {
                    setFeedback({ ok: true, text: curEx.explanation, right: curEx.phrase });
                    setSession((s) => (s ? { ...s, correct: s.correct + 1 } : s));
                  }}
                >
                  Зачесть
                </button>
              </div>
            </div>
          )}
        </div>

        {feedback ? (
          <div
            className="card"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              background: feedback.ok ? 'var(--success-soft)' : 'var(--danger-soft)',
              borderColor: feedback.ok ? 'var(--success-border)' : 'var(--danger-border)',
            }}
          >
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: feedback.ok ? 'var(--success)' : 'var(--danger)' }}>
                {feedback.ok ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
                {feedback.ok
                  ? feedback.almost
                    ? `Почти! Точнее: ${feedback.right}`
                    : 'Верно!'
                  : `Ответ: ${feedback.right}`}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>{feedback.text}</div>
            </div>
            <button type="button" className="btn btn-primary" onClick={advanceLesson}>
              Далее <ChevronRight size={15} />
            </button>
          </div>
        ) : (
          curEx.type !== 'match' && curEx.type !== 'speak' && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: meta.accentColor, borderColor: meta.accentColor }}
                disabled={
                  (curEx.type === 'choice' || curEx.type === 'listen')
                    ? choice === null
                    : curEx.type === 'fill'
                      ? !typed.trim()
                      : pickedOrder.length === 0
                }
                onClick={checkCurrent}
              >
                Проверить
              </button>
            </div>
          )
        )}
      </div>
    );
  }

  // ===== Чистый, незагромождённый основной экран языка =====
  const activeDlg: WorldDialogue | undefined = levelDialogues.find((d) => d.id === activeDlgId) ?? levelDialogues[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Компактная 1-строчная шапка + 1 кнопка настроек */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={14} /> Все языки
          </button>
          <div>
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, lineHeight: 1.2 }}>{meta.name}</h1>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {currentUnit.level} • {progress.streakDays} дн. • {completedLessonsCount}/{allLessonsCount} уроков • {vocab.length} слов
            </div>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setSettingsOpen((o) => !o)}
          aria-expanded={settingsOpen}
        >
          <Settings2 size={14} /> Параметры
        </button>

        {settingsOpen && (
          <div
            className="card"
            style={{
              position: 'absolute',
              right: 0,
              top: 'calc(100% + 6px)',
              zIndex: 40,
              width: 260,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>Произношение</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {meta.accents.map((a) => (
                  <button
                    key={a.code}
                    type="button"
                    className={`btn btn-sm ${progress.accentCode === a.code ? 'btn-primary' : 'btn-secondary'}`}
                    style={progress.accentCode === a.code ? { background: meta.accentColor, borderColor: meta.accentColor } : undefined}
                    onClick={() => updateProg((p) => ({ ...p, accentCode: a.code }))}
                  >
                    {a.short}
                  </button>
                ))}
              </div>
            </div>
            {meta.id === 'zh' && (
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                <span>Показывать пиньинь</span>
                <input
                  type="checkbox"
                  checked={progress.showReading}
                  onChange={(e) => updateProg((p) => ({ ...p, showReading: e.target.checked }))}
                />
              </label>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSettingsOpen(false);
                setShowPlacement(true);
                setPlIdx(0);
                setPlAnswers({});
                setPlDone(false);
              }}
            >
              Пройти тест уровня
            </button>
          </div>
        )}
      </div>

      {/* Спокойная карточка дня: 1 шкала + 1 главное действие */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', padding: '16px 20px' }}>
        <div style={{ flex: '1 1 240px', minWidth: 200 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
            <span style={{ fontWeight: 700 }}>Цель дня: {progress.dailyXp} / {progress.dailyGoal} XP</span>
            <span className="mono" style={{ color: 'var(--text-muted)' }}>{dailyPct}%</span>
          </div>
          <div className="progress-track" style={{ height: 6 }}>
            <div style={{ height: '100%', width: `${dailyPct}%`, background: meta.accentColor, borderRadius: 999 }} />
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ background: meta.accentColor, borderColor: meta.accentColor, maxWidth: '100%', whiteSpace: 'normal', textAlign: 'left', height: 'auto' }}
          onClick={() => startLesson(nextLessonPair.unit, nextLessonPair.lesson)}
        >
          <Sparkles size={15} /> Продолжить: {nextLessonPair.lesson.title}
        </button>
      </div>

      {/* Ровно 4 чистые вкладки */}
      <div className="segmented" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
        <button type="button" className={`segmented-btn ${tab === 'path' ? 'active' : ''}`} onClick={() => setTab('path')}>
          Путь
        </button>
        <button type="button" className={`segmented-btn ${tab === 'vocab' ? 'active' : ''}`} onClick={() => setTab('vocab')}>
          Словарь ({vocab.length})
        </button>
        <button type="button" className={`segmented-btn ${tab === 'practice' ? 'active' : ''}`} onClick={() => setTab('practice')}>
          Практика
        </button>
        <button type="button" className={`segmented-btn ${tab === 'grammar' ? 'active' : ''}`} onClick={() => setTab('grammar')}>
          Грамматика
        </button>
      </div>

      {/* 1. ПУТЬ */}
      {tab === 'path' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {worldMethod[meta.id] && <details className="card-subtle"><summary style={{cursor: 'pointer',fontWeight: 700}}>О маршруте и методике</summary>
            <p>{worldMethod[meta.id].scope}</p>
            <p>На каждой ступени: базовый урок, два ситуационных урока, чтение, диалог и письмо. В «Практике» можно выбрать любой уровень. Это авторский тренажёр, не сертификационная программа.</p>
            <ul>{worldMethod[meta.id].links.map(([label,url])=><li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}</ul>
          </details>}
          {units.map((u, uIdx) => {
            const unlocked = uIdx <= progress.unlockedUnitIndex;
            return (
              <section key={u.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  className="card-subtle"
                  style={{
                    background: u.softBg,
                    borderColor: u.border,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="badge mono" style={{ background: u.color, color: '#fff', borderColor: 'transparent' }}>{u.level}</span>
                      <strong style={{ fontSize: 16 }}>{u.title}</strong>
                      {!unlocked && <Lock size={13} color="var(--text-muted)" />}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{u.subtitle}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {!unlocked && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => updateProg((p) => ({ ...p, unlockedUnitIndex: Math.max(p.unlockedUnitIndex, uIdx) }))}
                      >
                        Открыть
                      </button>
                    )}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setGrammarModalUnit(u)}>
                      <BookOpen size={14} /> Правила
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 10 }}>
                  {u.lessons.map((l) => {
                    const doneScore = progress.completedLessons[l.id];
                    const isDone = doneScore !== undefined;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => startLesson(u, l)}
                        className="card card-interactive"
                        style={{
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          opacity: unlocked ? 1 : 0.55,
                          borderColor: isDone ? 'var(--success-border)' : undefined,
                        }}
                      >
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: '50%',
                            background: isDone ? 'var(--success)' : unlocked ? u.color : 'var(--surface-subtle)',
                            color: '#fff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {isDone ? <Check size={18} /> : <Star size={16} />}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 14.5 }}>{l.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{l.desc}</div>
                        </div>
                        <span className="badge mono" style={{ fontSize: 11 }}>{isDone ? `${doneScore}%` : `+${l.xp}`}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* 2. СЛОВАРЬ (с родом/артиклями и пиньинем/ключами/счётными словами) */}
      {tab === 'vocab' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input"
                style={{ width: 220, height: 38 }}
                value={vocabQuery}
                onChange={(e) => { setVocabQuery(e.target.value); setCardIdx(0); setCardFlipped(false); }}
                placeholder="Слово, перевод или тема…"
              />
              <select
                className="input"
                style={{ width: 'auto', minWidth: 120, height: 38 }}
                value={vocabLevel}
                onChange={(e) => { setVocabLevel(e.target.value); setCardIdx(0); setCardFlipped(false); }}
              >
                <option value="ALL">Все уровни</option>
                {meta.levels.map((lv) => (
                  <option key={lv} value={lv}>{lv}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn btn-secondary btn-sm" disabled={!dueCards.length} title={'Во всём словаре к повтору: ' + srsSummary.due}
                onClick={() => {setDueOnly(true); setVocabMode('cards'); setCardFlipped(false); setCardIdx(0);}}>Повторить по сроку ({dueCards.length})</button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { setVocabMode((m) => (m === 'list' ? 'cards' : 'list')); setDueOnly(false); setCardIdx(0); setCardFlipped(false); }}
              >
                {vocabMode === 'list' ? 'Карточки SM-2' : 'Список'}
              </button>
            </div>
          </div>

          {vocabMode === 'cards' && !cardQueue.length ? <div role="status" className="card-subtle">{dueOnly ? 'Повторение завершено: в выбранной группе больше нет карточек на сегодня.' : 'С таким запросом ничего не найдено.'}</div> : vocabMode === 'cards' && cardQueue.length > 0 ? (() => {
            const w = cardQueue[cardIdx % cardQueue.length];
            const gInfo = w.gender ? GENDER_COLORS[w.gender] : null;
            return (
              <div className="card" style={{ maxWidth: 480, margin: '0 auto', width: '100%', textAlign: 'center', padding: '28px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span className="badge mono">{w.level}</span>
                  <span>{dueOnly ? 'Осталось: ' + cardQueue.length : ((cardIdx % cardQueue.length) + 1) + ' / ' + cardQueue.length}</span>
                </div>
                <div style={{ fontSize: 32, fontWeight: 800 }}>
                  {w.article && (
                    <span style={{ color: gInfo?.color ?? meta.accentColor, fontWeight: 700, fontSize: 22, marginRight: 6 }}>
                      {w.article}
                    </span>
                  )}
                  {w.word}
                </div>
                {progress.showReading && w.reading && (
                  <div className="mono" style={{ fontSize: 15, color: 'var(--text-muted)' }}>{w.reading}</div>
                )}
                <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'center' }} onClick={() => speakLangText(w.word, progress.accentCode, 0.9)}>
                  <Volume2 size={15} /> Произнести
                </button>
                {!cardFlipped ? (
                  <button type="button" className="btn btn-primary" style={{ background: meta.accentColor, borderColor: meta.accentColor }} onClick={() => setCardFlipped(true)}>
                    Показать перевод
                  </button>
                ) : (
                  <>
                    <div style={{ fontSize: 20, fontWeight: 700, color: meta.accentColor }}>{w.ru}</div>
                    <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{w.example}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{w.exampleRu}</div>
                    {(w.measureWord || w.radical) && (
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                        {w.measureWord && <span className="badge">Счётное: {w.measureWord}</span>}
                        {w.radical && <span className="badge">Ключ: {w.radical}</span>}
                      </div>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 6 }}>
                      {([['Снова', 1], ['Трудно', 2], ['Хорошо', 3], ['Легко', 4]] as const).map(([lbl, q]) => (
                        <button
                          key={lbl}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setSrsMap(gradeWorldWord(meta.id, w.id, q));
                            setCardFlipped(false);
                            setCardIdx((i) => dueOnly ? 0 : (i + 1) % cardQueue.length);
                          }}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })() : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 10 }}>
              {filteredVocab.map((w) => {
                const gInfo = w.gender ? GENDER_COLORS[w.gender] : null;
                return (
                  <div key={w.id} className="card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>
                        {w.article && (
                          <span style={{ color: gInfo?.color ?? meta.accentColor, marginRight: 5 }}>{w.article}</span>
                        )}
                        {w.word}
                      </div>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ padding: 4 }} onClick={() => speakLangText(w.word, progress.accentCode, 0.92)} aria-label="Слушать">
                        <Volume2 size={14} />
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
                      <span className="badge mono" style={{ fontSize: 10 }}>{w.level}</span>{w.topic && <span>{w.topic}</span>}
                      {progress.showReading && w.reading && <span className="mono" style={{ color: 'var(--text-muted)' }}>{w.reading}</span>}
                      {gInfo && <span style={{ color: gInfo.color, fontWeight: 600 }}>{gInfo.label}</span>}
                      {w.measureWord && <span style={{ color: 'var(--text-muted)' }}>сч. {w.measureWord}</span>}
                      {w.radical && <span style={{ color: 'var(--text-muted)' }}>ключ {w.radical}</span>}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: meta.accentColor }}>{w.ru}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{w.example}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. ПРАКТИКА (спец-тренажёр + чтение + диалоги + письмо) */}
      {tab === 'practice' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {specialDrill && specialDrill.length > 0 && (
              <button type="button" className={`btn btn-sm ${practiceTab === 'drill' ? 'btn-primary' : 'btn-secondary'}`} style={practiceTab === 'drill' ? { background: meta.accentColor, borderColor: meta.accentColor } : undefined} onClick={() => setPracticeTab('drill')}>
                {meta.specialDrillTitle ?? 'Тренажёр'}
              </button>
            )}
            <button type="button" className={`btn btn-sm ${practiceTab === 'reading' ? 'btn-primary' : 'btn-secondary'}`} style={practiceTab === 'reading' ? { background: meta.accentColor, borderColor: meta.accentColor } : undefined} onClick={() => setPracticeTab('reading')}>
              Чтение ({levelReadings.length})
            </button>
            <button type="button" className={`btn btn-sm ${practiceTab === 'dialogues' ? 'btn-primary' : 'btn-secondary'}`} style={practiceTab === 'dialogues' ? { background: meta.accentColor, borderColor: meta.accentColor } : undefined} onClick={() => setPracticeTab('dialogues')}>
              Диалоги ({levelDialogues.length})
            </button>
            <button type="button" className={`btn btn-sm ${practiceTab === 'writing' ? 'btn-primary' : 'btn-secondary'}`} style={practiceTab === 'writing' ? { background: meta.accentColor, borderColor: meta.accentColor } : undefined} onClick={() => setPracticeTab('writing')}>
              Письмо ({levelWritings.length})
            </button>
          </div>

          {practiceTab !== 'drill' && <label>Уровень практики{' '}
            <select className="input" style={{width: 'auto'}} value={practiceLevel} onChange={e => setPracticeLevel(e.target.value)}>
              <option value="ALL">Все уровни</option>
              {meta.levels.map(lv => <option key={lv}>{lv}</option>)}
            </select>
          </label>}
          {practiceTab === 'drill' && specialDrill && (
            <LanguageSpecialDrill
              title={meta.specialDrillTitle ?? 'Специальный тренажёр'}
              description={meta.specialDrillDesc ?? ''}
              items={specialDrill}
              accentCode={progress.accentCode}
              accentColor={meta.accentColor}
              showReading={progress.showReading}
            />
          )}

          {practiceTab === 'reading' && (
            <LanguageReadingLab
              key={practiceLevel}
              passages={levelReadings}
              accentCode={progress.accentCode}
              showReading={progress.showReading}
              completedIds={progress.completedReadings}
              accentColor={meta.accentColor}
              onComplete={(id) =>
                updateProg((p) => ({
                  ...p,
                  completedReadings: p.completedReadings.includes(id) ? p.completedReadings : [...p.completedReadings, id],
                  dailyXp: p.dailyXp + 20,
                  xp: p.xp + 20,
                  ...bumpWorldStreak(p),
                }))
              }
            />
          )}

          {practiceTab === 'writing' && (
            <LanguageWritingLab
              key={practiceLevel}
              prompts={levelWritings}
              accentCode={progress.accentCode}
              completedIds={progress.completedWritings}
              accentColor={meta.accentColor}
              onComplete={(id) =>
                updateProg((p) => ({
                  ...p,
                  completedWritings: p.completedWritings.includes(id) ? p.completedWritings : [...p.completedWritings, id],
                  dailyXp: p.dailyXp + 25,
                  xp: p.xp + 25,
                  ...bumpWorldStreak(p),
                }))
              }
            />
          )}

          {practiceTab === 'dialogues' && activeDlg && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <span className="badge mono" style={{ background: meta.accentColor, color: '#fff', borderColor: 'transparent', marginRight: 6 }}>{activeDlg.level}</span>
                  <strong>{activeDlg.title}</strong>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {levelDialogues.length > 1 && levelDialogues.map((d) => (
                    <button key={d.id} type="button" style={{maxWidth:'100%',whiteSpace:'normal',height:'auto'}} className={`btn btn-sm ${d.id === activeDlg.id ? 'btn-ink' : 'btn-secondary'}`} onClick={() => setActiveDlgId(d.id)}>
                      {d.level} · {d.title}
                    </button>
                  ))}
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHideDlgText((v) => !v)}>
                    {hideDlgText ? 'Показать текст' : 'Скрыть текст'}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHideDlgRu((v) => !v)}>
                    {hideDlgRu ? 'Показать перевод' : 'Скрыть перевод'}
                  </button>
                </div>
              </div>
              <p style={{margin: 0}}>{activeDlg.situation}</p>
              {activeDlg.lines.map((ln, i) => (
                <div key={i} className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: meta.accentColor }}>{ln.name}</div>
                    {!hideDlgText && <div style={{ fontSize: 15.5, fontWeight: 600 }}>{ln.text}</div>}
                    {!hideDlgText && progress.showReading && ln.reading && (
                      <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{ln.reading}</div>
                    )}
                    {!hideDlgRu && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{ln.ru}</div>}
                  </div>
                  <button type="button" aria-label={'Озвучить: ' + ln.text} className="btn btn-ghost btn-sm" onClick={() => speakLangText(ln.text, progress.accentCode, 0.9)}>
                    <Volume2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. ГРАММАТИКА */}
      {tab === 'grammar' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {units.map((u) => (
            <div key={u.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge mono" style={{ background: u.color, color: '#fff', borderColor: 'transparent' }}>{u.level}</span>
                <strong style={{ fontSize: 16 }}>{u.title}</strong>
              </div>
              {u.grammarGuide.map((rule) => (
                <div key={rule.title} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{rule.title}</div>
                  {rule.formula && (
                    <code className="mono" style={{ fontSize: 12.5, padding: '6px 10px', borderRadius: 8, background: 'var(--surface-subtle)' }}>
                      {rule.formula}
                    </code>
                  )}
                  <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{rule.explanation}</div>
                  {rule.examples.map((ex, ei) => (
                    <div key={ei} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                      <div>
                        <strong>{ex.target}</strong>
                        {progress.showReading && ex.reading && <span className="mono" style={{ color: 'var(--text-muted)', marginLeft: 6 }}>{ex.reading}</span>}
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{ex.ru}</div>
                      </div>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => speakLangText(ex.target, progress.accentCode, 0.9)}>
                        <Volume2 size={14} />
                      </button>
                    </div>
                  ))}
                  {rule.commonMistake && (
                    <div style={{ fontSize: 12.5, padding: '8px 10px', borderRadius: 8, background: 'var(--warning-soft)', border: '1px solid var(--warning-border)' }}>
                      <strong>Частая ошибка:</strong> <s>{rule.commonMistake.wrong}</s> → <strong>{rule.commonMistake.right}</strong>. {rule.commonMistake.why}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Модальное окно грамматики уровня */}
      {grammarModalUnit && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1200 }}
          onClick={() => setGrammarModalUnit(null)}
        >
          <div className="card" style={{ maxWidth: 560, width: '100%', maxHeight: '85vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{grammarModalUnit.level} • {grammarModalUnit.title}</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setGrammarModalUnit(null)}><X size={16} /></button>
            </div>
            {grammarModalUnit.grammarGuide.map((rule) => (
              <div key={rule.title} className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong>{rule.title}</strong>
                {rule.formula && <code className="mono" style={{ fontSize: 12 }}>{rule.formula}</code>}
                <span style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{rule.explanation}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Модальное окно теста уровня */}
      {showPlacement && placement.length > 0 && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1200 }}
          onClick={() => setShowPlacement(false)}
        >
          <div className="card" style={{ maxWidth: 520, width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Тест уровня • {meta.name}</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPlacement(false)}><X size={16} /></button>
            </div>
            {!plDone ? (() => {
              const q = placement[plIdx];
              return (
                <>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Вопрос {plIdx + 1} из {placement.length} ({q.level})</div>
                  <div style={{ fontWeight: 700, fontSize: 15.5 }}>{q.prompt}</div>
                  {q.sentence && <div className="card-subtle mono">{q.sentence}</div>}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {q.options.map((opt, oi) => (
                      <button
                        key={oi}
                        type="button"
                        className="btn btn-secondary"
                        style={{
                          justifyContent: 'flex-start',
                          borderColor: plAnswers[q.id] === oi ? meta.accentColor : undefined,
                          background: plAnswers[q.id] === oi ? meta.softBg : undefined,
                        }}
                        onClick={() => setPlAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={plAnswers[q.id] === undefined}
                      onClick={() => {
                        if (plIdx + 1 < placement.length) setPlIdx((i) => i + 1);
                        else setPlDone(true);
                      }}
                    >
                      {plIdx + 1 < placement.length ? 'Далее' : 'Результат'}
                    </button>
                  </div>
                </>
              );
            })() : (() => {
              const score = placement.reduce((s, q) => s + (plAnswers[q.id] === q.correctIndex ? 1 : 0), 0);
              const idx = Math.min(units.length - 1, Math.floor((score / placement.length) * units.length));
              const lvl = units[idx].level;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center', alignItems: 'center' }}>
                  <div className="badge badge-accent mono">Рекомендуемый старт: {lvl}</div>
                  <p style={{margin: 0}}>Это краткая навигация по курсу, а не официальная оценка уровня.</p>
                  <h3 style={{ margin: 0 }}>Верных ответов: {score} / {placement.length}</h3>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => { setPlIdx(0); setPlAnswers({}); setPlDone(false); }}
                    >
                      <RotateCcw size={13} /> Заново
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ background: meta.accentColor, borderColor: meta.accentColor }}
                      onClick={() => {
                        updateProg((p) => ({ ...p, unlockedUnitIndex: Math.max(p.unlockedUnitIndex, idx), placementLevel: lvl }));
                        setShowPlacement(false);
                        onToast?.(`Открыты уровни до ${lvl}`);
                      }}
                    >
                      Применить уровень {lvl}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
