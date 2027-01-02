import {PrivateStudySession} from './services/privateStudySync';
import { Component, type ReactNode, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  Cloud,
  CloudOff,
  CircleAlert,
  UserRound,
  FolderKanban,
  LayoutDashboard,
  Loader2,
  Moon,
  Pin,
  PinOff,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import './shellUx.css';
import { BrandMark } from './components/BrandMark';
import type { ReviewTarget } from './services/reviewQueue';
import type { CommandPaletteTarget } from './components/CommandPalette';
import { OverviewPage } from './pages/OverviewPage';
import { fetchBackendHealth } from './services/api';
import { isReducedMotion, subscribeMotionPreference } from './services/motionPreference';
import {
  fetchCurrentUser,
  AUTH_SESSION_CONFLICT_EVENT,
  logoutUser,
  updateServerProfile,
  type AuthUser,
} from './services/authApi';
import {
  saveLearningSection,
  type LastLearningSpot,
  type LearningSectionId,
} from './services/resumeTracker';
import { ProgressSession, type SyncStatus } from './services/progressSync';
import { codeNavigationKey } from './services/codeDraftStore';
import type { InterviewCourseTarget } from './services/interviewRoadmap';
import { COURSE_INTERVIEWS, readInterviewCourseVisit, type CoursePosition,
  type InterviewCourseVisit } from './services/interviewCourseNavigation';
import { scheduleNextReview } from './services/srs';
import { bumpActivity, getDefaultState, loadState, saveState } from './services/store';
import type {
  AppDataState,
  BackendHealth,
  DefenseQuestion,
  DefenseResult,
  ReviewQuality,
  RouteId,
  StudyAssistantSectionId,
} from './types';

const CommandPalette = lazy(() => import('./components/CommandPalette').then(m=>({default:m.CommandPalette})));
const LearningPage = lazy(() => import('./pages/LearningPage').then((m) => ({ default: m.LearningPage })));
const StudyAssistantPage = lazy(() => import('./pages/StudyAssistantPage').then((m) => ({ default: m.StudyAssistantPage })));
const MathPage = lazy(() => import('./pages/MathPage').then((m) => ({ default: m.MathPage })));
const CustomCoursesPage = lazy(() => import('./pages/CustomCoursesPage').then((m) => ({ default: m.CustomCoursesPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));

const LAST_ROUTE_KEY = 'spriq_last_route_v1';
const SIDEBAR_PIN_KEY = 'spriq_sidebar_pinned_v1';
const VALID_ROUTES: RouteId[] = [
  'overview',
  'learning',
  'study_assistant',
  'spriki',
  'custom_courses',
  'profile',
];

function routeFromHash(): RouteId | null {
  const id = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return VALID_ROUTES.includes(id as RouteId) ? id as RouteId : null;
}

function loadLastRoute(): RouteId {
  const linked = routeFromHash();
  if (linked) return linked;
  try {
    const raw = window.localStorage.getItem(LAST_ROUTE_KEY);
    if (!raw) return 'overview';
    if (VALID_ROUTES.includes(raw as RouteId)) return raw as RouteId;
    if (raw === 'defense') {
      window.localStorage.setItem('spriq_study_assistant_section_v1', 'defense');
      return 'study_assistant';
    }
    if (raw === 'ege' || raw === 'oge' || raw === 'code') return 'learning';
    if (raw === 'math' || raw === 'games') return 'spriki';
  } catch {
    // ignore
  }
  return 'overview';
}

// Closing overlays are only a short visual afterimage. Focus, pointer events,
// and the caller's action are released immediately, independent of animation.
const OVERLAY_EXIT_MS = 200;
function useOverlayMotion() {
  type Phase = 'closed' | 'open' | 'closing';
  const [state, setState] = useState<{phase: Phase; cycle: number}>({ phase: 'closed', cycle: 0 });
  const phase = useRef<Phase>('closed');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeImmediately = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    phase.current = 'closed';
    setState(prev => ({ ...prev, phase: 'closed' }));
  }, []);
  const setOpen = useCallback((value: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof value === 'function' ? value(phase.current === 'open') : value;
    if (next === (phase.current === 'open')) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    if (next) {
      phase.current = 'open';
      setState(prev => ({ phase: 'open', cycle: prev.cycle + 1 }));
    } else if (document.hidden || isReducedMotion()) {
      closeImmediately();
    } else {
      phase.current = 'closing';
      setState(prev => ({ ...prev, phase: 'closing' }));
      timer.current = setTimeout(closeImmediately, OVERLAY_EXIT_MS);
    }
  }, [closeImmediately]);
  useEffect(() => {
    const onChange = () => {
      if (phase.current === 'closing' && (document.hidden || isReducedMotion())) closeImmediately();
    };
    document.addEventListener('visibilitychange', onChange);
    const unsubscribeMotion=subscribeMotionPreference(onChange);
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      unsubscribeMotion();
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, [closeImmediately]);
  return { ...state, open: state.phase === 'open', present: state.phase !== 'closed', setOpen };
}

class ViewBoundary extends Component<{children:ReactNode;leave:()=>void;compact?:boolean},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(!this.state.failed)return this.props.children;
    return <section className={this.props.compact?'card view-failure search-failure':'card view-failure'} role="alert">
      <h2>{this.props.compact?'Поиск не загрузился':'Не удалось открыть раздел'}</h2>
      <p>Проверьте соединение и обновите страницу.</p>
      <button type="button" className="btn btn-primary" onClick={()=>window.location.reload()}>Обновить страницу</button>
      <button type="button" className="btn btn-ghost" onClick={this.props.leave}>{this.props.compact?'Закрыть':'К обзору'}</button>
    </section>;
  }
}

