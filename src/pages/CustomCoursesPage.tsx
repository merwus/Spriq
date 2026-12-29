import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Download,
  HelpCircle,
  Lightbulb,
  Loader2,
  Play,
  Plus,
  Search,
  Terminal,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import {
  countCourseSteps,
  deleteUserCourse,
  getAllCustomCourses,
  getDoneCustomStepIds,
  getEnrolledCourseIds,
  markCustomStepDone,
  toggleEnrollCourse,
  upsertUserCourse,
  type CustomCourse,
  type CustomCourseStep,
  type CustomStepType,
} from '../data/customCoursesCatalog';
import { runSandboxCode, type SandboxLang, type SandboxRunResult } from '../services/codeSandbox';
import { saveLastLearningSpot } from '../services/resumeTracker';

interface CustomCoursesPageProps {
  username: string;
  onStepSolved: (stepId: string) => void;
  onToast: (message: string) => void;
}

type CoursesTab = 'catalog' | 'my' | 'builder';

const ACCENTS = ['#0891b2', '#7c3aed', '#0d9488', '#ea580c', '#16a34a', '#2563eb'];

export function CustomCoursesPage({
  username,
  onStepSolved,
  onToast,
}: CustomCoursesPageProps) {
  const importRef = useRef<HTMLInputElement | null>(null);
  const [courses, setCourses] = useState<CustomCourse[]>(() => getAllCustomCourses());
  const [enrolledIds, setEnrolledIds] = useState<string[]>(() => getEnrolledCourseIds());
  const [doneSteps, setDoneSteps] = useState<string[]>(() => getDoneCustomStepIds());
  const [tab, setTab] = useState<CoursesTab>('catalog');
  const [search, setSearch] = useState('');

  // Прохождение выбранного курса (Stepik-плеер)
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);

  // Редактор кода и терминал
  const [editorCode, setEditorCode] = useState('');
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<SandboxRunResult | null>(null);
  const [showHint, setShowHint] = useState(false);

  // Quiz state
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizChecked, setQuizChecked] = useState(false);

  // Конструктор программы
  const [bTitle, setBTitle] = useState('');
  const [bDesc, setBDesc] = useState('');
  const [bCategory, setBCategory] = useState('Программирование');
  const [bLevel, setBLevel] = useState<'Базовый' | 'Средний' | 'Продвинутый'>('Базовый');
  const [bAccent, setBAccent] = useState(ACCENTS[0]);
  const [bModuleTitle, setBModuleTitle] = useState('Модуль 1. Основной');
  const [bSteps, setBSteps] = useState<CustomCourseStep[]>([
    {
      id: `step_${Date.now()}_1`,
      title: 'Введение в программу',
      type: 'theory',
      body: 'Опишите ключевую идею урока, теорию и примеры.',
    },
    {
      id: `step_${Date.now()}_2`,
      title: 'Практика в терминале',
      type: 'code',
      body: 'Выведите "OK" с помощью console.log().',
      lang: 'javascript',
      starterCode: 'console.log("OK");',
      expectedOutput: 'OK',
      hint: 'Передайте строку "OK" в console.log().',
    },
  ]);

  const activeCourse = useMemo(
    () => (activeCourseId ? courses.find((c) => c.id === activeCourseId) ?? null : null),
    [courses, activeCourseId],
  );

  const flatSteps = useMemo(() => {
    if (!activeCourse) return [];
    return activeCourse.modules.flatMap((m) =>
      m.steps.map((s) => ({ ...s, moduleTitle: m.title })),
    );
  }, [activeCourse]);

  const activeStep =
    flatSteps.find((s) => s.id === activeStepId) ?? flatSteps[0] ?? null;

  function openCourse(course: CustomCourse, stepId?: string) {
    setActiveCourseId(course.id);
    const first =
      course.modules.flatMap((m) => m.steps).find((s) => s.id === stepId) ??
      course.modules[0]?.steps[0];
    if (first) {
      openStep(course, first);
    }
    if (!enrolledIds.includes(course.id)) {
      setEnrolledIds(toggleEnrollCourse(course.id));
    }
  }

  function openStep(course: CustomCourse, step: CustomCourseStep) {
    setActiveStepId(step.id);
    setEditorCode(step.starterCode ?? '');
    setRunResult(null);
    setShowHint(false);
    setQuizChoice(null);
    setQuizChecked(false);
    saveLastLearningSpot({
      route: 'custom_courses',
      label: course.title,
      subtitle: step.title,
    });
  }

  function markDone(stepId: string) {
    setDoneSteps(markCustomStepDone(stepId));
    onStepSolved(stepId);
  }

  async function handleRunCode() {
    if (!activeStep || activeStep.type !== 'code') return;
    setRunning(true);
    const res = await runSandboxCode(
      activeStep.lang ?? 'javascript',
      editorCode,
      activeStep.expectedOutput,
    );
    setRunResult(res);
    setRunning(false);
    if (res.passedTest) {
      markDone(activeStep.id);
      onToast('Задача пройдена!');
    }
  }

  function addBuilderStep(type: CustomStepType) {
    const id = `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const next: CustomCourseStep =
      type === 'theory'
        ? { id, title: 'Новый урок теории', type, body: 'Текст теоретического шага...' }
        : type === 'quiz'
          ? {
              id,
              title: 'Новый вопрос-тест',
              type,
              body: 'Сформулируйте вопрос',
              options: ['Вариант A', 'Вариант B', 'Вариант C'],
              correctIndex: 0,
              explanation: 'Пояснение правильного ответа.',
            }
          : {
              id,
              title: 'Новая задача с кодом',
              type,
              body: 'Опишите задание и ожидаемый вывод терминала.',
              lang: 'javascript',
              starterCode: 'console.log("Hello Spriq");',
              expectedOutput: 'Hello Spriq',
              hint: 'Проверьте точный вывод в stdout.',
            };
    setBSteps((prev) => [...prev, next]);
  }

  function updateBuilderStep(idx: number, patch: Partial<CustomCourseStep>) {
    setBSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  function handleSaveCourse() {
    if (bTitle.trim().length < 3) {
      onToast('Укажите название программы (минимум 3 символа).');
      return;
    }
    if (bSteps.length === 0) {
      onToast('Добавьте хотя бы один шаг в модуль.');
      return;
    }
    const course: CustomCourse = {
      id: `user_cc_${Date.now()}`,
      title: bTitle.trim(),
      author: username || 'Автор',
      description: bDesc.trim() || 'Пользовательская образовательная программа на Spriq.',
      category: bCategory,
      level: bLevel,
      accent: bAccent,
      isUserCreated: true,
      learnersCount: 1,
      updatedAt: new Date().toISOString().slice(0, 10),
      modules: [
        {
          id: `mod_${Date.now()}`,
          title: bModuleTitle.trim() || 'Модуль 1',
          steps: bSteps,
        },
      ],
    };
    upsertUserCourse(course);
    setCourses(getAllCustomCourses());
    setEnrolledIds(toggleEnrollCourse(course.id));
    setBTitle('');
    setBDesc('');
    setTab('my');
    onToast(`Программа «${course.title}» сохранена и опубликована локально`);
  }

  function handleExportCourse(course: CustomCourse) {
    const blob = new Blob([JSON.stringify(course, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${course.id}.spriq-course.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as CustomCourse;
      if (!parsed.title || !Array.isArray(parsed.modules)) {
        throw new Error('Неверный формат файла курса');
      }
      const imported: CustomCourse = {
        ...parsed,
        id: `imp_${Date.now()}`,
        isUserCreated: true,
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      upsertUserCourse(imported);
      setCourses(getAllCustomCourses());
      setTab('my');
      onToast(`Импортирована программа «${imported.title}»`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Ошибка импорта JSON');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  }

  const filteredCatalog = useMemo(() => {
    const base =
      tab === 'my'
        ? courses.filter((c) => c.isUserCreated || enrolledIds.includes(c.id))
        : courses;
    if (!search.trim()) return base;
    const q = search.trim().toLowerCase();
    return base.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.author.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q),
    );
  }, [courses, enrolledIds, search, tab]);

  // Stepik-плеер открытого курса
  if (activeCourse && activeStep) {
    const stepIdx = flatSteps.findIndex((s) => s.id === activeStep.id);
    const total = flatSteps.length;
    const doneInCourse = flatSteps.filter((s) => doneSteps.includes(s.id)).length;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setActiveCourseId(null);
              setActiveStepId(null);
            }}
          >
            <ArrowLeft size={14} /> К списку программ
          </button>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="badge mono" style={{ borderColor: activeCourse.accent, color: activeCourse.accent }}>
              {doneInCourse} / {total} шагов
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => handleExportCourse(activeCourse)}
            >
              <Download size={13} /> JSON
            </button>
          </div>
        </div>

        {/* Навигация по шагам (как верхняя лента шагов в Stepik) */}
        <div className="card" style={{ padding: '14px 16px', borderTop: `3px solid ${activeCourse.accent}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: 17 }}>{activeCourse.title}</strong>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {activeStep.moduleTitle} • автор @{activeCourse.author}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {flatSteps.map((s, idx) => {
              const isCurrent = s.id === activeStep.id;
              const isDone = doneSteps.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  title={`${idx + 1}. ${s.title}`}
                  onClick={() => openStep(activeCourse, s)}
                  style={{
                    minWidth: 38,
                    height: 34,
                    padding: '0 10px',
                    borderRadius: 8,
                    border: `1.5px solid ${
                      isCurrent ? activeCourse.accent : isDone ? 'var(--success-border)' : 'var(--border)'
                    }`,
                    background: isCurrent
                      ? activeCourse.accent
                      : isDone
                        ? 'var(--success-soft)'
                        : 'var(--surface-subtle)',
                    color: isCurrent ? '#fff' : isDone ? 'var(--success)' : 'var(--text)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {s.type === 'code' ? (
                    <Code2 size={12} />
                  ) : s.type === 'quiz' ? (
                    <HelpCircle size={12} />
                  ) : (
                    <BookOpen size={12} />
                  )}
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Тело текущего шага */}
        <div className="card" style={{ maxWidth: 920 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span className="badge mono">Шаг {stepIdx + 1} / {total}</span>
            <span className="badge badge-info">
              {activeStep.type === 'code'
                ? `Код • ${(activeStep.lang ?? 'javascript').toUpperCase()}`
                : activeStep.type === 'quiz'
                  ? 'Тест'
                  : 'Теория'}
            </span>
            {doneSteps.includes(activeStep.id) && (
              <span className="badge badge-success">
                <CheckCircle2 size={12} /> Пройдено
              </span>
            )}
          </div>

          <h2 style={{ fontSize: 21, fontWeight: 700, margin: '0 0 10px' }}>{activeStep.title}</h2>
          <p style={{ fontSize: 14.5, lineHeight: 1.7, color: 'var(--text-secondary)', margin: '0 0 16px', whiteSpace: 'pre-wrap' }}>
            {activeStep.body}
          </p>

          {activeStep.type === 'theory' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                markDone(activeStep.id);
                if (stepIdx + 1 < flatSteps.length) {
                  openStep(activeCourse, flatSteps[stepIdx + 1]);
                } else {
                  onToast('Курс завершён!');
                }
              }}
            >
              {stepIdx + 1 < flatSteps.length ? (
                <>Понятно, следующий шаг <ArrowRight size={14} /></>
              ) : (
                <>Завершить программу <CheckCircle2 size={14} /></>
              )}
            </button>
          )}

          {activeStep.type === 'quiz' && activeStep.options && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeStep.options.map((opt, oi) => {
                const picked = quizChoice === oi;
                const isRight = oi === (activeStep.correctIndex ?? 0);
                return (
                  <button
                    key={oi}
                    type="button"
                    onClick={() => {
                      setQuizChoice(oi);
                      setQuizChecked(false);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '11px 14px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 14,
                      cursor: 'pointer',
                      border: `1.5px solid ${
                        quizChecked
                          ? isRight
                            ? 'var(--success)'
                            : picked
                              ? 'var(--danger)'
                              : 'var(--border)'
                          : picked
                            ? activeCourse.accent
                            : 'var(--border)'
                      }`,
                      background: quizChecked
                        ? isRight
                          ? 'var(--success-soft)'
                          : picked
                            ? 'var(--danger-soft)'
                            : 'var(--surface)'
                        : picked
                          ? 'var(--accent-soft)'
                          : 'var(--surface)',
                    }}
                  >
                    {opt}
                  </button>
                );
              })}

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={quizChoice === null}
                  onClick={() => {
                    setQuizChecked(true);
                    if (quizChoice === (activeStep.correctIndex ?? 0)) {
                      markDone(activeStep.id);
                      onToast('Верно!');
                    }
                  }}
                >
                  Проверить
                </button>
                {quizChecked && activeStep.explanation && (
                  <span style={{ fontSize: 13, color: quizChoice === (activeStep.correctIndex ?? 0) ? 'var(--success)' : 'var(--danger)' }}>
                    {activeStep.explanation}
                  </span>
                )}
              </div>
            </div>
          )}

          {activeStep.type === 'code' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Редактор кода */}
              <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid #2a2f38', background: '#111315' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', background: '#1a1d23', borderBottom: '1px solid #2a2f38', color: '#e5e7eb' }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                    main.{activeStep.lang === 'python' ? 'py' : activeStep.lang === 'sql' ? 'sql' : 'js'}
                  </span>
                  {activeStep.expectedOutput && (
                    <span className="mono" style={{ fontSize: 11, color: '#9ca3af' }}>
                      ожидаемый вывод: {activeStep.expectedOutput}
                    </span>
                  )}
                </div>
                <textarea
                  className="mono"
                  value={editorCode}
                  onChange={(e) => setEditorCode(e.target.value)}
                  spellCheck={false}
                  style={{
                    width: '100%',
                    display: 'block',
                    minHeight: 190,
                    padding: '14px 16px',
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    background: '#111315',
                    color: '#f3f4f6',
                    border: 'none',
                    outline: 'none',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={running}
                    onClick={() => void handleRunCode()}
                  >
                    {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                    Запустить и проверить
                  </button>
                  {activeStep.hint && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowHint((h) => !h)}
                    >
                      <Lightbulb size={14} /> Подсказка
                    </button>
                  )}
                </div>

                {stepIdx + 1 < flatSteps.length && (
                  <button
                    type="button"
                    className="btn btn-ink btn-sm"
                    onClick={() => openStep(activeCourse, flatSteps[stepIdx + 1])}
                  >
                    Следующий шаг <ArrowRight size={14} />
                  </button>
                )}
              </div>

              {showHint && activeStep.hint && (
                <div className="card-subtle" style={{ fontSize: 13, background: 'var(--warning-soft)', borderColor: 'var(--warning-border)' }}>
                  {activeStep.hint}
                </div>
              )}

              {/* Терминал вывода */}
              <div
                style={{
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: '1px solid #2a2f38',
                  background: '#0b0d10',
                  color: '#e5e7eb',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 12px', background: '#15181e', borderBottom: '1px solid #262b33', fontSize: 11.5 }}>
                  <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#9ca3af' }}>
                    <Terminal size={13} color="#34d399" /> Терминал
                  </span>
                  {runResult && (
                    <span className="mono" style={{ color: runResult.exitCode === 0 ? '#34d399' : '#f87171' }}>
                      exit {runResult.exitCode} • {runResult.durationMs} мс • {runResult.engine}
                    </span>
                  )}
                </div>
                <pre
                  className="mono"
                  style={{
                    margin: 0,
                    padding: '12px 14px',
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    minHeight: 74,
                    overflowX: 'auto',
                    whiteSpace: 'pre-wrap',
                    color: runResult?.stderr && !runResult.stdout ? '#f87171' : '#e5e7eb',
                  }}
                >
                  {!runResult
                    ? '$ Нажмите «Запустить и проверить», чтобы выполнить код и увидеть вывод...'
                    : [
                        `$ run main.${activeStep.lang === 'python' ? 'py' : activeStep.lang === 'sql' ? 'sql' : 'js'}`,
                        runResult.stdout ? runResult.stdout : '',
                        runResult.stderr ? `[stderr] ${runResult.stderr}` : '',
                      ]
                        .filter(Boolean)
                        .join('\n')}
                </pre>
                {runResult && runResult.testNote && (
                  <div
                    style={{
                      padding: '8px 14px',
                      fontSize: 12.5,
                      borderTop: '1px solid #262b33',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      background: runResult.passedTest ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                      color: runResult.passedTest ? '#34d399' : '#fca5a5',
                    }}
                  >
                    {runResult.passedTest ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                    <span>{runResult.testNote}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Пользовательские программы</h1>
          <p className="page-subtitle">
            Создавайте собственные курсы в формате Stepik с теорией, тестами и задачами с кодом
            прямо в терминале — или проходите программы других участников.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => importRef.current?.click()}
          >
            <Upload size={14} /> Импорт JSON
          </button>
          <input ref={importRef} type="file" accept=".json" hidden onChange={handleImportJson} />
          <div className="segmented">
            <button type="button" className={`segmented-btn ${tab === 'catalog' ? 'active' : ''}`} onClick={() => setTab('catalog')}>
              Каталог ({courses.length})
            </button>
            <button type="button" className={`segmented-btn ${tab === 'my' ? 'active' : ''}`} onClick={() => setTab('my')}>
              Мои курсы
            </button>
            <button type="button" className={`segmented-btn ${tab === 'builder' ? 'active' : ''}`} onClick={() => setTab('builder')}>
              <Plus size={14} /> Создать
            </button>
          </div>
        </div>
      </div>

      {/* Каталог / Мои курсы */}
      {(tab === 'catalog' || tab === 'my') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, maxWidth: 340 }}>
              <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                className="input"
                style={{ paddingLeft: 34 }}
                placeholder="Поиск программы, темы или автора…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="grid-3" style={{ gap: 14 }}>
            {filteredCatalog.map((course) => {
              const totalSteps = countCourseSteps(course);
              const done = course.modules
                .flatMap((m) => m.steps)
                .filter((s) => doneSteps.includes(s.id)).length;
              const enrolled = enrolledIds.includes(course.id);

              return (
                <div
                  key={course.id}
                  className="card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    borderTop: `3px solid ${course.accent}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="badge badge-info">{course.category}</span>
                    <span className="badge">{course.level}</span>
                  </div>

                  <div>
                    <div style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 4 }}>{course.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                      @{course.author} • {totalSteps} шагов
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {course.description}
                    </div>
                  </div>

                  <div className="progress-track" style={{ marginTop: 'auto' }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${totalSteps > 0 ? Math.round((done / totalSteps) * 100) : 0}%`,
                        background: course.accent,
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Users size={12} /> {course.learnersCount}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {course.isUserCreated && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)', padding: '4px 6px' }}
                          onClick={() => {
                            deleteUserCourse(course.id);
                            setCourses(getAllCustomCourses());
                            onToast('Программа удалена');
                          }}
                          title="Удалить курс"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ background: course.accent, borderColor: course.accent }}
                        onClick={() => openCourse(course)}
                      >
                        {enrolled ? 'Продолжить' : 'Открыть'} <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredCatalog.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: 32, color: 'var(--text-secondary)' }}>
              Программы не найдены. Создайте первую собственную программу во вкладке «Создать».
            </div>
          )}
        </div>
      )}

      {/* Конструктор Stepik */}
      {tab === 'builder' && (
        <div className="card" style={{ maxWidth: 880, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            Конструктор образовательной программы
          </h2>

          <div className="grid-2" style={{ gap: 12 }}>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Название программы
              <input className="input" style={{ marginTop: 4 }} value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Например: Практика алгоритмов на JS" />
            </label>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Категория
              <input className="input" style={{ marginTop: 4 }} value={bCategory} onChange={(e) => setBCategory(e.target.value)} />
            </label>
          </div>

          <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Описание программы
            <textarea className="textarea" style={{ marginTop: 4, minHeight: 72 }} value={bDesc} onChange={(e) => setBDesc(e.target.value)} placeholder="Чему научится пользователь после прохождения?" />
          </label>

          <div className="grid-2" style={{ gap: 12, alignItems: 'end' }}>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Сложность
              <select className="input" style={{ marginTop: 4 }} value={bLevel} onChange={(e) => setBLevel(e.target.value as 'Базовый' | 'Средний' | 'Продвинутый')}>
                <option value="Базовый">Базовый</option>
                <option value="Средний">Средний</option>
                <option value="Продвинутый">Продвинутый</option>
              </select>
            </label>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>Акцент программы</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setBAccent(c)}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: '50%',
                      background: c,
                      border: bAccent === c ? '3px solid var(--text)' : '2px solid transparent',
                      cursor: 'pointer',
                    }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
          </div>

          <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Название модуля
            <input className="input" style={{ marginTop: 4 }} value={bModuleTitle} onChange={(e) => setBModuleTitle(e.target.value)} />
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {bSteps.map((s, idx) => (
              <div key={s.id} className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="badge mono">
                    Шаг {idx + 1} • {s.type === 'code' ? 'Код' : s.type === 'quiz' ? 'Тест' : 'Теория'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--danger)' }}
                    onClick={() => setBSteps((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <input
                  className="input"
                  value={s.title}
                  onChange={(e) => updateBuilderStep(idx, { title: e.target.value })}
                  placeholder="Заголовок шага"
                />
                <textarea
                  className="textarea"
                  style={{ minHeight: 64 }}
                  value={s.body}
                  onChange={(e) => updateBuilderStep(idx, { body: e.target.value })}
                  placeholder="Условие или текст теории"
                />

                {s.type === 'code' && (
                  <div className="grid-2" style={{ gap: 8 }}>
                    <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      Язык запуска
                      <select
                        className="input"
                        style={{ marginTop: 3 }}
                        value={s.lang ?? 'javascript'}
                        onChange={(e) => updateBuilderStep(idx, { lang: e.target.value as SandboxLang })}
                      >
                        <option value="javascript">JavaScript (Web Worker)</option>
                        <option value="sql">SQL (SQLite WASM)</option>
                        <option value="python">Python (Backend / Preview)</option>
                      </select>
                    </label>
                    <label style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      Ожидаемый вывод терминала
                      <input
                        className="input mono"
                        style={{ marginTop: 3 }}
                        value={s.expectedOutput ?? ''}
                        onChange={(e) => updateBuilderStep(idx, { expectedOutput: e.target.value })}
                      />
                    </label>
                    <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', gridColumn: '1 / -1' }}>
                      Стартовый код
                      <textarea
                        className="textarea mono"
                        style={{ marginTop: 3, minHeight: 72 }}
                        value={s.starterCode ?? ''}
                        onChange={(e) => updateBuilderStep(idx, { starterCode: e.target.value })}
                      />
                    </label>
                  </div>
                )}

                {s.type === 'quiz' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {(s.options ?? []).map((opt, oi) => (
                      <div key={oi} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          type="radio"
                          checked={(s.correctIndex ?? 0) === oi}
                          onChange={() => updateBuilderStep(idx, { correctIndex: oi })}
                        />
                        <input
                          className="input"
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = [...(s.options ?? [])];
                            nextOpts[oi] = e.target.value;
                            updateBuilderStep(idx, { options: nextOpts });
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => addBuilderStep('theory')}>
              <Plus size={13} /> Теория
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => addBuilderStep('quiz')}>
              <Plus size={13} /> Тест
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => addBuilderStep('code')}>
              <Plus size={13} /> Задача с кодом
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <button type="button" className="btn btn-primary" onClick={handleSaveCourse}>
              Опубликовать программу
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
