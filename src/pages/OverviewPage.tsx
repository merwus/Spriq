import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, CalendarClock, Calculator, Clock3, Flame, FolderKanban, Play, Sparkles, Target } from 'lucide-react';
import { getLastLearningSpot, type LastLearningSpot } from '../services/resumeTracker';
import { isDueForReview } from '../services/srs';
import { computeStreak, todayKey } from '../services/store';
import type { ActivityCategory, AppDataState, RouteId } from '../types';

interface OverviewPageProps {
  data: AppDataState;
  onNavigate: (route: RouteId) => void;
  onResumeLearning: (spot: LastLearningSpot | null) => void;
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

const WEEKDAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const QUICK_LINKS: Array<{route:RouteId;title:string;description:string;icon:typeof BookOpen}> = [
  {route:'learning',title:'Обучение',description:'Экзамены, код и языки',icon:BookOpen},
  {route:'study_assistant',title:'Помощник в учёбе',description:'Конспекты, защита, интервью',icon:Sparkles},
  {route:'spriki',title:'Сприки',description:'Математика, логика, игры',icon:Calculator},
  {route:'custom_courses',title:'Свои программы',description:'Курсы и студия автора',icon:FolderKanban},
];

export function OverviewPage({
  data,
  onNavigate,
  onResumeLearning,
}: OverviewPageProps) {
  const streak = computeStreak(data.activityByDay);
  const lastSpot = useMemo(() => getLastLearningSpot(), []);
  const dueReviews = data.hardQuestions.filter(isDueForReview).length;
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(()=>{
    let timer:number|undefined;
    const refresh=()=>{if(timer!==undefined)window.clearInterval(timer);timer=undefined;if(!document.hidden){setNow(Date.now());timer=window.setInterval(()=>setNow(Date.now()),60_000);}};
    refresh();document.addEventListener('visibilitychange',refresh);
    return()=>{document.removeEventListener('visibilitychange',refresh);if(timer!==undefined)window.clearInterval(timer);};
  },[]);
  const today = todayKey(new Date(now));
  const [focusedDay, setFocusedDay] = useState(today);
  const todayActions = data.activityByDay[today] ?? 0;
  const recentActions = Array.from({ length: 7 }, (_, i) => { const day = new Date(now); day.setDate(day.getDate() - i); return data.activityByDay[todayKey(day)] ?? 0; }).reduce((sum, n) => sum + n, 0);
  useEffect(() => {
    const node = calendarRef.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, []);

  // Сетка посещаемости и успехов в стиле GitHub: 20 недель × 7 дней = 140 дней
  const { weeks, monthLabels } = useMemo(() => {
    const today = new Date(now);
    const cells: Array<{ key: string; count: number; label: string; month: string }> = [];
    const totalDays = 20 * 7;
    const weekday = (today.getDay() + 6) % 7;
    for (let i = totalDays - 7 + weekday; i >= weekday - 6; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = todayKey(d);
      cells.push({
        key,
        count: d > today ? 0 : data.activityByDay[key] ?? 0,
        label: d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }),
        month: d.toLocaleDateString('ru-RU', { month: 'short' }),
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
    return { weeks: cols, monthLabels: mLabels };
  }, [data.activityByDay, now]);

  const totalActionsInWindow = useMemo(
    () => weeks.flat().reduce((sum, d) => sum + d.count, 0),
    [weeks],
  );

  const selectedCell = selectedDayKey
    ? weeks.flat().find((c) => c.key === selectedDayKey) ?? null
    : null;
  const selectedBreakdown = selectedDayKey ? data.activityDetailsByDay[selectedDayKey] : undefined;

  function activityLevel(count: number): number {
    return count===0?0:count<=2?1:count<=5?2:3;
  }
  const formattedDate=new Date(now).toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,c=>c.toLocaleUpperCase('ru-RU'));
  const firstDay=weeks[0]?.[0]?.key??today;
  const name=data.username?.trim();
  const greeting=name&&name.toLocaleLowerCase()!=='студент'?`Привет, ${name}!`:'Ваш учебный день';


  return (
    <div className="overview-workspace">
      <header className="overview-heading">
        <div>
          <div className="eyebrow"><span className="status-dot" /> Личное пространство</div>
          <h1>{greeting}</h1>
          <p>Один осмысленный шаг сегодня — ещё один уровень завтра.</p>
        </div>
        <div className="overview-date"><CalendarClock size={17} aria-hidden="true"/><span>{formattedDate}</span></div>
      </header>
      <div className="overview-dashboard">
        <section className="overview-hero" aria-label="Продолжение обучения">
          <div className="overview-hero-decoration" aria-hidden="true"><div/><div/><div/></div>
          <div className="overview-hero-content">
            <div className="overview-hero-kicker"><span className="overview-hero-icon"><BookOpen size={19}/></span>{lastSpot?'Последнее занятие':'Начало маршрута'}</div>
            <h2>{lastSpot?.label || 'Продолжайте в своём темпе'}</h2>
            <p>{lastSpot?.subtitle || 'Выберите направление: экзамены, программирование или иностранный язык. Мы сохраним ваше место в маршруте.'}</p>
            <button type="button" className="btn overview-continue" onClick={()=>onResumeLearning(lastSpot)}>
              <Play size={16} fill="currentColor" aria-hidden="true"/>{lastSpot?'Продолжить обучение':'Начать обучение'}<ArrowRight size={17} aria-hidden="true"/>
            </button>
          </div>
        </section>

        <section className="card overview-rhythm" aria-labelledby="overview-rhythm-title">
          <div className="overview-panel-heading">
            <div><div className="eyebrow">В вашем темпе</div><h2 id="overview-rhythm-title">Учебный ритм</h2></div>
            <Flame size={25} className="overview-flame" aria-hidden="true"/>
          </div>
          <div className="overview-streak"><strong>{streak}</strong><span>дн.</span><span className="overview-streak-caption">{streak>0?'Текущая серия занятий':'Начните свою серию'}</span></div>
          <div className="overview-metrics" aria-label="Учебная активность">
            <div><strong>{todayActions}</strong><span>Сегодня</span></div>
            <div><strong>{recentActions}</strong><span>За 7 дней</span></div>
            <div><strong>{dueReviews}</strong><span>К повторению</span></div>
          </div>
          {dueReviews>0?<button type="button" className="overview-review-link" onClick={()=>onNavigate('profile')}><Clock3 size={16}/>Повторить сложные вопросы <ArrowRight size={14}/></button>:<p className="overview-rhythm-note"><Target size={15}/> {todayActions>0?'Сегодня уже есть прогресс.':'Первая задача — хороший старт.'}</p>}
        </section>

        <section className="card overview-activity" aria-labelledby="overview-activity-title">
          <div className="overview-panel-heading">
            <div><div className="eyebrow">Последние 20 недель</div><h2 id="overview-activity-title">Активность</h2><p>{totalActionsInWindow} учебных действий · выберите день для подробностей</p></div>
            <label className="overview-activity-note"><CalendarClock size={15}/><span className="sr-only">Выберите дату активности</span><input aria-label="Выберите дату активности" type="date" min={firstDay} max={today} value={selectedDayKey??today} onChange={event=>{const day=event.target.value;if(day>=firstDay&&day<=today){setSelectedDayKey(day);setFocusedDay(day);}}}/></label>
          </div>
          <div ref={calendarRef} className="overview-calendar-scroll" aria-label="Календарь активности; стрелки перемещают между днями" onKeyDown={e=>{
            const offsets:Record<string,number>={ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1};
            const offset=offsets[e.key];
            if(offset===undefined)return;
            const cells=[...(calendarRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[])];
            const index=cells.indexOf(e.target as HTMLButtonElement);
            if(index>=0){e.preventDefault();cells[Math.max(0,Math.min(cells.length-1,index+offset))]?.focus();}
          }}>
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
                  className={`overview-day level-${activityLevel(cell.count)}`}
                  data-activity-level={activityLevel(cell.count)}
                  data-day-key={cell.key}
                  disabled={cell.key>today}
                  title={`${cell.label}: ${cell.count} учебных действий`}
                  aria-label={`${cell.label}: ${cell.count} учебных действий`}
                  aria-current={cell.key===today?'date':undefined}
                  aria-pressed={selectedDayKey===cell.key}
                  tabIndex={cell.key===focusedDay?0:-1}
                  onFocus={()=>setFocusedDay(cell.key)}
                  onClick={()=>setSelectedDayKey(prev=>prev===cell.key?null:cell.key)}
                />)}</div>)}
              </div>
            </div>
          </div>
          <div className="overview-calendar-footer">
            <span className="overview-scroll-hint">Прокрутите календарь для истории</span>
            <div className="overview-legend" aria-label="Интенсивность: от нуля до шести и более действий"><span>Меньше</span>{[0,1,2,3].map(n=><span key={n} className={`overview-legend-swatch level-${n}`}/>)}<span>Больше</span></div>
          </div>
          {selectedCell&&<div className="overview-day-detail motion-enter" key={selectedCell.key} role="status">
            <div><strong>{selectedCell.label}</strong><p>Учебных действий: {selectedCell.count}</p>
              {selectedBreakdown&&Object.keys(selectedBreakdown).length>0&&<div className="overview-detail-badges">{(Object.entries(selectedBreakdown) as Array<[ActivityCategory,number]>).map(([k,v])=><span key={k} className="badge badge-accent tabular">{CAT_LABELS[k]??k}: {v}</span>)}</div>}
            </div><button type="button" className="btn btn-ghost btn-sm" onClick={()=>{calendarRef.current?.querySelector<HTMLButtonElement>(`[data-day-key="${selectedCell.key}"]`)?.focus({preventScroll:true});setSelectedDayKey(null);}}>Скрыть</button>
          </div>}
        </section>

        <section className="card overview-quick" aria-labelledby="overview-quick-title">
          <div className="overview-panel-heading"><div><div className="eyebrow">Ваши направления</div><h2 id="overview-quick-title">Быстрый доступ</h2></div></div>
          <div className="overview-links">
            {QUICK_LINKS.map(({route,title,description,icon:Icon})=><button key={route} type="button" className="overview-link" onClick={()=>onNavigate(route)}>
              <span className="overview-link-icon"><Icon size={20} aria-hidden="true"/></span>
              <span className="overview-link-text"><strong>{title}</strong><small>{description}</small></span><ArrowRight size={17} aria-hidden="true"/>
            </button>)}
          </div>
        </section>
      </div>
      <footer className="overview-footer"><span>SPRIQ</span><span>Учитесь регулярно. Отдыхайте вовремя.</span></footer>
    </div>
  );
}
