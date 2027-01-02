import {PlanCard} from '../components/adaptive/PlanCard';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowRight, BookOpen, CalendarClock, Calculator, Clock3, Flame, FolderKanban, Sparkles, Target } from 'lucide-react';
import { getLastLearningSpot, type LastLearningSpot } from '../services/resumeTracker';
import { isDueForReview } from '../services/srs';
import { computeStreak, todayKey } from '../services/store';
import type { ActivityCategory, AppDataState, RouteId } from '../types';
import './overviewMotion.css';
import { ReviewQueue } from '../components/review/ReviewQueue';
import type { ReviewTarget } from '../services/reviewQueue';

interface OverviewPageProps {
  data: AppDataState;
  learnerScope?:string;
  onNavigate: (route: RouteId) => void;
  onResumeLearning: (spot: LastLearningSpot | null) => void;
  onOpenReview: (target:ReviewTarget)=>void;
  onOpenDefenseReview: () => void;
}

const CAT_LABELS: Record<ActivityCategory, string> = {
  ege: 'ЕГЭ',
  oge: 'ОГЭ',
  lang: 'Языки кода',
  cs: 'CS и принципы',
  foreign_lang: 'Иностранные языки',
  custom: 'Пользовательские курсы',
  defense: 'Спринт-защита',
  notes: 'Конспекты',
  interview: 'Собеседования',
  spriki: 'Сприки',
  games: 'Мини-игры',
};

const fullDate = new Intl.DateTimeFormat('ru-RU',{day:'numeric', month:'long',year:'numeric'});
const shortMonth = new Intl.DateTimeFormat('ru-RU',{month:'short'});
const WEEKDAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const QUICK_LINKS: Array<{route:RouteId;title:string;description:string;icon:typeof BookOpen}> = [
  {route:'learning',title:'Обучение',description:'Экзамены, код и языки',icon:BookOpen},
  {route:'study_assistant',title:'Помощник в учёбе',description:'Конспекты, защита, интервью',icon:Sparkles},
  {route:'spriki',title:'Сприки',description:'Математика, логика, игры',icon:Calculator},
  {route:'custom_courses',title:'Свои программы',description:'Курсы и студия автора',icon:FolderKanban},
];

type PreviewOrigin = 'week' | 'calendar';
type DayPreview = { key: string; origin: PreviewOrigin };
type ActivityDay = { key: string; count: number; label: string; month: string };

function activityCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}
function actionWord(count: number, withAdjective = false): string {
  const rest = count % 100;
  const last = count % 10;
  if (rest < 11 || rest > 14) {
    if (last === 1) return withAdjective ? 'учебное действие' : 'действие';
    if (last >= 2 && last <= 4) return withAdjective ? 'учебных действия' : 'действия';
  }
  return withAdjective ? 'учебных действий' : 'действий';
}
function activityLabel(count: number): string {
  return String(count) + ' ' + actionWord(count, true);
}
function getBreakdown(data: AppDataState, day: string): Array<[ActivityCategory, number]> {
  const values = data.activityDetailsByDay?.[day];
  if (!values || typeof values !== 'object') return [];
  return (Object.entries(values) as Array<[ActivityCategory, number]>)
    .map(([category, count]): [ActivityCategory, number] => [category, activityCount(count)])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
}
function dayButton(target: EventTarget | null, root: HTMLDivElement): HTMLButtonElement | null {
  const button = target instanceof Element ? target.closest<HTMLButtonElement>('button[data-day-key]') : null;
  return button && root.contains(button) && !button.disabled ? button : null;
}

