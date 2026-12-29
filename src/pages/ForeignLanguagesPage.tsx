import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Flame,
  Globe,
  Heart,
  HelpCircle,
  Lock,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  ALL_ENGLISH_VOCAB,
  CEFR_ORDER,
  ENGLISH_UNITS,
  PLACEMENT_TEST_QUESTIONS,
  TOTAL_ENGLISH_LESSONS,
  evaluatePlacementLevel,
  loadEnglishProgress,
  normalizeEnglishAnswer,
  saveEnglishProgress,
  speakEnglish,
  type CefrLevel,
  type EnglishExercise,
  type EnglishGrammarRule,
  type EnglishLesson,
  type EnglishProgressState,
  type EnglishUnit,
  type MatchPairsExercise,
} from '../data/englishCourseData';
import { saveLastLearningSpot } from '../services/resumeTracker';

type InnerTab = 'path' | 'grammar' | 'vocab' | 'placement';

interface ForeignLanguagesPageProps {
  onLessonSolved: (lessonId: string, xp: number) => void;
  onToast?: (msg: string) => void;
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

export function ForeignLanguagesPage({
  onLessonSolved,
  onToast,
}: ForeignLanguagesPageProps) {
  const [selectedLang, setSelectedLang] = useState<'en' | null>(null);
  const [innerTab, setInnerTab] = useState<InnerTab>('path');
  const [progress, setProgress] = useState<EnglishProgressState>(() =>
    loadEnglishProgress(),
  );

  // Грамматический справочник (фильтр + модалка прямо из пути обучения)
  const [guideModalUnit, setGuideModalUnit] = useState<EnglishUnit | null>(null);
  const [grammarFilter, setGrammarFilter] = useState<CefrLevel | 'ALL'>('ALL');
  const [grammarQuery, setGrammarQuery] = useState('');

  // Словарь и карточки
  const [vocabFilter, setVocabFilter] = useState<CefrLevel | 'ALL'>('ALL');
  const [vocabQuery, setVocabQuery] = useState('');
  const [vocabOnlyUnlearned, setVocabOnlyUnlearned] = useState(false);
  const [flashcardMode, setFlashcardMode] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Активный урок
  const [activeSession, setActiveSession] = useState<{
    unit: EnglishUnit;
    lesson: EnglishLesson;
    queue: Array<{ ex: EnglishExercise; isRetry: boolean }>;
    initialTotal: number;
    firstTryCorrect: number;
    firstTryAnswered: number;
    finished: boolean;
    earnedXp: number;
  } | null>(null);

  // Состояние текущего упражнения
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<string[]>([]);
  const [selectedEnPair, setSelectedEnPair] = useState<string | null>(null);
  const [wrongPairKey, setWrongPairKey] = useState<string | null>(null);
  const [audioFallbackShown, setAudioFallbackShown] = useState(false);
  const [audioWarned, setAudioWarned] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    correctText: string;
    explanation: string;
  } | null>(null);

  // Тест уровня
  const [plIndex, setPlIndex] = useState(0);
  const [plAnswers, setPlAnswers] = useState<Record<string, number>>({});
  const [plResult, setPlResult] = useState<{ cefr: CefrLevel; unitIndex: number; score: number } | null>(null);

  function updateProgress(updater: (prev: EnglishProgressState) => EnglishProgressState) {
    setProgress((prev) => {
      const next = updater(prev);
      saveEnglishProgress(next);
      return next;
    });
  }

  function playText(text: string, rate = 1) {
    const ok = speakEnglish(text, rate, progress.accent);
    if (!ok) {
      setAudioWarned(true);
      onToast?.('Браузер не поддерживает озвучку — включён текстовый режим');
    }
  }

  function resetExerciseUi() {
    setSelectedChoice(null);
    setTypedAnswer('');
    setShowHint(false);
    setPickedIndices([]);
    setMatchedPairs([]);
    setSelectedEnPair(null);
    setWrongPairKey(null);
    setAudioFallbackShown(false);
    setFeedback(null);
  }

  function startLesson(unit: EnglishUnit, lesson: EnglishLesson) {
    saveLastLearningSpot({
      route: 'learning',
      learningSection: 'languages',
      label: 'Английский язык',
      subtitle: `${unit.cefr}: ${lesson.title}`,
    });
    resetExerciseUi();
    setActiveSession({
      unit,
      lesson,
      queue: lesson.exercises.map((ex) => ({ ex, isRetry: false })),
      initialTotal: lesson.exercises.length,
      firstTryCorrect: 0,
      firstTryAnswered: 0,
      finished: false,
      earnedXp: 0,
    });
  }

  function toggleLearnedWord(wordId: string) {
    updateProgress((prev) => {
      const set = new Set(prev.learnedWordIds);
      if (set.has(wordId)) set.delete(wordId);
      else set.add(wordId);
      return { ...prev, learnedWordIds: Array.from(set) };
    });
  }

