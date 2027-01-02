import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LearningProgress } from '../components/LearningProgress';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  GitBranch,
  HelpCircle,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Play,
  Rocket,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Breadcrumbs, type BreadcrumbItem } from '../components/Breadcrumbs';
import { CodeDiagnosticModal } from '../components/code/CodeDiagnosticModal';
import { CodeHubMenu } from '../components/code/CodeHubMenu';
import { CodePracticeModeBar } from '../components/code/CodePracticeModeBar';
import { ProjectRoutePractice } from '../components/code/ProjectRoutePractice';
import { CodeMentorPanel } from '../components/code/StudyCoachPanel';
import './codeWorkspaceFocus.css';
import { getProjectRoute, getCustomProjectRoute, getProjectRouteMilestoneForTopic } from '../data/projectRoutes';
import { getRouteState, PROJECT_ROUTE_CHANGED_EVENT } from '../services/projectRouteStore';
import { ApplicationCasePanel, ExternalReviewPanel, LessonWorkshopPanel } from '../components/code/LessonWorkshopPanel';
import { getProgrammingVerification } from '../data/programmingVerification';
import { ADDON_LABS, ADDON_CASES } from '../data/programming-workshops/addons';
import { CORE_WORKSHOPS, MASTERY_CASES } from '../data/programming-workshops/index';
import { CodeEditor } from '../components/CodeEditor';
import { CsHubSection } from '../components/CsHubSection';
import { PetProjectChatModal } from '../components/PetProjectChatModal';
import { ProjectProductView } from '../components/ProjectProductView';
import { ProjectSchemaView } from '../components/ProjectSchemaView';
import { ProjectTreeView } from '../components/ProjectTreeView';
import {
  ALL_CS_LESSONS,
  CS_HUB_SECTIONS,
} from '../data/cs/csHubCatalog';
import type { ProgrammingHubTab } from '../data/cs/csTypes';
import {
  getAddonById,
  getAddonsForLanguage,
  getAllSelectedAddonsMap,
  mergeLanguageWithAddons,
  toggleAddonId,
} from '../data/langAddonsCatalog';
import {
  getActivePetProject,
  getLegacyOrphanPetProject,
  getAllSavedPetProjectIds,
  isTopicOptionalForProject,
  PET_PROJECTS_CATALOG,
  saveSelectedPetProjectId,
} from '../data/petProjectsCatalog';
import { EDUCATIONAL_KEYWORDS } from '../data/programKeywords';
import {
  PROGRAMMING_LANGUAGES,
  TOTAL_PROG_TOPICS,
  type ProgLangId,
  type ProgTopic,
} from '../data/programmingCurriculum';
import {
  buildPracticeModeVariant,
  type PracticeMode,
} from '../data/programmingPracticeModes';
import { getExpandedTheory } from '../data/theoryExpander';
import { checkCodeWithAi, buildIncrementalHint } from '../services/codeApi';
import type { SandboxRunResult } from '../services/codeSandbox';
import { getCodeSrsSummary, getDueCodeTopicIds, gradeCodeTopicSrs } from '../services/codeSrs';
import { codeNavigationKey, createCodeDraft, draftIdentityKey, isCodeDraftInMemoryOnly, readCodeDraft, readCodeMode, saveCodeDraft, saveCodeMode, type CodeDraft, type DraftIdentity } from '../services/codeDraftStore';
import {
  buildAdaptedTheoryNote,
  buildGoalCodeSnippet,
  createNewCustomPresetDraft,
  deleteCustomPreset,
  getAllCustomPresetsMap,
  getArchivedCustomPresetsForLang,
  restoreCustomPreset,
  MAX_CUSTOM_PET_PRESETS,
  saveCustomPreset,
  type CustomPetPreset,
} from '../services/customPetProjectsStore';
import { saveLastLearningSpot } from '../services/resumeTracker';
import {
  getPreviousWorkingFile,
  getProjectFile,
  getTopicFilename,
  saveProjectFile,
  type ProjectScope,
  type SavedCodeFile,
} from '../services/projectFilesStore';
import type { SqlRunResult } from '../services/sqlRunner';
import { checkProgrammingSql } from '../services/programmingSqlCheck';

import type { InterviewCourseTarget } from '../services/interviewRoadmap';
import type { CoursePosition } from '../services/interviewCourseNavigation';

interface CodePageProps {
  recommendation?: Extract<InterviewCourseTarget, {kind: 'learning'}>;
  onConsumeRecommendation?: () => void;
  onOpenInterview?: (position: CoursePosition) => void;
  returnToCode?: CoursePosition;
  onCodeReturnConsumed?: () => void;
  solvedIds: string[];
  onSolve: (taskId: string) => void;
  learnerScope?: string;
}

type TopicTab = 'theory' | 'practice';
type PracticeKind = 'project' | 'standalone';
type LangSubTab = 'learn' | 'progress' | 'product';

const CODE_NAV_KEY = 'spriq_code_nav_v1';

interface SavedCodeNav {
  hubTab: ProgrammingHubTab | null;
  selectedCsLessonId: string | null;
  langId: ProgLangId | null;
  langSubTab: LangSubTab | null;
  selectedTopicId: string | null;
  viewingPetProject: boolean;
  topicTab: TopicTab;
  practiceKind?: PracticeKind;
}

