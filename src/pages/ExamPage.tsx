import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { EgeFullTask } from '../data/egeCatalog';
import {
  buildFullVariantTasks,
  EXAM_RUBRICS,
  getSubjectsForExam,
  getVariantSummaries,
  type ExamKind,
  type VariantDifficulty,
  type VariantSummary,
} from '../data/examCatalog';
import {
  checkExtendedAnswer,
  checkShortAnswer,
  syncEgeSources,
  type ExtendedCheckResponse,
  type ShortCheckResponse,
  type SyncReport,
} from '../services/egeApi';
import { loadExamNav, saveExamNav, saveLastLearningSpot } from '../services/resumeTracker';

interface ExamPageProps {
  exam: ExamKind;
  totalSolved: number;
  totalCorrect: number;
  onAnswer: (correct: boolean) => void;
}

type ExamMode = 'variants' | 'number' | 'criteria';
type VariantSort = 'number' | 'newest' | 'source' | 'difficulty';
type PartFilter = 'all' | '1' | '2';
type StatusFilter = 'all' | 'unsolved' | 'wrong' | 'solved';

interface TaskAttempt {
  shortInput?: string;
  shortResult?: ShortCheckResponse;
  extSolution?: string;
  extNumeric?: string;
  extResult?: ExtendedCheckResponse;
}