  function finishLessonSession(session: NonNullable<typeof activeSession>) {
    const accuracy =
      session.initialTotal > 0
        ? Math.round((session.firstTryCorrect / session.initialTotal) * 100)
        : 100;
    const isFirstComplete = progress.completedLessons[session.lesson.id] === undefined;
    const xpGain = isFirstComplete ? session.lesson.xp : Math.max(5, Math.round(session.lesson.xp * 0.4));

    const unitIdx = ENGLISH_UNITS.findIndex((u) => u.id === session.unit.id);
    const allInUnitDone = session.unit.lessons.every(
      (l) => l.id === session.lesson.id || progress.completedLessons[l.id] !== undefined,
    );

    updateProgress((prev) => ({
      ...prev,
      xp: prev.xp + xpGain,
      dailyXp: prev.dailyXp + xpGain,
      completedLessons: {
        ...prev.completedLessons,
        [session.lesson.id]: Math.max(prev.completedLessons[session.lesson.id] ?? 0, accuracy),
      },
      unlockedUnitIndex:
        allInUnitDone && unitIdx >= 0
          ? Math.min(ENGLISH_UNITS.length - 1, Math.max(prev.unlockedUnitIndex, unitIdx + 1))
          : prev.unlockedUnitIndex,
    }));

    onLessonSolved(session.lesson.id, xpGain);
    setActiveSession({ ...session, finished: true, earnedXp: xpGain });
  }

  function currentExercise(): { ex: EnglishExercise; isRetry: boolean } | null {
    if (!activeSession || activeSession.finished || activeSession.queue.length === 0) return null;
    return activeSession.queue[0];
  }

  const completedCount = Object.keys(progress.completedLessons).length;
  const overallPct = Math.round((completedCount / TOTAL_ENGLISH_LESSONS) * 100);
  const currentLevelIdx = Math.min(ENGLISH_UNITS.length - 1, Math.max(0, progress.unlockedUnitIndex));
  const currentLevelLabel = ENGLISH_UNITS[currentLevelIdx]?.cefr ?? 'A0';

