import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  LockKeyhole,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Code2,
  Download,
  HelpCircle,
  Layers,
  Lightbulb,
  Link2,
  ListOrdered,
  Loader2,
  MessageSquare,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Terminal,
  Type,
  XCircle,
} from 'lucide-react';
import { CodeEditor } from '../components/CodeEditor';
import { useCourseStudio } from '../components/course-studio-shell/useCourseStudio';
import { CourseStudioShell } from '../components/course-studio-shell/CourseStudioShell';
import { feedbackTarget } from '../services/learningFeedback';
import { TeacherDesk } from '../components/teacher/TeacherDesk';
import { useCourseSignals } from '../components/teacher/CourseAnalytics';
import { RichCourseStep } from '../components/course-player/RichCourseStep';
import { isRichCourseStep } from '../services/coursePlayer';
import { fetchCourses } from '../services/customCoursesApi';
import { exportCourseJson, isCourseUrl } from '../services/courseBuilder';
import { getAuthHeaders, observeAuthSessionResponse, type AuthUser } from '../services/authApi';
import { linkedCourseId, copyCourseLink } from '../services/courseLinks';
import { enforceCourseStdout } from '../services/courseCodeCheck';
import { CourseCloudMap, type ServerDemandPayload } from '../components/CourseCloudMap';
import '../components/courses/courseExperience.css';
import {
  countCourseSteps,
  STARTER_CUSTOM_COURSES,
  courseCompletionKey,
  isBuiltInCourseId,
  getDoneCustomStepIds,
  getEnrolledCourseIds,
  getFavoriteCourseIds,
  markCustomStepDone,
  STEP_TYPE_META,
  toggleEnrollCourse,
  toggleFavoriteCourse,
  type CustomCourse,
  type CustomCourseStep,
  type CustomStepType,
} from '../data/customCoursesCatalog';
import {
  collectAllPopularKeywords,
  type CloudSubDomain,
} from '../data/programKeywords';
import { runSandboxCode, type SandboxRunResult } from '../services/codeSandbox';
import { saveLastLearningSpot, type LastLearningSpot } from '../services/resumeTracker';

interface CustomCoursesPageProps {
  username: string;
  userRole?: string;
  authUser?: AuthUser | null;
  solvedStepIds?: string[];
  onOpenAuth?: () => void;
  onStepSolved: (stepId: string) => void;
  onToast: (message: string) => void;
  resetSignal?: number;
  resume?: LastLearningSpot['course'];
  onConsumeResume?: () => void;
  recommendation?: { courseId?: string; query?: string };
  onConsumeRecommendation?: () => void;
}

interface CourseComment {
  id: number | string;
  author: string;
  text: string;
  createdAt: string;
}

type CoursesTab = 'all' | 'favorites' | 'learning' | 'my';
const noteKey=(scope:string)=>'spriq_course_notes_v2_'+scope;
type LocalNotes=Record<string,CourseComment[]>;
function readNotes(scope:string):LocalNotes {
  const saved=JSON.parse(localStorage.getItem(noteKey(scope))??'{}');
  return saved && typeof saved==='object' && !Array.isArray(saved) ? saved : {};
}
function notesFor(scope:string,id:string):CourseComment[]{
  try {
    const notes=readNotes(scope)[id];
    return Array.isArray(notes)?notes.filter(n=>n&&typeof n.text==='string'&&typeof n.author==='string'&&typeof n.createdAt==='string'):[];
  } catch{return [];}
}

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