export function ExamPage({ exam, totalSolved, totalCorrect, onAnswer }: ExamPageProps) {
  const examLabel = exam === 'ege' ? 'ЕГЭ' : 'ОГЭ';
  const subjects = useMemo(() => getSubjectsForExam(exam), [exam]);

  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [mode, setMode] = useState<ExamMode>('variants');

  // Фильтры списка из 100 вариантов
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [diffFilter, setDiffFilter] = useState<'all' | VariantDifficulty>('all');
  const [variantSort, setVariantSort] = useState<VariantSort>('number');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllVariants, setShowAllVariants] = useState(false);

  // Выбранный вариант (полный список заданий №1…№N)
  const [activeVariant, setActiveVariant] = useState<VariantSummary | null>(null);
  const [partFilter, setPartFilter] = useState<PartFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  // Нарешивание конкретного номера
  const [selectedNumber, setSelectedNumber] = useState<number>(1);
  const [drillVariantIdx, setDrillVariantIdx] = useState<number>(0);

  // Сохранённые ответы по задачам (персистируются в localStorage!)
  const [attempts, setAttempts] = useState<Record<string, TaskAttempt>>(() => {
    try {
      const raw = window.localStorage.getItem('spriq_exam_attempts_v1');
      return raw ? (JSON.parse(raw) as Record<string, TaskAttempt>) : {};
    } catch {
      return {};
    }
  });
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem('spriq_exam_attempts_v1', JSON.stringify(attempts));
    } catch {
      // Ignore quota errors
    }
  }, [attempts]);

  // Таймер реального экзамена (235 мин)
  const EXAM_TIMER_SEC = 235 * 60;
  const [timerSec, setTimerSec] = useState(EXAM_TIMER_SEC);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Сводка ошибок по номерам заданий для точечной отработки
  const weakNumbers = useMemo(() => {
    if (!subjectId) return [] as Array<{ num: number; wrongCount: number }>;
    const counts = new Map<number, number>();
    for (const [key, att] of Object.entries(attempts)) {
      if (!key.startsWith(`${exam}_${subjectId}_`)) continue;
      if (att.shortResult && !att.shortResult.correct) {
        const m = key.match(/_t(\d+)$/);
        const num = m ? Number(m[1]) : 0;
        if (num > 0) counts.set(num, (counts.get(num) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([num, wrongCount]) => ({ num, wrongCount }))
      .sort((a, b) => b.wrongCount - a.wrongCount)
      .slice(0, 6);
  }, [attempts, exam, subjectId]);

  // Автосинхронизация раз в 12 часов
  const [syncing, setSyncing] = useState(false);
  const [syncReports, setSyncReports] = useState<SyncReport[] | null>(null);
  const [lastSyncText, setLastSyncText] = useState<string>('каждые 12 ч');

  // Восстановление сохранённой позиции при переключении ЕГЭ ↔ ОГЭ (для «Продолжить обучение» и F5)
  useEffect(() => {
    const saved = loadExamNav(exam);
    if (saved && saved.subjectId && subjects.some((s) => s.id === saved.subjectId)) {
      setSubjectId(saved.subjectId);
      setMode(saved.mode);
      setSelectedNumber(saved.selectedNumber || 1);
      setActiveTaskId(saved.activeTaskId);
      if (saved.activeVariantNumber !== null) {
        const list = getVariantSummaries(exam, saved.subjectId, 100);
        const found = list.find((v) => v.number === saved.activeVariantNumber) ?? null;
        setActiveVariant(found);
      } else {
        setActiveVariant(null);
      }
    } else {
      setSubjectId(null);
      setActiveVariant(null);
      setMode('variants');
      setSelectedNumber(1);
    }
    setSourceFilter('all');
    setYearFilter('all');
    setDiffFilter('all');
    setSearchQuery('');
    setSyncReports(null);
  }, [exam, subjects]);

  // Автосохранение позиции для кнопки «Продолжить обучение»
  useEffect(() => {
    saveExamNav({
      exam,
      subjectId,
      mode,
      activeVariantNumber: activeVariant?.number ?? null,
      activeTaskId,
      selectedNumber,
    });
    if (subjectId) {
      const subjMeta = subjects.find((s) => s.id === subjectId);
      const taskLabel = activeTaskId ? activeTaskId.split('_').pop() : null;
      saveLastLearningSpot({
        route: 'learning',
        learningSection: exam,
        label: `${examLabel} • ${subjMeta?.name ?? subjectId}`,
        subtitle: activeVariant
          ? `Вариант №${activeVariant.number}${taskLabel ? `, задание ${taskLabel}` : ''}`
          : mode === 'number'
            ? `Нарешивание номера №${selectedNumber}`
            : 'Выбор варианта',
      });
    }
  }, [exam, examLabel, subjects, subjectId, mode, activeVariant, activeTaskId, selectedNumber]);

  useEffect(() => {
    let active = true;
    void fetch('/api/exam/sync-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { lastSyncAt?: string | null; intervalHours?: number } | null) => {
        if (!active || !data) return;
        if (data.lastSyncAt) {
          const dt = new Date(data.lastSyncAt).toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setLastSyncText(`обновлено в ${dt} • раз в ${data.intervalHours ?? 12} ч`);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const meta = useMemo(
    () => subjects.find((s) => s.id === subjectId) ?? subjects[0],
    [subjects, subjectId],
  );

  // 100 вариантов для текущего предмета
  const allVariants = useMemo(
    () => getVariantSummaries(exam, meta.id, 100),
    [exam, meta.id],
  );

  const filteredVariants = useMemo(() => {
    let list = [...allVariants];
    if (sourceFilter !== 'all') list = list.filter((v) => v.sourceName === sourceFilter);
    if (yearFilter !== 'all') list = list.filter((v) => String(v.year) === yearFilter);
    if (diffFilter !== 'all') list = list.filter((v) => v.difficulty === diffFilter);
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.sourceName.toLowerCase().includes(q) ||
          String(v.number).includes(q),
      );
    }

    const diffRank: Record<VariantDifficulty, number> = {
      Базовый: 1,
      Средний: 2,
      Повышенный: 3,
    };

    list.sort((a, b) => {
      if (variantSort === 'newest') {
        return b.year !== a.year ? b.year - a.year : a.number - b.number;
      }
      if (variantSort === 'source') {
        const cmp = a.sourceName.localeCompare(b.sourceName, 'ru');
        return cmp !== 0 ? cmp : a.number - b.number;
      }
      if (variantSort === 'difficulty') {
        return diffRank[b.difficulty] !== diffRank[a.difficulty]
          ? diffRank[b.difficulty] - diffRank[a.difficulty]
          : a.number - b.number;
      }
      return a.number - b.number;
    });
    return list;
  }, [allVariants, sourceFilter, yearFilter, diffFilter, searchQuery, variantSort]);

  const visibleVariants = showAllVariants ? filteredVariants : filteredVariants.slice(0, 18);

  // Все задания открытого варианта (№1 … №totalTasks)
  const variantTasks = useMemo(() => {
    if (mode === 'number') {
      const v = allVariants[drillVariantIdx % allVariants.length];
      return buildFullVariantTasks(exam, meta.id, v).filter(
        (t) => t.taskNumber === selectedNumber,
      );
    }
    if (!activeVariant) return [];
    return buildFullVariantTasks(exam, meta.id, activeVariant);
  }, [activeVariant, allVariants, drillVariantIdx, exam, meta.id, mode, selectedNumber]);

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

  const displayedTasks = useMemo(() => {
    let list = [...variantTasks];
    if (mode === 'variants') {
      if (partFilter !== 'all') list = list.filter((t) => String(t.part) === partFilter);
      if (statusFilter !== 'all') {
        list = list.filter((t) => {
          const st = getTaskStatus(t.id);
          if (statusFilter === 'unsolved') return st === 'unsolved';
          if (statusFilter === 'wrong') return st === 'wrong';
          return st === 'correct';
        });
      }
    }
    return list;
  }, [variantTasks, mode, partFilter, statusFilter, attempts]);

  const current: EgeFullTask | null =
    displayedTasks.find((t) => t.id === activeTaskId) ?? displayedTasks[0] ?? null;
  const currentIdx = current ? displayedTasks.findIndex((t) => t.id === current.id) : -1;
  const currentAttempt: TaskAttempt = current ? attempts[current.id] ?? {} : {};

  const shortInput = currentAttempt.shortInput ?? '';
  const shortResult = currentAttempt.shortResult ?? null;
  const extSolution = currentAttempt.extSolution ?? '';
  const extNumeric = currentAttempt.extNumeric ?? '';
  const extResult = currentAttempt.extResult ?? null;
  const wordCount = extSolution.trim() ? extSolution.trim().split(/\s+/).length : 0;

  const variantStats = useMemo(() => {
    let solved = 0;
    let earned = 0;
    let maxTotal = 0;
    for (const t of variantTasks) {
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
  }, [variantTasks, attempts]);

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

  async function handleSync() {
    setSyncing(true);
    const res = await syncEgeSources(meta.id as never);
    setSyncReports(res.reports);
    setSyncing(false);
  }

  function resetCurrentVariant() {
    setAttempts((prev) => {
      const next = { ...prev };
      for (const t of variantTasks) delete next[t.id];
      return next;
    });
  }

  const acc = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;
  const rubric =
    EXAM_RUBRICS[current?.criteriaKey ?? meta.rubricKey] ?? EXAM_RUBRICS.general_extended;
  const sourceNames = meta.sources.map((s) => s.name);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{examLabel}</h1>
          <p className="page-subtitle">
            {subjects.length} предметов • по 100 полных вариантов на каждый предмет (все официальные
            номера заданий). Проверенные источники: ФИПИ, РЕШУ {examLabel}, Школково, NeoFamily,
            Яндекс Учебник{exam === 'ege' ? ', сайт А. Кабанова' : ''}.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="badge badge-info">
            <Clock size={12} /> Автообновление: {lastSyncText}
          </span>
          <span className="badge tabular">
            Решено: {totalSolved} • {acc}%
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleSync()}
            disabled={syncing}
          >
            {syncing ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            Обновить сейчас
          </button>
        </div>
      </div>

      {/* Выбор предмета */}
      {!subjectId && (
        <div className="grid-3">
          {subjects.map((s) => (
            <button
              key={s.id}
              type="button"
              className="card card-interactive"
              onClick={() => {
                setSubjectId(s.id);
                setActiveVariant(null);
                setActiveTaskId(null);
                setSelectedNumber(1);
                setSyncReports(null);
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 16 }}>{s.shortName}</strong>
                <span className="badge badge-accent">100 вар.</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {s.totalTasks} заданий • макс. {s.maxPrimary} б.
              </div>
            </button>
          ))}
        </div>
      )}

      {subjectId && (
        <>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => {
                setSubjectId(null);
                setActiveVariant(null);
              }}
            >
              ← Все предметы
            </button>
            {subjects.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSubjectId(s.id);
                  setActiveVariant(null);
                  setActiveTaskId(null);
                  setSelectedNumber(1);
                  setSyncReports(null);
                }}
                className={`btn btn-sm ${s.id === meta.id ? 'btn-ink' : 'btn-secondary'}`}
              >
                {s.shortName}
              </button>
            ))}
          </div>

      {/* Источники + честная пометка о режиме банка + таймер и разбор ошибок */}
      <div className="card-subtle" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
          <strong style={{ fontSize: 13.5 }}>
            {meta.name} — {meta.totalTasks} заданий в каждом варианте (макс. {meta.maxPrimary} б.)
          </strong>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="badge mono tabular" title="Таймер пробного экзамена">
              <Clock size={11} /> {formatTimer(timerSec)}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ padding: '3px 9px', fontSize: 11.5 }}
              onClick={() => setTimerRunning((r) => !r)}
            >
              {timerRunning ? 'Пауза' : 'Таймер'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '3px 7px', fontSize: 11.5 }}
              onClick={() => {
                setTimerRunning(false);
                setTimerSec(EXAM_TIMER_SEC);
              }}
              aria-label="Сбросить таймер"
            >
              <RotateCcw size={12} />
            </button>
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
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{meta.notes2026}</div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
          Режим банка: проверенные открытые задания + тренажёрные варианты. Проверка части 2 без загруженной нейросети выполняется по локальным правилам критериев.
        </div>
        {weakNumbers.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--danger)' }}>
              Западающие номера:
            </span>
            {weakNumbers.map((w) => (
              <button
                key={w.num}
                type="button"
                className="badge badge-warning"
                style={{ cursor: 'pointer', border: '1px solid var(--warning-border)' }}
                onClick={() => {
                  setMode('number');
                  setSelectedNumber(w.num);
                  setActiveVariant(null);
                  setActiveTaskId(null);
                }}
              >
                №{w.num} ({w.wrongCount} ош.)
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Отчёт синхронизации */}
      {syncReports && (
        <div className="card" style={{ marginBottom: 14, padding: '12px 16px' }}>
          <div className="section-title" style={{ fontSize: 13, marginBottom: 8 }}>
            Результат проверки источников
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {syncReports.map((r) => (
              <div key={r.source} style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={`badge ${r.status === 'ok' ? 'badge-success' : r.status === 'reference' ? 'badge-info' : 'badge-warning'}`}>
                  {r.source}
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>{r.message}</span>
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
            className={`segmented-btn ${mode === 'variants' ? 'active' : ''}`}
            onClick={() => setMode('variants')}
          >
            Варианты (100)
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'number' ? 'active' : ''}`}
            onClick={() => setMode('number')}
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

        {mode === 'variants' && activeVariant && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setActiveVariant(null)}
          >
            <ArrowLeft size={14} /> К списку вариантов
          </button>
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
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{c.desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Каталог из 100 вариантов с фильтрами и сортировкой */}
      {mode === 'variants' && !activeVariant && (
        <div>
          <div className="card" style={{ padding: '14px 16px', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
                <Filter size={14} /> Выбор варианта ({filteredVariants.length} из 100)
              </span>
              <div className="segmented">
                {(
                  [
                    ['number', 'По номеру'],
                    ['newest', 'Сначала новые'],
                    ['source', 'По источнику'],
                    ['difficulty', 'По сложности'],
                  ] as Array<[VariantSort, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`segmented-btn ${variantSort === id ? 'active' : ''}`}
                    onClick={() => setVariantSort(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid-4" style={{ gap: 10 }}>
              <input
                className="input"
                placeholder="Поиск по № или названию…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <select className="select" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                <option value="all">Источник: все</option>
                {sourceNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select className="select" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
                <option value="all">Год: все</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
              </select>
              <select
                className="select"
                value={diffFilter}
                onChange={(e) => setDiffFilter(e.target.value as 'all' | VariantDifficulty)}
              >
                <option value="all">Сложность: все</option>
                <option value="Базовый">Базовый</option>
                <option value="Средний">Средний</option>
                <option value="Повышенный">Повышенный</option>
              </select>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
              gap: 10,
            }}
          >
            {visibleVariants.map((v) => (
              <button
                key={v.id}
                type="button"
                className="card card-interactive"
                style={{ padding: 14 }}
                onClick={() => {
                  setActiveVariant(v);
                  setActiveTaskId(`${exam}_${meta.id}_v${v.number}_t1`);
                  setPartFilter('all');
                  setStatusFilter('all');
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong style={{ fontSize: 14 }}>{v.title}</strong>
                  <span className="badge mono">{v.year}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  {v.sourceName}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge badge-accent">{v.totalTasks} заданий</span>
                  <span className="badge">{v.difficulty}</span>
                </div>
              </button>
            ))}
          </div>

          {!showAllVariants && filteredVariants.length > 18 && (
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowAllVariants(true)}
              >
                Показать все {filteredVariants.length} вариантов
              </button>
            </div>
          )}
        </div>
      )}

      {/* Выбор номера задания в режиме «По номеру» */}
      {mode === 'number' && (
        <div className="card" style={{ padding: '14px 16px', marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: 13 }}>Выберите номер задания (1–{meta.totalTasks}):</strong>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setDrillVariantIdx((i) => (i + 1) % allVariants.length)}
            >
              <RefreshCw size={13} /> Другой вариант (#{((drillVariantIdx + 1) % allVariants.length) + 1})
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {Array.from({ length: meta.totalTasks }, (_, i) => i + 1).map((num) => (
              <button
                key={num}
                type="button"
                className={`btn btn-sm mono ${selectedNumber === num ? 'btn-primary' : 'btn-secondary'}`}
                style={{ minWidth: 44, padding: '6px 8px' }}
                onClick={() => setSelectedNumber(num)}
              >
                №{num}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Внутри полного варианта: полный список ВСЕХ заданий */}
      {mode === 'variants' && activeVariant && (
        <div className="card" style={{ padding: '14px 16px', marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <div>
              <strong style={{ fontSize: 15 }}>
                {activeVariant.title} • {meta.name}
              </strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Источник: {activeVariant.sourceName} ({activeVariant.year}) • {activeVariant.difficulty}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="badge badge-accent tabular">
                {variantStats.solved}/{variantTasks.length} • {variantStats.earned}/{variantStats.maxTotal} б.
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetCurrentVariant}>
                <RotateCcw size={13} /> Сбросить
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 190 }}
              value={partFilter}
              onChange={(e) => setPartFilter(e.target.value as PartFilter)}
            >
              <option value="all">Все части ({variantTasks.length})</option>
              <option value="1">Часть 1 (краткий)</option>
              <option value="2">Часть 2 (развёрнутый)</option>
            </select>
            <select
              className="select"
              style={{ width: 200 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            >
              <option value="all">Статус: все</option>
              <option value="unsolved">Нерешённые</option>
              <option value="wrong">С ошибкой</option>
              <option value="solved">Верно</option>
            </select>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))',
              gap: 6,
            }}
          >
            {displayedTasks.map((t) => {
              const isSelected = current?.id === t.id;
              const st = getTaskStatus(t.id);
              const bg = isSelected
                ? 'var(--accent)'
                : st === 'correct'
                  ? 'var(--success-soft)'
                  : st === 'wrong'
                    ? 'var(--danger-soft)'
                    : 'var(--surface-subtle)';
              const color = isSelected
                ? '#ffffff'
                : st === 'correct'
                  ? 'var(--success)'
                  : st === 'wrong'
                    ? 'var(--danger)'
                    : 'var(--text)';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTaskId(t.id)}
                  title={`№${t.taskNumber} — ${t.topic} (${t.maxPoints} б.)`}
                  className="mono"
                  style={{
                    padding: '8px 4px',
                    borderRadius: 8,
                    border: `1.5px solid ${
                      isSelected
                        ? 'var(--accent)'
                        : st === 'correct'
                          ? 'var(--success-border)'
                          : st === 'wrong'
                            ? 'var(--danger-border)'
                            : 'var(--border)'
                    }`,
                    background: bg,
                    color,
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {t.taskNumber}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Карточка выбранного задания */}
      {mode !== 'criteria' && current && (mode === 'number' || activeVariant) && (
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
              {currentIdx + 1} / {displayedTasks.length}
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
                placeholder="Введите ответ…"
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
              {displayedTasks.length > 1 && (
                <button
                  type="button"
                  className="btn btn-ink btn-sm"
                  onClick={() => setActiveTaskId(displayedTasks[(currentIdx + 1) % displayedTasks.length].id)}
                >
                  Следующее задание <ArrowRight size={14} />
                </button>
              )}
            </div>
          )}

          {/* Часть 2 — гибридная проверка */}
          {current.part === 2 && (
            <div>
              {current.numericAnswer !== null && current.numericAnswer !== undefined && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Итоговый числовой ответ
                  </label>
                  <input
                    className="input mono"
                    style={{ maxWidth: 240 }}
                    value={extNumeric}
                    onChange={(e) => updateAttempt(current.id, { extNumeric: e.target.value })}
                    placeholder="Введите число…"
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
                        {extResult.model}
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
                </div>
              )}
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
