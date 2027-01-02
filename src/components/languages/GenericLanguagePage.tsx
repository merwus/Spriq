import {useVisibleNow} from '../useVisibleNow';
import {saveLastLearningSpot} from '../../services/resumeTracker';
import {watchStudyKeys} from '../../services/privateStudyKey.ts';
import './languageWorkspace.css';
import { useDialogFocus } from '../useDialogFocus';
import { worldMethod } from '../../data/languages/worldMethod.ts';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Lock,
  MessageCircle,
  RotateCcw,
  Settings2,
  Sparkles,
  Square,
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
  gradeWorldWord, worldLangKey,
  loadWorldLangProgress,
  loadWorldSrs,
  saveWorldLangProgress,
  summarizeWorldSrs,
  type LangWordSrsMap,
} from '../../services/multiLangSrs';
import {
  checkTypedAnswer,
  speakLangText,
  stopLangSpeech,
} from '../../services/multiLangSpeech';
import { getSpeechPlaybackState, subscribeSpeechPlayback } from '../../services/speechPlayback';
import { stopActivePronunciationCapture } from '../../services/pronunciationRecorder';

import {PhraseQueue} from './ConversationRecap';
import {hasDuePhrase} from '../../services/conversationReview';
import { LanguageReadingLab } from './LanguageReadingLab';
import { LanguageSpecialDrill } from './LanguageSpecialDrill';
import { LanguageWritingLab } from './LanguageWritingLab';
import { WorldPronunciationButton, WorldPronunciationPanel, WorldVoiceNotice, vocabularyPronunciationTarget, type WorldPronunciationTarget } from './WorldPronunciation';

interface GenericLanguagePageProps {
  review?:boolean;
  resumeLessonId?:string;
  onConsumeResume?:()=>void;
  learnerScope?: string;
  pack: WorldLanguagePack;
  onBack: () => void;
  onLessonSolved: (lessonId: string, xp: number) => void;
  onToast?: (msg: string) => void;
}

type MainTab = 'path' | 'vocab' | 'practice' | 'grammar';
type PracticeSubTab = 'reading' | 'dialogues' | 'writing' | 'drill';
type VoiceEntry = {source:'overview'|'practice'|'lesson';level:string;topic?:string};
const VoiceConversation=lazy(()=>import('./VoiceConversation').then(module=>({default:module.VoiceConversation})));