function loadCodeNav(learnerScope: string): SavedCodeNav {
  try {
    const raw = window.localStorage.getItem(codeNavigationKey(learnerScope))
      ?? (learnerScope === 'guest' ? window.localStorage.getItem(CODE_NAV_KEY) : null);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedCodeNav>;
      const legacyLang = PROGRAMMING_LANGUAGES.some(lang=>lang.id===parsed.langId) ? parsed.langId as ProgLangId : null;
      const validHub = parsed.hubTab==='languages'||CS_HUB_SECTIONS.some(section=>section.id===parsed.hubTab) ? parsed.hubTab : null;
      return {
        hubTab: validHub ?? (legacyLang ? 'languages' : null),
        selectedCsLessonId: parsed.selectedCsLessonId ?? null,
        langId: legacyLang,
        langSubTab: ['learn','progress','product'].includes(parsed.langSubTab??'') ? parsed.langSubTab as LangSubTab : null,
        selectedTopicId: typeof parsed.selectedTopicId==='string' ? parsed.selectedTopicId : null,
        viewingPetProject: Boolean(parsed.viewingPetProject),
        topicTab: parsed.topicTab === 'practice' ? 'practice' : 'theory',
        practiceKind: parsed.practiceKind==='standalone'?'standalone':'project',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    hubTab: null,
    selectedCsLessonId: null,
    langId: null,
    langSubTab: null,
    selectedTopicId: null,
    viewingPetProject: false,
    topicTab: 'theory',
  };
}

export function CodePage({ solvedIds, onSolve, learnerScope = 'guest', onOpenInterview,
  returnToCode, onCodeReturnConsumed, recommendation, onConsumeRecommendation }: CodePageProps) {
  const [initialNav] = useState<SavedCodeNav>(() => {
    if (returnToCode) return { ...returnToCode, hubTab: 'languages', selectedCsLessonId: null };
    if (recommendation) {
      const language = PROGRAMMING_LANGUAGES.find(l => l.id === recommendation.languageId);
      const topic = language?.topics.find(t => t.id === recommendation.topicId);
      return { hubTab: language ? 'languages' : (recommendation.csSection ?? null),
        langId: language?.id ?? null, langSubTab: topic ? 'learn' : null,
        selectedTopicId: topic?.id ?? null, selectedCsLessonId: null, viewingPetProject: false, topicTab: 'theory',
        practiceKind: topic && language && !getAllSavedPetProjectIds(learnerScope)[language.id] ? 'standalone' : 'project' };
    }
    return loadCodeNav(learnerScope);
  });
  useEffect(() => {
    if (recommendation) onConsumeRecommendation?.();
  }, [recommendation, onConsumeRecommendation]);
  const interviewLinkRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (returnToCode) {
      interviewLinkRef.current?.focus();
      onCodeReturnConsumed?.();
    }
  }, [returnToCode, onCodeReturnConsumed]);
  // Восстанавливаем последнее открытое окошко внутри Программирования
  const [hubTab, setHubTab] = useState<ProgrammingHubTab | null>(initialNav.hubTab);
  const [selectedCsLessonId, setSelectedCsLessonId] = useState<string | null>(
    initialNav.selectedCsLessonId,
  );
  const [langId, setLangId] = useState<ProgLangId | null>(initialNav.langId);
  const [langSubTab, setLangSubTab] = useState<LangSubTab | null>(initialNav.langSubTab);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(initialNav.selectedTopicId);
  const [viewingPetProject, setViewingPetProject] = useState(initialNav.viewingPetProject);
  const [topicTab, setTopicTab] = useState<TopicTab>(initialNav.topicTab);
  const [practiceKind,setPracticeKind] = useState<PracticeKind>(initialNav.practiceKind??'project');
  const [routeRevision,setRouteRevision] = useState(0);
  const [productReturn,setProductReturn]=useState<{projectId:string,learnerScope:string,topicId:string,tab:TopicTab,kind:PracticeKind}|null>(null);
  const [productPreviewRequest,setProductPreviewRequest]=useState<string|null>(null);
  const focusAnchor=useRef<HTMLDivElement>(null);
  const [carriedFromFile, setCarriedFromFile] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<SavedCodeFile | null>(null);
  const savedFilename = savedFile?.filename ?? null;
  const [storageNotice, setStorageNotice] = useState('');
  const [draftStorage, setDraftStorage] = useState<'new'|'saved'|'session'>('new');
  const [search, setSearch] = useState('');
  const [hideOptional, setHideOptional] = useState(false);

  // Сохраняемый выбор целевого пет-проекта и дополнений из дерева развития
  const [selectedPetMap, setSelectedPetMap] = useState<Record<string, string>>(() =>
    getAllSavedPetProjectIds(learnerScope),
  );
  const [selectedAddonsMap, setSelectedAddonsMap] = useState<Record<string, string[]>>(() =>
    getAllSelectedAddonsMap(learnerScope),
  );
  const [choosingPetProject, setChoosingPetProject] = useState(returnToCode?.choosingPetProject ?? false);
  const [customPresetsMap, setCustomPresetsMap] = useState(() => getAllCustomPresetsMap(learnerScope));
  const [chatModalPreset, setChatModalPreset] = useState<CustomPetPreset | null>(null);
  const [chatEditingExisting, setChatEditingExisting] = useState(false);
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('build');
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const diagnosticLaunchRef=useRef<HTMLButtonElement>(null);
  const [lastEngine, setLastEngine] = useState<string>('');
  const [srsVersion, setSrsVersion] = useState(0);

  // Автосохранение позиции навигации в Программировании + точка «Продолжить обучение»
  useEffect(() => {
    try {
      const payload: SavedCodeNav = {
        hubTab,
        selectedCsLessonId,
        langId,
        langSubTab,
        selectedTopicId,
        viewingPetProject,
        topicTab,
        practiceKind,
      };
      window.localStorage.setItem(codeNavigationKey(learnerScope), JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }

    if (hubTab === 'languages' && langId) {
      const langObj = PROGRAMMING_LANGUAGES.find((l) => l.id === langId);
      const tObj = langObj?.topics.find((t) => t.id === selectedTopicId);
      if (langObj && tObj) {
        saveLastLearningSpot({
          route: 'learning',
          learningSection: 'code',
          label: `${langObj.name} • ${topicTab === 'practice' ? 'Практика' : 'Теория'}`,
          subtitle: tObj.title,
        },learnerScope);
      } else if (langObj) {
        saveLastLearningSpot({
          route: 'learning',
          learningSection: 'code',
          label: `Программирование • ${langObj.name}`,
          subtitle:
            langSubTab === 'progress'
              ? 'Дерево развития и файлы'
              : langSubTab === 'product'
                ? 'Сборка продукта'
                : 'Список тем курса',
        },learnerScope);
      }
    } else if (hubTab && hubTab !== 'languages') {
      const sec = CS_HUB_SECTIONS.find((s) => s.id === hubTab);
      const lesson = selectedCsLessonId
        ? ALL_CS_LESSONS.find((l) => l.id === selectedCsLessonId)
        : null;
      if (sec) {
        saveLastLearningSpot({
          route: 'learning',
          learningSection: 'code',
          label: sec.title,
          subtitle: lesson ? lesson.title : 'Обзор раздела',
        },learnerScope);
      }
    }
  }, [hubTab, selectedCsLessonId, langId, langSubTab, selectedTopicId, viewingPetProject, topicTab, learnerScope, practiceKind]);

  const baseLanguage = useMemo(
    () => (langId ? PROGRAMMING_LANGUAGES.find((l) => l.id === langId) ?? null : null),
    [langId],
  );

  const customPresetsForLang = useMemo(
    () => (baseLanguage ? customPresetsMap[baseLanguage.id] ?? [] : []),
    [baseLanguage, customPresetsMap],
  );

  const savedPetIdForLang = baseLanguage ? selectedPetMap[baseLanguage.id] ?? null : null;
  const activeCustomPreset = useMemo(
    () =>
      savedPetIdForLang
        ? customPresetsForLang.find((p) => p.id === savedPetIdForLang) ?? null
        : null,
    [customPresetsForLang, savedPetIdForLang],
  );
  const activePetProject = useMemo(
    () =>
      baseLanguage
        ? activeCustomPreset ?? (savedPetIdForLang === 'default:'+baseLanguage.id
          ? { ...baseLanguage.petProject, id: savedPetIdForLang, domain: 'Базовый маршрут', level: 'Средний+' as const, recommendedAddonIds: [] }
          : getActivePetProject(baseLanguage, savedPetIdForLang, learnerScope))
        : null,
    [baseLanguage, activeCustomPreset, savedPetIdForLang, learnerScope],
  );

  const langAddons = useMemo(
    () => (baseLanguage ? getAddonsForLanguage(baseLanguage.id) : []),
    [baseLanguage],
  );

  const selectedAddonIds = useMemo(
    () => (baseLanguage ? selectedAddonsMap[baseLanguage.id] ?? [] : []),
    [baseLanguage, selectedAddonsMap],
  );

  const merged = useMemo(() => {
    if (!baseLanguage) return null;
    return mergeLanguageWithAddons(baseLanguage, selectedAddonIds, activePetProject);
  }, [baseLanguage, selectedAddonIds, activePetProject]);

  const language = merged?.mergedLanguage ?? null;
  const addonByTopicId = merged?.addonByTopicId ?? {};
  const selectedAddons = merged?.selectedAddons ?? [];

  const topic = useMemo(
    () =>
      language && selectedTopicId
        ? language.topics.find((t) => t.id === selectedTopicId) ?? null
        : null,
    [language, selectedTopicId],
  );

  const activeTopicAddon = topic ? addonByTopicId[topic.id] ?? null : null;

  const projectScope: ProjectScope | null = baseLanguage && activePetProject ? { learnerScope, projectId: activePetProject.id } : null;
  const routePlan=useMemo(()=>baseLanguage&&activePetProject?(getCustomProjectRoute(activeCustomPreset)??getProjectRoute(baseLanguage.id,activePetProject.id)):null,[baseLanguage,activeCustomPreset,activePetProject]);
  const mappedRoute=routePlan&&topic?getProjectRouteMilestoneForTopic(routePlan,topic.id):null;
  const routeExtension=routePlan&&topic?routePlan.topicExtensions?.[topic.id]:undefined;
  const projectPractice=Boolean(mappedRoute&&practiceKind==='project');
  function optionalForRoute(t:ProgTopic) {return routePlan?!getProjectRouteMilestoneForTopic(routePlan,t.id):isTopicOptionalForProject(t,activePetProject);}
  const routeSummary=useMemo(()=>{
    void routeRevision;
    if(!routePlan||!projectScope)return null;
    try{return getRouteState(routePlan,projectScope);}catch{return null;}
    // Route and project identity remain stable throughout edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[routePlan,projectScope?.projectId,learnerScope,routeRevision]);
  useEffect(()=>{
    if(!routePlan||!projectScope)return;
    const refresh=(event:Event)=>{
      if(event.type===PROJECT_ROUTE_CHANGED_EVENT){
        const detail=(event as CustomEvent<Partial<ProjectScope>>).detail;
        if(detail&&(detail.projectId!==projectScope.projectId||detail.learnerScope!==learnerScope))return;
      }
      setRouteRevision(v=>v+1);
    };
    window.addEventListener(PROJECT_ROUTE_CHANGED_EVENT,refresh);
    window.addEventListener('storage',refresh);
    window.addEventListener('focus',refresh);
    return()=>{window.removeEventListener(PROJECT_ROUTE_CHANGED_EVENT,refresh);window.removeEventListener('storage',refresh);window.removeEventListener('focus',refresh);};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[routePlan,projectScope?.projectId,learnerScope]);
  // A direct lesson link is not an implicit enrollment in a pet project. Reuse
  // the existing standalone navigation marker so reload/return restore it.
  const goalFreeLesson = !activePetProject && !choosingPetProject && Boolean(topic) && langSubTab==='learn' && practiceKind==='standalone' && !viewingPetProject;
  const needsPetSelection = Boolean(baseLanguage && (choosingPetProject || (!activePetProject && !goalFreeLesson)));
  const editorScope = projectScope ?? (goalFreeLesson ? {learnerScope,projectId:'standalone:lesson'} : null);
  const editorIdentity: DraftIdentity | null = editorScope && language && topic && !needsPetSelection && !projectPractice && hubTab==='languages' ? {...editorScope, langId: language.id, topicId: topic.id} : null;
  const editorKey = editorIdentity ? draftIdentityKey(editorIdentity) : '';
  const [editorDraft, setEditorDraft] = useState<CodeDraft>(()=>createCodeDraft(''));
  const {code, hintStep, hintTotal, hintNote, revealedSolution: hintRevealedSolution} = editorDraft;
  const editorRef = useRef<CodeDraft>(editorDraft);
  const contextRef = useRef<DraftIdentity | null>(null);
  const modeRef = useRef<PracticeMode>('build');
  const pendingCheck = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<'idle' | 'pass' | 'fail' | 'review' | 'manual'>('idle');
  const [feedback, setFeedback] = useState('');
  const [sqlResult, setSqlResult] = useState<SqlRunResult | null>(null);
  const [runLog, setRunLog] = useState<SandboxRunResult | null>(null);
  const [running, setRunning] = useState(false);

  // Mode drafts and last-selected mode are independent from the checked project file.
  function cancelCheck() {
    pendingCheck.current?.abort();
    pendingCheck.current = null;
    setRunning(false);
  }
  function clearCheckFeedback() {
    cancelCheck();
    setStatus('idle');
    setFeedback('');
    setSqlResult(null);
    setRunLog(null);
    setLastEngine('');
  }
  function updateDraft(patch: Partial<CodeDraft> | ((previous: CodeDraft) => CodeDraft)) {
    const identity = contextRef.current;
    if (!identity || draftIdentityKey(identity)!==editorKey) return;
    const next = typeof patch==='function' ? patch(editorRef.current) : {...editorRef.current,...patch};
    editorRef.current = next;
    setEditorDraft(next);
    try {
      saveCodeDraft(identity,modeRef.current,next);
      setDraftStorage('saved');
      setStorageNotice('');
    } catch (error) {
      setDraftStorage('session');
      setStorageNotice('Черновик сохранён только в этой вкладке. Освободите место или скопируйте код перед закрытием. ' + (error instanceof Error ? error.message : 'Хранилище недоступно.'));
    }
  }
  function defaultCode(mode: PracticeMode, file: SavedCodeFile | null) {
    if (!language || !topic) return '';
    return mode === 'build' && file ? file.code : buildPracticeModeVariant(language.id,topic,language.petProject.title,mode).starterCode;
  }
  function activateDraft(identity: DraftIdentity, mode: PracticeMode, file: SavedCodeFile | null) {
    let next = createCodeDraft(defaultCode(mode,file));
    let state: 'new'|'saved'|'session' = 'new';
    try {
      const restored = readCodeDraft(identity,mode);
      if (restored) { next=restored; state=isCodeDraftInMemoryOnly(identity,mode)?'session':'saved'; }
      if(state==='session')setStorageNotice('Этот черновик пока находится только в памяти вкладки. Скопируйте код или освободите место.');
    } catch (error) {
      state='session';
      setStorageNotice(error instanceof Error ? error.message : 'Не удалось прочитать черновик.');
    }
    editorRef.current=next;
    modeRef.current=mode;
    setEditorDraft(next);
    setPracticeMode(mode);
    setDraftStorage(state);
  }
  useLayoutEffect(() => {
    pendingCheck.current?.abort();
    pendingCheck.current=null;
    contextRef.current=editorIdentity;
    setRunning(false);
    setStatus('idle');
    setFeedback('');
    setRunLog(null);
    setSqlResult(null);
    setLastEngine('');
    setSavedFile(null);
    setCarriedFromFile(null);
    if (!editorIdentity || !language || !topic) return;
    let file: SavedCodeFile | null = null;
    let mode: PracticeMode = 'build';
    try {
      file=projectScope?getProjectFile(language.id,topic.id,projectScope):null;
      setSavedFile(file);
      mode=readCodeMode(editorIdentity);
      if (projectScope && !file && language.id!=='sql' && !topic.addonId) {
        const previous=getPreviousWorkingFile(language,language.topics.findIndex(t=>t.id===topic.id),projectScope);
        setCarriedFromFile(previous?.filename ?? null);
      }
    } catch(error) { setStorageNotice(error instanceof Error?error.message:'Хранилище проекта недоступно.'); }
    activateDraft(editorIdentity,mode,file);
    return () => { pendingCheck.current?.abort();pendingCheck.current=null;contextRef.current=null; };
    // Stable project/topic identity is intentional: changing the goal's label
    // must not reload or erase its already-open document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorKey]);

  const filteredTopics = useMemo(() => {
    if (!language) return [];
    const base = hideOptional
      ? language.topics.filter((t) => !optionalForRoute(t))
      : language.topics;
    if (!search.trim()) return base;
    const q = search.trim().toLowerCase();
    const langKws = EDUCATIONAL_KEYWORDS.programmingLangs[language.id] ?? [];
    return base.filter((t) => {
      const addon = addonByTopicId[t.id];
      return (
        t.title.toLowerCase().includes(q) ||
        t.level.toLowerCase().includes(q) ||
        Boolean(t.masteryGroup && t.masteryGroup.toLowerCase().includes(q)) ||
        Boolean(addon && addon.name.toLowerCase().includes(q)) ||
        langKws.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [language, search, addonByTopicId, hideOptional, activePetProject, routePlan]);

  const coreFilteredTopics = useMemo(
    () => filteredTopics.filter((t) => !t.addonId),
    [filteredTopics],
  );
  const addonFilteredTopics = useMemo(
    () => filteredTopics.filter((t) => Boolean(t.addonId)),
    [filteredTopics],
  );

  const optionalTopicsCount = useMemo(() => {
    if (!language || !activePetProject) return 0;
    return language.topics.filter((t) => optionalForRoute(t)).length;
  }, [language, activePetProject, routePlan]);

  // Общее количество тем по всем языкам (база + выбранные дополнения) + главы CS
  const totalVisibleLangTopics = useMemo(() => {
    return PROGRAMMING_LANGUAGES.reduce((sum, lang) => {
      const ids = selectedAddonsMap[lang.id] ?? [];
      const extraCount = getAddonsForLanguage(lang.id)
        .filter((a) => ids.includes(a.id))
        .reduce((s, a) => s + a.topics.length, 0);
      return sum + lang.topics.length + extraCount;
    }, 0);
  }, [selectedAddonsMap]);

  // Точный подсчёт пройденных тем по всем языкам (база + выбранные дополнения) и по CS-разделам
  const langSolvedCount = useMemo(() => {
    const validIds = new Set<string>();
    for (const lang of PROGRAMMING_LANGUAGES) {
      for (const t of lang.topics) validIds.add(t.id);
      const ids = selectedAddonsMap[lang.id] ?? [];
      for (const a of getAddonsForLanguage(lang.id)) {
        if (ids.includes(a.id)) {
          for (const t of a.topics) validIds.add(t.id);
        }
      }
    }
    return solvedIds.filter((id) => validIds.has(id)).length;
  }, [solvedIds, selectedAddonsMap]);

  const csSolvedCount = ALL_CS_LESSONS.filter((l) => solvedIds.includes(l.id)).length;
  const totalAllCount = totalVisibleLangTopics + ALL_CS_LESSONS.length;
  const totalAllSolved = langSolvedCount + csSolvedCount;

  function openLanguage(nextLangId: ProgLangId) {
    clearCheckFeedback();setProductReturn(null);setProductPreviewRequest(null);
    setHubTab('languages');
    setLangId(nextLangId);
    setLangSubTab(null);
    setSelectedTopicId(null);
    setViewingPetProject(false);
    setPracticeKind('project');
    setSearch('');
    setHideOptional(false);
    setChoosingPetProject(!selectedPetMap[nextLangId]);
  }

  function handleSelectPetProject(projectId: string) {
    if (!baseLanguage) return;
    try {
      saveSelectedPetProjectId(baseLanguage.id, projectId, learnerScope);
      setStorageNotice('');
    } catch (error) {
      setStorageNotice(error instanceof Error ? error.message : 'Не удалось сохранить выбор цели.');
      return;
    }
    const resumeRequestedTopic = !activePetProject && Boolean(selectedTopicId);
    clearCheckFeedback();
    setSelectedPetMap(prev => ({ ...prev, [baseLanguage.id]: projectId }));
    setChoosingPetProject(false);
    setPracticeKind('project');
    setLangSubTab(resumeRequestedTopic ? 'learn' : null);
    if (!resumeRequestedTopic) setSelectedTopicId(null);
    setViewingPetProject(false);
  }

  function openNewCustomPresetChat() {
    if (!baseLanguage || customPresetsForLang.length >= MAX_CUSTOM_PET_PRESETS) return;
    const draft = createNewCustomPresetDraft(baseLanguage, customPresetsForLang.length);
    setChatEditingExisting(false);
    setChatModalPreset(draft);
  }

  function openEditCustomPresetChat(preset: CustomPetPreset) {
    setChatEditingExisting(true);
    setChatModalPreset(preset);
  }

  function handleSaveCustomPreset(preset: CustomPetPreset) {
    if (!baseLanguage) return;
    try {
      const updatedList = saveCustomPreset(preset, learnerScope);
      setCustomPresetsMap(prev => ({ ...prev, [baseLanguage.id]: updatedList }));
      setChatModalPreset(null);
      // Editing the current goal keeps the open document, because its ID did not change.
      setStorageNotice('');
      if (selectedPetMap[baseLanguage.id] !== preset.id) handleSelectPetProject(preset.id);
    } catch (error) {
      setStorageNotice(error instanceof Error ? error.message : 'Не удалось сохранить цель.');
      throw error;
    }
  }

  function handleDeleteCustomPreset(presetId: string, confirmed = false) {
    if (!baseLanguage) return;
    if (!confirmed&&!window.confirm('Перенести цель в архив? Её файлы и черновики сохранятся, цель можно восстановить из списка архива.')) return;
    try {
      const updatedList = deleteCustomPreset(baseLanguage.id, presetId, learnerScope);
      setCustomPresetsMap(prev => ({ ...prev, [baseLanguage.id]: updatedList }));
      if (chatModalPreset?.id === presetId) setChatModalPreset(null);
      if (selectedPetMap[baseLanguage.id] === presetId) {
        saveSelectedPetProjectId(baseLanguage.id, '', learnerScope);
        setSelectedPetMap(prev => { const copy={...prev}; delete copy[baseLanguage.id]; return copy; });
        clearCheckFeedback();
        setSelectedTopicId(null);
        setLangSubTab(null);
        setViewingPetProject(false);
        setChoosingPetProject(true);
      }
      setStorageNotice('');
    } catch (error) {
      setStorageNotice(error instanceof Error ? error.message : 'Не удалось архивировать цель.');
      if(confirmed)throw error;
    }
  }

  function handleRestorePreset(presetId: string) {
    if (!baseLanguage) return;
    try {
      const updatedList=restoreCustomPreset(baseLanguage.id,presetId,learnerScope);
      setCustomPresetsMap(prev=>({...prev,[baseLanguage.id]:updatedList}));
      setStorageNotice('');
    } catch(error) { setStorageNotice(error instanceof Error?error.message:'Не удалось восстановить цель.'); }
  }

  function handleToggleAddon(addonId: string) {
    if (!baseLanguage) return;
    try {
      const nextIds = toggleAddonId(baseLanguage.id, addonId, learnerScope);
      setSelectedAddonsMap((prev) => ({ ...prev, [baseLanguage.id]: nextIds }));
      setStorageNotice('');
    } catch(error) { setStorageNotice(error instanceof Error?error.message:'Не удалось сохранить дополнения.'); }
  }

  function openTopic(topicId: string, initialTab: TopicTab = 'theory', kind: PracticeKind = 'project') {
    if (!language?.topics.some(t=>t.id===topicId)) return;
    clearCheckFeedback();setProductReturn(null);setProductPreviewRequest(null);
    setViewingPetProject(false);
    setChoosingPetProject(false);
    setLangSubTab('learn');
    setSelectedTopicId(topicId);
    setTopicTab(initialTab);
    setPracticeKind(kind);
  }

  function openRouteCheckpoint(milestoneId:string) {
    if(!routePlan||!language)return;
    const milestone=routePlan.milestones.find(stage=>stage.id===milestoneId);
    const target=milestone?.topicIds.find(id=>language.topics.some(t=>t.id===id));
    if(target)openTopic(target,'practice','project');
  }
  function changePracticeKind(kind:PracticeKind) {
    clearCheckFeedback();
    setPracticeKind(kind);
    setTopicTab('practice');
  }
  function focusWorkspace() {
    requestAnimationFrame(()=>{
      const anchor=focusAnchor.current;
      if(anchor){anchor.focus({preventScroll:true});anchor.scrollIntoView({block:'start',behavior:'instant'});}
    });
  }
  function showProduct(preview=false) {
    if(!projectScope||!topic)return;
    cancelCheck();
    setProductReturn({projectId:projectScope.projectId,learnerScope,topicId:topic.id,tab:topicTab,kind:practiceKind});
    setProductPreviewRequest(preview&&routePlan?JSON.stringify([learnerScope,projectScope.projectId]):null);
    setSelectedTopicId(null);setLangSubTab('product');
    focusWorkspace();
  }
  function returnFromProduct() {
    setProductPreviewRequest(null);setProductReturn(null);
    if(productReturn&&productReturn.learnerScope===learnerScope&&productReturn.projectId===projectScope?.projectId&&language?.topics.some(t=>t.id===productReturn.topicId)){
      openTopic(productReturn.topicId,productReturn.tab,productReturn.kind);
      focusWorkspace();
    }else setLangSubTab('learn');
  }
  function openPractice() {
    setTopicTab('practice');
    focusWorkspace();
  }
  function continueRoute() {
    if(!routePlan)return;
    const index=Math.min(routeSummary?.nextIndex??0,routePlan.milestones.length-1);
    if(routePlan.milestones[index])openRouteCheckpoint(routePlan.milestones[index].id);
  }

  function handleChangePracticeMode(nextMode: PracticeMode) {
    if (!language || !topic || !editorIdentity || nextMode === modeRef.current) return;
    clearCheckFeedback();
    activateDraft(editorIdentity,nextMode,savedFile);
    try { saveCodeMode(editorIdentity,nextMode); }
    catch(error) { setStorageNotice(error instanceof Error?error.message:'Не удалось сохранить выбранный режим.'); }
  }

  function handleIncrementalHint() {
    if (!language || !topic || pendingCheck.current) return;
    const previous=editorRef.current;
    const res=buildIncrementalHint(language.name,previous.code,topic,previous.hintStep);
    updateDraft({
      hintStep:res.step, hintTotal:res.totalSteps, hintNote:res.note,
      revealedSolution:previous.revealedSolution||res.revealedSolution,
    });
    setStatus('idle');
    setFeedback('');
  }

  function saveCheckedFile(verification: 'executed'|'manual'|'type-checked', checked: CodeDraft, mode: PracticeMode, detail: string, quality: 2|3|4) {
    if (!language || !topic || (!projectScope && !(goalFreeLesson && editorIdentity))) return;
    try {
      const assisted=checked.revealedSolution || mode==='refactor' || verification==='manual';
      if (projectScope) {
        setSavedFile(saveProjectFile(language,topic,Math.max(0,topicIndex),checked.code,projectScope,{verification,assisted}));
      } else if (editorIdentity) {
        // A verified, isolated exercise is a learner draft, not a portfolio file or milestone.
        saveCodeDraft(editorIdentity,mode,checked);
        setDraftStorage('saved');
      }
      try {
        gradeCodeTopicSrs(language.id,topic.id,quality,assisted,learnerScope);
        setSrsVersion(v=>v+1);
      } catch(error) { setStorageNotice('Решение сохранено, но расписание повторений не записано. '+(error instanceof Error?error.message:'')); }
      onSolve(topic.id);
      setStatus(verification==='manual'?'manual':'pass');
      setFeedback(detail);
    } catch(error) {
      setStatus('fail');
      setFeedback('Проверка завершена, но решение не сохранено. Прогресс не отмечен. '+(error instanceof Error?error.message:'Хранилище недоступно.'));
    }
  }

  async function handleCheck() {
    if (!language || !topic || !editorIdentity || (!projectScope && !goalFreeLesson) || pendingCheck.current) return;
    const snapshot=editorRef.current, mode=modeRef.current;
    if (!snapshot.code.trim()) { setStatus('fail');setFeedback('Редактор пуст — напишите решение.');return; }
    if (mode==='refactor') {
      const normalize=(text:string)=>text.replace(/^\s*(?:#|\/\/|--).*$/gm,'').replace(/\s+/g,'');
      if(normalize(snapshot.code)===normalize(topic.solutionCode)) {
        setStatus('fail');setFeedback('Рефакторинг требует реального изменения кода, не только готового эталона или комментария. Сохраните поведение и улучшите структуру.');return;
      }
    }
    clearCheckFeedback();
    const controller=new AbortController();
    pendingCheck.current=controller;
    setRunning(true);
    const stillCurrent=()=>pendingCheck.current===controller && !controller.signal.aborted && editorRef.current===snapshot;
    try {
      if (activeTopicAddon) {
        if (!stillCurrent()) return;
        setLastEngine('Самостоятельная проверка');
        setStatus('review');
        setFeedback('Задание использует внешнюю библиотеку или сервер. Spriq не выполнял этот код. Запустите собственный учебный проект и сравните результат с условием.');
        return;
      }
      if (language.id==='sql') {
        const sqlRes=await checkProgrammingSql(snapshot.code,topic,controller.signal);
        if (!stillCurrent()) return;
        setSqlResult(sqlRes);
        setLastEngine('SQLite WASM');
        if (sqlRes.verification!=='executed' || sqlRes.referenceError || (sqlRes.ok && sqlRes.matchesExpected===undefined)) {
          setStatus('review');
          setFeedback(sqlRes.verificationNote || sqlRes.referenceError || sqlRes.error || 'Для этого задания нет проверяемой выборки или SQLite недоступен. Автоматический зачёт не выдан.');
        } else if (sqlRes.ok && sqlRes.matchesExpected===true) {
          saveCheckedFile('executed',snapshot,mode,(sqlRes.verificationNote||'Результат SQLite совпал с эталонной выборкой на учебном наборе данных.'),4);
        } else {
          setStatus('fail');
          setFeedback(sqlRes.verificationNote || (sqlRes.ok?'Запрос выполнился, но строки или их требуемый порядок отличаются от эталона.':('Ошибка SQL: '+(sqlRes.error||'проверьте запрос'))));
        }
        return;
      }
      const res=await checkCodeWithAi(language.id,snapshot.code,topic,{testCode:topic.testCode,signal:controller.signal});
      if (!stillCurrent()) return;
      setRunLog(res.run??null);
      setLastEngine(res.engine);
      if (res.passed) saveCheckedFile(res.verification==='type-check'?'type-checked':'executed',snapshot,mode,res.feedback,res.verification==='tests'||res.verification==='type-check'?4:3);
      else {
        setStatus(res.manualReviewAvailable?'review':'fail');
        setFeedback(res.feedback);
      }
    } catch (error) {
      if (!stillCurrent()) return;
      setStatus('review');
      setFeedback('Среда проверки недоступна, код не зачтён автоматически. '+(error instanceof Error?error.message:'Повторите позже.'));
    } finally {
      if (pendingCheck.current===controller) { pendingCheck.current=null;setRunning(false); }
    }
  }

  function handleManualReview() {
    if (status!=='review' || !editorIdentity || !editorRef.current.code.trim() || pendingCheck.current) return;
    if (!window.confirm('Вы самостоятельно проверили решение в отдельной учебной среде и получили требуемый результат? Spriq не подтверждал работу этого кода автотестами.')) return;
    saveCheckedFile('manual',editorRef.current,modeRef.current,'Отмечено по вашей самостоятельной проверке. Автоматический зачёт не выдавался.',2);
  }

  const solvedInLang = language
    ? language.topics.filter((t) => solvedIds.includes(t.id)).length
    : 0;
  const topicIndex =
    language && topic ? language.topics.findIndex((t) => t.id === topic.id) : -1;
  const dueTopicIds = useMemo(() => {
    void srsVersion;
    return language ? getDueCodeTopicIds(language.id,language.topics.map(t=>t.id),learnerScope) : [];
  }, [language, learnerScope, srsVersion]);
  const hintPreview = language && topic && hintStep >= 3 ? buildIncrementalHint(language.name,code,topic,hintStep-1).nextCode : '';
  const archivedPresets = useMemo(()=>{void customPresetsMap;return baseLanguage ? getArchivedCustomPresetsForLang(baseLanguage.id,learnerScope) : [];},[baseLanguage,learnerScope,customPresetsMap]);
  const orphanGoal=useMemo(()=>baseLanguage?getLegacyOrphanPetProject(baseLanguage,learnerScope):null,[baseLanguage,learnerScope]);
  const verificationContract=topic?getProgrammingVerification(topic.id):undefined;
  const workshop = topic ? CORE_WORKSHOPS[topic.id] : undefined;
  const masteryCase = topic ? MASTERY_CASES[topic.id] : undefined;
  const addonLab = topic ? ADDON_LABS[topic.id] : undefined;
  const addonCase = topic ? ADDON_CASES[topic.id] : undefined;
  const practiceVariant=useMemo(()=>language&&topic?buildPracticeModeVariant(language.id,topic,language.petProject.title,practiceMode):null,[language,topic,practiceMode]);
  const expandedTheory = useMemo(()=>
    language && topic
      ? getExpandedTheory(
          language,
          topic,
          topicIndex + 1,
          language.topics.length,
          activeTopicAddon
            ? { name: activeTopicAddon.name, sources: activeTopicAddon.sources }
            : undefined,
        )
      : null, [language,topic,topicIndex,activeTopicAddon]);

  const isTopicOptional = Boolean(
    topic && optionalForRoute(topic),
  );

  const breadcrumbs: BreadcrumbItem[] = [
    {
      label: 'Программирование',
      onClick: () => {
        setHubTab(null);
        setLangId(null);
        setLangSubTab(null);
        setSelectedTopicId(null);
        setSelectedCsLessonId(null);
      },
    },
  ];
  if (hubTab === 'languages') {
    breadcrumbs.push({
      label: 'Языки',
      onClick: () => {
        setLangId(null);
        setLangSubTab(null);
        setSelectedTopicId(null);
      },
    });
    if (baseLanguage) {
      breadcrumbs.push({
        label: baseLanguage.name,
        onClick: () => {
          setLangSubTab(null);
          setSelectedTopicId(null);
          setViewingPetProject(false);
          setChoosingPetProject(false);
        },
      });
      if (langSubTab) {
        breadcrumbs.push({
          label:
            langSubTab === 'learn'
              ? 'Обучение'
              : langSubTab === 'progress'
                ? 'Прогресс'
                : 'Продукт',
          onClick: () => setSelectedTopicId(null),
        });
      }
      if (topic) breadcrumbs.push({ label: topic.title });
    }
  } else if (hubTab) {
    const sec = CS_HUB_SECTIONS.find((s) => s.id === hubTab);
    if (sec) breadcrumbs.push({ label: sec.title, onClick: () => setSelectedCsLessonId(null) });
  }

  const focusedCode=hubTab==='languages'&&!!language&&!needsPetSelection&&(!!topic||langSubTab==='product');
  const currentProductReturn=langSubTab==='product'&&productReturn?.learnerScope===learnerScope&&productReturn?.projectId===projectScope?.projectId&&productReturn;
  return (
    <div className={'code-workspace learning-workspace'+(focusedCode?' code-focused':'')}>
      {hubTab !== null && <Breadcrumbs items={breadcrumbs} />}
      {learnerScope!=='guest'&&hubTab==='languages'&&!baseLanguage&&<p className="card-subtle" style={{fontSize:13,marginBottom:12,color:'var(--text-secondary)'}}>Проекты и черновики аккаунта отделены от гостевого режима. Старые локальные проекты доступны в гостевом режиме, автоматически они не переносятся.</p>}
      {storageNotice && <div className="card-subtle" role="alert" style={{marginBottom:12,borderColor:'var(--warning-border)',background:'var(--warning-soft)',overflowWrap:'anywhere'}}><AlertCircle size={16}/> {storageNotice} <button type="button" className="btn btn-ghost btn-sm" onClick={()=>setStorageNotice('')}>Закрыть</button></div>}
      {hubTab===null?<header className="learning-page-hero">
        <div className="learning-page-hero-copy">
          <span className="learning-kicker"><Code2 size={17}/> ИНЖЕНЕРНАЯ ПРОГРАММА</span><h1 className="page-title">Программирование</h1>
          <p className="page-subtitle">
            7 языков · {TOTAL_PROG_TOPICS} базовых тем и дополнения · алгоритмы, ООП/SOLID, паттерны, системный дизайн.
          </p>
        </div>
        <div className="learning-score code-score">
          <strong className="tabular">{totalAllSolved}<small>/{totalAllCount}</small></strong><span>Освоено глав</span><LearningProgress aria-label="Освоено глав программирования" max={Math.max(1,totalAllCount)} value={totalAllSolved}/>
        </div>
      </header> : <header className={'code-context'+(focusedCode?' code-context-compact':'')}>
        <div>
          {!focusedCode&&<span className="learning-kicker"><Code2 size={14} aria-hidden="true" /> ПРОГРАММИРОВАНИЕ</span>}
          <h1 className="page-title">{hubTab === 'languages' ? (baseLanguage?.name ?? 'Языки программирования') : (CS_HUB_SECTIONS.find(s => s.id === hubTab)?.title ?? 'Инженерные направления')}</h1>
        </div>
        <div className="code-context-badges">
          {!focusedCode&&language?.id === 'sql' && <span className="badge badge-info"><Database size={12} /> SQLite WASM</span>}
          {language&&!focusedCode&&<span className="badge badge-accent tabular">{solvedInLang}/{language.topics.length} тем</span>}
          {hubTab === 'languages' && baseLanguage && onOpenInterview && <button
            type="button" ref={interviewLinkRef} className="btn btn-secondary btn-sm"
            data-testid="code-open-interview" aria-label={`Тренажёр собеседований: ${baseLanguage.name}`}
            onClick={() => onOpenInterview({ langId: baseLanguage.id, langSubTab, selectedTopicId,
              topicTab, practiceKind, viewingPetProject, choosingPetProject })}
          ><Briefcase size={15} aria-hidden="true" /> {focusedCode?'Собеседования':'Тренажёр собеседований'}</button>}
        </div>
      </header>}

      {/* Главное меню вкладки «Программирование» (6 разделов) */}
      {hubTab === null && (
        <CodeHubMenu
          langSolvedCount={langSolvedCount}
          totalVisibleLangTopics={totalVisibleLangTopics}
          solvedIds={solvedIds}
          onOpenLanguages={() => {
            setHubTab('languages');
            setLangId(null);
            setLangSubTab(null);
            setSelectedTopicId(null);
            setViewingPetProject(false);
          }}
          onOpenCsSection={(id) => {
            setHubTab(id);
            setSelectedCsLessonId(null);
          }}
        />
      )}

      {/* Не-языковые разделы (Алгоритмы, Принципы, Паттерны, Системный дизайн, Инженерная практика) */}
      {hubTab !== null && hubTab !== 'languages' && (
        <CsHubSection
          section={hubTab}
          selectedLessonId={selectedCsLessonId}
          solvedIds={solvedIds}
          onSelectLesson={setSelectedCsLessonId}
          onBackToHub={() => {
            setHubTab(null);
            setSelectedCsLessonId(null);
          }}
          onSolve={onSolve}
        />
      )}

      {/* Шаг 1 в «Языках программирования»: выбор языка */}
      {hubTab === 'languages' && !baseLanguage && (
        <div className="learning-screen-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setHubTab(null)}
            >
              <ArrowLeft size={14} /> К разделам программирования
            </button>
            <span className="badge badge-accent tabular">
              7 языков • {TOTAL_PROG_TOPICS} базовых тем
            </span>
          </div>

          <h2 className="section-title">Выберите язык программирования</h2>
          <div className="grid-3 code-language-grid">
            {PROGRAMMING_LANGUAGES.map((lang) => {
              const langAddonList = getAddonsForLanguage(lang.id);
              const activeIds = selectedAddonsMap[lang.id] ?? [];
              const activeForLang = langAddonList.filter((a) => activeIds.includes(a.id));
              const extraTopicIds = activeForLang.flatMap((a) => a.topics.map((t) => t.id));
              const totalInLang = lang.topics.length + extraTopicIds.length;
              const done =
                lang.topics.filter((t) => solvedIds.includes(t.id)).length +
                extraTopicIds.filter((id) => solvedIds.includes(id)).length;
              const savedPet = getActivePetProject(lang, selectedPetMap[lang.id] ?? null, learnerScope);

              const topStripe =
                activeForLang.length === 1
                  ? activeForLang[0].color
                  : activeForLang.length > 1
                    ? `linear-gradient(90deg, ${activeForLang.map((a) => a.color).join(', ')})`
                    : undefined;

              return (
                <button
                  key={lang.id}
                  type="button"
                  className="card card-interactive code-language-card"
                  data-testid={`code-language-${lang.id}`} onClick={() => openLanguage(lang.id)}
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    borderColor:
                      activeForLang.length > 0 ? activeForLang[0].border : undefined,
                  }}
                >
                  {topStripe && (
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: 4,
                        background: topStripe,
                      }}
                    />
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 10,
                    }}
                  >
                    <strong className="code-language-title"><span className="learning-track-icon"><Code2 size={19}/></span>{lang.name}</strong>
                    <span className="badge badge-accent mono">
                      {done}/{totalInLang}
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                      marginBottom: 10,
                      lineHeight: 1.45,
                    }}
                  >
                    {lang.tagline}
                  </div>

                  {activeForLang.length > 0 && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                      {activeForLang.map((addon) => (
                        <span
                          key={addon.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: 'var(--surface-subtle)',
                            border: `1px solid ${addon.border}`,
                            color: 'var(--text)',
                          }}
                        >
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: addon.color,
                            }}
                          />
                          {addon.name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      borderTop: '1px solid var(--border)',
                      paddingTop: 10,
                      marginBottom: 10,
                    }}
                  >
                    <Target size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    {savedPet ? savedPet.title : lang.capstoneTitle}
                  </div>

                  <div className="progress-track" role="progressbar" aria-label={`${lang.name}: освоено тем`} aria-valuemin={0} aria-valuemax={totalInLang} aria-valuenow={done}>
                    <div
                      className="progress-fill learning-progress-legacy-fill"
                      style={{
                        width: '100%',
                        transform: `scaleX(${Math.max(0, Math.min(1, done / Math.max(1, totalInLang)))})`,
                        background:
                          activeForLang.length > 0 ? activeForLang[0].color : undefined,
                      }}
                    />
                  </div>
                  <div className="exam-topic-foot"><span>К учебной программе</span><ArrowRight size={17}/></div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Выбор целевого пет-проекта */}
      {hubTab === 'languages' && baseLanguage && needsPetSelection && (
        <div className="learning-screen-panel" data-testid="code-goal-picker">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 16,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (activePetProject) {
                  setChoosingPetProject(false);
                } else {
                  setLangId(null);
                  setChoosingPetProject(false);
                }
              }}
            >
              <ArrowLeft size={14} />{' '}
              {activePetProject ? `Назад к ${baseLanguage.name}` : 'Все языки'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" data-testid="code-diagnostic" ref={diagnosticLaunchRef} onClick={()=>setShowDiagnostic(true)}>
              <Compass size={15}/> Проверка знаний
            </button>
            <span className="badge badge-warning">
              <Target size={12} /> 5 готовых + до {MAX_CUSTOM_PET_PRESETS} своих • {baseLanguage.name}
            </span>
          </div>

          <div style={{ marginBottom: 18 }}>
            <div
              className="mono"
              style={{
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--text-muted)',
                marginBottom: 4,
              }}
            >
              Языки программирования / {baseLanguage.name}
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', margin: '0 0 6px' }}>
              Выберите целевой пет-проект для курса {baseLanguage.name}
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: 0, maxWidth: 740 }}>
              {topic && !activePetProject
                ? <>После выбора откроется урок «{topic.title}». На этом проекте вы будете применять материал курса.</>
                : <>Выбор сохраняется на этом устройстве отдельно для вашего профиля. Выберите готовый маршрут или опишите свою идею в мастере цели. Код и черновики каждого проекта хранятся отдельно. Можно создать до {MAX_CUSTOM_PET_PRESETS}{' '} активных пользовательских целей, архивировать и восстановить их.</>}
            </p>
          </div>

          {/* Пользовательские пресеты (до 2 одновременно) */}
          <div className="card" style={{ marginBottom: 20, borderColor: 'var(--accent-border)', background: 'var(--accent-soft)' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                marginBottom: customPresetsForLang.length > 0 ? 12 : 0,
              }}
            >
              <div>
                <strong style={{ fontSize: 15.5, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Sparkles size={16} color="var(--accent)" />
                  Ваши собственные цели ({customPresetsForLang.length} / {MAX_CUSTOM_PET_PRESETS})
                </strong>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Локальный мастер уточнит задачу, сформирует паспорт и план проекта. Вы сможете редактировать их; учебные задания проверяются отдельно.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={customPresetsForLang.length >= MAX_CUSTOM_PET_PRESETS}
                data-testid="code-new-goal" onClick={openNewCustomPresetChat}
                title={
                  customPresetsForLang.length >= MAX_CUSTOM_PET_PRESETS
                    ? 'Достигнут лимит 2 пресетов — скорректируйте или удалите один из существующих'
                    : 'Открыть мастер создания новой цели'
                }
              >
                <MessageSquarePlus size={15} />{' '}
                {customPresetsForLang.length >= MAX_CUSTOM_PET_PRESETS
                  ? 'Лимит пресетов (2/2)'
                  : 'Описать свою идею'}
              </button>
            </div>

            {customPresetsForLang.length > 0 && (
              <div className="grid-2" style={{ gap: 12 }}>
                {customPresetsForLang.map((preset) => {
                  const isCurrent = savedPetIdForLang === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className="card"
                      style={{
                        borderColor: isCurrent ? 'var(--accent)' : 'var(--border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        padding: 16,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-accent mono">Пресет {preset.slotIndex + 1}</span>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          <span className="badge badge-info">{preset.domain}</span>
                          {isCurrent && (
                            <span className="badge badge-success">
                              <CheckCircle2 size={11} /> Выбран
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>{preset.title}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                        {preset.summary}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          data-testid={`code-goal-${preset.id}`} onClick={() => handleSelectPetProject(preset.id)}
                        >
                          {isCurrent ? 'Продолжить' : 'Выбрать'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          data-testid={`code-edit-goal-${preset.id}`} onClick={() => openEditCustomPresetChat(preset)}
                        >
                          <Pencil size={13} /> Скорректировать
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)', marginLeft: 'auto' }}
                          data-testid={`code-archive-goal-${preset.id}`} onClick={() => handleDeleteCustomPreset(preset.id)}
                          aria-label="Архивировать цель" title="Перенести в архив без удаления файлов"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {archivedPresets.length>0&&<section className="card" style={{marginBottom:18}}>
            <h3 className="section-title">Архив целей ({archivedPresets.length})</h3>
            <p style={{fontSize:13,color:'var(--text-secondary)'}}>Файлы и черновики архивированных целей сохранены. Освободите активный слот для восстановления.</p>
            {archivedPresets.map(preset=><div key={preset.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',borderTop:'1px solid var(--border)',padding:'9px 0'}}><strong>{preset.title}</strong><button className="btn btn-secondary btn-sm" type="button" disabled={customPresetsForLang.length>=MAX_CUSTOM_PET_PRESETS} data-testid={`code-restore-goal-${preset.id}`} onClick={()=>handleRestorePreset(preset.id)}>Восстановить</button></div>)}
          </section>}
          {orphanGoal&&<button type="button" className="card card-interactive" data-testid={`code-goal-${orphanGoal.id}`} onClick={()=>handleSelectPetProject(orphanGoal.id)} style={{marginBottom:12}}><strong>{orphanGoal.title}</strong><p style={{margin:'6px 0 0',color:'var(--text-secondary)',fontSize:13}}>Восстановить доступ к прежним локальным файлам цели.</p></button>}
          <button type="button" className="card card-interactive" data-testid={`code-goal-default:${baseLanguage.id}`} onClick={()=>handleSelectPetProject('default:'+baseLanguage.id)} style={{marginBottom:18,textAlign:'left'}}>
            <strong>Базовый учебный проект: {baseLanguage.petProject.title}</strong>
            <p style={{margin:'6px 0 0',color:'var(--text-secondary)',fontSize:13}}>Полная стандартная программа без дополнительной цели. Прежние файлы без выбранной цели доступны здесь в локальном режиме.</p>
          </button>
          <h3 className="section-title" style={{ fontSize: 13.5, marginBottom: 10 }}>
            Готовые целевые пет-проекты (5)
          </h3>

          <div className="grid-2" style={{ gap: 14 }}>
            {(PET_PROJECTS_CATALOG[baseLanguage.id] ?? []).map((proj) => {
              const isCurrent = savedPetIdForLang === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  data-testid={`code-goal-${proj.id}`} onClick={() => handleSelectPetProject(proj.id)}
                  className="card card-interactive"
                  style={{
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    borderColor: isCurrent ? 'var(--accent)' : undefined,
                    background: isCurrent ? 'var(--accent-soft)' : undefined,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span className="badge badge-info">{proj.domain}</span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="badge">{proj.level}</span>
                      {isCurrent && (
                        <span className="badge badge-success">
                          <CheckCircle2 size={11} /> Выбран
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.3 }}>
                    {proj.title}
                  </div>

                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    {proj.summary}
                  </div>
                  {proj.route&&<span className="badge badge-accent"><GitBranch size={13}/> {proj.route.milestoneCount} связанных этапов · проверяемый учебный MVP</span>}
                  {proj.routeExplanation&&<p style={{margin:0,fontSize:12,color:'var(--text-secondary)'}}>{proj.routeExplanation}</p>}

                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: 18,
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.55,
                    }}
                  >
                    {proj.features.slice(0, 3).map((feat, i) => (
                      <li key={i}>{feat}</li>
                    ))}
                  </ul>

                  {proj.recommendedAddonIds.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Рекомендуемые ветки:
                      </span>
                      {proj.recommendedAddonIds.map((aid) => {
                        const addon = getAddonById(aid);
                        if (!addon) return null;
                        return (
                          <span
                            key={aid}
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '1px 7px',
                              borderRadius: 999,
                              background: 'var(--surface-subtle)',
                              border: `1px solid ${addon.border}`,
                              color: 'var(--text)',
                            }}
                          >
                            {addon.name}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 10,
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: 'var(--accent)',
                    }}
                  >
                    <span>{isCurrent ? 'Оставить этот проект' : 'Выбрать этот проект'}</span>
                    <ArrowRight size={15} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Меню выбранного языка: <Язык> → <Целевой проект> → 4 кнопки */}
      {hubTab === 'languages' &&
        language &&
        !needsPetSelection &&
        !langSubTab &&
        !topic &&
        !viewingPetProject && (
          <div className="learning-screen-panel">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                marginBottom: 16,
              }}
            >
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setLangId(null)}
              >
                <ArrowLeft size={14} /> Все языки
              </button>
              <button type="button" className="btn btn-secondary btn-sm" data-testid="code-diagnostic" ref={diagnosticLaunchRef} onClick={()=>setShowDiagnostic(true)}><Compass size={15}/> Проверка знаний</button>
              <span className="badge badge-accent tabular">
                {solvedInLang} / {language.topics.length} тем
              </span>
            </div>

            <div style={{ marginBottom: 20 }}>
              <div
                className="mono"
                style={{
                  fontSize: 11,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: 'var(--text-muted)',
                  marginBottom: 4,
                }}
              >
                Вкладка «Программирование» → Языки → {language.name}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                <h2 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', margin: 0 }}>
                  {language.name}
                </h2>
                {selectedAddons.map((addon) => (
                  <span
                    key={addon.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 11.5,
                      fontWeight: 600,
                      padding: '2px 9px',
                      borderRadius: 999,
                      background: 'var(--surface-subtle)',
                      border: `1px solid ${addon.border}`,
                      color: 'var(--text)',
                    }}
                  >
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: addon.color,
                      }}
                    />
                    {addon.name}
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: activeCustomPreset ? 'var(--accent-soft)' : 'var(--warning-soft)',
                    border: `1px solid ${activeCustomPreset ? 'var(--accent-border)' : 'var(--warning-border)'}`,
                    fontSize: 14,
                    fontWeight: 600,
                    color: 'var(--text)',
                  }}
                >
                  <Target size={15} color={activeCustomPreset ? 'var(--accent)' : 'var(--warning)'} />
                  {language.petProject.title}
                  {activeCustomPreset && (
                    <span className="badge badge-accent mono" style={{ fontSize: 10 }}>
                      Свой #{activeCustomPreset.slotIndex + 1}
                    </span>
                  )}
                </div>
                {activeCustomPreset && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openEditCustomPresetChat(activeCustomPreset)}
                  >
                    <Pencil size={13} /> Скорректировать цель
                  </button>
                )}
              </div>
            </div>

            {routePlan?<div className="route-summary-card" data-testid="route-summary">
              <div><strong>Ваш накопленный проект · {routeSummary?.reviewedCount??0}/{routePlan.milestones.length} этапов сохранено</strong>
                <p>Автоматически подтверждено: {routeSummary?.completedCount??0}/{routePlan.milestones.length}. Каждый этап добавляет или изменяет ваш настоящий файл. Самостоятельные упражнения и их старые файлы доступны отдельно.</p>
                {routePlan.baseTemplateId&&<p><strong>Шаблон для своей цели:</strong> автотесты подтверждают требования выбранного учебного шаблона, а не все пожелания вашего собственного проекта.</p>}
                {routeSummary?.storageError&&<p role="alert">{routeSummary.storageError}</p>}
                {routeSummary?.versionChanged&&<p>Контракт маршрута обновился; прежние снимки доступны в истории.</p>}
                <LearningProgress aria-label="Подтверждённые этапы маршрута" max={routePlan.milestones.length} value={routeSummary?.completedCount??0}/>
              </div><button type="button" className="btn btn-primary" data-testid="route-continue" onClick={continueRoute}>{(routeSummary?.reviewedCount??0)>=routePlan.milestones.length?'Проверить последний этап':'Продолжить проект'} <ArrowRight size={16}/></button>
            </div>:activeCustomPreset&&<div className="card-subtle" style={{marginBottom:14,fontSize:13}}>Своя цель имеет отдельное пространство файлов и каркас. Пошаговые автоматические тесты проверяют только готовые авторские маршруты; для вашей предметной области используйте собственные файлы или явно выбранный шаблон.</div>}
            <div className="grid-2" style={{ gap: 14 }}>
              <button
                type="button"
                className="card card-interactive"
                data-testid="code-tab-learn" onClick={() => {setProductReturn(null);setProductPreviewRequest(null);setLangSubTab('learn');}}
              >
                <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
                  <BookOpen size={22} />
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                  Обучение
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Полный курс ({language.topics.length} тем
                  {optionalTopicsCount > 0 ? `, ${optionalTopicsCount} опц. для проекта` : ''}):
                  теория уровня книг, internals, вопросы и практика.
                </div>
              </button>

              <button
                type="button"
                className="card card-interactive"
                data-testid="code-tab-progress" onClick={() => {setProductReturn(null);setProductPreviewRequest(null);setLangSubTab('progress');}}
              >
                <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
                  <GitBranch size={22} />
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                  Прогресс
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Дерево развития технологий слева направо, проводник файлов и просмотр кода каждого
                  этапа.
                </div>
              </button>

              <button
                type="button"
                className="card card-interactive"
                data-testid="code-tab-product" onClick={() => setLangSubTab('product')}
              >
                <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
                  <Rocket size={22} />
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                  Продукт
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Сборка и визуализация того, какой рабочий продукт уже получается по вашему последнему
                  коду.
                </div>
              </button>

              <button
                type="button"
                className="card card-interactive"
                data-testid="code-change-goal" onClick={() => setChoosingPetProject(true)}
              >
                <div
                  className="icon-box"
                  style={{
                    marginBottom: 12,
                    background: 'var(--warning-soft)',
                    border: '1px solid var(--warning-border)',
                    color: 'var(--warning)',
                  }}
                >
                  <Target size={22} />
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                  Изменить целевой продукт
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Выбрать другой проект из 5 готовых вариантов или настроить до {MAX_CUSTOM_PET_PRESETS}{' '}
                  своих пресетов в чате с ИИ.
                </div>
              </button>
            </div>
          </div>
        )}

      {/* Подвкладки выбранного языка: Обучение / Прогресс / Продукт */}
      {hubTab === 'languages' &&
        language &&
        !needsPetSelection &&
        langSubTab &&
        !topic &&
        !viewingPetProject && (
          <div className="code-language-workspace" ref={focusAnchor} tabIndex={-1} aria-label="Рабочая область курса">
            <div className="code-subpage-nav">
              <div className="code-subpage-tabs">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={currentProductReturn?returnFromProduct:() => setLangSubTab(null)}
                  data-testid={currentProductReturn?'code-return-from-product':undefined}
                >
                  <ArrowLeft size={14} /> {currentProductReturn?'К уроку':'К выбору ('+language.name+')'}
                </button>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segmented-btn ${langSubTab === 'learn' ? 'active' : ''}`} aria-pressed={langSubTab==='learn'}
                    data-testid="code-tab-learn" onClick={() => {setProductReturn(null);setProductPreviewRequest(null);setLangSubTab('learn');}}
                  >
                    <BookOpen size={14} /> Обучение
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${langSubTab === 'progress' ? 'active' : ''}`} aria-pressed={langSubTab==='progress'}
                    data-testid="code-tab-progress" onClick={() => {setProductReturn(null);setProductPreviewRequest(null);setLangSubTab('progress');}}
                  >
                    <GitBranch size={14} /> Прогресс
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${langSubTab === 'product' ? 'active' : ''}`} aria-pressed={langSubTab==='product'}
                    data-testid="code-tab-product" onClick={() => setLangSubTab('product')}
                  >
                    <Rocket size={14} /> Продукт
                  </button>
                </div>
              </div>
              {langSubTab==='learn'&&<details className="code-source-links"><summary>Источники курса</summary><div>
                {language.sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="badge badge-info"
                    style={{ textDecoration: 'none' }}
                  >
                    {src.name} <ExternalLink size={10} />
                  </a>
                ))}
              </div></details>}
            </div>

            {langSubTab === 'product' ? (
              <ProjectProductView
                key={projectScope?.projectId}
                scope={projectScope??undefined} customPreset={activeCustomPreset}
                route={routePlan??undefined} onOpenRouteCheckpoint={openRouteCheckpoint}
                autoPreview={Boolean(projectScope&&productPreviewRequest===JSON.stringify([learnerScope,projectScope.projectId]))} onAutoPreviewConsumed={()=>setProductPreviewRequest(null)}
                language={language}
                solvedIds={solvedIds}
                onOpenLearning={returnFromProduct}
                onOpenTopicPractice={(id) => openTopic(id, 'practice','standalone')}
              />
            ) : langSubTab === 'progress' ? (
              <ProjectSchemaView
                key={projectScope?.projectId}
                scope={projectScope??undefined} customPreset={activeCustomPreset}
                route={routePlan??undefined} onOpenRouteCheckpoint={openRouteCheckpoint}
                language={language}
                solvedIds={solvedIds}
                addons={langAddons}
                selectedAddonIds={selectedAddonIds}
                recommendedAddonIds={activePetProject?.recommendedAddonIds ?? []}
                addonByTopicId={addonByTopicId}
                onToggleAddon={handleToggleAddon}
                onOpenTopicPractice={(id) => openTopic(id, 'practice','standalone')}
              />
            ) : (
              <div className="card code-curriculum">
                {routePlan&&<div className="route-summary-card" data-testid="route-summary"><div><strong>Проект «{routePlan.title}»</strong><p>{routeSummary?.reviewedCount??0}/{routePlan.milestones.length} этапов сохранено · {routeSummary?.completedCount??0} подтверждено автоматически. Теория связывается с одним общим этапом, а не с разными демонстрационными файлами.</p><LearningProgress aria-label="Подтверждённые этапы маршрута" max={routePlan.milestones.length} value={routeSummary?.completedCount??0}/></div><button type="button" className="btn btn-primary" data-testid="route-continue" onClick={continueRoute}>К этапу проекта <ArrowRight size={15}/></button></div>}
                <div className="code-curriculum-toolbar"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                    marginBottom: 12,
                  }}
                >
                  <div>
                    <h2 className="section-title" style={{ margin: 0 }}>
                      {language.name} — полный курс ({filteredTopics.length})
                    </h2>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Прогресс: {solvedInLang} / {language.topics.length} тем • Обязательных для
                      проекта: {language.topics.length - optionalTopicsCount} • Опциональных:{' '}
                      {optionalTopicsCount}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    {dueTopicIds.length>0&&<button type="button" className="btn btn-secondary btn-sm" data-testid="code-review-due" onClick={()=>openTopic(dueTopicIds[0],'practice','standalone')}><RotateCcw size={14}/> Повторить ({dueTopicIds.length})</button>}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      data-testid="code-diagnostic" ref={diagnosticLaunchRef}
                      style={{ whiteSpace: 'nowrap', height: 38 }}
                      onClick={() => setShowDiagnostic(true)}
                    >
                      <Compass size={13} /> Проверка знаний
                    </button>
                    {optionalTopicsCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ whiteSpace: 'nowrap', height: 38 }}
                        onClick={() => setHideOptional((h) => !h)}
                      >
                        {hideOptional ? <Eye size={13} /> : <EyeOff size={13} />}
                        {hideOptional ? 'Показать все темы' : 'Скрыть необязательные'}
                      </button>
                    )}
                    <input
                      className="input"
                      type="search" aria-label="Поиск темы, уровня или раздела"
                      style={{ flex: '1 1 220px', minWidth: 0, maxWidth: 260, height: 38 }}
                      placeholder="Поиск темы, уровня или раздела…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                </div>

                {optionalTopicsCount > 0 && !hideOptional && (
                  <div
                    className="card-subtle"
                    style={{
                      marginBottom: 12,
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Target size={14} color="var(--warning)" style={{ flexShrink: 0 }} />
                    Темы с пунктирной рамкой необязательны для «{language.petProject.title}», но входят в
                    полную программу мастерства {language.name}.
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {!search.trim() && (
                    <button
                      type="button"
                      onClick={() => setViewingPetProject(true)}
                      className="card-interactive code-topic-row code-project-row"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '14px 16px',
                        borderRadius: 'var(--radius-md)',
                        border: '1.5px solid var(--warning-border)',
                        background: 'var(--warning-soft)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'var(--warning)',
                            color: '#ffffff',
                            flexShrink: 0,
                          }}
                        >
                          <Layers size={15} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--text)' }}>
                            {language.petProject.title}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            Описание целевого пет-проекта • структура файлов и критерии результата
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span className="badge badge-warning">Пет-проект</span>
                        <ArrowRight size={16} color="var(--warning)" />
                      </div>
                    </button>
                  )}

                  {coreFilteredTopics.map((t) => {
                    const globalIdx = language.topics.findIndex((x) => x.id === t.id) + 1;
                    const isSolved = solvedIds.includes(t.id);
                    const optional = optionalForRoute(t);
                    const routeStage=routePlan?getProjectRouteMilestoneForTopic(routePlan,t.id):null;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        data-testid={`code-topic-${t.id}`} onClick={() => openTopic(t.id)}
                        className={`card-interactive code-topic-row ${optional && !isSolved ? 'optional-dim' : ''}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '13px 16px',
                          borderRadius: 'var(--radius-md)',
                          border: `1px ${optional && !isSolved ? 'dashed' : 'solid'} ${
                            isSolved ? 'var(--success-border)' : 'var(--border)'
                          }`,
                          background: isSolved ? 'var(--success-soft)' : 'var(--surface)',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                          <span
                            className="mono"
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 8,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: 'var(--surface-subtle)',
                              fontSize: 12,
                              fontWeight: 700,
                              flexShrink: 0,
                            }}
                          >
                            {globalIdx}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--text)' }}>
                              {t.title}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                              {t.masteryGroup ? `${t.masteryGroup} • ` : ''}Тема {globalIdx} • {t.level}
                              {routeStage?` • Проектный этап ${routeStage.index+1}`:optional?' • необязательно для проекта':''}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                          {routeStage&&<span className="badge badge-accent">Проект {routeStage.index+1}</span>}
                          {optional && !isSolved && (
                            <span className="badge">опционально</span>
                          )}
                          {isSolved ? (
                            <span className="badge badge-success">
                              <CheckCircle2 size={12} /> Пройдено
                            </span>
                          ) : (
                            <span className="badge">{t.level}</span>
                          )}
                          <ArrowRight size={16} color="var(--text-muted)" />
                        </div>
                      </button>
                    );
                  })}

                  {/* Дополнения, добавленные из дерева развития */}
                  {addonFilteredTopics.length > 0 && (
                    <>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          marginTop: 12,
                          marginBottom: 2,
                          paddingTop: 12,
                          borderTop: '1px dashed var(--border-strong)',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: 12,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <Sparkles size={13} color="var(--accent)" /> Дополнения из дерева развития
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setLangSubTab('progress')}
                        >
                          <GitBranch size={13} /> Настроить ветки
                        </button>
                      </div>

                      {addonFilteredTopics.map((t) => {
                        const globalIdx = language.topics.findIndex((x) => x.id === t.id) + 1;
                        const isSolved = solvedIds.includes(t.id);
                        const addon = addonByTopicId[t.id];
                        const optional = optionalForRoute(t);
                        if (!addon) return null;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            data-testid={`code-topic-${t.id}`} onClick={() => openTopic(t.id)}
                            className={`card-interactive code-topic-row ${optional && !isSolved ? 'optional-dim' : ''}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 12,
                              padding: '13px 16px',
                              borderRadius: 'var(--radius-md)',
                              border: `1.5px ${optional ? 'dashed' : 'solid'} ${addon.border}`,
                              borderLeft: `4px solid ${addon.color}`,
                              background: 'var(--surface-subtle)',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                              <span
                                className="mono"
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 8,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  background: 'var(--accent-soft)', color: 'var(--accent)',
                                  fontSize: 12,
                                  fontWeight: 700,
                                  flexShrink: 0,
                                }}
                              >
                                {globalIdx}
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--text)' }}>
                                  {t.title}
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                  Дополнение «{addon.name}» • Тема {globalIdx} • {t.level}
                                  {optional ? ' • необязательно для проекта' : ''}
                                </div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  background: 'var(--surface)',
                                  border: `1px solid ${addon.border}`,
                                  color: 'var(--text)',
                                }}
                              >
                                {addon.name}
                              </span>
                              {isSolved && (
                                <span className="badge badge-success">
                                  <CheckCircle2 size={12} /> Пройдено
                                </span>
                              )}
                              <ArrowRight size={16} color={addon.color} />
                            </div>
                          </button>
                        );
                      })}
                    </>
                  )}

                  {!search.trim() && addonFilteredTopics.length === 0 && (
                    <div
                      className="card-subtle"
                      style={{
                        marginTop: 8,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        Нужен фреймворк или библиотека под ваш пет-проект? Откройте дерево развития
                        во вкладке «Прогресс».
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setLangSubTab('progress')}
                      >
                        <GitBranch size={13} /> Открыть дерево развития
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

      {/* Экран описания пет-проекта */}
      {hubTab === 'languages' && language && !needsPetSelection && viewingPetProject && !topic && (
        <div className="card learning-screen-panel" style={{ maxWidth: 860, borderColor: 'var(--warning-border)' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 14,
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setViewingPetProject(false)}
            >
              <ArrowLeft size={14} /> К списку тем
            </button>
            <span className="badge badge-warning">Целевой пет-проект • {language.name}</span>
          </div>

          <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 10px' }}>
            {language.petProject.title}
          </h2>
          <p
            style={{
              fontSize: 15,
              lineHeight: 1.65,
              color: 'var(--text-secondary)',
              margin: '0 0 18px',
            }}
          >
            {language.petProject.summary}
          </p>

          <div
            className="card-subtle"
            style={{
              marginBottom: 16,
              background: 'var(--warning-soft)',
              borderColor: 'var(--warning-border)',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--warning)',
                marginBottom: 8,
              }}
            >
              Что мы реализуем шаг за шагом
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
              {language.petProject.features.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>

          <div className="card-subtle" style={{ marginBottom: 18 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--accent)',
                marginBottom: 4,
              }}
            >
              Итог курса
            </div>
            <div style={{ fontSize: 14, lineHeight: 1.55 }}>{language.petProject.outcome}</div>
          </div>

          <div style={{ marginBottom: 18 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-muted)',
                marginBottom: 8,
              }}
            >
              Структура файлов и папок пет-проекта
            </div>
            <ProjectTreeView
              scope={projectScope??undefined} customPreset={activeCustomPreset}
              route={routePlan??undefined} onOpenRouteCheckpoint={openRouteCheckpoint}
              language={language}
              solvedIds={solvedIds}
              addonByTopicId={addonByTopicId}
              onSelectTopic={(id) => openTopic(id)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={()=>routePlan?continueRoute():openTopic(language.topics[0].id)}
            >
              {routePlan?'Продолжить накопленный проект':`Начать с темы 1: ${language.topics[0].title}`} <ArrowRight size={15} />
            </button>
            {activeCustomPreset && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => openEditCustomPresetChat(activeCustomPreset)}
              >
                <Pencil size={14} /> Скорректировать в чате с ИИ
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setViewingPetProject(false);
                setChoosingPetProject(true);
              }}
            >
              <Target size={14} /> Изменить целевой продукт
            </button>
          </div>
        </div>
      )}

      {/* Внутри темы — глубокая книжная Теория / Практика */}
      {hubTab === 'languages' && language && !needsPetSelection && topic && expandedTheory && (
        <div className="code-lesson" ref={focusAnchor} tabIndex={-1} aria-label="Рабочая область урока">
          <div className="learning-lesson-nav code-lesson-tools"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {cancelCheck();setSelectedTopicId(null);}}
            >
              <ArrowLeft size={14} /> {goalFreeLesson?'К выбору учебного проекта':'К списку тем'}
            </button>

            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${topicTab === 'theory' ? 'active' : ''}`} aria-pressed={topicTab==='theory'}
                onClick={() => {cancelCheck();setTopicTab('theory');}}
              >
                <BookOpen size={14} /> Теория
              </button>
              <button
                type="button"
                className={`segmented-btn ${topicTab === 'practice' ? 'active' : ''}`} aria-pressed={topicTab==='practice'}
                data-testid="code-open-practice" onClick={openPractice}
              >
                <Code2 size={14} /> Практика
              </button>
              {projectScope&&<button type="button" className="segmented-btn" data-testid="code-lesson-product" onClick={()=>showProduct(false)}><Rocket size={14}/> Продукт</button>}
            </div>
          </div>

          {goalFreeLesson&&<p className="learning-muted" data-testid="code-standalone-lesson">Самостоятельный урок. Для теории и упражнения выбирать проект не нужно; черновик сохраняется отдельно.</p>}
          {mappedRoute&&routePlan&&topicTab==='theory'&&<div className="route-summary-card"><div><strong>Связанный этап {mappedRoute.index+1}/{routePlan.milestones.length}: {mappedRoute.milestone.title}</strong><p>Эта теория применяется в модуле <code>{mappedRoute.milestone.path}</code>. Практика продолжает ваш накопленный код; самостоятельное упражнение остаётся для повторения.</p></div><button type="button" className="btn btn-primary btn-sm" onClick={()=>changePracticeKind('project')}>Практика проекта <ArrowRight size={15}/></button></div>}
          {routeExtension&&<div className="route-summary-card"><div><strong>Дополнительная идея для выбранного проекта</strong><p>{routeExtension}</p><small>Не обязательна для учебного MVP. Самостоятельное упражнение проверяет тему отдельно.</small></div></div>}
          {topicTab === 'theory' && (
            <div
              className="card code-theory-sheet"
              key={topic.id}
              style={{
                maxWidth: 880,
                borderColor: activeTopicAddon ? activeTopicAddon.border : undefined,
                borderTop: activeTopicAddon
                  ? `4px solid ${activeTopicAddon.color}`
                  : undefined,
              }}
            >
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <span
                  className="badge mono"
                  style={
                    activeTopicAddon
                      ? {
                          background: 'var(--accent-soft)',
                          borderColor: activeTopicAddon.border,
                          color: 'var(--accent)',
                        }
                      : undefined
                  }
                >
                  Этап {topicIndex + 1} / {language.topics.length}
                </span>
                {activeTopicAddon && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '2px 9px',
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 700,
                      background: 'var(--accent-soft)', color: 'var(--accent)',
                    }}
                  >
                    <Sparkles size={11} /> Дополнение: {activeTopicAddon.name}
                  </span>
                )}
                {topic.masteryGroup && <span className="badge badge-info">{topic.masteryGroup}</span>}
                <span className="badge">{topic.level}</span>
                {isTopicOptional && !goalFreeLesson && (
                  <span className="badge">опционально для проекта</span>
                )}
                {solvedIds.includes(topic.id) && (
                  <span className="badge badge-success">Пройдено</span>
                )}
              </div>

              {activeCustomPreset && (
                <div
                  className="card-subtle"
                  style={{
                    marginBottom: 14,
                    borderColor: 'var(--accent-border)',
                    background: 'var(--accent-soft)',
                    fontSize: 13,
                    lineHeight: 1.55,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 240 }}>
                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent)' }}>
                      <Sparkles size={13} /> Адаптация теории под вашу цель:
                    </strong>{' '}
                    {buildAdaptedTheoryNote(activeCustomPreset, topic.title)}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openEditCustomPresetChat(activeCustomPreset)}
                  >
                    <Pencil size={12} /> Уточнить
                  </button>
                </div>
              )}

              <h2 style={{ fontSize: 23, fontWeight: 700, margin: '0 0 8px' }}>{topic.title}</h2>
              <p
                style={{
                  fontSize: 13.5,
                  color: 'var(--text-secondary)',
                  margin: '0 0 16px',
                  lineHeight: 1.55,
                }}
              >
                {expandedTheory.intro}
              </p>

              {workshop && <LessonWorkshopPanel key={topic.id} item={workshop} lang={language.id} title={topic.title} onSimilar={()=>changePracticeKind('standalone')} />}
              {masteryCase && <ApplicationCasePanel key={topic.id} item={masteryCase} heading="Инженерный сценарий: проверьте себя" />}
              {addonLab && <ApplicationCasePanel key={topic.id} item={addonLab} heading="Задача интеграции и эталонный разбор" />}
              {addonCase && <>
                <section className="card-subtle" style={{ marginBottom: 14, minWidth: 0 }}>
                  <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>Механизм и применение</h3>
                  <p style={{ lineHeight: 1.7 }}>{topic.theory}</p>
                  <pre className="mono" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: '#111315', color: '#f3f4f6', padding: 14, borderRadius: 'var(--radius-md)' }}>{topic.example}</pre>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Ожидаемый результат: {topic.expectedSummary}. Используйте официальную документацию для настройки учебной среды.</p>
                </section>
                <ApplicationCasePanel key={topic.id} item={addonCase} heading="Проверка интеграции на реальном сценарии" />
              </>}
              {(!workshop && !addonLab && !addonCase || topic.deepDive) && <>
              {/* 1. Суть и ментальная модель */}
              <div
                className="card-subtle"
                style={{
                  marginBottom: 14,
                  borderColor: activeTopicAddon ? activeTopicAddon.border : undefined,
                  background: activeTopicAddon ? 'var(--surface-subtle)' : undefined,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: activeTopicAddon ? 'var(--accent)' : 'var(--accent)',
                    marginBottom: 6,
                  }}
                >
                  1. Суть и ментальная модель
                </div>
                <p style={{ fontSize: 15, lineHeight: 1.72, margin: '0 0 8px' }}>
                  {expandedTheory.concept}
                </p>
                <p style={{ fontSize: 13.5, lineHeight: 1.62, color: 'var(--text-secondary)', margin: 0 }}>
                  {expandedTheory.howItWorks}
                </p>
              </div>

              {/* 2. Под капотом (Internals) */}
              <div className="card-subtle" style={{ marginBottom: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: activeTopicAddon ? 'var(--accent)' : 'var(--text-muted)',
                    marginBottom: 6,
                  }}
                >
                  <Cpu size={13} /> 2. Под капотом (Runtime / компилятор / движок)
                </div>
                <p style={{ fontSize: 14.5, lineHeight: 1.7, color: 'var(--text-secondary)', margin: 0 }}>
                  {expandedTheory.internals}
                </p>
              </div>

              {/* 3. Формальные правила и семантика */}
              <div style={{ marginBottom: 16 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text-muted)',
                    marginBottom: 6,
                  }}
                >
                  3. Формальные правила, семантика и граничные случаи
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.68 }}>
                  {expandedTheory.semantics.map((rule, i) => (
                    <li key={i}>{rule}</li>
                  ))}
                </ul>
              </div>

              {/* 4. Антипаттерн vs идиоматичный продакшен-код */}
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
                4. Антипаттерн vs продакшен-реализация
              </div>
              <div className="grid-2" style={{ gap: 10, marginBottom: 16 }}>
                <div
                  className="card-subtle"
                  style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-soft)' }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--danger)', marginBottom: 6 }}>
                    Антипаттерн / ошибка
                  </div>
                  <pre className="mono" style={{ margin: 0, fontSize: 12, lineHeight: 1.55, overflowX: 'auto' }}>
                    {expandedTheory.idiomaticBad}
                  </pre>
                </div>
                <div
                  className="card-subtle"
                  style={{
                    borderColor: activeTopicAddon ? activeTopicAddon.border : 'var(--success-border)',
                    background: activeTopicAddon ? 'var(--surface-subtle)' : 'var(--success-soft)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      color: activeTopicAddon ? 'var(--accent)' : 'var(--success)',
                      marginBottom: 6,
                    }}
                  >
                    Идиоматично (как в книгах и проде)
                  </div>
                  <pre className="mono" style={{ margin: 0, fontSize: 12, lineHeight: 1.55, overflowX: 'auto' }}>
                    {expandedTheory.idiomaticGood}
                  </pre>
                </div>
              </div>

              {/* 5. Разбор примера кода */}
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--text-muted)',
                  marginBottom: 6,
                }}
              >
                5. Эталонный пример кода
              </div>
              <pre
                className="mono"
                style={{
                  fontSize: 13.5,
                  lineHeight: 1.65,
                  overflowX: 'auto',
                  margin: '0 0 16px',
                  padding: '16px 18px',
                  borderRadius: 'var(--radius-md)',
                  background: '#111315',
                  color: '#f3f4f6',
                  borderLeft: activeTopicAddon ? `3px solid ${activeTopicAddon.color}` : undefined,
                }}
              >
                {topic.example}
              </pre>

              {/* 6. Производительность и память */}
              <div className="card-subtle" style={{ marginBottom: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--accent)',
                    marginBottom: 4,
                  }}
                >
                  <Gauge size={13} /> 6. Производительность, сложность и память
                </div>
                <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: 0, color: 'var(--text-secondary)' }}>
                  {expandedTheory.performance}
                </p>
              </div>

              {/* 7. Частые ошибки */}
              <div
                className="card-subtle"
                style={{
                  marginBottom: 14,
                  borderColor: 'var(--warning-border)',
                  background: 'var(--warning-soft)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    marginBottom: 6,
                  }}
                >
                  <AlertCircle size={14} /> 7. Частые ошибки и отладка
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
                  {expandedTheory.pitfalls.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>

              {/* 8. Вопросы самопроверки уровня собеседования */}
              {expandedTheory.interviewQA.length > 0 && (
                <div className="card-subtle" style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      color: activeTopicAddon ? 'var(--accent)' : 'var(--accent)',
                      marginBottom: 8,
                    }}
                  >
                    <HelpCircle size={14} /> 8. Вопросы для полного владения (уровень собеседования)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {expandedTheory.interviewQA.map((item, i) => (
                      <details
                        key={i}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <summary style={{ cursor: 'pointer', fontSize: 13.5, fontWeight: 600 }}>
                          {item.q}
                        </summary>
                        <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.58, color: 'var(--text-secondary)' }}>
                          {item.a}
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              )}

              </>}
              {/* Чек-лист */}
              <div className="card-subtle" style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                  Чек-лист перед практикой
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    color: 'var(--text-secondary)',
                  }}
                >
                  {(workshop || addonLab || addonCase ? ['Могу объяснить механизм на конкретном примере.', 'Предсказываю результат, затем сверяю объяснение.', 'Решаю дополнительную задачу до раскрытия решения.', 'Могу устранить указанную типичную ошибку.'] : expandedTheory.checklist).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="card-subtle" style={{ marginBottom: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    color: activeTopicAddon ? 'var(--accent)' : 'var(--accent)',
                    marginBottom: 4,
                  }}
                >
                  <Layers size={14} /> {goalFreeLesson?'Пример применения в проекте':'Роль в пет-проекте'}
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {expandedTheory.capstoneConnection}
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text-muted)',
                    marginBottom: 6,
                  }}
                >
                  Книги и официальные источники ({expandedTheory.sources.length})
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {expandedTheory.sources.map((src) => (
                    <a
                      key={src.url}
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={
                    activeTopicAddon
                      ? { background: 'var(--accent)', borderColor: 'var(--accent)' }
                      : undefined
                  }
                  data-testid="code-open-practice" onClick={openPractice}
                >
                  Перейти к практике этапа {topicIndex + 1} <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {topicTab==='practice'&&mappedRoute&&routePlan&&projectScope&&projectPractice&&<ProjectRoutePractice
            plan={routePlan} scope={projectScope} milestoneIndex={mappedRoute.index} topicTitle={topic.title}
            onGoToMilestone={openRouteCheckpoint} onStateChange={()=>setRouteRevision(v=>v+1)} onVerified={()=>onSolve(topic.id)}
            onStandalone={()=>changePracticeKind('standalone')} onProduct={()=>showProduct(true)}
          />}
          {topicTab==='practice'&&mappedRoute&&!projectPractice&&<div className="route-summary-card code-independent-summary"><div><strong>Самостоятельное упражнение</strong><p>Отдельный черновик; не изменяет файлы проекта.</p></div><button type="button" className="btn btn-secondary" data-testid="route-project-toggle" onClick={()=>changePracticeKind('project')}>Вернуться к проекту <ArrowRight size={15}/></button></div>}
          {topicTab === 'practice' && !projectPractice && addonLab && <ExternalReviewPanel key={editorKey} item={addonLab} complete={solvedIds.includes(topic.id)} draft={code===topic.starterCode?'':code} onDraftChange={next=>updateDraft({code:next})} revealed={hintRevealedSolution} onRevealChange={next=>{if(next)updateDraft({revealedSolution:true});}} onComplete={() => {
            if(draftStorage==='session'){setStorageNotice('Результат не отмечен: сначала сохраните черновик на устройстве.');return;}
            try { gradeCodeTopicSrs(language.id, topic.id, 2, true, learnerScope);setSrsVersion(v => v + 1); } catch { setStorageNotice('Расписание повторений не сохранено.'); }
            onSolve(topic.id);
          }} />}
          {topicTab === 'practice' && !projectPractice && !addonLab && (
            <div
              className="card code-practice-shell"
              style={{
                maxWidth: '100%',
                borderColor: activeTopicAddon ? activeTopicAddon.border : undefined,
                borderTop: activeTopicAddon
                  ? `4px solid ${activeTopicAddon.color}`
                  : undefined,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginBottom: 10,
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span
                    className="badge mono"
                    style={
                      activeTopicAddon
                        ? {
                            background: 'var(--accent-soft)', color: 'var(--accent)',
                            borderColor: activeTopicAddon.color,
                          }
                        : undefined
                    }
                  >
                    Этап {topicIndex + 1} / {language.topics.length}
                  </span>
                  {activeTopicAddon && (
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'var(--accent-soft)',
                        border: `1px solid ${activeTopicAddon.border}`,
                        color: 'var(--accent)',
                      }}
                    >
                      {activeTopicAddon.name}
                    </span>
                  )}
                  <strong>{topic.title}</strong>
                </div>
                <span className="badge">{goalFreeLesson?language.name:language.capstoneTitle}</span>
              </div>

              <div className="code-practice-left">
              {carriedFromFile && (
                <div
                  className="card-subtle"
                  style={{
                    marginBottom: 12,
                    borderColor: 'var(--accent-border)',
                    background: 'var(--accent-soft)',
                    fontSize: 13,
                  }}
                >
                  <GitBranch
                    size={14}
                    style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--accent)' }}
                  />
                  <strong>Предыдущий модуль вашего проекта:</strong>{' '}
                  <span className="mono">{carriedFromFile}</span>. Он сохранён отдельно; здесь создаётся новый файл этапа {topicIndex + 1}. Интегрируйте их самостоятельно, если этого требует задача.
                </div>
              )}

              <div
                className="card-subtle code-practice-brief learning-state-enter" key={topic.id}
                style={{
                  fontSize: 14.5,
                  lineHeight: 1.6,
                  marginBottom: 14,
                }}
              ><div className="learning-kicker"><Target size={15}/> ЗАДАНИЕ</div>
                <CodePracticeModeBar
                  mode={practiceMode}
                  onChangeMode={handleChangePracticeMode}
                  dueSrsCount={(() => {
                    void srsVersion;
                    return getCodeSrsSummary(language.id,learnerScope,language.topics.map(t=>t.id)).due;
                  })()}
                  onReviewDue={dueTopicIds.length?()=>openTopic(dueTopicIds[0],'practice','standalone'):undefined}
                  engineLabel={
                    lastEngine ||
                    (language.id === 'python'
                      ? 'Pyodide WASM'
                      : language.id === 'sql'
                        ? 'SQLite WASM'
                        : language.id === 'typescript'
                          ? 'TS → JS Worker'
                          : 'Изолированный компилятор / самопроверка')
                  }
                />
                <div className="code-practice-instructions learning-state-enter" key={practiceMode}>
                  <strong>
                    {practiceVariant?.title}{' '}
                    • Этап {topicIndex + 1}:
                  </strong>{' '}
                  {practiceVariant?.prompt.split(/(`[^`]+`)/g)
                    .map((chunk, ci) =>
                      chunk.startsWith('`') && chunk.endsWith('`') && chunk.length >= 2 ? (
                        <code
                          key={ci}
                          className="mono"
                          style={{
                            fontSize: '0.9em',
                            padding: '1px 5px',
                            borderRadius: 5,
                            background: 'var(--surface)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          {chunk.slice(1, -1)}
                        </code>
                      ) : (
                        <span key={ci}>{chunk}</span>
                      ),
                    )}
                  <details className="code-task-criteria"><summary>Критерии проверки и примеры</summary><ul
                    style={{
                      margin: '8px 0 0',
                      paddingLeft: 18,
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.6,
                    }}
                  >
                    {practiceVariant?.acceptanceChecklist.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  {verificationContract?.fixtureDescription&&<p className="card-subtle" style={{fontSize:12.5,lineHeight:1.55}}><strong>Тестовая среда:</strong> {verificationContract.fixtureDescription}</p>}
                  {verificationContract?.manualReason&&<p className="card-subtle" style={{fontSize:12.5,lineHeight:1.55}}><strong>Самопроверка:</strong> {verificationContract.manualReason}</p>}
                  </details>
                  {practiceVariant?.bugHint&&<details style={{marginTop:8}}><summary style={{cursor:'pointer',color:'var(--accent)'}}>Подсказка по отладке</summary><p>{practiceVariant.bugHint}</p></details>}
                </div>
                {activeCustomPreset && (
                  <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        const snippet = buildGoalCodeSnippet(
                          activeCustomPreset,
                          language.id,
                          topic.title,
                        );
                        clearCheckFeedback();
                        updateDraft(prev=>({...prev,code:prev.code.trim()?`${prev.code}\n\n${snippet}`:snippet}));
                      }}
                    >
                      <Sparkles size={13} /> Вставить каркас кода моей цели
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => openEditCustomPresetChat(activeCustomPreset)}
                    >
                      <Pencil size={12} /> Скорректировать цель
                    </button>
                  </div>
                )}
              </div></div>

              <div className="code-editor-column">              <div className="code-editor-actions"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 12,
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  className="btn btn-primary"
                  data-testid="code-check" onClick={() => void handleCheck()}
                  disabled={running} aria-busy={running}
                >
                  {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  {running?'Проверяем код…':activeTopicAddon ? 'Сверить конструкции' : status==='idle'?'Проверить':'Проверить ещё раз'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  data-testid="code-hint" onClick={handleIncrementalHint}
                  disabled={running || status === 'pass' || status==='manual' || Boolean(hintTotal&&hintStep>=hintTotal)}
                >
                  <Lightbulb size={14} />
                  Подсказка{hintTotal ? ` (${hintStep}/${hintTotal})` : ''}
                </button>

                {running&&<button type="button" className="btn btn-ghost" onClick={()=>{cancelCheck();setStatus('idle');setFeedback('');}}>Отменить проверку</button>}
                {status==='review'&&<button type="button" className="btn btn-secondary" data-testid="code-manual-review" disabled={!code.trim()||running} onClick={handleManualReview}>Я проверил локально</button>}
              </div>

<div className="code-editor-chrome"
                style={{
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: `1.5px solid ${activeTopicAddon ? activeTopicAddon.border : '#2a2f38'}`,
                  background: '#111315',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 14px',
                    background: '#1a1d23',
                    borderBottom: '1px solid #2a2f38',
                    color: '#e5e7eb',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span style={{ display: 'inline-flex', gap: 5, flexShrink: 0 }} aria-hidden="true">
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: '50%',
                          background: activeTopicAddon ? activeTopicAddon.color : '#4b5563',
                        }}
                      />
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#4b5563' }} />
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#4b5563' }} />
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: '#f3f4f6',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {goalFreeLesson?`${topic.id}${language.fileExt.startsWith('.')?'':'.'}${language.fileExt}`:getTopicFilename(language, topic, topicIndex, projectScope??undefined)}
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: savedFile?.code===code
                          ? 'rgba(16,185,129,0.2)'
                          : 'rgba(148,163,184,0.16)',
                        color: savedFile?.code===code ? '#34d399' : '#9ca3af',
                        flexShrink: 0,
                      }}
                    >
                      {savedFile?.code===code ? (savedFile.verification==='manual'?'самопроверка':savedFile.verification==='executed'?'проверенный файл':savedFile.verification==='type-checked'?'типы проверены':'локальная копия') : 'черновик'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: '#9ca3af', padding: '4px 8px' }}
                    data-testid="code-reset"
                    onClick={() => {
                      const starter=buildPracticeModeVariant(language.id,topic,language.petProject.title,practiceMode).starterCode;
                      if(code!==starter&&!window.confirm('Сбросить черновик этого режима к начальному шаблону? Сохранённый файл проекта и другие режимы не изменятся.'))return;
                      clearCheckFeedback();
                      updateDraft(prev=>({...createCodeDraft(starter),revealedSolution:prev.revealedSolution}));
                    }}
                  >
                    <RotateCcw size={13} /> Сбросить
                  </button>
                </div>

                <CodeEditor
                  key={editorKey}
                  documentKey={practiceMode}
                  value={code}
                  lang={language.id}
                  minHeight={310}
                  onChange={(next) => {
                    if(next===editorRef.current.code)return;
                    clearCheckFeedback();
                    updateDraft({code:next});
                  }}
                  onRun={() => void handleCheck()}
                />
              </div>

              <div data-testid="code-draft-status" role="status" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap',marginTop:8,fontSize:12,color:'var(--text-secondary)'}}>
                <span>{draftStorage==='saved'?'Черновик сохранён на устройстве':draftStorage==='session'?'Черновик только в этой вкладке':'Начальный файл · изменения сохраняются автоматически'}{hintRevealedSolution?' · эталон был открыт':''}</span>
                {savedFile&&savedFile.code!==code&&<button type="button" className="btn btn-ghost btn-sm" data-testid="code-restore-file" onClick={()=>{if(!window.confirm('Восстановить последнюю проверенную версию в этот черновик? Другие режимы не изменятся.'))return;clearCheckFeedback();updateDraft({code:savedFile.code});}}>Восстановить файл проекта</button>}
              </div>

              {runLog && (
                <div className="code-run-log learning-state-enter"
                  style={{
                    marginTop: 10,
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid #262b33',
                    background: '#0b0d10',
                    color: '#e5e7eb',
                    overflow: 'hidden',
                  }}
                >
                  <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', background: '#15181e', fontSize: 10.5, color: '#9ca3af' }}>
                    <span>Терминал ({runLog.engine})</span>
                    <span style={{ color: runLog.exitCode === 0 ? '#34d399' : '#f87171' }}>
                      {runLog.verification==='executed'?`exit ${runLog.exitCode} • ${runLog.durationMs} мс`:'Не выполнялся'}
                    </span>
                  </div>
                  <pre className="mono" style={{ margin: 0, padding: '8px 12px', fontSize: 12, whiteSpace: 'pre-wrap' }}>
                    {[runLog.stdout, runLog.stderr ? `[stderr] ${runLog.stderr}` : ''].filter(Boolean).join('\n') || '(вывод пуст)'}
                  </pre>
                  {runLog.testResults?.length?<ul style={{padding:'8px 24px',fontSize:12,margin:0}}>{runLog.testResults.map((test,i)=><li key={i} style={{color:test.passed?'#34d399':'#f87171'}}>{test.passed?'✓':'×'} {test.name}: {test.detail}</li>)}</ul>:null}
                </div>
              )}

              <CodeMentorPanel key={editorKey+':'+practiceMode} identity={editorKey+':'+practiceMode}
                lang={language.id} topicTitle={topic.title}
                taskPrompt={practiceVariant?.prompt??topic.taskPrompt} userCode={code} disabled={running}/>

              {hintNote && (
                <div
                  className="card-subtle learning-state-enter" key={hintStep}
                  style={{
                    marginTop: 12,
                    fontSize: 13,
                    borderColor: 'var(--warning-border)',
                    background: 'var(--warning-soft)',
                  }}
                >
                  <strong>Шаг {hintStep}:</strong> {hintNote}
                  {hintPreview&&<><pre className="mono" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',margin:'8px 0'}}>{hintPreview}</pre><button type="button" className="btn btn-secondary btn-sm" onClick={()=>{if(!window.confirm('Заменить текущий черновик показанным фрагментом? Ваш код не изменится, если отменить.'))return;clearCheckFeedback();updateDraft({code:hintPreview});}}>Вставить показанное в редактор</button></>}
                </div>
              )}

              {sqlResult && sqlResult.ok && sqlResult.columns.length > 0 && (
                <div className="learning-state-enter" style={{ marginTop: 14 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--text-muted)',
                      marginBottom: 6,
                    }}
                  >
                    Результат SQLite ({sqlResult.rows.length} строк)
                  </div>
                  <div
                    style={{
                      overflowX: 'auto',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <table
                      style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}
                      className="mono"
                    >
                      <thead>
                        <tr style={{ background: 'var(--surface-subtle)' }}>
                          {sqlResult.columns.map((col) => (
                            <th
                              key={col}
                              style={{
                                textAlign: 'left',
                                padding: '8px 10px',
                                borderBottom: '1px solid var(--border)',
                              }}
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sqlResult.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                style={{
                                  padding: '7px 10px',
                                  borderBottom:
                                    rIdx === sqlResult.rows.length - 1
                                      ? 'none'
                                      : '1px solid var(--border)',
                                }}
                              >
                                {cell === null ? 'NULL' : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {(status === 'pass' || status==='manual') && (
                <div className={`learning-feedback-enter ${status==='pass'?'learning-success':''}`} role="status" data-testid="code-check-result" data-status={status}
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: status==='pass'?'var(--success-soft)':'var(--warning-soft)',
                    border: '1px solid '+(status==='pass'?'var(--success-border)':'var(--warning-border)'),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    fontSize: 13.5,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {status==='pass'?<CheckCircle2 size={18} color="var(--success)" />:<AlertCircle size={18} color="var(--warning)" />}
                    <span>
                      {feedback}
                      {savedFilename && (
                        <span className="mono" style={{ marginLeft: 6, fontSize: 12 }}>
                          (сохранено в {savedFilename})
                        </span>
                      )}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={()=>goalFreeLesson?(setSelectedTopicId(null),setLangSubTab(null)):showProduct(false)}>
                      <Rocket size={13} /> {goalFreeLesson?'Выбрать учебный проект':'Открыть продукт'}
                    </button>
                    {topicIndex + 1 < language.topics.length && (
                      <button
                        type="button"
                        className="btn btn-ink btn-sm"
                        onClick={() => openTopic(language.topics[topicIndex + 1].id,'theory',goalFreeLesson?'standalone':'project')}
                      >
                        К этапу {topicIndex + 2} <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {(status === 'fail'||status==='review') && (
                <div className="learning-feedback-enter" role="status" data-testid="code-check-result" data-status={status}
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: status==='review'?'var(--warning-soft)':'var(--danger-soft)',
                    border: '1px solid '+(status==='review'?'var(--warning-border)':'var(--danger-border)'),
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    fontSize: 13.5,
                  }}
                >
                  {status==='review'?<AlertCircle size={18} color="var(--warning)" style={{flexShrink:0,marginTop:1}}/>:<XCircle size={18} color="var(--danger)" style={{flexShrink:0,marginTop:1}}/>}
                  <div>{feedback}</div>
                </div>
              )}
            </div></div>
          )}
        </div>
      )}

      {baseLanguage && showDiagnostic && (
        <CodeDiagnosticModal key={learnerScope+':'+baseLanguage.id}
          langId={baseLanguage.id} langName={baseLanguage.name} learnerScope={learnerScope}
          activeProjectId={projectScope?.projectId}
          onClose={() => {setShowDiagnostic(false);requestAnimationFrame(()=>diagnosticLaunchRef.current?.focus({preventScroll:true}));}}
          onOpenTopic={id=>{
            setShowDiagnostic(false);
            openTopic(id,'theory',activePetProject?'project':'standalone');
            focusWorkspace();
          }}
          onChooseProject={id=>{
            if(projectScope&&projectScope.projectId!==id&&!window.confirm('Выбрать рекомендованную цель? Исходники и черновики прежнего проекта останутся отдельно.'))return;
            setShowDiagnostic(false);
            if(projectScope?.projectId===id){setChoosingPetProject(false);setSelectedTopicId(null);setLangSubTab(null);setViewingPetProject(false);}
            else handleSelectPetProject(id);
          }}
        />
      )}

      {baseLanguage && chatModalPreset && (
        <PetProjectChatModal
          open={Boolean(chatModalPreset)}
          language={baseLanguage}
          initialPreset={chatModalPreset}
          isEditingExisting={chatEditingExisting}
          onClose={() => setChatModalPreset(null)}
          onSave={handleSaveCustomPreset}
          onDelete={chatEditingExisting ? (id)=>handleDeleteCustomPreset(id,true) : undefined}
        />
      )}
    </div>
  );
}
