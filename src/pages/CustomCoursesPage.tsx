import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Code2,
  Copy,
  Download,
  HelpCircle,
  Layers,
  Lightbulb,
  Link2,
  ListOrdered,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Terminal,
  Trash2,
  Type,
  Upload,
  XCircle,
} from 'lucide-react';
import { CodeEditor } from '../components/CodeEditor';
import { CourseCloudMap, type ServerDemandPayload } from '../components/CourseCloudMap';
import { CoursesBuilderDemo } from '../components/SectionAmbientDemos';
import {
  countCourseSteps,
  COURSE_CATEGORIES,
  deleteUserCourse,
  getAllCustomCourses,
  getDoneCustomStepIds,
  getEnrolledCourseIds,
  getFavoriteCourseIds,
  markCustomStepDone,
  STEP_TYPE_META,
  toggleEnrollCourse,
  toggleFavoriteCourse,
  upsertUserCourse,
  type CustomCourse,
  type CustomCourseModule,
  type CustomCourseStep,
  type CustomStepType,
  type PairItem,
} from '../data/customCoursesCatalog';
import {
  CATEGORY_SUGGESTED_KEYWORDS,
  collectAllPopularKeywords,
  type CloudSubDomain,
} from '../data/programKeywords';
import { runSandboxCode, type SandboxLang, type SandboxRunResult } from '../services/codeSandbox';
import { saveLastLearningSpot } from '../services/resumeTracker';

interface CustomCoursesPageProps {
  username: string;
  userRole?: string;
  onStepSolved: (stepId: string) => void;
  onToast: (message: string) => void;
  resetSignal?: number;
}

interface CourseComment {
  id: number | string;
  author: string;
  text: string;
  createdAt: string;
}

type CoursesTab = 'all' | 'favorites' | 'my' | 'builder';
const ACCENTS = ['#0d9488', '#0891b2', '#7c3aed', '#ea580c', '#16a34a', '#2563eb', '#e11d48'];
const LOCAL_COMMENTS_KEY = 'spriq_course_comments_v1';

function StepTypeIcon({ type, size = 12 }: { type: CustomStepType; size?: number }) {
  if (type === 'code') return <Code2 size={size} />;
  if (type === 'quiz') return <HelpCircle size={size} />;
  if (type === 'flashcards') return <Layers size={size} />;
  if (type === 'matching') return <Link2 size={size} />;
  if (type === 'ordering') return <ListOrdered size={size} />;
  if (type === 'fill_blank' || type === 'short_answer') return <Type size={size} />;
  if (type === 'checklist') return <CheckSquare size={size} />;
  return <BookOpen size={size} />;
}

function normText(s: string): string {
  return s.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');
}