export function CustomCoursesPage({
  username,
  userRole = 'user',
  authUser = null,
  solvedStepIds = [],
  onOpenAuth,
  onStepSolved,
  onToast,
  resume,onConsumeResume,recommendation,onConsumeRecommendation,
  resetSignal = 0,
}: CustomCoursesPageProps) {
  const learnerScope=authUser?'account:'+authUser.id:'guest';
  const consumedResume=useRef<LastLearningSpot['course']>(undefined);
  const stepEpoch=useRef(0);
  const importRef = useRef<HTMLInputElement | null>(null);
  const [courses, setCourses] = useState<CustomCourse[]>(() => STARTER_CUSTOM_COURSES);
  const publicRequest = useRef(0);
  const [catalogOnline,setCatalogOnline] = useState(false);
  const [catalogLoaded,setCatalogLoaded] = useState(false);
  const [deepLinkId,setDeepLinkId]=useState(()=>linkedCourseId(window.location.hash));
  async function refreshPublic() {
    const request=++publicRequest.current;
    try {
      const available=await fetchCourses('public');
      if(request!==publicRequest.current)return;
      const server=[...new Map(available.filter(c=>c.status==='published'&&c.visibility==='public'&&!isBuiltInCourseId(c.id)).map(c=>[c.id,c])).values()];
      setCourses([...server,...STARTER_CUSTOM_COURSES]);
      setCatalogOnline(true);
    } catch { if(request===publicRequest.current)setCatalogOnline(false); }
    finally{if(request===publicRequest.current)setCatalogLoaded(true);}
  }
  const studio=useCourseStudio({authUser,username,onToast,onPublicChanged:()=>{void refreshPublic();}});
  const [enrolledIds, setEnrolledIds] = useState<string[]>(() => getEnrolledCourseIds(learnerScope));
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteCourseIds(learnerScope));
  const [guestDone, setGuestDone] = useState<string[]>(() => getDoneCustomStepIds());
  const [previewCourse,setPreviewCourse] = useState<CustomCourse|null>(null);
  const [privateCourse,setPrivateCourse] = useState<CustomCourse|null>(null);
  const [previewDone,setPreviewDone] = useState<string[]>([]);
  const isPreview=Boolean(previewCourse);
  const restrictedPlay=Boolean(previewCourse||privateCourse);
  const doneSteps=authUser?solvedStepIds:guestDone;
  const completedFor=(course:CustomCourse,stepId:string,privateStudy=false)=>doneSteps.includes(courseCompletionKey(course,stepId,privateStudy));
  const runEpoch=useRef(0);
  const activeCodeRun=useRef<AbortController|null>(null);
  const [tab, setTab] = useState<CoursesTab>(()=>window.location.hash.includes('?desk=1')?'learning':'all');
  const [invitation,setInvitation]=useState(()=>feedbackTarget(window.location.hash));
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Все');
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [selectedKeyword, setSelectedKeyword] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [stepTypeFilter, setStepTypeFilter] = useState<CustomStepType | 'ALL'>('ALL');
  const [showCloudMap, setShowCloudMap] = useState(true);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [serverDemand, setServerDemand] = useState<ServerDemandPayload | null>(null);

  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);

  useEffect(() => {
    if (!resetSignal) return;
    setTab('all');
    setActiveCourseId(null);
    setActiveStepId(null);
    setPreviewCourse(null);setPrivateCourse(null);cancelCodeRun();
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
  const [commentPending,setCommentPending]=useState(false);
  const [myRating, setMyRating] = useState(0);

  useEffect(() => {
    let active = true;
    void refreshPublic();
    void fetch('/api/courses/demand-map?days=90')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ServerDemandPayload | null) => {
        if (active && data && data.demandByCategory && data.coursesByCategory && data.demandByKeyword) setServerDemand(data);
      })
      .catch(() => {});
    return () => {
      active = false;
      ++publicRequest.current;
      ++runEpoch.current;
      activeCodeRun.current?.abort();activeCodeRun.current=null;
    };
  // Account changes remount this page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCourse = useMemo(
    () => previewCourse ?? privateCourse ?? (activeCourseId ? courses.find((c) => c.id === activeCourseId) ?? null : null),
    [courses, activeCourseId, previewCourse, privateCourse],
  );

  const flatSteps = useMemo(() => {
    if (!activeCourse) return [];
    return activeCourse.modules.flatMap((m) =>
      m.steps.map((s) => ({ ...s, moduleTitle: m.title, moduleGoal: m.goal })),
    );
  }, [activeCourse]);

  const activeStep = flatSteps.find((s) => s.id === activeStepId) ?? flatSteps[0] ?? null;
  const activeDone=(stepId:string)=>isPreview?previewDone.includes(stepId):Boolean(activeCourse&&completedFor(activeCourse,stepId,Boolean(privateCourse)));
  const signals=useCourseSignals(!restrictedPlay&&activeCourse?.isServerBacked&&activeCourse.visibility==='public'&&activeCourse.authorUserId!==authUser?.id?activeCourse.id:undefined,activeCourse?.publishedRevision??undefined,activeStep?.id,authUser?.id,!!activeStep&&activeDone(activeStep.id));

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
    if (!activeCourse || !activeStep || restrictedPlay) {
      setComments([]);
      return;
    }
    let active = true;
    const localKey = `${activeCourse.id}::${activeStep.id}`;
    setComments(notesFor(learnerScope,localKey));
    if(activeCourse.isServerBacked){
      void fetch(`/api/courses/${encodeURIComponent(activeCourse.id)}/comments?stepId=${encodeURIComponent(activeStep.id)}`,{credentials:"include",headers:getAuthHeaders(),cache:"no-store"})
        .then(async r=>{await observeAuthSessionResponse(r);return r.ok?r.json():null;})
        .then((data:{comments?:CourseComment[]}|null)=>{
          if(active && Array.isArray(data?.comments))setComments(current=>{
            // A POST or a local note may have completed while this request was in flight.
            const known=new Set(current.map(c=>c.id));
            return [...current,...data!.comments!.filter(c=>!known.has(c.id))];
          });
        }).catch(()=>{});
    }
    return ()=>{active=false;};
  }, [activeCourse, activeStep, restrictedPlay,learnerScope]);
  useEffect(()=>()=>{++stepEpoch.current;},[]);

  function openCourse(course: CustomCourse, stepId?: string, enroll=true) {
    setPreviewCourse(null);setPrivateCourse(null);setMyRating(0);
    setActiveCourseId(course.id);
    const steps=course.modules.flatMap(m=>m.steps);
    const first=steps.find(s=>s.id===stepId)??steps.find(s=>!completedFor(course,s.id))??steps[0];
    if (first) openStep(course,first,false,false);
    if (enroll && !enrolledIds.includes(course.id)) {
      setEnrolledIds(toggleEnrollCourse(course.id,learnerScope));
    }
  }

  function openPreview(course:CustomCourse) {
    const snapshot=structuredClone(course);
    const first=snapshot.modules.flatMap(m=>m.steps)[0];
    if(!first){onToast('Добавьте шаг для предпросмотра.');return;}
    setPrivateCourse(null);setActiveCourseId(null);setPreviewDone([]);setPreviewCourse(snapshot);
    openStep(snapshot,first,true);
  }
  function openLocalLearning(course:CustomCourse,stepId?:string) {
    const snapshot=structuredClone(course);
    const steps=snapshot.modules.flatMap(m=>m.steps);
    const first=steps.find(s=>s.id===stepId)??steps.find(s=>!completedFor(snapshot,s.id,true))??steps[0];
    if(!first){onToast('Добавьте шаг для обучения.');return;}
    setPreviewCourse(null);setActiveCourseId(null);setPrivateCourse(snapshot);
    openStep(snapshot,first,false,true);
    if(!enrolledIds.includes(course.id))setEnrolledIds(toggleEnrollCourse(course.id,learnerScope));
  }
  function closePlayer() {
    if(deepLinkId){window.history.replaceState(null,'','#/custom_courses');setDeepLinkId(null);}
    ++stepEpoch.current;cancelCodeRun();setActiveCourseId(null);setActiveStepId(null);
    if(restrictedPlay)setTab('my');
    setPreviewCourse(null);setPrivateCourse(null);setPreviewDone([]);
  }

  function openStep(course: CustomCourse, step: CustomCourseStep, suppressResume=isPreview, privateStudy=Boolean(privateCourse)) {
    ++stepEpoch.current;setCommentText('');setCommentPending(false);
    cancelCodeRun();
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
        setOrderList(rotated);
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

    if(!suppressResume)saveLastLearningSpot({
      route: 'custom_courses',
      course:{id:course.id,stepId:step.id,private:privateStudy},
      label: course.title,
      subtitle: step.title,
    },learnerScope);
  }

  function markDone(stepId: string) {
    if(isPreview){setPreviewDone(old=>old.includes(stepId)?old:[...old,stepId]);return;}
    if(!activeCourse||activeDone(stepId))return;
    const completion=courseCompletionKey(activeCourse,stepId,Boolean(privateCourse));
    if(!enrolledIds.includes(activeCourse.id))setEnrolledIds(toggleEnrollCourse(activeCourse.id,learnerScope));
    if(!authUser)setGuestDone(markCustomStepDone(completion));
    onStepSolved(completion);
  }

  function cancelCodeRun() {
    ++runEpoch.current;
    activeCodeRun.current?.abort();activeCodeRun.current=null;
    setRunning(false);
  }

  function updateEditorCode(next:string) {
    if(next===editorCode)return;
    cancelCodeRun();setRunResult(null);setEditorCode(next);
  }

  async function handleRunCode() {
    if (!activeStep || activeStep.type !== 'code' || activeCodeRun.current) return;
    const epoch=++runEpoch.current,controller=new AbortController();
    activeCodeRun.current=controller;setRunning(true);setRunResult(null);
    const current=()=>epoch===runEpoch.current&&activeCodeRun.current===controller&&!controller.signal.aborted;
    try {
      const output=await runSandboxCode(activeStep.lang??'javascript',editorCode,activeStep.expectedOutput,
        {sqlSolution:activeStep.sqlSolution,signal:controller.signal});
      if(!current())return;
      const res=enforceCourseStdout(activeStep.lang??'javascript',activeStep.expectedOutput,output);
      setRunResult(res);
      if(typeof res.passedTest==='boolean')signals.record(res.passedTest?'pass':'miss');
      if(res.passedTest){markDone(activeStep.id);onToast('Задача пройдена!');}
    }catch(error){
      if(current())setRunResult({ok:false,stdout:'',stderr:'Не удалось завершить проверку. Повторите попытку. '+(error instanceof Error?error.message:''),exitCode:1,durationMs:0,engine:'Проверка недоступна',verification:'unavailable'});
    }finally{
      if(activeCodeRun.current===controller){activeCodeRun.current=null;setRunning(false);}
    }
  }

  async function handleAddComment() {
    const text=commentText.trim();
    if (!activeCourse || !activeStep || restrictedPlay || commentPending || text.length<2 || text.length>1200) return;
    const epoch=stepEpoch.current;
    const localKey=`${activeCourse.id}::${activeStep.id}`;
    const localOnly=!activeCourse.isServerBacked||!authUser;
    setCommentPending(true);
    try {
      let entry:CourseComment;
      if (localOnly){
        entry={id:'local_'+crypto.randomUUID(),author:username||'Гость',text,createdAt:new Date().toISOString()};
        const map=readNotes(learnerScope);
        map[localKey]=[entry,...notesFor(learnerScope,localKey)];
        localStorage.setItem(noteKey(learnerScope),JSON.stringify(map));
      }else{
        const resp=await fetch(`/api/courses/${encodeURIComponent(activeCourse.id)}/comments`,{
          method:'POST',headers:{'Content-Type':'application/json',...getAuthHeaders()},credentials:'include',
          body:JSON.stringify({stepId:activeStep.id,text}),
        });
        await observeAuthSessionResponse(resp);
        if(!resp.ok)throw Error(resp.status===401?'Сессия истекла. Войдите, чтобы опубликовать комментарий.':resp.status===429?'Слишком много попыток. Попробуйте позже.':'Комментарий не опубликован. Проверьте соединение и повторите.');
        entry=(await resp.json()).comment;
        if(!entry)throw Error('Сервер не подтвердил публикацию.');
      }
      if(epoch===stepEpoch.current){setComments(prev=>[entry,...prev.filter(c=>c.id!==entry.id)]);setCommentText('');onToast(localOnly?'Заметка сохранена на этом устройстве.':'Комментарий опубликован.');}
    }catch(error){
      if(epoch===stepEpoch.current)onToast(localOnly?'Не удалось сохранить заметку. Текст остался в поле.':error instanceof Error && !(error instanceof TypeError)?error.message:'Комментарий не опубликован. Текст остался в поле.');
    }finally{if(epoch===stepEpoch.current)setCommentPending(false);}
  }

  async function handleRate(stars: number) {
    if (!activeCourse || restrictedPlay) return;
    if(!authUser){onToast('Войдите в аккаунт, чтобы оставить оценку.');onOpenAuth?.();return;}
    if(activeCourse.authorUserId===authUser.id){onToast('Нельзя оценить собственный курс.');return;}
    try {
      const resp = await fetch(`/api/courses/${encodeURIComponent(activeCourse.id)}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json',...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ rating: stars }),
      });
      await observeAuthSessionResponse(resp);
      if (resp.ok){setMyRating(stars);onToast(`Оценка ${stars}/5 сохранена`);}
      else onToast('Сервер не подтвердил оценку.');
    } catch {onToast('Сервер недоступен. Оценка не отправлена.');}
  }

  function handleExportCourse(course: CustomCourse) {
    const blob = new Blob([exportCourseJson(course)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${course.id}.spriq-course.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if(file.size > 2 * 1024 * 1024) { onToast('JSON превышает размер 2 МБ.'); return; }
    try {
      if (studio.importText(await file.text())) setTab('my');
    }catch(error){onToast(error instanceof Error?error.message:'Ошибка чтения файла');}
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

  function chooseCatalogTab(next: CoursesTab) {
    if(next===tab)return;
    resetAllFilters();
    setShowFilters(false);
    setTab(next);
  }
  function showCatalogResults(){
    const heading=resultsHeading.current;
    if(!heading)return;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'start',behavior:document.documentElement.dataset.motion==='full'?'smooth':'instant'});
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
        : tab === 'learning'
          ? courses.filter((c) => enrolledIds.includes(c.id))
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
  }, [courses, favoriteIds, enrolledIds, search, tab, catFilter, levelFilter, stepTypeFilter, selectedKeyword]);

  useEffect(()=>{
    const update=()=>setDeepLinkId(linkedCourseId(window.location.hash));
    window.addEventListener('hashchange',update);window.addEventListener('popstate',update);
    return()=>{window.removeEventListener('hashchange',update);window.removeEventListener('popstate',update);};
  },[]);
  useEffect(()=>{
    if(!deepLinkId||!catalogLoaded||!catalogOnline||previewCourse||privateCourse)return;
    const linked=courses.find(c=>c.id===deepLinkId&&c.isServerBacked&&c.status==='published'&&c.visibility==='public');
    if(linked&&activeCourseId!==linked.id){setTab('all');openCourse(linked,undefined,false);}
  // Link handling depends on the public snapshots only, never on Studio drafts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[deepLinkId,catalogLoaded,catalogOnline,courses]);

  // Private targets resolve only within this learner's own Studio, never a public link.
  useEffect(()=>{
    if(!resume||consumedResume.current===resume||deepLinkId)return;
    const course=resume.private?studio.rows.find(row=>row.course.id===resume.id)?.course:courses.find(c=>c.id===resume.id);
    if(!course&&(resume.private?studio.mineState==='loading':!catalogLoaded))return;
    consumedResume.current=resume;
    if(course){
      const steps=course.modules.flatMap(m=>m.steps);
      if(steps.length){
        if(resume.private)openLocalLearning(course,resume.stepId);
        else openCourse(course,resume.stepId,false);
        if(!steps.some(s=>s.id===resume.stepId))onToast('Шаг изменился. Открыт доступный шаг программы.');
      }else onToast('В этой версии программы пока нет шагов.');
    }else{
      const offline=resume.private?studio.mineState==='offline':!catalogOnline;
      onToast(offline?'Нет связи с каталогом. Попробуйте продолжить позже.':'Программа больше недоступна.');
      if(resume.private)setTab('my');
    }
    onConsumeResume?.();
    // Helpers use the same render's catalogue and completion snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[resume,deepLinkId,courses,catalogLoaded,catalogOnline,studio.rows,studio.mineState]);

  useEffect(()=>{const update=()=>{
    setInvitation(feedbackTarget(window.location.hash));
    if(window.location.hash==='#/custom_courses?desk=1'){setActiveCourseId(null);setActiveStepId(null);setPreviewCourse(null);setPrivateCourse(null);setTab('learning');}
  };window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update);},[]);
  // Recommendations may only open courses already visible in the public catalogue.
  // Never enroll silently or resolve an id through another learner's draft studio.
  const appliedRecommendation = useRef<typeof recommendation>(undefined);
  useEffect(() => {
    if (!recommendation || appliedRecommendation.current === recommendation) return;
    const course = recommendation.courseId ? courses.find(c => c.id === recommendation.courseId) : undefined;
    const term = recommendation.query?.trim().slice(0, 100) ?? '';
    const q = term.toLowerCase();
    const matches = term && courses.some(c => [c.title, c.description, c.category, ...(c.keywords ?? [])]
      .some(label => label.toLowerCase().includes(q)));
    if (!catalogLoaded && !course && (recommendation.courseId || (term && !matches))) return;
    appliedRecommendation.current = recommendation;
    setTab('all');
    if (course?.modules.some(m => m.steps.length > 0)) {
      openCourse(course, undefined, false);
    } else {
      setSearch(matches ? term : '');
      if (recommendation.courseId) onToast(matches
        ? 'Эта программа недоступна. Показаны другие программы по теме.'
        : 'Эта программа недоступна. Открыт каталог доступных программ.');
    }
    onConsumeRecommendation?.();
  }, [recommendation, courses, catalogLoaded, onConsumeRecommendation, onToast]);

  const publishedCourses=courses.filter(c=>c.isServerBacked&&c.visibility==='public');
  if(invitation)return <TeacherDesk key={invitation.token} target={invitation} accountId={authUser?.id} onOpenAuth={onOpenAuth} courses={publishedCourses}
    onExit={()=>{window.history.replaceState(null,'','#/custom_courses');setInvitation(null);setTab('learning');}}/>;
  // Плеер открытой программы
  if (activeCourse && activeStep) {
    const stepIdx = flatSteps.findIndex((s) => s.id === activeStep.id);
    const total = flatSteps.length;
    const doneInCourse = flatSteps.filter((s) => activeDone(s.id)).length;

    return (
      <div data-testid={isPreview?'course-player-preview':undefined} className="course-experience cp-workspace">
        {restrictedPlay&&<div className="cp-preview-banner" role="status">
          {isPreview?<><Eye size={14} style={{verticalAlign:'text-bottom'}}/> Предпросмотр ученика · прогресс, оценки, комментарии и XP не сохраняются.</>:<><LockKeyhole size={14} style={{verticalAlign:'text-bottom'}}/> Приватное обучение · программа не опубликована в открытом каталоге.</>}
        </div>}
        <div className="cp-player-toolbar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            data-testid={isPreview?'studio-exit-preview':undefined}
            onClick={closePlayer}
          >
            <ArrowLeft size={14} /> {isPreview?'Вернуться в редактор':restrictedPlay?'К студии':'К списку программ'}
          </button>
          <div className="cp-toolbar-actions">
            <span className="badge badge-accent mono">{doneInCourse} / {total} шагов</span>
            {!isPreview&&<details className="cp-extra-actions"><summary>Действия с программой</summary><div>
              {signals.control}
              {!restrictedPlay&&activeCourse.isServerBacked&&authUser?.id!==activeCourse.authorUserId&&<div role="group" aria-label="Оценить программу" className="cp-stars">
                {[1,2,3,4,5].map(st=><button type="button" className="btn btn-ghost btn-sm" key={st} aria-label={`Оценка: ${st} из 5`} aria-pressed={myRating===st} onClick={()=>void handleRate(st)}><Star size={16} fill={st<=myRating?'currentColor':'none'}/></button>)}
              </div>}
              {!restrictedPlay&&activeCourse.isServerBacked&&activeCourse.status==='published'&&activeCourse.visibility==='public'&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>void copyCourseLink(activeCourse.id,()=>onToast('Ссылка на открытую версию скопирована'))}><Link2 size={14}/> Копировать ссылку</button>}
              <button type="button" className="btn btn-ghost btn-sm" onClick={()=>handleExportCourse(activeCourse)}><Download size={14}/> Скачать программу (.json)</button>
            </div></details>}
          </div>
        </div>

        {/* Лента шагов с описанием выбранного курса и каймой прогресса */}
        {(() => {
          const coursePct = total > 0 ? Math.round((doneInCourse / total) * 100) : 0;
          return (
            <div className="card cp-route-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div role="progressbar" aria-valuenow={coursePct} aria-valuemin={0} aria-valuemax={100}
                aria-label={`Прогресс: ${coursePct}%`}
                className="course-progress-track"
              >
                <div className="course-progress-fill" style={{transform:`scaleX(${coursePct/100})`}} />
              </div>
              <div className="cp-route-body">
                <div className="cp-route-heading">
                  <div><strong>{activeCourse.title}</strong><small>Автор @{activeCourse.author} · модулей: {activeCourse.modules.length} · шагов: {total}</small></div>
                  <span className="cp-route-percent mono">{coursePct}%</span>
                </div>
                <div className="cp-route-active"><BookOpen size={16}/><div><strong>{activeStep.moduleTitle}</strong>{activeStep.moduleGoal&&<small>Цель: {activeStep.moduleGoal}</small>}</div></div>
                <details className="cp-route-details"><summary>О программе</summary><p>{activeCourse.description||'Описание не добавлено.'}</p></details>
                <div className="cp-route-navigation">
                  {total>10&&<label className="cp-route-picker"><span>Перейти к уроку</span>
                    <select className="input" value={activeStep.id} aria-label="Перейти к уроку" onChange={event=>{
                      const next=flatSteps.find(s=>s.id===event.currentTarget.value);
                      if(next)openStep(activeCourse,next);
                    }}>
                      {activeCourse.modules.map(m=><optgroup key={m.id} label={m.title}>{m.steps.map(s=>
                        <option key={s.id} value={s.id}>{flatSteps.findIndex(fs=>fs.id===s.id)+1}. {s.title}{activeDone(s.id)?' · выполнено':''}</option>)}</optgroup>)}
                    </select>
                  </label>}
                  <nav aria-label="Шаги программы" className="cp-route-steps">
                    {flatSteps.map((s, idx) => {
                      // Long programs remain fully reachable by title and module in the selector.
                      // A compact window keeps the immediate context of the current step on screen.
                      if(total>10&&Math.abs(idx-stepIdx)>3)return null;
                      const isCurrent = s.id === activeStep.id;
                      const isDone = activeDone(s.id);
                      return (
                        <button key={s.id} type="button" title={`${idx + 1}. ${s.title} (${STEP_TYPE_META[s.type].label})`}
                          aria-label={`${idx + 1}. ${s.title}${isDone?', выполнено':''}`} aria-current={isCurrent?'step':undefined}
                          className={`cp-route-step ${isCurrent?'is-current':isDone?'is-complete':''}`}
                          onClick={() => openStep(activeCourse, s)}>
                          <StepTypeIcon type={s.type} /> {idx + 1}
                        </button>
                      );
                    })}
                  </nav>
                  {total>10&&<small className="cp-route-window">Показаны ближайшие шаги. В списке выше — все уроки.</small>}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Активный учебный шаг */}
        <div key={activeStep.id} className="card cp-lesson-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span className="badge mono">Шаг {stepIdx + 1} / {total}</span>
            <span className="badge badge-info" style={{ gap: 5 }}>
              <StepTypeIcon type={activeStep.type} /> {STEP_TYPE_META[activeStep.type].label}
            </span>
            {activeDone(activeStep.id) && (
              <span className="badge badge-success cp-completion-pulse"><CheckCircle2 size={12} /> Выполнено</span>
            )}
          </div>

          <h2 className="cp-lesson-title">{activeStep.title}</h2>
          {!isRichCourseStep(activeStep.type)&&<p style={{ fontSize: 14.5, lineHeight: 1.7, color: 'var(--text-secondary)', margin: '0 0 16px', whiteSpace: 'pre-wrap', overflowWrap:'anywhere' }}>
            {activeStep.body}
          </p>}
          {isRichCourseStep(activeStep.type)&&<RichCourseStep key={courseCompletionKey(activeCourse,activeStep.id,Boolean(privateCourse))} courseId={activeCourse.id} step={activeStep} preview={isPreview} onSignal={signals.record} onPreviewComplete={()=>markDone(activeStep.id)} completed={activeDone(activeStep.id)} learnerScope={authUser?`account:${authUser.id}`:'guest'} onComplete={()=>markDone(activeStep.id)}/>}

          {/* 1. THEORY */}
          {activeStep.type === 'theory' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {activeStep.keyPoints && activeStep.keyPoints.length > 0 && (
                <div className="card-subtle" style={{ borderLeft: '3px solid var(--accent)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 6 }}>
                    Главные тезисы
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
                    {activeStep.keyPoints.map((pt, i) => <li key={i}>{pt}</li>)}
                  </ul>
                </div>
              )}
              {activeStep.resourceUrl && isCourseUrl(activeStep.resourceUrl) && (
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
                    className="cp-answer-choice"
                    aria-pressed={picked}
                    data-answer-state={quizChecked?(isRight?'correct':picked?'review':undefined):undefined}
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
                      border: `1.5px solid ${quizChecked ? (isRight ? 'var(--success)' : picked ? 'var(--danger)' : 'var(--border)') : picked ? 'var(--accent)' : 'var(--border)'}`,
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
                    signals.record(ok?'pass':'miss');
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Верно!');
                    }
                  }}
                >
                  Проверить
                </button>
                {quizChecked && activeStep.explanation && (
                  <span className="cp-feedback" role="status" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{activeStep.explanation}</span>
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
                    signals.record(ok?'pass':'miss');
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Верный ответ!');
                    }
                  }}
                >
                  Проверить
                </button>
                {shortChecked === 'ok' && <span className="badge badge-success cp-feedback-good" role="status">Верно!</span>}
                {shortChecked === 'err' && <span className="badge badge-warning cp-feedback-review" role="status">Попробуйте ещё раз</span>}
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
                      className="card-interactive cp-flashcard"
                      aria-pressed={flipped}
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
                      <strong key={flipped?'back':'front'} className="cp-flash-face" style={{ fontSize: flipped ? 13.5 : 16, fontWeight: flipped ? 500 : 700, lineHeight: 1.45 }}>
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
                        className="cp-answer-choice"
                        aria-pressed={isSel}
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
                      className="cp-answer-choice"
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
                    signals.record(ok?'pass':'miss');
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
                {matchChecked === 'ok' && <span className="badge badge-success cp-feedback-good" role="status">Идеально!</span>}
                {matchChecked === 'err' && <span className="badge badge-warning cp-feedback-review" role="status">Есть ошибки в парах</span>}
              </div>
            </div>
          )}

          {/* 6. ORDERING */}
          {activeStep.type === 'ordering' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {orderList.map((item, idx) => (
                <div
                  key={`${item}_${idx}`}
                  className="cp-order-item"
                  data-answer-state={orderChecked==='ok'?'correct':undefined}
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
                    signals.record(ok?'pass':'miss');
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Верный порядок!');
                    }
                  }}
                >
                  Проверить порядок
                </button>
                {orderChecked === 'ok' && <span className="badge badge-success cp-feedback-good" role="status">Верно!</span>}
                {orderChecked === 'err' && <span className="badge badge-warning cp-feedback-review" role="status">Порядок не совпадает</span>}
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
                        className="input mono cp-blank-input"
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
                    signals.record(ok?'pass':'miss');
                    if (ok) {
                      markDone(activeStep.id);
                      onToast('Все пропуски заполнены верно!');
                    }
                  }}
                >
                  Проверить
                </button>
                {blankChecked === 'ok' && <span className="badge badge-success cp-feedback-good" role="status">Отлично!</span>}
                {blankChecked === 'err' && <span className="badge badge-warning cp-feedback-review" role="status">Проверьте выделенные поля</span>}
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
                    className="cp-check-row"
                    data-checked={checked}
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
                  documentKey={activeStep.id}
                  onChange={updateEditorCode}
                  onRun={() => void handleRunCode()}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" data-testid="course-code-run" aria-busy={running} disabled={running} onClick={() => void handleRunCode()}>
                    {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                    {running?'Выполняется…':runResult?'Запустить ещё раз':'Запустить и проверить'}
                  </button>
                  {running&&<button type="button" className="btn btn-secondary btn-sm" data-testid="course-code-cancel" onClick={cancelCodeRun}>Отменить запуск</button>}
                  {activeStep.hint && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => {if(!showHint)signals.record('help');setShowHint(h=>!h);}}>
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
                <pre className="mono" data-testid="course-code-output" data-status={runResult?(runResult.verification==='unavailable'?'unavailable':runResult.passedTest===true?'pass':runResult.passedTest===false||!runResult.ok?'fail':'review'):'idle'} aria-live="polite" style={{ margin: 0, padding: '12px 14px', fontSize: 12.5, lineHeight: 1.55, minHeight: 74, overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
                  {!runResult
                    ? running?'$ Выполняется код…':'$ Нажмите «Запустить и проверить» (или Ctrl+Enter)...'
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

        {/* Комментарии относятся только к опубликованной версии; preview/локальные редакции не имеют запросов. */}
        {!restrictedPlay&&<details key={'comments-'+activeStep.id} className="card cp-comments-card">
          <summary><MessageSquare size={16} aria-hidden="true"/> {activeCourse.isServerBacked?'Комментарии к шагу':'Заметки к шагу'} ({comments.length})</summary>
          {(!authUser||!activeCourse.isServerBacked)&&<p className="course-note-hint">Ваша заметка останется на этом устройстве.</p>}
          <div className="cp-comment-input">
            <input
              className="input"
              value={commentText} maxLength={1200} disabled={commentPending}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleAddComment()}
              aria-label={activeCourse.isServerBacked&&authUser?"Комментарий к шагу":"Личная заметка к шагу"}
              placeholder="Поделитесь мыслью, вопросом или примером…"
            />
            <button type="button" className="btn btn-primary btn-sm" disabled={commentPending||commentText.trim().length<2} onClick={() => void handleAddComment()}>
              {activeCourse.isServerBacked&&authUser?'Опубликовать':'Сохранить'}
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {comments.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{activeCourse.isServerBacked?'Пока нет комментариев.':'Пока нет заметок.'}</div>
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
        </details>}
      </div>
    );
  }

  const activeFilterCount =
    (catFilter !== 'Все' ? 1 : 0) +
    (levelFilter !== 'ALL' ? 1 : 0) +
    (stepTypeFilter !== 'ALL' ? 1 : 0) +
    (selectedKeyword || selectedSubId ? 1 : 0);

  const hasCatalogFilter = Boolean(activeFilterCount || search.trim());
  const selectionLabel = [catFilter!=='Все'?catFilter:'',selectedKeyword??'',levelFilter!=='ALL'?levelFilter:'',stepTypeFilter!=='ALL'?STEP_TYPE_META[stepTypeFilter].label:''].filter(Boolean).join(' · ');
  const tabIds = tab==='favorites' ? new Set(favoriteIds) : tab==='learning' ? new Set(enrolledIds) : null;
  const totalCatalogCount=tabIds?courses.filter(c=>tabIds.has(c.id)).length:courses.length;

  return (
    <div className="course-experience">
      <div className="courses-header course-page-header">
        <div className="courses-header-top">
          <h1 className="page-title" style={{ margin: 0 }}>
            <span className="courses-title-full">Пользовательские программы</span>
            <span className="courses-title-compact">Программы</span>
          </h1>
          <div className="segmented courses-tabs" role="tablist" aria-label="Разделы программ" onKeyDown={event=>{
            const tabs:CoursesTab[]=['all','favorites','learning','my'];
            const index=tabs.indexOf(tab);
            const next=event.key==='ArrowRight'?(index+1)%tabs.length:event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:-1;
            if(next<0)return;
            event.preventDefault();chooseCatalogTab(tabs[next]);
            (event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[next])?.focus();
          }}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'all'} tabIndex={tab === 'all'?0:-1}
              className={`segmented-btn ${tab === 'all' ? 'active' : ''}`}
              onClick={() => chooseCatalogTab('all')}
            >
              Все курсы
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'favorites'} tabIndex={tab === 'favorites'?0:-1}
              className={`segmented-btn ${tab === 'favorites' ? 'active' : ''}`}
              onClick={() => chooseCatalogTab('favorites')}
            >
              Избранное{favoriteIds.length > 0 ? ` (${favoriteIds.length})` : ''}
            </button>
            <button type="button" role="tab" aria-selected={tab==='learning'} tabIndex={tab==='learning'?0:-1} className={`segmented-btn ${tab==='learning'?'active':''}`} onClick={()=>chooseCatalogTab('learning')}>Моё обучение</button>
            <button
              type="button" data-testid="studio-open"
              role="tab"
              aria-selected={tab === 'my'} tabIndex={tab === 'my'?0:-1}
              className={`segmented-btn ${tab === 'my' ? 'active' : ''}`}
              onClick={() => chooseCatalogTab('my')}
            >
              Студия автора
            </button>
          </div>
        </div>
        <p className="page-subtitle">Выберите учебный маршрут или соберите программу для своих учеников.</p>
      </div>

      {tab==='learning'&&<TeacherDesk accountId={authUser?.id} onOpenAuth={onOpenAuth} expanded={window.location.hash.includes('?desk=1')} courses={publishedCourses}/>}
      <input ref={importRef} data-testid="studio-import" type="file" accept=".json,application/json" hidden onChange={handleImportJson} />
      {deepLinkId&&catalogLoaded&&catalogOnline&&!courses.some(c=>c.id===deepLinkId&&c.isServerBacked&&c.status==='published'&&c.visibility==='public')&&<div className="card-subtle" role="status" style={{marginBottom:12}}>По этой ссылке нет доступной опубликованной программы. Возможно, автор снял её с публикации или ограничил доступ. <button className="btn btn-ghost btn-sm" onClick={()=>{window.history.replaceState(null,'','#/custom_courses');setDeepLinkId(null);}}>К каталогу</button></div>}
      {catalogLoaded&&!catalogOnline&&tab!=='my'&&<div className="card-subtle" role="status" style={{marginBottom:12,fontSize:13}}>Серверный каталог недоступен. Показаны встроенные программы и ранее полученные данные. <button type="button" className="btn btn-ghost btn-sm" onClick={()=>void refreshPublic()}>Повторить</button></div>}

      {(tab === 'all' || tab === 'favorites' || tab === 'learning') && (
        <div key={tab} className="course-tab-panel">
          {/* Компактная строка поиска + раскрываемые по кнопке фильтры */}
          <div className="course-catalog-tools">
            <div style={{ position: 'relative', flex: '1 1 220px',minWidth:0 }}>
              <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                className="input"
                style={{ paddingLeft: 34 }}
                aria-label="Поиск программ в каталоге"
                placeholder="Найти программу"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={`btn btn-sm ${showFilters || activeFilterCount > 0 ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              aria-controls="course-filters"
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
                className={`btn btn-sm course-map-toggle ${showCloudMap ? 'btn-ink' : 'btn-secondary'}`}
                aria-expanded={showCloudMap} aria-controls={showCloudMap?'program-direction-map':undefined}
                onClick={() => setShowCloudMap((v) => !v)}
              >
                {showCloudMap ? 'Скрыть карту' : 'Карта направлений'}
              </button>
            )}
          </div>

          {/* Панель фильтров — скрыта по умолчанию, открывается по кнопке «Фильтры» */}
          <div
              id="course-filters"
              className="card course-filter-panel"
              hidden={!showFilters}
              inert={!showFilters}
              aria-hidden={!showFilters}
            >
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  className="input" aria-label="Уровень программы"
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
                  className="input" aria-label="Формат шагов"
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
                    aria-pressed={catFilter===cat}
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

          {/* Интерактивная карта облаков востребованности */}
          {tab === 'all' && showCloudMap && (
            <div id="program-direction-map"><CourseCloudMap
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
              onShowResults={showCatalogResults}
              resetSignal={resetSignal}
            /></div>
          )}

          <div className="course-results-heading">
            <h2 ref={resultsHeading} tabIndex={-1}>{hasCatalogFilter?'Результаты поиска':tab==='favorites'?'Избранные программы':tab==='learning'?'Мои программы':'Каталог программ'} <span className="course-result-total">{filteredCatalog.length}{hasCatalogFilter?` из ${totalCatalogCount}`:''}</span></h2>
            {selectionLabel&&<p className="course-filter-summary">{selectionLabel}</p>}
          </div>
          {filteredCatalog.length === 0 ? (
            <div className="card course-empty-results">
              <BookOpen size={24} aria-hidden="true"/>
              <strong>{hasCatalogFilter?'Программы не найдены':tab==='favorites'?'Здесь будут избранные программы':tab==='learning'?'Здесь появятся начатые программы':'Каталог пока пуст'}</strong>
              <p>{hasCatalogFilter?'Попробуйте другие условия поиска.':tab==='favorites'?'Сохраните интересную программу с помощью звезды.':tab==='learning'?'Выберите программу в каталоге, чтобы начать обучение.':'Попробуйте зайти позже.'}</p>
              {hasCatalogFilter?<button type="button" className="btn btn-secondary btn-sm" onClick={resetAllFilters}>Сбросить фильтры</button>:tab!=='all'&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>chooseCatalogTab('all')}>К каталогу</button>}
            </div>
          ) : (
            <div className="course-catalog-grid">
              {filteredCatalog.map((course) => {
                const totalSteps = countCourseSteps(course);
                const done = course.modules.flatMap((m) => m.steps).filter((s) => completedFor(course,s.id)).length;
                const progressPct = totalSteps > 0 ? Math.round((done / totalSteps) * 100) : 0;
                const isFav = favoriteIds.includes(course.id);

                return (
                  <article
                    key={course.id}
                    className="card course-catalog-card"
                    style={{
                      padding: 0,
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      cursor: 'pointer',
                    }}
                  >
                    {/* Нейтральная шкала прогресса, акцент — только у пройденных шагов. */}
                    <div
                      title={progressPct > 0 ? `Пройдено: ${progressPct}%` : 'Курс ещё не начат (0%)'}
                      className="course-progress-track"
                    >
                      <div className="course-progress-fill" style={{transform:`scaleX(${progressPct/100})`}} />
                    </div>

                    <div className="course-catalog-card-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <h3 className="course-card-title"><button type="button" className="course-title-open" onClick={()=>openCourse(course)}>{course.title}</button></h3>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm course-save-favorite"
                          style={{ color: isFav ? '#f59e0b' : 'var(--text-muted)' }}
                          aria-pressed={isFav}
                          title={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
                          aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setFavoriteIds(toggleFavoriteCourse(course.id,learnerScope));
                          }}
                        >
                          <Star size={16} fill={isFav ? '#f59e0b' : 'none'} />
                        </button>
                      </div>

                      <div className="course-card-byline">@{course.author} · {course.category}</div>
                      <div className="course-card-description">{course.description||'Учебная программа сообщества.'}</div>
                      <div className="course-card-meta"><span><Layers size={13}/> {course.modules.length} мод.</span><span>Шагов: {totalSteps}</span><span>{course.level}</span>{course.estimatedMinutes&&<span>{course.estimatedMinutes} мин</span>}</div>

                      {(course.keywords ?? []).length > 0 && (
                        <details className="course-keyword-disclosure"><summary>Темы программы</summary><div className="course-keywords">
                          {(course.keywords ?? []).slice(0, 5).map((kw) => {
                            const kwActive = selectedKeyword?.toLowerCase() === kw.toLowerCase();
                            return (
                              <button
                                key={kw}
                                type="button"
                                aria-pressed={kwActive}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault(); e.stopPropagation();
                                    handleSelectKeyword(kwActive ? null : kw);
                                  }
                                }}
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
                        </div></details>
                      )}

                      <div className="course-card-footer"><span>{totalSteps>0&&done>=totalSteps?'Программа завершена':enrolledIds.includes(course.id)||done>0?'Продолжить':'Начать обучение'}</span>{done>0&&<small>{done} из {totalSteps}</small>}<ArrowRight size={15} aria-hidden="true"/></div>
                      {authUser&&course.authorUserId===authUser.id&&(
                        <button type="button" className="btn btn-ghost btn-sm" onClick={e=>{
                          e.stopPropagation();
                          const row=studio.rows.find(r=>r.course.id===course.id);
                          if(row&&studio.openRow(row))setTab('my');
                        }}>Открыть в студии</button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}


      {tab === 'my' && <CourseStudioShell accountId={authUser?.id} studio={studio} authenticated={Boolean(authUser)} onOpenAuth={onOpenAuth} importRef={importRef} onPreview={openPreview} onLearnLocally={openLocalLearning}/>}
    </div>
  );
}
