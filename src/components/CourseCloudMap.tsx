import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarClock, Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import type { CustomCourse, CustomStepType } from '../data/customCoursesCatalog';
import { CLOUD_DOMAINS, type CloudSubDomain } from '../data/programKeywords';
import { getAuthHeaders } from '../services/authApi';
import { setMotionPreference, useMotionPreference } from '../services/motionPreference';
import './cloudMapMotion.css';
import {
  applyWaterImpulse,
  createFluidVoronoiState,
  stepFluidVoronoi,
  type FluidVoronoiState,
  type VoronoiMapLayout,
  type VoronoiSubCell,
} from '../services/voronoiCloudEngine';

export interface ServerDemandPayload {
  days: number;
  cutoff: string;
  demandByCategory: Record<string, number>;
  coursesByCategory: Record<string, number>;
  demandByKeyword: Record<string, number>;
}

interface CloudMapSnapshot {
  version: number;
  builtAt: string;
  nextRebuildAt: string;
  triggerSource: 'initial' | 'weekly_auto' | 'admin_manual';
  triggeredBy?: string | null;
  intervalDays: number;
  demandByCategory: Record<string, number>;
  combinedDemandByCategory?: Record<string, number>;
  coursesByCategory: Record<string, number>;
  demandByKeyword: Record<string, number>;
}

interface WaterRipple {
  id: number;
  x: number;
  y: number;
  bornAt: number;
}

interface CourseCloudMapProps {
  courses: CustomCourse[];
  matchingCourses: CustomCourse[];
  serverDemand: ServerDemandPayload | null;
  userRole?: string;
  onToast?: (message: string) => void;
  searchQuery: string;
  selectedCategory: string;
  selectedSubId: string | null;
  selectedKeyword: string | null;
  selectedLevel: string;
  selectedStepType: CustomStepType | 'ALL';
  onSelectCategory: (category: string) => void;
  onSelectSubDomain: (category: string, sub: CloudSubDomain | null) => void;
  onSelectKeyword: (keyword: string | null, category?: string) => void;
  onResetFilters: () => void;
  resetSignal?: number;
}

interface DomainStyle {
  fillLight: string;
  fillDark: string;
  subShadesLight: [string, string, string, string, string];
  subShadesDark: [string, string, string, string, string];
  strokeLight: string;
  strokeDark: string;
  textLight: string;
  textDark: string;
  accent: string;
}