function PageLoader() {
  return (
    <div className="card page-loader" role="status" aria-live="polite">
      <Loader2 size={22} className="spin" aria-hidden="true" /> Загрузка раздела…
    </div>
  );
}

export function App() {
  const [route, setCurrentRoute] = useState<RouteId>(() => loadLastRoute());
  const [courseVisit, setCourseVisit] = useState(readInterviewCourseVisit);
  const [courseRecommendation, setCourseRecommendation] = useState<{
    scope: string; target: InterviewCourseTarget;
  } | null>(null);

  function clearCourseVisit() {
    if (readInterviewCourseVisit()) {
      const state = { ...window.history.state };
      delete state.spriqCourseInterview;
      window.history.replaceState(state, '');
    }
    setCourseVisit(null);
  }
  function setRoute(next: RouteId) {
    setCourseRecommendation(null);
    if (routeFromHash() !== next || (next==='profile' && window.location.hash.includes('?'))) window.history.pushState(null, '', `#/${next}`);
    clearCourseVisit();
    setCurrentRoute(next);
  }
  useEffect(() => {
    if (!routeFromHash()) window.history.replaceState(null, '', `#/${loadLastRoute()}`);
    const restore = () => {
      setCourseRecommendation(null);
      setCourseVisit(readInterviewCourseVisit());
      setCurrentRoute(routeFromHash() ?? 'overview');
    };
    window.addEventListener('popstate', restore);
    window.addEventListener('hashchange', restore);
    return () => { window.removeEventListener('popstate', restore); window.removeEventListener('hashchange', restore); };
  }, []);
  const [data, setData] = useState<AppDataState>(() => loadState());
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  // Do not mount an active guest exercise/game while a signed-in identity is
  // still being checked. Auth API and journal GET both have bounded timeouts.
  const [authChecking,setAuthChecking]=useState(true);
  const authOverlay = useOverlayMotion();
  const paletteOverlay = useOverlayMotion();
  const { open: authOpen, setOpen: setAuthOpen } = authOverlay;
  const { open: paletteOpen, setOpen: setPaletteOpen } = paletteOverlay;
  const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => {
    try {
      const saved=window.localStorage.getItem(SIDEBAR_PIN_KEY);
      return saved===null?window.innerWidth>=1100:saved==='1';
    } catch {
      return window.innerWidth>=1100;
    }
  });
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [toast, setToast] = useState<{ message: string; id: number } | null>(null);
  const toastId = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (toastTimer.current !== null) clearTimeout(toastTimer.current); }, []);
  const [requestedLearningSection, setRequestedLearningSection] =
    useState<LearningSectionId | null>(null);
  const [requestedAssistantSection, setRequestedAssistantSection] =
    useState<StudyAssistantSectionId | null>(null);
  const [notesReviewScope,setNotesReviewScope]=useState<string|null>(null);
  const [courseResume,setCourseResume]=useState<{scope:string;spot:LastLearningSpot}|null>(null);
  const learnerScope=authUser?'account:'+authUser.id:'guest';
  const [routeResetSeq, setRouteResetSeq] = useState<Partial<Record<RouteId, number>>>({});
  const progressRef = useRef<ProgressSession | null>(null);
  const [studySession,setStudySession]=useState<PrivateStudySession|null>(null);
  useEffect(()=>{
    if(!authUser?.id){setStudySession(null);return;}
    const session=new PrivateStudySession(authUser.id);setStudySession(session);session.start();return()=>session.close();
  },[authUser?.id]);
  const authGeneration = useRef(0);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('loading');

  async function connectAccount(user: AuthUser) {
    ++authGeneration.current;
    setAuthChecking(true);
    progressRef.current?.close();
    const session = new ProgressSession(user, setSyncStatus);
    progressRef.current = session;
    const state = await session.read();
    if (progressRef.current !== session) return;
    setAuthUser(user);
    setData(state);
    setAuthChecking(false);
  }
  async function refreshProgress() {
    const session = progressRef.current;
    if (!session) return;
    const state = await session.read();
    if (progressRef.current === session) setData(state);
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(LAST_ROUTE_KEY, route);
    } catch {
      // ignore
    }
  }, [route]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_PIN_KEY, sidebarPinned ? '1' : '0');
    } catch {
      // ignore
    }
  }, [sidebarPinned]);

  useEffect(() => {
    if (!authUser) saveState(data);
    else if (progressRef.current?.user.id === authUser.id) progressRef.current.update(data);
  }, [data, authUser]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', data.theme);
  }, [data.theme]);

  // На главном экране «Обзора» отключаем лишний скролл/люфт окна на десктопе.
  // Для Learning, Defense и Spriki этот атрибут дополнительно регулируют сами страницы.
  useEffect(() => {
    if (route === 'overview') {
      document.documentElement.removeAttribute('data-no-scroll');
    } else if (route === 'custom_courses' || route === 'profile') {
      document.documentElement.removeAttribute('data-no-scroll');
    }
    return () => {
      if (route === 'overview') {
        document.documentElement.removeAttribute('data-no-scroll');
      }
    };
  }, [route]);

  useEffect(()=>{
    const handleConflict=()=>{
      ++authGeneration.current;
      progressRef.current?.close();progressRef.current=null;
      setAuthUser(null);setData(loadState());setAuthChecking(false);setCourseResume(null);setCourseRecommendation(null);clearCourseVisit();
      setPaletteOpen(false);setAuthOpen(true);
      showToast('Сессия этой вкладки изменилась. Войдите в свой аккаунт снова.');
    };
    window.addEventListener(AUTH_SESSION_CONFLICT_EVENT,handleConflict);
    return ()=>window.removeEventListener(AUTH_SESSION_CONFLICT_EVENT,handleConflict);
  },[]);

  useEffect(() => {
    let active = true;
    void fetchBackendHealth().then((health) => {
      if (active) setBackendHealth(health);
    });
    const generation = authGeneration.current;
    void fetchCurrentUser().then((user) => {
      if(active&&authGeneration.current===generation){if(user)void connectAccount(user);else setAuthChecking(false);}
    });
    return () => { active = false; progressRef.current?.close(); progressRef.current = null; };
  }, []);

  // Глобальный Ctrl+K / Cmd+K для командной палитры
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!authOpen && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authOpen, setPaletteOpen]);

  function showToast(message: string) {
    if (toastTimer.current !== null) clearTimeout(toastTimer.current);
    const id = ++toastId.current;
    setToast({ message, id });
    toastTimer.current = setTimeout(() => {
      setToast(prev => prev?.id === id ? null : prev);
      toastTimer.current = null;
    }, 2800);
  }

  // Each browser entry owns its origin. Back/Forward works without adding a
  // second return entry; opening the assistant normally has no retained course link.
  const activeCourseVisit = courseVisit?.scope === learnerScope ? courseVisit : null;
  const activeCourseRecommendation = courseRecommendation?.scope === learnerScope ? courseRecommendation.target : null;
  function openCourseInterview(position: CoursePosition) {
    const visit: InterviewCourseVisit = { scope: learnerScope, position, pending: true };
    window.history.replaceState({ ...window.history.state, spriqCourseInterview: visit }, '');
    window.history.pushState({ spriqCourseInterview: visit }, '', '#/study_assistant');
    setNotesReviewScope(null);
    setCourseResume(null);
    setRequestedAssistantSection('interview');
    setCourseVisit(visit);
    setCurrentRoute('study_assistant');
  }
  function consumeInterviewSpecialization() {
    if (!activeCourseVisit?.pending || routeFromHash() !== 'study_assistant') return;
    const consumed = { ...activeCourseVisit, pending: false };
    window.history.replaceState({ ...window.history.state, spriqCourseInterview: consumed }, '');
    setCourseVisit(consumed);
  }
  function openRecommendedCourse(target: InterviewCourseTarget) {
    if (target.kind === 'learning') {
      handlePaletteSelect({ route: 'learning', learningSection: target.section });
    } else {
      setCourseResume(null);
      setRoute('custom_courses');
    }
    setCourseRecommendation({ scope: learnerScope, target });
  }
  function returnToCodeCourse() {
    if (!activeCourseVisit) return;
    if (window.history.length > 1) window.history.back();
    else {
      window.history.replaceState({ spriqCourseInterview: activeCourseVisit }, '', '#/learning');
      setCurrentRoute('learning');
    }
  }

  function handleNavClick(targetRoute: RouteId) {
    setNotesReviewScope(null);
    setCourseResume(null);
    if (targetRoute==='learning') {
      saveLearningSection(null);
      setRequestedLearningSection(null);
    }
    if (targetRoute === route) {
      clearCourseVisit();
      setCourseRecommendation(null);
      if((targetRoute==='custom_courses'||targetRoute==='profile')&&window.location.hash.includes('?'))window.history.replaceState(null,'',`#/${targetRoute}`);
      if (targetRoute === 'spriki') {
        try {
          window.localStorage.removeItem(learnerScope==='guest'?'spriq_spriki_section_v1':'spriq_spriki_section_v2:'+encodeURIComponent(learnerScope));
        } catch {
          // ignore
        }
      }
      if (targetRoute === 'study_assistant') {
        try {
          window.localStorage.removeItem('spriq_study_assistant_section_v1');
        } catch {
          // ignore
        }
      }
      setRouteResetSeq((prev) => ({
        ...prev,
        [targetRoute]: (prev[targetRoute] ?? 0) + 1,
      }));
      window.scrollTo({ top: 0, behavior: document.hidden || isReducedMotion() ? 'instant' : 'smooth' });
      return;
    }
    setRoute(targetRoute);
  }

  function handlePaletteSelect(target: CommandPaletteTarget) {
    setNotesReviewScope(null);
    setCourseResume(null);
    if (target.route==='learning' && !target.learningSection) {handleNavClick('learning');return;}
    if (target.learningSection) {
      saveLearningSection(target.learningSection);
      setRequestedLearningSection(target.learningSection);
    }
    if (target.studyAssistantSection) {
      try {
        window.localStorage.setItem('spriq_study_assistant_section_v1', target.studyAssistantSection);
      } catch {
        // ignore
      }
      setRequestedAssistantSection(target.studyAssistantSection);
    }
    if (target.langId || target.topicId || target.csLessonId) {
      // CodePage loads its nested navigation from storage on mount.
      setRouteResetSeq((prev) => ({ ...prev, learning: (prev.learning ?? 0) + 1 }));
      try {
        const navPayload = target.csLessonId
          ? {
              hubTab: 'algorithms',
              selectedCsLessonId: target.csLessonId,
              langId: null,
              langSubTab: null,
              selectedTopicId: null,
              viewingPetProject: false,
              topicTab: 'theory',
            }
          : {
              hubTab: 'languages',
              selectedCsLessonId: null,
              langId: target.langId ?? null,
              langSubTab: target.topicId ? 'learn' : null,
              selectedTopicId: target.topicId ?? null,
              viewingPetProject: false,
              topicTab: target.practiceReview?'practice':'theory',
              practiceKind:target.practiceReview?'standalone':'project',
            };
        // Для CS-главы определяем точную вкладку по id
        if (target.csLessonId) {
          if (target.csLessonId.startsWith('cs_prin_')) navPayload.hubTab = 'principles';
          else if (target.csLessonId.startsWith('cs_pat_')) navPayload.hubTab = 'patterns';
          else if (target.csLessonId.startsWith('cs_sd_')) navPayload.hubTab = 'system_design';
          else if (target.csLessonId.startsWith('cs_eng_')) navPayload.hubTab = 'engineering';
        }
        window.localStorage.setItem(codeNavigationKey(authUser?'account:'+authUser.id:'guest'), JSON.stringify(navPayload));
      } catch {
        // ignore
      }
    }
    setRoute(target.route);
  }

  function handleResumeLearning(spot: LastLearningSpot | null) {
    if (!spot) {
      handleNavClick('learning');
      return;
    }
    setCourseResume({scope:learnerScope,spot});
    if (spot.route === 'custom_courses') {
      setRoute('custom_courses');
      return;
    }
    if (spot.learningSection) {
      setRequestedLearningSection(spot.learningSection);
    }
    setRoute('learning');
  }

  function handleOpenReview(target:ReviewTarget){
    if(target.kind==='code'){handlePaletteSelect({route:'learning',learningSection:'code',langId:target.langId,topicId:target.topicId,practiceReview:true});return;}
    if(target.kind==='language'){handleResumeLearning({route:'learning',learningSection:'languages',language:{id:target.id,review:true},label:'Повторение слов',subtitle:'По расписанию',updatedAt:new Date().toISOString()});return;}
    handlePaletteSelect({route:'study_assistant',studyAssistantSection:'notes'});setNotesReviewScope(learnerScope);
  }

  async function handleAuthSuccess(user: AuthUser) {
    await connectAccount(user);
    if (progressRef.current?.user.id === user.id) showToast(`Вы вошли как ${user.username}.`);
  }

  async function handleLogout() {
    const generation=++authGeneration.current;
    setAuthChecking(true);
    const session = progressRef.current;
    // The local journal retains unacknowledged edits even if the network is down.
    session?.close();
    progressRef.current = null;
    const loggedOut=await logoutUser();
    if(authGeneration.current!==generation)return;
    if (!loggedOut) {
      showToast('Сервер не подтвердил выход. Попробуйте ещё раз после восстановления связи.');
      if (session) await connectAccount(session.user);else setAuthChecking(false);
      return;
    }
    setAuthUser(null);
    setData(loadState());setAuthChecking(false);
    showToast('Вы вышли. Открыт локальный прогресс устройства.');
  }

  function handleCompleteDefense(_res: DefenseResult) {
    setData((prev) =>
      bumpActivity(
        {
          ...prev,
          weeklyDefenseUsed: prev.isPro ? prev.weeklyDefenseUsed : prev.weeklyDefenseUsed + 1,
          defenseCompleted: prev.defenseCompleted + 1,
        },
        'defense',
      ),
    );
  }

  function handleToggleHard(q: DefenseQuestion) {
    setData((prev) => {
      const exists = prev.hardQuestions.some((item) => item.id === q.id);
      return {
        ...prev,
        hardQuestions: exists
          ? prev.hardQuestions.filter((item) => item.id !== q.id)
          : [q, ...prev.hardQuestions],
      };
    });
  }

  function handleMathAnswer(correct: boolean, currentStreak: number) {
    setData((prev) =>
      bumpActivity(
        {
          ...prev,
          mathSolved: prev.mathSolved + 1,
          mathCorrect: prev.mathCorrect + (correct ? 1 : 0),
          mathBestStreak: Math.max(prev.mathBestStreak, currentStreak),
        },
        'spriki',
      ),
    );
  }

  function handleEgeAnswer(correct: boolean) {
    setData((prev) =>
      bumpActivity(
        {
          ...prev,
          egeSolved: prev.egeSolved + 1,
          egeCorrect: prev.egeCorrect + (correct ? 1 : 0),
        },
        'ege',
      ),
    );
  }

  function handleOgeAnswer(correct: boolean) {
    setData((prev) =>
      bumpActivity(
        {
          ...prev,
          ogeSolved: prev.ogeSolved + 1,
          ogeCorrect: prev.ogeCorrect + (correct ? 1 : 0),
        },
        'oge',
      ),
    );
  }

  function handleCodeSolve(taskId: string) {
    const alreadySolved=(taskId.startsWith('cs_')?data.csSolvedIds:taskId.startsWith('cc_')||taskId.startsWith('step_')?data.customStepSolvedIds:data.codeSolvedIds).includes(taskId);
    setData((prev) => {
      if (taskId.startsWith('cs_')) {
        if (prev.csSolvedIds.includes(taskId)) return prev;
        return bumpActivity({ ...prev, csSolvedIds: [...prev.csSolvedIds, taskId] }, 'cs');
      }
      if (taskId.startsWith('cc_') || taskId.startsWith('step_')) {
        if (prev.customStepSolvedIds.includes(taskId)) return prev;
        return bumpActivity(
          { ...prev, customStepSolvedIds: [...prev.customStepSolvedIds, taskId] },
          'custom',
        );
      }
      if (prev.codeSolvedIds.includes(taskId)) return prev;
      return bumpActivity({ ...prev, codeSolvedIds: [...prev.codeSolvedIds, taskId] }, 'lang');
    });
    showToast(alreadySolved?'Повторение засчитано':'Прогресс засчитан');
  }

  function handleCustomCourseStepSolve(stepId: string) {
    setData(prev=>prev.customStepSolvedIds.includes(stepId)?prev:bumpActivity({...prev,customStepSolvedIds:[...prev.customStepSolvedIds,stepId]},'custom'));
    showToast('Прогресс засчитан');
  }

  function handleForeignLangSolved(_lessonId: string, xp: number) {
    setData((prev) =>
      bumpActivity(
        {
          ...prev,
          foreignLangSolved: prev.foreignLangSolved + 1,
        },
        'foreign_lang',
      ),
    );
    showToast(`Урок пройден! +${xp} XP`);
  }

  function handleGameEnd(won: boolean) {
    setData((prev) =>
      bumpActivity(
        {
          ...prev,
          gamesPlayed: prev.gamesPlayed + 1,
          gamesWon: prev.gamesWon + (won ? 1 : 0),
        },
        'games',
      ),
    );
  }

  function handleResetProgress() {
    setData((prev) => ({
      ...getDefaultState(),
      theme: prev.theme,
      isPro: prev.isPro,
      username: authUser?.username ?? prev.username,
      avatarColor: authUser?.avatarColor ?? prev.avatarColor,
    }));
  }

  const navItems: Array<{ id: RouteId; label: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'overview', label: 'Обзор', icon: <LayoutDashboard size={19} strokeWidth={1.8} /> },
    { id: 'learning', label: 'Обучение', icon: <BookOpen size={19} strokeWidth={1.8} /> },
    {
      id: 'study_assistant',
      label: 'Помощник в учёбе',
      icon: <Sparkles size={19} strokeWidth={1.8} />,
      badge: data.hardQuestions.length > 0 ? String(data.hardQuestions.length) : undefined,
    },
    { id: 'spriki', label: 'Сприки', icon: <Calculator size={19} strokeWidth={1.8} /> },
    {
      id: 'custom_courses',
      label: 'Свои программы',
      icon: <FolderKanban size={19} strokeWidth={1.8} />,
    },
  ];

  const mobileTabs: Array<{ id: RouteId; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Обзор', icon: <LayoutDashboard size={19} strokeWidth={1.8} /> },
    { id: 'learning', label: 'Обучение', icon: <BookOpen size={19} strokeWidth={1.8} /> },
    { id: 'study_assistant', label: 'Помощник', icon: <Sparkles size={19} strokeWidth={1.8} /> },
    { id: 'spriki', label: 'Сприки', icon: <Calculator size={19} strokeWidth={1.8} /> },
    { id: 'custom_courses', label: 'Программы', icon: <FolderKanban size={19} strokeWidth={1.8} /> },
  ];

  const avatarInitials = (data.username || 'У').trim().slice(0, 2).toUpperCase() || 'У';
  const avatarBackground=/^#[\da-f]{6}$/i.test(data.avatarColor||'')?data.avatarColor:'#075b59';
  const rgb=avatarBackground.slice(1).match(/.{2}/g)?.map(x=>parseInt(x,16)/255)??[0,0,0];
  const lin=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  const luminance=.2126*lin[0]+.7152*lin[1]+.0722*lin[2];
  const avatarInk=luminance>.179?'#000000':'#ffffff';
  const sectionName=route==='profile'?'Профиль и настройки':navItems.find(item=>item.id===route)?.label??'Spriq';
  const status=authUser?({loading:{label:'Подключение',tone:'neutral',icon:Cloud},ready:{label:'Синхронизировано',tone:'ok',icon:CheckCircle2},pending:{label:'Сохраняем',tone:'neutral',icon:Cloud},offline:{label:'Офлайн',tone:'warning',icon:CloudOff},conflict:{label:'Нужно сверить данные',tone:'warning',icon:CircleAlert},'storage-full':{label:'Нет места для копии',tone:'warning',icon:CircleAlert}} as const)[syncStatus]:{label:'Локальный режим',tone:'neutral',icon:CloudOff};
  const StatusIcon=status.icon;

  return (
    <div className="app-shell">
      <button type="button" className="skip-link" onClick={()=>document.getElementById('main-content')?.focus()}>Перейти к содержимому</button>
      {/* Desktop navigation: stable rail, explicit pinning. */}
      <aside className={`sidebar ${sidebarPinned ? 'pinned' : ''}`} aria-label="Боковая панель">
        <button
          type="button"
          className="brand-row"
          title="Перейти во вкладку «Обзор»"
          aria-label="Spriq — перейти во вкладку Обзор"
          onClick={() => handleNavClick('overview')}
        >
          <BrandMark size={34} />
          <div className="sidebar-label">
            <div className="brand-title">Spriq</div>
          </div>
        </button>

        <nav aria-label="Основная навигация" className="sidebar-nav">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-current={route === item.id ? 'page' : undefined}
              className={`nav-item ${route === item.id ? 'active' : ''}`}
              onClick={() => handleNavClick(item.id)}
            >
              {item.icon}
              <span className="sidebar-label">{item.label}</span>
              {item.badge && <span className="nav-item-badge sidebar-label">{item.badge}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className={`nav-item ${route==='profile'?'active':''}`} title="Профиль и настройки" aria-label="Профиль и настройки" aria-current={route==='profile'?'page':undefined} onClick={()=>handleNavClick('profile')}><UserRound size={19} strokeWidth={1.8}/><span className="sidebar-label">Профиль и настройки</span></button>
          <button
            type="button"
            className="nav-item"
            title={sidebarPinned ? 'Свернуть панель' : 'Закрепить панель'}
            aria-label={sidebarPinned ? 'Свернуть панель' : 'Закрепить панель'} aria-pressed={sidebarPinned}
            onClick={() => setSidebarPinned((p) => !p)}
          >
            {sidebarPinned ? <PinOff size={18} strokeWidth={1.8} /> : <Pin size={18} strokeWidth={1.8} />}
            <span className="sidebar-label">
              {sidebarPinned ? 'Свернуть панель' : 'Закрепить панель'}
            </span>
          </button>
          <button
            type="button"
            className="nav-item"
            title={data.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            aria-pressed={data.theme==='dark'}
            onClick={() => {
              setData((prev) => ({
                ...prev,
                theme: prev.theme === 'dark' ? 'light' : 'dark',
              }));
            }}
          >
            {data.theme === 'dark' ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}
            <span className="sidebar-label">
              {data.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="mobile-header">
        <button
          type="button"
          className="mobile-brand-btn"
          aria-label="Spriq — перейти во вкладку Обзор"
          onClick={() => handleNavClick('overview')}
        >
          <BrandMark size={28} />
          <strong style={{ fontSize: 19, letterSpacing: '-0.03em' }}>Spriq</strong>
        </button>
        <div className="mobile-actions">
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Поиск" onClick={() => setPaletteOpen(true)}>
            <Search size={17} />
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label={data.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'} onClick={() => setData((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))}>{data.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button type="button" className="profile-chip" onClick={() => route==='profile'&&window.location.hash.includes('?')?handleNavClick('profile'):setRoute('profile')} aria-label={authUser?'Профиль':'Гостевой профиль и вход'}>
            <span className="profile-avatar" style={{ background: avatarBackground,color:avatarInk }}>
              {avatarInitials}
            </span>
            <span className="profile-name">{data.username || 'Студент'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className={`main-area ${sidebarPinned ? 'sidebar-pinned' : ''}`}>
        <header className="desktop-topbar no-print">
          <div className="desktop-context"><strong>{sectionName}</strong></div>
          <button
            type="button"
            className="search-trigger"
            aria-label="Поиск по Spriq"
            aria-expanded={paletteOpen}
            onClick={() => setPaletteOpen((prev) => !prev)}
          >
            <Search size={17} />
            <span>Поиск по Spriq…</span><kbd className="search-shortcut">Ctrl K</kbd>
          </button>

          <div className="desktop-actions">
            {status.tone==='warning'?<button type="button" className="sync-chip is-warning" title={status.label} aria-label={`${status.label}. Открыть профиль`} onClick={()=>setRoute('profile')}><StatusIcon size={15}/><span>{status.label}</span></button>:
              <span className={`sync-chip ${status.tone==='ok'?'is-ok':''}`} title={status.label}><StatusIcon size={15} aria-hidden="true"/><span>{authUser?status.label:"Без входа"}</span></span>}
            {!authUser && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAuthOpen(true)}>
                Войти
              </button>
            )}
            <button type="button" className="profile-chip" aria-label={authUser?'Открыть профиль':'Гостевой профиль и вход'} onClick={() => route==='profile'&&window.location.hash.includes('?')?handleNavClick('profile'):setRoute('profile')}>
              <span className="profile-avatar" style={{ background:avatarBackground,color:avatarInk }}>
                {avatarInitials}
              </span>
              <span className="profile-name">{data.username || 'Студент'}</span>
              {data.isPro&&<span className="badge badge-accent" style={{padding:'1px 5px',fontSize:10}}>PRO</span>}
            </button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} aria-label={sectionName} className="main-content" key={`${route}:${routeResetSeq[route] ?? 0}`}>
          <ViewBoundary leave={()=>handleNavClick('overview')}><Suspense fallback={<PageLoader />}>
            {authChecking?<section className="card page-loader" role="status" aria-live="polite"><Loader2 className="spin" size={22} aria-hidden="true"/><span>Проверяем профиль. Если сервер недоступен, откроем локальный режим.</span></section>:<div className="route-scene" data-route={route}>
          {route === 'overview' && (
            <OverviewPage
              data={data}
              learnerScope={learnerScope}
              onNavigate={handleNavClick}
              onResumeLearning={handleResumeLearning}
              onOpenReview={handleOpenReview}
              onOpenDefenseReview={()=>{setRoute('profile');window.history.replaceState(null,'','#/profile?section=review');}}
            />
          )}

            {route === 'learning' && (
              <LearningPage key={learnerScope}
                languageResume={courseResume?.scope===learnerScope?courseResume.spot.language:undefined}
                onConsumeLanguageResume={()=>setCourseResume(null)}
                egeSolved={data.egeSolved}
                egeCorrect={data.egeCorrect}
                ogeSolved={data.ogeSolved}
                ogeCorrect={data.ogeCorrect}
                codeSolvedIds={data.codeSolvedIds}
                learnerScope={learnerScope}
                onOpenInterview={openCourseInterview}
                recommendation={activeCourseRecommendation?.kind === 'learning' ? activeCourseRecommendation : undefined}
                onConsumeRecommendation={() => setCourseRecommendation(null)}
                returnToCode={activeCourseVisit?.position}
                onCodeReturnConsumed={clearCourseVisit}
                csSolvedIds={data.csSolvedIds}
                onEgeAnswer={handleEgeAnswer}
                onOgeAnswer={handleOgeAnswer}
                onCodeSolve={handleCodeSolve}
                onForeignLangSolved={handleForeignLangSolved}
                onToast={showToast}
                requestedSection={activeCourseVisit ? 'code' : requestedLearningSection}
                onClearRequestedSection={() => setRequestedLearningSection(null)}
              />
            )}

            {route === 'study_assistant' && (
              <StudyAssistantPage key={learnerScope} learnerScope={learnerScope}
                initialNotesTab={notesReviewScope===learnerScope?'cards':undefined}
                initialSpecialization={activeCourseVisit?.pending ? COURSE_INTERVIEWS[activeCourseVisit.position.langId].specialization : null}
                onConsumeSpecialization={consumeInterviewSpecialization}
                courseTitle={activeCourseVisit ? COURSE_INTERVIEWS[activeCourseVisit.position.langId].title : undefined}
                onReturnToCourse={returnToCodeCourse}
                onOpenRecommendedCourse={openRecommendedCourse}
                data={data}
                onCompleteDefense={handleCompleteDefense}
                onToggleHard={handleToggleHard}
                onNotesActivity={() =>
                  setData((prev) => bumpActivity(prev, 'notes'))
                }
                onInterviewComplete={(scorePct, trackTitle) => {
                  setData((prev) => bumpActivity(prev, 'interview'));
                  showToast(scorePct === null ? `Практика «${trackTitle}» завершена.` : `Собеседование «${trackTitle}»: ${scorePct}% по автоматически проверенным ответам`);
                }}
                onToast={showToast}
                onOpenPro={() => setRoute('profile')}
                requestedSection={activeCourseVisit ? 'interview' : requestedAssistantSection}
                onClearRequestedSection={() => setRequestedAssistantSection(null)}
              />
            )}

            {route === 'spriki' && (
              <MathPage key={learnerScope} learnerScope={learnerScope}
                isPro={data.isPro}
                totalSolved={data.mathSolved}
                totalCorrect={data.mathCorrect}
                bestStreak={data.mathBestStreak}
                gamesWon={data.gamesWon}
                gamesPlayed={data.gamesPlayed}
                onGameEnd={handleGameEnd}
                onAnswer={handleMathAnswer}
                onToast={showToast}
              />
            )}

            {route === 'custom_courses' && (
              <CustomCoursesPage
                key={authUser?.id ?? 'guest'}
                resume={courseResume?.scope===learnerScope?courseResume.spot.course:undefined}
                recommendation={activeCourseRecommendation?.kind === 'custom' ? activeCourseRecommendation : undefined}
                onConsumeRecommendation={() => setCourseRecommendation(null)}
                onConsumeResume={()=>setCourseResume(null)}
                username={authUser?.username || data.username || 'Студент'}
                userRole={authUser?.role ?? 'user'}
                authUser={authUser}
                solvedStepIds={data.customStepSolvedIds}
                onOpenAuth={()=>setAuthOpen(true)}
                onStepSolved={handleCustomCourseStepSolve}
                onToast={showToast}
              />
            )}

            {route === 'profile' && (
              <ProfilePage key={learnerScope} reviewFirst={new URLSearchParams(window.location.hash.split('?')[1]??'').get('section')==='review'} studySession={studySession?.userId===authUser?.id?studySession:null}
                data={data}
                authUser={authUser}
                syncStatus={syncStatus}
                onRetrySync={() => void refreshProgress()}
                onResolveSync={(remote) => {
                  const session = progressRef.current;
                  if (session) setData(session.resolve(remote));
                }}
                backendHealth={backendHealth}
                onOpenAuth={() => setAuthOpen(true)}
                onLogout={() => void handleLogout()}
                onUpdateIdentity={async(username,avatarColor)=>{
                  if(!authUser){
                    if(!saveState({...data,username,avatarColor}))throw Error('Не удалось сохранить на устройстве. Проверьте свободное место.');
                    setData(prev=>({...prev,username,avatarColor}));return;
                  }
                  const session=progressRef.current;
                  if(!session||session.user.id!==authUser.id)throw Error('Сессия аккаунта изменилась.');
                  const changed=await updateServerProfile({
                    ...(username!==authUser.username?{username}:{}),
                    ...(avatarColor!==authUser.avatarColor?{avatarColor}:{}),
                  },authUser.id);
                  if(session!==progressRef.current||!session.applyConfirmedIdentity(changed))throw Error('Сессия аккаунта изменилась.');
                  setAuthUser(changed);
                  setData(prev=>({...prev,username:changed.username,avatarColor:changed.avatarColor}));
                }}
                onTogglePro={() => setData((prev) => ({ ...prev, isPro: !prev.isPro }))}
                onToggleTheme={() =>
                  setData((prev) => ({
                    ...prev,
                    theme: prev.theme === 'dark' ? 'light' : 'dark',
                  }))
                }
                onSetDefenseDate={(date) => setData((prev) => ({ ...prev, defenseDate: date }))}
                onReviewHardQuestion={(id, quality: ReviewQuality) => {
                  setData((prev) =>
                    bumpActivity(
                      {
                        ...prev,
                        hardQuestions: prev.hardQuestions.map((q) =>
                          q.id === id ? scheduleNextReview(q, quality, prev.defenseDate) : q,
                        ),
                      },
                      'defense',
                    ),
                  );
                  showToast('Интервал повторения обновлён (SM-2)');
                }}
                onRemoveHardQuestion={(id) =>
                  setData((prev) => ({
                    ...prev,
                    hardQuestions: prev.hardQuestions.filter((q) => q.id !== id),
                  }))
                }
                onResetProgress={handleResetProgress}
                onToast={showToast}
              />
            )}
            </div>}
          </Suspense></ViewBoundary>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-nav" aria-label="Мобильная навигация">
        {mobileTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={route === t.id ? 'page' : undefined}
            className={`mobile-nav-btn ${route === t.id ? 'active' : ''}`}
            onClick={() => handleNavClick(t.id)}
          >
            <span className="mobile-nav-icon">{t.icon}{t.id==='study_assistant'&&data.hardQuestions.length>0&&<span className="mobile-nav-count" aria-label={`${data.hardQuestions.length} сложных вопросов`}>{Math.min(99,data.hardQuestions.length)}</span>}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {paletteOverlay.present && <ViewBoundary compact leave={()=>setPaletteOpen(false)}><Suspense fallback={<div role="status" className="toast">Загружаем поиск…</div>}><CommandPalette
        key={paletteOverlay.cycle}
        closing={paletteOverlay.phase === 'closing'}
        open={paletteOpen}
        sidebarPinned={sidebarPinned}
        onClose={() => setPaletteOpen(false)}
        onSelect={handlePaletteSelect}
      /></Suspense></ViewBoundary>}

      {authOverlay.present && <AuthModal
        key={`auth-dialog:${authOverlay.cycle}`}
        closing={authOverlay.phase === 'closing'}
        open={authOpen}
        defaultColor={data.avatarColor}
        onClose={() => setAuthOpen(false)}
        onSuccess={(user) => void handleAuthSuccess(user)}
      />}

      {toast && (
        <div className="toast" role="status" key={`toast:${toast.id}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default App;
