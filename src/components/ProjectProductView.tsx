import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Lock,
  Play,
  Terminal,
} from 'lucide-react';
import type { ProgLanguage } from '../data/programmingCurriculum';
import { getLanguageFiles } from '../services/projectFilesStore';

interface ProjectProductViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  onOpenLearning: () => void;
  onOpenTopicPractice: (topicId: string) => void;
}

export function ProjectProductView({
  language,
  solvedIds,
  onOpenLearning,
  onOpenTopicPractice,
}: ProjectProductViewProps) {
  const filesMap = useMemo(
    () => getLanguageFiles(language.id),
    [language.id, solvedIds],
  );

  // Последний пройденный урок определяет текущую версию продукта
  const lastCompletedIndex = useMemo(() => {
    let last = -1;
    language.topics.forEach((t, idx) => {
      if (solvedIds.includes(t.id) || Boolean(filesMap[t.id])) {
        last = idx;
      }
    });
    return last;
  }, [language.topics, solvedIds, filesMap]);

  const unlockedCount = lastCompletedIndex + 1;
  const pct = Math.round((unlockedCount / language.topics.length) * 100);
  const versionLabel = `v0.${unlockedCount}`;

  // Интерактивное состояние для демо-продукта
  const [sampleInput, setSampleInput] = useState('Spriq помогает учить код и готовиться к защите');
  const [checkedHabits, setCheckedHabits] = useState<string[]>(['Повторить теорию']);
  const [runs, setRuns] = useState(1);

  if (lastCompletedIndex < 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '40px 24px' }}>
        <div className="icon-box" style={{ margin: '0 auto 14px' }}>
          <Lock size={20} />
        </div>
        <h2 style={{ fontSize: 19, fontWeight: 700, margin: '0 0 8px' }}>
          Продукт ещё не собран
        </h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', maxWidth: 460, margin: '0 auto 18px' }}>
          Выполните хотя бы первый этап курса «{language.name}», чтобы здесь появилась живая
          визуализация вашего пет-проекта «{language.petProject.title}».
        </p>
        <button type="button" className="btn btn-primary" onClick={onOpenLearning}>
          Перейти в Обучение <ArrowRight size={15} />
        </button>
      </div>
    );
  }

  const currentStageTopic = language.topics[lastCompletedIndex];
  const wordCount = sampleInput.trim() ? sampleInput.trim().split(/\s+/).length : 0;
  const charCount = sampleInput.length;
  const uniqueWords = new Set(
    sampleInput
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean),
  ).size;

  const habits = ['Повторить теорию', 'Решить практику этапа', 'Посмотреть схему проекта'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Шапка версии продукта */}
      <div
        className="card"
        style={{
          borderColor: 'var(--accent-border)',
          background: 'linear-gradient(180deg, var(--accent-soft) 0%, var(--surface) 60%)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Activity size={18} color="var(--accent)" />
              <strong style={{ fontSize: 17 }}>{language.petProject.title}</strong>
              <span className="badge badge-accent mono">{versionLabel}</span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Сборка актуальна по последнему пройденному этапу: <strong>#{lastCompletedIndex + 1} «{currentStageTopic.title}»</strong>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setRuns((r) => r + 1)}
          >
            <Play size={13} /> Перезапустить превью
          </button>
        </div>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
          Готовность продукта: {pct}% ({unlockedCount} из {language.topics.length} этапов)
        </div>
      </div>

      {/* Интерактивная визуализация продукта в зависимости от языка */}
      <div className="card" style={{ padding: 0, overflow: 'hidden', border: '1px solid var(--border-strong)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '10px 14px',
            background: '#1a1d23',
            color: '#f3f4f6',
            borderBottom: '1px solid #2a2f38',
          }}
        >
          <span className="mono" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Terminal size={14} color="#2dd4bf" />
            Live Preview • {language.name} ({versionLabel}) • run #{runs}
          </span>
          <span className="mono" style={{ fontSize: 11, color: '#34d399' }}>
            status: running
          </span>
        </div>

        <div style={{ padding: 18 }}>
          {/* Python CLI Habit Tracker */}
          {language.id === 'python' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="mono" style={{ fontSize: 12.5, background: '#111315', color: '#e5e7eb', padding: 14, borderRadius: 10 }}>
                <div style={{ color: '#2dd4bf' }}>$ python habit_tracker/app/main.py</div>
                <div>Loaded modules: {unlockedCount}/{language.topics.length}</div>
                <div>Active habits: {checkedHabits.length}/{habits.length} completed</div>
                <div>Progress: {Math.round((checkedHabits.length / habits.length) * 100)}%</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {habits.map((h) => {
                  const done = checkedHabits.includes(h);
                  return (
                    <button
                      key={h}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ justifyContent: 'flex-start' }}
                      onClick={() =>
                        setCheckedHabits((prev) =>
                          prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h],
                        )
                      }
                    >
                      <CheckCircle2 size={14} color={done ? 'var(--success)' : 'var(--text-muted)'} />
                      <span style={{ textDecoration: done ? 'line-through' : 'none' }}>{h}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SQL Analytics Dashboard */}
          {language.id === 'sql' && (
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
                Витрина attempts (модулей аналитики активно: {unlockedCount})
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginBottom: 12 }}>
                <div className="card-subtle">
                  <div className="stat-value" style={{ fontSize: 22 }}>11</div>
                  <div className="stat-label">Всего попыток</div>
                </div>
                <div className="card-subtle">
                  <div className="stat-value" style={{ fontSize: 22 }}>82.5</div>
                  <div className="stat-label">Средний балл</div>
                </div>
                <div className="card-subtle">
                  <div className="stat-value" style={{ fontSize: 22 }}>3</div>
                  <div className="stat-label">Активных студента</div>
                </div>
              </div>
              <div className="progress-track" style={{ height: 10 }}>
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          {/* TypeScript Todo Core */}
          {language.id === 'typescript' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                type State = {`{ ok: true; modules: ${unlockedCount} }`}
              </div>
              {habits.map((h) => (
                <div key={h} className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13.5 }}>{h}</span>
                  <span className="badge badge-success mono">typed</span>
                </div>
              ))}
            </div>
          )}

          {/* Go URL Health Checker */}
          {language.id === 'go' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { url: 'https://fipi.ru', code: '200 OK', ms: '42ms' },
                { url: 'https://kompege.ru', code: '200 OK', ms: '68ms' },
                { url: 'https://docs.python.org', code: '200 OK', ms: '55ms' },
              ].map((row) => (
                <div key={row.url} className="card-subtle mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                  <span>{row.url}</span>
                  <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{row.ms}</span>
                    <span className="badge badge-success">{row.code}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Rust Note Analyzer */}
          {language.id === 'rust' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <textarea
                className="textarea mono"
                style={{ minHeight: 90, fontSize: 13 }}
                value={sampleInput}
                onChange={(e) => setSampleInput(e.target.value)}
              />
              <div className="grid-3">
                <div className="card-subtle">
                  <div className="stat-value" style={{ fontSize: 22 }}>{wordCount}</div>
                  <div className="stat-label">Слов</div>
                </div>
                <div className="card-subtle">
                  <div className="stat-value" style={{ fontSize: 22 }}>{uniqueWords}</div>
                  <div className="stat-label">Уникальных</div>
                </div>
                <div className="card-subtle">
                  <div className="stat-value" style={{ fontSize: 22 }}>{charCount}</div>
                  <div className="stat-label">Символов</div>
                </div>
              </div>
            </div>
          )}

          {/* C++ Leaderboard */}
          {language.id === 'cpp' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { rank: 1, name: 'alice', score: 960 },
                { rank: 2, name: 'bob', score: 890 },
                { rank: 3, name: 'charlie', score: 810 },
              ].map((p) => (
                <div key={p.name} className="card-subtle mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <span>#{p.rank} {p.name}</span>
                  <span className="badge badge-accent">{p.score} pts</span>
                </div>
              ))}
            </div>
          )}

          {/* Java Edu Service */}
          {language.id === 'java' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { name: 'User("Алексей", 20)', status: 'active' },
                { name: 'User("Мария", 19)', status: 'active' },
                { name: 'Course("Java 17+", 16)', status: `${unlockedCount}/16` },
              ].map((item) => (
                <div key={item.name} className="card-subtle mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                  <span>{item.name}</span>
                  <span className="badge badge-info">{item.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Возможности продукта (открытые и будущие) */}
      <div className="card">
        <h3 className="section-title" style={{ fontSize: 14 }}>
          Функциональные этапы сборки ({unlockedCount} / {language.topics.length})
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
          {language.topics.map((t, idx) => {
            const active = idx <= lastCompletedIndex;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onOpenTopicPractice(t.id)}
                style={{
                  textAlign: 'left',
                  padding: '9px 11px',
                  borderRadius: 8,
                  border: `1px solid ${active ? 'var(--success-border)' : 'var(--border)'}`,
                  background: active ? 'var(--success-soft)' : 'var(--surface-subtle)',
                  opacity: active ? 1 : 0.65,
                  cursor: 'pointer',
                  fontSize: 12.5,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {active ? (
                  <CheckCircle2 size={14} color="var(--success)" style={{ flexShrink: 0 }} />
                ) : (
                  <Lock size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                )}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {idx + 1}. {t.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