const DOMAIN_STYLES: Record<string, DomainStyle> = {
  Программирование: {
    fillLight: '#c8f09c',
    fillDark: '#365928',
    subShadesLight: ['#ddf7bd', '#bfe98d', '#a3dc62', '#87cc3f', '#6eb829'],
    subShadesDark: ['#457031', '#3b612a', '#325224', '#29441e', '#4f8533'],
    strokeLight: '#2f6f1b',
    strokeDark: '#d9f99d',
    textLight: '#16380b',
    textDark: '#f4fce3',
    accent: '#15803d',
  },
  'Иностранные языки': {
    fillLight: '#bfd9ff',
    fillDark: '#233f6b',
    subShadesLight: ['#d8e8ff', '#b2d1ff', '#8dbbff', '#6ba4fc', '#4e8df2'],
    subShadesDark: ['#2f538c', '#284778', '#223d69', '#1c3357', '#3864a8'],
    strokeLight: '#1d4f9e',
    strokeDark: '#93c5fd',
    textLight: '#102a59',
    textDark: '#eff6ff',
    accent: '#1d4ed8',
  },
  'Бизнес и финансы': {
    fillLight: '#fde6a3',
    fillDark: '#5e4516',
    subShadesLight: ['#fef0c7', '#fce08a', '#f9cf5b', '#f2bd34', '#e0a514'],
    subShadesDark: ['#7d5c1e', '#6d501a', '#5f4616', '#503b12', '#8c6620'],
    strokeLight: '#a6620a',
    strokeDark: '#fcd34d',
    textLight: '#4a2b04',
    textDark: '#fffbeb',
    accent: '#b45309',
  },
  'Математика и наука': {
    fillLight: '#b3e6fb',
    fillDark: '#1c4c66',
    subShadesLight: ['#d1f0fd', '#a3dff8', '#79d0f4', '#50beeb', '#2fa9dc'],
    subShadesDark: ['#256385', '#205573', '#1c4a63', '#173e54', '#2c749c'],
    strokeLight: '#0c6694',
    strokeDark: '#7dd3fc',
    textLight: '#07354d',
    textDark: '#f0f9ff',
    accent: '#0369a1',
  },
  'Подготовка к экзаменам': {
    fillLight: '#ffd3b6',
    fillDark: '#633219',
    subShadesLight: ['#ffe4d1', '#fcc49f', '#f8ab78', '#f29050', '#e37732'],
    subShadesDark: ['#824221', '#733a1d', '#633219', '#542a15', '#914923'],
    strokeLight: '#b54516',
    strokeDark: '#fdba74',
    textLight: '#4f1b06',
    textDark: '#fff7ed',
    accent: '#c2410c',
  },
  'История и гуманитарные': {
    fillLight: '#ddd0fd',
    fillDark: '#422c6b',
    subShadesLight: ['#ece5fe', '#d3c2fc', '#bba1f9', '#a282f4', '#8b66ea'],
    subShadesDark: ['#563a8a', '#4b3378', '#412c69', '#372559', '#61419e'],
    strokeLight: '#5a2ca8',
    strokeDark: '#c4b5fd',
    textLight: '#2c1257',
    textDark: '#f5f3ff',
    accent: '#6d28d9',
  },
  'Личная эффективность': {
    // Уникальный фуксиево-сливовый оттенок: серый цвет зарезервирован исключительно для неначатых курсов (0%).
    fillLight: '#f5cafc',
    fillDark: '#571f61',
    subShadesLight: ['#fae1fe', '#f1b9fb', '#e896f7', '#dc75ee', '#cc55e0'],
    subShadesDark: ['#6e287a', '#5f2269', '#511c59', '#43174a', '#7c2f8a'],
    strokeLight: '#931ca8',
    strokeDark: '#f0abfc',
    textLight: '#470a52',
    textDark: '#fdf4ff',
    accent: '#a21caf',
  },
  'Дизайн и творчество': {
    fillLight: '#fec9de',
    fillDark: '#5c263d',
    subShadesLight: ['#ffe0ec', '#fbb5d0', '#f691b8', '#ed6fa1', '#df508a'],
    subShadesDark: ['#7a3351', '#6b2c47', '#5c263d', '#4f2034', '#8c3a5d'],
    strokeLight: '#ad1846',
    strokeDark: '#f9a8d4',
    textLight: '#520a21',
    textDark: '#fdf2f8',
    accent: '#be123c',
  },
  'Медицина и здоровье': {
    fillLight: '#b3efe2',
    fillDark: '#194f45',
    subShadesLight: ['#d2f7ef', '#9fe8d7', '#71d9c1', '#46c7ab', '#24b093'],
    subShadesDark: ['#226b5e', '#1e5c51', '#1a4f45', '#15423a', '#277a6b'],
    strokeLight: '#0c6e62',
    strokeDark: '#6ee7b7',
    textLight: '#063b34',
    textDark: '#ecfdf5',
    accent: '#0f766e',
  },
};

