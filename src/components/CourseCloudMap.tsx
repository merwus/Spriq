import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarClock, Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import type { CustomCourse, CustomStepType } from '../data/customCoursesCatalog';
import { CLOUD_DOMAINS, type CloudSubDomain } from '../data/programKeywords';
import { getAuthHeaders } from '../services/authApi';
import { buildVoronoiCloudMap } from '../services/voronoiCloudEngine';
import { mountCloudWaterMotion } from '../services/cloudWaterMotion';
import { WATER_MAX_WAVES } from '../services/cloudWaterGeometry';
import './cloudMapMotion.css';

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
  courses, matchingCourses, serverDemand, userRole='user', onToast,
  searchQuery, selectedCategory, selectedSubId, selectedKeyword, selectedLevel, selectedStepType,
  onSelectCategory, onSelectSubDomain, onSelectKeyword, onResetFilters,
}: CourseCloudMapProps) {
  const isDark=useIsDarkTheme(), isMobile=useIsMobileMap();
  const orientation=isMobile?'portrait':'landscape';
  const svgRef=useRef<SVGSVGElement>(null);
  const svgId='course-water-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const [snapshot,setSnapshot]=useState<CloudMapSnapshot|null>(null);
  const [rebuilding,setRebuilding]=useState(false);

  useEffect(()=>{
    const controller=new AbortController();
    void fetch('/api/courses/cloud-map?days=90',{signal:controller.signal})
      .then(r=>r.ok?r.json():null)
      .then((data:CloudMapSnapshot|null)=>{if(!controller.signal.aborted&&data?.demandByCategory)setSnapshot(data);})
      .catch(()=>{});
    return ()=>controller.abort();
  },[]);

  const handleAdminRebuild=useCallback(async()=>{
    if(userRole!=='admin'||rebuilding)return;
    setRebuilding(true);
    try {
      const res=await fetch('/api/courses/cloud-map/rebuild?days=90',{
        method:'POST',credentials:'include',headers:getAuthHeaders(),
      });
      const data=await res.json().catch(()=>({})) as CloudMapSnapshot&{detail?:string};
      if(!res.ok){onToast?.(data.detail??'Не удалось перестроить карту.');return;}
      setSnapshot(data);onToast?.('Карта обновлена (v'+data.version+').');
    }catch{onToast?.('Не удалось связаться с сервером.');}
    finally{setRebuilding(false);}
  },[userRole,rebuilding,onToast]);

  // Geometry is an immutable snapshot. Its cache key follows values, not the
  // parent array's reference. Hovering, scrolling and selecting never rerun the solver.
  const demandKey=JSON.stringify(Object.fromEntries(CLOUD_DOMAINS.map(dom=>{
    const combined=snapshot?.combinedDemandByCategory?.[dom.category];
    const server=snapshot?.demandByCategory?.[dom.category]??serverDemand?.demandByCategory?.[dom.category]??0;
    const local=courses.filter(c=>c.category===dom.category).reduce((n,c)=>n+Math.min(250,c.learnersCount),0);
    return [dom.category,combined??dom.demand3m+server+Math.round(local*0.25)];
  })));
  const layout=useMemo(()=>buildVoronoiCloudMap(JSON.parse(demandKey) as Record<string,number>,orientation,false),[demandKey,orientation]);
  useEffect(()=>{
    const svg=svgRef.current;
    return svg?mountCloudWaterMotion(svg,layout):undefined;
  },[layout]);
  const filterActive=Boolean(searchQuery.trim()||selectedCategory!=='Все'||selectedSubId||selectedKeyword||selectedLevel!=='ALL'||selectedStepType!=='ALL');
  const matchingCategories=new Set(matchingCourses.map(c=>c.category));
  const selectedDomain=CLOUD_DOMAINS.find(d=>d.category===selectedCategory);
  const selectedCell=layout.cells.find(c=>c.category===selectedCategory);
  const selectedSub=selectedDomain?.subdomains.find(s=>s.id===selectedSubId);
  const terms=selectedSub?.keywords??selectedDomain?.keywords??[];
  const toggleCategory=(category:string)=>onSelectCategory(selectedCategory===category&&!selectedSubId&&!selectedKeyword?'Все':category);

  return <section className="card cloud-map" aria-label="Карта направлений курсов"
    data-layout-orientation={orientation} style={{padding:0,overflow:'hidden',border:'1px solid var(--border)'}}>
    <header className="cloud-map-head" style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:10,padding:'12px 16px',borderBottom:'1px solid var(--border)'}}>
      <div>
        <strong style={{fontSize:15}}>Карта направлений</strong>
        <p style={{fontSize:12,margin:'4px 0 0',color:'var(--text-secondary)',display:'flex',alignItems:'center',gap:5,flexWrap:'wrap'}}>
          <CalendarClock size={12}/>{snapshot?'Следующее обновление '+formatShortDate(snapshot.nextRebuildAt):'Оценка спроса · обновление раз в неделю'}
        </p>
      </div>
      <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
        {userRole==='admin'&&<button type="button" className="btn btn-primary btn-sm" disabled={rebuilding} onClick={()=>void handleAdminRebuild()}>
          {rebuilding?<Loader2 size={13} className="spin"/>:<RefreshCw size={13}/>} Перестроить
        </button>}
        {filterActive&&<button type="button" className="btn btn-secondary btn-sm" onClick={onResetFilters}><RotateCcw size={13}/> Сброс фильтров</button>}
      </div>
    </header>
    <div style={{padding:'12px 16px 0',color:'var(--text-secondary)',fontSize:12.5,lineHeight:1.55}}>
      Нажмите на область или выберите направление в списке. Размер области отражает оценку спроса.
      <span className="cloud-water-hint"> Движение курсора мягко изгибает области, а щелчок оставляет расходящуюся волну.</span>
      {filterActive&&<span className="badge" style={{marginLeft:6}}>{matchingCourses.length} по фильтрам</span>}
    </div>
    <div className="cloud-water-surface">
      <svg ref={svgRef} viewBox={'0 0 '+layout.width+' '+layout.height} width="100%" aria-hidden="true" focusable="false"
        className="cloud-water-svg" data-testid="cloud-map-geometry" data-water-active="false"
        style={{display:'block',maxWidth:isMobile?480:undefined,userSelect:'none',touchAction:'manipulation'}}>
        <defs>
          {layout.cells.map((cell,i)=>{
            const style=DOMAIN_STYLES[cell.category]??DOMAIN_STYLES.Программирование;
            return <linearGradient key={cell.category} id={svgId+'-tint-'+i} x1="0%" y1="0%" x2="88%" y2="100%">
              <stop offset="0%" stopColor={isDark?style.subShadesDark[0]:style.subShadesLight[0]}/>
              <stop offset="62%" stopColor={isDark?style.fillDark:style.fillLight}/>
              <stop offset="100%" stopColor={isDark?style.subShadesDark[1]:style.subShadesLight[1]}/>
            </linearGradient>;
          })}
          <radialGradient id={svgId+'-shine'} cx="43%" cy="40%" fx="38%" fy="34%">
            <stop offset="0%" stopColor={isDark?'#bff8e9':'#ffffff'} stopOpacity={isDark?.23:.55}/>
            <stop offset="46%" stopColor={isDark?'#9df4dd':'#ffffff'} stopOpacity={isDark?.11:.26}/>
            <stop offset="85%" stopColor={isDark?'#5edac4':'#d7f0f8'} stopOpacity=".045"/>
            <stop offset="100%" stopColor={isDark?'#5edac4':'#ffffff'} stopOpacity="0"/>
          </radialGradient>
          {/* Radial annulus: a broad crest and a darker trough without SVG blur filters. */}
          <radialGradient id={svgId+'-crest'}>
            <stop offset="0%" stopColor={isDark?'#083e38':'#075b59'} stopOpacity="0"/>
            <stop offset="68%" stopColor={isDark?'#083e38':'#075b59'} stopOpacity="0"/>
            <stop offset="78%" stopColor={isDark?'#041b20':'#075b59'} stopOpacity={isDark?.20:.13}/>
            <stop offset="85%" stopColor={isDark?'#7cebd5':'#ffffff'} stopOpacity={isDark?.17:.32}/>
            <stop offset="91%" stopColor={isDark?'#c9fff3':'#ffffff'} stopOpacity={isDark?.40:.53}/>
            <stop offset="96%" stopColor={isDark?'#63e2c7':'#ffffff'} stopOpacity={isDark?.18:.22}/>
            <stop offset="100%" stopColor={isDark?'#63e2c7':'#ffffff'} stopOpacity="0"/>
          </radialGradient>
        </defs>
        {layout.cells.map((cell,index)=>{
          const style=DOMAIN_STYLES[cell.category]??DOMAIN_STYLES.Программирование;
          const active=selectedCategory===cell.category;
          const bright=!filterActive||active||(selectedCategory==='Все'&&matchingCategories.has(cell.category));
          const stroke=isDark?style.strokeDark:style.strokeLight;
          return <g key={'domain-'+cell.category} data-water-category={cell.category} onClick={()=>toggleCategory(cell.category)}
            className="cloud-map-cell" style={{cursor:'pointer',opacity:bright?1:0.62}}>
            <path data-water-path={index} d={cell.softPath} fill={'url(#'+svgId+'-tint-'+index+')'} stroke={stroke} strokeWidth={active?3.5:1.4} strokeLinejoin="round"/>
          </g>;
        })}
        <g className="cloud-water-effects" aria-hidden="true" pointerEvents="none">
          <circle data-water-sheen="" cx="0" cy="0" r="1" opacity="0" fill={'url(#'+svgId+'-shine)'} />
          {Array.from({length:WATER_MAX_WAVES},(_,i)=><g key={i} data-water-ripple={i} opacity="0" fill="none">
            <circle r="1" fill={'url(#'+svgId+'-crest)'} stroke="none" opacity=".8"/>
            <circle r=".98" stroke={isDark?'#bff8e9':'#ffffff'} strokeWidth={1.8} strokeOpacity=".86" vectorEffect="non-scaling-stroke"/>
            <circle r=".88" stroke={isDark?'#4edabb':'#075b59'} strokeWidth={1.1} strokeOpacity={isDark?.35:.26} vectorEffect="non-scaling-stroke"/>
          </g>)}
        </g>
        {/* Labels remain above the translucent water layer. They follow pressure
            gently but never lose contrast or intercept pointer input. */}
        <g pointerEvents="none">
          {layout.cells.map((cell,index)=>{
            const style=DOMAIN_STYLES[cell.category]??DOMAIN_STYLES.Программирование;
            const active=selectedCategory===cell.category;
            const bright=!filterActive||active||(selectedCategory==='Все'&&matchingCategories.has(cell.category));
            return <text key={'label-'+cell.category} data-water-category={cell.category} data-water-label={index}
              x={cell.titleX} y={cell.titleY} textAnchor="middle" dominantBaseline="central"
              fill={isDark?style.textDark:style.textLight} fontSize={cell.titleFont} fontWeight={active?800:700}
              fontFamily="system-ui,sans-serif" opacity={bright?1:.62} className="cloud-map-cell">{cell.shortLabel}</text>;
          })}
        </g>
      </svg>
    </div>
    <div style={{padding:'0 16px 14px',display:'grid',gap:8}}>
      <div role="group" aria-label="Направления" className="cloud-category-list"
        style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 218px),1fr))',gap:7}}>
        {layout.cells.map(c=><button type="button" key={c.category} aria-pressed={selectedCategory===c.category}
          className={'btn btn-sm '+(selectedCategory===c.category?'btn-primary':'btn-secondary')}
          onClick={()=>toggleCategory(c.category)}
          style={{whiteSpace:'normal',justifyContent:'space-between',textAlign:'left',minHeight:40,gap:8,padding:'7px 9px'}}>
          <span style={{wordBreak:'normal',overflowWrap:'normal',hyphens:'manual'}}>{c.category}</span><span className="mono" style={{flexShrink:0}}>{c.sharePct}%</span>
        </button>)}
      </div>
      {selectedDomain&&selectedCell&&<div className="card-subtle" style={{display:'grid',gap:12,padding:12,minWidth:0}}>
        <div>
          <strong style={{fontSize:14.5}}>{selectedDomain.category}</strong>
          <p style={{margin:'4px 0 0',fontSize:12,color:'var(--text-secondary)'}}>Оценка доли направления: {selectedCell.sharePct}% · Уточните подраздел.</p>
        </div>
        <div role="group" aria-label="Подразделы" style={{display:'flex',gap:6,flexWrap:'wrap'}}>
          {selectedDomain.subdomains.map(sub=><button type="button" key={sub.id}
            aria-pressed={selectedSubId===sub.id}
            className={'btn btn-sm '+(selectedSubId===sub.id?'btn-primary':'btn-secondary')}
            style={{whiteSpace:'normal',maxWidth:'100%'}}
            onClick={()=>onSelectSubDomain(selectedDomain.category,selectedSubId===sub.id?null:sub)}>{sub.label}</button>)}
        </div>
        {terms.length>0&&<div style={{display:'grid',gap:6}}>
          <span style={{fontSize:12.5,fontWeight:700,color:'var(--text-secondary)'}}>Ключевые слова{selectedSub?' · '+selectedSub.label:''}</span>
          <div role="group" aria-label="Ключевые слова" style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {terms.slice(0,8).map(kw=><button type="button" key={kw} aria-pressed={selectedKeyword?.toLowerCase()===kw.toLowerCase()}
              className={'btn btn-sm '+(selectedKeyword?.toLowerCase()===kw.toLowerCase()?'btn-primary':'btn-secondary')}
              onClick={()=>onSelectKeyword(selectedKeyword?.toLowerCase()===kw.toLowerCase()?null:kw,selectedDomain.category)}>#{kw}</button>)}
          </div>
          {terms.length>8&&<details><summary style={{fontSize:12.5,cursor:'pointer'}}>Все остальные ({terms.length-8})</summary>
            <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}}>
              {terms.slice(8).map(kw=><button type="button" key={kw} aria-pressed={selectedKeyword?.toLowerCase()===kw.toLowerCase()}
                className={'btn btn-sm '+(selectedKeyword?.toLowerCase()===kw.toLowerCase()?'btn-primary':'btn-secondary')}
                onClick={()=>onSelectKeyword(selectedKeyword?.toLowerCase()===kw.toLowerCase()?null:kw,selectedDomain.category)}>#{kw}</button>)}
            </div>
          </details>}
        </div>}
      </div>}
    </div>
  </section>;
}
