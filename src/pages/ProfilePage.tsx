import { BookmarkX, Cpu, Moon, RotateCcw, ShieldCheck, Sun } from 'lucide-react';
import type { AppDataState, BackendHealth } from '../types';

interface ProfilePageProps {
  data: AppDataState;
  backendHealth: BackendHealth | null;
  onTogglePro: () => void;
  onToggleTheme: () => void;
  onRemoveHardQuestion: (id: string) => void;
  onResetProgress: () => void;
}

export function ProfilePage({
  data,
  backendHealth,
  onTogglePro,
  onToggleTheme,
  onRemoveHardQuestion,
  onResetProgress,
}: ProfilePageProps) {
  const mathAcc =
    data.mathSolved > 0 ? Math.round((data.mathCorrect / data.mathSolved) * 100) : 0;
  const egeAcc =
    data.egeSolved > 0 ? Math.round((data.egeCorrect / data.egeSolved) * 100) : 0;

  return (
    <div style={{ maxWidth: 860 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Профиль и настройки</h1>
          <p className="page-subtitle">
            Управление тарифом Spriq Free / Pro, темой оформления, состоянием локальной модели
            Transformers и сохранёнными сложными вопросами.
          </p>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 20 }}>
        {/* Тариф */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              Тариф {data.isPro ? 'Spriq Pro' : 'Spriq Free'}
            </div>
            <span className={`badge ${data.isPro ? 'badge-accent' : ''}`}>
              {data.isPro ? '299 ₽/мес • демо' : '0 ₽/мес'}
            </span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 14px', lineHeight: 1.5 }}>
            {data.isPro
              ? 'Реклама ожидания и партнёрские примеры отключены. Доступны безлимитные разборы в «Спринт-защите» и экспорт шпаргалки в .md.'
              : `Лимит в «Спринт-защите»: ${data.weeklyDefenseUsed}/${data.weeklyDefenseLimit} на неделе. В математике и на экране ожидания показаны помеченные партнёрские примеры.`}
          </p>
          <button
            type="button"
            className={`btn btn-sm ${data.isPro ? 'btn-secondary' : 'btn-primary'}`}
            onClick={onTogglePro}
          >
            <ShieldCheck size={14} />
            {data.isPro ? 'Переключить на Free' : 'Протестировать Spriq Pro'}
          </button>
        </div>

        {/* Тема и Backend */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Тема оформления</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {data.theme === 'dark' ? 'Тёмная' : 'Светлая (бумажная)'}
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleTheme}>
              {data.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              {data.theme === 'dark' ? 'Светлая' : 'Тёмная'}
            </button>
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 14, marginBottom: 4 }}>
              <Cpu size={14} /> Статус Hugging Face Transformers
            </div>
            {backendHealth ? (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                API подключён • Режим: <strong className="mono">{backendHealth.engine}</strong>
                <br />
                Модель: <span className="mono">{backendHealth.genModel}</span> ({backendHealth.device})
              </div>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Backend сейчас не запущен — работает встроенный локальный NLP-режим. Для запуска
                открытых моделей выполните <span className="mono">uvicorn main:app --port 8000</span> в{' '}
                <span className="mono">backend/</span>.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Статистика */}
      <h2 className="section-title">Сводная статистика</h2>
      <div className="grid-4" style={{ marginBottom: 24 }}>
        <div className="card">
          <div className="stat-value">{data.defenseCompleted}</div>
          <div className="stat-label">Разборов защиты</div>
        </div>
        <div className="card">
          <div className="stat-value">{data.mathSolved > 0 ? `${mathAcc}%` : '—'}</div>
          <div className="stat-label">Математика ({data.mathSolved} задач)</div>
        </div>
        <div className="card">
          <div className="stat-value">{data.egeSolved > 0 ? `${egeAcc}%` : '—'}</div>
          <div className="stat-label">ЕГЭ ({data.egeSolved} заданий)</div>
        </div>
        <div className="card">
          <div className="stat-value">{data.codeSolvedIds.length}/5</div>
          <div className="stat-label">Практика кода</div>
        </div>
      </div>

      {/* Сохранённые сложные вопросы */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Сложные вопросы к защите ({data.hardQuestions.length})
        </h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onResetProgress}>
          <RotateCcw size={13} /> Сбросить прогресс
        </button>
      </div>

      {data.hardQuestions.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
          Пока нет отмеченных вопросов. В модуле «Спринт-защита» нажимайте «Сложный», чтобы
          собрать здесь личный список для повторения.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {data.hardQuestions.map((q) => (
            <div key={q.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                    {q.documentName && <span className="badge badge-accent">{q.documentName}</span>}
                    <span className="badge">{q.category}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 6 }}>{q.question}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {q.referenceAnswer}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onRemoveHardQuestion(q.id)}
                  aria-label="Удалить из сложных"
                >
                  <BookmarkX size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