function useIsDarkTheme(): boolean {
  const [dark, setDark] = useState(
    () =>
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'dark',
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const obs = new MutationObserver(() => {
      setDark(document.documentElement.getAttribute('data-theme') === 'dark');
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

function useIsMobileMap(): boolean {
  const [mobile, setMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 960,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 960px)');
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return mobile;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '7 дн.';
  try {
    return new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
  } catch {
    return '7 дн.';
  }
}

export function CourseCloudMap({
  courses,
  matchingCourses,
  serverDemand,
  userRole = 'user',
  onToast,
  searchQuery,
  selectedCategory,
  selectedSubId,
  selectedKeyword,
  selectedLevel,
  selectedStepType,
  onSelectCategory,
  onSelectSubDomain,
  onSelectKeyword,
  onResetFilters,
  resetSignal = 0,
}: CourseCloudMapProps) {
  const isDark = useIsDarkTheme();
  const isMobile = useIsMobileMap();
  const orientation = isMobile ? 'portrait' : 'landscape';
  const isAdmin = userRole === 'admin';

  const svgRef = useRef<SVGSVGElement | null>(null);
  const clipPrefix = 'direction-map-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const motion = useMotionPreference();
  const wakeRef = useRef<() => void>(() => {});
  const clearRef = useRef<() => void>(() => {});
  const lastPointer=useRef<{x:number;y:number}|null>(null);
  const pendingRef = useRef<{x:number;y:number;t:number;click?:boolean}|null>(null);
  const [waterActive,setWaterActive]=useState(false);
  const simRef = useRef<FluidVoronoiState | null>(null);
  const focusedCatRef = useRef<string | null>(null);
  const lastCursorRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastRippleAtRef = useRef<number>(0);
  const rippleSeqRef = useRef<number>(1);

  const [snapshot, setSnapshot] = useState<CloudMapSnapshot | null>(null);
  const [rebuilding, setRebuilding] = useState(false);
  const [focusedCat, setFocusedCat] = useState<string | null>(null);
  const [hoveredSubId, setHoveredSubId] = useState<string | null>(null);
  const [cursorSpot, setCursorSpot] = useState<{ x: number; y: number } | null>(null);
  const [ripples, setRipples] = useState<WaterRipple[]>([]);

  useEffect(() => {
    focusedCatRef.current = focusedCat;
    wakeRef.current();
  }, [focusedCat]);

  useEffect(() => {
    if (!resetSignal) return;
    setFocusedCat(null);
    setHoveredSubId(null);
    setCursorSpot(null);
    setRipples([]);
    clearRef.current();
  }, [resetSignal]);

  // Выход из раскрытого наведения по Escape
  useEffect(() => {
    if (!focusedCat) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusedCat(null);
        setHoveredSubId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedCat]);

  useEffect(() => {
    let active = true;
    void fetch('/api/courses/cloud-map?days=90')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CloudMapSnapshot | null) => {
        if (active && data?.demandByCategory) setSnapshot(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleAdminRebuild = useCallback(async () => {
    if (!isAdmin || rebuilding) return;
    setRebuilding(true);
    try {
      const res = await fetch('/api/courses/cloud-map/rebuild?days=90', {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as CloudMapSnapshot & { detail?: string };
      if (!res.ok) {
        onToast?.(data.detail ?? 'Не удалось перестроить карту.');
        return;
      }
      setSnapshot(data);
      onToast?.(`Карта обновлена (v${data.version}).`);
    } catch {
      onToast?.('Не удалось связаться с сервером.');
    } finally {
      setRebuilding(false);
    }
  }, [isAdmin, rebuilding, onToast]);

  const hasActiveFilter = Boolean(
    searchQuery.trim() ||
      selectedCategory !== 'Все' ||
      selectedSubId ||
      selectedKeyword ||
      selectedLevel !== 'ALL' ||
      selectedStepType !== 'ALL',
  );

  const demandByCat = useMemo(() => {
    const out: Record<string, number> = {};
    for (const dom of CLOUD_DOMAINS) {
      if (snapshot?.combinedDemandByCategory?.[dom.category] !== undefined) {
        out[dom.category] = snapshot.combinedDemandByCategory[dom.category];
        continue;
      }
      const serverVal =
        snapshot?.demandByCategory?.[dom.category] ??
        serverDemand?.demandByCategory[dom.category] ??
        0;
      const localVal = courses
        .filter((c) => c.category === dom.category)
        .reduce((s, c) => s + Math.min(250, c.learnersCount), 0);
      out[dom.category] = dom.demand3m + serverVal + Math.round(localVal * 0.25);
    }
    return out;
  }, [snapshot, courses, serverDemand]);

  // Начальный расчёт покоя для мгновенного первого рендера без вспышек
  const demandKey = JSON.stringify(demandByCat);
  const [liveLayout, setLiveLayout] = useState<VoronoiMapLayout>(() => {
    const initial = createFluidVoronoiState(demandByCat, orientation);
    return stepFluidVoronoi(initial, .016, 0, null, true).layout;
  });

  // Preserve the original real Power-Voronoi spring system, but schedule
  // only on actual interaction. A settled hover has zero recurring work.
  useEffect(() => {
    const state = createFluidVoronoiState(JSON.parse(demandKey), orientation);
    simRef.current = state;
    const rest = stepFluidVoronoi(state, .016, 0, null, true).layout;
    const restNodes = state.nodes.map(n => ({...n}));
    let currentFocus: string|null = null;
    let visible = true, disposed = false, frameId = 0, lastTs = 0, deadline = 0;
    let skipUntil = 0;
    const svg = svgRef.current;
    setLiveLayout(rest);
    setWaterActive(false);
    if(motion.reducedMotion){setCursorSpot(null);setRipples([]);}
    const enabled = () => !disposed && visible && !document.hidden && !motion.reducedMotion;
    const cancelFrame = () => { if(frameId) cancelAnimationFrame(frameId); frameId=0; lastTs=0; };
    const exactRest = () => {
      state.nodes = restNodes.map(n => ({...n}));
      setLiveLayout(rest);
    };
    const settle = (focus:string|null) => {
      cancelFrame();
      pendingRef.current=null;
      lastCursorRef.current=null;
      if(focus){
        setLiveLayout(stepFluidVoronoi(state,.016,0,focus,true).layout);
      }else exactRest();
      currentFocus=focus;
      setWaterActive(false);
    };
    function tick(ts:number){
      frameId=0;
      if(!enabled()){settle(focusedCatRef.current);return;}
      if(ts<skipUntil){frameId=requestAnimationFrame(tick);return;}
      const start=performance.now();
      const input=pendingRef.current;
      pendingRef.current=null;
      if(input){
        const prev=lastCursorRef.current;
        const dt=prev?Math.max(.008,(input.t-prev.t)/1000):.016;
        const dx=prev?input.x-prev.x:0,dy=prev?input.y-prev.y:0;
        if(!prev||input.click||Math.hypot(dx,dy)>=1){
          applyWaterImpulse(state,input.x,input.y,input.click?0:Math.max(-160,Math.min(160,dx/dt*.2)),input.click?0:Math.max(-160,Math.min(160,dy/dt*.2)));
        }
        lastCursorRef.current=input;
        setCursorSpot({x:input.x,y:input.y});
      }
      const focus=focusedCatRef.current;
      const dt=lastTs?Math.min(.032,Math.max(.004,(ts-lastTs)/1000)):.016;
      lastTs=ts; currentFocus=focus;
      const {layout}=stepFluidVoronoi(state,dt,ts/1000,focus,false,true);
      setLiveLayout(layout);
      skipUntil=performance.now()-start>9?ts+24:0;
      if(ts<deadline||pendingRef.current)frameId=requestAnimationFrame(tick);
      else settle(focus);
    }
    function wake(){
      const focus=focusedCatRef.current;
      if(!enabled()){
        if(focus!==currentFocus)settle(focus);
        return;
      }
      if(!pendingRef.current&&focus===currentFocus&&!frameId)return;
      deadline=performance.now()+1150;
      if(!frameId){setWaterActive(true);frameId=requestAnimationFrame(tick);}
    }
    wakeRef.current=wake;
    function clear(){
      pendingRef.current=null;
      lastCursorRef.current=null;
      lastPointer.current=null;
      setCursorSpot(null);
      setRipples([]);
      settle(null);
    }
    clearRef.current=clear;
    function visibilityChanged(){
      if(!visible||document.hidden){clear();setFocusedCat(null);setHoveredSubId(null);}
    }
    const observer=svg&&typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
      visible=entries.some(e=>e.isIntersecting);visibilityChanged();
    }):null;
    if(svg)observer?.observe(svg);
    document.addEventListener('visibilitychange',visibilityChanged);
    // Geometry can move under a stationary pointer. Treat actual exit from
    // the SVG as authoritative, even if React swaps the hovered child.
    const leaveSurface=(e:PointerEvent)=>{
      if(isMobile||e.pointerType==='touch'||!lastPointer.current||svg?.contains(e.target as Node))return;
      lastPointer.current=null;pendingRef.current=null;lastCursorRef.current=null;
      setCursorSpot(null);setFocusedCat(null);setHoveredSubId(null);
    };
    document.addEventListener('pointermove',leaveSurface,{capture:true,passive:true});
    const nativeLeave=(e:PointerEvent)=>{
      if(isMobile||e.pointerType==='touch')return;
      lastPointer.current=null;pendingRef.current=null;lastCursorRef.current=null;
      setCursorSpot(null);setFocusedCat(null);setHoveredSubId(null);
    };
    svg?.addEventListener('pointerleave',nativeLeave,{passive:true});
    const cancelPointer=()=>{clear();setFocusedCat(null);setHoveredSubId(null);};
    svg?.addEventListener('pointercancel',cancelPointer,{passive:true});
    if(motion.reducedMotion){setFocusedCat(null);setHoveredSubId(null);focusedCatRef.current=null;}else if(focusedCatRef.current)wake();
    return ()=>{
      disposed=true;cancelFrame();observer?.disconnect();
      document.removeEventListener('visibilitychange',visibilityChanged);
      document.removeEventListener('pointermove',leaveSurface,true);
      svg?.removeEventListener('pointerleave',nativeLeave);
      svg?.removeEventListener('pointercancel',cancelPointer);
      wakeRef.current=()=>{};clearRef.current=()=>{};
      pendingRef.current=null;lastCursorRef.current=null;
    };
  },[demandKey,orientation,isMobile,motion.reducedMotion]);

  useEffect(() => {
    if (ripples.length === 0) return;
    const timer = window.setTimeout(() => {
      const now = performance.now();
      setRipples((prev) => prev.filter((r) => now - r.bornAt < 900));
    }, 920);
    return () => window.clearTimeout(timer);
  }, [ripples]);

  const toSvgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const state = simRef.current;
    if (!svg || !state) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * state.width,
      y: ((clientY - rect.top) / rect.height) * state.height,
    };
  }, []);

  const spawnRipple = useCallback((x: number, y: number, force = false) => {
    if(motion.reducedMotion)return;
    const now = performance.now();
    if (!force && now - lastRippleAtRef.current < 95) return;
    lastRippleAtRef.current = now;
    const id = rippleSeqRef.current++;
    setRipples((prev) => [...prev.slice(-4), { id, x, y, bornAt: now }]);
  }, [motion.reducedMotion]);

  const handleSvgMouseMove = useCallback((e:React.PointerEvent<SVGSVGElement>)=>{
    if(isMobile||e.pointerType==='touch'||motion.reducedMotion)return;
    const pt=toSvgPoint(e.clientX,e.clientY);
    if(!pt)return;
    const last=lastPointer.current;
    if(last&&Math.hypot(pt.x-last.x,pt.y-last.y)<.8)return;
    lastPointer.current=pt;
    const domain=(e.target as Element).closest<SVGGElement>("g[data-water-category]");
    if(domain?.dataset.waterCategory&&domain.dataset.waterCategory!==focusedCatRef.current){setFocusedCat(domain.dataset.waterCategory);setHoveredSubId(null);}
    const now=performance.now();
    const previous=pendingRef.current??lastCursorRef.current;
    if(previous&&Math.hypot(pt.x-previous.x,pt.y-previous.y)<.8)return;
    pendingRef.current={...pt,t:now};
    if(!previous||Math.hypot(pt.x-previous.x,pt.y-previous.y)>=10)spawnRipple(pt.x,pt.y,!previous);
    wakeRef.current();
  },[isMobile,motion.reducedMotion,toSvgPoint,spawnRipple]);

  const brightCats = useMemo(() => {
    const set = new Set<string>();
    if (focusedCat) {
      set.add(focusedCat);
      return set;
    }
    if (!hasActiveFilter) {
      for (const c of CLOUD_DOMAINS) set.add(c.category);
      return set;
    }

    const q = searchQuery.trim().toLowerCase();
    const kwFilter = selectedKeyword?.trim().toLowerCase() ?? '';
    const matchingCourseCats = new Set(matchingCourses.map((c) => c.category));
    const levelOrTypeActive = selectedLevel !== 'ALL' || selectedStepType !== 'ALL';

    for (const dom of CLOUD_DOMAINS) {

      const ownsSelectedSub = Boolean(
        selectedSubId && dom.subdomains.some((s) => s.id === selectedSubId),
      );
      if (ownsSelectedSub) {
        set.add(dom.category);
        continue;
      }
      if (selectedCategory !== 'Все' && selectedCategory !== dom.category) continue;

      const queryHits =
        !q ||
        dom.category.toLowerCase().includes(q) ||
        dom.keywords.some((k) => k.toLowerCase().includes(q));
      const kwHits =
        !kwFilter || dom.keywords.some((k) => k.toLowerCase().includes(kwFilter));
      const hasCourse = matchingCourseCats.has(dom.category);

      if (
        selectedCategory === dom.category ||
        (levelOrTypeActive && hasCourse) ||
        ((q || kwFilter) && (hasCourse || (queryHits && kwHits)))
      ) {
        set.add(dom.category);
      }
    }
    return set;
  }, [
    focusedCat,
    hasActiveFilter,
    matchingCourses,
    searchQuery,
    selectedCategory,
    selectedSubId,
    selectedKeyword,
    selectedLevel,
    selectedStepType,
  ]);

  function handleSubCellClick(category: string, cell: VoronoiSubCell) {
    if (cell.kind === 'sub' && cell.subObj) {
      const already = selectedSubId === cell.subObj.id;
      onSelectSubDomain(category, already ? null : cell.subObj);
    } else if (cell.kind === 'kw' && cell.keyword) {
      const already =
        selectedKeyword?.toLowerCase() === cell.keyword.toLowerCase() &&
        selectedCategory === category;
      onSelectKeyword(already ? null : cell.keyword, category);
    }
  }

  // Компактная нижняя строка деталей при наведении или активном фильтре
  const inspector = useMemo(() => {
    const focusCat = focusedCat ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    if (!focusCat) return null;
    const cell = liveLayout.cells.find((c) => c.category === focusCat);
    const dom = CLOUD_DOMAINS.find((d) => d.category === focusCat);
    if (!cell || !dom) return null;
    const style = DOMAIN_STYLES[focusCat] ?? DOMAIN_STYLES.Программирование;
    const subCell =
      (hoveredSubId ? cell.subCells.find((s) => s.id === hoveredSubId) : null) ??
      cell.subCells.find(
        (s) =>
          (s.kind === 'sub' && s.subObj?.id === selectedSubId) ||
          (s.kind === 'kw' && s.keyword && selectedKeyword?.toLowerCase() === s.keyword.toLowerCase()),
      ) ??
      null;

    return {
      category: focusCat,
      title: subCell ? `${cell.shortLabel} › ${subCell.fullLabel}` : dom.category,
      meta: subCell
        ? `${subCell.demand.toLocaleString('ru-RU')} уч. · ${subCell.sharePct}% раздела`
        : `${cell.demand.toLocaleString('ru-RU')} уч. · ${cell.sharePct}% · нажмите на подраздел`,
      color: style.accent,
      keywords: (subCell?.subObj?.keywords ?? dom.keywords).slice(0, 5),
    };
  }, [focusedCat, hoveredSubId, selectedCategory, selectedSubId, selectedKeyword, liveLayout.cells]);

  const anyDim = focusedCat !== null || hasActiveFilter;

  return (
    <section
      className="card cloud-map"
      aria-label="Карта направлений курсов"
      data-layout-orientation={orientation}
      style={{
        padding: 0,
        overflow: 'hidden',
        border: '1px solid var(--border)',
      }}
    >
      {/* Минималистичная шапка в одну строку */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          padding: '10px 16px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 14 }}>Карта направлений</strong>
          <span
            title={
              snapshot
                ? `Версия v${snapshot.version} · обновлено ${formatShortDate(snapshot.builtAt)}`
                : 'Автообновление раз в неделю'
            }
            style={{
              fontSize: 11.5,
              color: 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <CalendarClock size={12} />
            {snapshot ? `до ${formatShortDate(snapshot.nextRebuildAt)}` : 'раз в неделю'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {motion.reducedMotion && <button type="button" className="btn btn-secondary btn-sm" title="Включить анимации только в SPRIQ" onClick={()=>setMotionPreference("full")}>Включить плавное движение</button>}
          {isAdmin && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleAdminRebuild()}
              disabled={rebuilding}
              title="Перестроить карту по текущему спросу"
            >
              {rebuilding ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
              Перестроить
            </button>
          )}
          {(hasActiveFilter || (isMobile && focusedCat)) && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label="Сброс фильтров"
              onClick={() => {
                setFocusedCat(null);
                setHoveredSubId(null);
                onResetFilters();
              }}
            >
              <RotateCcw size={13} /> Сброс
            </button>
          )}
        </div>
      </div>

      {/* Единая «водяная» интерактивная карта направлений: наведение расширяет ячейку и открывает все разделы прямо на месте */}
      <div
        style={{
          padding: 0,
          overflow: 'hidden',
          background: isDark ? '#0b1017' : '#e6edf4',
          display: isMobile ? 'flex' : 'block',
          justifyContent: isMobile ? 'center' : undefined,
          position: 'relative',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${liveLayout.width} ${liveLayout.height}`}
          width="100%"
          role="group"
          data-testid="cloud-map-geometry"
          data-water-active={waterActive ? "true" : "false"}
          data-water-focus={focusedCat??""}
          className="original-water-map"
          aria-label="Интерактивная карта востребованных направлений с эффектом воды"
          onPointerMove={handleSvgMouseMove}
          style={{
            display: 'block',
            maxWidth: isMobile ? 480 : undefined,
            aspectRatio: isMobile ? '1 / 1' : undefined,
            userSelect: 'none',
            touchAction: 'manipulation',
          }}
        >
          <defs>
            {liveLayout.cells.filter(cell=>cell.category===focusedCat).map((cell) => (
              <clipPath key={`vc_${cell.category}`} id={clipPrefix+"-cell-"+cell.rank}>
                <path d={cell.clipPath} />
              </clipPath>
            ))}
            {cursorSpot && (
              <radialGradient
                id={clipPrefix+"-sheen"}
                cx={cursorSpot.x}
                cy={cursorSpot.y}
                r={isMobile ? 120 : 190}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor={isDark ? '#5eead4' : '#ffffff'} stopOpacity={isDark ? 0.14 : 0.34} />
                <stop offset="55%" stopColor={isDark ? '#0e7490' : '#bae6fd'} stopOpacity={isDark ? 0.05 : 0.12} />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
            )}
          </defs>

          <g>
            {liveLayout.cells.map((cell) => {
              const style = DOMAIN_STYLES[cell.category] ?? DOMAIN_STYLES.Программирование;
              const isFocused = focusedCat === cell.category;
              const isBright = !anyDim || brightCats.has(cell.category);
              const fill = isDark ? style.fillDark : style.fillLight;
              const shades = isDark ? style.subShadesDark : style.subShadesLight;
              const stroke = isDark ? style.strokeDark : style.strokeLight;
              const textColor = isDark ? style.textDark : style.textLight;

              return (
                <g
                  key={cell.category}
                  role="button"
                  tabIndex={0}
                  data-water-category={cell.category}
                  aria-pressed={selectedCategory===cell.category}
                  aria-label={`${cell.category} (${cell.sharePct}%)`}
                  style={{
                    cursor: 'pointer',
                    opacity: isBright ? 1 : focusedCat ? (isDark ? 0.52 : 0.62) : 0.25,
                    filter: isBright || focusedCat ? 'none' : 'grayscale(0.55)',
                    transition: 'opacity 180ms ease, filter 180ms ease',

                  }}
                  onFocus={(e) => {
                    if(e.target===e.currentTarget&&e.currentTarget.matches(":focus-visible"))setFocusedCat(cell.category);
                  }}
                  onClick={(e) => {
                    const pt = toSvgPoint(e.clientX, e.clientY);
                    if (pt && simRef.current) {
                      if(!isMobile&&!motion.reducedMotion){pendingRef.current={...pt,t:performance.now(),click:true};spawnRipple(pt.x,pt.y,true);wakeRef.current();}
                    }
                    if ((isMobile||motion.reducedMotion) && focusedCat !== cell.category) {
                      // На телефоне первый тап расширяет направление на месте, открывая все подразделы
                      setFocusedCat(cell.category);
                      setHoveredSubId(null);
                      return;
                    }
                    const next = selectedCategory === cell.category && !selectedSubId && !selectedKeyword
                      ? 'Все'
                      : cell.category;
                    onSelectCategory(next);
                  }}
                  onKeyDown={(e) => {
                    if (e.target===e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      if (focusedCat !== cell.category) {
                        setFocusedCat(cell.category);
                      } else {
                        onSelectCategory(selectedCategory === cell.category ? 'Все' : cell.category);
                      }
                    }
                  }}
                >
                  {!isFocused && (
                    <>
                      <path
                        data-water-path={cell.rank}
                        d={cell.softPath}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isDark ? 2.0 : 1.6}
                        strokeLinejoin="round"
                      />
                      <text
                        data-water-label={cell.rank}
                        data-water-category={cell.category}
                        x={cell.titleX}
                        y={cell.titleY}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={textColor}
                        fontSize={cell.titleFont}
                        fontWeight={800}
                        letterSpacing="-0.02em"
                        fontFamily="Inter, system-ui, sans-serif"
                        style={{ pointerEvents: 'none' }}
                      >
                        {cell.shortLabel}
                      </text>
                    </>
                  )}

                  {isFocused && (
                    <g>
                      <path
                        data-water-path={cell.rank}
                        d={cell.softPath}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={2.6}
                        strokeLinejoin="round"
                      />
                      <g aria-label="Подразделы" clipPath={"url(#"+clipPrefix+"-cell-"+cell.rank+")"}>
                        {cell.subCells.map((sc) => {
                          const isSubHot =
                            hoveredSubId === sc.id ||
                            (sc.kind === 'sub' && selectedSubId === sc.subObj?.id) ||
                            (sc.kind === 'kw' &&
                              sc.keyword &&
                              selectedKeyword?.toLowerCase() === sc.keyword.toLowerCase());
                          const anySubActive =
                            hoveredSubId !== null ||
                            Boolean(selectedSubId) ||
                            Boolean(selectedKeyword);
                          const showShare = sc.labelFont >= 11.2;

                          return (
                            <g
                              key={sc.id}
                              role="button"
                              tabIndex={0}
                              aria-label={sc.fullLabel}
                              aria-pressed={sc.kind==="sub"?selectedSubId===sc.subObj?.id:selectedKeyword?.toLowerCase()===sc.keyword?.toLowerCase()}
                              data-water-sub={sc.id}
                              onKeyDown={(e)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();handleSubCellClick(cell.category,sc);}}}
                              onFocus={()=>setHoveredSubId(sc.id)}
                              onBlur={()=>setHoveredSubId(prev=>prev===sc.id?null:prev)}
                              onMouseEnter={() => {
                                if (!isMobile) setHoveredSubId(sc.id);
                              }}
                              onMouseLeave={() => {
                                if (!isMobile) setHoveredSubId((prev) => (prev === sc.id ? null : prev));
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                const pt = toSvgPoint(e.clientX, e.clientY);
                                if (pt&&!isMobile&&!motion.reducedMotion){pendingRef.current={...pt,t:performance.now(),click:true};spawnRipple(pt.x,pt.y,true);wakeRef.current();}
                                handleSubCellClick(cell.category, sc);
                              }}
                            >
                              <path
                                d={sc.softPath}
                                fill={shades[sc.shadeStep % shades.length]}
                                stroke={isSubHot ? stroke : isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.5)'}
                                strokeWidth={isSubHot ? 2.4 : 1.0}
                                strokeLinejoin="round"
                                style={{
                                  opacity: anySubActive && !isSubHot ? 0.58 : 1,
                                  filter: isSubHot
                                    ? isDark ? 'brightness(1.12)' : 'saturate(1.09)'
                                    : 'none',
                                  transition: 'opacity 140ms ease, filter 140ms ease',
                                }}
                              />
                              <text
                                x={sc.labelX}
                                y={showShare ? sc.labelY - Math.min(6, sc.labelFont * 0.34) : sc.labelY}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill={textColor}
                                fontSize={sc.labelFont}
                                fontWeight={isSubHot ? 800 : 700}
                                letterSpacing="-0.015em"
                                fontFamily="Inter, system-ui, sans-serif"
                                opacity={anySubActive && !isSubHot ? 0.72 : 1}
                                style={{ pointerEvents: 'none' }}
                              >
                                {sc.label}
                              </text>
                              {showShare && (
                                <text
                                  x={sc.labelX}
                                  y={sc.labelY + Math.max(9.5, sc.labelFont * 0.68)}
                                  textAnchor="middle"
                                  dominantBaseline="central"
                                  fill={textColor}
                                  fontSize={Math.max(9, Math.min(11.5, sc.labelFont * 0.6))}
                                  fontWeight={600}
                                  fontFamily="JetBrains Mono, monospace"
                                  opacity={anySubActive && !isSubHot ? 0.5 : 0.72}
                                  style={{ pointerEvents: 'none' }}
                                >
                                  {sc.sharePct}%
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </g>
                      <path
                        d={cell.softPath}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={2.6}
                        strokeLinejoin="round"
                        style={{ pointerEvents: 'none' }}
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* Деликатный блик воды под курсором */}
          {cursorSpot && (
            <rect
              data-water-sheen=""
              opacity="1"
              x={0}
              y={0}
              width={liveLayout.width}
              height={liveLayout.height}
              fill={"url(#"+clipPrefix+"-sheen)"}
              style={{ pointerEvents: 'none' }}
            />
          )}

          {/* Расходящиеся круги на воде при движении и кликах */}
          {ripples.map((rp) => (
            <circle
              key={rp.id}
              cx={rp.x}
              cy={rp.y}
              r={7}
              opacity=".62"
              fill="none"
              stroke={isDark ? 'rgba(94, 234, 212, 0.7)' : 'rgba(11, 93, 107, 0.42)'}
              className="original-water-ripple"
              data-water-ripple={rp.id}
            />
          ))}
        </svg>
      </div>

      {/* Компактная нижняя строка деталей — появляется при наведении или активном фильтре */}
      {inspector && (
        <div
          style={{
            padding: '8px 16px',
            borderTop: '1px solid var(--border)',
            background: 'var(--surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: inspector.color,
                flexShrink: 0,
              }}
            />
            <strong style={{ fontSize: 13 }}>{inspector.title}</strong>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {inspector.meta}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {inspector.keywords.map((kw) => {
              const active = selectedKeyword?.toLowerCase() === kw.toLowerCase();
              return (
                <button
                  key={kw}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999 }}
                  onClick={() => onSelectKeyword(active ? null : kw, inspector.category)}
                >
                  #{kw}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
