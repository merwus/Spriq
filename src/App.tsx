import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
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
import { BrandMark } from './components/BrandMark';
import { CommandPalette, type CommandPaletteTarget } from './components/CommandPalette';
import { OverviewPage } from './pages/OverviewPage';
import { fetchBackendHealth } from './services/api';
import {
  fetchCurrentUser,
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

function PageLoader() {
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 56, color: 'var(--text-secondary)' }}>
      <Loader2 size={22} className="spin" /> Загрузка раздела…
    </div>
  );
}

export function App() {
  const [route, setCurrentRoute] = useState<RouteId>(() => loadLastRoute());
  function setRoute(next: RouteId) {
    if (routeFromHash() !== next) window.history.pushState(null, '', `#/${next}`);
    setCurrentRoute(next);
  }
  useEffect(() => {
    if (!routeFromHash()) window.history.replaceState(null, '', `#/${loadLastRoute()}`);
    const restore = () => setCurrentRoute(routeFromHash() ?? 'overview');
    window.addEventListener('popstate', restore);
    window.addEventListener('hashchange', restore);
    return () => { window.removeEventListener('popstate', restore); window.removeEventListener('hashchange', restore); };
  }, []);
  const [data, setData] = useState<AppDataState>(() => loadState());
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_PIN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [requestedLearningSection, setRequestedLearningSection] =
    useState<LearningSectionId | null>(null);
  const [requestedAssistantSection, setRequestedAssistantSection] =
    useState<StudyAssistantSectionId | null>(null);
  const [routeResetSeq, setRouteResetSeq] = useState<Partial<Record<RouteId, number>>>({});
  const progressRef = useRef<ProgressSession | null>(null);
  const authGeneration = useRef(0);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('loading');

  async function connectAccount(user: AuthUser) {
    ++authGeneration.current;
    progressRef.current?.close();
    const session = new ProgressSession(user, setSyncStatus);
    progressRef.current = session;
    const state = await session.read();
    if (progressRef.current !== session) return;
    setAuthUser(user);
    setData(state);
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

  useEffect(() => {
    let active = true;
    void fetchBackendHealth().then((health) => {
      if (active) setBackendHealth(health);
    });
    const generation = authGeneration.current;
    void fetchCurrentUser().then((user) => {
      if (active && user && authGeneration.current === generation) void connectAccount(user);
    });
    return () => { active = false; progressRef.current?.close(); progressRef.current = null; };
  }, []);

  // Глобальный Ctrl+K / Cmd+K для командной палитры
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }

  function handleNavClick(targetRoute: RouteId) {
    if (targetRoute === route) {
      if(targetRoute==='custom_courses'&&window.location.hash.includes('?'))window.history.replaceState(null,'','#/custom_courses');
      if (targetRoute === 'learning') {
        saveLearningSection(null);
        setRequestedLearningSection(null);
      } else if (targetRoute === 'spriki') {
        try {
          window.localStorage.removeItem('spriq_spriki_section_v1');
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
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setRoute(targetRoute);
  }

  function handlePaletteSelect(target: CommandPaletteTarget) {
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
              topicTab: 'theory',
            };
        // Для CS-главы определяем точную вкладку по id
        if (target.csLessonId) {
          if (target.csLessonId.startsWith('cs_prin_')) navPayload.hubTab = 'principles';
          else if (target.csLessonId.startsWith('cs_pat_')) navPayload.hubTab = 'patterns';
          else if (target.csLessonId.startsWith('cs_sd_')) navPayload.hubTab = 'system_design';
          else if (target.csLessonId.startsWith('cs_eng_')) navPayload.hubTab = 'engineering';
        }
        window.localStorage.setItem('spriq_code_nav_v1', JSON.stringify(navPayload));
      } catch {
        // ignore
      }
    }
    setRoute(target.route);
  }

  function handleResumeLearning(spot: LastLearningSpot | null) {
    if (!spot) {
      setRoute('learning');
      return;
    }
    if (spot.route === 'custom_courses') {
      setRoute('custom_courses');
      return;
    }
    if (spot.learningSection) {
      setRequestedLearningSection(spot.learningSection);
    }
    setRoute('learning');
  }

  async function handleAuthSuccess(user: AuthUser) {
    await connectAccount(user);
    if (progressRef.current?.user.id === user.id) showToast(`Вы вошли как ${user.username}.`);
  }

  async function handleLogout() {
    ++authGeneration.current;
    const session = progressRef.current;
    // The local journal retains unacknowledged edits even if the network is down.
    session?.close();
    progressRef.current = null;
    if (!(await logoutUser())) {
      showToast('Сервер не подтвердил выход. Попробуйте ещё раз после восстановления связи.');
      if (session) await connectAccount(session.user);
      return;
    }
    setAuthUser(null);
    setData(loadState());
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
    showToast('Прогресс засчитан');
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
      label: 'Пользовательские программы',
      icon: <FolderKanban size={19} strokeWidth={1.8} />,
    },
  ];

  const mobileTabs: Array<{ id: RouteId; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Обзор', icon: <LayoutDashboard size={19} strokeWidth={1.8} /> },
    { id: 'learning', label: 'Обучение', icon: <BookOpen size={19} strokeWidth={1.8} /> },
    { id: 'study_assistant', label: 'Помощник', icon: <Sparkles size={19} strokeWidth={1.8} /> },
    { id: 'spriki', label: 'Сприки', icon: <Calculator size={19} strokeWidth={1.8} /> },
    { id: 'custom_courses', label: 'Курсы', icon: <FolderKanban size={19} strokeWidth={1.8} /> },
  ];

  const avatarInitials = (data.username || 'У').trim().slice(0, 2).toUpperCase();

  return (
    <div className="app-shell">
      {/* Desktop Sidebar — раскрывается по наведению или закрепляется кнопкой */}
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
            <div className="brand-sub">Учёба и практика</div>
          </div>
        </button>

        <nav aria-label="Основная навигация" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              title={item.label}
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

        <div className="sidebar-footer" style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <button
            type="button"
            className="nav-item"
            title={sidebarPinned ? 'Открепить панель' : 'Закрепить панель'}
            onClick={(e) => {
              e.currentTarget.blur();
              setSidebarPinned((p) => !p);
            }}
          >
            {sidebarPinned ? <PinOff size={18} strokeWidth={1.8} /> : <Pin size={18} strokeWidth={1.8} />}
            <span className="sidebar-label">
              {sidebarPinned ? 'Режим наведения' : 'Закрепить панель'}
            </span>
          </button>
          <button
            type="button"
            className="nav-item"
            title={data.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            onClick={(e) => {
              e.currentTarget.blur();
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
          <strong style={{ fontSize: 17, letterSpacing: '-0.02em' }}>Spriq</strong>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" className="btn btn-ghost btn-sm" style={{ padding: 6 }} aria-label="Поиск" onClick={() => setPaletteOpen(true)}>
            <Search size={17} />
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label={data.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'} onClick={() => setData((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))}>{data.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button type="button" className="profile-chip" onClick={() => setRoute('profile')} aria-label="Профиль">
            <span className="profile-avatar" style={{ background: data.avatarColor || '#0f766e' }}>
              {avatarInitials}
            </span>
            <span>{data.username || 'Студент'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className={`main-area ${sidebarPinned ? 'sidebar-pinned' : ''}`}>
        <div className="desktop-topbar no-print" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="search-trigger"
            aria-label="Поиск по Spriq"
            aria-expanded={paletteOpen}
            onClick={() => setPaletteOpen((prev) => !prev)}
          >
            <Search size={14} />
            <span>Поиск по Spriq…</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!authUser && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAuthOpen(true)}>
                Войти
              </button>
            )}
            <button type="button" className="profile-chip" onClick={() => setRoute('profile')}>
              <span className="profile-avatar" style={{ background: data.avatarColor || '#0f766e' }}>
                {avatarInitials}
              </span>
              <span>{data.username || 'Студент'}</span>
              <span className={`badge ${data.isPro ? 'badge-accent' : ''}`} style={{ padding: '1px 6px', fontSize: 10 }}>
                {data.isPro ? 'PRO' : 'FREE'}
              </span>
            </button>
          </div>
        </div>

        <main className="main-content" key={`${route}:${routeResetSeq[route] ?? 0}`}>
          {route === 'overview' && (
            <OverviewPage
              data={data}
              onNavigate={setRoute}
              onResumeLearning={handleResumeLearning}
            />
          )}

          <Suspense fallback={<PageLoader />}>
            {route === 'learning' && (
              <LearningPage
                egeSolved={data.egeSolved}
                egeCorrect={data.egeCorrect}
                ogeSolved={data.ogeSolved}
                ogeCorrect={data.ogeCorrect}
                codeSolvedIds={data.codeSolvedIds}
                csSolvedIds={data.csSolvedIds}
                onEgeAnswer={handleEgeAnswer}
                onOgeAnswer={handleOgeAnswer}
                onCodeSolve={handleCodeSolve}
                onForeignLangSolved={handleForeignLangSolved}
                onToast={showToast}
                requestedSection={requestedLearningSection}
                onClearRequestedSection={() => setRequestedLearningSection(null)}
              />
            )}

            {route === 'study_assistant' && (
              <StudyAssistantPage
                data={data}
                onCompleteDefense={handleCompleteDefense}
                onToggleHard={handleToggleHard}
                onNotesActivity={() =>
                  setData((prev) => bumpActivity(prev, 'notes'))
                }
                onInterviewComplete={(scorePct, trackTitle) => {
                  setData((prev) => bumpActivity(prev, 'interview'));
                  showToast(`Собеседование «${trackTitle}»: ${scorePct}%`);
                }}
                onToast={showToast}
                onOpenPro={() => setRoute('profile')}
                requestedSection={requestedAssistantSection}
                onClearRequestedSection={() => setRequestedAssistantSection(null)}
              />
            )}

            {route === 'spriki' && (
              <MathPage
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
              <ProfilePage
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
                onUpdateIdentity={(username, avatarColor) => {
                  setData((prev) => ({ ...prev, username, avatarColor }));
                  if (authUser) {
                    void updateServerProfile(username, avatarColor);
                  }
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
          </Suspense>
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
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {paletteOpen && <CommandPalette
        open={paletteOpen}
        sidebarPinned={sidebarPinned}
        onClose={() => setPaletteOpen(false)}
        onSelect={handlePaletteSelect}
      />}

      {authOpen && <AuthModal
        open={authOpen}
        defaultColor={data.avatarColor}
        onClose={() => setAuthOpen(false)}
        onSuccess={(user) => void handleAuthSuccess(user)}
      />}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