export function OverviewPage({
  data,
  learnerScope='guest',
  onNavigate,
  onResumeLearning,
  onOpenReview, onOpenDefenseReview,
}: OverviewPageProps) {
  const streak = computeStreak(data.activityByDay);
  const lastSpot = useMemo(() => getLastLearningSpot(learnerScope), [learnerScope]);
  const dueReviews = data.hardQuestions.filter(isDueForReview).length;
  const hasActivity = Object.values(data.activityByDay).some(n=>activityCount(n)>0) || dueReviews>0;
  const [showEmptyHistory,setShowEmptyHistory]=useState(false);
  const showAnalytics=hasActivity||showEmptyHistory;
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pointerPreview, setPointerPreview] = useState<DayPreview | null>(null);
  const [keyboardPreview, setKeyboardPreview] = useState<DayPreview | null>(null);
  useEffect(()=>{
    let timer:number|undefined;
    const refresh=()=>{if(timer!==undefined)window.clearInterval(timer);timer=undefined;if(!document.hidden){setNow(Date.now());timer=window.setInterval(()=>setNow(Date.now()),60_000);}};
    refresh();document.addEventListener('visibilitychange',refresh);
    return()=>{document.removeEventListener('visibilitychange',refresh);if(timer!==undefined)window.clearInterval(timer);};
  },[]);
  const today = todayKey(new Date(now));
  const [focusedDay, setFocusedDay] = useState(today);
  const todayActions = activityCount(data.activityByDay[today]);

  // Seven real day totals, not a fictional goal or score.
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today + 'T12:00:00');
    day.setDate(day.getDate() - 6 + index);
    const key = todayKey(day);
    return {
      key,
      count: activityCount(data.activityByDay[key]),
      label: day.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }),
      shortLabel: day.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }),
      weekday: WEEKDAY_LABELS[(day.getDay() + 6) % 7],
    };
  }), [today, data.activityByDay]);
  const recentActions = weekDays.reduce((sum, day) => sum + day.count, 0);
  const activeWeekDays = weekDays.filter(day => day.count > 0).length;
  const weekMaximum = Math.max(1, ...weekDays.map(day => day.count));

  useEffect(() => {
    const node = calendarRef.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, [showAnalytics]);
  // Reveal an explicitly selected date horizontally. Hover never scrolls or
  // writes layout, and selection never jumps the user's vertical viewport.
  useEffect(() => {
    if (!selectedDayKey) return;
    const scroll = calendarRef.current;
    const cell = scroll?.querySelector<HTMLButtonElement>('[data-day-key="' + selectedDayKey + '"]');
    if (!scroll || !cell) return;
    const view = scroll.getBoundingClientRect();
    const item = cell.getBoundingClientRect();
    if (item.left < view.left + 28) scroll.scrollLeft -= view.left + 28 - item.left;
    else if (item.right > view.right - 5) scroll.scrollLeft += item.right - view.right + 5;
  }, [selectedDayKey]);

  // Сетка посещаемости и успехов в стиле GitHub: 20 недель × 7 дней = 140 дней
  const { weeks, monthLabels, days } = useMemo(() => {
    if (!showAnalytics) return {weeks:[],monthLabels:[],days:new Map<string,ActivityDay>()};
    const anchor = new Date(today + 'T12:00:00');
    const cells: ActivityDay[] = [];
    const totalDays = 20 * 7;
    const weekday = (anchor.getDay() + 6) % 7;
    for (let i = totalDays - 7 + weekday; i >= weekday - 6; i--) {
      const d = new Date(anchor);
      d.setDate(anchor.getDate() - i);
      const key = todayKey(d);
      cells.push({
        key,
        count: key > today ? 0 : activityCount(data.activityByDay[key]),
        label: fullDate.format(d),
        month: shortMonth.format(d),
      });
    }
    const cols: Array<typeof cells> = [];
    const mLabels: string[] = [];
    let prevMonth = '';
    for (let w = 0; w < 20; w++) {
      const col = cells.slice(w * 7, w * 7 + 7);
      cols.push(col);
      const m = col[0].month;
      mLabels.push(m !== prevMonth ? m : '');
      prevMonth = m;
    }
    return { weeks: cols, monthLabels: mLabels, days: new Map(cells.map(cell => [cell.key, cell])) };
  }, [data.activityByDay, today, showAnalytics]);

  const totalActionsInWindow = useMemo(
    () => Array.from(days.values()).reduce((sum, d) => sum + d.count, 0),
    [days],
  );
  const firstDay=weeks[0]?.[0]?.key??today;
  const selectedCell = selectedDayKey ? days.get(selectedDayKey) ?? null : null;
  const selectedBreakdown = selectedCell ? getBreakdown(data, selectedCell.key) : [];
  const preview = pointerPreview ?? keyboardPreview;
  const previewDay = days.get(preview?.key ?? selectedDayKey ?? today) ?? days.get(today);
  const previewMode = pointerPreview ? 'pointer' : keyboardPreview ? 'keyboard' : selectedCell ? 'selected' : 'today';
  const previewBreakdown = previewDay ? getBreakdown(data, previewDay.key) : [];
  const previewCategories = previewBreakdown.map(([category,count]) => (CAT_LABELS[category] ?? category) + ': ' + count);
  const previewCaption = previewCategories.length
    ? previewCategories.slice(0, 2).join(' · ') + (previewCategories.length > 2 ? ' · +' + (previewCategories.length - 2) : '')
    : previewDay?.count ? 'Категории пока не сохранены' : 'В этот день занятий не записано';
  const weekPreviewKey = pointerPreview?.origin === 'week' ? pointerPreview.key
    : keyboardPreview?.origin === 'week' ? keyboardPreview.key : selectedDayKey ?? today;
  const weekPreview = weekDays.find(day => day.key === weekPreviewKey) ?? weekDays[weekDays.length - 1];

  function activityLevel(count: number): number {
    return count===0?0:count<=2?1:count<=5?2:3;
  }

  function pointerOver(event: PointerEvent<HTMLDivElement>, origin: PreviewOrigin) {
    // One delegated pointerover/leave per group, no pointermove/rAF, no
    // permanent hover on a coarse/touch pointer.
    // A tablet can report a coarse primary pointer while a connected mouse
    // genuinely hovers. Use the actual input, not a device-wide assumption.
    if (event.pointerType !== 'mouse' && !(event.pointerType === 'pen' && event.buttons === 0)) return;
    const key = dayButton(event.target, event.currentTarget)?.dataset.dayKey;
    setPointerPreview(prev => key && (prev?.key !== key || prev?.origin !== origin)
      ? { key, origin } : key ? prev : prev?.origin === origin ? null : prev);
  }
  function pointerLeave(origin: PreviewOrigin) {
    setPointerPreview(prev => prev?.origin === origin ? null : prev);
  }
  function focusDay(event: FocusEvent<HTMLDivElement>, origin: PreviewOrigin) {
    const button = dayButton(event.target, event.currentTarget);
    const key = button?.dataset.dayKey;
    if (!button || !key) return;
    if (origin === 'calendar') setFocusedDay(key);
    if (button.matches(':focus-visible')) setKeyboardPreview(prev => prev?.key === key && prev?.origin === origin ? prev : { key, origin });
  }
  function blurDay(event: FocusEvent<HTMLDivElement>, origin: PreviewOrigin) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    setKeyboardPreview(prev => prev?.origin === origin ? null : prev);
  }
  function moveDayFocus(event: KeyboardEvent<HTMLDivElement>, origin: PreviewOrigin) {
    const offsets:Record<string,number> = origin === 'calendar'
      ? { ArrowLeft:-7, ArrowRight:7, ArrowUp:-1, ArrowDown:1 }
      : { ArrowLeft:-1, ArrowRight:1 };
    const delta=offsets[event.key];
    if(delta===undefined && event.key!=='Home' && event.key!=='End') return;
    const current=dayButton(event.target,event.currentTarget);
    if(!current)return;
    const cells=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-day-key]:not(:disabled)')];
    const index=cells.indexOf(current);
    if(index<0)return;
    const next=event.key==='Home'?0:event.key==='End'?cells.length-1:Math.max(0,Math.min(cells.length-1,index+(delta??0)));
    const day = cells[next];
    const key=day?.dataset.dayKey;
    if(day&&key){
      event.preventDefault();
      day.focus();
      setKeyboardPreview({key,origin});
      if(origin==='calendar')setFocusedDay(key);
    }
  }
  function selectDay(key: string) {
    if (key < firstDay || key > today) return;
    setSelectedDayKey(prev => prev === key ? null : key);
    setFocusedDay(key);
  }

  const formattedDate=new Date(now).toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,c=>c.toLocaleUpperCase('ru-RU'));
  const name=data.username?.trim();
  const greeting=name&&name.toLocaleLowerCase()!=='студент'?'Привет, '+name+'!':'Ваш учебный день';

  return (
    <div className="overview-workspace">
      <header className="overview-heading">
        <div>
          <h1>{greeting}</h1>
        </div>
        <div className="overview-date"><CalendarClock size={17} aria-hidden="true"/><span>{formattedDate}</span></div>
      </header>
      <div className={'overview-dashboard'+(!showAnalytics?' is-first-visit':'')}>
        <PlanCard key={learnerScope} scope={learnerScope} today={today} onResume={onResumeLearning} whenUnconfigured={(onConfigure,onSkills)=><section className="overview-hero" aria-label="Продолжение обучения">
          <svg className="overview-hero-decoration" viewBox="0 0 360 270" aria-hidden="true" focusable="false">
            <g fill="none" stroke="currentColor">
              <path d="M37 275c0-104 62-145 139-167C252 86 262 35 360 0" strokeWidth="1.2"/>
              <path d="M74 284c0-104 65-121 138-152 64-27 90-60 148-70" strokeWidth="1.2"/>
              <path d="M111 284c6-73 53-89 126-119 58-24 75-43 123-54" strokeWidth="1.2"/>
              <path d="M148 284c22-54 44-62 111-93 57-26 80-30 101-33" strokeWidth="1.2"/>
              <path d="M185 284c36-46 89-62 175-84" strokeWidth="1.2"/>
              <path d="M227 284c34-25 79-43 133-54" strokeWidth="1.2"/>
            </g>
            <circle cx="176" cy="108" r="13" fill="#204b3e" stroke="currentColor"/><circle cx="176" cy="108" r="4" fill="#a6f9d2"/>
            <circle cx="259" cy="191" r="9" fill="#204b3e" stroke="currentColor"/><circle cx="259" cy="191" r="2.5" fill="#a6f9d2"/>
          </svg>
          <div className="overview-hero-content">
            <div className="overview-hero-kicker"><span className="overview-hero-icon"><BookOpen size={19} aria-hidden="true"/></span>{lastSpot?'Последнее занятие':'Начало маршрута'}</div>
            <h2>{lastSpot?.label || 'С чего хотите начать?'}</h2>
            <p>{lastSpot?.subtitle || 'Выберите экзамен, программирование или иностранный язык.'}</p>
            <div className="overview-hero-actions"><button type="button" className="btn overview-continue" onClick={()=>onResumeLearning(lastSpot)}>
              {lastSpot?'Продолжить обучение':'Выбрать направление'}<ArrowRight size={17} aria-hidden="true"/>
            </button>
            <button type="button" className="btn btn-ghost btn-sm adaptive-plan-link" onClick={onConfigure}><CalendarClock size={15}/> Настроить мой план</button>{onSkills&&<button type="button" className="btn btn-ghost btn-sm adaptive-plan-link" onClick={onSkills}>Мои ошибки и навыки</button>}</div>
          </div>
        </section>}/>

        {showAnalytics && <>
        <section className="card overview-rhythm" aria-labelledby="overview-rhythm-title">
          <div className="overview-panel-heading">
            <div><h2 id="overview-rhythm-title">Учебный ритм</h2></div>
            <Flame size={25} className="overview-flame" aria-hidden="true"/>
          </div>
          <div className="overview-streak"><strong>{streak}</strong><span>дн.</span><span className="overview-streak-caption">{streak>0?'Текущая серия занятий':'Начните свою серию'}</span></div>
          <div className="overview-metrics" aria-label="Учебная активность">
            <div><strong>{todayActions}</strong><span>Сегодня</span></div>
            <div><strong>{recentActions}</strong><span>За 7 дней</span></div>
            <div><strong>{dueReviews}</strong><span>К повторению</span></div>
          </div>
          <div className="overview-weekly">
            <div className="overview-weekly-heading"><strong>Последние 7 дней</strong><span className="overview-week-active">{activeWeekDays} / 7 активных</span></div>
            <div
              className="overview-weekplot"
              role="group"
              aria-label="Активность за последние семь дней; стрелки перемещают между днями"
              onPointerOver={e=>pointerOver(e,'week')}
              onPointerLeave={()=>pointerLeave('week')}
              onFocus={e=>focusDay(e,'week')}
              onBlur={e=>blurDay(e,'week')}
              onKeyDown={e=>moveDayFocus(e,'week')}
            >
              {weekDays.map(day=><button
                key={day.key}
                type="button"
                className="overview-weekbar"
                data-day-key={day.key}
                data-count={day.count}
                data-today={day.key===today}
                aria-label={day.label+': '+activityLabel(day.count)+'. Выбрать день в календаре'}
                aria-controls="overview-activity-panel"
                aria-pressed={selectedDayKey===day.key}
                style={{ '--overview-week-ratio': day.count / weekMaximum } as CSSProperties}
                onClick={()=>selectDay(day.key)}
              ><span className="overview-weekbar-track" aria-hidden="true"><span className="overview-weekbar-fill"/></span><span className="overview-weekbar-label" aria-hidden="true">{day.weekday}</span></button>)}
            </div>
            <div className="overview-week-readout" data-preview-key={weekPreview.key} data-count={weekPreview.count}>
              <span>{weekPreview.shortLabel}{weekPreview.key===today?' · Сегодня':''}</span><strong>{activityLabel(weekPreview.count)}</strong>
            </div>
          </div>
          {dueReviews>0?<button type="button" className="overview-review-link" onClick={onOpenDefenseReview}><Clock3 size={16} aria-hidden="true"/>Повторить сложные вопросы <ArrowRight size={14} aria-hidden="true"/></button>:<p className="overview-rhythm-note"><Target size={15} aria-hidden="true"/> {todayActions>0?'Сегодня уже есть прогресс.':'Первая задача — хороший старт.'}</p>}
        </section>

        <section className="card overview-activity" id="overview-activity-panel" aria-labelledby="overview-activity-title">
          <div className="overview-panel-heading">
            <div><div className="eyebrow">Последние 20 недель</div><h2 id="overview-activity-title">Активность</h2><p>{activityLabel(totalActionsInWindow)} · выберите день</p></div>
            <label className="overview-activity-note"><CalendarClock size={15} aria-hidden="true"/><span className="sr-only">Выберите дату активности</span><input aria-label="Выберите дату активности" type="date" min={firstDay} max={today} value={selectedDayKey??today} onChange={event=>{const day=event.target.value;if(day>=firstDay&&day<=today){setSelectedDayKey(day);setFocusedDay(day);}}}/></label>
          </div>
          <div
            ref={calendarRef}
            className="overview-calendar-scroll"
            role="group"
            aria-label="Календарь активности; стрелки перемещают между днями"
            onPointerOver={e=>pointerOver(e,'calendar')}
            onPointerLeave={()=>pointerLeave('calendar')}
            onFocus={e=>focusDay(e,'calendar')}
            onBlur={e=>blurDay(e,'calendar')}
            onKeyDown={e=>moveDayFocus(e,'calendar')}
          >
            <div className="overview-calendar">
              <div className="overview-month-labels" aria-hidden="true">
                <span/>
                {monthLabels.map((month,index)=><span key={index}>{month}</span>)}
              </div>
              <div className="overview-calendar-grid">
                <div className="overview-weekdays" aria-hidden="true">{WEEKDAY_LABELS.map(day=><span key={day}>{day}</span>)}</div>
                {weeks.map((col,wIdx)=><div className="overview-week" key={wIdx}>{col.map(cell=><button
                  key={cell.key}
                  type="button"
                  className={'overview-day level-'+activityLevel(cell.count)}
                  data-activity-level={activityLevel(cell.count)}
                  data-day-key={cell.key}
                  disabled={cell.key>today}
                  aria-label={cell.label+': '+activityLabel(cell.count)}
                  aria-current={cell.key===today?'date':undefined}
                  aria-pressed={selectedDayKey===cell.key}
                  tabIndex={cell.key===(days.has(focusedDay)&&focusedDay<=today?focusedDay:today)?0:-1}
                  onClick={()=>selectDay(cell.key)}
                />)}</div>)}
              </div>
            </div>
          </div>
          <div className="overview-calendar-footer">
            <span className="overview-scroll-hint">Прокрутите календарь для истории</span>
            <div className="overview-legend" aria-label="Интенсивность: от нуля до шести и более действий"><span>Меньше</span>{[0,1,2,3].map(n=><span key={n} className={'overview-legend-swatch level-'+n}/>)}<span>Больше</span></div>
          </div>
          {previewDay&&<div className="overview-day-preview" data-preview={previewMode} data-preview-key={previewDay.key} data-count={previewDay.count}>
            <div className="overview-preview-meta">
              <span>{previewMode==='selected'?'Выбранный день':previewMode==='today'?'Сегодня':'Предварительный просмотр'}</span>
              <strong>{previewDay.label}</strong>
              <p className="overview-preview-caption" title={previewCategories.join(' · ') || previewCaption}>{previewCaption}</p>
            </div>
            <span className="overview-preview-count"><strong>{previewDay.count}</strong><small>{actionWord(previewDay.count)}</small></span>
          </div>}
          {selectedCell&&<div className="overview-day-detail motion-enter" key={selectedCell.key} role="status">
            <div><strong>{selectedCell.label}</strong><p>Учебных действий: {selectedCell.count}</p>
              {selectedBreakdown.length>0&&<div className="overview-detail-badges">{selectedBreakdown.map(([k,v])=><span key={k} className="badge badge-accent tabular">{CAT_LABELS[k]??k}: {v}</span>)}</div>}
            </div><button type="button" className="btn btn-ghost btn-sm" onClick={()=>{calendarRef.current?.querySelector<HTMLButtonElement>('[data-day-key="'+selectedCell.key+'"]')?.focus({preventScroll:true});setSelectedDayKey(null);}}>Скрыть</button>
          </div>}
        </section>

        </>}
        <section className="card overview-quick" aria-labelledby="overview-quick-title">
          <div className="overview-panel-heading"><div><h2 id="overview-quick-title">Быстрый доступ</h2></div></div>
          <div className="overview-links">
            {QUICK_LINKS.filter(link=>link.route!=='learning'||Boolean(lastSpot)||hasActivity).map(({route,title,description,icon:Icon})=><button key={route} type="button" className="overview-link" onClick={()=>onNavigate(route)}>
              <span className="overview-link-icon"><Icon size={20} aria-hidden="true"/></span>
              <span className="overview-link-text"><strong>{title}</strong><small>{description}</small></span><ArrowRight size={17} aria-hidden="true"/>
            </button>)}
          </div>
        </section>
      </div>
      <ReviewQueue key={learnerScope} scope={learnerScope} onOpen={onOpenReview}/>
      {!hasActivity&&<button type="button" className="overview-history-toggle" aria-expanded={showEmptyHistory} onClick={()=>setShowEmptyHistory(!showEmptyHistory)}><CalendarClock size={15} aria-hidden="true"/>{showEmptyHistory?'Скрыть историю занятий':'История занятий'}</button>}
    </div>
  );
}
