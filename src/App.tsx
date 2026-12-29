import { useEffect, useState } from 'react';
import {
  Calculator,
  Code2,
  Gamepad2,
  GraduationCap,
  LayoutDashboard,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { CodePage } from './pages/CodePage';
import { DefensePage } from './pages/DefensePage';
import { ExamPage } from './pages/ExamPage';
import { GamesPage } from './pages/GamesPage';
import { MathPage } from './pages/MathPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProfilePage } from './pages/ProfilePage';
import { fetchBackendHealth } from './services/api';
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
  'defense',
  'math',
  'ege',
  'oge',
  'code',
  'games',
  'profile',
];

function loadLastRoute(): RouteId {
  try {
    const raw = window.localStorage.getItem(LAST_ROUTE_KEY) as RouteId | null;
    if (raw && VALID_ROUTES.includes(raw)) return raw;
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

  // Сохранение последней открытой вкладки (чтобы открывалась после F5)
  useEffect(() => {
    try {
      window.localStorage.setItem(LAST_ROUTE_KEY, route);
    } catch {
      // Ignore storage errors
    }
  }, [route]);

  // Сохранение состояния в localStorage
  useEffect(() => {
    saveState(data);
  }, [data]);

  // Синхронизация темы
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', data.theme);
  }, [data.theme]);

  // Проверка доступности Python-бэкенда с Hugging Face transformers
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
    showToast('Задача по коду засчитана');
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
    }));
    showToast('Статистика сброшена');
  }

  const navMain: Array<{ id: RouteId; label: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'overview', label: 'Обзор', icon: <LayoutDashboard size={18} strokeWidth={1.8} /> },
    {
      id: 'defense',
      label: 'Спринт-защита',
      icon: <ShieldCheck size={18} strokeWidth={1.8} />,
      badge: data.hardQuestions.length > 0 ? String(data.hardQuestions.length) : undefined,
    },
  ];

  const navPractice: Array<{ id: RouteId; label: string; icon: React.ReactNode }> = [
    { id: 'math', label: 'Сприки', icon: <Calculator size={18} strokeWidth={1.8} /> },
    { id: 'ege', label: 'ЕГЭ', icon: <GraduationCap size={18} strokeWidth={1.8} /> },
    { id: 'oge', label: 'ОГЭ', icon: <GraduationCap size={18} strokeWidth={1.8} /> },
    { id: 'code', label: 'Программирование', icon: <Code2 size={18} strokeWidth={1.8} /> },
    { id: 'games', label: 'Мини-игры', icon: <Gamepad2 size={18} strokeWidth={1.8} /> },
  ];

  const mobileTabs: Array<{ id: RouteId; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Обзор', icon: <LayoutDashboard size={19} strokeWidth={1.8} /> },
    { id: 'defense', label: 'Защита', icon: <ShieldCheck size={19} strokeWidth={1.8} /> },
    { id: 'ege', label: 'ЕГЭ', icon: <GraduationCap size={19} strokeWidth={1.8} /> },
    { id: 'oge', label: 'ОГЭ', icon: <GraduationCap size={19} strokeWidth={1.8} /> },
    { id: 'profile', label: 'Профиль', icon: <User size={19} strokeWidth={1.8} /> },
  ];

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar">
        <div className="brand-row">
          <BrandMark size={34} />
          <div>
            <div className="brand-title">Spriq</div>
            <div className="brand-sub">Интеллектуальные спринты</div>
          </div>
        </div>

        <nav aria-label="Основная навигация">
          {navMain.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${route === item.id ? 'active' : ''}`}
              onClick={() => setRoute(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge && <span className="nav-item-badge">{item.badge}</span>}
            </button>
          ))}

          <div className="nav-section-label">Тренировки</div>
          {navPractice.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${route === item.id ? 'active' : ''}`}
              onClick={() => setRoute(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className={`nav-item ${route === 'profile' ? 'active' : ''}`}
            onClick={() => setRoute('profile')}
          >
            <User size={18} strokeWidth={1.8} />
            <span>Профиль</span>
            <span className="nav-item-badge">{data.isPro ? 'PRO' : 'FREE'}</span>
          </button>

          <button
            type="button"
            className="nav-item"
            onClick={() =>
              setData((prev) => ({
                ...prev,
                theme: prev.theme === 'dark' ? 'light' : 'dark',
              }))
            }
          >
            {data.theme === 'dark' ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}
            <span>{data.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}</span>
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
          <span className={`badge ${data.isPro ? 'badge-accent' : ''}`}>
            {data.isPro ? 'PRO' : 'FREE'}
          </span>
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
        <main className="main-content" key={route}>
          {route === 'overview' && (
            <OverviewPage
              data={data}
              backendHealth={backendHealth}
              onNavigate={setRoute}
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

          {route === 'math' && (
            <MathPage
              isPro={data.isPro}
              totalSolved={data.mathSolved}
              totalCorrect={data.mathCorrect}
              bestStreak={data.mathBestStreak}
              onAnswer={handleMathAnswer}
              onToast={showToast}
            />
          )}

          {route === 'ege' && (
            <ExamPage
              exam="ege"
              totalSolved={data.egeSolved}
              totalCorrect={data.egeCorrect}
              onAnswer={handleEgeAnswer}
            />
          )}

          {route === 'oge' && (
            <ExamPage
              exam="oge"
              totalSolved={data.egeSolved}
              totalCorrect={data.egeCorrect}
              onAnswer={handleEgeAnswer}
            />
          )}

          {route === 'code' && (
            <CodePage
              solvedIds={data.codeSolvedIds}
              onSolve={handleCodeSolve}
            />
          )}

          {route === 'games' && (
            <GamesPage
              gamesWon={data.gamesWon}
              gamesPlayed={data.gamesPlayed}
              onGameEnd={handleGameEnd}
            />
          )}

          {route === 'profile' && (
            <ProfilePage
              data={data}
              backendHealth={backendHealth}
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
