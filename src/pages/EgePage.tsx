import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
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
type PartFilter = 'all' | '1' | '2';
type StatusFilter = 'all' | 'unsolved' | 'wrong' | 'solved';
type SortMode = 'number' | 'newest' | 'points' | 'source';

interface TaskAttempt {
  shortInput?: string;
  shortResult?: ShortCheckResponse;
  extSolution?: string;
  extNumeric?: string;
  extResult?: ExtendedCheckResponse;
}

export function EgePage({ totalSolved, totalCorrect, onAnswer }: EgePageProps) {
  const [subjectId, setSubjectId] = useState<EgeSubjectId>('russian');
  const [mode, setMode] = useState<EgeMode>('variant');
  const [tasks, setTasks] = useState<EgeFullTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  // Фильтры и сортировка варианта / заданий
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [partFilter, setPartFilter] = useState<PartFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('number');

  // Сохранение ответов по каждому заданию (можно решать в любом порядке!)
  const [attempts, setAttempts] = useState<Record<string, TaskAttempt>>({});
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
    setActiveTaskId(null);
    setSelectedNumber(null);
    setSourceFilter('all');
    setYearFilter('all');
    setPartFilter('all');
    setStatusFilter('all');

    void fetchEgeTasks(subjectId).then((loaded) => {
      if (!active) return;
      setTasks(loaded);
      setActiveTaskId(loaded[0]?.id ?? null);
      setLoadingTasks(false);
    });
    return () => {
      active = false;
    };
  }, [subjectId]);

  const availableSources = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.sourceName))).sort(),
    [tasks],
  );
  const availableYears = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.year))).sort((a, b) => b - a),
    [tasks],
  );
  const availableNumbers = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.taskNumber))).sort((a, b) => a - b),
    [tasks],
  );

  function getTaskStatus(taskId: string): 'unsolved' | 'correct' | 'wrong' {
    const a = attempts[taskId];
    if (a?.shortResult) return a.shortResult.correct ? 'correct' : 'wrong';
    if (a?.extResult) {
      const ok =
        a.extResult.maxScore > 0 &&
        a.extResult.totalScore >= Math.ceil(a.extResult.maxScore * 0.6);
      return ok ? 'correct' : 'wrong';
    }
    return 'unsolved';
  }

  const filteredTasks = useMemo(() => {
    let list = [...tasks];

    if (mode === 'number' && selectedNumber !== null) {
      list = list.filter((t) => t.taskNumber === selectedNumber);
    }
    if (sourceFilter !== 'all') {
      list = list.filter((t) => t.sourceName === sourceFilter);
    }
    if (yearFilter !== 'all') {
      list = list.filter((t) => String(t.year) === yearFilter);
    }
    if (partFilter !== 'all') {
      list = list.filter((t) => String(t.part) === partFilter);
    }
    if (statusFilter !== 'all') {
      list = list.filter((t) => {
        const st = getTaskStatus(t.id);
        if (statusFilter === 'unsolved') return st === 'unsolved';
        if (statusFilter === 'wrong') return st === 'wrong';
        return st === 'correct';
      });
    }

    list.sort((a, b) => {
      if (sortMode === 'newest') {
        if (b.year !== a.year) return b.year - a.year;
        return a.taskNumber - b.taskNumber;
      }
      if (sortMode === 'points') {
        if (b.maxPoints !== a.maxPoints) return b.maxPoints - a.maxPoints;
        return a.taskNumber - b.taskNumber;
      }
      if (sortMode === 'source') {
        const cmp = a.sourceName.localeCompare(b.sourceName, 'ru');
        return cmp !== 0 ? cmp : a.taskNumber - b.taskNumber;
      }
      return a.taskNumber - b.taskNumber;
    });

    return list;
  }, [tasks, mode, selectedNumber, sourceFilter, yearFilter, partFilter, statusFilter, sortMode, attempts]);

  const current =
    filteredTasks.find((t) => t.id === activeTaskId) ?? filteredTasks[0] ?? null;
  const currentIdx = current ? filteredTasks.findIndex((t) => t.id === current.id) : -1;
  const currentAttempt: TaskAttempt = current ? attempts[current.id] ?? {} : {};

  const shortInput = currentAttempt.shortInput ?? '';
  const shortResult = currentAttempt.shortResult ?? null;
  const extSolution = currentAttempt.extSolution ?? '';
  const extNumeric = currentAttempt.extNumeric ?? '';
  const extResult = currentAttempt.extResult ?? null;
  const wordCount = extSolution.trim() ? extSolution.trim().split(/\s+/).length : 0;

  // Сводка по текущему варианту
  const variantStats = useMemo(() => {
    let solved = 0;
    let earned = 0;
    let maxTotal = 0;
    for (const t of filteredTasks) {
      maxTotal += t.maxPoints;
      const a = attempts[t.id];
      if (a?.shortResult) {
        solved += 1;
        earned += a.shortResult.points;
      } else if (a?.extResult) {
        solved += 1;
        earned += a.extResult.totalScore;
      }
    }
    return { solved, earned, maxTotal };
  }, [filteredTasks, attempts]);

  function updateAttempt(taskId: string, patch: Partial<TaskAttempt>) {
    setAttempts((prev) => ({
      ...prev,
      [taskId]: { ...(prev[taskId] ?? {}), ...patch },
    }));
  }

  async function handleCheckShort(forcedAnswer?: string) {
    if (!current) return;
    const ans = forcedAnswer ?? shortInput;
    if (!ans.trim()) return;
    setChecking(true);
    const res = await checkShortAnswer(current, ans);
    updateAttempt(current.id, { shortInput: ans, shortResult: res });
    setChecking(false);
    onAnswer(res.correct);
  }

  async function handleCheckExtended() {
    if (!current) return;
    if (extSolution.trim().length < 5) return;
    setChecking(true);
    const res = await checkExtendedAnswer(current, extSolution, extNumeric);
    updateAttempt(current.id, { extResult: res });
    setChecking(false);
    onAnswer(res.maxScore > 0 && res.totalScore >= Math.ceil(res.maxScore * 0.6));
  }

  function handleResetVariant() {
    setAttempts((prev) => {
      const next = { ...prev };
      for (const t of tasks) delete next[t.id];
      return next;
    });
  }

  function goNextTask() {
    if (filteredTasks.length === 0) return;
    const nextIdx = (currentIdx + 1) % filteredTasks.length;
    setActiveTaskId(filteredTasks[nextIdx].id);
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
  const rubric =
    EGE_RUBRICS[current?.criteriaKey ?? meta.rubricKey] ?? EGE_RUBRICS.general_extended;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Экспресс-ЕГЭ (все предметы)</h1>
          <p className="page-subtitle">
            12 направлений с проверенными источниками (ФИПИ, сайт А. Кабанова, РЕШУ ЕГЭ). Выбирайте
            любой порядок заданий, фильтруйте по источнику, году, части и статусу.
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

      {/* Выбор предмета */}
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

      {/* Проверенные источники */}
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

      {/* Отчёт парсера */}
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${mode === 'variant' ? 'active' : ''}`}
            onClick={() => setMode('variant')}
          >
            Весь вариант ({tasks.length})
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'number' ? 'active' : ''}`}
            onClick={() => {
              setMode('number');
              if (selectedNumber === null && availableNumbers.length > 0) {
                setSelectedNumber(availableNumbers[0]);
              }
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
                onClick={() => setSelectedNumber(num)}
              >
                №{num}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Панель фильтров и сортировки */}
      {mode !== 'criteria' && !loadingTasks && (
        <div className="card" style={{ padding: '14px 16px', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
              <Filter size={14} /> Фильтры и сортировка варианта
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="badge badge-accent tabular">
                {variantStats.solved}/{filteredTasks.length} решено • {variantStats.earned}/{variantStats.maxTotal} б.
              </span>
              {variantStats.solved > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetVariant}>
                  <RotateCcw size={13} /> Сбросить
                </button>
              )}
            </div>
          </div>

          <div className="grid-4" style={{ gap: 10 }}>
            <select
              className="select"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label="Фильтр по источнику"
            >
              <option value="all">Источник: все</option>
              {availableSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Фильтр по году"
            >
              <option value="all">Год: все</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr} год
                </option>
              ))}
            </select>

            <select
              className="select"
              value={partFilter}
              onChange={(e) => setPartFilter(e.target.value as PartFilter)}
              aria-label="Фильтр по части"
            >
              <option value="all">Часть: все</option>
              <option value="1">Часть 1 (краткий)</option>
              <option value="2">Часть 2 (развёрнутый)</option>
            </select>

            <select
              className="select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Фильтр по статусу"
            >
              <option value="all">Статус: все</option>
              <option value="unsolved">Только нерешённые</option>
              <option value="wrong">С ошибкой / доработкой</option>
              <option value="solved">Решённые верно</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Сортировка:</span>
            <div className="segmented">
              {(
                [
                  ['number', 'По номеру'],
                  ['newest', 'Сначала новые'],
                  ['points', 'Сначала сложные (баллы)'],
                  ['source', 'По источнику'],
                ] as Array<[SortMode, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`segmented-btn ${sortMode === id ? 'active' : ''}`}
                  onClick={() => setSortMode(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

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

      {mode !== 'criteria' && loadingTasks && (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <Loader2 size={24} className="spin" color="var(--accent)" />
        </div>
      )}

      {/* Полный список заданий варианта (выбор любого порядка!) */}
      {mode !== 'criteria' && !loadingTasks && filteredTasks.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div className="section-title" style={{ fontSize: 13, marginBottom: 8 }}>
            Список заданий варианта — выберите любое, чтобы начать или вернуться
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 8,
            }}
          >
            {filteredTasks.map((t) => {
              const isSelected = current?.id === t.id;
              const st = getTaskStatus(t.id);
              const statusColor =
                st === 'correct'
                  ? 'var(--success)'
                  : st === 'wrong'
                    ? 'var(--danger)'
                    : 'var(--text-muted)';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTaskId(t.id)}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: `1.5px solid ${
                      isSelected
                        ? 'var(--accent)'
                        : st === 'correct'
                          ? 'var(--success-border)'
                          : st === 'wrong'
                            ? 'var(--danger-border)'
                            : 'var(--border)'
                    }`,
                    background: isSelected ? 'var(--accent-soft)' : 'var(--surface)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong className="mono" style={{ fontSize: 13 }}>
                      №{t.taskNumber}
                    </strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {t.maxPoints} б.
                      </span>
                      {st === 'correct' && <CheckCircle2 size={14} color={statusColor} />}
                      {st === 'wrong' && <XCircle size={14} color={statusColor} />}
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {t.topic}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {t.sourceName} • {t.year}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode !== 'criteria' && !loadingTasks && filteredTasks.length === 0 && (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
          По выбранным фильтрам заданий нет. Попробуйте сбросить часть фильтров.
        </div>
      )}

      {/* Карточка выбранного задания */}
      {mode !== 'criteria' && !loadingTasks && current && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="badge badge-accent mono">№{current.taskNumber}</span>
              <span className={`badge ${current.part === 2 ? 'badge-warning' : 'badge-info'}`}>
                {current.part === 1 ? 'Часть 1 • краткий ответ' : `Часть 2 • ИИ + критерии (${current.maxPoints} б.)`}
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
              {currentIdx + 1} / {filteredTasks.length}
            </span>
          </div>

          <h2 style={{ fontSize: 18, fontWeight: 600, margin: '0 0 18px', lineHeight: 1.5 }}>
            {current.prompt}
          </h2>

          {/* Часть 1 — варианты */}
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
                    onClick={() => void handleCheckShort(opt)}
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

          {/* Часть 1 — ввод ответа */}
          {current.part === 1 && (!current.options || current.options.length === 0) && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input
                className="input mono"
                style={{ maxWidth: 260 }}
                value={shortInput}
                onChange={(e) => updateAttempt(current.id, { shortInput: e.target.value })}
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
                Проверить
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
                  : `Неверно. Правильный ответ: ${shortResult.expectedAnswer}`}
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.5, marginBottom: 12 }}>
                {shortResult.explanation}
              </div>
              <button type="button" className="btn btn-ink btn-sm" onClick={goNextTask}>
                Следующее задание <ArrowRight size={14} />
              </button>
            </div>
          )}

          {/* Часть 2 — гибридная проверка */}
          {current.part === 2 && (
            <div>
              {current.numericAnswer !== undefined && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Итоговый числовой ответ (если предусмотрен заданием)
                  </label>
                  <input
                    className="input mono"
                    style={{ maxWidth: 240 }}
                    value={extNumeric}
                    onChange={(e) => updateAttempt(current.id, { extNumeric: e.target.value })}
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
                onChange={(e) => updateAttempt(current.id, { extSolution: e.target.value })}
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
                  Проверить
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
                        Итоговый ответ: {extResult.numericMatch ? 'совпал' : `ожидалось ${extResult.expectedNumeric}`}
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

                  <div>
                    <button type="button" className="btn btn-ink btn-sm" onClick={goNextTask}>
                      Следующее задание <ArrowRight size={14} />
                    </button>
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
