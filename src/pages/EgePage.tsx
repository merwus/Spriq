import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Loader2,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  EGE_RUBRICS,
  EGE_SUBJECTS_CATALOG,
  type EgeFullTask,
  type EgeSubjectId,
} from '../data/egeCatalog';
import {
  checkExtendedAnswer,
  checkShortAnswer,
  fetchEgeTasks,
  syncEgeSources,
  type ExtendedCheckResponse,
  type ShortCheckResponse,
  type SyncReport,
} from '../services/egeApi';

interface EgePageProps {
  totalSolved: number;
  totalCorrect: number;
  onAnswer: (correct: boolean) => void;
}

type EgeMode = 'variant' | 'number' | 'criteria';

export function EgePage({ totalSolved, totalCorrect, onAnswer }: EgePageProps) {
  const [subjectId, setSubjectId] = useState<EgeSubjectId>('russian');
  const [mode, setMode] = useState<EgeMode>('variant');
  const [tasks, setTasks] = useState<EgeFullTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [taskIndex, setTaskIndex] = useState(0);

  // Ответы пользователя
  const [shortInput, setShortInput] = useState('');
  const [shortResult, setShortResult] = useState<ShortCheckResponse | null>(null);
  const [extSolution, setExtSolution] = useState('');
  const [extNumeric, setExtNumeric] = useState('');
  const [extResult, setExtResult] = useState<ExtendedCheckResponse | null>(null);
  const [checking, setChecking] = useState(false);

  // Синхронизация свежих вариантов
  const [syncing, setSyncing] = useState(false);
  const [syncReports, setSyncReports] = useState<SyncReport[] | null>(null);

  const meta = useMemo(
    () => EGE_SUBJECTS_CATALOG.find((s) => s.id === subjectId) ?? EGE_SUBJECTS_CATALOG[0],
    [subjectId],
  );

  useEffect(() => {
    let active = true;
    setLoadingTasks(true);
    setShortInput('');
    setShortResult(null);
    setExtSolution('');
    setExtNumeric('');
    setExtResult(null);
    setTaskIndex(0);
    setSelectedNumber(null);

    void fetchEgeTasks(subjectId).then((loaded) => {
      if (!active) return;
      setTasks(loaded);
      setLoadingTasks(false);
    });
    return () => {
      active = false;
    };
  }, [subjectId]);

  const availableNumbers = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.taskNumber))).sort((a, b) => a - b),
    [tasks],
  );

  const filteredTasks = useMemo(() => {
    if (mode === 'number' && selectedNumber !== null) {
      return tasks.filter((t) => t.taskNumber === selectedNumber);
    }
    return tasks;
  }, [mode, selectedNumber, tasks]);

  const current = filteredTasks[taskIndex % Math.max(1, filteredTasks.length)] ?? null;
  const wordCount = extSolution.trim() ? extSolution.trim().split(/\s+/).length : 0;

  function resetAnswerState() {
    setShortInput('');
    setShortResult(null);
    setExtSolution('');
    setExtNumeric('');
    setExtResult(null);
  }

  async function handleCheckShort(forcedAnswer?: string) {
    if (!current) return;
    const ans = forcedAnswer ?? shortInput;
    if (!ans.trim()) return;
    setChecking(true);
    const res = await checkShortAnswer(current, ans);
    setShortResult(res);
    setChecking(false);
    onAnswer(res.correct);
  }

  async function handleCheckExtended() {
    if (!current) return;
    if (extSolution.trim().length < 5) return;
    setChecking(true);
    const res = await checkExtendedAnswer(current, extSolution, extNumeric);
    setExtResult(res);
    setChecking(false);
    onAnswer(res.maxScore > 0 && res.totalScore >= Math.ceil(res.maxScore * 0.6));
  }

  async function handleSync() {
    setSyncing(true);
    const res = await syncEgeSources(subjectId);
    setSyncReports(res.reports);
    setSyncing(false);
    if (res.totalAdded > 0) {
      const refreshed = await fetchEgeTasks(subjectId);
      setTasks(refreshed);
    }
  }

  const acc = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;
  const rubric = EGE_RUBRICS[current?.criteriaKey ?? meta.rubricKey] ?? EGE_RUBRICS.general_extended;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Экспресс-ЕГЭ (все предметы)</h1>
          <p className="page-subtitle">
            12 экзаменационных направлений с проверенными источниками (ФИПИ, сайт А. Кабанова,
            РЕШУ ЕГЭ). Часть 1 проверяется строго по БД ответов, часть 2 — гибридно: число по БД +
            рассуждение по критериям ФИПИ 2025–2026.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="badge tabular">
            Решено: {totalSolved} • Точность: {acc}%
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleSync}
            disabled={syncing}
          >
            {syncing ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            Обновить варианты
          </button>
        </div>
      </div>

      {/* Выбор предмета (все 11 предметов, математика профиль + база) */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        {EGE_SUBJECTS_CATALOG.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setSubjectId(s.id);
              setSyncReports(null);
            }}
            className={`btn btn-sm ${s.id === subjectId ? 'btn-ink' : 'btn-secondary'}`}
          >
            {s.shortName}
          </button>
        ))}
      </div>

      {/* Проверенные источники и особенности 2026 */}
      <div className="card-subtle" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
          <strong style={{ fontSize: 14 }}>
            {meta.name} — {meta.totalTasks} заданий (макс. {meta.maxPrimary} первичных баллов)
          </strong>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {meta.sources.map((src) => (
              <a
                key={src.id}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="badge badge-info"
                style={{ textDecoration: 'none' }}
              >
                {src.name} <ExternalLink size={10} />
              </a>
            ))}
          </div>
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
          {meta.notes2026}
        </div>
      </div>

      {/* Отчёт парсера источников */}
      {syncReports && (
        <div className="card" style={{ marginBottom: 16, padding: '14px 16px' }}>
          <div className="section-title" style={{ fontSize: 13, marginBottom: 8 }}>
            Статус обновления свежих вариантов
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {syncReports.map((r) => (
              <div key={r.source} style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={`badge ${r.status === 'ok' ? 'badge-success' : r.status === 'reference' ? 'badge-info' : 'badge-warning'}`}>
                  {r.source}
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>{r.message}</span>
                {r.variantsFound && r.variantsFound.length > 0 && (
                  <a href={r.variantsFound[0]} target="_blank" rel="noreferrer" className="mono" style={{ color: 'var(--accent)', fontSize: 11.5 }}>
                    Открыть свежий вариант →
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Переключатель режима */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${mode === 'variant' ? 'active' : ''}`}
            onClick={() => {
              setMode('variant');
              setTaskIndex(0);
              resetAnswerState();
            }}
          >
            Весь вариант ({tasks.length})
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'number' ? 'active' : ''}`}
            onClick={() => {
              setMode('number');
              setSelectedNumber(availableNumbers[0] ?? null);
              setTaskIndex(0);
              resetAnswerState();
            }}
          >
            По номеру задания
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'criteria' ? 'active' : ''}`}
            onClick={() => setMode('criteria')}
          >
            <FileCheck2 size={13} /> Критерии ФИПИ
          </button>
        </div>

        {mode === 'number' && availableNumbers.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {availableNumbers.map((num) => (
              <button
                key={num}
                type="button"
                className={`btn btn-sm ${selectedNumber === num ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setSelectedNumber(num);
                  setTaskIndex(0);
                  resetAnswerState();
                }}
              >
                №{num}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Вкладка критериев ФИПИ */}
      {mode === 'criteria' && (
        <div className="card">
          <h2 className="section-title">Актуальные критерии оценивания ФИПИ: {meta.name}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rubric.map((c) => (
              <div key={c.code} className="card-subtle">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <strong>
                    {c.code}. {c.name}
                  </strong>
                  <span className="badge badge-accent tabular">макс. {c.max} б.</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {c.desc}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Карточка задания */}
      {mode !== 'criteria' && loadingTasks && (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <Loader2 size={24} className="spin" color="var(--accent)" />
        </div>
      )}

      {mode !== 'criteria' && !loadingTasks && current && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="badge badge-accent mono">№{current.taskNumber}</span>
              <span className={`badge ${current.part === 2 ? 'badge-warning' : 'badge-info'}`}>
                {current.part === 1 ? 'Часть 1 • проверка по БД' : `Часть 2 • ИИ + критерии (${current.maxPoints} б.)`}
              </span>
              <span className="badge">{current.topic}</span>
              <a
                href={current.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="badge"
                style={{ textDecoration: 'none' }}
              >
                {current.sourceName} ({current.year}) <ExternalLink size={10} />
              </a>
            </div>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {(taskIndex % filteredTasks.length) + 1} / {filteredTasks.length}
            </span>
          </div>

          <h2 style={{ fontSize: 18, fontWeight: 600, margin: '0 0 18px', lineHeight: 1.5 }}>
            {current.prompt}
          </h2>

          {/* Часть 1 — тестовые и краткие ответы */}
          {current.part === 1 && current.options && current.options.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {current.options.map((opt, idx) => {
                const answered = shortResult !== null;
                let borderColor = 'var(--border)';
                let bg = 'var(--surface)';
                if (answered) {
                  if (opt === shortResult.expectedAnswer) {
                    borderColor = 'var(--success)';
                    bg = 'var(--success-soft)';
                  } else if (opt === shortInput) {
                    borderColor = 'var(--danger)';
                    bg = 'var(--danger-soft)';
                  }
                }
                return (
                  <button
                    key={`${current.id}_${idx}`}
                    type="button"
                    disabled={answered || checking}
                    onClick={() => {
                      setShortInput(opt);
                      void handleCheckShort(opt);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      textAlign: 'left',
                      padding: '13px 16px',
                      borderRadius: 'var(--radius-md)',
                      border: `1.5px solid ${borderColor}`,
                      background: bg,
                      fontSize: 15,
                      cursor: answered ? 'default' : 'pointer',
                    }}
                  >
                    <span>{opt}</span>
                    {answered && opt === shortResult.expectedAnswer && <CheckCircle2 size={18} color="var(--success)" />}
                    {answered && opt === shortInput && opt !== shortResult.expectedAnswer && <XCircle size={18} color="var(--danger)" />}
                  </button>
                );
              })}
            </div>
          )}

          {current.part === 1 && (!current.options || current.options.length === 0) && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input
                className="input mono"
                style={{ maxWidth: 260 }}
                value={shortInput}
                onChange={(e) => setShortInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !shortResult && void handleCheckShort()}
                placeholder="Введите краткий ответ…"
                disabled={shortResult !== null}
              />
              <button
                type="button"
                className="btn btn-primary"
                disabled={shortResult !== null || checking || !shortInput.trim()}
                onClick={() => void handleCheckShort()}
              >
                {checking ? <Loader2 size={14} className="spin" /> : null}
                Проверить по БД
              </button>
            </div>
          )}

          {current.part === 1 && shortResult && (
            <div
              style={{
                marginTop: 16,
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: shortResult.correct ? 'var(--success-soft)' : 'var(--danger-soft)',
                border: `1px solid ${shortResult.correct ? 'var(--success-border)' : 'var(--danger-border)'}`,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, color: shortResult.correct ? 'var(--success)' : 'var(--danger)', marginBottom: 4 }}>
                {shortResult.correct
                  ? `Верно (+${shortResult.points} б.)`
                  : `Неверно. Правильный ответ из БД: ${shortResult.expectedAnswer}`}
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.5, marginBottom: 12 }}>
                {shortResult.explanation}
              </div>
              <button
                type="button"
                className="btn btn-ink btn-sm"
                onClick={() => {
                  resetAnswerState();
                  setTaskIndex((i) => (i + 1) % filteredTasks.length);
                }}
              >
                Следующее задание <ArrowRight size={14} />
              </button>
            </div>
          )}

          {/* Часть 2 — гибридная проверка (число по БД + рассуждение через ИИ по критериям ФИПИ) */}
          {current.part === 2 && (
            <div>
              {current.numericAnswer !== undefined && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Итоговый числовой ответ (сверяется строго с БД, если предусмотрен заданием)
                  </label>
                  <input
                    className="input mono"
                    style={{ maxWidth: 240 }}
                    value={extNumeric}
                    onChange={(e) => setExtNumeric(e.target.value)}
                    placeholder="Например: 30"
                  />
                </div>
              )}

              <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Развёрнутое решение, план или сочинение ({wordCount} слов)
              </label>
              <textarea
                className="textarea"
                style={{ minHeight: 180 }}
                value={extSolution}
                onChange={(e) => setExtSolution(e.target.value)}
                placeholder="Запишите ход решения, формулы, обоснование или полный текст сочинения…"
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 10, flexWrap: 'wrap' }}>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Слов: {wordCount} • Критерии: {current.criteriaKey ?? 'общие'}
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={checking || extSolution.trim().length < 5}
                  onClick={() => void handleCheckExtended()}
                >
                  {checking ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                  Проверить по критериям ФИПИ
                </button>
              </div>

              {extResult && (
                <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>
                        Итого: {extResult.totalScore} / {extResult.maxScore} первичных баллов
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Движок: <span className="mono">{extResult.engine}</span> • {extResult.model}
                      </div>
                    </div>
                    {extResult.numericMatch !== null && (
                      <span className={`badge ${extResult.numericMatch ? 'badge-success' : 'badge-danger'}`}>
                        Ответ в БД: {extResult.numericMatch ? 'совпал' : `не совпал (${extResult.expectedNumeric})`}
                      </span>
                    )}
                  </div>

                  {extResult.warnings.length > 0 && (
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--warning-soft)',
                        border: '1px solid var(--warning-border)',
                        fontSize: 13,
                      }}
                    >
                      {extResult.warnings.map((w, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, marginBottom: i === extResult.warnings.length - 1 ? 0 : 4 }}>
                          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {extResult.criteria.map((c) => (
                      <div key={c.code} className="card-subtle" style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <strong style={{ fontSize: 13 }}>
                            {c.code}. {c.name}
                          </strong>
                          <span className={`badge ${c.score === c.max ? 'badge-success' : c.score === 0 ? 'badge-danger' : 'badge-warning'} tabular`}>
                            {c.score} / {c.max}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                          {c.comment}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="card-subtle" style={{ fontSize: 13, lineHeight: 1.55 }}>
                    <strong>Комментарий:</strong> {extResult.summary}
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                      <strong>Эталон / ориентир:</strong> {extResult.referenceSolution}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
