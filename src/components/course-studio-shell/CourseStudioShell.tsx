import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronDown, MoreHorizontal, CheckCircle2, Copy, Download, Eye, Link2, FilePlus2, Globe2, History, Layers, Loader2, LockKeyhole, Plus, RefreshCw, Save, Search, Trash2, Upload, AlertCircle } from 'lucide-react';
import type { CustomCourse } from '../../data/customCoursesCatalog';
import { countCourseSteps } from '../../data/customCoursesCatalog';
import { exportCourseJson } from '../../services/courseBuilder';
import { copyCourseLink } from '../../services/courseLinks';
import { CourseAnalytics } from '../teacher/CourseAnalytics';
import { CourseStudioEditor } from '../courses/CourseStudioEditor';
import { CourseTemplatePicker } from '../course-templates/CourseTemplatePicker';
import type { CourseStudioController, StudioRow } from './useCourseStudio';
import './studioWorkspacePolish.css';

function downloadJson(course:CustomCourse) {
  const blob=new Blob([exportCourseJson(course)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=`${course.id.replace(/[^\w-]/g,'_')}.spriq-course.json`;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function publication(row:StudioRow) {
  const remote=row.server;
  if (remote?.status==='published') return remote.visibility==='public'?'Опубликовано':'Приватная версия';
  if (remote?.hasPublishedVersion) return remote.publishedVisibility==='public'?'Открытая версия + черновик':'Приватная версия + черновик';
  if (row.record?.course.hasPublishedVersion) return 'Публикация ранее подтверждена';
  return row.source==='legacy'?'Старая локальная копия':'Черновик';
}
const field={display:'flex',flexWrap:'wrap' as const,gap:8,alignItems:'center' as const};
const card={display:'flex',flexDirection:'column' as const,gap:12,minWidth:0};

function StudioExtras({children,label='Другие действия'}:{children:React.ReactNode;label?:string}) {
  return <details className="studio-extras" onKeyDown={event=>{
    if(event.key==='Escape'&&event.currentTarget.open){
      event.preventDefault();event.currentTarget.open=false;
      event.currentTarget.querySelector('summary')?.focus();
    }
  }}><summary><MoreHorizontal size={17} aria-hidden="true"/><span>{label}</span><ChevronDown size={14} aria-hidden="true" className="studio-extras-chevron"/></summary><div className="studio-extras-body">{children}</div></details>;
}

export function CourseStudioShell({studio,accountId,authenticated,onOpenAuth,onPreview,onLearnLocally,importRef}: {
  studio:CourseStudioController;accountId?:number;authenticated:boolean;onOpenAuth?:()=>void;
  onPreview:(course:CustomCourse)=>void;onLearnLocally:(course:CustomCourse)=>void;
  importRef:React.RefObject<HTMLInputElement|null>;
}) {
  const [focusStep,setFocusStep]=useState<{id:string;seq:number}|null>(null);
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<'all'|'draft'|'published'>('all');
  const [picker,setPicker]=useState(false);
  const [linkCopied,setLinkCopied]=useState(false);
  const editing=studio.editing;
  const rows=useMemo(()=>studio.rows.filter(row=>{
    const published=Boolean(row.server?.hasPublishedVersion||row.server?.status==='published'||row.record?.course.hasPublishedVersion);
    if(filter==='draft'&&published||filter==='published'&&!published)return false;
    return !query.trim()||[row.course.title,row.course.description,row.course.category].some(s=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  }),[studio.rows,filter,query]);
  const errors=studio.issues.filter(i=>i.severity==='error');
  const warnings=studio.issues.filter(i=>i.severity==='warning');
  const canUpload=authenticated&&Boolean(editing?.baseRevision);
  const confirmedPublic=studio.serverWorking?.hasPublishedVersion&&studio.serverWorking.publishedVisibility==='public';

  return <section aria-label="Студия автора" className="course-studio-shell">
    {!authenticated&&<div className="card-subtle" style={{...card,borderColor:'var(--warning-border)',background:'var(--warning-soft)'}}>
      <strong><LockKeyhole size={15} style={{verticalAlign:'text-bottom'}}/> Локальная студия</strong>
      <p style={{margin:0,fontSize:13,lineHeight:1.55}}>Создание, редактирование и просмотр доступны без аккаунта. Черновики хранятся только в этом браузере; для публикации и серверной истории войдите в аккаунт.</p>
      {onOpenAuth&&<button type="button" className="btn btn-secondary btn-sm" style={{alignSelf:'flex-start'}} onClick={onOpenAuth}>Войти в аккаунт</button>}
    </div>}
    {studio.mineState==='offline'&&authenticated&&<div role="status" className="card-subtle" style={{...field,borderColor:'var(--warning-border)'}}>
      <AlertCircle size={16}/> <span>Серверные курсы сейчас недоступны. Локальные черновики работают.</span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={()=>void studio.refreshMine()}><RefreshCw size={13}/> Повторить</button>
    </div>}
    {studio.notice&&<div role="status" data-testid="studio-notice" className="card-subtle studio-shell-notice" style={{padding:12,fontSize:13.5,lineHeight:1.55,overflowWrap:'anywhere'}}><span key={studio.notice}>{studio.notice}</span></div>}
    {studio.localProblem&&<div role="alert" className="card-subtle" style={{borderColor:'var(--danger-border)',background:'var(--danger-soft)',lineHeight:1.5,fontSize:13.5}}>{studio.localProblem} <button type="button" className="btn btn-secondary btn-sm" onClick={()=>studio.reloadLocal()}>Открыть последнюю локальную редакцию</button></div>}
    {editing ? <section data-testid="studio-editor" className="studio-author-workspace">
      <div className="card studio-author-header">
        <div style={{...field,justifyContent:'space-between'}}>
          <button type="button" data-testid="studio-back" className="btn btn-secondary btn-sm" disabled={studio.busy} onClick={()=>studio.closeEditor()}><ArrowLeft size={14}/> К списку курсов</button>
          <div style={{...field}}>
            <span className="badge badge-info"><LockKeyhole size={12}/> Приватный черновик</span>
            {(studio.serverWorking?.hasPublishedVersion||editing.course.hasPublishedVersion)&&<span className="badge badge-success">{confirmedPublic?<Globe2 size={12}/>:<LockKeyhole size={12}/>} {confirmedPublic?'Есть открытая версия':'Есть опубликованная версия'}</span>}
          </div>
        </div>
        <div className="studio-author-identity"><div className="course-intro-icon"><BookOpen size={22}/></div><div><span className="course-eyebrow">Рабочая редакция</span><h2>{editing.course.title.trim()||'Новый курс'}</h2><p>Модулей: {editing.course.modules.length} · шагов: {countCourseSteps(editing.course)}</p></div></div>
        <div className="studio-save-state" aria-live="polite">
          {studio.localProblem?<AlertCircle key="error" className="studio-save-icon" size={14}/>:<CheckCircle2 key="saved" className="studio-save-icon is-saved" size={14} color="var(--success)"/>}
          {studio.localProblem?'Локальная запись не подтверждена':`Локальное автосохранение: ${new Date(editing.savedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`}
          {editing.baseRevision>0&&<span className="badge mono">Серверная ревизия {editing.baseRevision}</span>}
        </div>
        <div className="studio-author-actions">
          <button type="button" data-testid="studio-save-draft" className="btn btn-primary" disabled={studio.busy} onClick={()=>void studio.saveWorking()}>{studio.busy?<Loader2 size={14} className="spin"/>:<Save size={14}/>} Сохранить черновик</button>
          <button type="button" data-testid="studio-preview" className="btn btn-secondary" disabled={studio.busy||countCourseSteps(editing.course)===0} onClick={()=>onPreview(editing.course)}><Eye size={14}/> Предпросмотр</button>
          <StudioExtras><button type="button" data-testid="studio-export" className="btn btn-ghost" onClick={()=>downloadJson(editing.course)} title="JSON переносит структуру и текст; загруженные файлы требуют повторной загрузки"><Download size={14}/> Скачать JSON</button>
          <button type="button" className="btn btn-ghost" disabled={studio.busy} onClick={()=>studio.duplicateActive()}><Copy size={14}/> Дублировать</button>
          {confirmedPublic&&<button type="button" data-testid="studio-share" className="btn btn-secondary" onClick={()=>void copyCourseLink(editing.course.id,()=>{setLinkCopied(true);window.setTimeout(()=>setLinkCopied(false),2500);})}><Link2 size={14}/> {linkCopied?'Ссылка скопирована':'Копировать ссылку'}</button>}
        {authenticated&&editing.baseRevision>0&&<>
          <button type="button" className="btn btn-secondary btn-sm" disabled={studio.busy} onClick={()=>void studio.openHistory()}><History size={14}/> История версий</button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={studio.busy} onClick={()=>void studio.reloadRemote()}><RefreshCw size={14}/> Открыть серверную редакцию</button>
        </>}
          </StudioExtras>
        </div>
        <div className="studio-publish-panel">
          <div className="studio-publish-caption"><strong>Опубликовать проверенную версию</strong><small>Черновик остаётся закрытым до подтверждения.</small></div>
          <div className="studio-author-actions"><label htmlFor="studio-visibility" style={{fontSize:13,fontWeight:600}}>Кому доступна публикация</label>
          <select id="studio-visibility" data-testid="studio-visibility" className="input" style={{width:'auto',maxWidth:'100%'}} value={studio.visibility} disabled={studio.busy} onChange={e=>studio.setVisibility(e.target.value as 'public'|'private')}>
            <option value="public">Открытый каталог</option><option value="private">Только мне</option>
          </select>
          <button type="button" data-testid="studio-publish" className="btn btn-secondary" disabled={studio.busy||errors.length>0||!authenticated} onClick={()=>void studio.publishWorking()}><Globe2 size={14}/> Опубликовать</button>
          {(studio.serverWorking?.hasPublishedVersion||editing.course.hasPublishedVersion)&&<button type="button" className="btn btn-secondary" disabled={studio.busy||!authenticated} onClick={()=>void studio.withdrawWorking()}><LockKeyhole size={14}/> Снять с публикации</button>}
        </div></div>
        <details className="studio-author-note"><summary>Как работают черновики и прогресс</summary><p style={{color:'var(--text-secondary)',fontSize:13,margin:0,lineHeight:1.5}}>Изменения здесь не попадут в каталог до отдельного подтверждения публикации. Предпросмотр не засчитывает обучение. JSON не включает файлы с сервера: загрузите их заново после импорта.</p>
        <p style={{fontSize:12.5,lineHeight:1.55,margin:0,color:'var(--text-secondary)'}}>Результаты уже пройденных шагов сохраняются при новой редакции. Чтобы потребовать повторную проверку у уже прошедших курс, создайте новый шаг или дубликат с новым ID.</p></details>
        <div className="card-subtle studio-author-validation" style={{padding:12,borderColor:errors.length?'var(--warning-border)':'var(--success-border)'}}>
          <strong style={{fontSize:14}}>{errors.length?`До публикации: ${errors.length} ошибок`:'Проверка структуры пройдена'}{warnings.length?`, ${warnings.length} рекомендаций`:''}</strong>
          {studio.issues.length>0&&<details style={{marginTop:8}}>
            <summary style={{cursor:'pointer',fontSize:13}}>Показать проверочный список</summary>
            <ul style={{paddingLeft:20,lineHeight:1.65,fontSize:13,margin:'8px 0 0'}}>{studio.issues.map((issue,i)=><li key={issue.path+i} style={{color:issue.severity==='error'?'var(--danger)':'var(--text-secondary)'}}>{issue.message}</li>)}</ul>
          </details>}
        </div>
        {studio.historyOpen&&<div className="card-subtle" style={card}>
          <strong>История сохранений</strong>
          {studio.history.length===0&&<span style={{fontSize:13,color:'var(--text-secondary)'}}>Запрашиваем версии или история пуста.</span>}
          {studio.history.map(entry=><div key={entry.revision} style={{...field,justifyContent:'space-between'}}>
            <span style={{fontSize:13}}>Ревизия {entry.revision} · {new Date(entry.createdAt).toLocaleString('ru-RU')} · {entry.status==='published'?'публикация':'черновик'} · {entry.title||'Без названия'}</span>
            <button type="button" className="btn btn-secondary btn-sm" disabled={studio.busy||entry.revision===editing.baseRevision} onClick={()=>void studio.restoreVersion(entry.revision)}>Восстановить в черновик</button>
          </div>)}
        </div>}
      </div>
      <CourseStudioEditor focusStep={focusStep} key={'editor:'+editing.course.id} course={editing.course} onChange={studio.changeCourse} onPreview={()=>onPreview(editing.course)} readOnly={studio.busy} canUploadAssets={canUpload} embedded/>
      {authenticated&&studio.serverWorking?.hasPublishedVersion&&<CourseAnalytics key={'analytics:'+editing.course.id} courseId={editing.course.id} account={accountId}
        canOpen={id=>editing.course.modules.some(m=>m.steps.some(s=>s.id===id))} onStep={id=>setFocusStep(prev=>({id,seq:(prev?.seq??0)+1}))}/>}
    </section>:<>
      <div className="card studio-library-header">
        <div style={{...field,justifyContent:'space-between'}}>
          <div><span className="course-eyebrow">Личное пространство</span><h2 style={{margin:'0 0 4px',fontSize:21}}>Ваши программы</h2><p style={{fontSize:13.5,margin:0,color:'var(--text-secondary)'}}>Создавайте уроки, сохраняйте приватные редакции, проверяйте глазами ученика.</p></div>
          <span className="badge mono">{studio.rows.length} программ</span>
        </div>
        <div className="studio-author-actions">
          <button type="button" data-testid="studio-new" className="btn btn-primary" disabled={studio.busy} onClick={()=>studio.beginNew()}><Plus size={16}/> Создать курс</button>
          <button type="button" className="btn btn-secondary" disabled={studio.busy} onClick={()=>setPicker(p=>!p)}><FilePlus2 size={15}/> Создать по шаблону</button>
          <button type="button" className="btn btn-secondary" disabled={studio.busy} onClick={()=>importRef.current?.click()}><Upload size={15}/> Импорт JSON</button>
          {studio.guestCount>0&&<button type="button" className="btn btn-secondary" onClick={()=>studio.importGuest()}>Скопировать гостевые черновики ({studio.guestCount})</button>}
        </div>
        {picker&&<CourseTemplatePicker author={studio.author} onCreate={course=>{const accepted=studio.beginNew(course);if(accepted)setPicker(false);return accepted;}} onCancel={()=>setPicker(false)}/>}
        <div style={field}>
          <label style={{flex:'1 1 200px',display:'flex',gap:8,alignItems:'center'}}><Search size={16}/><input aria-label="Поиск по своим курсам" className="input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Найти курс..."/></label>
          <select aria-label="Статус программы" className="input" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)} style={{width:'auto',maxWidth:'100%'}}>
            <option value="all">Все статусы</option><option value="draft">Черновики</option><option value="published">С публикацией</option>
          </select>
        </div>
      </div>
      <div data-testid="studio-draft-list" className="studio-library-grid">
        {studio.mineState==='loading'&&<div role="status" style={{fontSize:13,color:'var(--text-secondary)'}}><Loader2 size={14} className="spin"/> Проверяем серверные курсы…</div>}
        {rows.length===0&&<div className="card studio-library-empty" style={{padding:24,textAlign:'center',color:'var(--text-secondary)'}}>
          <BookOpen size={30} style={{margin:'0 auto 10px',display:'block'}}/><strong>{studio.rows.length?'Курсы не найдены':'Ваша первая учебная программа'}</strong>
          <p>Начните с чистого курса или выберите готовую структуру. Черновики не видны ученикам.</p>
        </div>}
        {rows.map(row=><article key={row.course.id} className="card studio-course-row" style={{...card}}>
          <div style={{...field,justifyContent:'space-between'}}>
            <h3>{row.course.title.trim()||'Без названия'}</h3>
            <span className="badge badge-info">{publication(row)}</span>
          </div>
          {row.course.description&&<p className="studio-course-description">{row.course.description}</p>}
          <div style={{...field,fontSize:12.5,color:'var(--text-secondary)'}}><Layers size={14}/> Модулей: {row.course.modules.length} · шагов: {countCourseSteps(row.course)} <span className="badge">{row.source==='local'?'Локальный черновик':row.source==='server'?'На сервере':'Локально, прежняя версия'}</span></div>
          <div className="studio-course-actions">
            <button type="button" data-testid="studio-edit" aria-label={`Редактировать ${row.course.title||'Без названия'}`} className="btn btn-primary btn-sm" disabled={studio.busy} onClick={()=>studio.openRow(row)}>Редактировать</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={countCourseSteps(row.course)===0||studio.busy} onClick={()=>{if(studio.openRow(row))onPreview(row.course);}}><Eye size={14}/> Предпросмотр</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={countCourseSteps(row.course)===0||studio.busy} onClick={()=>onLearnLocally(row.course)}><BookOpen size={14}/> Пройти для себя</button>
            <StudioExtras label="Ещё"><button type="button" className="btn btn-ghost btn-sm" disabled={studio.busy} onClick={()=>studio.duplicateActive(row.course)}><Copy size={13}/> Копия</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={()=>downloadJson(row.course)}><Download size={13}/> JSON</button>
            {row.source!=='legacy'&&<button type="button" className="btn btn-ghost btn-sm" style={{color:'var(--danger)'}} disabled={studio.busy} onClick={()=>void studio.deleteRow(row)}><Trash2 size={13}/> Удалить</button>}
            </StudioExtras>
          </div>
        </article>)}
      </div>
    </>}
  </section>;
}
