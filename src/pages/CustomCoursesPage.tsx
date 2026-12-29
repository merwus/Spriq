import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Code2,
  Download,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Search,
  Star,
  Terminal,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { CodeEditor } from '../components/CodeEditor';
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
  type CustomCourseModule,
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

interface CourseComment {
  id: number | string;
  author: string;
  text: string;
  createdAt: string;
}

type CoursesTab = 'catalog' | 'my' | 'builder';
const ACCENTS = ['#0891b2', '#7c3aed', '#0d9488', '#ea580c', '#16a34a', '#2563eb'];
const LOCAL_COMMENTS_KEY = 'spriq_course_comments_v1';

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

  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);

  const [editorCode, setEditorCode] = useState('');
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<SandboxRunResult | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizChecked, setQuizChecked] = useState(false);

  // Комментарии и рейтинг курса
  const [comments, setComments] = useState<CourseComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [myRating, setMyRating] = useState(0);

  // Многомодульный конструктор
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [bTitle, setBTitle] = useState('');
  const [bDesc, setBDesc] = useState('');
  const [bCategory, setBCategory] = useState('Программирование');
  const [bLevel, setBLevel] = useState<'Базовый' | 'Средний' | 'Продвинутый'>('Базовый');
  const [bAccent, setBAccent] = useState(ACCENTS[0]);
  const [bModules, setBModules] = useState<CustomCourseModule[]>([
    {
      id: 'mod_init_1',
      title: 'Модуль 1. Введение',
      steps: [
        {
          id: 'step_init_1',
          title: 'Теория шага',
          type: 'theory',
          body: 'Опишите ключевую идею урока и пример.',
        },
        {
          id: 'step_init_2',
          title: 'Практика в терминале',
          type: 'code',
          body: 'Выведите "OK" с помощью console.log().',
          lang: 'javascript',
          starterCode: 'console.log("OK");',
          expectedOutput: 'OK',
          hint: 'Передайте "OK" в console.log().',
        },
      ],
    },
  ]);

  // Загружаем серверные курсы при доступности FastAPI backend
  useEffect(() => {
    let active = true;
    void fetch('/api/courses')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { courses?: CustomCourse[] } | null) => {
        if (!active || !data?.courses?.length) return;
        const local = getAllCustomCourses();
        const serverIds = new Set(data.courses.map((c) => c.id));
        setCourses([...data.courses, ...local.filter((c) => !serverIds.has(c.id))]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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

  const activeStep = flatSteps.find((s) => s.id === activeStepId) ?? flatSteps[0] ?? null;

  // Подгрузка комментариев для открытого шага
  useEffect(() => {
    if (!activeCourse || !activeStep) {
      setComments([]);
      return;
    }
    let active = true;
    const localKey = `${activeCourse.id}::${activeStep.id}`;
    const readLocal = (): CourseComment[] => {
      try {
        const raw = window.localStorage.getItem(LOCAL_COMMENTS_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, CourseComment[]>) : {};
        return map[localKey] ?? [];
      } catch {
        return [];
      }
    };
    setComments(readLocal());
    void fetch(`/api/courses/${encodeURIComponent(activeCourse.id)}/comments?stepId=${encodeURIComponent(activeStep.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { comments?: CourseComment[] } | null) => {
        if (active && data?.comments) setComments(data.comments);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeCourse, activeStep]);

  function openCourse(course: CustomCourse, stepId?: string) {
    setActiveCourseId(course.id);
    const first =
      course.modules.flatMap((m) => m.steps).find((s) => s.id === stepId) ??
      course.modules[0]?.steps[0];
    if (first) openStep(course, first);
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

  async function handleAddComment() {
    if (!activeCourse || !activeStep || commentText.trim().length < 2) return;
    const text = commentText.trim();
    const localKey = `${activeCourse.id}::${activeStep.id}`;
    const optimistic: CourseComment = {
      id: `loc_${Date.now()}`,
      author: username || 'Гость',
      text,
      createdAt: new Date().toISOString(),
    };
    setComments((prev) => [optimistic, ...prev]);
    setCommentText('');

    try {
      const resp = await fetch(`/api/courses/${encodeURIComponent(activeCourse.id)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ stepId: activeStep.id, author: username || 'Гость', text }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { comment?: CourseComment };
        if (data.comment) {
          setComments((prev) => [data.comment!, ...prev.filter((c) => c.id !== optimistic.id)]);
          onToast('Комментарий сохранён на сервере');
          return;
        }
      }
    } catch {
      // Fallback local persistence
    }

    try {
      const raw = window.localStorage.getItem(LOCAL_COMMENTS_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, CourseComment[]>) : {};
      map[localKey] = [optimistic, ...(map[localKey] ?? [])];
      window.localStorage.setItem(LOCAL_COMMENTS_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
    onToast('Комментарий сохранён локально');
  }

  async function handleRate(stars: number) {
    if (!activeCourse) return;
    setMyRating(stars);
    try {
      const resp = await fetch(`/api/courses/${encodeURIComponent(activeCourse.id)}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ rating: stars }),
      });
      if (resp.ok) onToast(`Оценка ${stars}/5 сохранена в БД`);
      else onToast(`Оценка ${stars}/5 сохранена локально (войдите для записи в БД)`);
    } catch {
      onToast(`Оценка ${stars}/5 учтена локально`);
    }
  }

  function addModule() {
    setBModules((prev) => [
      ...prev,
      {
        id: `mod_${Date.now()}`,
        title: `Модуль ${prev.length + 1}`,
        steps: [],
      },
    ]);
  }

  function addStepToModule(modIdx: number, type: CustomStepType) {
    const id = `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const step: CustomCourseStep =
      type === 'theory'
        ? { id, title: 'Новый урок теории', type, body: 'Текст урока...' }
        : type === 'quiz'
          ? {
              id,
              title: 'Вопрос-тест',
              type,
              body: 'Сформулируйте вопрос',
              options: ['Вариант A', 'Вариант B', 'Вариант C'],
              correctIndex: 0,
              explanation: 'Пояснение ответа.',
            }
          : {
              id,
              title: 'Задача с кодом',
              type,
              body: 'Условие и ожидаемый вывод терминала.',
              lang: 'javascript',
              starterCode: 'console.log("Hello Spriq");',
              expectedOutput: 'Hello Spriq',
              hint: 'Проверьте вывод stdout.',
            };
    setBModules((prev) =>
      prev.map((m, i) => (i === modIdx ? { ...m, steps: [...m.steps, step] } : m)),
    );
  }

  function moveStep(modIdx: number, stepIdx: number, dir: -1 | 1) {
    setBModules((prev) =>
      prev.map((m, i) => {
        if (i !== modIdx) return m;
        const target = stepIdx + dir;
        if (target < 0 || target >= m.steps.length) return m;
        const arr = [...m.steps];
        const tmp = arr[stepIdx];
        arr[stepIdx] = arr[target];
        arr[target] = tmp;
        return { ...m, steps: arr };
      }),
    );
  }

  async function handleSaveCourse() {
    if (bTitle.trim().length < 3) {
      onToast('Укажите название программы (минимум 3 символа).');
      return;
    }
    const totalSteps = bModules.reduce((s, m) => s + m.steps.length, 0);
    if (totalSteps === 0) {
      onToast('Добавьте хотя бы один шаг в модуль.');
      return;
    }
    const course: CustomCourse = {
      id: editingCourseId ?? `user_cc_${Date.now()}`,
      title: bTitle.trim(),
      author: username || 'Автор',
      description: bDesc.trim() || 'Пользовательская образовательная программа на Spriq.',
      category: bCategory,
      level: bLevel,
      accent: bAccent,
      isUserCreated: true,
      learnersCount: 1,
      updatedAt: new Date().toISOString().slice(0, 10),
      modules: bModules,
    };

    upsertUserCourse(course);
    // Пытаемся также сохранить программу на сервере в SQLite
    try {
      const resp = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(course),
      });
      if (resp.ok) onToast(`Программа «${course.title}» сохранена в БД и локально`);
      else onToast(`Программа «${course.title}» сохранена локально`);
    } catch {
      onToast(`Программа «${course.title}» сохранена локально`);
    }

    setCourses(getAllCustomCourses());
    if (!enrolledIds.includes(course.id)) setEnrolledIds(toggleEnrollCourse(course.id));
    setEditingCourseId(null);
    setBTitle('');
    setBDesc('');
    setTab('my');
  }

  function startEditCourse(course: CustomCourse) {
    setEditingCourseId(course.id);
    setBTitle(course.title);
    setBDesc(course.description);
    setBCategory(course.category);
    setBLevel(course.level);
    setBAccent(course.accent);
    setBModules(course.modules.map((m) => ({ ...m, steps: [...m.steps] })));
    setTab('builder');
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
      if (!parsed.title || !Array.isArray(parsed.modules)) throw new Error('Неверный формат файла');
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

  // Stepik-плеер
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
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }} title="Оценить курс">
              {[1, 2, 3, 4, 5].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => void handleRate(st)}
                  style={{ background: 'none', border: 'none', padding: 2, cursor: 'pointer' }}
                >
                  <Star
                    size={15}
                    color={st <= myRating ? '#f59e0b' : 'var(--text-muted)'}
                    fill={st <= myRating ? '#f59e0b' : 'none'}
                  />
                </button>
              ))}
            </div>
            <span className="badge mono" style={{ borderColor: activeCourse.accent, color: activeCourse.accent }}>
              {doneInCourse} / {total} шагов
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleExportCourse(activeCourse)}>
              <Download size={13} /> JSON
            </button>
          </div>
        </div>

        <div className="card" style={{ padding: '14px 16px', borderTop: `3px solid ${activeCourse.accent}` }}>
          <div style={{ marginBottom: 10 }}>
            <strong style={{ fontSize: 17 }}>{activeCourse.title}</strong>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {activeStep.moduleTitle} • автор @{activeCourse.author}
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
                    border: `1.5px solid ${isCurrent ? activeCourse.accent : isDone ? 'var(--success-border)' : 'var(--border)'}`,
                    background: isCurrent ? activeCourse.accent : isDone ? 'var(--success-soft)' : 'var(--surface-subtle)',
                    color: isCurrent ? '#fff' : isDone ? 'var(--success)' : 'var(--text)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {s.type === 'code' ? <Code2 size={12} /> : s.type === 'quiz' ? <HelpCircle size={12} /> : <BookOpen size={12} />}
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        <div className="card" style={{ maxWidth: 940 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span className="badge mono">Шаг {stepIdx + 1} / {total}</span>
            <span className="badge badge-info">
              {activeStep.type === 'code' ? `Код • ${(activeStep.lang ?? 'javascript').toUpperCase()}` : activeStep.type === 'quiz' ? 'Тест' : 'Теория'}
            </span>
            {doneSteps.includes(activeStep.id) && (
              <span className="badge badge-success"><CheckCircle2 size={12} /> Пройдено</span>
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
                if (stepIdx + 1 < flatSteps.length) openStep(activeCourse, flatSteps[stepIdx + 1]);
                else onToast('Курс завершён!');
              }}
            >
              {stepIdx + 1 < flatSteps.length ? <>Понятно, следующий шаг <ArrowRight size={14} /></> : <>Завершить программу <CheckCircle2 size={14} /></>}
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
                      border: `1.5px solid ${quizChecked ? (isRight ? 'var(--success)' : picked ? 'var(--danger)' : 'var(--border)') : picked ? activeCourse.accent : 'var(--border)'}`,
                      background: quizChecked ? (isRight ? 'var(--success-soft)' : picked ? 'var(--danger-soft)' : 'var(--surface)') : picked ? 'var(--accent-soft)' : 'var(--surface)',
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
              <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid #2a2f38', background: '#111315' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', background: '#1a1d23', borderBottom: '1px solid #2a2f38', color: '#e5e7eb' }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                    main.{activeStep.lang === 'python' ? 'py' : activeStep.lang === 'sql' ? 'sql' : 'js'} • CodeMirror 6 (Ctrl+Enter)
                  </span>
                  {activeStep.expectedOutput && (
                    <span className="mono" style={{ fontSize: 11, color: '#9ca3af' }}>
                      ожидается: {activeStep.expectedOutput}
                    </span>
                  )}
                </div>
                <CodeEditor
                  value={editorCode}
                  lang={activeStep.lang ?? 'javascript'}
                  minHeight={190}
                  onChange={setEditorCode}
                  onRun={() => void handleRunCode()}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" disabled={running} onClick={() => void handleRunCode()}>
                    {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                    Запустить и проверить
                  </button>
                  {activeStep.hint && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowHint((h) => !h)}>
                      <Lightbulb size={14} /> Подсказка
                    </button>
                  )}
                </div>
                {stepIdx + 1 < flatSteps.length && (
                  <button type="button" className="btn btn-ink btn-sm" onClick={() => openStep(activeCourse, flatSteps[stepIdx + 1])}>
                    Следующий шаг <ArrowRight size={14} />
                  </button>
                )}
              </div>

              {showHint && activeStep.hint && (
                <div className="card-subtle" style={{ fontSize: 13, background: 'var(--warning-soft)', borderColor: 'var(--warning-border)' }}>
                  {activeStep.hint}
                </div>
              )}

              <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid #2a2f38', background: '#0b0d10', color: '#e5e7eb' }}>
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
                <pre className="mono" style={{ margin: 0, padding: '12px 14px', fontSize: 12.5, lineHeight: 1.55, minHeight: 74, overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
                  {!runResult
                    ? '$ Нажмите «Запустить и проверить» (или Ctrl+Enter)...'
                    : [
                        `$ run main.${activeStep.lang === 'python' ? 'py' : activeStep.lang === 'sql' ? 'sql' : 'js'}`,
                        runResult.stdout || '',
                        runResult.stderr ? `[stderr] ${runResult.stderr}` : '',
                      ].filter(Boolean).join('\n')}
                </pre>
                {runResult?.testNote && (
                  <div style={{ padding: '8px 14px', fontSize: 12.5, borderTop: '1px solid #262b33', display: 'flex', alignItems: 'center', gap: 7, background: runResult.passedTest ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)', color: runResult.passedTest ? '#34d399' : '#fca5a5' }}>
                    {runResult.passedTest ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                    <span>{runResult.testNote}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Комментарии под шагом (серверные + локальный фоллбэк) */}
        <div className="card" style={{ maxWidth: 940 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14.5, marginBottom: 10 }}>
            <MessageSquare size={16} color="var(--accent)" /> Комментарии к шагу ({comments.length})
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              className="input"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleAddComment()}
              placeholder="Поделитесь решением или задайте вопрос…"
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleAddComment()}>
              Отправить
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {comments.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Пока комментариев нет — будьте первым!</div>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="card-subtle" style={{ fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <strong style={{ color: 'var(--text)' }}>@{c.author}</strong>
                    <span>{new Date(c.createdAt).toLocaleDateString('ru-RU')}</span>
                  </div>
                  {c.text}
                </div>
              ))
            )}
          </div>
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
            Многомодульные программы в формате Stepik: серверная публикация, рейтинги, комментарии,
            подсветка кода и терминал вывода.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => importRef.current?.click()}>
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
              <Plus size={14} /> {editingCourseId ? 'Редактирование' : 'Создать'}
            </button>
          </div>
        </div>
      </div>

      {(tab === 'catalog' || tab === 'my') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ position: 'relative', maxWidth: 340 }}>
            <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              className="input"
              style={{ paddingLeft: 34 }}
              placeholder="Поиск программы, темы или автора…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="grid-3" style={{ gap: 14 }}>
            {filteredCatalog.map((course) => {
              const totalSteps = countCourseSteps(course);
              const done = course.modules.flatMap((m) => m.steps).filter((s) => doneSteps.includes(s.id)).length;
              const enrolled = enrolledIds.includes(course.id);

              return (
                <div key={course.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: `3px solid ${course.accent}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="badge badge-info">{course.category}</span>
                    <span className="badge">{course.level}</span>
                  </div>
                  <div>
                    <div style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 4 }}>{course.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                      @{course.author} • {course.modules.length} мод. • {totalSteps} шагов
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{course.description}</div>
                  </div>
                  <div className="progress-track" style={{ marginTop: 'auto' }}>
                    <div className="progress-fill" style={{ width: `${totalSteps > 0 ? Math.round((done / totalSteps) * 100) : 0}%`, background: course.accent }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Users size={12} /> {course.learnersCount}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {course.isUserCreated && (
                        <>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEditCourse(course)}>
                            Изм.
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--danger)', padding: '4px 6px' }}
                            onClick={() => {
                              deleteUserCourse(course.id);
                              void fetch(`/api/courses/${encodeURIComponent(course.id)}`, { method: 'DELETE', credentials: 'include' }).catch(() => {});
                              setCourses(getAllCustomCourses());
                              onToast('Программа удалена');
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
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
        </div>
      )}

      {tab === 'builder' && (
        <div className="card" style={{ maxWidth: 900, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h2 className="section-title" style={{ margin: 0 }}>
              {editingCourseId ? 'Редактирование программы' : 'Многомодульный конструктор'}
            </h2>
            {editingCourseId && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingCourseId(null)}>
                Создать как новую
              </button>
            )}
          </div>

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
            Описание
            <textarea className="textarea" style={{ marginTop: 4, minHeight: 70 }} value={bDesc} onChange={(e) => setBDesc(e.target.value)} />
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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Цвет:</span>
              {ACCENTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setBAccent(c)}
                  style={{ width: 24, height: 24, borderRadius: '50%', background: c, border: bAccent === c ? '3px solid var(--text)' : '2px solid transparent', cursor: 'pointer' }}
                />
              ))}
            </div>
          </div>

          {bModules.map((mod, mIdx) => (
            <div key={mod.id} className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  className="input"
                  value={mod.title}
                  onChange={(e) => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, title: e.target.value } : m)))}
                  style={{ fontWeight: 700 }}
                />
                {bModules.length > 1 && (
                  <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setBModules((prev) => prev.filter((_, i) => i !== mIdx))}>
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              {mod.steps.map((s, sIdx) => (
                <div key={s.id} style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span className="badge mono">Шаг {sIdx + 1} • {s.type === 'code' ? 'Код' : s.type === 'quiz' ? 'Тест' : 'Теория'}</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveStep(mIdx, sIdx, -1)} disabled={sIdx === 0}>
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveStep(mIdx, sIdx, 1)} disabled={sIdx === mod.steps.length - 1}>
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--danger)' }}
                        onClick={() => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, steps: m.steps.filter((_, si) => si !== sIdx) } : m)))}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <input
                    className="input"
                    value={s.title}
                    onChange={(e) => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, steps: m.steps.map((st, si) => (si === sIdx ? { ...st, title: e.target.value } : st)) } : m)))}
                  />
                  <textarea
                    className="textarea"
                    style={{ minHeight: 56 }}
                    value={s.body}
                    onChange={(e) => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, steps: m.steps.map((st, si) => (si === sIdx ? { ...st, body: e.target.value } : st)) } : m)))}
                  />
                  {s.type === 'code' && (
                    <div className="grid-2" style={{ gap: 8 }}>
                      <select
                        className="input"
                        value={s.lang ?? 'javascript'}
                        onChange={(e) => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, steps: m.steps.map((st, si) => (si === sIdx ? { ...st, lang: e.target.value as SandboxLang } : st)) } : m)))}
                      >
                        <option value="javascript">JavaScript (Web Worker)</option>
                        <option value="sql">SQL (SQLite WASM)</option>
                        <option value="python">Python (Backend / Preview)</option>
                      </select>
                      <input
                        className="input mono"
                        placeholder="Ожидаемый вывод stdout"
                        value={s.expectedOutput ?? ''}
                        onChange={(e) => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, steps: m.steps.map((st, si) => (si === sIdx ? { ...st, expectedOutput: e.target.value } : st)) } : m)))}
                      />
                    </div>
                  )}
                </div>
              ))}

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => addStepToModule(mIdx, 'theory')}><Plus size={13} /> Теория</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => addStepToModule(mIdx, 'quiz')}><Plus size={13} /> Тест</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => addStepToModule(mIdx, 'code')}><Plus size={13} /> Код</button>
              </div>
            </div>
          ))}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addModule}>
              <Plus size={14} /> Добавить модуль
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void handleSaveCourse()}>
              {editingCourseId ? 'Сохранить изменения' : 'Опубликовать программу'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