  // Подготовка фильтрованного словаря
  const filteredVocab = useMemo(() => {
    const q = vocabQuery.trim().toLowerCase();
    return ALL_ENGLISH_VOCAB.filter((item) => {
      if (vocabFilter !== 'ALL' && item.cefr !== vocabFilter) return false;
      if (vocabOnlyUnlearned && progress.learnedWordIds.includes(item.id)) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.translation.toLowerCase().includes(q) ||
        item.example.toLowerCase().includes(q)
      );
    });
  }, [vocabFilter, vocabQuery, vocabOnlyUnlearned, progress.learnedWordIds]);

  const filteredGrammarUnits = useMemo(() => {
    const q = grammarQuery.trim().toLowerCase();
    return ENGLISH_UNITS.filter((u) => grammarFilter === 'ALL' || u.cefr === grammarFilter)
      .map((u) => ({
        unit: u,
        rules: u.grammarGuide.filter(
          (r) =>
            !q ||
            r.title.toLowerCase().includes(q) ||
            r.explanation.toLowerCase().includes(q) ||
            (r.formula ?? '').toLowerCase().includes(q),
        ),
      }))
      .filter((entry) => entry.rules.length > 0);
  }, [grammarFilter, grammarQuery]);

  // ========== 1. Экран выбора языка ==========
  if (!selectedLang) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">Языки</h1>
            <p className="page-subtitle">
              Интерактивное изучение иностранных языков короткими уроками, с живой озвучкой,
              справочником грамматики и словарём по уровням CEFR.
            </p>
          </div>
        </div>

        <div className="grid-2" style={{ gap: 16 }}>
          <button
            type="button"
            className="card card-interactive"
            onClick={() => {
              setSelectedLang('en');
              saveLastLearningSpot({
                route: 'learning',
                learningSection: 'languages',
                label: 'Английский язык',
                subtitle: `Уровень ${currentLevelLabel} • ${completedCount}/${TOTAL_ENGLISH_LESSONS} уроков`,
              });
            }}
            style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent-border)',
                  color: 'var(--accent)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: 16,
                }}
              >
                EN
              </div>
              <span className="badge badge-accent mono">A0 → C2</span>
            </div>

            <div>
              <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Английский язык</div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Полный маршрут с нуля до свободного владения: {ENGLISH_UNITS.length} ступеней CEFR,{' '}
                {TOTAL_ENGLISH_LESSONS} интерактивных уроков, {ALL_ENGLISH_VOCAB.length} ключевых
                слов и конструкций, тест уровня и разбор грамматики.
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                <span>Пройдено: {completedCount}/{TOTAL_ENGLISH_LESSONS} уроков</span>
                <span className="mono">{overallPct}% • {progress.xp} XP</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${overallPct}%` }} />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>
              <span>Открыть курс (уровень {currentLevelLabel})</span>
              <ChevronRight size={16} />
            </div>
          </button>

          <div
            className="card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'flex-start',
              gap: 10,
              borderStyle: 'dashed',
              opacity: 0.78,
            }}
          >
            <div className="icon-box">
              <Globe size={20} />
            </div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>Другие языки — скоро</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Платформа спроектирована для добавления новых языковых курсов (немецкий, испанский,
              китайский, французский) в едином формате.
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ========== 2. Полноэкранный плеер урока ==========
  if (activeSession) {
    if (activeSession.finished) {
      const acc =
        activeSession.initialTotal > 0
          ? Math.round((activeSession.firstTryCorrect / activeSession.initialTotal) * 100)
          : 100;
      return (
        <div style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
          <div className="card" style={{ padding: '40px 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: '50%',
                background: 'var(--success-soft)',
                border: '2px solid var(--success-border)',
                color: 'var(--success)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Award size={34} />
            </div>
            <div>
              <span className="badge badge-accent mono" style={{ marginBottom: 8 }}>
                {activeSession.unit.cefr} • Урок завершён
              </span>
              <h2 style={{ margin: '6px 0 4px', fontSize: 24 }}>{activeSession.lesson.title}</h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
                Все упражнения пройдены, включая повтор ошибок.
              </p>
            </div>

            <div className="grid-2" style={{ width: '100%', gap: 12 }}>
              <div className="card-subtle">
                <div className="stat-value" style={{ color: 'var(--accent)' }}>+{activeSession.earnedXp} XP</div>
                <div className="stat-label">Начислено опыта</div>
              </div>
              <div className="card-subtle">
                <div className="stat-value" style={{ color: acc >= 80 ? 'var(--success)' : 'var(--warning)' }}>
                  {acc}%
                </div>
                <div className="stat-label">С первой попытки</div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg"
              style={{ width: '100%' }}
              onClick={() => {
                setActiveSession(null);
                resetExerciseUi();
              }}
            >
              К пути обучения
            </button>
          </div>
        </div>
      );
    }

    const current = currentExercise();
    if (!current) return null;
    const { ex, isRetry } = current;
    const doneSteps = activeSession.initialTotal - activeSession.queue.filter((q) => !q.isRetry).length;
    const progressPct = Math.max(4, Math.min(100, Math.round((doneSteps / activeSession.initialTotal) * 100)));

    function submitResult(ok: boolean, correctText: string) {
      if (feedback) return;
      if (!ok) {
        updateProgress((prev) => ({
          ...prev,
          hearts: Math.max(0, prev.hearts - 1),
        }));
      }
      setFeedback({ ok, correctText, explanation: ex.explanation });
    }

    function checkCurrentExercise() {
      if (ex.type === 'multiple_choice' || ex.type === 'listen') {
        if (selectedChoice === null) return;
        submitResult(selectedChoice === ex.correctIndex, ex.options[ex.correctIndex]);
        return;
      }

      if (ex.type === 'fill_blank') {
        const userNorm = normalizeEnglishAnswer(typedAnswer);
        if (!userNorm) return;
        const accepted = [ex.answer, ...(ex.accept ?? [])].map(normalizeEnglishAnswer);
        submitResult(accepted.includes(userNorm), ex.answer);
        return;
      }

      if (ex.type === 'translate_pick' || ex.type === 'word_order') {
        if (pickedIndices.length === 0) return;
        const bank = deterministicShuffle(
          [...ex.answerTokens, ...(ex.distractors ?? [])],
          ex.id,
        );
        const assembled = pickedIndices.map((idx) => bank[idx]).join(' ');
        const userNorm = normalizeEnglishAnswer(assembled);
        const expected = ex.answerTokens.join(' ');
        const accepted = [expected, ...('accept' in ex && ex.accept ? ex.accept : [])].map(
          normalizeEnglishAnswer,
        );
        submitResult(accepted.includes(userNorm), expected);
        return;
      }

      if (ex.type === 'match_pairs') {
        if (matchedPairs.length === ex.pairs.length) {
          submitResult(true, 'Все пары сопоставлены верно');
        }
      }
    }

    function goNextExercise() {
      if (!activeSession || !feedback) return;
      const [, ...rest] = activeSession.queue;
      const nextQueue = feedback.ok ? rest : [...rest, { ex, isRetry: true }];
      const nextSession = {
        ...activeSession,
        queue: nextQueue,
        firstTryAnswered: isRetry ? activeSession.firstTryAnswered : activeSession.firstTryAnswered + 1,
        firstTryCorrect:
          !isRetry && feedback.ok ? activeSession.firstTryCorrect + 1 : activeSession.firstTryCorrect,
      };
      resetExerciseUi();
      if (nextQueue.length === 0) {
        finishLessonSession(nextSession);
      } else {
        setActiveSession(nextSession);
      }
    }

    const canCheck = (() => {
      if (feedback) return false;
      if (ex.type === 'multiple_choice' || ex.type === 'listen') return selectedChoice !== null;
      if (ex.type === 'fill_blank') return typedAnswer.trim().length > 0;
      if (ex.type === 'translate_pick' || ex.type === 'word_order') return pickedIndices.length > 0;
      if (ex.type === 'match_pairs') return matchedPairs.length === ex.pairs.length;
      return false;
    })();

    const chipBank =
      ex.type === 'translate_pick' || ex.type === 'word_order'
        ? deterministicShuffle([...ex.answerTokens, ...(ex.distractors ?? [])], ex.id)
        : [];

    const rightColumn =
      ex.type === 'match_pairs'
        ? deterministicShuffle(ex.pairs.map((p) => p.ru), `${ex.id}_ru`)
        : [];

    function handlePairClick(side: 'en' | 'ru', value: string) {
      if (ex.type !== 'match_pairs' || feedback) return;
      const matchEx = ex as MatchPairsExercise;
      if (side === 'en') {
        if (matchedPairs.includes(value)) return;
        playText(value);
        setSelectedEnPair(value);
        setWrongPairKey(null);
      } else {
        const pairForRu = matchEx.pairs.find((p) => p.ru === value);
        if (!pairForRu || matchedPairs.includes(pairForRu.en)) return;
        if (!selectedEnPair) return;
        if (pairForRu.en === selectedEnPair) {
          const updated = [...matchedPairs, selectedEnPair];
          setMatchedPairs(updated);
          setSelectedEnPair(null);
          setWrongPairKey(null);
          if (updated.length === matchEx.pairs.length) {
            setFeedback({
              ok: true,
              correctText: 'Отличное совпадение всех пар!',
              explanation: matchEx.explanation,
            });
          }
        } else {
          setWrongPairKey(value);
          window.setTimeout(() => setWrongPairKey(null), 500);
          setSelectedEnPair(null);
        }
      }
    }

    return (
      <div style={{ maxWidth: 700, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Верхняя полоса урока */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setActiveSession(null);
              resetExerciseUi();
            }}
            aria-label="Выйти из урока"
          >
            <X size={20} />
          </button>
          <div className="progress-track" style={{ flex: 1, height: 10 }}>
            <div
              className="progress-fill"
              style={{ width: `${progressPct}%`, background: activeSession.unit.color }}
            />
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm tabular"
            onClick={() => {
              if (progress.hearts < 5) {
                updateProgress((prev) => ({ ...prev, hearts: 5 }));
                onToast?.('Сердечки восстановлены бесплатно!');
              }
            }}
            title="Нажмите, чтобы бесплатно восстановить попытки"
            style={{ color: progress.hearts > 0 ? 'var(--danger)' : 'var(--text-muted)', gap: 4 }}
          >
            <Heart size={16} fill={progress.hearts > 0 ? 'currentColor' : 'none'} />
            {progress.hearts}
          </button>
        </div>

        {/* Карточка упражнения */}
        <div className="card" style={{ padding: '26px 24px', minHeight: 310, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge mono" style={{ background: activeSession.unit.softBg, borderColor: activeSession.unit.border, color: activeSession.unit.color }}>
              {activeSession.unit.cefr} • {activeSession.lesson.title}
            </span>
            {isRetry && <span className="badge badge-warning">Работа над ошибкой</span>}
          </div>

          <h2 style={{ margin: 0, fontSize: 20, lineHeight: 1.35 }}>{ex.prompt}</h2>

          {/* MULTIPLE CHOICE */}
          {ex.type === 'multiple_choice' && (
            <>
              {ex.sentence && (
                <div className="card-subtle" style={{ fontSize: 17, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span>{ex.sentence}</span>
                  {ex.audioText && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => playText(ex.audioText!)}>
                      <Volume2 size={15} />
                    </button>
                  )}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {ex.options.map((opt, idx) => {
                  const chosen = selectedChoice === idx;
                  const isCorrectOpt = feedback && idx === ex.correctIndex;
                  const isWrongChosen = feedback && chosen && !feedback.ok;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => setSelectedChoice(idx)}
                      style={{
                        textAlign: 'left',
                        padding: '13px 16px',
                        borderRadius: 'var(--radius-md)',
                        border: isCorrectOpt
                          ? '2px solid var(--success)'
                          : isWrongChosen
                            ? '2px solid var(--danger)'
                            : chosen
                              ? `2px solid ${activeSession.unit.color}`
                              : '1px solid var(--border)',
                        background: isCorrectOpt
                          ? 'var(--success-soft)'
                          : isWrongChosen
                            ? 'var(--danger-soft)'
                            : chosen
                              ? activeSession.unit.softBg
                              : 'var(--surface)',
                        cursor: feedback ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        fontSize: 15,
                        fontWeight: chosen ? 600 : 500,
                      }}
                    >
                      <span className="badge mono" style={{ fontSize: 11 }}>{idx + 1}</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* LISTEN */}
          {ex.type === 'listen' && (
            <>
              <div className="card-subtle" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '18px 20px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => playText(ex.audioText, 1)}
                >
                  <Volume2 size={18} /> Слушать
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => playText(ex.audioText, 0.7)}
                >
                  Медленно 0.7×
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAudioFallbackShown((s) => !s)}
                >
                  <HelpCircle size={14} /> {audioFallbackShown || audioWarned ? 'Скрыть текст' : 'Не могу слушать'}
                </button>
                {(audioFallbackShown || audioWarned) && (
                  <div style={{ width: '100%', fontSize: 15, fontWeight: 600, marginTop: 4 }}>
                    {ex.audioText}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {ex.options.map((opt, idx) => {
                  const chosen = selectedChoice === idx;
                  const isCorrectOpt = feedback && idx === ex.correctIndex;
                  const isWrongChosen = feedback && chosen && !feedback.ok;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => setSelectedChoice(idx)}
                      style={{
                        textAlign: 'left',
                        padding: '13px 16px',
                        borderRadius: 'var(--radius-md)',
                        border: isCorrectOpt
                          ? '2px solid var(--success)'
                          : isWrongChosen
                            ? '2px solid var(--danger)'
                            : chosen
                              ? `2px solid ${activeSession.unit.color}`
                              : '1px solid var(--border)',
                        background: isCorrectOpt
                          ? 'var(--success-soft)'
                          : isWrongChosen
                            ? 'var(--danger-soft)'
                            : chosen
                              ? activeSession.unit.softBg
                              : 'var(--surface)',
                        cursor: feedback ? 'default' : 'pointer',
                        fontSize: 14.5,
                      }}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* FILL BLANK */}
          {ex.type === 'fill_blank' && (() => {
            const parts = ex.sentence.split('___');
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  Перевод: <strong>{ex.translationRu}</strong>
                </div>
                <div className="card-subtle" style={{ fontSize: 18, lineHeight: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span>{parts[0]}</span>
                  <input
                    className="input mono"
                    autoFocus
                    disabled={Boolean(feedback)}
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && typedAnswer.trim()) {
                        if (!feedback) checkCurrentExercise();
                        else goNextExercise();
                      }
                    }}
                    placeholder="ответ…"
                    style={{ width: 170, display: 'inline-block', padding: '6px 10px', fontSize: 16, fontWeight: 700 }}
                  />
                  <span>{parts[1] ?? ''}</span>
                </div>
                {ex.hint && (
                  <div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHint((h) => !h)}>
                      <HelpCircle size={14} /> {showHint ? ex.hint : 'Показать подсказку'}
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* TRANSLATE PICK / WORD ORDER */}
          {(ex.type === 'translate_pick' || ex.type === 'word_order') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card-subtle" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 16.5, fontWeight: 600 }}>
                <span>{ex.type === 'translate_pick' ? ex.sourceText : ex.translationRu}</span>
                {ex.type === 'translate_pick' && ex.audioText && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => playText(ex.audioText!)}>
                    <Volume2 size={15} />
                  </button>
                )}
              </div>

              {/* Поле сборки */}
              <div
                style={{
                  minHeight: 62,
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: '2px dashed var(--border-strong)',
                  background: 'var(--surface-hover)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  alignItems: 'center',
                }}
              >
                {pickedIndices.length === 0 ? (
                  <span style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
                    Нажимайте на слова ниже, чтобы собрать фразу…
                  </span>
                ) : (
                  pickedIndices.map((bankIdx) => (
                    <button
                      key={`pick_${bankIdx}`}
                      type="button"
                      disabled={Boolean(feedback)}
                      className="btn btn-secondary btn-sm"
                      onClick={() => setPickedIndices((prev) => prev.filter((i) => i !== bankIdx))}
                      style={{
                        background: activeSession.unit.softBg,
                        borderColor: activeSession.unit.border,
                        color: activeSession.unit.color,
                        fontWeight: 600,
                      }}
                    >
                      {chipBank[bankIdx]}
                    </button>
                  ))
                )}
              </div>

              {/* Банк слов */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {chipBank.map((token, idx) => {
                  const used = pickedIndices.includes(idx);
                  return (
                    <button
                      key={`bank_${idx}`}
                      type="button"
                      disabled={used || Boolean(feedback)}
                      className="btn btn-secondary btn-sm"
                      onClick={() => setPickedIndices((prev) => [...prev, idx])}
                      style={{
                        opacity: used ? 0.3 : 1,
                        fontWeight: 500,
                      }}
                    >
                      {token}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MATCH PAIRS */}
          {ex.type === 'match_pairs' && (
            <div className="grid-2" style={{ gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {ex.pairs.map((p) => {
                  const done = matchedPairs.includes(p.en);
                  const selected = selectedEnPair === p.en;
                  return (
                    <button
                      key={p.en}
                      type="button"
                      disabled={done}
                      onClick={() => handlePairClick('en', p.en)}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: done
                          ? '1px solid var(--success-border)'
                          : selected
                            ? `2px solid ${activeSession.unit.color}`
                            : '1px solid var(--border)',
                        background: done
                          ? 'var(--success-soft)'
                          : selected
                            ? activeSession.unit.softBg
                            : 'var(--surface)',
                        cursor: done ? 'default' : 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontWeight: 600,
                        fontSize: 14.5,
                        opacity: done ? 0.7 : 1,
                      }}
                    >
                      <span>{p.en}</span>
                      <Volume2 size={14} color="var(--text-muted)" />
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {rightColumn.map((ruVal) => {
                  const owner = ex.pairs.find((p) => p.ru === ruVal);
                  const done = owner ? matchedPairs.includes(owner.en) : false;
                  const wrong = wrongPairKey === ruVal;
                  return (
                    <button
                      key={ruVal}
                      type="button"
                      disabled={done}
                      onClick={() => handlePairClick('ru', ruVal)}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: done
                          ? '1px solid var(--success-border)'
                          : wrong
                            ? '2px solid var(--danger)'
                            : '1px solid var(--border)',
                        background: done
                          ? 'var(--success-soft)'
                          : wrong
                            ? 'var(--danger-soft)'
                            : 'var(--surface)',
                        cursor: done ? 'default' : 'pointer',
                        textAlign: 'left',
                        fontSize: 14.5,
                        opacity: done ? 0.7 : 1,
                      }}
                    >
                      {ruVal}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Нижняя панель проверки / обратной связи */}
        {feedback ? (
          <div
            className="card"
            style={{
              background: feedback.ok ? 'var(--success-soft)' : 'var(--danger-soft)',
              borderColor: feedback.ok ? 'var(--success-border)' : 'var(--danger-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 15.5, color: feedback.ok ? 'var(--success)' : 'var(--danger)', marginBottom: 4 }}>
                {feedback.ok ? <CheckCircle2 size={19} /> : <XCircle size={19} />}
                {feedback.ok ? 'Верно!' : `Правильный ответ: ${feedback.correctText}`}
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.5 }}>
                {feedback.explanation}
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={goNextExercise}>
              Далее <ChevronRight size={16} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => submitResult(false, ex.type === 'fill_blank' ? ex.answer : ex.type === 'multiple_choice' || ex.type === 'listen' ? ex.options[ex.correctIndex] : 'answerTokens' in ex ? ex.answerTokens.join(' ') : 'Повторите пары')}
            >
              Показать ответ
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canCheck}
              onClick={checkCurrentExercise}
            >
              Проверить
            </button>
          </div>
        )}
      </div>
    );
  }

  // ========== 3. Основной интерфейс курса «Английский язык» ==========
  const dailyPct = Math.min(100, Math.round((progress.dailyXp / progress.dailyGoal) * 100));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Шапка курса */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSelectedLang(null)}
          >
            <ArrowLeft size={14} /> Все языки
          </button>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Английский язык</h1>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Полная программа A0 → C2 • {completedCount}/{TOTAL_ENGLISH_LESSONS} уроков
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-accent mono" title="Текущий уровень">
            <Sparkles size={12} /> {currentLevelLabel}
          </span>
          <span className="badge badge-warning tabular" title="Опыт за сегодня">
            <Flame size={12} /> {progress.dailyXp}/{progress.dailyGoal} XP
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm mono"
            onClick={() =>
              updateProgress((prev) => ({
                ...prev,
                accent: prev.accent === 'en-US' ? 'en-GB' : 'en-US',
              }))
            }
            title="Переключить акцент озвучки"
          >
            <Volume2 size={13} /> {progress.accent === 'en-US' ? 'US' : 'UK'}
          </button>
        </div>
      </div>

      {/* Дневная цель */}
      <div className="card-subtle" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap' }}>Цель дня</span>
        <div className="progress-track" style={{ flex: 1 }}>
          <div className="progress-fill" style={{ width: `${dailyPct}%` }} />
        </div>
        <span className="badge mono">{dailyPct}%</span>
      </div>

      {/* Вкладки курса */}
      <div className="segmented" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
        <button type="button" className={`segmented-btn ${innerTab === 'path' ? 'active' : ''}`} onClick={() => setInnerTab('path')}>
          Путь обучения
        </button>
        <button type="button" className={`segmented-btn ${innerTab === 'grammar' ? 'active' : ''}`} onClick={() => setInnerTab('grammar')}>
          Справочник
        </button>
        <button type="button" className={`segmented-btn ${innerTab === 'vocab' ? 'active' : ''}`} onClick={() => setInnerTab('vocab')}>
          Словарь ({ALL_ENGLISH_VOCAB.length})
        </button>
        <button type="button" className={`segmented-btn ${innerTab === 'placement' ? 'active' : ''}`} onClick={() => setInnerTab('placement')}>
          Тест уровня
        </button>
      </div>

      {/* ВКЛАДКА: ПУТЬ ОБУЧЕНИЯ */}
      {innerTab === 'path' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          {ENGLISH_UNITS.map((unit, uIdx) => {
            const unitUnlocked = uIdx <= progress.unlockedUnitIndex;
            const unitDoneCount = unit.lessons.filter(
              (l) => progress.completedLessons[l.id] !== undefined,
            ).length;

            return (
              <section key={unit.id} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Баннер ступени CEFR */}
                <div
                  className="card"
                  style={{
                    background: unit.softBg,
                    borderColor: unit.border,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                    opacity: unitUnlocked ? 1 : 0.72,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span
                        className="badge mono"
                        style={{ background: unit.color, color: '#fff', borderColor: 'transparent' }}
                      >
                        {unit.cefr}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {unitDoneCount}/{unit.lessons.length} уроков
                      </span>
                      {!unitUnlocked && (
                        <span className="badge"><Lock size={11} /> Закрыто</span>
                      )}
                    </div>
                    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{unit.title}</h2>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                      {unit.subtitle}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {!unitUnlocked && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          updateProgress((prev) => ({
                            ...prev,
                            unlockedUnitIndex: Math.max(prev.unlockedUnitIndex, uIdx),
                          }));
                          onToast?.(`Ступень ${unit.cefr} открыта!`);
                        }}
                      >
                        Открыть досрочно
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setGuideModalUnit(unit)}
                    >
                      <BookOpen size={14} /> Грамматика
                    </button>
                  </div>
                </div>

                {/* Извилистый путь уроков */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', padding: '4px 0' }}>
                  {unit.lessons.map((lesson, lIdx) => {
                    const bestAcc = progress.completedLessons[lesson.id];
                    const isDone = bestAcc !== undefined;
                    const prevDone =
                      lIdx === 0 || progress.completedLessons[unit.lessons[lIdx - 1].id] !== undefined;
                    const canPlay = unitUnlocked && (isDone || prevDone);
                    const offsets = [0, 38, 0, -38, 0];
                    const offsetX = offsets[lIdx % offsets.length];

                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        disabled={!canPlay}
                        onClick={() => startLesson(unit, lesson)}
                        className="card"
                        style={{
                          width: '100%',
                          maxWidth: 460,
                          transform: `translateX(${offsetX}px)`,
                          padding: '14px 18px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 14,
                          textAlign: 'left',
                          cursor: canPlay ? 'pointer' : 'not-allowed',
                          opacity: canPlay ? 1 : 0.55,
                          borderColor: isDone ? 'var(--success-border)' : canPlay ? unit.border : 'var(--border)',
                          boxShadow: canPlay && !isDone ? 'var(--shadow-sm)' : undefined,
                          transition: 'transform 0.15s ease, border-color 0.15s ease',
                        }}
                      >
                        <div
                          style={{
                            width: 46,
                            height: 46,
                            borderRadius: '50%',
                            background: isDone ? 'var(--success)' : canPlay ? unit.color : 'var(--surface-subtle)',
                            color: isDone || canPlay ? '#fff' : 'var(--text-muted)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {isDone ? <Check size={22} strokeWidth={2.5} /> : canPlay ? <Star size={20} /> : <Lock size={17} />}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span>{lesson.title}</span>
                            {isDone && <span className="badge badge-success mono" style={{ fontSize: 10 }}>{bestAcc}%</span>}
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                            {lesson.desc}
                          </div>
                        </div>
                        <span className="badge mono" style={{ flexShrink: 0 }}>+{lesson.xp} XP</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* ВКЛАДКА: СПРАВОЧНИК ГРАММАТИКИ */}
      {innerTab === 'grammar' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
              <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: 11 }} />
              <input
                className="input"
                style={{ paddingLeft: 32 }}
                value={grammarQuery}
                onChange={(e) => setGrammarQuery(e.target.value)}
                placeholder="Поиск правила (Present, if, инверсия…)"
              />
            </div>
            <button type="button" className={`btn btn-sm ${grammarFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setGrammarFilter('ALL')}>
              Все
            </button>
            {CEFR_ORDER.map((lvl) => (
              <button
                key={lvl}
                type="button"
                className={`btn btn-sm mono ${grammarFilter === lvl ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setGrammarFilter(lvl)}
              >
                {lvl}
              </button>
            ))}
          </div>

          {filteredGrammarUnits.map(({ unit, rules }) => (
            <div key={unit.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge mono" style={{ background: unit.color, color: '#fff', borderColor: 'transparent' }}>
                  {unit.cefr}
                </span>
                <strong style={{ fontSize: 16 }}>{unit.title}</strong>
              </div>
              {rules.map((rule) => (
                <GrammarRuleCard key={rule.title} rule={rule} color={unit.color} onSpeak={playText} />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* ВКЛАДКА: СЛОВАРЬ И КАРТОЧКИ */}
      {innerTab === 'vocab' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', width: 220 }}>
                <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: 11 }} />
                <input
                  className="input"
                  style={{ paddingLeft: 32 }}
                  value={vocabQuery}
                  onChange={(e) => {
                    setVocabQuery(e.target.value);
                    setCardIndex(0);
                  }}
                  placeholder="Найти слово или перевод…"
                />
              </div>
              <button type="button" className={`btn btn-sm ${vocabFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { setVocabFilter('ALL'); setCardIndex(0); }}>
                Все
              </button>
              {CEFR_ORDER.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`btn btn-sm mono ${vocabFilter === lvl ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => { setVocabFilter(lvl); setCardIndex(0); }}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${vocabOnlyUnlearned ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setVocabOnlyUnlearned((v) => !v); setCardIndex(0); }}
              >
                Только неизученные
              </button>
              <button
                type="button"
                className={`btn btn-sm ${flashcardMode ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setFlashcardMode((m) => !m); setCardFlipped(false); setCardIndex(0); }}
              >
                {flashcardMode ? 'Список' : 'Тренажёр карточек'}
              </button>
            </div>
          </div>

          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Выучено: {progress.learnedWordIds.length}/{ALL_ENGLISH_VOCAB.length} • Показано: {filteredVocab.length}
          </div>

          {flashcardMode && filteredVocab.length > 0 ? (() => {
            const safeIdx = cardIndex % filteredVocab.length;
            const item = filteredVocab[safeIdx];
            const learned = progress.learnedWordIds.includes(item.id);
            return (
              <div style={{ maxWidth: 520, margin: '8px auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <button
                  type="button"
                  className="card"
                  onClick={() => setCardFlipped((f) => !f)}
                  style={{ minHeight: 230, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center', cursor: 'pointer', padding: 30 }}
                >
                  <span className="badge mono">{item.cefr} • {item.partOfSpeech}</span>
                  <div style={{ fontSize: 30, fontWeight: 800 }}>
                    {cardFlipped ? item.translation : item.word}
                  </div>
                  {!cardFlipped && <div className="mono" style={{ fontSize: 14, color: 'var(--text-muted)' }}>{item.transcription}</div>}
                  {cardFlipped && (
                    <div style={{ fontSize: 14, color: 'var(--text-secondary)', maxWidth: 400, marginTop: 6 }}>
                      <div>«{item.example}»</div>
                      <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>{item.exampleRu}</div>
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 8 }}>
                    Нажмите, чтобы перевернуть ({safeIdx + 1}/{filteredVocab.length})
                  </div>
                </button>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => playText(item.word)}>
                    <Volume2 size={14} /> Озвучить
                  </button>
                  <button type="button" className={`btn btn-sm ${learned ? 'btn-secondary' : 'btn-primary'}`} onClick={() => toggleLearnedWord(item.id)}>
                    <Check size={14} /> {learned ? 'Выучено' : 'Отметить выученным'}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setCardFlipped(false); setCardIndex((i) => i + 1); }}>
                    Следующая <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            );
          })() : (
            <div className="grid-2" style={{ gap: 10 }}>
              {filteredVocab.map((item) => {
                const learned = progress.learnedWordIds.includes(item.id);
                return (
                  <div key={item.id} className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 16 }}>{item.word}</strong>
                          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.transcription}</span>
                          <span className="badge mono" style={{ fontSize: 10 }}>{item.cefr}</span>
                        </div>
                        <div style={{ fontSize: 14, color: 'var(--accent)', fontWeight: 600 }}>
                          {item.translation} <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: 12 }}>({item.partOfSpeech})</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => playText(item.word)} aria-label="Озвучить">
                          <Volume2 size={15} />
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${learned ? 'btn-primary' : 'btn-ghost'}`}
                          onClick={() => toggleLearnedWord(item.id)}
                          aria-label={learned ? 'Снять отметку' : 'Отметить выученным'}
                        >
                          <Check size={14} />
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {item.example}
                      <div style={{ color: 'var(--text-muted)' }}>{item.exampleRu}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ВКЛАДКА: ТЕСТ УРОВНЯ */}
      {innerTab === 'placement' && (
        <div style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
          {plResult ? (
            <div className="card" style={{ textAlign: 'center', padding: '32px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
              <Compass size={38} color="var(--accent)" />
              <div className="badge badge-accent mono">Определённый уровень: {plResult.cefr}</div>
              <h2 style={{ margin: 0, fontSize: 22 }}>
                Верных ответов: {plResult.score}/{PLACEMENT_TEST_QUESTIONS.length}
              </h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14, maxWidth: 460 }}>
                Мы открыли все ступени до <strong>{plResult.cefr}</strong> включительно. Вы можете
                начать с рекомендованного уровня или повторить более ранние темы в любой момент.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={() => setInnerTab('path')}>
                  Перейти к пути обучения
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setPlIndex(0);
                    setPlAnswers({});
                    setPlResult(null);
                  }}
                >
                  <RotateCcw size={14} /> Пройти заново
                </button>
              </div>
            </div>
          ) : (() => {
            const q = PLACEMENT_TEST_QUESTIONS[plIndex];
            const pct = Math.round(((plIndex + 1) / PLACEMENT_TEST_QUESTIONS.length) * 100);
            return (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="badge mono">Вопрос {plIndex + 1}/{PLACEMENT_TEST_QUESTIONS.length} • {q.cefr}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Диагностика CEFR</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
                <h2 style={{ margin: 0, fontSize: 19 }}>{q.prompt}</h2>
                {q.sentence && <div className="card-subtle" style={{ fontSize: 16, fontWeight: 600 }}>{q.sentence}</div>}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {q.options.map((opt, idx) => (
                    <button
                      key={opt}
                      type="button"
                      className="btn btn-secondary"
                      style={{ justifyContent: 'flex-start', padding: '12px 16px', fontWeight: 500 }}
                      onClick={() => {
                        const updated = { ...plAnswers, [q.id]: idx };
                        setPlAnswers(updated);
                        if (plIndex + 1 < PLACEMENT_TEST_QUESTIONS.length) {
                          setPlIndex((i) => i + 1);
                        } else {
                          const scoreByCefr: Record<CefrLevel, number> = {
                            A0: 0, A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0,
                          };
                          let total = 0;
                          for (const item of PLACEMENT_TEST_QUESTIONS) {
                            if (updated[item.id] === item.correctIndex) {
                              scoreByCefr[item.cefr] += 1;
                              total += 1;
                            }
                          }
                          const evalRes = evaluatePlacementLevel(scoreByCefr);
                          updateProgress((prev) => ({
                            ...prev,
                            placementCefr: evalRes.cefr,
                            unlockedUnitIndex: Math.max(prev.unlockedUnitIndex, evalRes.unitIndex),
                          }));
                          setPlResult({ cefr: evalRes.cefr, unitIndex: evalRes.unitIndex, score: total });
                        }
                      }}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* МОДАЛКА ГРАММАТИКИ СТУПЕНИ */}
      {guideModalUnit && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setGuideModalUnit(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 120,
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 680, maxHeight: '85vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge mono" style={{ background: guideModalUnit.color, color: '#fff', borderColor: 'transparent' }}>
                  {guideModalUnit.cefr}
                </span>
                <strong style={{ fontSize: 18 }}>Справочник: {guideModalUnit.title}</strong>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setGuideModalUnit(null)}>
                <X size={18} />
              </button>
            </div>
            {guideModalUnit.grammarGuide.map((rule) => (
              <GrammarRuleCard key={rule.title} rule={rule} color={guideModalUnit.color} onSpeak={playText} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function GrammarRuleCard({
  rule,
  color,
  onSpeak,
}: {
  rule: EnglishGrammarRule;
  color: string;
  onSpeak: (text: string) => void;
}) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ margin: 0, fontSize: 16.5, color }}>{rule.title}</h3>
      {rule.formula && (
        <div className="card-subtle mono" style={{ fontSize: 12.5, padding: '8px 12px' }}>
          {rule.formula}
        </div>
      )}
      <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
        {rule.explanation}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {rule.examples.map((ex) => (
          <div key={ex.en} className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 12px' }}>
            <div style={{ fontSize: 13.5 }}>
              <strong>{ex.en}</strong>
              <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>— {ex.ru}</span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSpeak(ex.en)} aria-label="Озвучить пример">
              <Volume2 size={14} />
            </button>
          </div>
        ))}
      </div>
      {rule.commonMistake && (
        <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--warning-soft)', border: '1px solid var(--warning-border)', fontSize: 12.5, lineHeight: 1.5 }}>
          <div>
            <strong>Частая ошибка:</strong>{' '}
            <span style={{ textDecoration: 'line-through', color: 'var(--danger)' }}>{rule.commonMistake.wrong}</span>
            {' → '}
            <strong style={{ color: 'var(--success)' }}>{rule.commonMistake.right}</strong>
          </div>
          <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{rule.commonMistake.why}</div>
        </div>
      )}
    </div>
  );
}
