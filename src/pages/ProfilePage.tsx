import { useState } from 'react';
import {
  BookmarkX,
  CalendarClock,
  Cpu,
  Eye,
  EyeOff,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { TOTAL_PROG_TOPICS } from '../data/programmingCurriculum';
import { daysUntilDefense, formatNextReview, isDueForReview } from '../services/srs';
import type { AppDataState, BackendHealth, ReviewQuality } from '../types';

interface ProfilePageProps {
  data: AppDataState;
  backendHealth: BackendHealth | null;
  onUpdateIdentity: (username: string, avatarColor: string) => void;
  onTogglePro: () => void;
  onToggleTheme: () => void;
  onSetDefenseDate: (date: string | null) => void;
  onReviewHardQuestion: (id: string, quality: ReviewQuality) => void;
  onRemoveHardQuestion: (id: string) => void;
  onResetProgress: () => void;
}

const AVATAR_COLORS = ['#0f766e', '#0284c7', '#7c3aed', '#ea580c', '#e11d48', '#16a34a'];

export function ProfilePage({
  data,
  backendHealth,
  onUpdateIdentity,
  onTogglePro,
  onToggleTheme,
  onSetDefenseDate,
  onReviewHardQuestion,
  onRemoveHardQuestion,
  onResetProgress,
}: ProfilePageProps) {
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const initials = (data.username || 'У').trim().slice(0, 2).toUpperCase();

  const mathAcc =
    data.mathSolved > 0 ? Math.round((data.mathCorrect / data.mathSolved) * 100) : 0;
  const egeAcc =
    data.egeSolved > 0 ? Math.round((data.egeCorrect / data.egeSolved) * 100) : 0;

  const daysLeft = daysUntilDefense(data.defenseDate);
  const dueCount = data.hardQuestions.filter(isDueForReview).length;

  function toggleReveal(id: string) {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div style={{ maxWidth: 860 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Профиль и настройки</h1>
          <p className="page-subtitle">
            Дата защиты, интервальное повторение (SM-2), тариф Spriq Free / Pro, тема оформления и
            состояние локальной модели Transformers.
          </p>
        </div>
      </div>

      {/* Профиль пользователя (юзернейм и аватар) */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: data.avatarColor || '#0f766e',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 20,
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            {initials}
          </div>
          <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Юзернейм (отображается в правом верхнем углу)
              <input
                className="input"
                style={{ marginTop: 4, maxWidth: 280 }}
                value={data.username}
                maxLength={28}
                onChange={(e) => onUpdateIdentity(e.target.value, data.avatarColor)}
                placeholder="Ваш никнейм"
              />
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Цвет аватара:</span>
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateIdentity(data.username, c)}
                  aria-label={c}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    background: c,
                    border: data.avatarColor === c ? '3px solid var(--text)' : '2px solid transparent',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Дата защиты и планировщик SM-2 */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 16, marginBottom: 4 }}>
              <CalendarClock size={18} color="var(--accent)" />
              Дата защиты и интервальное повторение (SM-2)
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
              Укажите дату экзамена или защиты диплома — алгоритм SM-2 автоматически подберёт
              интервалы повторов так, чтобы вы успели закрепить каждый сложный вопрос до этого дня.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="date"
              className="input"
              style={{ width: 170 }}
              value={data.defenseDate ?? ''}
              onChange={(e) => onSetDefenseDate(e.target.value || null)}
            />
            {data.defenseDate && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onSetDefenseDate(null)}
              >
                Очистить
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          {daysLeft !== null && (
            <span className={`badge ${daysLeft <= 3 ? 'badge-warning' : 'badge-accent'} tabular`}>
              {daysLeft > 0
                ? `До защиты: ${daysLeft} дн.`
                : daysLeft === 0
                  ? 'Защита сегодня'
                  : 'Дата защиты прошла'}
            </span>
          )}
          <span className={`badge ${dueCount > 0 ? 'badge-info' : 'badge-success'} tabular`}>
            {dueCount > 0 ? `К повторению сегодня: ${dueCount}` : 'Все карточки повторены'}
          </span>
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
          <div className="stat-value">{data.codeSolvedIds.length}/{TOTAL_PROG_TOPICS}</div>
          <div className="stat-label">Программирование (тем)</div>
        </div>
      </div>

      {/* Колода интервального повторения SM-2 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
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
          добавить карточку в расписание интервального повторения SM-2.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {data.hardQuestions.map((q) => {
            const revealed = revealedIds.has(q.id);
            const due = isDueForReview(q);
            return (
              <div key={q.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                      {q.documentName && <span className="badge badge-accent">{q.documentName}</span>}
                      <span className="badge">{q.category}</span>
                      <span className={`badge ${due ? 'badge-warning' : 'badge-success'}`}>
                        Повтор: {formatNextReview(q.srs?.nextReviewDate)}
                      </span>
                      {q.srs && q.srs.reps > 0 && (
                        <span className="badge mono">rep {q.srs.reps}</span>
                      )}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 10 }}>
                      {q.question}
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => toggleReveal(q.id)}
                    >
                      {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                      {revealed ? 'Скрыть ответ' : 'Показать ответ'}
                    </button>

                    {revealed && (
                      <div style={{ marginTop: 10 }}>
                        <div
                          style={{
                            padding: '12px 14px',
                            borderRadius: 'var(--radius-md)',
                            background: 'var(--success-soft)',
                            border: '1px solid var(--success-border)',
                            fontSize: 13.5,
                            lineHeight: 1.5,
                            marginBottom: 10,
                          }}
                        >
                          {q.referenceAnswer}
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)', marginRight: 4 }}>
                            Как вспомнили?
                          </span>
                          {(
                            [
                              ['again', 'Не помню'],
                              ['hard', 'Сложно'],
                              ['good', 'Нормально'],
                              ['easy', 'Легко'],
                            ] as Array<[ReviewQuality, string]>
                          ).map(([quality, label]) => (
                            <button
                              key={quality}
                              type="button"
                              className={`btn btn-sm ${quality === 'good' ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() => {
                                onReviewHardQuestion(q.id, quality);
                                setRevealedIds((prev) => {
                                  const next = new Set(prev);
                                  next.delete(q.id);
                                  return next;
                                });
                              }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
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
            );
          })}
        </div>
      )}
    </div>
  );
}
