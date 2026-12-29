import {
  ArrowRight,
  BookOpen,
  Calculator,
  Code2,
  Cpu,
  Flame,
  Gamepad2,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { computeStreak, todayKey } from '../services/store';
import { daysUntilDefense, isDueForReview } from '../services/srs';
import type { AppDataState, BackendHealth, RouteId } from '../types';

interface OverviewPageProps {
  data: AppDataState;
  backendHealth: BackendHealth | null;
  onNavigate: (route: RouteId) => void;
}

export function OverviewPage({ data, backendHealth, onNavigate }: OverviewPageProps) {
  const streak = computeStreak(data.activityByDay);
  const totalActions =
    data.mathSolved +
    data.egeSolved +
    data.codeSolvedIds.length +
    data.defenseCompleted +
    data.philosophyEntries.length +
    data.gamesPlayed;

  const mathAcc =
    data.mathSolved > 0 ? Math.round((data.mathCorrect / data.mathSolved) * 100) : 0;
  const daysLeft = daysUntilDefense(data.defenseDate);
  const dueReviews = data.hardQuestions.filter(isDueForReview).length;

  // Последние 28 дней для тепловой карты активности
  const days = Array.from({ length: 28 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (27 - i));
    const key = todayKey(d);
    const count = data.activityByDay[key] ?? 0;
    return { key, count, label: d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) };
  });

  const modules: Array<{
    id: RouteId;
    title: string;
    desc: string;
    meta: string;
    icon: React.ReactNode;
    accent?: boolean;
  }> = [
    {
      id: 'defense',
      title: 'Спринт-защита',
      desc: 'Разбор отчёта, диплома или кода с генерацией каверзных вопросов комиссии.',
      meta: data.isPro
        ? 'Безлимит • Pro'
        : `Лимит недели: ${data.weeklyDefenseUsed}/${data.weeklyDefenseLimit}`,
      icon: <ShieldCheck size={20} strokeWidth={1.8} />,
      accent: true,
    },
    {
      id: 'math',
      title: 'Быстрая математика',
      desc: 'Устный счёт, проценты, степени и логика с точной проверкой ответа.',
      meta: data.mathSolved > 0 ? `Решено: ${data.mathSolved} (${mathAcc}%)` : 'Начать серию',
      icon: <Calculator size={20} strokeWidth={1.8} />,
    },
    {
      id: 'ege',
      title: 'ЕГЭ',
      desc: '12 направлений, по 100 полных вариантов (ФИПИ, Кабанов, Школково, NeoFamily, Яндекс Учебник).',
      meta: data.egeSolved > 0 ? `Решено: ${data.egeSolved}` : '1 200 вариантов',
      icon: <GraduationCap size={20} strokeWidth={1.8} />,
    },
    {
      id: 'oge',
      title: 'ОГЭ',
      desc: '10 предметов 9 класса, по 100 полных вариантов и проверка по критериям ФИПИ.',
      meta: '1 000 вариантов',
      icon: <GraduationCap size={20} strokeWidth={1.8} />,
    },
    {
      id: 'code',
      title: 'Программирование',
      desc: '7 языков (Python, SQL, TypeScript, Go, Rust, C++, Java): теория, практика и пошаговые подсказки ИИ.',
      meta: `Темы: ${data.codeSolvedIds.length}/24`,
      icon: <Code2 size={20} strokeWidth={1.8} />,
    },
    {
      id: 'philosophy',
      title: 'Философия дня',
      desc: 'Осмысление дилеммы и разбор аргументов без рекламы.',
      meta:
        data.philosophyEntries.length > 0
          ? `Заметок: ${data.philosophyEntries.length}`
          : 'Без рекламы',
      icon: <BookOpen size={20} strokeWidth={1.8} />,
    },
    {
      id: 'games',
      title: 'Мини-игры',
      desc: 'Шахматы с реальными правилами и морской бой против бота.',
      meta: data.gamesPlayed > 0 ? `Побед: ${data.gamesWon}/${data.gamesPlayed}` : '2 игры',
      icon: <Gamepad2 size={20} strokeWidth={1.8} />,
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Добро пожаловать в Spriq</h1>
          <p className="page-subtitle">
            Единое пространство для тренировки мышления, микрообучения и уверенной подготовки к
            защите проектов на базе открытых моделей Hugging Face Transformers.
          </p>
        </div>

        <span
          className={`badge ${backendHealth?.genLoaded ? 'badge-success' : 'badge-info'}`}
          title={
            backendHealth
              ? `Устройство: ${backendHealth.device}, модель: ${backendHealth.genModel}`
              : 'Запустите backend/main.py для работы через Transformers'
          }
        >
          <Cpu size={12} />
          {backendHealth?.genLoaded
            ? `Transformers: ${backendHealth.genModel.split('/').pop()}`
            : backendHealth
              ? 'API подключён • local-nlp'
              : 'Автономный режим • local-nlp'}
        </span>
      </div>

      {/* Метрики */}
      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="stat-value">{totalActions}</span>
            <span className="badge badge-accent">Всего</span>
          </div>
          <div className="stat-label">Выполненных активностей</div>
        </div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="stat-value">{streak}</span>
            <Flame size={18} color={streak > 0 ? '#d97706' : '#888f9a'} />
          </div>
          <div className="stat-label">Дней подряд</div>
        </div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="stat-value">{data.mathSolved > 0 ? `${mathAcc}%` : '—'}</span>
          </div>
          <div className="stat-label">Точность в математике</div>
        </div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="stat-value">
              {daysLeft !== null && daysLeft >= 0 ? daysLeft : data.hardQuestions.length}
            </span>
            {dueReviews > 0 && (
              <span className="badge badge-warning tabular">Повтор: {dueReviews}</span>
            )}
          </div>
          <div className="stat-label">
            {daysLeft !== null && daysLeft >= 0
              ? 'Дней до защиты'
              : 'Сложных вопросов к защите'}
          </div>
        </div>
      </div>

      {/* Карточки модулей */}
      <h2 className="section-title">Модули платформы</h2>
      <div className="grid-3" style={{ marginBottom: 24 }}>
        {modules.map((m) => (
          <button
            key={m.id}
            type="button"
            className="card card-interactive"
            onClick={() => onNavigate(m.id)}
            style={
              m.accent
                ? {
                    borderColor: 'var(--accent-border)',
                    background:
                      'linear-gradient(180deg, var(--accent-soft) 0%, var(--surface) 48%)',
                  }
                : undefined
            }
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
              <div className={`icon-box ${m.accent ? 'icon-box-accent' : ''}`}>{m.icon}</div>
              <span className={`badge ${m.accent ? 'badge-accent' : ''}`}>{m.meta}</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6, color: 'var(--text)' }}>
              {m.title}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14, lineHeight: 1.45 }}>
              {m.desc}
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                fontWeight: 600,
                color: m.accent ? 'var(--accent)' : 'var(--text)',
              }}
            >
              Открыть <ArrowRight size={14} />
            </div>
          </button>
        ))}
      </div>

      {/* Активность за 28 дней */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 className="section-title" style={{ margin: 0 }}>
              Активность за 4 недели
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0' }}>
              Все данные хранятся локально в вашем браузере
            </p>
          </div>
          <span className="badge mono tabular">
            {days.reduce((acc, d) => acc + d.count, 0)} действий
          </span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
            gap: 6,
          }}
        >
          {days.map((d) => {
            const bg =
              d.count === 0
                ? 'var(--surface-subtle)'
                : d.count <= 2
                  ? 'rgba(15, 118, 110, 0.28)'
                  : d.count <= 5
                    ? 'rgba(15, 118, 110, 0.58)'
                    : 'var(--accent)';
            return (
              <div
                key={d.key}
                title={`${d.label}: ${d.count}`}
                style={{
                  aspectRatio: '1',
                  borderRadius: 5,
                  background: bg,
                  border: '1px solid var(--border)',
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
