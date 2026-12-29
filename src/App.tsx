import { useEffect, useState } from 'react';
import {
  BookOpen,
  Calculator,
  FolderKanban,
  LayoutDashboard,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { CustomCoursesPage } from './pages/CustomCoursesPage';
import { DefensePage } from './pages/DefensePage';
import { LearningPage } from './pages/LearningPage';
import { MathPage } from './pages/MathPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProfilePage } from './pages/ProfilePage';
import { fetchBackendHealth } from './services/api';
import type { LastLearningSpot, LearningSectionId } from './services/resumeTracker';
import { scheduleNextReview } from './services/srs';
import { bumpActivity, getDefaultState, loadState, saveState } from './services/store';
import type {
  AppDataState,
  BackendHealth,
  DefenseQuestion,
  DefenseResult,
  ReviewQuality,
  RouteId,
} from './types';

const LAST_ROUTE_KEY = 'spriq_last_route_v1';
const VALID_ROUTES: RouteId[] = [
  'overview',
  'learning',
  'defense',
  'spriki',
  'custom_courses',
  'profile',
];

function loadLastRoute(): RouteId {
  try {
    const raw = window.localStorage.getItem(LAST_ROUTE_KEY);
    if (!raw) return 'overview';
    if (VALID_ROUTES.includes(raw as RouteId)) return raw as RouteId;
    // Миграция старых сохранённых маршрутов
    if (raw === 'ege' || raw === 'oge' || raw === 'code') return 'learning';
    if (raw === 'math' || raw === 'games') return 'spriki';
  } catch {
    // Ignore storage errors
  }
  return 'overview';
}

export function App() {
  const [route, setRoute] = useState<RouteId>(() => loadLastRoute());
  const [data, setData] = useState<AppDataState>(() => loadState());
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [requestedLearningSection, setRequestedLearningSection] =
    useState<LearningSectionId | null>(null);

  // Сохранение последней открытой вкладки (чтобы открывалась после F5)
  useEffect(() => {
    try {
      window.localStorage.setItem(LAST_ROUTE_KEY, route);
    } catch {
      // Ignore storage errors
    }
  }, [route]);

  useEffect(() => {
    saveState(data);
  }, [data]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', data.theme);
  }, [data.theme]);

  useEffect(() => {
    let active = true;
    void fetchBackendHealth().then((health) => {
      if (active) setBackendHealth(health);
    });
    return () => {
      active = false;
    };
  }, []);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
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

  function handleCompleteDefense(_res: DefenseResult) {
    setData((prev) =>
      bumpActivity({
        ...prev,
        weeklyDefenseUsed: prev.isPro ? prev.weeklyDefenseUsed : prev.weeklyDefenseUsed + 1,
        defenseCompleted: prev.defenseCompleted + 1,
      }),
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
      bumpActivity({
        ...prev,
        mathSolved: prev.mathSolved + 1,
        mathCorrect: prev.mathCorrect + (correct ? 1 : 0),
        mathBestStreak: Math.max(prev.mathBestStreak, currentStreak),
      }),
    );
  }

  function handleEgeAnswer(correct: boolean) {
    setData((prev) =>
      bumpActivity({
        ...prev,
        egeSolved: prev.egeSolved + 1,
        egeCorrect: prev.egeCorrect + (correct ? 1 : 0),
      }),
    );
  }

  function handleCodeSolve(taskId: string) {
    setData((prev) => {
      if (prev.codeSolvedIds.includes(taskId)) return prev;
      return bumpActivity({
        ...prev,
        codeSolvedIds: [...prev.codeSolvedIds, taskId],
      });
    });
    showToast('Шаг засчитан');
  }

  function handleGameEnd(won: boolean) {
    setData((prev) =>
      bumpActivity({
        ...prev,
        gamesPlayed: prev.gamesPlayed + 1,
        gamesWon: prev.gamesWon + (won ? 1 : 0),
      }),
    );
  }

  function handleResetProgress() {
    setData((prev) => ({
      ...getDefaultState(),
      theme: prev.theme,
      isPro: prev.isPro,
      username: prev.username,
      avatarColor: prev.avatarColor,
    }));
    showToast('Статистика сброшена');
  }

  const navItems: Array<{ id: RouteId; label: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'overview', label: 'Обзор', icon: <LayoutDashboard size={19} strokeWidth={1.8} /> },
    { id: 'learning', label: 'Обучение', icon: <BookOpen size={19} strokeWidth={1.8} /> },
    {
      id: 'defense',
      label: 'Спринт-защита',
      icon: <ShieldCheck size={19} strokeWidth={1.8} />,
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
    { id: 'defense', label: 'Защита', icon: <ShieldCheck size={19} strokeWidth={1.8} /> },
    { id: 'spriki', label: 'Сприки', icon: <Calculator size={19} strokeWidth={1.8} /> },
    { id: 'custom_courses', label: 'Курсы', icon: <FolderKanban size={19} strokeWidth={1.8} /> },
  ];

  const avatarInitials = (data.username || 'У').trim().slice(0, 2).toUpperCase();

  return (
    <div className="app-shell">
      {/* Desktop Sidebar — раскрывается при наведении мыши */}
      <aside className="sidebar" aria-label="Боковая панель">
        <div className="brand-row">
          <BrandMark size={34} />
          <div className="sidebar-label">
            <div className="brand-title">Spriq</div>
            <div className="brand-sub">Учёба и практика</div>
          </div>
        </div>

        <nav aria-label="Основная навигация" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              title={item.label}
              className={`nav-item ${route === item.id ? 'active' : ''}`}
              onClick={() => setRoute(item.id)}
            >
              {item.icon}
              <span className="sidebar-label">{item.label}</span>
              {item.badge && (
                <span className="nav-item-badge sidebar-label">{item.badge}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer" style={{ marginTop: 'auto' }}>
          <button
            type="button"
            className="nav-item"
            title={data.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            onClick={() =>
              setData((prev) => ({
                ...prev,
                theme: prev.theme === 'dark' ? 'light' : 'dark',
              }))
            }
          >
            {data.theme === 'dark' ? (
              <Sun size={19} strokeWidth={1.8} />
            ) : (
              <Moon size={19} strokeWidth={1.8} />
            )}
            <span className="sidebar-label">
              {data.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="mobile-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <BrandMark size={28} />
          <strong style={{ fontSize: 17, letterSpacing: '-0.02em' }}>Spriq</strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="profile-chip"
            onClick={() => setRoute('profile')}
            aria-label="Открыть профиль"
          >
            <span
              className="profile-avatar"
              style={{ background: data.avatarColor || '#0f766e' }}
            >
              {avatarInitials}
            </span>
            <span>{data.username || 'Студент'}</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: 6 }}
            aria-label="Сменить тему"
            onClick={() =>
              setData((prev) => ({
                ...prev,
                theme: prev.theme === 'dark' ? 'light' : 'dark',
              }))
            }
          >
            {data.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="main-area">
        {/* Desktop Top-Right Profile */}
        <div className="desktop-topbar no-print">
          <button
            type="button"
            className="profile-chip"
            onClick={() => setRoute('profile')}
          >
            <span
              className="profile-avatar"
              style={{ background: data.avatarColor || '#0f766e' }}
            >
              {avatarInitials}
            </span>
            <span>{data.username || 'Студент'}</span>
            <span className={`badge ${data.isPro ? 'badge-accent' : ''}`} style={{ padding: '1px 6px', fontSize: 10 }}>
              {data.isPro ? 'PRO' : 'FREE'}
            </span>
          </button>
        </div>

        <main className="main-content" key={route}>
          {route === 'overview' && (
            <OverviewPage
              data={data}
              onNavigate={setRoute}
              onResumeLearning={handleResumeLearning}
            />
          )}

          {route === 'learning' && (
            <LearningPage
              egeSolved={data.egeSolved}
              egeCorrect={data.egeCorrect}
              codeSolvedIds={data.codeSolvedIds}
              onEgeAnswer={handleEgeAnswer}
              onCodeSolve={handleCodeSolve}
              requestedSection={requestedLearningSection}
              onClearRequestedSection={() => setRequestedLearningSection(null)}
            />
          )}

          {route === 'defense' && (
            <DefensePage
              data={data}
              onCompleteDefense={handleCompleteDefense}
              onToggleHard={handleToggleHard}
              onToast={showToast}
              onOpenPro={() => setRoute('profile')}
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
              username={data.username || 'Студент'}
              onStepSolved={handleCodeSolve}
              onToast={showToast}
            />
          )}

          {route === 'profile' && (
            <ProfilePage
              data={data}
              backendHealth={backendHealth}
              onUpdateIdentity={(username, avatarColor) =>
                setData((prev) => ({ ...prev, username, avatarColor }))
              }
              onTogglePro={() =>
                setData((prev) => ({ ...prev, isPro: !prev.isPro }))
              }
              onToggleTheme={() =>
                setData((prev) => ({
                  ...prev,
                  theme: prev.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              onSetDefenseDate={(date) =>
                setData((prev) => ({ ...prev, defenseDate: date }))
              }
              onReviewHardQuestion={(id, quality: ReviewQuality) => {
                setData((prev) =>
                  bumpActivity({
                    ...prev,
                    hardQuestions: prev.hardQuestions.map((q) =>
                      q.id === id ? scheduleNextReview(q, quality, prev.defenseDate) : q,
                    ),
                  }),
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
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-nav" aria-label="Мобильная навигация">
        {mobileTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`mobile-nav-btn ${route === t.id ? 'active' : ''}`}
            onClick={() => setRoute(t.id)}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