function createEmptyStep(type: CustomStepType): CustomCourseStep {
  const id = `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  if (type === 'theory') {
    return { id, title: 'Новая лекция', type, body: 'Подробное объяснение темы...', keyPoints: ['Ключевой вывод 1'] };
  }
  if (type === 'quiz') {
    return {
      id,
      title: 'Тестовый вопрос',
      type,
      body: 'Сформулируйте вопрос',
      options: ['Вариант A', 'Вариант B', 'Вариант C'],
      correctIndex: 0,
      multiSelect: false,
      correctIndices: [0],
      explanation: 'Пояснение правильного ответа.',
    };
  }
  if (type === 'short_answer') {
    return {
      id,
      title: 'Краткий ответ',
      type,
      body: 'Задайте вопрос, на который нужно ввести точное слово или число.',
      acceptedAnswers: ['ответ'],
      explanation: 'Почему этот ответ верен.',
    };
  }
  if (type === 'flashcards') {
    return {
      id,
      title: 'Карточки запоминания',
      type,
      body: 'Нажимайте на карточку, чтобы перевернуть её и проверить себя.',
      pairs: [
        { left: 'Термин 1', right: 'Определение 1' },
        { left: 'Термин 2', right: 'Определение 2' },
      ],
    };
  }
  if (type === 'matching') {
    return {
      id,
      title: 'Сопоставление пар',
      type,
      body: 'Соедините каждый элемент слева с верным значением справа.',
      pairs: [
        { left: 'Понятие A', right: 'Значение A' },
        { left: 'Понятие B', right: 'Значение B' },
      ],
    };
  }
  if (type === 'ordering') {
    return {
      id,
      title: 'Порядок / Хронология',
      type,
      body: 'Расставьте элементы в правильной последовательности (сверху вниз).',
      orderedItems: ['Первый шаг', 'Второй шаг', 'Третий шаг'],
      explanation: 'Пояснение верного порядка.',
    };
  }
  if (type === 'fill_blank') {
    return {
      id,
      title: 'Пропуски в тексте',
      type,
      body: 'Заполните пропуски по смыслу.',
      blankTemplate: 'Столица Франции — {{Париж}}, а Японии — {{Токио}}.',
    };
  }
  if (type === 'checklist') {
    return {
      id,
      title: 'Практический чек-лист',
      type,
      body: 'Выполните пункты задания и отметьте каждый готовый шаг.',
      checklistItems: ['Изучить материал', 'Выполнить упражнение', 'Проверить результат'],
    };
  }
  return {
    id,
    title: 'Задача с кодом',
    type: 'code',
    body: 'Опишите задание и ожидаемый вывод терминала.',
    lang: 'javascript',
    starterCode: 'console.log("OK");',
    expectedOutput: 'OK',
    hint: 'Проверьте вывод в stdout.',
  };
}

export function CustomCoursesPage({
  username,
  userRole = 'user',
  onStepSolved,
  onToast,
  resetSignal = 0,
}: CustomCoursesPageProps) {
  const importRef = useRef<HTMLInputElement | null>(null);
  const [courses, setCourses] = useState<CustomCourse[]>(() => getAllCustomCourses());
  const [enrolledIds, setEnrolledIds] = useState<string[]>(() => getEnrolledCourseIds());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteCourseIds());
  const [doneSteps, setDoneSteps] = useState<string[]>(() => getDoneCustomStepIds());
  const [tab, setTab] = useState<CoursesTab>('all');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Все');
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [selectedKeyword, setSelectedKeyword] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [stepTypeFilter, setStepTypeFilter] = useState<CustomStepType | 'ALL'>('ALL');
  const [showCloudMap, setShowCloudMap] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [serverDemand, setServerDemand] = useState<ServerDemandPayload | null>(null);

  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);

  useEffect(() => {
    if (!resetSignal) return;
    setTab('all');
    setActiveCourseId(null);
    setActiveStepId(null);
    setSearch('');
    setCatFilter('Все');
    setSelectedSubId(null);
    setSelectedKeyword(null);
    setLevelFilter('ALL');
    setStepTypeFilter('ALL');
    setShowFilters(false);
    setShowCloudMap(true);
  }, [resetSignal]);

  // Интерактивное состояние для разных типов шагов
  const [editorCode, setEditorCode] = useState('');
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<SandboxRunResult | null>(null);
  const [showHint, setShowHint] = useState(false);

  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizMultiChoices, setQuizMultiChoices] = useState<number[]>([]);
  const [quizChecked, setQuizChecked] = useState(false);

  const [shortInput, setShortInput] = useState('');
  const [shortChecked, setShortChecked] = useState<'idle' | 'ok' | 'err'>('idle');

  const [flippedCards, setFlippedCards] = useState<Set<number>>(new Set());

  const [matchLeft, setMatchLeft] = useState<number | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<Record<number, number>>({});
  const [matchChecked, setMatchChecked] = useState<'idle' | 'ok' | 'err'>('idle');

  const [orderList, setOrderList] = useState<string[]>([]);
  const [orderChecked, setOrderChecked] = useState<'idle' | 'ok' | 'err'>('idle');

  const [blankInputs, setBlankInputs] = useState<string[]>([]);
  const [blankChecked, setBlankChecked] = useState<'idle' | 'ok' | 'err'>('idle');

  const [checkedItems, setCheckedItems] = useState<Set<number>>(new Set());

  // Комментарии и рейтинг
  const [comments, setComments] = useState<CourseComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [myRating, setMyRating] = useState(0);

  // Универсальный многомодульный конструктор
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [bTitle, setBTitle] = useState('');
  const [bDesc, setBDesc] = useState('');
  const [bCategory, setBCategory] = useState(COURSE_CATEGORIES[0]);
  const [bKeywords, setBKeywords] = useState('');
  const [bLevel, setBLevel] = useState<'Базовый' | 'Средний' | 'Продвинутый'>('Базовый');
  const [bAccent, setBAccent] = useState(ACCENTS[0]);
  const [bModules, setBModules] = useState<CustomCourseModule[]>([
    {
      id: 'mod_init_1',
      title: 'Модуль 1. Введение',
      goal: 'Познакомиться с базовыми понятиями программы',
      steps: [createEmptyStep('theory'), createEmptyStep('flashcards')],
    },
  ]);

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
    void fetch('/api/courses/demand-map?days=90')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ServerDemandPayload | null) => {
        if (active && data) setServerDemand(data);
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
      m.steps.map((s) => ({ ...s, moduleTitle: m.title, moduleGoal: m.goal })),
    );
  }, [activeCourse]);

  const activeStep = flatSteps.find((s) => s.id === activeStepId) ?? flatSteps[0] ?? null;

  // Перемешанный правый столбец для matching
  const shuffledRightIndices = useMemo(() => {
    if (!activeStep || activeStep.type !== 'matching' || !activeStep.pairs) return [];
    const indices = activeStep.pairs.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = (i * 7 + activeStep.id.length) % (i + 1);
      const t = indices[i];
      indices[i] = indices[j];
      indices[j] = t;
    }
    if (indices.length > 1 && indices.every((v, i) => v === i)) {
      return [...indices.slice(1), indices[0]];
    }
    return indices;
  }, [activeStep]);

  // Разбор шаблона для fill_blank
  const blankParts = useMemo(() => {
    if (!activeStep || activeStep.type !== 'fill_blank') return { chunks: [] as string[], answers: [] as string[] };
    const tpl = activeStep.blankTemplate ?? activeStep.body;
    const answers: string[] = [];
    const chunks: string[] = [];
    let last = 0;
    const rx = /\{\{([^}]+)\}\}/g;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(tpl)) !== null) {
      chunks.push(tpl.slice(last, m.index));
      answers.push(m[1].trim());
      last = m.index + m[0].length;
    }
    chunks.push(tpl.slice(last));
    return { chunks, answers };
  }, [activeStep]);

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
    setQuizMultiChoices([]);
    setQuizChecked(false);
    setShortInput('');
    setShortChecked('idle');
    setFlippedCards(new Set());
    setMatchLeft(null);
    setMatchedPairs({});
    setMatchChecked('idle');
    if (step.type === 'ordering' && step.orderedItems) {
      const items = [...step.orderedItems];
      // Детерминированное перемешивание, чтобы не совпадало сразу с ответом
      if (items.length > 1) {
        const rotated = [...items.slice(1), items[0]];
        setOrderList(rotated.reverse());
      } else {
        setOrderList(items);
      }
    } else {
      setOrderList([]);
    }
    setOrderChecked('idle');
    setBlankInputs([]);
    setBlankChecked('idle');
    setCheckedItems(new Set());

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
    let res: SandboxRunResult;
    try { res = await runSandboxCode(
      activeStep.lang ?? 'javascript', editorCode, activeStep.expectedOutput,
      { sqlSolution: activeStep.sqlSolution },
    ); } catch { res = { ok: false, stdout: '', stderr: 'Среда выполнения недоступна. Повторите попытку.', exitCode: 1, durationMs: 0, engine: 'Среда недоступна' }; }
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
      // local fallback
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
      if (resp.ok) onToast(`Оценка ${stars}/5 сохранена`);
      else onToast(`Оценка ${stars}/5 учтена локально`);
    } catch {
      onToast(`Оценка ${stars}/5 учтена локально`);
    }
  }

  function moveModule(idx: number, dir: -1 | 1) {
    setBModules((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = tmp;
      return copy;
    });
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

  function duplicateStep(modIdx: number, stepIdx: number) {
    setBModules((prev) =>
      prev.map((m, i) => {
        if (i !== modIdx) return m;
        const src = m.steps[stepIdx];
        const clone: CustomCourseStep = {
          ...JSON.parse(JSON.stringify(src)) as CustomCourseStep,
          id: `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: `${src.title} (копия)`,
        };
        const nextSteps = [...m.steps];
        nextSteps.splice(stepIdx + 1, 0, clone);
        return { ...m, steps: nextSteps };
      }),
    );
  }

  function patchStep(modIdx: number, stepIdx: number, patch: Partial<CustomCourseStep>) {
    setBModules((prev) =>
      prev.map((m, i) =>
        i === modIdx
          ? { ...m, steps: m.steps.map((st, si) => (si === stepIdx ? { ...st, ...patch } : st)) }
          : m,
      ),
    );
  }

  async function handleSaveCourse() {
    if (bTitle.trim().length < 3) {
      onToast('Укажите название программы (минимум 3 символа).');
      return;
    }
    if (bModules.reduce((s, m) => s + m.steps.length, 0) === 0) {
      onToast('Добавьте хотя бы один шаг в модуль.');
      return;
    }
    const parsedKeywords = Array.from(
      new Set(
        bKeywords
          .split(/[,;#]+/)
          .map((k) => k.trim().toLowerCase())
          .filter((k) => k.length >= 2),
      ),
    ).slice(0, 16);

    const course: CustomCourse = {
      id: editingCourseId ?? `user_cc_${Date.now()}`,
      title: bTitle.trim(),
      author: username || 'Автор',
      description: bDesc.trim() || 'Авторская образовательная программа на Spriq.',
      category: bCategory,
      keywords:
        parsedKeywords.length > 0
          ? parsedKeywords
          : (CATEGORY_SUGGESTED_KEYWORDS[bCategory] ?? []).slice(0, 5),
      level: bLevel,
      accent: bAccent,
      isUserCreated: true,
      learnersCount: 1,
      updatedAt: new Date().toISOString().slice(0, 10),
      modules: bModules,
    };
    upsertUserCourse(course);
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
    setBKeywords('');
    setTab('my');
  }

  function startEditCourse(course: CustomCourse) {
    setEditingCourseId(course.id);
    setBTitle(course.title);
    setBDesc(course.description);
    setBCategory(course.category);
    setBKeywords((course.keywords ?? []).join(', '));
    setBLevel(course.level);
    setBAccent(course.accent);
    setBModules(JSON.parse(JSON.stringify(course.modules)) as CustomCourseModule[]);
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

  const availableCats = useMemo(
    () => ['Все', ...Array.from(new Set(courses.map((c) => c.category)))],
    [courses],
  );

  const popularKeywords = useMemo(() => collectAllPopularKeywords(), []);

  function resetAllFilters() {
    setSearch('');
    setCatFilter('Все');
    setSelectedSubId(null);
    setSelectedKeyword(null);
    setLevelFilter('ALL');
    setStepTypeFilter('ALL');
  }

  function handleSelectSubDomain(category: string, sub: CloudSubDomain | null) {
    if (!sub) {
      setCatFilter('Все');
      setSelectedSubId(null);
      setSelectedKeyword(null);
      return;
    }
    setCatFilter(category);
    setSelectedSubId(sub.id);
    const catCourses = courses.filter((c) => c.category === category);
    const hitKw = sub.keywords.find((kw) =>
      catCourses.some(
        (c) =>
          (c.keywords ?? []).some((ck) => ck.toLowerCase().includes(kw.toLowerCase())) ||
          c.title.toLowerCase().includes(kw.toLowerCase()) ||
          c.description.toLowerCase().includes(kw.toLowerCase()),
      ),
    );
    setSelectedKeyword(hitKw ?? null);
  }

  function handleSelectKeyword(keyword: string | null, category?: string) {
    setSelectedSubId(null);
    if (!keyword) {
      setSelectedKeyword(null);
      if (category && catFilter === category) setCatFilter('Все');
      return;
    }
    if (category) setCatFilter(category);
    setSelectedKeyword(keyword);
  }

  const filteredCatalog = useMemo(() => {
    let base =
      tab === 'favorites'
        ? courses.filter((c) => favoriteIds.includes(c.id))
        : tab === 'my'
          ? courses.filter((c) => c.isUserCreated)
          : courses;
    if (catFilter !== 'Все') base = base.filter((c) => c.category === catFilter);
    if (levelFilter !== 'ALL') base = base.filter((c) => c.level === levelFilter);
    if (stepTypeFilter !== 'ALL') {
      base = base.filter((c) =>
        c.modules.some((m) => m.steps.some((st) => st.type === stepTypeFilter)),
      );
    }
    if (selectedKeyword) {
      const kwLow = selectedKeyword.toLowerCase();
      base = base.filter(
        (c) =>
          (c.keywords ?? []).some((k) => k.toLowerCase().includes(kwLow)) ||
          c.title.toLowerCase().includes(kwLow) ||
          c.description.toLowerCase().includes(kwLow) ||
          c.category.toLowerCase().includes(kwLow),
      );
    }
    if (!search.trim()) return base;
    const q = search.trim().toLowerCase();
    return base.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.author.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.keywords ?? []).some((k) => k.toLowerCase().includes(q)),
    );
  }, [courses, favoriteIds, search, tab, catFilter, levelFilter, stepTypeFilter, selectedKeyword]);

  // Плеер открытой программы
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
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }} title="Оценить программу">
              {[1, 2, 3, 4, 5].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => void handleRate(st)}
                  style={{ background: 'none', border: 'none', padding: 2, cursor: 'pointer' }}
                >
                  <Star size={15} color={st <= myRating ? '#f59e0b' : 'var(--text-muted)'} fill={st <= myRating ? '#f59e0b' : 'none'} />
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

        {/* Лента шагов с описанием выбранного курса и каймой прогресса */}
        {(() => {
          const coursePct = total > 0 ? Math.round((doneInCourse / total) * 100) : 0;
          return (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div
                aria-label={`Прогресс: ${coursePct}%`}
                style={{ height: 4, width: '100%', background: '#8b95a5' }}
              >
                {coursePct > 0 && (
                  <div style={{ height: '100%', width: `${coursePct}%`, background: activeCourse.accent, transition: 'width 260ms ease' }} />
                )}
              </div>
              <div style={{ padding: '14px 16px' }}>
                <div style={{ marginBottom: 10 }}>
                  <strong style={{ fontSize: 17 }}>{activeCourse.title}</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    {activeStep.moduleTitle} • автор @{activeCourse.author}
                    {activeStep.moduleGoal ? ` • Цель: ${activeStep.moduleGoal}` : ''}
                  </div>
                  {activeCourse.description && (
                    <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5, margin: '8px 0 0' }}>
                      {activeCourse.description}
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {flatSteps.map((s, idx) => {
              const isCurrent = s.id === activeStep.id;
              const isDone = doneSteps.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  title={`${idx + 1}. ${s.title} (${STEP_TYPE_META[s.type].label})`}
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
                  <StepTypeIcon type={s.type} />
                  {idx + 1}
                </button>
              );
            })}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Активный шаг (поддержка всех 9 форматов) */}
        <div className="card" style={{ maxWidth: 940 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span className="badge mono">Шаг {stepIdx + 1} / {total}</span>
            <span className="badge badge-info" style={{ gap: 5 }}>
              <StepTypeIcon type={activeStep.type} /> {STEP_TYPE_META[activeStep.type].label}
            </span>
            {doneSteps.includes(activeStep.id) && (
              <span className="badge badge-success"><CheckCircle2 size={12} /> Выполнено</span>
            )}
          </div>

          <h2 style={{ fontSize: 21, fontWeight: 700, margin: '0 0 10px' }}>{activeStep.title}</h2>
          <p style={{ fontSize: 14.5, lineHeight: 1.7, color: 'var(--text-secondary)', margin: '0 0 16px', whiteSpace: 'pre-wrap' }}>
            {activeStep.body}
          </p>

          {/* 1. THEORY */}
          {activeStep.type === 'theory' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {activeStep.keyPoints && activeStep.keyPoints.length > 0 && (
                <div className="card-subtle" style={{ borderLeft: `3px solid ${activeCourse.accent}` }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: activeCourse.accent, marginBottom: 6 }}>
                    Главные тезисы
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
                    {activeStep.keyPoints.map((pt, i) => <li key={i}>{pt}</li>)}
                  </ul>
                </div>
              )}
              {activeStep.resourceUrl && (
                <a href={activeStep.resourceUrl} target="_blank" rel="noreferrer" className="badge badge-info" style={{ width: 'fit-content', textDecoration: 'none' }}>
                  Дополнительный материал
                </a>
              )}
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    markDone(activeStep.id);
                    if (stepIdx + 1 < flatSteps.length) openStep(activeCourse, flatSteps[stepIdx + 1]);
                    else onToast('Программа завершена!');
                  }}
                >
                  {stepIdx + 1 < flatSteps.length ? <>Далее <ArrowRight size={14} /></> : <>Завершить программу <CheckCircle2 size={14} /></>}
                </button>
              </div>
            </div>
          )}

          {/* 2. QUIZ (одиночный / множественный выбор) */}
          {activeStep.type === 'quiz' && activeStep.options && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeStep.multiSelect && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Можно выбрать несколько вариантов ответа.</div>
              )}
              {activeStep.options.map((opt, oi) => {
                const isMulti = Boolean(activeStep.multiSelect);
                const rightSet = new Set(isMulti ? activeStep.correctIndices ?? [activeStep.correctIndex ?? 0] : [activeStep.correctIndex ?? 0]);
                const picked = isMulti ? quizMultiChoices.includes(oi) : quizChoice === oi;
                const isRight = rightSet.has(oi);
                return (
                  <button
                    key={oi}
                    type="button"
                    onClick={() => {
                      setQuizChecked(false);
                      if (isMulti) {
                        setQuizMultiChoices((prev) => prev.includes(oi) ? prev.filter((x) => x !== oi) : [...prev, oi]);
                      } else {
                        setQuizChoice(oi);
                      }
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
                  onClick={() => {
                    setQuizChecked(true);
                    const isMulti = Boolean(activeStep.multiSelect);
                    const ok = isMulti
                      ? (() => {
                          const target = [...(activeStep.correctIndices ?? [activeStep.correctIndex ?? 0])].sort().join(',');
                          return [...quizMultiChoices].sort().join(',') === target;
                        })()
                      : quizChoice === (activeStep.correctIndex ?? 0);
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Верно!');
                    }
                  }}
                >
                  Проверить
                </button>
                {quizChecked && activeStep.explanation && (
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{activeStep.explanation}</span>
                )}
              </div>
            </div>
          )}

          {/* 3. SHORT ANSWER */}
          {activeStep.type === 'short_answer' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 460 }}>
              <input
                className="input"
                value={shortInput}
                onChange={(e) => {
                  setShortInput(e.target.value);
                  setShortChecked('idle');
                }}
                placeholder="Введите ваш ответ…"
              />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const accepted = (activeStep.acceptedAnswers ?? []).map(normText);
                    const ok = accepted.includes(normText(shortInput));
                    setShortChecked(ok ? 'ok' : 'err');
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Верный ответ!');
                    }
                  }}
                >
                  Проверить
                </button>
                {shortChecked === 'ok' && <span className="badge badge-success">Верно!</span>}
                {shortChecked === 'err' && <span className="badge badge-warning">Попробуйте ещё раз</span>}
              </div>
              {shortChecked !== 'idle' && activeStep.explanation && (
                <div className="card-subtle" style={{ fontSize: 13 }}>{activeStep.explanation}</div>
              )}
            </div>
          )}

          {/* 4. FLASHCARDS */}
          {activeStep.type === 'flashcards' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="grid-2" style={{ gap: 12 }}>
                {(activeStep.pairs ?? []).map((p, idx) => {
                  const flipped = flippedCards.has(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setFlippedCards((prev) => {
                          const next = new Set(prev);
                          if (next.has(idx)) next.delete(idx);
                          else next.add(idx);
                          return next;
                        })
                      }
                      className="card-interactive"
                      style={{
                        minHeight: 118,
                        padding: 18,
                        borderRadius: 'var(--radius-md)',
                        border: `1.5px solid ${flipped ? activeCourse.accent : 'var(--border)'}`,
                        background: flipped ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        textAlign: 'center',
                        gap: 6,
                      }}
                    >
                      <span className="mono" style={{ fontSize: 10, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                        {flipped ? 'Определение / перевод' : 'Термин (нажмите)'}
                      </span>
                      <strong style={{ fontSize: flipped ? 13.5 : 16, fontWeight: flipped ? 500 : 700, lineHeight: 1.45 }}>
                        {flipped ? p.right : p.left}
                      </strong>
                    </button>
                  );
                })}
              </div>
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    markDone(activeStep.id);
                    onToast('Карточки пройдены!');
                  }}
                >
                  Отметить карточки изученными <CheckCircle2 size={14} />
                </button>
              </div>
            </div>
          )}

          {/* 5. MATCHING */}
          {activeStep.type === 'matching' && activeStep.pairs && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="grid-2" style={{ gap: 12 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activeStep.pairs.map((p, li) => {
                    const matched = matchedPairs[li] !== undefined;
                    const isSel = matchLeft === li;
                    return (
                      <button
                        key={li}
                        type="button"
                        onClick={() => {
                          setMatchLeft(li);
                          setMatchChecked('idle');
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          cursor: 'pointer',
                          border: `1.5px solid ${isSel ? activeCourse.accent : matched ? 'var(--success-border)' : 'var(--border)'}`,
                          background: isSel ? 'var(--accent-soft)' : matched ? 'var(--success-soft)' : 'var(--surface)',
                          fontSize: 13.5,
                          fontWeight: 600,
                        }}
                      >
                        {li + 1}. {p.left} {matched ? `→ №${shuffledRightIndices.indexOf(matchedPairs[li]) + 1}` : ''}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {shuffledRightIndices.map((origIdx, dispIdx) => (
                    <button
                      key={origIdx}
                      type="button"
                      onClick={() => {
                        if (matchLeft === null) return;
                        setMatchedPairs((prev) => ({ ...prev, [matchLeft]: origIdx }));
                        setMatchLeft(null);
                        setMatchChecked('idle');
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        cursor: matchLeft !== null ? 'pointer' : 'default',
                        border: '1px solid var(--border)',
                        background: 'var(--surface-subtle)',
                        fontSize: 13,
                      }}
                    >
                      №{dispIdx + 1}: {activeStep.pairs![origIdx].right}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const ok = activeStep.pairs!.every((_, i) => matchedPairs[i] === i);
                    setMatchChecked(ok ? 'ok' : 'err');
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Все пары совпали!');
                    }
                  }}
                >
                  Проверить пары
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setMatchedPairs({}); setMatchChecked('idle'); }}>
                  Сбросить
                </button>
                {matchChecked === 'ok' && <span className="badge badge-success">Идеально!</span>}
                {matchChecked === 'err' && <span className="badge badge-warning">Есть ошибки в парах</span>}
              </div>
            </div>
          )}

          {/* 6. ORDERING */}
          {activeStep.type === 'ordering' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {orderList.map((item, idx) => (
                <div
                  key={`${item}_${idx}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${orderChecked === 'ok' ? 'var(--success-border)' : 'var(--border)'}`,
                    background: orderChecked === 'ok' ? 'var(--success-soft)' : 'var(--surface-subtle)',
                    fontSize: 14,
                  }}
                >
                  <span><strong className="mono" style={{ marginRight: 8 }}>{idx + 1}.</strong>{item}</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...orderList];
                        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                        setOrderList(copy);
                        setOrderChecked('idle');
                      }}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={idx === orderList.length - 1}
                      onClick={() => {
                        const copy = [...orderList];
                        [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                        setOrderList(copy);
                        setOrderChecked('idle');
                      }}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const target = activeStep.orderedItems ?? [];
                    const ok = orderList.length === target.length && orderList.every((v, i) => v === target[i]);
                    setOrderChecked(ok ? 'ok' : 'err');
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Верный порядок!');
                    }
                  }}
                >
                  Проверить порядок
                </button>
                {orderChecked === 'ok' && <span className="badge badge-success">Верно!</span>}
                {orderChecked === 'err' && <span className="badge badge-warning">Порядок не совпадает</span>}
              </div>
              {orderChecked !== 'idle' && activeStep.explanation && (
                <div className="card-subtle" style={{ fontSize: 13 }}>{activeStep.explanation}</div>
              )}
            </div>
          )}

          {/* 7. FILL BLANK */}
          {activeStep.type === 'fill_blank' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ fontSize: 16, lineHeight: 2.2, padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
                {blankParts.chunks.map((chunk, i) => (
                  <span key={i}>
                    {chunk}
                    {i < blankParts.answers.length && (
                      <input
                        className="input mono"
                        style={{
                          display: 'inline-block',
                          width: Math.max(82, blankParts.answers[i].length * 13 + 20),
                          margin: '0 4px',
                          padding: '3px 8px',
                          fontSize: 14,
                          borderColor:
                            blankChecked === 'ok'
                              ? 'var(--success)'
                              : blankChecked === 'err' && normText(blankInputs[i] ?? '') !== normText(blankParts.answers[i])
                                ? 'var(--danger)'
                                : undefined,
                        }}
                        value={blankInputs[i] ?? ''}
                        onChange={(e) => {
                          const next = [...blankInputs];
                          next[i] = e.target.value;
                          setBlankInputs(next);
                          setBlankChecked('idle');
                        }}
                        placeholder="…"
                      />
                    )}
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const ok = blankParts.answers.every((ans, i) => normText(blankInputs[i] ?? '') === normText(ans));
                    setBlankChecked(ok ? 'ok' : 'err');
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Все пропуски заполнены верно!');
                    }
                  }}
                >
                  Проверить
                </button>
                {blankChecked === 'ok' && <span className="badge badge-success">Отлично!</span>}
                {blankChecked === 'err' && <span className="badge badge-warning">Проверьте выделенные поля</span>}
              </div>
            </div>
          )}

          {/* 8. CHECKLIST */}
          {activeStep.type === 'checklist' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(activeStep.checklistItems ?? []).map((item, idx) => {
                const checked = checkedItems.has(idx);
                return (
                  <label
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${checked ? 'var(--success-border)' : 'var(--border)'}`,
                      background: checked ? 'var(--success-soft)' : 'var(--surface-subtle)',
                      cursor: 'pointer',
                      fontSize: 14,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCheckedItems((prev) => {
                          const next = new Set(prev);
                          if (next.has(idx)) next.delete(idx);
                          else next.add(idx);
                          return next;
                        })
                      }
                    />
                    <span style={{ textDecoration: checked ? 'line-through' : 'none', opacity: checked ? 0.8 : 1 }}>
                      {item}
                    </span>
                  </label>
                );
              })}
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={checkedItems.size < (activeStep.checklistItems?.length ?? 0)}
                  onClick={() => {
                    markDone(activeStep.id);
                    onToast('Практический чек-лист завершён!');
                  }}
                >
                  Завершить практику ({checkedItems.size}/{activeStep.checklistItems?.length ?? 0})
                </button>
              </div>
            </div>
          )}

          {/* 9. CODE */}
          {activeStep.type === 'code' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid #2a2f38', background: '#111315' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', background: '#1a1d23', borderBottom: '1px solid #2a2f38', color: '#e5e7eb' }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                    main.{activeStep.lang === 'python' ? 'py' : activeStep.lang === 'sql' ? 'sql' : 'js'} • Ctrl+Enter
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
                    : [`$ run main.${activeStep.lang === 'python' ? 'py' : activeStep.lang === 'sql' ? 'sql' : 'js'}`, runResult.stdout || '', runResult.stderr ? `[stderr] ${runResult.stderr}` : ''].filter(Boolean).join('\n')}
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

        {/* Комментарии */}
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
              placeholder="Поделитесь мыслью, вопросом или примером…"
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleAddComment()}>
              Отправить
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {comments.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Пока комментариев нет.</div>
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

  const activeFilterCount =
    (catFilter !== 'Все' ? 1 : 0) +
    (levelFilter !== 'ALL' ? 1 : 0) +
    (stepTypeFilter !== 'ALL' ? 1 : 0) +
    (selectedKeyword || selectedSubId ? 1 : 0);

  return (
    <div>
      <div className="courses-header">
        <div className="courses-header-top">
          <h1 className="page-title" style={{ margin: 0 }}>
            <span className="courses-title-full">Пользовательские программы</span>
            <span className="courses-title-compact">Программы</span>
          </h1>
          <div className="segmented courses-tabs" role="tablist" aria-label="Разделы программ">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'all'}
              className={`segmented-btn ${tab === 'all' ? 'active' : ''}`}
              onClick={() => setTab('all')}
            >
              Все курсы
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'favorites'}
              className={`segmented-btn ${tab === 'favorites' ? 'active' : ''}`}
              onClick={() => setTab('favorites')}
            >
              Избранное{favoriteIds.length > 0 ? ` (${favoriteIds.length})` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'my' || tab === 'builder'}
              className={`segmented-btn ${tab === 'my' || tab === 'builder' ? 'active' : ''}`}
              onClick={() => setTab('my')}
            >
              Мои курсы
            </button>
          </div>
        </div>
        <p className="page-subtitle">
          Обучающие программы сообщества и конструктор курсов.
        </p>
      </div>

      <input ref={importRef} type="file" accept=".json" hidden onChange={handleImportJson} />

      {(tab === 'all' || tab === 'favorites' || tab === 'my') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {tab === 'all' && <CoursesBuilderDemo />}
          {/* Действия создания и импорта доступны прямо внутри вкладки «Мои курсы» */}
          {tab === 'my' && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEditingCourseId(null);
                  setBTitle('');
                  setBDesc('');
                  setBKeywords('');
                  setTab('builder');
                }}
              >
                <Plus size={14} /> Создать программу
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => importRef.current?.click()}>
                <Upload size={14} /> Импорт JSON
              </button>
            </div>
          )}

          {/* Компактная строка поиска + раскрываемые по кнопке фильтры */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                className="input"
                style={{ paddingLeft: 34 }}
                placeholder="Поиск по названию, ключевым словам или автору…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={`btn btn-sm ${showFilters || activeFilterCount > 0 ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
            >
              <SlidersHorizontal size={14} />
              Фильтры{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>

            {(activeFilterCount > 0 || search.trim()) && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetAllFilters}>
                <RotateCcw size={13} /> Сбросить
              </button>
            )}

            {tab === 'all' && (
              <button
                type="button"
                className={`btn btn-sm ${showCloudMap ? 'btn-ink' : 'btn-secondary'}`}
                onClick={() => setShowCloudMap((v) => !v)}
              >
                {showCloudMap ? 'Скрыть карту' : 'Карта направлений'}
              </button>
            )}
          </div>

          {/* Панель фильтров — скрыта по умолчанию, открывается по кнопке «Фильтры» */}
          {showFilters && (
            <div
              className="card"
              style={{
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  className="input"
                  style={{ width: 165 }}
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                >
                  <option value="ALL">Все уровни</option>
                  <option value="Базовый">Базовый</option>
                  <option value="Средний">Средний</option>
                  <option value="Продвинутый">Продвинутый</option>
                </select>
                <select
                  className="input"
                  style={{ width: 200 }}
                  value={stepTypeFilter}
                  onChange={(e) => setStepTypeFilter(e.target.value as CustomStepType | 'ALL')}
                >
                  <option value="ALL">Все форматы шагов</option>
                  {(Object.keys(STEP_TYPE_META) as CustomStepType[]).map((t) => (
                    <option key={t} value={t}>{STEP_TYPE_META[t].label}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {availableCats.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`btn btn-sm ${catFilter === cat ? 'btn-ink' : 'btn-secondary'}`}
                    onClick={() => {
                      setCatFilter(cat);
                      setSelectedSubId(null);
                      setSelectedKeyword(null);
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                {popularKeywords.slice(0, 10).map((kw) => {
                  const active = selectedKeyword?.toLowerCase() === kw.toLowerCase();
                  return (
                    <button
                      key={kw}
                      type="button"
                      className={`btn btn-sm ${active ? 'btn-primary' : 'btn-ghost'}`}
                      style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, border: '1px solid var(--border)' }}
                      onClick={() => handleSelectKeyword(active ? null : kw)}
                    >
                      #{kw}
                    </button>
                  );
                })}
                {selectedKeyword && !popularKeywords.slice(0, 10).some((k) => k.toLowerCase() === selectedKeyword.toLowerCase()) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999 }}
                    onClick={() => handleSelectKeyword(null)}
                  >
                    #{selectedKeyword} ×
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Интерактивная карта облаков востребованности */}
          {tab === 'all' && showCloudMap && (
            <CourseCloudMap
              courses={courses}
              matchingCourses={filteredCatalog}
              serverDemand={serverDemand}
              userRole={userRole}
              onToast={onToast}
              searchQuery={search}
              selectedCategory={catFilter}
              selectedSubId={selectedSubId}
              selectedKeyword={selectedKeyword}
              selectedLevel={levelFilter}
              selectedStepType={stepTypeFilter}
              onSelectCategory={(nextCat) => {
                setCatFilter(nextCat);
                setSelectedSubId(null);
                setSelectedKeyword(null);
              }}
              onSelectSubDomain={handleSelectSubDomain}
              onSelectKeyword={handleSelectKeyword}
              onResetFilters={resetAllFilters}
              resetSignal={resetSignal}
            />
          )}

          {filteredCatalog.length === 0 ? (
            <div className="card" style={{ padding: '28px 20px', textAlign: 'center', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 14 }}>
                {tab === 'favorites'
                  ? 'Пока нет избранных программ. Нажмите ☆ на карточке курса, чтобы сохранить его сюда.'
                  : tab === 'my'
                    ? 'Вы ещё не создали ни одной собственной программы.'
                    : 'По заданным фильтрам программы не найдены.'}
              </div>
              {tab === 'my' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setEditingCourseId(null);
                    setBTitle('');
                    setBDesc('');
                    setBKeywords('');
                    setTab('builder');
                  }}
                >
                  <Plus size={14} /> Создать первую программу
                </button>
              )}
            </div>
          ) : (
            <div className="grid-3" style={{ gap: 14 }}>
              {filteredCatalog.map((course) => {
                const totalSteps = countCourseSteps(course);
                const done = course.modules.flatMap((m) => m.steps).filter((s) => doneSteps.includes(s.id)).length;
                const progressPct = totalSteps > 0 ? Math.round((done / totalSteps) * 100) : 0;
                const isFav = favoriteIds.includes(course.id);

                return (
                  <div
                    key={course.id}
                    className="card"
                    role="button"
                    tabIndex={0}
                    onClick={() => openCourse(course)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openCourse(course);
                      }
                    }}
                    style={{
                      padding: 0,
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      cursor: 'pointer',
                    }}
                  >
                    {/* Верхняя кайма прогресса: чисто серая при 0%, заполняется цветом курса по мере прохождения */}
                    <div
                      title={progressPct > 0 ? `Пройдено: ${progressPct}%` : 'Курс ещё не начат (0%)'}
                      style={{ height: 4, width: '100%', background: '#8b95a5', flexShrink: 0 }}
                    >
                      {progressPct > 0 && (
                        <div
                          style={{
                            height: '100%',
                            width: `${progressPct}%`,
                            background: course.accent,
                            transition: 'width 260ms ease',
                          }}
                        />
                      )}
                    </div>

                    <div style={{ padding: '14px 16px 15px', display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{course.title}</div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: 4, flexShrink: 0, color: isFav ? '#f59e0b' : 'var(--text-muted)' }}
                          title={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
                          aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setFavoriteIds(toggleFavoriteCourse(course.id));
                          }}
                        >
                          <Star size={16} fill={isFav ? '#f59e0b' : 'none'} />
                        </button>
                      </div>

                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        @{course.author}
                      </div>

                      {(course.keywords ?? []).length > 0 && (
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 'auto', paddingTop: 2 }}>
                          {(course.keywords ?? []).slice(0, 5).map((kw) => {
                            const kwActive = selectedKeyword?.toLowerCase() === kw.toLowerCase();
                            return (
                              <button
                                key={kw}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectKeyword(kwActive ? null : kw);
                                }}
                                style={{
                                  fontSize: 10.5,
                                  padding: '1px 7px',
                                  borderRadius: 999,
                                  border: `1px solid ${kwActive ? 'var(--accent)' : 'var(--border)'}`,
                                  background: kwActive ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                                  color: kwActive ? 'var(--accent)' : 'var(--text-secondary)',
                                  cursor: 'pointer',
                                }}
                              >
                                #{kw}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {course.isUserCreated && (
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', paddingTop: 4 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditCourse(course);
                            }}
                          >
                            Изм.
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--danger)', padding: '4px 6px' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteUserCourse(course.id);
                              void fetch(`/api/courses/${encodeURIComponent(course.id)}`, { method: 'DELETE', credentials: 'include' }).catch(() => {});
                              setCourses(getAllCustomCourses());
                              onToast('Программа удалена');
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Универсальный многомодульный конструктор (9 форматов шагов) */}
      {tab === 'builder' && (
        <div className="card" style={{ maxWidth: 940, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab('my')}>
                <ArrowLeft size={13} /> К моим курсам
              </button>
              <h2 className="section-title" style={{ margin: 0 }}>
                {editingCourseId ? 'Редактирование программы' : 'Конструктор обучающей программы'}
              </h2>
            </div>
            {editingCourseId && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingCourseId(null)}>
                Создать как новую
              </button>
            )}
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Название программы
              <input className="input" style={{ marginTop: 4 }} value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Например: Основы анатомии, История кино или Испанский A1" />
            </label>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Предмет / направление
              <select className="input" style={{ marginTop: 4 }} value={bCategory} onChange={(e) => setBCategory(e.target.value)}>
                {COURSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>

          <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Описание программы
            <textarea className="textarea" style={{ marginTop: 4, minHeight: 70 }} value={bDesc} onChange={(e) => setBDesc(e.target.value)} placeholder="Для кого эта программа и к какому результату она ведёт?" />
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Ключевые слова для поиска (через запятую)
              <input
                className="input"
                style={{ marginTop: 4 }}
                value={bKeywords}
                onChange={(e) => setBKeywords(e.target.value)}
                placeholder="Например: python, fastapi, api, тесты"
              />
            </label>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Подсказки:</span>
              {(CATEGORY_SUGGESTED_KEYWORDS[bCategory] ?? []).map((kw) => (
                <button
                  key={kw}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: 10.5, padding: '2px 7px', borderRadius: 999, border: '1px solid var(--border)' }}
                  onClick={() =>
                    setBKeywords((prev) => {
                      const list = prev
                        .split(/[,;#]+/)
                        .map((x) => x.trim().toLowerCase())
                        .filter(Boolean);
                      if (list.includes(kw)) return prev;
                      return [...list, kw].join(', ');
                    })
                  }
                >
                  + {kw}
                </button>
              ))}
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12, alignItems: 'end' }}>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Уровень
              <select className="input" style={{ marginTop: 4 }} value={bLevel} onChange={(e) => setBLevel(e.target.value as 'Базовый' | 'Средний' | 'Продвинутый')}>
                <option value="Базовый">Базовый</option>
                <option value="Средний">Средний</option>
                <option value="Продвинутый">Продвинутый</option>
              </select>
            </label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Цвет:</span>
              {ACCENTS.map((c) => (
                <button key={c} type="button" onClick={() => setBAccent(c)} style={{ width: 24, height: 24, borderRadius: '50%', background: c, border: bAccent === c ? '3px solid var(--text)' : '2px solid transparent', cursor: 'pointer' }} />
              ))}
            </div>
          </div>

          {bModules.map((mod, mIdx) => (
            <div key={mod.id} className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderLeft: `4px solid ${bAccent}` }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  className="input"
                  value={mod.title}
                  onChange={(e) => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, title: e.target.value } : m)))}
                  style={{ fontWeight: 700, flex: 1, minWidth: 200 }}
                  placeholder="Название модуля"
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveModule(mIdx, -1)} disabled={mIdx === 0}><ArrowUp size={14} /></button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveModule(mIdx, 1)} disabled={mIdx === bModules.length - 1}><ArrowDown size={14} /></button>
                {bModules.length > 1 && (
                  <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setBModules((prev) => prev.filter((_, i) => i !== mIdx))}>
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              <input
                className="input"
                value={mod.goal ?? ''}
                onChange={(e) => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, goal: e.target.value } : m)))}
                placeholder="Цель модуля (необязательно)"
                style={{ fontSize: 12.5 }}
              />

              {mod.steps.map((s, sIdx) => (
                <div key={s.id} style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="badge mono" style={{ gap: 5 }}>
                      <StepTypeIcon type={s.type} /> Шаг {sIdx + 1} • {STEP_TYPE_META[s.type].label}
                    </span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="btn btn-ghost btn-sm" title="Дублировать" onClick={() => duplicateStep(mIdx, sIdx)}><Copy size={13} /></button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveStep(mIdx, sIdx, -1)} disabled={sIdx === 0}><ArrowUp size={13} /></button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveStep(mIdx, sIdx, 1)} disabled={sIdx === mod.steps.length - 1}><ArrowDown size={13} /></button>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, steps: m.steps.filter((_, si) => si !== sIdx) } : m)))}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <input className="input" value={s.title} onChange={(e) => patchStep(mIdx, sIdx, { title: e.target.value })} placeholder="Название шага" />
                  <textarea className="textarea" style={{ minHeight: 54 }} value={s.body} onChange={(e) => patchStep(mIdx, sIdx, { body: e.target.value })} placeholder="Текст / условие" />

                  {s.type === 'theory' && (
                    <textarea
                      className="textarea"
                      style={{ minHeight: 54, fontSize: 12.5 }}
                      value={(s.keyPoints ?? []).join('\n')}
                      onChange={(e) => patchStep(mIdx, sIdx, { keyPoints: e.target.value.split('\n').filter((x) => x.trim().length > 0) })}
                      placeholder="Ключевые тезисы (по одному на строку)"
                    />
                  )}

                  {s.type === 'quiz' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(s.multiSelect)}
                          onChange={(e) => patchStep(mIdx, sIdx, { multiSelect: e.target.checked })}
                        />
                        Несколько правильных ответов
                      </label>
                      {(s.options ?? []).map((opt, oi) => (
                        <div key={oi} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <input
                            type={s.multiSelect ? 'checkbox' : 'radio'}
                            checked={s.multiSelect ? (s.correctIndices ?? []).includes(oi) : (s.correctIndex ?? 0) === oi}
                            onChange={() => {
                              if (s.multiSelect) {
                                const cur = s.correctIndices ?? [];
                                patchStep(mIdx, sIdx, { correctIndices: cur.includes(oi) ? cur.filter((x) => x !== oi) : [...cur, oi] });
                              } else {
                                patchStep(mIdx, sIdx, { correctIndex: oi });
                              }
                            }}
                          />
                          <input
                            className="input"
                            value={opt}
                            onChange={(e) => {
                              const nextOpts = [...(s.options ?? [])];
                              nextOpts[oi] = e.target.value;
                              patchStep(mIdx, sIdx, { options: nextOpts });
                            }}
                          />
                        </div>
                      ))}
                      <button type="button" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }} onClick={() => patchStep(mIdx, sIdx, { options: [...(s.options ?? []), 'Новый вариант'] })}>
                        <Plus size={12} /> Вариант ответа
                      </button>
                    </div>
                  )}

                  {s.type === 'short_answer' && (
                    <input
                      className="input"
                      value={(s.acceptedAnswers ?? []).join(', ')}
                      onChange={(e) => patchStep(mIdx, sIdx, { acceptedAnswers: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
                      placeholder="Верные ответы через запятую (например: 1961, тысяча девятьсот шестьдесят первый)"
                    />
                  )}

                  {(s.type === 'flashcards' || s.type === 'matching') && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {(s.pairs ?? []).map((p: PairItem, pi) => (
                        <div key={pi} className="grid-2" style={{ gap: 6 }}>
                          <input className="input" value={p.left} placeholder="Левая сторона / термин" onChange={(e) => {
                            const next = [...(s.pairs ?? [])];
                            next[pi] = { ...p, left: e.target.value };
                            patchStep(mIdx, sIdx, { pairs: next });
                          }} />
                          <input className="input" value={p.right} placeholder="Правая сторона / определение" onChange={(e) => {
                            const next = [...(s.pairs ?? [])];
                            next[pi] = { ...p, right: e.target.value };
                            patchStep(mIdx, sIdx, { pairs: next });
                          }} />
                        </div>
                      ))}
                      <button type="button" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }} onClick={() => patchStep(mIdx, sIdx, { pairs: [...(s.pairs ?? []), { left: '', right: '' }] })}>
                        <Plus size={12} /> Добавить пару
                      </button>
                    </div>
                  )}

                  {s.type === 'ordering' && (
                    <textarea
                      className="textarea"
                      style={{ minHeight: 68, fontSize: 12.5 }}
                      value={(s.orderedItems ?? []).join('\n')}
                      onChange={(e) => patchStep(mIdx, sIdx, { orderedItems: e.target.value.split('\n').filter((x) => x.trim().length > 0) })}
                      placeholder="Элементы в ПРАВИЛЬНОМ порядке (по одному на строку)"
                    />
                  )}

                  {s.type === 'fill_blank' && (
                    <textarea
                      className="textarea"
                      style={{ minHeight: 64, fontSize: 13 }}
                      value={s.blankTemplate ?? ''}
                      onChange={(e) => patchStep(mIdx, sIdx, { blankTemplate: e.target.value })}
                      placeholder="Используйте двойные скобки: Столица Италии — {{Рим}}."
                    />
                  )}

                  {s.type === 'checklist' && (
                    <textarea
                      className="textarea"
                      style={{ minHeight: 68, fontSize: 12.5 }}
                      value={(s.checklistItems ?? []).join('\n')}
                      onChange={(e) => patchStep(mIdx, sIdx, { checklistItems: e.target.value.split('\n').filter((x) => x.trim().length > 0) })}
                      placeholder="Пункты практического задания (по одному на строку)"
                    />
                  )}

                  {s.type === 'code' && (
                    <div className="grid-2" style={{ gap: 8 }}>
                      <select className="input" value={s.lang ?? 'javascript'} onChange={(e) => patchStep(mIdx, sIdx, { lang: e.target.value as SandboxLang })}>
                        <option value="javascript">JavaScript (Web Worker)</option>
                        <option value="sql">SQL (SQLite WASM)</option>
                        <option value="python">Python (Backend / Preview)</option>
                      </select>
                      <input className="input mono" placeholder="Ожидаемый вывод stdout" value={s.expectedOutput ?? ''} onChange={(e) => patchStep(mIdx, sIdx, { expectedOutput: e.target.value })} />
                    </div>
                  )}
                </div>
              ))}

              {/* Палитра из 9 типов шагов */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 4 }}>
                {(Object.keys(STEP_TYPE_META) as CustomStepType[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    title={STEP_TYPE_META[st].desc}
                    onClick={() => setBModules((prev) => prev.map((m, i) => (i === mIdx ? { ...m, steps: [...m.steps, createEmptyStep(st)] } : m)))}
                  >
                    <StepTypeIcon type={st} /> + {STEP_TYPE_META[st].label}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setBModules((prev) => [
                  ...prev,
                  { id: `mod_${Date.now()}`, title: `Модуль ${prev.length + 1}`, goal: '', steps: [] },
                ])
              }
            >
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