export function GenericLanguagePage({
  learnerScope='guest',review=false,resumeLessonId,onConsumeResume,
  pack,
  onBack,
  onLessonSolved,
  onToast,
}: GenericLanguagePageProps) {
  const { meta, units, dialogues, readings, writings, placement, specialDrill } = pack;
  const defaultAccent = meta.accents[0].code;

  const [progress, setProgress] = useState(() => loadWorldLangProgress(meta.id, defaultAccent,learnerScope));
  const [srsMap, setSrsMap] = useState<LangWordSrsMap>(() => loadWorldSrs(meta.id,learnerScope));
  useEffect(()=>watchStudyKeys(learnerScope,[worldLangKey(meta.id,'prog',learnerScope),worldLangKey(meta.id,'srs',learnerScope)],()=>{
    setProgress(loadWorldLangProgress(meta.id,defaultAccent,learnerScope));setSrsMap(loadWorldSrs(meta.id,learnerScope));
  }),[meta.id,defaultAccent,learnerScope]);
  const [reviewMode]=useState(()=>review?(hasDuePhrase(learnerScope,meta.id)?'phrases':Object.values(srsMap).some(w=>w.dueAt<=Date.now())?'words':null):null);
  const [tab, setTab] = useState<MainTab>(reviewMode==='phrases'?'practice':reviewMode==='words'?'vocab':'path');
  const [practiceTab, setPracticeTab] = useState<PracticeSubTab>(
    specialDrill && specialDrill.length > 0 ? 'drill' : 'reading',
  );
  const [practiceLevel, setPracticeLevel] = useState('ALL');
  const levelFits = (item: {level: string}) => practiceLevel === 'ALL' || item.level === practiceLevel;
  const levelReadings = readings.filter(levelFits);
  const levelWritings = writings.filter(levelFits);
  const levelDialogues = dialogues.filter(levelFits);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceEntry,setVoiceEntry]=useState<VoiceEntry|null>(null);
  const voiceReturn=useRef<string|null>(null);
  const voiceHeading=useRef<HTMLHeadingElement>(null);
  function openVoiceConversation(source:VoiceEntry['source'],level:string,topic?:string) {
    // Drop any unfinished microphone sample and model audio before changing surfaces.
    stopLangSpeech();
    stopActivePronunciationCapture();
    setPlayingDialogueLine(null);
    setPronunciationTarget(null);
    setSettingsOpen(false);
    voiceReturn.current='world-voice-open-'+source;
    setVoiceEntry({source,level,topic});
  }
  function closeVoiceConversation(){
    stopLangSpeech();
    stopActivePronunciationCapture();
    setVoiceEntry(null);
  }
  useLayoutEffect(()=>{
    if(voiceEntry){
      voiceHeading.current?.focus({preventScroll:true});
      return;
    }
    const target=voiceReturn.current;
    if(!target)return;
    // The chosen course/lesson surface has committed. Restore keyboard focus
    // now, not on a delayed animation frame that may be throttled.
    const element=document.querySelector<HTMLElement>('[data-testid="'+target+'"]');
    element?.focus({preventScroll:true});
    voiceReturn.current=null;
  },[voiceEntry]);

  const [showPlacement, setShowPlacement] = useState(false);
  const [grammarModalUnit, setGrammarModalUnit] = useState<WorldLevelUnit | null>(null);
  const grammarDialog = useDialogFocus(Boolean(grammarModalUnit), () => setGrammarModalUnit(null));
  const placementDialog = useDialogFocus(showPlacement, () => setShowPlacement(false));
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const placementFocus = useRef<HTMLHeadingElement>(null);
  const placementWasOpen = useRef(false);
  const previousPlacementStep = useRef<string|null>(null);
  // Opening the placement test removes the settings menu (its immediate opener).
  // Restore focus to the persistent settings trigger when the modal closes.
  useEffect(()=>{
    if(!showPlacement&&placementWasOpen.current)settingsTrigger.current?.focus({preventScroll:true});
    placementWasOpen.current=showPlacement;
  },[showPlacement]);
  const [pronunciationTarget,setPronunciationTarget]=useState<WorldPronunciationTarget|null>(null);
  const closePronunciation=()=>{stopLangSpeech();setPronunciationTarget(null);};
  const pronunciationDialog=useDialogFocus(Boolean(pronunciationTarget),closePronunciation);
  function openPronunciation(target:WorldPronunciationTarget){
    stopLangSpeech();setPlayingDialogueLine(null);setPronunciationTarget(target);
  }
  const [grammarLevel,setGrammarLevel] = useState('ALL');
  const [grammarQuery,setGrammarQuery] = useState('');
  const grammarUnits = units.filter(u=>grammarLevel==='ALL'||u.level===grammarLevel)
    .map(u=>({...u,grammarGuide:u.grammarGuide.filter(r=>(r.title+' '+r.explanation+' '+(r.formula??'')).toLowerCase().includes(grammarQuery.trim().toLowerCase()))}))
    .filter(u=>u.grammarGuide.length>0);

  // Vocab JSON
  const [vocab, setVocab] = useState<WorldVocabItem[]>(pack.themeVocab ?? []);
  const [vocabLevel, setVocabLevel] = useState<string>('ALL');
  const [vocabQuery, setVocabQuery] = useState('');
  const [vocabTopic,setVocabTopic]=useState('ALL');
  const [vocabPage,setVocabPage]=useState(0);
  const topics = useMemo(()=>Array.from(new Set(vocab.map(v=>v.topic).filter((t):t is string=>Boolean(t)))).sort((a,b)=>a.localeCompare(b,'ru')),[vocab]);
  const [vocabMode, setVocabMode] = useState<'list' | 'cards'>(reviewMode==='words'?'cards':'list');
  const [dueOnly, setDueOnly] = useState(reviewMode==='words');
  const [cardIdx, setCardIdx] = useState(0);
  const [revealedId,setRevealedId]=useState<string|null>(null);

  // Dialogue audio state
  const [activeDlgId, setActiveDlgId] = useState(dialogues[0]?.id ?? '');
  const [playingDialogueLine,setPlayingDialogueLine]=useState<string|null>(null);
  const voicePlayback=useSyncExternalStore(subscribeSpeechPlayback,getSpeechPlaybackState,getSpeechPlaybackState);
  const voiceActive=voicePlayback.phase==='loading'||voicePlayback.phase==='playing';
  function playDialogueLine(key:string,phrase:string){
    if(playingDialogueLine===key&&voiceActive){stopLangSpeech();setPlayingDialogueLine(null);return;}
    setPlayingDialogueLine(key);
    const clear=()=>setPlayingDialogueLine(old=>old===key?null:old);
    if(!speakLangText(phrase,progress.accentCode,1,clear,reason=>{clear();onToast?.(reason)}))clear();
  }
  const [hideDlgText, setHideDlgText] = useState(false);
  const [hideDlgRu, setHideDlgRu] = useState(false);

  // Placement state
  const [plIdx, setPlIdx] = useState(0);
  const [plAnswers, setPlAnswers] = useState<Record<string, number>>({});
  const [plDone, setPlDone] = useState(false);
  // Next is disabled after advancing; on the last question it is also removed.
  // Move focus intentionally to the new question/result instead of leaving it on BODY.
  useLayoutEffect(()=>{
    if(!showPlacement){previousPlacementStep.current=null;return;}
    const current=plDone?'result':'question:'+plIdx;
    if(previousPlacementStep.current!==null&&previousPlacementStep.current!==current)placementFocus.current?.focus();
    previousPlacementStep.current=current;
  },[showPlacement,plIdx,plDone]);

  // Active Lesson session
  const [session, setSession] = useState<{
    unit: WorldLevelUnit;
    lesson: WorldLesson;
    idx: number;
    correct: number;
    speechMatches:number;
    typedSpeechAnswers:number;
    skippedSpeech:number;
    finished: boolean;
  } | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [pickedOrder, setPickedOrder] = useState<number[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedKeys, setMatchedKeys] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; almost?: boolean; text: string; right: string; mode?:'speech'|'typed'|'skipped' } | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const nextExerciseRef=useRef<HTMLButtonElement>(null);
  useEffect(()=>{stopLangSpeech();setPlayingDialogueLine(null);return()=>stopLangSpeech();},[tab,practiceTab,practiceLevel,vocabMode,cardIdx,activeDlgId,progress.accentCode]);
  useEffect(()=>{if(feedback)nextExerciseRef.current?.focus({preventScroll:true});},[feedback]);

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
    };
  }, [pack.vocabUrl, pack.themeVocab]);

  const [now]=useVisibleNow();
  const day=new Date(now).toISOString().slice(0,10);
  useEffect(()=>{setProgress(prev=>prev.dailyDate===day?prev:{...prev,dailyDate:day,dailyXp:0});},[day]);
  function updateProg(fn: (prev: typeof progress) => typeof progress) {
    setProgress((prev) => {
      const currentDay=new Date().toISOString().slice(0,10);
      const next = fn(prev.dailyDate===currentDay?prev:{...prev,dailyDate:currentDay,dailyXp:0});
      saveWorldLangProgress(meta.id, next,learnerScope);
      return next;
    });
  }

  const allLessonsCount = units.reduce((s, u) => s + u.lessons.length, 0);
  const completedLessonsCount = Object.keys(progress.completedLessons).length;
  const srsSummary = useMemo(() => summarizeWorldSrs(srsMap), [srsMap,now]);
  const dailyPct = Math.min(100, Math.round((progress.dailyXp / progress.dailyGoal) * 100));

  const currentLevelIndex=Math.min(units.length-1,Math.max(0,progress.unlockedUnitIndex));
  const currentUnit=units[currentLevelIndex]??units[0];
  const nextLessonPair = useMemo(() => {
    // Placement/manual level selection must not be overridden by an earlier unfinished lesson.
    for (const u of [currentUnit,...units.slice(0,currentLevelIndex).reverse()]) {
      for (const l of u.lessons) {
        if (progress.completedLessons[l.id] === undefined) return { unit: u, lesson: l };
      }
    }
    return { unit: currentUnit, lesson: currentUnit.lessons[0] };
  }, [units,currentUnit,currentLevelIndex,progress.completedLessons]);

  const filteredVocab = useMemo(() => {
    const q = vocabQuery.trim().toLowerCase();
    return vocab.filter((v) => {
      if (vocabLevel !== 'ALL' && v.level !== vocabLevel) return false;
      if(vocabTopic!=='ALL' && v.topic!==vocabTopic)return false;
      if (!q) return true;
      return (
        v.word.toLowerCase().includes(q) || (v.topic ?? '').toLowerCase().includes(q) ||
        v.ru.toLowerCase().includes(q) ||
        (v.reading ?? '').toLowerCase().includes(q)
      );
    });
  }, [vocab, vocabLevel, vocabQuery,vocabTopic]);
  const vocabPages=Math.max(1,Math.ceil(filteredVocab.length/24));
  const safeVocabPage=Math.min(vocabPage,vocabPages-1);
  const shownVocab=filteredVocab.slice(safeVocabPage*24,safeVocabPage*24+24);

  const dueCards = filteredVocab.filter(w => srsMap[w.id]?.dueAt <= now).sort((a,b) => srsMap[a.id].dueAt - srsMap[b.id].dueAt);
  const cardQueue = dueOnly ? dueCards : filteredVocab;
  function resetEx() {
    setShowTranscript(false);
    setChoice(null);
    setTyped('');
    setPickedOrder([]);
    setSelectedLeft(null);
    setMatchedKeys([]);
    setFeedback(null);
    stopLangSpeech();
  }

  function startLesson(unit: WorldLevelUnit, lesson: WorldLesson) {
    saveLastLearningSpot({route:'learning',learningSection:'languages',language:{id:meta.id,lessonId:lesson.id},label:meta.name,subtitle:unit.level+': '+lesson.title},learnerScope);
    resetEx();
    setSession({ unit, lesson, idx: 0, correct: 0, speechMatches:0,typedSpeechAnswers:0,skippedSpeech:0,finished: false });
  }

  const appliedResume=useRef<string|null>(null);
  useEffect(()=>{if(!resumeLessonId||appliedResume.current===resumeLessonId)return;appliedResume.current=resumeLessonId;
    const unit=units.find(u=>u.lessons.some(l=>l.id===resumeLessonId)),lesson=unit?.lessons.find(l=>l.id===resumeLessonId);
    if(unit&&lesson)startLesson(unit,lesson);else onToast?.('Этот урок изменился. Открыта программа языка.');
    onConsumeResume?.();
  },[resumeLessonId]);
  const curEx: WorldExercise | undefined = session?.lesson.exercises[session.idx];
  const promptRef=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(curEx&&!session?.finished)promptRef.current?.focus();},[curEx?.id,session?.finished]);
  const orderBank = useMemo(() => {
    if (!curEx || curEx.type !== 'order') return [];
    return [...curEx.tokens, ...(curEx.distractors ?? [])].sort((a, b) => a.localeCompare(b));
  }, [curEx]);

  const matchingChoices=useMemo(()=>{if(curEx?.type!=='match')return [];
    const pairs=[...curEx.pairs];let seed=2166136261;for(const c of curEx.id)seed=Math.imul(seed^c.charCodeAt(0),16777619);
    for(let i=pairs.length-1;i>0;i--){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;const j=(seed>>>0)%(i+1);[pairs[i],pairs[j]]=[pairs[j],pairs[i]];}
    if(pairs.length>1&&pairs.every((p,i)=>p===curEx.pairs[i]))pairs.push(pairs.shift()!);return pairs;
  },[curEx]);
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
      const checked=Math.max(0,session.lesson.exercises.length-session.skippedSpeech);
      const earnedXp=Math.round(session.lesson.xp*checked/Math.max(1,session.lesson.exercises.length));
      if(checked>0)updateProg((prev) => ({
        ...prev,
        xp: prev.xp + earnedXp,
        dailyXp: prev.dailyXp + earnedXp,
        completedLessons: {
          ...prev.completedLessons,
          [session.lesson.id]: Math.max(prev.completedLessons[session.lesson.id] ?? 0, acc),
        },
        unlockedUnitIndex: session.unit.lessons.every(l=>l.id===session.lesson.id||prev.completedLessons[l.id]!==undefined)?Math.max(prev.unlockedUnitIndex,Math.min(units.length-1,uIdx+1)):prev.unlockedUnitIndex,
        ...bumpWorldStreak(prev),
      }));
      if(checked>0)onLessonSolved(`${meta.id}_${session.lesson.id}`,earnedXp);
      setSession({ ...session, finished: true });
      resetEx();
    } else {
      setSession({ ...session, idx: session.idx + 1 });
      resetEx();
    }
  }


  // A separate conversation surface unmounts any lesson/word recording widget.
  // The actual lesson state above remains unchanged; conversation turns earn no course XP.
  if(voiceEntry) return (
    <section className="language-workspace lang-voice-conversation-workspace" aria-label="Разговорная практика"
      data-testid="world-voice-workspace" data-locale={progress.accentCode} data-level={voiceEntry.level}
      onKeyDown={event=>{if(event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();closeVoiceConversation();}}}>
      <header className="card lang-voice-conversation-head">
        <button type="button" className="btn btn-secondary btn-sm" data-testid="world-voice-back" onClick={closeVoiceConversation}>
          <ArrowLeft size={16}/> {voiceEntry.source==='lesson'?'Вернуться к уроку':voiceEntry.source==='practice'?'К практике':'К курсу'}
        </button>
        <div className="lang-section-intro">
          <span className="lang-kicker"><span lang={meta.id}>{meta.nativeName}</span> · {voiceEntry.level}</span>
          <h1 className="lang-display" ref={voiceHeading} tabIndex={-1}>{meta.name}: разговорная практика</h1>
          {voiceEntry.topic&&<p>{voiceEntry.source==='lesson'?(session?.finished?'Завершённый урок':'Урок на паузе'):'Просматривали'}: {voiceEntry.topic}. Сценарий разговора выберите в тренажёре.</p>}
          <p>Свободный диалог голосом или текстом. Он не меняет результаты курса и не начисляет XP.</p>
        </div>
      </header>
      <Suspense fallback={<div className="card lang-empty" role="status">Загружаем разговорную практику…</div>}>
        <VoiceConversation learnerScope={learnerScope} key={progress.accentCode+':'+voiceEntry.level} locale={progress.accentCode}
          level={voiceEntry.level} courseTitle={meta.name} onClose={closeVoiceConversation}/>
      </Suspense>
    </section>
  );

  // ===== Полноэкранный плеер урока =====
  if (session) {
    if (session.finished) {
      const acc = Math.round((session.correct / session.lesson.exercises.length) * 100);
      return (
        <div className="language-workspace lang-result card" style={{ maxWidth: 500, margin: '24px auto', textAlign: 'center', padding: '36px 24px', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
          <Award size={40} color="var(--success)" />
          <span className="badge badge-accent mono">{session.unit.level} • Урок завершён</span>
          <h2 style={{ margin: 0, fontSize: 22 }}>{session.lesson.title}</h2>
          <div style={{ display: 'flex', gap: 16 }}>
            <span className="badge badge-success mono">Точность: {acc}%</span>
            <span className="badge mono">+{Math.round(session.lesson.xp*(session.lesson.exercises.length-session.skippedSpeech)/Math.max(1,session.lesson.exercises.length))} XP</span>
          </div>
          {(session.speechMatches+session.typedSpeechAnswers+session.skippedSpeech)>0&&<div className="card-subtle" style={{fontSize:13.5,lineHeight:1.55,textAlign:'left'}}><strong>Речевая практика</strong><div>Совпали распознанные слова: {session.speechMatches}</div><div>Текстовая альтернатива: {session.typedSpeechAnswers}</div><div>Пропущено: {session.skippedSpeech}</div><div style={{color:'var(--text-secondary)'}}>Оценка фонетики и акцента не проводилась.</div></div>}
          <button type="button" className="btn btn-secondary" data-testid="world-voice-open-lesson"
            onClick={()=>openVoiceConversation('lesson',session.unit.level,session.lesson.title)}>
            <MessageCircle size={16}/> Диалог с ИИ
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ background: meta.accentColor, borderColor: meta.accentColor }}
            onClick={() => {stopLangSpeech();setSession(null);}}
          >
            К курсу
          </button>
        </div>
      );
    }

    if (!curEx) return null;
    const pct = Math.round(((session.idx) / session.lesson.exercises.length) * 100);

    return (
      <div className="language-workspace lang-session">
        <div className="lang-session-toolbar" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => {stopLangSpeech();setSession(null);}} aria-label="Закрыть">
            <X size={20} />
          </button>
          <div className="progress-track" role="progressbar" aria-label="Ход урока" aria-valuenow={session.idx} aria-valuemin={0} aria-valuemax={session.lesson.exercises.length} style={{ flex: 1, height: 8 }}>
            <div style={{ height: '100%', width: `${Math.max(6, pct)}%`, background: meta.accentColor, borderRadius: 999 }} />
          </div>
          <span className="badge mono">{session.idx + 1}/{session.lesson.exercises.length}</span>
        </div>

        <div key={curEx.id} className="card lang-exercise" style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '24px 22px' }}>
          <div className="lang-control-row lang-lesson-context"><span className="badge lang-level">{session.unit.level}</span><span className="lang-kicker">{session.lesson.title}</span>
            <button type="button" className="btn btn-secondary btn-sm lang-lesson-voice" data-testid="world-voice-open-lesson"
              title="Поставить урок на паузу; незавершённая запись отменится" aria-label="Диалог с ИИ, поставить урок на паузу"
              onClick={()=>openVoiceConversation('lesson',session.unit.level,session.lesson.title)}>
              <MessageCircle size={15}/> Диалог с ИИ
            </button>
          </div>
          <h2 className="lang-question-title" ref={promptRef} tabIndex={-1}>{curEx.prompt}</h2>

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
                  {curEx.type === 'listen'&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>speakLangText(curEx.targetText!,progress.accentCode,.72)}>Медленно</button>}
                </div>
              )}
              {curEx.targetText&&<WorldVoiceNotice locale={progress.accentCode} compact/>}
              {curEx.type === 'listen' && curEx.targetText && <details open={showTranscript} onToggle={e => setShowTranscript(e.currentTarget.open)}>
                <summary style={{cursor: 'pointer'}}>Не могу слушать · текст реплики</summary>
                <p lang={progress.accentCode}>{curEx.targetText}</p>
              </details>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {curEx.options.map((opt, oi) => (
                  <button
                    key={oi}
                    type="button" className="lang-choice" aria-pressed={choice===oi} data-correct={Boolean(feedback)&&oi===curEx.correctIndex} data-wrong={Boolean(feedback)&&choice===oi&&!feedback?.ok}
                    disabled={Boolean(feedback)}
                    onClick={() => setChoice(oi)}
                    style={{
                      textAlign: 'left',
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-md)',
                      border: `1.5px solid ${feedback&&oi===curEx.correctIndex?'var(--success-border)':feedback&&choice===oi&&!feedback.ok?'var(--danger-border)':choice===oi?'var(--accent)':'var(--border)'}`,
                      background: feedback&&oi===curEx.correctIndex?'var(--success-soft)':feedback&&choice===oi&&!feedback.ok?'var(--danger-soft)':choice===oi?'var(--accent-soft)':'var(--surface)',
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
                  className="input mono" aria-label="Пропущенное слово" lang={meta.id}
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
                      style={{ background: meta.softBg, borderColor: meta.border, color: 'var(--accent)' }}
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
            <div className="grid-2 lang-match-grid" style={{ gap: 10 }}>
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
                {matchingChoices.map((p) => {
                  const done = matchedKeys.includes(p.target);
                  return (
                    <button
                      key={p.target}
                      type="button"
                      disabled={done}
                      className="btn btn-secondary"
                      style={{ opacity: done ? 0.5 : 1 }}
                      onClick={() => {
                        if (!selectedLeft) return;
                        const selectedPair=curEx.pairs.find(pair=>pair.target===selectedLeft);
                        if (selectedPair?.ru === p.ru) {
                          const next = [...matchedKeys, selectedLeft];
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
            <WorldPronunciationPanel key={curEx.id+':'+progress.accentCode}
              text={curEx.phrase} reading={progress.showReading?curEx.reading:undefined} ru={curEx.translationRu}
              locale={progress.accentCode} label="Речевая практика" disabled={Boolean(feedback)}
              onResult={result=>{
                if(feedback)return;
                if(result.outcome==='matched'){
                  setFeedback({ok:true,mode:'speech',text:'Распознанные слова совпали с образцом. Это не оценка произношения. '+curEx.explanation,right:curEx.phrase});
                  setSession(previous=>previous?{...previous,correct:previous.correct+1,speechMatches:previous.speechMatches+1}:previous);
                }else if(result.outcome==='skipped'){
                  setFeedback({ok:false,mode:'skipped',text:'Речевая практика пропущена без зачёта распознавания. Вы можете вернуться к заданию при повторе урока.',right:curEx.phrase});
                  setSession(previous=>previous?{...previous,skippedSpeech:previous.skippedSpeech+1}:previous);
                }
                // Wrong, inconclusive and silent attempts remain on this exercise for another try.
              }}
              onTypedSuccess={almost=>{
                if(feedback)return;
                setFeedback({ok:true,almost,mode:'typed',text:'Зачтено как текстовое упражнение: '+(almost?'написание принято с уточнением — '+curEx.phrase+'. ':'написание совпало. ')+'Произношение не оценивалось. '+curEx.explanation,right:curEx.phrase});
                setSession(previous=>previous?{...previous,correct:previous.correct+1,typedSpeechAnswers:previous.typedSpeechAnswers+1}:previous);
              }}
            />
          )}
        </div>

        {feedback ? (
          <div
            className="card lang-feedback" data-outcome={feedback.ok?'correct':feedback.mode==='skipped'?'skipped':'wrong'} role="status" aria-live="polite"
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
                {feedback.mode==='speech'?'Слова совпали':feedback.mode==='typed'?'Текстовый ответ принят':feedback.mode==='skipped'?'Пропущено без зачёта':feedback.ok
                  ? feedback.almost
                    ? `Почти! Точнее: ${feedback.right}`
                    : 'Верно!'
                  : `Ответ: ${feedback.right}`}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>{feedback.text}</div>
            </div>
            <button ref={nextExerciseRef} type="button" className="btn btn-primary" onClick={advanceLesson}>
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
    <div className="language-workspace lang-course">
      {/* Заголовок курса и персональная цель */}
      <header className="lang-course-header">
        <div className="lang-course-intro">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={14} /> Все языки
          </button>
          <div className="lang-course-identity">
            <span className="lang-kicker"><span lang={meta.id}>{meta.nativeName}</span> · {meta.frameworkLabel}</span>
            <h1 className="lang-display">{meta.name}</h1>
            <div className="lang-course-meta">
              <span className="badge lang-level mono">{currentUnit.level}</span>
              <span>Уроки <strong>{completedLessonsCount}/{allLessonsCount}</strong></span>
              <span>Словарь <strong>{vocab.length}</strong></span>
              <span>Серия <strong>{progress.streakDays} дн.</strong></span>
            </div>
            <WorldVoiceNotice locale={progress.accentCode} compact/>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          ref={settingsTrigger}
          onClick={() => setSettingsOpen((o) => !o)}
          aria-expanded={settingsOpen} aria-controls="world-lang-settings"
        >
          <Settings2 size={14} /> Параметры
        </button>

        {settingsOpen && (
          <div
            id="world-lang-settings" role="region" aria-label="Параметры курса" className="card lang-settings"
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
                    aria-pressed={progress.accentCode===a.code} aria-label={a.label}
                    onClick={() => {stopLangSpeech();updateProg((p) => ({ ...p, accentCode: a.code }));}}
                  >
                    {a.short}
                  </button>
                ))}
              </div>
            </div>
            <WorldVoiceNotice locale={progress.accentCode}/>
            <div style={{fontSize:12.5,lineHeight:1.55,color:'var(--text-secondary)'}}>Запись для тренировки отправляется на сервер SPRIQ только после команды проверки. Распознавание текста не оценивает акцент и фонетику{meta.id==='zh'?', включая тоны':''}.</div>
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
      </header>

      {/* Навигация курса */}
      <div className="segmented lang-tabs" role="group" aria-label="Разделы курса">
        <button type="button" className={`segmented-btn ${tab === 'path' ? 'active' : ''}`} aria-pressed={tab === 'path'} onClick={() => setTab('path')}>
          Путь
        </button>
        <button type="button" className={`segmented-btn ${tab === 'vocab' ? 'active' : ''}`} aria-pressed={tab === 'vocab'} onClick={() => setTab('vocab')}>
          Словарь ({vocab.length})
        </button>
        <button type="button" className={`segmented-btn ${tab === 'practice' ? 'active' : ''}`} aria-pressed={tab === 'practice'} onClick={() => setTab('practice')}>
          Практика
        </button>
        <button type="button" className={`segmented-btn ${tab === 'grammar' ? 'active' : ''}`} aria-pressed={tab === 'grammar'} onClick={() => setTab('grammar')}>
          Грамматика
        </button>
      </div>

      {tab==='path'&&<>
      <section className="card lang-today" aria-label="План на сегодня">
        <div className="lang-section-intro"><span className="lang-kicker">План на сегодня</span><h2>{nextLessonPair.lesson.title}</h2><p>Уровень {nextLessonPair.unit.level} · {dailyPct>=100?'цель дня выполнена':'следующий урок'}</p></div>
        <div className="lang-today-main">
        <div className="lang-today-progress">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
            <span style={{ fontWeight: 700 }}>Цель дня: {progress.dailyXp} / {progress.dailyGoal} XP</span>
            <span className="mono" style={{ color: 'var(--text-muted)' }}>{dailyPct}%</span>
          </div>
          <div className="progress-track" role="progressbar" aria-label="Дневная цель" aria-valuenow={dailyPct} aria-valuemin={0} aria-valuemax={100} style={{ height: 6 }}>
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
        <details className="lang-progress-details">
          <summary>Прогресс по навыкам</summary>
        <div className="lang-stat-grid">
          <div><div className="lang-kicker">Чтение</div><strong>{progress.completedReadings.length}/{readings.length}</strong><div style={{fontSize:12,color:'var(--text-secondary)'}}>Тексты</div></div>
          <div><div className="lang-kicker">Письмо</div><strong>{progress.completedWritings.length}/{writings.length}</strong><div style={{fontSize:12,color:'var(--text-secondary)'}}>Задания</div></div>
          <div><div className="lang-kicker">Повтор</div><strong>{srsSummary.due}</strong><div style={{fontSize:12,color:'var(--text-secondary)'}}>На сегодня</div></div>
          <div><div className="lang-kicker">Словарь</div><strong>{srsSummary.mastered}</strong><div style={{fontSize:12,color:'var(--text-secondary)'}}>Освоено</div></div>
        </div>
        </details>
      </section>


      <section className="card lang-ai-entry" aria-labelledby={'world-ai-title-'+meta.id}>
        <div className="lang-ai-entry-copy">
          <span className="lang-ai-entry-icon" aria-hidden="true"><MessageCircle size={25} strokeWidth={1.8}/></span>
          <div className="lang-section-intro">
            <span className="lang-kicker">Разговорная практика · {currentUnit.level}</span>
            <h2 id={'world-ai-title-'+meta.id}>Диалог с ИИ</h2>
            <p>Свободный диалог голосом или текстом, без оценки урока и XP.</p>
          </div>
        </div>
        <button type="button" className="btn btn-secondary" data-testid="world-voice-open-overview"
          onClick={()=>openVoiceConversation('overview',currentUnit.level)}>
          <MessageCircle size={17}/> Начать диалог
        </button>
      </section>

      </>}
      {/* 1. ПУТЬ */}
      {tab === 'path' && (
        <div className="lang-path">
          <div className="lang-section-intro"><span className="lang-kicker">Маршрут</span><h2>Уроки по уровням</h2><p>Выберите открытый урок. Пройденные задания сохраняются; к ним можно возвращаться.</p></div>
          {worldMethod[meta.id] && <details className="card-subtle"><summary style={{cursor: 'pointer',fontWeight: 700}}>О маршруте и методике</summary>
            <p>{worldMethod[meta.id].scope}</p>
            <p>На каждой ступени: базовый урок, два ситуационных урока, чтение, диалог и письмо. В «Практике» можно выбрать любой уровень. Это авторский тренажёр, не сертификационная программа.</p>
            <ul>{worldMethod[meta.id].links.map(([label,url])=><li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}</ul>
          </details>}
          {units.map((u, uIdx) => {
            const unlocked = uIdx <= progress.unlockedUnitIndex;
            return (
              <section key={u.id} className="lang-unit">
                <div
                  className="card-subtle lang-unit-heading" data-unlocked={unlocked}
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
                      <span className="badge mono lang-level">{u.level}</span>
                      <h2 style={{ margin:0,fontSize: 19 }}>{u.title}</h2>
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

                <div className="lang-unit-lessons">
                  {u.lessons.map((l) => {
                    const doneScore = progress.completedLessons[l.id];
                    const isDone = doneScore !== undefined;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => startLesson(u, l)}
                        className="card card-interactive lang-lesson-card" data-done={isDone}
                        style={{
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          opacity: unlocked ? 1 : 0.55,
                          borderColor: isDone ? 'var(--success-border)' : undefined,
                        }}
                      >
                        <div className="lang-lesson-icon"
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
        <div className="lang-vocab">
          <div className="lang-section-intro"><span className="lang-kicker">Слова в контексте</span><h2>Словарь и повторение</h2><p>Ищите слово, перевод или тему, изучайте примеры и оценивайте карточки. Срок следующего повторения учитывается автоматически.</p></div>
          <div className="lang-filterbar" style={{justifyContent:'space-between'}}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input" aria-label="Поиск по словарю"
                style={{ width: 220, height: 38 }}
                value={vocabQuery}
                onChange={(e) => { setVocabQuery(e.target.value); setVocabPage(0); setCardIdx(0); setRevealedId(null); }}
                placeholder="Слово, перевод или тема…"
              />
              <select
                className="input" aria-label="Уровень словаря"
                style={{ width: 'auto', minWidth: 120, height: 38 }}
                value={vocabLevel}
                onChange={(e) => { setVocabLevel(e.target.value); setVocabPage(0); setCardIdx(0); setRevealedId(null); }}
              >
                <option value="ALL">Все уровни</option>
                {meta.levels.map((lv) => (
                  <option key={lv} value={lv}>{lv}</option>
                ))}
              </select>
              {topics.length>0&&<select className="input" aria-label="Тема словаря" value={vocabTopic} onChange={e=>{setVocabTopic(e.target.value);setVocabPage(0);setCardIdx(0);setRevealedId(null);}}><option value="ALL">Все темы</option>{topics.map(t=><option key={t}>{t}</option>)}</select>}
            </div>
            <div className="lang-control-row">
              <button type="button" className={`btn btn-sm ${dueCards.length?'btn-primary':'btn-secondary'}`} disabled={!dueCards.length} title={'Во всём словаре к повтору: ' + srsSummary.due}
                onClick={() => {setDueOnly(true); setVocabMode('cards'); setRevealedId(null); setCardIdx(0);}}>Повторить по сроку ({dueCards.length})</button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { setVocabMode((m) => (m === 'list' ? 'cards' : 'list')); setDueOnly(false); setCardIdx(0); setRevealedId(null); }}
              >
                {vocabMode === 'list' ? 'Карточки SM-2' : 'Список'}
              </button>
            </div>
          </div>

          {vocabMode === 'cards' && !cardQueue.length ? <div role="status" className="card-subtle">{dueOnly ? 'Повторение завершено: в выбранной группе больше нет карточек на сегодня.' : 'С таким запросом ничего не найдено.'}</div> : vocabMode === 'cards' && cardQueue.length > 0 ? (() => {
            const w = cardQueue[cardIdx % cardQueue.length];
            const cardFlipped=revealedId===w.id;
            const gInfo = w.gender ? GENDER_COLORS[w.gender] : null;
            return (
              <div className="card lang-vocab-card lang-vocab-face" data-revealed={cardFlipped} style={{ maxWidth: 480, margin: '0 auto', width: '100%', textAlign: 'center', padding: '28px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span className="badge mono lang-level">{w.level}{gInfo?' · '+gInfo.label:''}</span>
                  <span>{dueOnly ? 'Осталось: ' + cardQueue.length : ((cardIdx % cardQueue.length) + 1) + ' / ' + cardQueue.length}</span>
                </div>
                <div key={w.id} className="lang-word-title" lang={meta.id} style={{ fontSize: 32, fontWeight: 800 }}>
                  {w.article && (
                    <span style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 22, marginRight: 6 }}>
                      {w.article}
                    </span>
                  )}
                  {w.word}
                </div>
                {progress.showReading && w.reading && (
                  <div className="mono" style={{ fontSize: 15, color: 'var(--text-muted)' }}>{w.reading}</div>
                )}
                <div className="lang-control-row" style={{justifyContent:'center'}}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => speakLangText(vocabularyPronunciationTarget(w).text, progress.accentCode, 1)}><Volume2 size={15}/> Произнести</button>
                  <WorldPronunciationButton onClick={()=>openPronunciation({...vocabularyPronunciationTarget(w),reading:progress.showReading?w.reading:undefined})}/>
                </div>
                {!cardFlipped ? (
                  <button type="button" className="btn btn-primary" style={{ background: meta.accentColor, borderColor: meta.accentColor }} onClick={() => setRevealedId(w.id)}>
                    Показать перевод
                  </button>
                ) : (
                  <>
                    <div className="lang-vocab-reveal">
                    <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent)' }}>{w.ru}</div>
                    <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{w.example}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{w.exampleRu}</div>
                    {(w.measureWord || w.radical) && (
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                        {w.measureWord && <span className="badge">Счётное: {w.measureWord}</span>}
                        {w.radical && <span className="badge">Ключ: {w.radical}</span>}
                      </div>
                    )}
                    </div>
                    <div className="lang-review-grid" style={{ marginTop: 6 }}>
                      {([['Снова', 1], ['Трудно', 2], ['Хорошо', 3], ['Легко', 4]] as const).map(([lbl, q]) => (
                        <button
                          key={lbl}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setSrsMap(gradeWorldWord(meta.id, w.id, q,learnerScope));
                            setRevealedId(null);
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
            <>
            <div className="lang-control-row" style={{fontSize:13,color:'var(--text-secondary)',justifyContent:'space-between'}}><span>Найдено: <strong>{filteredVocab.length}</strong> · {vocab.length} всего</span><span>Страница {safeVocabPage+1} / {vocabPages}</span></div>
            {!filteredVocab.length?<div className="lang-empty"><p>По выбранным условиям слов нет.</p><button className="btn btn-secondary" type="button" onClick={()=>{setVocabQuery('');setVocabTopic('ALL');setVocabLevel('ALL');setVocabPage(0);}}>Сбросить фильтры</button></div>:<div key={vocabLevel+':'+vocabTopic+':'+safeVocabPage} className="lang-vocab-grid">
              {shownVocab.map((w) => {
                const gInfo = w.gender ? GENDER_COLORS[w.gender] : null;
                return (
                  <div key={w.id} className="card lang-word-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div className="lang-word-title" lang={meta.id} style={{ fontSize: 16, fontWeight: 700 }}>
                        {w.article && (
                          <span style={{ color: 'var(--accent)', marginRight: 5 }}>{w.article}</span>
                        )}
                        {w.word}
                      </div>
                      <div className="lang-word-actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => speakLangText(vocabularyPronunciationTarget(w).text, progress.accentCode, 1)} aria-label="Слушать"><Volume2 size={16}/></button>
                        <WorldPronunciationButton iconOnly label={w.word} onClick={()=>openPronunciation({...vocabularyPronunciationTarget(w),reading:progress.showReading?w.reading:undefined})}/>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
                      <span className="badge mono" style={{ fontSize: 10 }}>{w.level}</span>{w.topic && <span>{w.topic}</span>}
                      {progress.showReading && w.reading && <span className="mono" style={{ color: 'var(--text-muted)' }}>{w.reading}</span>}
                      {gInfo && <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{gInfo.label}</span>}
                      {w.measureWord && <span style={{ color: 'var(--text-muted)' }}>сч. {w.measureWord}</span>}
                      {w.radical && <span style={{ color: 'var(--text-muted)' }}>ключ {w.radical}</span>}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)' }}>{w.ru}</div>
                    <div className="lang-example" lang={meta.id}>{w.example}</div><div>{w.exampleRu}</div>
                  </div>
                );
              })}
            </div>}
            {vocabPages>1&&<div className="lang-pagination"><button type="button" className="btn btn-secondary" disabled={safeVocabPage===0} onClick={()=>setVocabPage(safeVocabPage-1)}>Назад</button><span className="badge mono">{safeVocabPage+1} / {vocabPages}</span><button type="button" className="btn btn-secondary" disabled={safeVocabPage>=vocabPages-1} onClick={()=>setVocabPage(safeVocabPage+1)}>Вперёд</button></div>}
            </>
          )}
        </div>
      )}

      {/* 3. ПРАКТИКА (спец-тренажёр + чтение + диалоги + письмо) */}
      {tab === 'practice' && (
        <div className="lang-practice">
          <div className="lang-section-intro"><span className="lang-kicker">Применяйте изученное</span><h2>Практика языка</h2><p>Выберите навык и ступень. Тексты, диалоги и письма доступны независимо от основного маршрута.</p></div>
          <div className="lang-practice-controls">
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

          {practiceTab !== 'drill' && <label className="lang-control-row">Уровень практики{' '}
            <select className="input" style={{width: 'auto'}} value={practiceLevel} onChange={e => setPracticeLevel(e.target.value)}>
              <option value="ALL">Все уровни</option>
              {meta.levels.map(lv => <option key={lv}>{lv}</option>)}
            </select>
          </label>}
          <PhraseQueue scope={learnerScope} locale={meta.id} startDue={reviewMode==='phrases'}/>
          <div className="card-subtle lang-practice-voice-entry">
            <div className="lang-section-intro"><h3>Разговорная практика с ИИ</h3><p>Самостоятельный диалог голосом или текстом; уровень можно изменить перед началом.</p></div>
            <button type="button" className="btn btn-secondary" data-testid="world-voice-open-practice"
              onClick={()=>openVoiceConversation('practice',practiceTab==='drill'||practiceLevel==='ALL'?currentUnit.level:practiceLevel,practiceTab==='dialogues'?activeDlg?.title:undefined)}>
              <MessageCircle size={16}/> Диалог с ИИ
            </button>
          </div>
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
              learnerScope={learnerScope}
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
            <div className="card lang-content-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <span className="badge mono" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', borderColor: 'var(--accent-border)', marginRight: 6 }}>{activeDlg.level}</span>
                  <strong>{activeDlg.title}</strong>
                </div>
                <div className="lang-index" aria-label="Выбор диалога">
                  {levelDialogues.length > 1 && levelDialogues.map((d) => (
                    <button key={d.id} type="button" style={{maxWidth:'100%',whiteSpace:'normal',height:'auto'}} className={`btn btn-sm ${d.id === activeDlg.id ? 'btn-ink' : 'btn-secondary'}`} onClick={() => setActiveDlgId(d.id)}>
                      {d.level} · {d.title}
                    </button>
                  ))}
                </div>
                <div className="lang-control-row">
                  <button type="button" className="btn btn-secondary btn-sm" aria-pressed={hideDlgText} onClick={() => setHideDlgText((v) => !v)}>
                    {hideDlgText ? 'Показать текст' : 'Скрыть текст'}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" aria-pressed={hideDlgRu} onClick={() => setHideDlgRu((v) => !v)}>
                    {hideDlgRu ? 'Показать перевод' : 'Скрыть перевод'}
                  </button>
                </div>
              </div>
              <p style={{margin: 0,color:'var(--text-secondary)',lineHeight:1.55}}>{activeDlg.situation}</p>
              {activeDlg.keyPhrases.length>0&&<div className="lang-glossary"><strong>Опорные фразы</strong>{activeDlg.keyPhrases.map(p=><span className="badge" key={p.text}><span lang={meta.id}>{p.text}</span> · {p.ru}<WorldPronunciationButton iconOnly label={p.text} onClick={()=>openPronunciation({text:p.text,reading:progress.showReading?p.reading:undefined,ru:p.ru,label:'Опорная фраза'})}/></span>)}</div>}
              <div key={activeDlg.id} className="lang-dialogue-list lang-study-item">
              {activeDlg.lines.map((ln, i) => {
                const lineKey=activeDlg.id+':'+i;
                const lineActive=voiceActive&&playingDialogueLine===lineKey;
                return <div key={i} className="card-subtle lang-dialogue-turn" data-speaker={ln.speaker} data-active={lineActive} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                  <div>
                    <div className="lang-role">{ln.name}{lineActive&&<span className="lang-play-mark" style={{marginInlineStart:8}}> · {voicePlayback.phase==='loading'?'Загрузка':'Звучит'}</span>}</div>
                    {!hideDlgText && <div className="lang-reply" lang={meta.id}>{ln.text}</div>}
                    {!hideDlgText && progress.showReading && ln.reading && (
                      <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{ln.reading}</div>
                    )}
                    {!hideDlgRu && <div className="lang-translation-inline" style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{ln.ru}</div>}
                  </div>
                  <div className="lang-word-actions">
                    <button type="button" aria-label={lineActive?'Остановить озвучку реплики '+(i+1):hideDlgText?'Озвучить реплику '+(i+1):'Озвучить: '+ln.text} className="btn btn-ghost btn-sm" onClick={() => playDialogueLine(lineKey,ln.text)}>{lineActive?<Square size={16}/>:<Volume2 size={16}/>}</button>
                    <WorldPronunciationButton iconOnly label={`реплика ${i+1}`} onClick={()=>openPronunciation({text:ln.text,reading:progress.showReading?ln.reading:undefined,ru:ln.ru,label:'Реплика диалога'})}/>
                  </div>
                </div>;
              })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. ГРАММАТИКА */}
      {tab === 'grammar' && (
        <div className="lang-grammar">
          <div className="lang-section-intro"><span className="lang-kicker">Справочник</span><h2>Грамматика по уровням</h2><p>Найдите нужное правило, изучите формулу и послушайте примеры.</p></div>
          <div className="lang-filterbar"><label>Поиск правила <input className="input" type="search" value={grammarQuery} onChange={e=>setGrammarQuery(e.target.value)} placeholder="Название или конструкция…"/></label><label>Уровень <select className="input" value={grammarLevel} onChange={e=>setGrammarLevel(e.target.value)}><option value="ALL">Все уровни</option>{meta.levels.map(lv=><option key={lv}>{lv}</option>)}</select></label></div>
          {!grammarUnits.length&&<div className="lang-empty"><p>Таких правил не найдено.</p><button type="button" className="btn btn-secondary" onClick={()=>{setGrammarQuery('');setGrammarLevel('ALL')}}>Сбросить фильтры</button></div>}
          {grammarUnits.map((u) => (
            <div key={u.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge mono lang-level">{u.level}</span>
                <strong style={{ fontSize: 16 }}>{u.title}</strong>
              </div>
              {u.grammarGuide.map((rule) => (
                <div key={rule.title} className="card lang-grammar-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <h3 style={{margin:0}}>{rule.title}</h3>
                  {rule.formula && (
                    <code className="mono lang-formula" style={{ fontSize: 12.5, padding: '6px 10px', borderRadius: 8, background: 'var(--surface-subtle)' }}>
                      {rule.formula}
                    </code>
                  )}
                  <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{rule.explanation}</div>
                  {rule.examples.map((ex, ei) => (
                    <div key={ei} className="lang-grammar-example card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                      <div>
                        <strong lang={meta.id}>{ex.target}</strong>
                        {progress.showReading && ex.reading && <span className="mono" style={{ color: 'var(--text-muted)', marginLeft: 6 }}>{ex.reading}</span>}
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{ex.ru}</div>
                      </div>
                      <button type="button" className="btn btn-ghost btn-sm" aria-label="Озвучить пример" onClick={() => speakLangText(ex.target, progress.accentCode, 0.9)}>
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

      {pronunciationTarget&&<div className="lang-modal lang-pronunciation-overlay" onClick={closePronunciation}>
        <div ref={pronunciationDialog} role="dialog" aria-modal="true" aria-label="Тренировка произношения" tabIndex={-1}
          className="card lang-modal-panel" data-testid="world-pronunciation-modal" onClick={e=>e.stopPropagation()}>
          <header className="lang-modal-head"><h2 style={{margin:0,fontSize:21}}>Тренировка произношения</h2><button type="button" className="btn btn-ghost btn-sm" aria-label="Закрыть тренажёр произношения" onClick={closePronunciation}><X size={20}/></button></header>
          <WorldPronunciationPanel key={progress.accentCode+':'+pronunciationTarget.text} {...pronunciationTarget} locale={progress.accentCode}/>
          <p style={{fontSize:12.5,color:'var(--text-secondary)',lineHeight:1.55}}>Результат здесь не изменяет XP, прохождение уроков или интервальный словарь.</p>
        </div>
      </div>}

      {/* Модальное окно грамматики уровня */}
      {grammarModalUnit && (
        <div
          className="lang-modal" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1200 }}
          onClick={() => setGrammarModalUnit(null)}
        >
          <div className="card lang-modal-panel" ref={grammarDialog} role="dialog" aria-modal="true" aria-label="Справочник грамматики" tabIndex={-1} style={{ maxWidth: 560, width: '100%', maxHeight: '85vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{grammarModalUnit.level} • {grammarModalUnit.title}</strong>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Закрыть справочник" onClick={() => setGrammarModalUnit(null)}><X size={16} /></button>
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
          className="lang-modal" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1200 }}
          onClick={() => setShowPlacement(false)}
        >
          <div className="card lang-modal-panel" ref={placementDialog} role="dialog" aria-modal="true" aria-label="Тест уровня" tabIndex={-1} style={{ maxWidth: 520, width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Тест уровня • {meta.name}</strong>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Закрыть тест уровня" onClick={() => setShowPlacement(false)}><X size={16} /></button>
            </div>
            {!plDone ? (() => {
              const q = placement[plIdx];
              return (
                <>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Вопрос {plIdx + 1} из {placement.length} ({q.level})</div>
                  <h3 ref={placementFocus} tabIndex={-1} style={{ margin:0,fontWeight:700,fontSize:15.5 }}>{q.prompt}</h3>
                  {q.sentence && <div className="card-subtle mono">{q.sentence}</div>}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {q.options.map((opt, oi) => (
                      <button
                        key={oi}
                        type="button"
                        className="btn btn-secondary lang-choice" aria-pressed={plAnswers[q.id]===oi}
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
                  <h3 ref={placementFocus} tabIndex={-1} style={{ margin: 0 }}>Верных ответов: {score} / {placement.length}</h3>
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
