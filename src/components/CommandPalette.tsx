import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calculator,
  Code2,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { ALL_CS_LESSONS } from '../data/cs/csHubCatalog';
import { EDUCATIONAL_KEYWORDS } from '../data/programKeywords';
import { PROGRAMMING_LANGUAGES } from '../data/programmingCurriculum';
import type { LearningSectionId } from '../services/resumeTracker';
import type { RouteId, StudyAssistantSectionId } from '../types';

export interface CommandPaletteTarget {
  route: RouteId;
  learningSection?: LearningSectionId;
  studyAssistantSection?: StudyAssistantSectionId;
  langId?: string;
  topicId?: string;
  csLessonId?: string;
  practiceReview?: boolean;
}

interface CommandItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  keywords: string[];
  icon: React.ReactNode;
  target: CommandPaletteTarget;
}

interface CommandPaletteProps {
  open: boolean;
  closing?: boolean;
  sidebarPinned?: boolean;
  onClose: () => void;
  onSelect: (target: CommandPaletteTarget) => void;
}

export function CommandPalette({
  open,
  closing = false,
  sidebarPinned = false,
  onClose,
  onSelect,
}: CommandPaletteProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef=useRef<HTMLDivElement>(null);
  const picked=useRef(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      { id: 'nav_overview', group: 'Разделы', title: 'Обзор', subtitle: 'Главная, сетка активности и продолжение', keywords: EDUCATIONAL_KEYWORDS.overview, icon: <LayoutDashboard size={15} />, target: { route: 'overview' } },
      { id: 'nav_learning', group: 'Разделы', title: 'Обучение', subtitle: 'ЕГЭ, ОГЭ, программирование и языки', keywords: EDUCATIONAL_KEYWORDS.learning, icon: <BookOpen size={15} />, target: { route: 'learning' } },
      { id: 'nav_ege', group: 'Разделы', title: 'ЕГЭ', subtitle: 'Предметы, тематические уроки и тренировочные варианты', keywords: EDUCATIONAL_KEYWORDS.ege, icon: <BookOpen size={15} />, target: { route: 'learning', learningSection: 'ege' } },
      { id: 'nav_oge', group: 'Разделы', title: 'ОГЭ', subtitle: 'Предметы 9 класса, объяснения и практика', keywords: EDUCATIONAL_KEYWORDS.oge, icon: <BookOpen size={15} />, target: { route: 'learning', learningSection: 'oge' } },
      { id:'nav_digital',group:'Разделы',title:'Цифровые навыки',subtitle:'Таблицы, графики и проверка источников',keywords:['таблицы','csv','графики','формулы','фактчек','презентация','проверка ИИ'],icon:<BookOpen size={15}/>,target:{route:'learning',learningSection:'digital'} },
      { id: 'nav_english', group: 'Разделы', title: 'Иностранные языки (EN / DE / FR / ES / ZH)', subtitle: 'Языки • уроки, словари SM-2, чтение, письмо и речь', keywords: [...EDUCATIONAL_KEYWORDS.languages, 'немецкий', 'французский', 'испанский', 'китайский', 'hsk'], icon: <BookOpen size={15} />, target: { route: 'learning', learningSection: 'languages' } },
      { id: 'nav_assistant', group: 'Разделы', title: 'Помощник в учёбе', subtitle: 'Спринт-защита, конспекты и тренажёр собеседований', keywords: ['помощник', 'учеба', 'конспекты', 'защита', 'собеседование'], icon: <ShieldCheck size={15} />, target: { route: 'study_assistant' } },
      { id: 'nav_defense', group: 'Разделы', title: 'Спринт-защита', subtitle: 'Помощник в учёбе • разбор отчёта и тест комиссии', keywords: EDUCATIONAL_KEYWORDS.defense, icon: <ShieldCheck size={15} />, target: { route: 'study_assistant', studyAssistantSection: 'defense' } },
      { id: 'nav_notes', group: 'Разделы', title: 'Конспекты', subtitle: 'Помощник в учёбе • фото, диктофон, карточки SM-2 и печать шпаргалок', keywords: ['конспект', 'заметки', 'шпаргалка', 'диктофон', 'фото', 'доска', 'карточки', 'печать'], icon: <FileText size={15} />, target: { route: 'study_assistant', studyAssistantSection: 'notes' } },
      { id: 'nav_interview', group: 'Разделы', title: 'Тренажёр собеседований', subtitle: 'Помощник в учёбе • 6 отраслей, своя вакансия и live code', keywords: ['собеседование', 'интервью', 'вакансия', 'резюме', 'hr', 'star', 'лайвкодинг'], icon: <Briefcase size={15} />, target: { route: 'study_assistant', studyAssistantSection: 'interview' } },
      { id: 'nav_spriki', group: 'Разделы', title: 'Сприки и мини-игры', subtitle: 'Математика, логика, судоку, шахматы, морской бой', keywords: EDUCATIONAL_KEYWORDS.spriki, icon: <Calculator size={15} />, target: { route: 'spriki' } },
      { id: 'nav_courses', group: 'Разделы', title: 'Пользовательские программы', subtitle: 'Каталог сообщества и студия автора', keywords: EDUCATIONAL_KEYWORDS.custom_courses, icon: <FolderKanban size={15} />, target: { route: 'custom_courses' } },
      { id: 'nav_profile', group: 'Разделы', title: 'Профиль и бэкап', subtitle: 'Аккаунт, SM-2, экспорт и сброс', keywords: EDUCATIONAL_KEYWORDS.profile, icon: <User size={15} />, target: { route: 'profile' } },
    ];

    for (const lang of PROGRAMMING_LANGUAGES) {
      const langKws = EDUCATIONAL_KEYWORDS.programmingLangs[lang.id] ?? [];
      base.push({
        id: `lang_${lang.id}`,
        group: 'Языки',
        title: lang.name,
        subtitle: `${lang.topics.length} тем • ${lang.tagline}`,
        keywords: langKws,
        icon: <Code2 size={15} />,
        target: { route: 'learning', learningSection: 'code', langId: lang.id },
      });
      for (const t of lang.topics) {
        base.push({
          id: `t_${t.id}`,
          group: lang.name,
          title: t.title,
          subtitle: `${lang.name} • ${t.level}${t.masteryGroup ? ` • ${t.masteryGroup}` : ''}`,
          keywords: [...langKws.slice(0, 4), t.level.toLowerCase(), ...(t.masteryGroup ? [t.masteryGroup.toLowerCase()] : [])],
          icon: <Code2 size={14} />,
          target: { route: 'learning', learningSection: 'code', langId: lang.id, topicId: t.id },
        });
      }
    }

    for (const l of ALL_CS_LESSONS) {
      const prefix = l.id.startsWith('cs_prin_')
        ? 'principles'
        : l.id.startsWith('cs_pat_')
          ? 'patterns'
          : l.id.startsWith('cs_sd_')
            ? 'system_design'
            : l.id.startsWith('cs_eng_')
              ? 'engineering'
              : 'algorithms';
      base.push({
        id: `cs_${l.id}`,
        group: 'Инженерия и CS',
        title: l.title,
        subtitle: `${l.group} • ${l.level}`,
        keywords: EDUCATIONAL_KEYWORDS.csGroups[prefix] ?? [],
        icon: <BookOpen size={14} />,
        target: { route: 'learning', learningSection: 'code', csLessonId: l.id },
      });
    }

    return base;
  }, []);

  const filtered = useMemo(() => {
    const normalize=(text:string)=>text.toLocaleLowerCase().replace(/ё/g,'е').trim();
    const q=normalize(query);
    if(!q)return items.filter(item=>['nav_overview','nav_learning','nav_assistant','nav_spriki','nav_courses','nav_profile'].includes(item.id));
    const tokens=q.split(/\s+/).filter(Boolean);
    return items.map(item=>{
      const title=normalize(item.title);
      const full=normalize([item.title,item.subtitle,item.group,...item.keywords].join(' '));
      if(!tokens.every(token=>full.includes(token)))return {item,score:-1};
      const score=(title===q?100:title.startsWith(q)?60:title.includes(q)?36:0)+tokens.filter(token=>title.includes(token)).length*12;
      return {item,score};
    }).filter(row=>row.score>=0).sort((a,b)=>b.score-a.score).map(row=>row.item);
  }, [items, query]);

  useEffect(() => {
    if (open) {
      const focused=document.activeElement instanceof HTMLElement&&document.activeElement!==document.body?document.activeElement:null;
      const trigger=focused??[...document.querySelectorAll<HTMLElement>('.search-trigger,.mobile-header button[aria-label="Поиск"]')].find(el=>el.getClientRects().length);
      picked.current=false;
      inputRef.current?.focus();
      return ()=>{if(picked.current){requestAnimationFrame(()=>document.getElementById('main-content')?.focus({preventScroll:true}));}else if(trigger?.isConnected)trigger.focus({preventScroll:true});};
    }
  }, [open]);

  useEffect(()=>{
    const item=filtered[activeIdx];
    if(open&&item)document.getElementById('palette-option-'+item.id)?.scrollIntoView({block:'nearest',behavior:'instant'});
  },[activeIdx,filtered,open]);

  if (!open && !closing) return null;

  function pick(item: CommandItem) {
    picked.current=true;
    onSelect(item.target);
    onClose();
  }


  return (
    <>
      <div className={`search-drawer-catcher${closing?' is-closing':''}`} onClick={open?onClose:undefined} aria-hidden="true"/>
      <div ref={dialogRef} role={open?'dialog':undefined} aria-modal={open?true:undefined} aria-hidden={closing?true:undefined} inert={closing} aria-labelledby="spriq-palette-title" className={`search-drawer ${sidebarPinned?'sidebar-pinned':''}${closing?' is-closing':''}`}
        onKeyDown={e=>{
          if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();return;}
          if(e.key!=='Tab')return;
          const focusables=[...(dialogRef.current?.querySelectorAll<HTMLElement>('input,button:not(:disabled),[tabindex="0"]')??[])].filter(el=>el.tabIndex>=0&&el.getClientRects().length);
          const first=focusables[0],last=focusables.at(-1),current=document.activeElement;
          if(e.shiftKey&&current===first){e.preventDefault();last?.focus();}
          else if(!e.shiftKey&&current===last){e.preventDefault();first?.focus();}
        }}>
        <div className="search-drawer-inner">
          <div className="palette-heading">
            <div><h2 id="spriq-palette-title">Найти в Spriq</h2></div>
            <button type="button" className="btn btn-ghost btn-sm" aria-label="Закрыть поиск" onClick={onClose}><X size={20}/></button>
          </div>
          <div className="search-drawer-bar">
            <Search size={20} color="var(--accent)" aria-hidden="true" style={{flexShrink:0}}/>
            <input ref={inputRef} role="combobox" aria-label="Поиск разделов и уроков" aria-controls="spriq-palette-results" aria-expanded="true" aria-autocomplete="list" aria-activedescendant={filtered[activeIdx]?`palette-option-${filtered[activeIdx].id}`:undefined}
              className="search-drawer-input" value={query} onChange={e=>{setQuery(e.target.value);setActiveIdx(0);}}
              onKeyDown={e=>{
                if(e.key==='ArrowDown'){e.preventDefault();setActiveIdx(i=>Math.max(0,Math.min(17,filtered.length-1,i+1)));}
                else if(e.key==='ArrowUp'){e.preventDefault();setActiveIdx(i=>Math.max(0,i-1));}
                else if(e.key==='Home'&&e.ctrlKey){e.preventDefault();setActiveIdx(0);}
                else if(e.key==='End'&&e.ctrlKey){e.preventDefault();setActiveIdx(Math.max(0,Math.min(17,filtered.length-1)));}
                else if(e.key==='Enter'&&filtered[activeIdx]){e.preventDefault();pick(filtered[activeIdx]);}
              }} placeholder="Раздел, предмет или тема…" autoComplete="off"/>
            {query&&<button type="button" className="btn btn-ghost btn-sm" aria-label="Очистить запрос" onClick={()=>{setQuery('');setActiveIdx(0);inputRef.current?.focus();}}><X size={16}/></button>}
          </div>
          <div className="palette-result-caption"><span>{query?'Результаты поиска':'Быстрые переходы'}</span><span role="status">{query&&filtered.length>18?`Показано 18 из ${filtered.length}`:`${query?'Найдено':'Разделов'}: ${filtered.length}`}</span></div>
          <div className="search-drawer-results" id="spriq-palette-results" role="listbox" aria-label="Результаты поиска">
            {filtered.slice(0,18).map((item,idx)=><button key={item.id} id={`palette-option-${item.id}`} type="button" role="option" aria-selected={idx===activeIdx} tabIndex={-1}
              className={`search-drawer-item ${idx===activeIdx?'active':''}`} onMouseEnter={()=>setActiveIdx(idx)} onMouseDown={e=>e.preventDefault()} onClick={()=>pick(item)}>
              <span style={{display:'inline-flex',alignItems:'center',gap:10,minWidth:0}}>
                <span className="palette-item-icon">{item.icon}</span>
                <span style={{minWidth:0}}>
                  <span className="palette-item-title">{item.title}</span><span className="palette-item-subtitle">{item.subtitle}</span>
                </span>
              </span>
              <span className="badge" style={{fontSize:10,flexShrink:0}}>{item.group}</span>
            </button>)}
            {filtered.length===0&&<div className="motion-enter" style={{padding:'22px 10px',textAlign:'center',fontSize:13.5,color:'var(--text-secondary)',overflowWrap:'anywhere'}}>Ничего не найдено по запросу «{query}».<br/>Попробуйте название раздела или более короткую фразу.</div>}
          </div>
          <footer className="palette-footer"><span><kbd>↑</kbd> <kbd>↓</kbd> выбор · <kbd>Enter</kbd> перейти</span><span><kbd>Esc</kbd> закрыть</span></footer>
        </div>
      </div>
    </>
  );
}
