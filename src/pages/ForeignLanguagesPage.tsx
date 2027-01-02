import {useVisibleNow} from '../components/useVisibleNow';
import {accountOrLegacy,watchStudyKeys} from '../services/privateStudyKey.ts';
import { lazy, Suspense, useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Heart,
  HelpCircle,
  Lock,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Star,
  Volume2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { ENGLISH_DIALOGUES } from '../data/englishDialogues';
import { EnglishDialoguesLab } from '../components/EnglishDialoguesLab';
import { EnglishSpeechStatus } from '../components/EnglishSpeechStatus';
import {PhraseQueue} from '../components/languages/ConversationRecap';
import {hasDuePhrase} from '../services/conversationReview';
import { EnglishVoiceEntry, EnglishVoicePanel, type EnglishVoiceContext, type EnglishVoiceSource } from '../components/EnglishVoiceEntry';
import { stopActivePronunciationCapture } from '../services/pronunciationRecorder';
import { useEnglishPlayback } from '../components/useEnglishPlayback';
import { PronunciationPractice, type PronunciationPracticeResult } from '../components/languages/PronunciationPractice';
import { EnglishVocabLab } from '../components/EnglishVocabLab';
import { useDialogFocus } from '../components/useDialogFocus';
import '../components/languages/languageWorkspace.css';
import { WORLD_OTHER_LESSON_TOTALS } from '../components/languages/worldCourseTotals';
import { LanguageHub } from '../components/languages/LanguageHub';
import { LanguageReadingLab } from '../components/languages/LanguageReadingLab';
import { LanguageWritingLab } from '../components/languages/LanguageWritingLab';
import { ENGLISH_READINGS, ENGLISH_WRITINGS } from '../data/languages/englishExtraContent';
import { WORLD_LANGS_META, type WorldLangId } from '../data/languages/types';
import { loadWorldLangProgress } from '../services/multiLangSrs';
import {
  CEFR_ORDER,
  ENGLISH_UNITS,
  PLACEMENT_TEST_QUESTIONS,
  TOTAL_ENGLISH_LESSONS,
  evaluatePlacementLevel,
  evaluateTypedEnglish,
  loadEnglishProgress, englishProgKey,
  normalizeEnglishAnswer,
  recordEnglishStudyStreak,
  saveEnglishProgress,
  speakEnglish,
  stopEnglishSpeech,
  type CefrLevel,
  type EnglishExercise,
  type EnglishGrammarRule,
  type EnglishLesson,
  type EnglishProgressState,
  type EnglishSkillKind,
  type EnglishUnit,
  type EnglishVocabItem,
  type MatchPairsExercise,
} from '../data/englishCourseData';
import {
  buildDynamicVocabSession,
  type DynamicSessionKind,
} from '../services/englishSessionGenerator';
import {
  nextEnglishReview,
  gradeWordSrs,
  loadEnglishSrsMap, englishSrsKey,
  saveEnglishSrsMap,
  type WordSrsMap,
} from '../services/englishSrs';
import {
  loadVocabLevel,
  loadVocabManifest,
  ENGLISH_MANIFEST_FALLBACK,
  type VocabManifest,
} from '../services/englishVocabLoader';
import { saveLastLearningSpot, type LastLearningSpot } from '../services/resumeTracker';
import type { ReviewQuality } from '../types';

type InnerTab = 'path' | 'vocab' | 'dialogues' | 'grammar' | 'placement';
type EnPracticeSub = 'dialogues' | 'reading' | 'writing';

const OtherLanguageRoute = lazy(() => import('../components/languages/OtherLanguageRoute'));
const languageMeta = (id:WorldLangId) => WORLD_LANGS_META.find(m=>m.id===id)!;

const SELECTED_LANG_KEY = 'spriq_lang_selected_v1';

interface ForeignLanguagesPageProps {
  learnerScope?: string;
  resume?:LastLearningSpot['language'];
  onConsumeResume?:()=>void;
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
  learnerScope='guest',resume,onConsumeResume,
  onLessonSolved,
  onToast,
}: ForeignLanguagesPageProps) {
  const [selectedLang, setSelectedLang] = useState<WorldLangId | null>(() => {
    if(resume)return resume.id;
    try {
      const v = window.localStorage.getItem(SELECTED_LANG_KEY);
      if (v === 'en' || v === 'de' || v === 'fr' || v === 'es' || v === 'zh') return v;
      return null;
    } catch {
      return null;
    }
  });
  const [reviewTarget,setReviewTarget]=useState<WorldLangId|null>(null);
  const [otherResume,setOtherResume]=useState(()=>resume?.id!=='en'?resume?.lessonId:undefined);
  const [innerTab, setInnerTab] = useState<InnerTab>('path');
  const [enPracticeSub, setEnPracticeSub] = useState<EnPracticeSub>('dialogues');
  const [practiceLevel, setPracticeLevel] = useState<CefrLevel | 'all'>('all');
  const [voiceContext,setVoiceContext]=useState<EnglishVoiceContext|null>(null);
  const voiceOpenRef=useRef(false);
  const voiceOpenerRef=useRef<HTMLButtonElement|null>(null);
  const openEnglishVoice=useCallback((level:CefrLevel,source:EnglishVoiceSource,opener:HTMLButtonElement)=>{
    // Release active audio/capture synchronously before showing the AI panel.
    voiceOpenRef.current=true;
    voiceOpenerRef.current=opener;
    stopEnglishSpeech();
    stopActivePronunciationCapture();
    setVoiceContext({level,source});
  },[]);
  const closeEnglishVoice=useCallback(()=>{
    stopEnglishSpeech();
    stopActivePronunciationCapture();
    voiceOpenRef.current=false;
    setVoiceContext(null);
  },[]);
  useEffect(()=>{
    if(!voiceContext&&voiceOpenerRef.current){
      const opener=voiceOpenerRef.current;
      voiceOpenerRef.current=null;
      if(opener.isConnected)opener.focus();
    }
  },[voiceContext]);
  const practiceReadings = ENGLISH_READINGS.filter(x => practiceLevel === 'all' || x.level === practiceLevel);
  const practiceWritings = ENGLISH_WRITINGS.filter(x => practiceLevel === 'all' || x.level === practiceLevel);
  const practiceDialogues = ENGLISH_DIALOGUES.filter(x => practiceLevel === 'all' || x.cefr === practiceLevel);
  const [enSettingsOpen, setEnSettingsOpen] = useState(false);
  const [showEnSkills, setShowEnSkills] = useState(false);
  const [enCompletedReadings, setEnCompletedReadings] = useState<string[]>(() => {
    try {
      const r = window.localStorage.getItem(accountOrLegacy(learnerScope,'spriq_en_readings_v1','language','en:readings'));
      return r ? (JSON.parse(r) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [enCompletedWritings, setEnCompletedWritings] = useState<string[]>(() => {
    try {
      const r = window.localStorage.getItem(accountOrLegacy(learnerScope,'spriq_en_writings_v1','language','en:writings'));
      return r ? (JSON.parse(r) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [progress, setProgress] = useState<EnglishProgressState>(() =>
    loadEnglishProgress(learnerScope),
  );
  // Preserve the actual learner UI (lesson answers, lab filters, dialogue selection)
  // while disabling its media and hotkeys. The pronunciation widget itself is
  // unmounted when hidden, so pending transcription cannot award a result.
  const renderEnglishVoice=(content:ReactNode)=><>
    <div style={{display:voiceContext?'none':'contents'}} inert={Boolean(voiceContext)}>{content}</div>
    {voiceContext&&<EnglishVoicePanel learnerScope={learnerScope} key={voiceContext.source+':'+voiceContext.level+':'+progress.accent} context={voiceContext} accent={progress.accent} onClose={closeEnglishVoice}/>}
  </>;
  const [srsMap, setSrsMap] = useState<WordSrsMap>(() => loadEnglishSrsMap(learnerScope));
  useEffect(()=>{
    const r=accountOrLegacy(learnerScope,'spriq_en_readings_v1','language','en:readings'),w=accountOrLegacy(learnerScope,'spriq_en_writings_v1','language','en:writings');
    return watchStudyKeys(learnerScope,[englishProgKey(learnerScope),englishSrsKey(learnerScope),r,w],()=>{
      setProgress(loadEnglishProgress(learnerScope));setSrsMap(loadEnglishSrsMap(learnerScope));
      for(const [key,set] of [[r,setEnCompletedReadings],[w,setEnCompletedWritings]] as const){
        try{const v=JSON.parse(window.localStorage.getItem(key)??'[]');if(Array.isArray(v))set(v.filter(i=>typeof i==='string'));}catch{/* keep local state */}
      }
    });
  },[learnerScope]);
  const [manifest, setManifest] = useState<VocabManifest>(ENGLISH_MANIFEST_FALLBACK);

  const [guideModalUnit, setGuideModalUnit] = useState<EnglishUnit | null>(null);
  const grammarDialog=useDialogFocus(Boolean(guideModalUnit),()=>setGuideModalUnit(null));
  const questionRef=useRef<HTMLHeadingElement>(null);
  const nextRef=useRef<HTMLButtonElement>(null);
  const [grammarFilter, setGrammarFilter] = useState<CefrLevel | 'ALL'>('ALL');
  const [grammarQuery, setGrammarQuery] = useState('');
  const [launchingDynamic, setLaunchingDynamic] = useState(false);
  const dynamicEpoch=useRef(0);
  useLayoutEffect(()=>{setLaunchingDynamic(false);return()=>{dynamicEpoch.current++;};},[selectedLang,innerTab,learnerScope]);

  // Активный урок / динамическая сессия
  const [activeSession, setActiveSession] = useState<{
    unit: EnglishUnit;
    lesson: EnglishLesson;
    isDynamic: boolean;
    queue: Array<{ ex: EnglishExercise; isRetry: boolean }>;
    initialTotal: number;
    firstTryCorrect: number;
    firstTryAnswered: number;
    skippedCount: number;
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
  const speechMismatch=useRef(false);
  const speechPlayback=useEnglishPlayback();

  const [feedback, setFeedback] = useState<{
    ok: boolean;
    almost?: boolean;
    speechVerified?: boolean;
    speechRetried?: boolean;
    speechEvidence?: Pick<PronunciationPracticeResult,'transcript'|'confidence'|'locale'|'engine'>;
    skipped?: boolean;
    correctText: string;
    explanation: string;
  } | null>(null);

  // Тест уровня
  const [plIndex, setPlIndex] = useState(0);
  const [plAnswers, setPlAnswers] = useState<Record<string, number>>({});
  const [plResult, setPlResult] = useState<{ cefr: CefrLevel; unitIndex: number; score: number } | null>(null);
  const placementHeading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{if(selectedLang==='en'&&innerTab==='placement')placementHeading.current?.focus({preventScroll:true});},[selectedLang,innerTab,plIndex,plResult]);

  useEffect(() => {
    void loadVocabManifest().then(setManifest);
    return () => {
      stopEnglishSpeech();
    };
  }, []);

  // No phrase continues playing after leaving a tab, changing the requested accent,
  // or switching to another language; mic cleanup belongs to the practice component.
  useEffect(()=>()=>stopEnglishSpeech(),[selectedLang,innerTab,enPracticeSub,progress.accent]);

  useEffect(() => {
    try {
      if (selectedLang) window.localStorage.setItem(SELECTED_LANG_KEY, selectedLang);
      else window.localStorage.removeItem(SELECTED_LANG_KEY);
    } catch {
      // ignore
    }
  }, [selectedLang]);

  const [now]=useVisibleNow();
  const day=new Date(now).toISOString().slice(0,10);
  useEffect(()=>{setProgress(prev=>prev.dailyDate===day?prev:{...prev,dailyDate:day,dailyXp:0});},[day]);
  const updateProgress = useCallback(
    (updater: (prev: EnglishProgressState) => EnglishProgressState) => {
      setProgress((prev) => {
        const currentDay=new Date().toISOString().slice(0,10);
        const next = updater(prev.dailyDate===currentDay?prev:{...prev,dailyDate:currentDay,dailyXp:0});
        saveEnglishProgress(next,learnerScope);
        return next;
      });
    },
    [learnerScope],
  );

  const gradeWord = useCallback(
    (item: EnglishVocabItem, quality: ReviewQuality) => {
      setSrsMap((prev) => {
        const next = { ...prev, [item.id]: gradeWordSrs(prev[item.id], quality) };
        saveEnglishSrsMap(next,learnerScope);
        return next;
      });
      if (quality === 'good' || quality === 'easy') {
        updateProgress((prev) => ({
          ...prev,
          xp: prev.xp + 2,
          dailyXp: prev.dailyXp + 2,
          skillXp: { ...prev.skillXp, vocab: prev.skillXp.vocab + 2 },
          learnedWordIds:
            prev.learnedWordIds.includes(item.id)
              ? prev.learnedWordIds
              : [...prev.learnedWordIds, item.id],
          ...recordEnglishStudyStreak(prev),
        }));
      }
    },
    [updateProgress,learnerScope],
  );

  const playText = useCallback(
    (text: string, rate = 1) => {
      if(voiceOpenRef.current)return;
      let reported=false;
      function failed(reason?:string) {
        if(reported)return;
        reported=true;
        setAudioWarned(true);
        onToast?.(reason||'Озвучка недоступна — включён текстовый режим');
      }
      const accepted = speakEnglish(text, rate, progress.accent, undefined, failed);
      if (!accepted) failed();
    },
    [progress.accent, onToast],
  );

  const resetExerciseUi = useCallback(() => {
    stopEnglishSpeech();
    speechMismatch.current=false;
    setSelectedChoice(null);
    setTypedAnswer('');
    setShowHint(false);
    setPickedIndices([]);
    setMatchedPairs([]);
    setSelectedEnPair(null);
    setWrongPairKey(null);
    setAudioFallbackShown(false);
    setAudioWarned(false);
    setFeedback(null);
  }, []);

  function startLesson(unit: EnglishUnit, lesson: EnglishLesson, isDynamic = false) {
    dynamicEpoch.current++;setLaunchingDynamic(false);
    saveLastLearningSpot({
      route: 'learning',
      learningSection: 'languages',
      language:{id:'en',...(!isDynamic?{lessonId:lesson.id}:{})},
      label:'Английский язык',
      subtitle:isDynamic?`Практика уровня ${unit.cefr}`:`${unit.cefr}: ${lesson.title}`,
    },learnerScope);
    resetExerciseUi();
    setActiveSession({
      unit,
      lesson,
      isDynamic,
      queue: lesson.exercises.map((ex) => ({ ex, isRetry: false })),
      initialTotal: lesson.exercises.length,
      firstTryCorrect: 0,
      firstTryAnswered: 0,
      skippedCount: 0,
      finished: false,
      earnedXp: 0,
    });
  }

  async function launchDynamicSession(
    kind: DynamicSessionKind,
    cefr: CefrLevel,
    preloaded?: EnglishVocabItem[],
  ) {
    const request=++dynamicEpoch.current;
    setLaunchingDynamic(true);
    try {
      const pool = preloaded && preloaded.length > 0 ? preloaded : await loadVocabLevel(cefr);
      if(request!==dynamicEpoch.current)return;
      const unit = ENGLISH_UNITS.find((u) => u.cefr === cefr) ?? ENGLISH_UNITS[0];
      const learnedSet = new Set(progress.learnedWordIds);
      const lesson = buildDynamicVocabSession(kind, cefr, pool, srsMap, learnedSet);
      if (!lesson.exercises.length) {
        onToast?.(kind === 'srs_review' ? 'На этой ступени нет слов, которые пора повторить. Для свободной тренировки выберите спринт.' : 'На этой ступени не осталось новых слов. Можно открыть спринт или сменить уровень.');
        return;
      }
      startLesson(unit, lesson, true);
    } catch {
      if(request===dynamicEpoch.current)onToast?.('Не удалось загрузить словарь для сессии');
    } finally {
      if(request===dynamicEpoch.current)setLaunchingDynamic(false);
    }
  }

  function toggleLearnedWord(wordId: string) {
    updateProgress((prev) => {
      const set = new Set(prev.learnedWordIds);
      if (set.has(wordId)) set.delete(wordId);
      else set.add(wordId);
      return { ...prev, learnedWordIds: Array.from(set) };
    });
  }

  const completedCount = Object.keys(progress.completedLessons).length;
  const currentLevelIdx = Math.min(ENGLISH_UNITS.length - 1, Math.max(0, progress.unlockedUnitIndex));
  const currentLevelUnit = ENGLISH_UNITS[currentLevelIdx] ?? ENGLISH_UNITS[0];
  const preferredReviewLevel = currentLevelUnit.cefr;
  const dueReview = useMemo(() => nextEnglishReview(srsMap, preferredReviewLevel), [srsMap, preferredReviewLevel,day]);

  const appliedResume=useRef(false);
  useEffect(()=>{
    if(!resume||appliedResume.current)return;
    appliedResume.current=true;
    if('review' in resume&&resume.review===true){
      setReviewTarget(resume.id);
      if(resume.id==='en'){
        if(hasDuePhrase(learnerScope,'en'))setInnerTab('dialogues');
        else if(dueReview.due>0)void launchDynamicSession('srs_review',dueReview.level);
      }
    }else if(resume.id!=='en'&&resume.lessonId){
      setOtherResume(resume.lessonId);
    }else if(resume.id==='en'&&resume.lessonId){
      const unit=ENGLISH_UNITS.find(candidate=>candidate.lessons.some(lesson=>lesson.id===resume.lessonId));
      const lesson=unit?.lessons.find(candidate=>candidate.id===resume.lessonId);
      if(unit&&lesson)startLesson(unit,lesson);
      else onToast?.('Этот урок изменился. Открыта программа языка.');
    }
    onConsumeResume?.();
    // Only an explicit overview continuation should restart a lesson.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[resume]);


  const currentItem =
    activeSession && !activeSession.finished && activeSession.queue.length > 0
      ? activeSession.queue[0]
      : null;
  const exerciseId=currentItem?.ex.id;
  const exerciseType=currentItem?.ex.type;
  const exerciseIsRetry=currentItem?.isRetry;
  useEffect(()=>{if(exerciseId&&exerciseType!=='fill_blank')questionRef.current?.focus();},[exerciseId,exerciseIsRetry,exerciseType]);
  useEffect(()=>{if(feedback)nextRef.current?.focus({preventScroll:true});},[feedback]);

  // Мемоизированные перемешивания (не пересчитываются на каждое нажатие клавиши!)
  const chipBank = useMemo(() => {
    const ex = currentItem?.ex;
    if (!ex || (ex.type !== 'translate_pick' && ex.type !== 'word_order')) return [];
    return deterministicShuffle([...ex.answerTokens, ...(ex.distractors ?? [])], ex.id);
  }, [currentItem?.ex]);

  const rightColumn = useMemo(() => {
    const ex = currentItem?.ex;
    if (!ex || ex.type !== 'match_pairs') return [];
    return deterministicShuffle(ex.pairs.map((p) => p.ru), `${ex.id}_ru`);
  }, [currentItem?.ex]);

  const finishLessonSession = useCallback(
    (session: NonNullable<typeof activeSession>) => {
      const accuracy =
        session.initialTotal > 0
          ? Math.round((session.firstTryCorrect / session.initialTotal) * 100)
          : 100;
      const isFirstComplete = !session.isDynamic && progress.completedLessons[session.lesson.id] === undefined;
      const completedChecks=Math.max(0,session.initialTotal-session.skippedCount);
      const baseXp=session.isDynamic
        ? Math.max(15,Math.round(session.lesson.xp*(0.5+accuracy/200)))
        : isFirstComplete?session.lesson.xp:Math.max(8,Math.round(session.lesson.xp*0.5));
      // Skip is an accessibility route, not a successful recognition or a scored check.
      const xpGain=completedChecks?Math.round(baseXp*completedChecks/session.initialTotal):0;

      const unitIdx = ENGLISH_UNITS.findIndex((u) => u.id === session.unit.id);
      const allInUnitDone =
        !session.isDynamic && completedChecks>0 &&
        session.unit.lessons.every(
          (l) => l.id === session.lesson.id || progress.completedLessons[l.id] !== undefined,
        );

      updateProgress((prev) => ({
        ...prev,
        xp: prev.xp + xpGain,
        dailyXp: prev.dailyXp + xpGain,
        ...recordEnglishStudyStreak(prev),
        completedLessons: session.isDynamic||completedChecks===0
          ? prev.completedLessons
          : {
              ...prev.completedLessons,
              [session.lesson.id]: Math.max(prev.completedLessons[session.lesson.id] ?? 0, accuracy),
            },
        unlockedUnitIndex:
          allInUnitDone && unitIdx >= 0
            ? Math.min(ENGLISH_UNITS.length - 1, Math.max(prev.unlockedUnitIndex, unitIdx + 1))
            : prev.unlockedUnitIndex,
      }));

      if(completedChecks>0)onLessonSolved(session.lesson.id,xpGain);
      setActiveSession({ ...session, finished: true, earnedXp: xpGain });
    },
    [progress.completedLessons, updateProgress, onLessonSolved],
  );

  const submitResult = useCallback(
    (ok: boolean, correctText: string, almost = false, speechRetried=false, speechEvidence?:Pick<PronunciationPracticeResult,'transcript'|'confidence'|'locale'|'engine'>) => {
      if (!currentItem || feedback) return;
      const ex = currentItem.ex;
      const skill: EnglishSkillKind =
        ex.skill ??
        (ex.type === 'listen' ? 'listening' : ex.type === 'speak' ? 'speaking' : ex.type === 'word_order' ? 'grammar' : 'vocab');

      // Синхронизируем слово с интервальным повторением SM-2
      if (ex.vocabId && !currentItem.isRetry) {
        setSrsMap((prev) => {
          const next = {
            ...prev,
            [ex.vocabId!]: gradeWordSrs(prev[ex.vocabId!], ok ? (almost||speechRetried ? 'hard' : 'good') : 'again'),
          };
          saveEnglishSrsMap(next,learnerScope);
          return next;
        });
      }

      if (ok) {
        updateProgress((prev) => ({
          ...prev,
          skillXp: { ...prev.skillXp, [skill]: prev.skillXp[skill] + 4 },
        }));
      } else if (!progress.softHearts) {
        updateProgress((prev) => ({
          ...prev,
          hearts: Math.max(0, prev.hearts - 1),
        }));
      }

      const speechVerified=ok&&ex.type==='speak';
      setFeedback({ok,almost,correctText,speechVerified,speechRetried,speechEvidence,
        explanation:speechVerified?'Слова распознаны с достаточной уверенностью. Это проверка совпадения текста, а не оценка акцента, фонем или произношения. '+ex.explanation:ex.explanation});
    },
    [currentItem, feedback, progress.softHearts, updateProgress,learnerScope],
  );

  const checkCurrentExercise = useCallback(() => {
    if (!currentItem || feedback) return;
    const ex = currentItem.ex;

    if (ex.type === 'multiple_choice' || ex.type === 'listen') {
      if (selectedChoice === null) return;
      submitResult(selectedChoice === ex.correctIndex, ex.options[ex.correctIndex]);
      return;
    }

    if (ex.type === 'fill_blank') {
      if (!typedAnswer.trim()) return;
      const evalRes = evaluateTypedEnglish(typedAnswer, ex.answer, ex.accept, ex.sentence.trim() === '___');
      submitResult(evalRes.ok, ex.answer, evalRes.almost);
      return;
    }

    if (ex.type === 'translate_pick' || ex.type === 'word_order') {
      if (pickedIndices.length === 0) return;
      const assembled = pickedIndices.map((idx) => chipBank[idx]).join(' ');
      const userNorm = normalizeEnglishAnswer(assembled);
      const expected = ex.answerTokens.join(' ');
      const accepted = [expected, ...('accept' in ex && ex.accept ? ex.accept : [])].map(
        normalizeEnglishAnswer,
      );
      submitResult(accepted.includes(userNorm), expected);
      return;
    }

    if (ex.type === 'match_pairs' && matchedPairs.length === ex.pairs.length) {
      submitResult(true, 'Все пары сопоставлены верно');
    }
  }, [currentItem, feedback, selectedChoice, typedAnswer, pickedIndices, chipBank, matchedPairs, submitResult]);

  const goNextExercise = useCallback(() => {
    if (!activeSession || !feedback || !currentItem) return;
    const [, ...rest] = activeSession.queue;
    const { ex, isRetry } = currentItem;
    const nextQueue = feedback.ok||feedback.skipped ? rest : [...rest, { ex, isRetry: true }];
    const nextSession = {
      ...activeSession,
      queue: nextQueue,
      firstTryAnswered: isRetry ? activeSession.firstTryAnswered : activeSession.firstTryAnswered + 1,
      skippedCount:activeSession.skippedCount+(feedback.skipped?1:0),
      firstTryCorrect:
        !isRetry&&feedback.ok&&!feedback.speechRetried?activeSession.firstTryCorrect+1:activeSession.firstTryCorrect,
    };
    resetExerciseUi();
    if (nextQueue.length === 0) {
      finishLessonSession(nextSession);
    } else {
      setActiveSession(nextSession);
    }
  }, [activeSession, feedback, currentItem, resetExerciseUi, finishLessonSession]);

  // Горячие клавиши в плеере урока: 1–4 — выбор, Enter — проверка/далее, Space — аудио
  useEffect(() => {
    if (voiceContext || !activeSession || activeSession.finished || !currentItem) return;
    const ex = currentItem.ex;
    function onKey(e: KeyboardEvent) {
      if(voiceOpenRef.current)return;
      const inInput = e.target instanceof Element && Boolean(e.target.closest('button,input,textarea,select,a,summary,[contenteditable=true]'));
      if(inInput || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey)return;
      if (feedback) {
        if (e.key === 'Enter') {
          e.preventDefault();
          goNextExercise();
        }
        return;
      }
      if ((ex.type === 'multiple_choice' || ex.type === 'listen') && !inInput && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < ex.options.length) setSelectedChoice(idx);
      } else if (e.key === 'Enter' && !inInput) {
        e.preventDefault();
        checkCurrentExercise();
      } else if (e.key === ' ' && !inInput && ex.type === 'listen') {
        e.preventDefault();
        playText(ex.audioText);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeSession, currentItem, feedback, goNextExercise, checkCurrentExercise, playText, voiceContext]);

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

  // ========== 1. Экран выбора из 5 языков ==========
  if (!selectedLang) {
    const otherStats = (['de', 'fr', 'es', 'zh'] as const).reduce(
      (acc, id) => {
        const meta = languageMeta(id);
        const prog = loadWorldLangProgress(id, meta.accents[0].code,learnerScope);
        const total = WORLD_OTHER_LESSON_TOTALS[id];
        acc[id] = { done: Object.keys(prog.completedLessons).length, total };
        return acc;
      },
      {} as Record<Exclude<WorldLangId, 'en'>, { done: number; total: number }>,
    );

    return (
      <LanguageHub
        enLessonsDone={completedCount}
        enLessonsTotal={TOTAL_ENGLISH_LESSONS}
        otherStats={otherStats}
        onSelect={(langId) => {
          setReviewTarget(null);setOtherResume(undefined);
          setSelectedLang(langId);
          const name = langId === 'en' ? 'Английский язык' : languageMeta(langId).name;
          saveLastLearningSpot({
            route: 'learning',
            learningSection: 'languages',
            language:{id:langId},
            label: name,
            subtitle:
              langId === 'en'
                ? `Уровень ${currentLevelUnit.cefr} • ${completedCount}/${TOTAL_ENGLISH_LESSONS} уроков`
                : `${languageMeta(langId).frameworkLabel}`,
          },learnerScope);
        }}
      />
    );
  }

  // ========== 1b. Немецкий, французский, испанский, китайский ==========
  if (selectedLang !== 'en') {
    return (
      <Suspense fallback={<section className="language-workspace"><button type="button" className="btn btn-secondary btn-sm" onClick={()=>setSelectedLang(null)} style={{justifySelf:'start'}}><ArrowLeft size={15}/> Все языки</button><div className="card lang-empty" role="status">Загружаем учебный маршрут…</div></section>}>
        <OtherLanguageRoute review={reviewTarget===selectedLang} resumeLessonId={otherResume} onConsumeResume={()=>setOtherResume(undefined)} key={selectedLang} learnerScope={learnerScope} id={selectedLang} onBack={()=>{setOtherResume(undefined);setSelectedLang(null);}} onLessonSolved={onLessonSolved} onToast={onToast}/>
      </Suspense>
    );
  }

  // ========== 2. Полноэкранный плеер урока / адаптивной сессии ==========
  if (activeSession) {
    if (activeSession.finished) {
      const acc =
        activeSession.initialTotal > 0
          ? Math.round((activeSession.firstTryCorrect / activeSession.initialTotal) * 100)
          : 100;
      return renderEnglishVoice(
        <div className="language-workspace lang-result">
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
                {activeSession.unit.cefr} • Сессия завершена
              </span>
              <h2 style={{ margin: '6px 0 4px', fontSize: 24 }}>{activeSession.lesson.title}</h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
                {activeSession.skippedCount
                  ? 'Сессия завершена. Проверки речи, пропущенные вручную: '+activeSession.skippedCount+'. За них не начислено XP говорения; точность учитывает пропуски.'
                  :'Все упражнения этой сессии пройдены. В словарном тренажёре можно отдельно повторить слова по расписанию.'}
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
              Вернуться к курсу
            </button>
            <EnglishVoiceEntry source="lesson" level={activeSession.unit.cefr} accent={progress.accent} onOpen={openEnglishVoice}/>
          </div>
        </div>
      );
    }

    if (!currentItem) return null;
    const { ex, isRetry } = currentItem;
    const doneSteps = activeSession.initialTotal - activeSession.queue.filter((q) => !q.isRetry).length;
    const progressPct = Math.max(5, Math.min(100, Math.round((doneSteps / activeSession.initialTotal) * 100)));

    const canCheck = (() => {
      if (feedback) return false;
      if (ex.type === 'multiple_choice' || ex.type === 'listen') return selectedChoice !== null;
      if (ex.type === 'fill_blank') return typedAnswer.trim().length > 0;
      if (ex.type === 'translate_pick' || ex.type === 'word_order') return pickedIndices.length > 0;
      if (ex.type === 'match_pairs') return matchedPairs.length === ex.pairs.length;
      return false;
    })();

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
            submitResult(true, 'Все пары сопоставлены верно!');
          }
        } else {
          setWrongPairKey(value);
          window.setTimeout(() => setWrongPairKey(null), 500);
          setSelectedEnPair(null);
        }
      }
    }

    function handleSpoken(result:PronunciationPracticeResult) {
      if(voiceOpenRef.current||ex.type!=='speak'||feedback)return;
      if(result.outcome==='matched') {
        submitResult(true,ex.phrase,false,speechMismatch.current,result);
      }else if(result.outcome==='different'){
        // A reliable mismatch is not solved; the practice widget offers a retry.
        speechMismatch.current=true;
      }else if(result.outcome==='skipped'){
        stopEnglishSpeech();
        setFeedback({ok:false,skipped:true,correctText:ex.phrase,
          explanation:'Самостоятельное повторение без проверки речи. Этот шаг не засчитан как распознанная речь и не начисляет XP говорения.'});
      }
      // Uncertain or empty speech doesn't punish the learner or solve the task.
    }

    return renderEnglishVoice(
      <div className="language-workspace lang-session">
        <div className="lang-session-toolbar" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
          <div className="progress-track" role="progressbar" aria-label="Ход урока" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100} style={{ flex: 1, height: 10 }}>
            <div
              className="progress-fill"
              style={{ width: `${progressPct}%`, background: 'var(--accent)' }}
            />
          </div>
          {progress.softHearts ? (
            <span className="badge badge-accent mono" style={{ fontSize: 11 }}>Без штрафов</span>
          ) : (
            <button
              type="button"
              className="btn btn-ghost btn-sm tabular"
              onClick={() => {
                if (progress.hearts < 5) {
                  updateProgress((prev) => ({ ...prev, hearts: 5 }));
                  onToast?.('Сердечки восстановлены бесплатно!');
                }
              }}
              style={{ color: progress.hearts > 0 ? 'var(--danger)' : 'var(--text-muted)', gap: 4 }}
            >
              <Heart size={16} fill={progress.hearts > 0 ? 'currentColor' : 'none'} />
              {progress.hearts}
            </button>
          )}
        </div>

        <div className="english-voice-lesson-row">
          <span>Разговорная практика · без изменения урока</span>
          <EnglishVoiceEntry source="lesson" level={activeSession.unit.cefr} accent={progress.accent} onOpen={openEnglishVoice}/>
        </div>

        <div key={ex.id+':'+String(isRetry)} className="card lang-exercise" style={{ padding: '26px 24px', minHeight: 310, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge lang-level mono">
              {activeSession.unit.cefr} • {activeSession.lesson.title}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              {isRetry && <span className="badge badge-warning">Работа над ошибкой</span>}
              <span className="badge mono" style={{ fontSize: 10.5 }}>Enter — далее</span>
            </div>
          </div>

          <h2 className="lang-question-title" ref={questionRef} tabIndex={-1}>{ex.prompt}</h2>

          {(ex.type==='listen'||ex.type==='speak'||('audioText'in ex&&!!ex.audioText))&&<EnglishSpeechStatus accent={progress.accent} compact/>}
          {/* MULTIPLE CHOICE */}
          {ex.type === 'multiple_choice' && (
            <>
              {ex.sentence && (
                <div className="card-subtle" style={{ fontSize: 17, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ whiteSpace:'pre-line' }}>{ex.sentence}</span>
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
                      key={`${ex.id}_${idx}`}
                      type="button" className="lang-choice" aria-pressed={chosen} data-correct={Boolean(isCorrectOpt)} data-wrong={Boolean(isWrongChosen)}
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
                              ? `2px solid ${'var(--accent)'}`
                              : '1px solid var(--border)',
                        background: isCorrectOpt
                          ? 'var(--success-soft)'
                          : isWrongChosen
                            ? 'var(--danger-soft)'
                            : chosen
                              ? 'var(--accent-soft)'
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
                <button type="button" className="btn btn-primary" onClick={() => playText(ex.audioText, 1)}>
                  <Volume2 size={18} /> Слушать (Space)
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => playText(ex.audioText, 0.7)}>
                  Медленно 0.7×
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAudioFallbackShown((s) => !s)}>
                  <HelpCircle size={14} /> {audioFallbackShown || audioWarned ? 'Скрыть текст' : 'Не могу слушать'}
                </button>
                {(audioFallbackShown || audioWarned) && (
                  <div style={{ width: '100%', fontSize: 15, fontWeight: 600, marginTop: 4 }}>{ex.audioText}</div>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {ex.options.map((opt, idx) => {
                  const chosen = selectedChoice === idx;
                  const isCorrectOpt = feedback && idx === ex.correctIndex;
                  const isWrongChosen = feedback && chosen && !feedback.ok;
                  return (
                    <button
                      key={`${ex.id}_${idx}`}
                      type="button" className="lang-choice" aria-pressed={chosen} data-correct={Boolean(isCorrectOpt)} data-wrong={Boolean(isWrongChosen)}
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
                              ? `2px solid ${'var(--accent)'}`
                              : '1px solid var(--border)',
                        background: isCorrectOpt
                          ? 'var(--success-soft)'
                          : isWrongChosen
                            ? 'var(--danger-soft)'
                            : chosen
                              ? 'var(--accent-soft)'
                              : 'var(--surface)',
                        cursor: feedback ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        fontSize: 14.5,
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

          {/* SPEAK / SHADOWING */}
          {ex.type === 'speak' && (
            <div style={{display:'grid',gap:12,minWidth:0}}>
              <div className="card-subtle" style={{padding:'16px',textAlign:'center',display:'grid',gap:8}}>
                <div className="lang-speech-phrase" lang="en">{ex.phrase}</div>
                {ex.transcription&&<div className="mono" style={{fontSize:13.5,color:'var(--text-muted)'}}>{ex.transcription}</div>}
                <div style={{fontSize:13.5,color:'var(--text-secondary)'}}>{ex.translationRu}</div>
              </div>
              {!feedback&&!voiceContext&&<PronunciationPractice key={ex.id+':'+String(isRetry)+':'+progress.accent} target={ex.phrase}
                locale={progress.accent} onPlayModel={rate=>playText(ex.phrase,rate??1)}
                onStopModel={stopEnglishSpeech} modelPlaying={speechPlayback.busy}
                onResult={handleSpoken}/>}
              {!feedback&&<p style={{margin:0,fontSize:12.5,lineHeight:1.55,color:'var(--text-secondary)'}}>
                Если микрофон недоступен, повторите фразу самостоятельно и воспользуйтесь пропуском проверки. Дальше можно учиться без зачёта распознавания речи.
              </p>}
              {feedback?.speechEvidence&&<div className="card-subtle" style={{display:'grid',gap:4,fontSize:13,overflowWrap:'anywhere'}}>
                <span>Распознано: <strong lang="en">«{feedback.speechEvidence.transcript}»</strong></span>
                <span style={{color:'var(--text-secondary)'}}>Vosk · {feedback.speechEvidence.locale}
                  {feedback.speechEvidence.locale.toLowerCase()!==progress.accent.toLowerCase()?' (выбран '+progress.accent+')':''}
                  {feedback.speechEvidence.confidence!==null?' · уверенность распознавания '+Math.round(feedback.speechEvidence.confidence*100)+'%':''}.
                </span>
              </div>}
            </div>
          )}

          {/* FILL BLANK / TYPE WORD */}
          {ex.type === 'fill_blank' && (() => {
            const parts = ex.sentence.split('___');
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                  <strong>{ex.translationRu}</strong>
                </div>
                <div className="card-subtle" style={{ fontSize: 18, lineHeight: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  {parts[0] && <span>{parts[0]}</span>}
                  <input
                    className="input mono" aria-label="Пропущенное слово" lang="en"
                    autoFocus
                    disabled={Boolean(feedback)}
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && typedAnswer.trim()) {
                        e.preventDefault();e.stopPropagation();
                        if (!feedback) checkCurrentExercise();
                        else goNextExercise();
                      }
                    }}
                    placeholder="ответ…"
                    style={{ width: 200, display: 'inline-block', padding: '6px 10px', fontSize: 16, fontWeight: 700 }}
                  />
                  {parts[1] && <span>{parts[1]}</span>}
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
                        background: 'var(--accent-soft)',
                        borderColor: activeSession.unit.border,
                        color: 'var(--accent)',
                        fontWeight: 600,
                      }}
                    >
                      {chipBank[bankIdx]}
                    </button>
                  ))
                )}
              </div>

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
                      style={{ opacity: used ? 0.3 : 1, fontWeight: 500 }}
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
            <div className="grid-2 lang-match-grid" style={{ gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {ex.pairs.map((p) => {
                  const done = matchedPairs.includes(p.en);
                  const selected = selectedEnPair === p.en;
                  return (
                    <button
                      key={p.en}
                      type="button" className="lang-choice" aria-pressed={selectedEnPair===p.en}
                      disabled={done}
                      onClick={() => handlePairClick('en', p.en)}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: done
                          ? '1px solid var(--success-border)'
                          : selected
                            ? `2px solid ${'var(--accent)'}`
                            : '1px solid var(--border)',
                        background: done
                          ? 'var(--success-soft)'
                          : selected
                            ? 'var(--accent-soft)'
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
                      type="button" className="lang-choice"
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

        {/* Обратная связь */}
        {feedback ? (
          <div
            className="card lang-feedback" data-outcome={feedback.ok?'correct':'wrong'} role="status" aria-live="polite"
            style={{
              background: feedback.skipped?'var(--surface-subtle)':feedback.ok
                ? feedback.almost
                  ? 'var(--warning-soft)'
                  : 'var(--success-soft)'
                : 'var(--danger-soft)',
              borderColor: feedback.skipped?'var(--border)':feedback.ok
                ? feedback.almost
                  ? 'var(--warning-border)'
                  : 'var(--success-border)'
                : 'var(--danger-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: 1, minWidth: 220 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  fontWeight: 700,
                  fontSize: 15.5,
                  color:feedback.skipped?'var(--text-secondary)':feedback.ok?(feedback.almost?'var(--warning)':'var(--success)'):'var(--danger)',
                  marginBottom: 4,
                }}
              >
                {feedback.skipped?<HelpCircle size={19}/>:feedback.ok?<CheckCircle2 size={19}/>:<XCircle size={19}/>}
                {feedback.skipped?'Проверка речи пропущена':feedback.speechVerified?'Слова совпали с образцом':feedback.ok
                  ? feedback.almost
                    ? `Зачтено с опечаткой! Точное написание: ${feedback.correctText}`
                    : 'Верно!'
                  : `Правильный ответ: ${feedback.correctText}`}
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.5 }}>{feedback.explanation}</div>
            </div>
            <button ref={nextRef} type="button" className="btn btn-primary" onClick={goNextExercise}>
              Далее <ChevronRight size={16} />
            </button>
          </div>
        ) : ex.type!=='speak' ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                submitResult(
                  false,
                  ex.type === 'fill_blank'
                    ? ex.answer
                    : ex.type === 'multiple_choice' || ex.type === 'listen'
                      ? ex.options[ex.correctIndex]
                      : 'answerTokens' in ex
                        ? ex.answerTokens.join(' ')
                        : 'Повторите пары',
                )
              }
            >
              Показать ответ
            </button>
            <button type="button" className="btn btn-primary" disabled={!canCheck} onClick={checkCurrentExercise}>Проверить</button>
          </div>
        ):null}
      </div>
    );
  }

  // ========== 3. Основной интерфейс курса «Английский язык» ==========
  const dailyPct = Math.min(100, Math.round((progress.dailyXp / progress.dailyGoal) * 100));
  const skillEntries: Array<{ label: string; value: number; color: string }> = [
    { label: 'Лексика', value: progress.skillXp.vocab, color: '#0f766e' },
    { label: 'Грамматика', value: progress.skillXp.grammar, color: '#7c3aed' },
    { label: 'Аудирование', value: progress.skillXp.listening, color: '#0284c7' },
    { label: 'Говорение', value: progress.skillXp.speaking, color: '#ea580c' },
  ];
  const maxSkillVal = Math.max(20, ...skillEntries.map((s) => s.value));

  const nextEnLesson = (() => {
    // Placement and previously unlocked levels take precedence over newly appended earlier practice.
    const available = [currentLevelUnit, ...ENGLISH_UNITS.slice(0,currentLevelIdx).reverse()];
    for (const u of available) {
      for (const l of u.lessons) {
        if (progress.completedLessons[l.id] === undefined) return { unit: u, lesson: l };
      }
    }
    return { unit: currentLevelUnit, lesson: currentLevelUnit.lessons[0] };
  })();

  return renderEnglishVoice(
    <div className="language-workspace lang-course">
      <header className="lang-course-header">
        <div className="lang-course-intro">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedLang(null)}>
            <ArrowLeft size={14} /> Все языки
          </button>
          <div className="lang-course-identity">
            <span className="lang-kicker"><span lang="en">English</span> · CEFR A0–C2</span>
            <h1 className="lang-display">Английский язык</h1>
            <div className="lang-course-meta"><span className="badge lang-level mono">{currentLevelUnit.cefr}</span><span>Уроки <strong>{completedCount}/{TOTAL_ENGLISH_LESSONS}</strong></span><span>Словарь <strong>{manifest.total.toLocaleString('ru-RU')}</strong></span><span>Серия <strong>{progress.streakDays} дн.</strong></span></div>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setEnSettingsOpen((v) => !v)}
          aria-expanded={enSettingsOpen} aria-controls="english-lang-settings"
        >
          <Settings2 size={14} /> Параметры
        </button>

        {enSettingsOpen && (
          <div
            id="english-lang-settings" className="card lang-settings" role="region" aria-label="Параметры курса"
            style={{
              position: 'absolute',
              right: 0,
              top: 'calc(100% + 6px)',
              zIndex: 40,
              width: 264,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>Акцент озвучки</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['en-US', 'en-GB'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    className={`btn btn-sm ${progress.accent === code ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => updateProgress((prev) => ({ ...prev, accent: code }))}
                  >
                    {code === 'en-US' ? 'US' : 'UK'}
                  </button>
                ))}
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
              <span>Режим без потери сердечек</span>
              <input
                type="checkbox"
                checked={progress.softHearts}
                onChange={() => updateProgress((prev) => ({ ...prev, softHearts: !prev.softHearts }))}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
              <span>Показать шкалы навыков</span>
              <input
                type="checkbox"
                checked={showEnSkills}
                onChange={(e) => setShowEnSkills(e.target.checked)}
              />
            </label>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEnSettingsOpen(false);
                setInnerTab('placement');
              }}
            >
              Пройти тест уровня
            </button>
          </div>
        )}
      </header>

      {/* Навигация курса */}
      <div className="segmented lang-tabs" role="group" aria-label="Разделы курса">
        <button type="button" className={`segmented-btn ${innerTab === 'path' ? 'active' : ''}`} aria-pressed={innerTab === 'path'} onClick={() => setInnerTab('path')}>
          Путь
        </button>
        <button type="button" className={`segmented-btn ${innerTab === 'vocab' ? 'active' : ''}`} aria-pressed={innerTab === 'vocab'} onClick={() => setInnerTab('vocab')}>
          Словарь ({manifest.total.toLocaleString('ru-RU')})
        </button>
        <button type="button" className={`segmented-btn ${innerTab === 'dialogues' ? 'active' : ''}`} aria-pressed={innerTab === 'dialogues'} onClick={() => setInnerTab('dialogues')}>
          Практика
        </button>
        <button type="button" className={`segmented-btn ${innerTab === 'grammar' ? 'active' : ''}`} aria-pressed={innerTab === 'grammar'} onClick={() => setInnerTab('grammar')}>
          Грамматика
        </button>
      </div>

      {innerTab==='path'&&<>
      <section className="card lang-today" aria-label="План на сегодня">
        <div className="lang-section-intro"><span className="lang-kicker">План на сегодня</span><h2>{dueReview.due>0?'Повторение слов':nextEnLesson.lesson.title}</h2><p>{dueReview.due>0?'Слова готовы к повторению.':'Уровень '+nextEnLesson.unit.cefr+' · '+(dailyPct>=100?'цель дня выполнена':'следующий урок')}</p></div>
        <div className="lang-today-main">
          <div className="lang-today-progress">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
              <span style={{ fontWeight: 700 }}>Цель дня: {progress.dailyXp} / {progress.dailyGoal} XP</span>
              <span className="mono" style={{ color: 'var(--text-muted)' }}>{dailyPct}%</span>
            </div>
            <div className="progress-track" role="progressbar" aria-label="Дневная цель" aria-valuenow={dailyPct} aria-valuemin={0} aria-valuemax={100} style={{ height: 6 }}>
              <div className="progress-fill" style={{ width: `${dailyPct}%` }} />
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{maxWidth:'100%', whiteSpace:'normal', minWidth:0, overflowWrap:'anywhere'}}
            disabled={launchingDynamic}
            onClick={() =>
              dueReview.due > 0
                ? void launchDynamicSession('srs_review', dueReview.level)
                : startLesson(nextEnLesson.unit, nextEnLesson.lesson)
            }
          >
            {dueReview.due > 0 ? (
              <>
                <Zap size={15} /> Повторить ({dueReview.due})
              </>
            ) : (
              <>
                <Sparkles size={15} /> Продолжить: {nextEnLesson.lesson.title}
              </>
            )}
          </button>
        </div>

        <details className="lang-progress-details" open={showEnSkills||undefined}>
          <summary>Прогресс по навыкам</summary>
        <div className="lang-stat-grid">
          <div><div className="lang-kicker">Чтение</div><strong>{enCompletedReadings.length}/{ENGLISH_READINGS.length}</strong><div style={{fontSize:12,color:'var(--text-secondary)'}}>Тексты</div></div>
          <div><div className="lang-kicker">Письмо</div><strong>{enCompletedWritings.length}/{ENGLISH_WRITINGS.length}</strong><div style={{fontSize:12,color:'var(--text-secondary)'}}>Задания</div></div>
          <div><div className="lang-kicker">Повтор</div><strong>{dueReview.due}</strong><div style={{fontSize:12,color:'var(--text-secondary)'}}>По расписанию</div></div>
          <div><div className="lang-kicker">Словарь</div><strong>{progress.learnedWordIds.length}</strong><div style={{fontSize:12,color:'var(--text-secondary)'}}>Отмечено</div></div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" style={{justifySelf:'start'}} aria-expanded={showEnSkills} aria-controls="english-skill-xp" onClick={()=>setShowEnSkills(v=>!v)}>{showEnSkills?'Скрыть статистику XP':'Статистика XP по навыкам'}</button>
        {showEnSkills && (
          <div id="english-skill-xp" className="lang-stat-grid" style={{ gap: 10, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
            {skillEntries.map((s) => (
              <div key={s.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 3 }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{s.label}</span>
                  <span className="mono" style={{ color: 'var(--text-muted)' }}>{s.value}</span>
                </div>
                <div className="progress-track" style={{ height: 5 }}>
                  <div style={{ height: '100%', borderRadius: 999, width: `${Math.max(4, (s.value / maxSkillVal) * 100)}%`, background: s.color }} />
                </div>
              </div>
            ))}
          </div>
        )}
        </details>
      </section>
      <EnglishVoiceEntry detailed source="course" level={currentLevelUnit.cefr} accent={progress.accent} disabled={launchingDynamic} onOpen={openEnglishVoice}/>
      </>}


      {/* ПУТЬ ОБУЧЕНИЯ */}
      {innerTab === 'path' && (
        <div className="lang-path">
          <div className="lang-section-intro"><span className="lang-kicker">Маршрут</span><h2>Уроки по уровням</h2><p>Продолжайте путь по порядку или откройте нужную ступень. Пройденные уроки можно повторить.</p></div>
          <nav className="lang-control-row" aria-label="Перейти к уровню">{ENGLISH_UNITS.map(u=><button type="button" className={`btn btn-sm ${u.cefr===currentLevelUnit.cefr?'btn-primary':'btn-secondary'}`} key={u.id} onClick={()=>document.getElementById('en-unit-'+u.id)?.scrollIntoView({block:'start'})}>{u.cefr}</button>)}</nav>
          {ENGLISH_UNITS.map((unit, uIdx) => {
            const unitUnlocked = uIdx <= progress.unlockedUnitIndex;
            const unitDoneCount = unit.lessons.filter(
              (l) => progress.completedLessons[l.id] !== undefined,
            ).length;
            const wordCount = manifest.levels[unit.cefr]?.count ?? 1000;

            return (
              <section key={unit.id} id={'en-unit-'+unit.id} className="lang-unit">
                <div
                  className="card lang-unit-heading" data-unlocked={unitUnlocked}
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
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <span className="badge mono lang-level">
                        {unit.cefr}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {unitDoneCount}/{unit.lessons.length} уроков • {wordCount.toLocaleString('ru-RU')} слов
                      </span>
                      {!unitUnlocked && <span className="badge"><Lock size={11} /> Закрыто</span>}
                    </div>
                    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{unit.title}</h2>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>{unit.subtitle}</p>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
                        Открыть
                      </button>
                    )}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setGuideModalUnit(unit)}>
                      <BookOpen size={14} /> Правила
                    </button>
                  </div>
                </div>

                <div className="lang-unit-lessons">
                  {unit.lessons.map((lesson, lIdx) => {
                    const bestAcc = progress.completedLessons[lesson.id];
                    const isDone = bestAcc !== undefined;
                    const prevDone =
                      lIdx === 0 || progress.completedLessons[unit.lessons[lIdx - 1].id] !== undefined;
                    const canPlay = unitUnlocked && (isDone || prevDone);
                    // Keep lesson cards within narrow viewports; indentation is decorative.

                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        disabled={!canPlay}
                        onClick={() => startLesson(unit, lesson)}
                        className="card lang-lesson-card" data-done={isDone}
                        style={{
                          width: '100%',
                          maxWidth: 460,
                          marginInline: 'auto',
                          padding: '14px 18px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 14,
                          textAlign: 'left',
                          cursor: canPlay ? 'pointer' : 'not-allowed',
                          opacity: canPlay ? 1 : 0.55,
                          borderColor: isDone ? 'var(--success-border)' : canPlay ? unit.border : 'var(--border)',
                        }}
                      >
                        <div className="lang-lesson-icon"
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
                          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{lesson.desc}</div>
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

      {/* Словарь, диалоги и грамматика используют единый статус озвучки. */}
      {(innerTab==='vocab'||innerTab==='grammar'||(innerTab==='dialogues'&&enPracticeSub!=='dialogues'))&&<EnglishSpeechStatus accent={progress.accent} compact/>}

      {/* Словарь и интервальные карточки */}
      {innerTab === 'vocab' && (
        <EnglishVocabLab
          manifest={manifest}
          initialLevel={currentLevelUnit.cefr}
          suspended={Boolean(voiceContext)}
          srsMap={srsMap}
          learnedIds={progress.learnedWordIds}
          accent={progress.accent}
          onSpeak={playText}
          onGradeWord={gradeWord}
          onToggleLearned={toggleLearnedWord}
          onStartDynamicSession={(kind, cefr, items) => void launchDynamicSession(kind, cefr, items)}
        />
      )}

      {/* ПРАКТИКА: диалоги, чтение, письмо */}
      {innerTab === 'dialogues' && (
        <div className="lang-practice">
          <div className="lang-section-intro"><span className="lang-kicker">Применяйте изученное</span><h2>Практика языка</h2><p>Выберите навык и ступень. Самостоятельные задания доступны независимо от маршрута уроков.</p></div>
          <label className="lang-control-row">
            Уровень практики
            <select className="input" style={{width:'auto'}} value={practiceLevel} onChange={event => setPracticeLevel(event.target.value as CefrLevel | 'all')}>
              <option value="all">Все уровни</option>
              {CEFR_ORDER.map(level => <option key={level} value={level}>{level === 'A0' ? 'A0 · первые шаги' : level}</option>)}
            </select>
          </label>
          <div className="lang-practice-controls">
            <button
              type="button"
              className={`btn btn-sm ${enPracticeSub === 'dialogues' ? 'btn-primary' : 'btn-secondary'}`}
              aria-pressed={enPracticeSub === 'dialogues'} onClick={() => setEnPracticeSub('dialogues')}
            >
              Диалоги и речь ({practiceDialogues.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${enPracticeSub === 'reading' ? 'btn-primary' : 'btn-secondary'}`}
              aria-pressed={enPracticeSub === 'reading'} onClick={() => setEnPracticeSub('reading')}
            >
              Чтение ({practiceReadings.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${enPracticeSub === 'writing' ? 'btn-primary' : 'btn-secondary'}`}
              aria-pressed={enPracticeSub === 'writing'} onClick={() => setEnPracticeSub('writing')}
            >
              Письмо ({practiceWritings.length})
            </button>
          </div>

          <PhraseQueue scope={learnerScope} locale="en" startDue={reviewTarget==='en'}/>
          <EnglishVoiceEntry detailed source="practice" level={practiceLevel==='all'?currentLevelUnit.cefr:practiceLevel} accent={progress.accent} disabled={launchingDynamic} onOpen={openEnglishVoice}/>
          {enPracticeSub === 'dialogues' && (
            <EnglishDialoguesLab
              key={practiceLevel+':'+progress.accent} dialogues={practiceDialogues}
              accent={progress.accent}
              suspended={Boolean(voiceContext)}
              onSpeakingReward={(xp) => {
                if(voiceOpenRef.current)return;
                updateProgress((prev) => ({
                  ...prev,
                  xp: prev.xp + xp,
                  dailyXp: prev.dailyXp + xp,
                  skillXp: { ...prev.skillXp, speaking: prev.skillXp.speaking + xp },
                  ...recordEnglishStudyStreak(prev),
                }));
              }}
              onToast={onToast}
            />
          )}

          {enPracticeSub === 'reading' && (
            <LanguageReadingLab
              key={practiceLevel} passages={practiceReadings}
              accentCode={progress.accent}
              showReading={false}
              completedIds={enCompletedReadings}
              accentColor="#0b5d6b"
              onComplete={(id) => {
                setEnCompletedReadings((prev) => {
                  const next = prev.includes(id) ? prev : [...prev, id];
                  try { window.localStorage.setItem(accountOrLegacy(learnerScope,'spriq_en_readings_v1','language','en:readings'), JSON.stringify(next)); } catch { /* ignore */ }
                  return next;
                });
                updateProgress((prev) => ({
                  ...prev,
                  xp: prev.xp + 25,
                  dailyXp: prev.dailyXp + 25,
                  ...recordEnglishStudyStreak(prev),
                }));
              }}
            />
          )}

          {enPracticeSub === 'writing' && (
            <LanguageWritingLab
              key={practiceLevel} learnerScope={learnerScope} prompts={practiceWritings}
              accentCode={progress.accent}
              completedIds={enCompletedWritings}
              accentColor="#0b5d6b"
              onComplete={(id) => {
                setEnCompletedWritings((prev) => {
                  const next = prev.includes(id) ? prev : [...prev, id];
                  try { window.localStorage.setItem(accountOrLegacy(learnerScope,'spriq_en_writings_v1','language','en:writings'), JSON.stringify(next)); } catch { /* ignore */ }
                  return next;
                });
                updateProgress((prev) => ({
                  ...prev,
                  xp: prev.xp + 30,
                  dailyXp: prev.dailyXp + 30,
                  ...recordEnglishStudyStreak(prev),
                }));
              }}
            />
          )}
        </div>
      )}

      {/* СПРАВОЧНИК ГРАММАТИКИ */}
      {innerTab === 'grammar' && (
        <div className="lang-grammar">
          <div className="lang-section-intro"><span className="lang-kicker">Справочник</span><h2>Грамматика по уровням</h2><p>Найдите правило, изучите формулу и прослушайте примеры. Затем примените правило в уроке.</p></div>
          <div className="lang-filterbar">
            <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
              <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: 11 }} />
              <input
                className="input"
                style={{ paddingLeft: 32 }}
                aria-label="Поиск грамматического правила" value={grammarQuery}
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

          {!filteredGrammarUnits.length&&<div className="lang-empty"><p>По вашему запросу правила не найдены.</p><button type="button" className="btn btn-secondary" onClick={()=>{setGrammarQuery('');setGrammarFilter('ALL')}}>Сбросить фильтры</button></div>}
          {filteredGrammarUnits.map(({ unit, rules }) => (
            <div key={unit.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="badge mono lang-level">{unit.cefr}</span>
                  <strong style={{ fontSize: 16 }}>{unit.title}</strong>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => startLesson(unit, unit.lessons[0])}
                >
                  Отработать в уроке →
                </button>
              </div>
              {rules.map((rule) => (
                <GrammarRuleCard key={rule.title} rule={rule} color={unit.color} onSpeak={playText} />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* ТЕСТ УРОВНЯ */}
      {innerTab === 'placement' && (
        <div style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
          {plResult ? (
            <div className="card" style={{ textAlign: 'center', padding: '32px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
              <Compass size={38} color="var(--accent)" />
              <div className="badge badge-accent mono">Рекомендуемый старт: {plResult.cefr}</div>
              <h2 ref={placementHeading} tabIndex={-1} style={{ margin: 0, fontSize: 22 }}>
                Верных ответов: {plResult.score}/{PLACEMENT_TEST_QUESTIONS.length}
              </h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14, maxWidth: 460 }}>
                Мы открыли все ступени до <strong>{plResult.cefr}</strong> включительно. Вы можете
                сразу перейти к урокам или тренировке лексики. Это ориентир по короткому тесту: он не оценивает свободную речь и письмо и не подтверждает уровень CEFR.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={() => setInnerTab('path')}>
                  К пути обучения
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
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Подбор стартовой ступени</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
                <h2 ref={placementHeading} tabIndex={-1} style={{ margin: 0, fontSize: 19 }}>{q.prompt}</h2>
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

      {/* МОДАЛКА ГРАММАТИКИ */}
      {guideModalUnit && (
        <div
          className="lang-modal"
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
            className="card lang-modal-panel" ref={grammarDialog} role="dialog" aria-modal="true" aria-label="Справочник грамматики" tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 680, maxHeight: '85vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge lang-level mono">
                  {guideModalUnit.cefr}
                </span>
                <strong style={{ fontSize: 18 }}>Справочник: {guideModalUnit.title}</strong>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Закрыть справочник" onClick={() => setGuideModalUnit(null)}>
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
    <div className="card lang-grammar-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ margin: 0, fontSize: 16.5, color }}>{rule.title}</h3>
      {rule.formula && (
        <div className="card-subtle mono lang-formula" style={{ fontSize: 12.5, padding: '8px 12px' }}>
          {rule.formula}
        </div>
      )}
      <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
        {rule.explanation}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {rule.examples.map((ex) => (
          <div key={ex.en} className="card-subtle lang-grammar-example" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 12px' }}>
            <div style={{ fontSize: 13.5 }}>
              <strong lang="en">{ex.en}</strong>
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
