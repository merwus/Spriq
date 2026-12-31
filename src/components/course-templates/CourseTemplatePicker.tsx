import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock3, Code2, Compass, GraduationCap, Layers, ListChecks, Users, Zap } from 'lucide-react';
import {
  COURSE_TEMPLATES, createCourseFromTemplate, inspectTemplate, templateSummary,
  type CourseTemplate, type CourseTemplateEdits,
} from '../../data/courseTemplates';
import { STEP_TYPE_META, type CustomCourse } from '../../data/customCoursesCatalog';

interface CourseTemplatePickerProps {
  author: string;
  onCreate: (course: CustomCourse) => void | boolean;
  onCancel?: () => void;
}
const glyphs = {
  languages: BookOpen, code: Code2, exam: GraduationCap, team: Users,
  project: Layers, habit: ListChecks, micro: Zap, blended: Compass,
};
const fromTemplate = (t:CourseTemplate) => ({
  title:t.title, description:t.description, audience:t.audience,
  objectives:t.objectives.join('\n'), moduleGoals:t.modules.map(m=>m.goal),
});

export function CourseTemplatePicker({author,onCreate,onCancel}:CourseTemplatePickerProps) {
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [edits,setEdits]=useState<Record<string,ReturnType<typeof fromTemplate>>>({});
  const [error,setError]=useState('');
  const submitting=useRef(false);
  const previewHeading=useRef<HTMLHeadingElement>(null);
  const selectedChoice=useRef<HTMLButtonElement>(null);
  useEffect(()=>{ if(selectedId) previewHeading.current?.focus(); },[selectedId]);
  const template=COURSE_TEMPLATES.find(t=>t.id===selectedId);
  const draft=template?(edits[template.id]??fromTemplate(template)):null;
  const overrides:CourseTemplateEdits|undefined=draft?{
    ...draft, objectives:draft.objectives.split('\n').map(s=>s.trim()).filter(Boolean),
  }:undefined;
  const select=(t:CourseTemplate)=>{
    setSelectedId(t.id);setError('');
    setEdits(current=>current[t.id]?current:{...current,[t.id]:fromTemplate(t)});
  };
  const update=(patch:Partial<ReturnType<typeof fromTemplate>>)=>{
    if(!template||!draft) return;
    setError('');setEdits(prev=>({...prev,[template.id]:{...draft,...patch}}));
  };
  const structure=template?templateSummary(template):null;
  const checks=template?inspectTemplate(template,overrides):[];
  const valid=!!draft&&!!draft.title.trim()&&draft.title.trim().length<=140&&!!draft.description.trim()&&
    !!draft.audience.trim()&&!!overrides?.objectives?.length&&draft.moduleGoals.every(goal=>!!goal.trim());
  const create=()=>{
    if(!template||!valid||submitting.current)return;
    try {
      submitting.current=true;
      const accepted=onCreate(createCourseFromTemplate(template.id,author,overrides));
      if(accepted===false) submitting.current=false;
    } catch {
      submitting.current=false;
      setError('Не удалось создать черновик. Ваш выбор и настройки сохранены на этом экране. Попробуйте ещё раз.');
    }
  };

  return <section aria-label="Шаблоны программ" className="course-template-picker">
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'flex-start',justifyContent:'space-between',gap:10}}>
      <div style={{flex:'1 1 200px',minWidth:0}}>
        <span className="course-eyebrow">Готовый учебный маршрут</span><h2 style={{fontSize:20,margin:'3px 0 0'}}>Создать программу по шаблону</h2>
        <p style={{margin:'6px 0 0',color:'var(--text-secondary)',fontSize:13.5,lineHeight:1.55}}>
          В каждом шаблоне есть готовый учебный маршрут, собственные примеры, практика и проверка результата.
          Выберите подход, адаптируйте цели и откройте новый редактируемый черновик. Другие ваши программы не изменятся.
        </p>
      </div>
      {onCancel&&<button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}><ArrowLeft size={15}/> Назад</button>}
    </div>

    <div role="group" aria-label="Выберите тип обучения" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 220px),1fr))',gap:10}}>
      {COURSE_TEMPLATES.map(t=>{
        const active=selectedId===t.id, summary=templateSummary(t);
        const Icon=glyphs[t.icon as keyof typeof glyphs]??BookOpen;
        return <button type="button" aria-pressed={active} key={t.id} className={`card card-interactive course-template-card ${active?'is-selected':''}`}
          ref={active?selectedChoice:undefined}
          onClick={()=>{ if(active) previewHeading.current?.focus(); else select(t); }}
          style={{border:active?'1px solid var(--accent)':'1px solid var(--border)',background:active?'var(--accent-soft)':undefined,textAlign:'left',display:'flex',flexDirection:'column',alignItems:'flex-start',gap:8,padding:14,minWidth:0}}>
          <span style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',width:'100%'}}>
            <span className="icon-box icon-box-accent"><Icon size={20}/></span>
            <strong style={{flex:1,fontSize:14.5,minWidth:100}}>{t.name}</strong>
            {active&&<CheckCircle2 size={18} color="var(--accent)" aria-hidden="true"/>}
          </span>
          <span style={{fontSize:13,color:'var(--text-secondary)',lineHeight:1.5}}>{t.summary}</span>
          <span style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:'auto'}}>
            <span className="badge mono">{summary.modules} мод.</span>
            <span className="badge mono">{summary.steps} шаг.</span>
            <span className="badge mono"><Clock3 size={12}/>{summary.minutes} мин</span>
            {active&&<span className="badge badge-accent">Выбран</span>}
          </span>
        </button>;
      })}
    </div>

    {template&&draft&&structure?<div key={template.id} className="card course-template-preview" style={{display:'grid',gap:16,padding:16,minWidth:0}}>
      <header style={{display:'grid',gap:6}}>
        <span className="badge badge-accent" style={{width:'fit-content'}}>ШАБЛОН · {template.name}</span>
        <h3 ref={previewHeading} tabIndex={-1} style={{fontSize:18,margin:0,scrollMarginTop:90}}>{template.title}</h3>
        <p style={{margin:0,fontSize:13.5,lineHeight:1.55,color:'var(--text-secondary)'}}>{template.teachingApproach}</p>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
          <span className="badge">{template.category}</span><span className="badge">{template.level}</span>
          <span className="badge">Проверяемые шаги: {structure.checks}</span>
          <span className="badge">Открытые работы: {structure.openWork}</span>
        </div>
      </header>
      <button type="button" className="btn btn-secondary btn-sm" onClick={()=>selectedChoice.current?.focus()} style={{justifySelf:'start'}}><ArrowLeft size={13}/> Сменить шаблон</button>

      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 240px),1fr))',gap:12}}>
        <label style={{display:'grid',gap:5,fontSize:13,minWidth:0}}>
          <span>Название новой программы</span>
          <input className="input" type="text" required maxLength={140} value={draft.title}
            aria-invalid={!draft.title.trim()} onChange={event=>update({title:event.target.value})}/>
        </label>
        <label style={{display:'grid',gap:5,fontSize:13,minWidth:0}}>
          <span>Для кого предназначено обучение</span>
          <input className="input" type="text" required maxLength={500} value={draft.audience}
            aria-invalid={!draft.audience.trim()} onChange={event=>update({audience:event.target.value})}/>
        </label>
        <label style={{display:'grid',gap:5,fontSize:13,minWidth:0}}>
          <span>Описание курса</span>
          <textarea className="textarea" required rows={3} maxLength={4000} value={draft.description}
            aria-invalid={!draft.description.trim()} onChange={event=>update({description:event.target.value})}/>
        </label>
        <label style={{display:'grid',gap:5,fontSize:13,minWidth:0}}>
          <span>Результаты обучения (по одному на строку)</span>
          <textarea className="textarea" required rows={4} maxLength={3000} value={draft.objectives}
            aria-invalid={!overrides?.objectives?.length} onChange={event=>update({objectives:event.target.value})}/>
        </label>
      </div>

      <div style={{display:'grid',gap:8}}>
        <h4 style={{margin:0,fontSize:15}}>Учебный маршрут · модулей: {structure.modules} · шагов: {structure.steps}</h4>
        <p style={{margin:0,fontSize:12.5,color:'var(--text-muted)'}}>В редакторе можно изменить все названия, цели, условия, ответы и порядок шагов.</p>
        {template.modules.map((m,i)=><details key={m.title} className="card-subtle" style={{padding:12,minWidth:0}}>
          <summary style={{cursor:'pointer',fontSize:14,fontWeight:700,overflowWrap:'anywhere'}}>{m.title} · шагов: {m.steps.length}</summary>
          <label style={{display:'grid',fontSize:13,gap:5,marginTop:10}}>
            Цель модуля {i+1}
            <textarea className="textarea" rows={2} maxLength={1000} value={draft.moduleGoals[i]} required
              aria-invalid={!draft.moduleGoals[i]?.trim()}
              onChange={event=>update({moduleGoals:draft.moduleGoals.map((goal,idx)=>idx===i?event.target.value:goal)})}/>
          </label>
          <ol style={{display:'grid',gap:9,paddingLeft:20,margin:'12px 0 0'}}>
            {m.steps.map((s,si)=><li key={si} style={{paddingLeft:2,minWidth:0}}>
              <details style={{minWidth:0}}>
                <summary style={{cursor:'pointer',fontSize:13,overflowWrap:'anywhere'}}>
                  <strong>{s.title}</strong> · {STEP_TYPE_META[s.type].label}
                  <span style={{color:'var(--text-muted)'}}> · {s.estimatedMinutes} мин</span>
                </summary>
                <p style={{fontSize:13,lineHeight:1.55,color:'var(--text-secondary)',whiteSpace:'pre-line',overflowWrap:'anywhere'}}>{s.body}</p>
                {s.rubric&&<ul style={{fontSize:12.5,paddingLeft:18}}>{s.rubric.map(r=><li key={r}>{r}</li>)}</ul>}
                {s.questions&&<p style={{fontSize:12.5,color:'var(--text-muted)'}}>Вопросов: {s.questions.length} · проходной порог {s.passPercent}%</p>}
              </details>
            </li>)}
          </ol>
        </details>)}
      </div>

      <div className="card-subtle" style={{display:'grid',gap:10,padding:12}}>
        <div>
          <h4 style={{fontSize:15,margin:0}}>Проверка основы курса</h4>
          <p style={{fontSize:12.5,margin:'4px 0 0',color:'var(--text-muted)'}}>Проверена структура, а не научная точность вашего будущего материала. После редактирования пройдите курс как ученик.</p>
        </div>
        <ul style={{padding:0,margin:0,listStyle:'none',display:'grid',gap:7}} aria-live="polite">
          {checks.map(c=><li key={c.id} style={{display:'flex',gap:8,alignItems:'flex-start',fontSize:13}}>
            <span style={{color:c.ready?'var(--success)':'var(--warning)',fontWeight:700}} aria-label={c.ready?'Заполнено':'Требует внимания'}>{c.ready?'✓':'!'}</span>
            <span><strong>{c.title}</strong><br/><span style={{fontSize:12.5,color:'var(--text-secondary)'}}>{c.explanation}</span></span>
          </li>)}
        </ul>
        <details>
          <summary style={{cursor:'pointer',fontWeight:700,fontSize:13}}>Рекомендации перед публикацией</summary>
          <ul style={{margin:'8px 0 0',paddingLeft:18,fontSize:13,lineHeight:1.6}}>{template.authorTips.map(tip=><li key={tip}>{tip}</li>)}</ul>
        </details>
      </div>
      <div style={{display:'flex',flexWrap:'wrap',gap:10,alignItems:'center',justifyContent:'space-between'}}>
        <span style={{fontSize:12.5,color:'var(--text-secondary)',flex:'1 1 180px'}}>Будет создан отдельный закрытый черновик, без автоматической публикации.</span>
        <button type="button" className="btn btn-primary" onClick={create} disabled={!valid} style={{whiteSpace:'normal',maxWidth:'100%'}}>
          Создать черновик <ArrowRight size={16}/>
        </button>
      </div>
      {!valid&&<p role="status" style={{margin:0,fontSize:13,color:'var(--warning)'}}>Заполните название, описание, адресата, результаты и цели модулей.</p>}
      {error&&<p role="alert" style={{margin:0,fontSize:13,color:'var(--danger)'}}>{error}</p>}
    </div>:<p role="status" className="card-subtle" style={{fontSize:13,margin:0}}>Выберите один из восьми шаблонов, чтобы увидеть его модули и настроить цели.</p>}
  </section>;
}
