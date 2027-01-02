import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowRight,ChevronDown,ClipboardCheck,Users} from 'lucide-react';
import {learningFeedback as api,type Desk,type Group,type Review,type Ticket,type feedbackTarget} from '../../services/learningFeedback';
import {courseLink} from '../../services/courseLinks';
import {InviteLink} from './RequestReview';
import './teacher.css';

type Target=ReturnType<typeof feedbackTarget>;
type Selection={kind:'review';id:string;own:boolean}|{kind:'group';id:string};
const message=(e:unknown)=>e instanceof Error?e.message:'Сервис недоступен.';

type DeskProps={accountId?:number|null;onOpenAuth?:()=>void;target?:Target;expanded?:boolean;onExit?:()=>void;courses?:{id:string;title:string}[]};
export function TeacherDesk(props:DeskProps){
  // Private lists, selected review and pending form must never migrate between accounts.
  return <TeacherDeskBody key={String(props.accountId??'guest')+':'+(props.target?.token??'desk')} {...props}/>;
}
function TeacherDeskBody({accountId,onOpenAuth,target=null,expanded=false,onExit,courses=[]}:DeskProps){
  const [open,setOpen]=useState(Boolean(target)||expanded),[selection,select]=useState<Selection|null>(null),[pending,setPending]=useState(target),[desk,setDesk]=useState<Desk|null>(null);
  const [counter,refresh]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[alias,setAlias]=useState(''),[name,setName]=useState(''),[created,setCreated]=useState<Ticket|null>(null);
  useEffect(()=>{if(!open||!accountId||pending)return;let live=true;void api<Desk>('/desk','GET',undefined,accountId).then(x=>{if(live)setDesk(x)}).catch(e=>{if(live)setError(message(e));});return()=>{live=false;};},[open,accountId,pending,counter]);
  const surface=useRef<HTMLElement>(null),toggle=useRef<HTMLButtonElement>(null),previous=useRef<Selection|null>(null);
  useLayoutEffect(()=>{
    const prior=previous.current;previous.current=selection;
    if(selection){surface.current?.querySelector<HTMLButtonElement>('.lf-reader-back')?.focus();return;}
    if(prior){
      const row=[...(surface.current?.querySelectorAll<HTMLButtonElement>('[data-desk-entry]')??[])].find(el=>el.dataset.deskEntry===prior.id);
      (row??toggle.current)?.focus();
    }
  },[selection]);
  function back(){select(null);setCreated(null);setError('');refresh(n=>n+1);}
  async function act(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){setError(message(e));}finally{setBusy(false);}}
  const label=pending?(pending.kind==='review'?'Приглашение проверить работу':'Приглашение в закрытую группу'):'Работы и группы';
  return <section ref={surface} className="lf-desk"><div className="lf-row"><button ref={toggle} type="button" className="btn btn-ghost lf-desk-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}><ClipboardCheck size={18}/>{label}<ChevronDown size={16}/></button>{onExit&&<button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>К программам</button>}</div>
    {open&&<div className="lf-stack">
    {!accountId?<><p>Для личных работ, приглашений и групп нужен свой аккаунт. До входа материалы не показываются.</p><button className="btn btn-secondary btn-sm" type="button" onClick={onOpenAuth}>Войти в аккаунт</button></>:pending?<><p>{pending.kind==='review'?'Примите приглашение, только если его отправил вам ученик. Доступ привяжется к вашему аккаунту и одной версии решения.':'После вступления преподаватель увидит только выбранное вами имя в группе и отметки выполнения её заданий.'}</p>
      {pending.kind==='group'&&<label>Имя в группе (можно псевдоним)<input className="input" value={alias} maxLength={48} onChange={e=>setAlias(e.target.value)}/></label>}
      <button className="btn btn-primary btn-sm" type="button" disabled={busy||(pending.kind==='group'&&!alias.trim())} onClick={()=>void act(async()=>{const p=pending;const out=await api<{id:string}>(p.kind==='review'?'/accept-review':'/join-group','POST',{token:p.token,...(p.kind==='group'?{alias}:{})},accountId);
        setPending(null);window.history.replaceState(null,'','#/custom_courses?desk=1');select(p.kind==='review'?{kind:'review',id:out.id,own:false}:{kind:'group',id:out.id});})}>{pending.kind==='review'?'Принять и открыть эту версию':'Вступить в группу'}</button></>:
      selection?.kind==='review'?<ReviewReader key={selection.id} id={selection.id} own={selection.own} account={accountId} back={back}/>:
      selection?.kind==='group'?<GroupPanel key={selection.id} id={selection.id} account={accountId} back={back} initial={created} courses={courses}/>:
      <><p>Работы открываются только по вашему приглашению. Проверяет ваш преподаватель, не автоматический оценщик.</p>
      {!desk&&!error&&<small role="status">Загружаем личное пространство…</small>}
      {desk&&<><section className="lf-desk-bucket"><h3>Мои работы <small>{desk.mine.length}</small></h3>{!desk.mine.length?<small>Пока нет работ. В задании с развёрнутым ответом выберите «Запросить проверку».</small>:<div className="lf-desk-grid">{desk.mine.map(r=><button type="button" key={r.id} data-desk-entry={r.id} aria-label={r.title+' · v'+r.revision} className="lf-desk-entry" onClick={()=>select({kind:'review',id:r.id,own:true})}><ClipboardCheck size={17}/><span><strong>{r.title}</strong><small>Версия {r.revision} · {r.active?(r.claimed?'Доступ принят':'Ожидает принятия'):'Доступ закрыт'}</small></span><ArrowRight size={15}/></button>)}</div>}</section>
      {!!desk.incoming.length&&<section className="lf-desk-bucket"><h3>Проверка ученика <small>{desk.incoming.length}</small></h3><div className="lf-desk-grid">{desk.incoming.map(r=><button type="button" key={r.id} data-desk-entry={r.id} aria-label={r.title+' · v'+r.revision} className="lf-desk-entry" onClick={()=>select({kind:'review',id:r.id,own:false})}><ClipboardCheck size={17}/><span><strong>{r.title}</strong><small>Версия {r.revision}</small></span><ArrowRight size={15}/></button>)}</div></section>}
      {!!desk.groups.length&&<section className="lf-desk-bucket"><h3>Мои группы <small>{desk.groups.length}</small></h3><div className="lf-desk-grid">{desk.groups.map(g=><button type="button" key={g.id} data-desk-entry={g.id} aria-label={g.title+' · '+(g.owner?'преподаю':'учусь')} className="lf-desk-entry" onClick={()=>select({kind:'group',id:g.id})}><Users size={17}/><span><strong>{g.title}</strong><small>{g.owner?'Преподаю':'Учусь'}</small></span><ArrowRight size={15}/></button>)}</div></section>}
      <ConsentManager account={accountId}/><details className="lf-panel"><summary>Я преподаю: создать закрытую группу</summary><div className="lf-stack"><p>До 35 учеников. Вы назначаете задания и срок; работы не передаются без отдельного приглашения.</p><label>Название группы<input className="input" maxLength={180} value={name} onChange={e=>setName(e.target.value)}/></label>
      <button className="btn btn-secondary btn-sm" disabled={busy||!name.trim()} onClick={()=>void act(async()=>{const t=await api<Ticket>('/groups','POST',{title:name},accountId);setName('');setCreated(t);select({kind:'group',id:t.id!});})}>Создать группу</button></div></details></>}
      <button className="btn btn-ghost btn-sm" onClick={()=>{setError('');refresh(n=>n+1);}}>Обновить список</button></>}
    {error&&<p role="alert">{error}</p>}</div>}</section>;
}

function ReviewReader({id,own,account,back}:{id:string;own:boolean;account:number;back:()=>void}){
  const [work,setWork]=useState<Review|null>(null),[error,setError]=useState(''),[v,bump]=useState(0),[busy,setBusy]=useState(false),[ticket,setTicket]=useState<Ticket|null>(null);
  const [notes,setNotes]=useState<string[]>([]),[comment,setComment]=useState(''),[revision,setRevision]=useState('');
  const path='/reviews/'+encodeURIComponent(id);
  useEffect(()=>{let live=true;void api<Review>(path,'GET',undefined,account).then(w=>{if(live){setWork(w);setRevision(w.versions[0].answer);setNotes(w.rubric.map(()=>''));}}).catch(e=>{if(live){setWork(null);setError(message(e));}});return()=>{live=false;};},[path,account,v]);
  async function action(fn:()=>Promise<unknown>){if(busy)return;setBusy(true);setError('');try{await fn();bump(x=>x+1);}catch(e){setError(message(e));}finally{setBusy(false);}}
  const current=work?.versions[0];return <div className="lf-stack"><button type="button" className="btn btn-ghost btn-sm lf-reader-back" onClick={back}>← Работы и группы</button>
    {work&&current&&<><div><small>{own?'Моя работа':'Проверка ученика'} · версия {work.revision}</small><h2>{work.title}</h2></div>
      {work.prompt&&<details><summary>Условие задания</summary><p>{work.prompt}</p></details>}<pre>{current.answer}</pre>
      <h3>Критерии проверки</h3><ol>{work.rubric.map((c,i)=><li key={i}>{c}{current.notes[i]&&<p>{current.notes[i]}</p>}</li>)}</ol>
      {current.comment?<article><small>Отзыв преподавателя · {new Date(current.checkedAt!).toLocaleDateString('ru-RU')}</small><p>{current.comment}</p></article>:own?<p>Отзыва для этой версии ещё нет.</p>:<div className="lf-stack"><label>Общий отзыв<textarea className="textarea" maxLength={3000} rows={3} value={comment} onChange={e=>setComment(e.target.value)}/></label>
        <details><summary>Комментарии по критериям</summary>{work.rubric.map((c,i)=><label key={i}>{c}<input className="input" maxLength={800} value={notes[i]??''} onChange={e=>setNotes(notes.map((x,j)=>i===j?e.target.value:x))}/></label>)}</details>
        <button className="btn btn-primary btn-sm" disabled={busy||!comment.trim()} onClick={()=>void action(()=>api(path+'/feedback','POST',{revision:work.revision,comment,notes},account))}>Отправить отзыв по этой версии</button></div>}
      {own&&<><small>{work.active?(work.claimed?'Доступ закреплён за приглашённым преподавателем.':'Ссылка ожидает принятия.'):'Доступ закрыт.'}</small><div className="lf-actions">
        {work.active&&<button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void action(async()=>{await api(path+'/revoke','POST',undefined,account);setTicket(null);})}>Отозвать доступ</button>}
        {!current.comment&&<button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>{if(work.active&&!window.confirm('Старая ссылка и прежний доступ перестанут действовать. Продолжить?'))return;void action(async()=>setTicket(await api<Ticket>(path+'/renew','POST',undefined,account)));}}>Новая ссылка</button>}</div>
      {ticket&&<InviteLink kind="review" ticket={ticket}/>}
      <details><summary>Доработать и передать новую версию</summary><div className="lf-stack"><label>Новое решение<textarea className="textarea" rows={5} value={revision} maxLength={16000} onChange={e=>setRevision(e.target.value)}/></label><small>Прежний доступ закроется. Новая ссылка показывает только новую версию; прошлые ответы и отзывы останутся у вас.</small>
        <button className="btn btn-primary btn-sm" disabled={busy||!revision.trim()||revision.trim()===current.answer} onClick={()=>void action(async()=>setTicket(await api<Ticket>(path+'/revise','POST',{expectedRevision:work.revision,answer:revision},account)))}>Сохранить новую версию</button></div></details>
      {work.versions.length>1&&<details><summary>Сравнить с прошлыми версиями ({work.versions.length-1})</summary>{work.versions.slice(1).map(p=><article key={p.revision}><strong>Версия {p.revision}</strong><pre>{p.answer}</pre>{p.comment&&<p>Отзыв: {p.comment}</p>}</article>)}</details>}
      <details><summary>Удаление работы</summary><button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>{if(window.confirm('Удалить все версии и отзывы? Это нельзя отменить.'))void action(async()=>{await api(path,'DELETE',undefined,account);back();});}}>Удалить работу и отзывы</button></details></>}</>}
      {error&&<p role="alert">{error}</p>}
      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>{setError('');bump(x=>x+1);}}>Обновить работу</button></div>;
}

function GroupPanel({id,account,back,initial,courses}:{id:string;account:number;back:()=>void;initial:Ticket|null;courses:{id:string;title:string}[]}){
  const [g,setG]=useState<Group|null>(null),[n,bump]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ticket,setTicket]=useState(initial);
  const [title,setTitle]=useState(''),[instructions,setInstructions]=useState(''),[due,setDue]=useState(''),[courseId,setCourseId]=useState('');
  const path='/groups/'+encodeURIComponent(id);
  useEffect(()=>{let live=true;void api<Group>(path,'GET',undefined,account).then(x=>{if(live)setG(x);}).catch(e=>{if(live){setG(null);setError(message(e));}});return()=>{live=false;};},[path,account,n]);
  async function act(f:()=>Promise<unknown>){if(busy)return;setBusy(true);setError('');try{await f();bump(v=>v+1);}catch(e){setError(message(e));}finally{setBusy(false);}}
  return <div className="lf-stack"><button className="btn btn-ghost btn-sm lf-reader-back" onClick={back}>← Работы и группы</button>{g&&<><div><small>Закрытая группа · {g.owner?'преподаватель':'ученик'}</small><h2>{g.title}</h2></div>
    {g.owner&&<><details open={Boolean(ticket)||undefined}><summary>Участники и приглашения ({g.members.length})</summary><div className="lf-stack">
      {ticket&&<InviteLink ticket={ticket} kind="group"/>}<div className="lf-actions">
      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void act(async()=>setTicket(await api<Ticket>(path+'/renew','POST',undefined,account)))}>Создать новую ссылку</button>
      {g.invitesOpen&&<button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>void act(async()=>{await api(path+'/revoke','POST',undefined,account);setTicket(null);})}>Закрыть приглашение</button>}</div>
      {g.members.map(m=><div className="lf-row" key={m.id}><span>{m.alias}</span><button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>{if(window.confirm('Исключить участника и закрыть старую ссылку?'))void act(async()=>{await api(path+'/members/'+m.id,'DELETE',undefined,account);setTicket(null);});}}>Исключить</button></div>)}</div></details>
      <details><summary>Назначить задание</summary><div className="lf-stack"><label>Тема или номер варианта<input className="input" value={title} maxLength={180} onChange={e=>setTitle(e.target.value)}/></label><label>Что сделать<textarea className="textarea" value={instructions} maxLength={2000} onChange={e=>setInstructions(e.target.value)}/></label><label>К какому дню<input type="date" className="input" value={due} onChange={e=>setDue(e.target.value)}/></label>
      <label>Опубликованная программа (необязательно)<select className="input" value={courseId} onChange={e=>setCourseId(e.target.value)}><option value="">Не прикреплять</option>{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <button className="btn btn-primary btn-sm" disabled={busy||!title.trim()||!instructions.trim()||!due} onClick={()=>void act(async()=>{await api(path+'/assign','POST',{title,instructions,due,courseId:courseId||null},account);setTitle('');setInstructions('');setCourseId('');})}>Назначить группе</button></div></details></>}
    <h3>Назначенные задания</h3>{!g.tasks.length&&<small>Преподаватель пока не назначил заданий.</small>}{g.tasks.map(t=><article key={t.id} className="lf-stack"><strong>{t.title}</strong><small>Срок: {t.due}</small><p>{t.instructions}</p>
      {t.courseId&&<a href={courseLink(window.location.href,t.courseId)}>Открыть программу</a>}
      {g.owner?<><small>Отметили выполнение: {t.completed}. Это самоотчёт, не оценка.</small><button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>{if(window.confirm('Удалить это назначение?'))void act(()=>api(path+'/assignments/'+t.id,'DELETE',undefined,account));}}>Снять задание</button></>:<button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void act(()=>api(path+'/assignments/'+t.id+'/mark','PUT',{done:!t.mine},account))}>{t.mine?'Отменить мою отметку':'Отметить выполненным'}</button>}</article>)}
    <details><summary>{g.owner?'Удаление группы':'Выход из группы'}</summary><button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>{if(window.confirm(g.owner?'Удалить группу и её задания?':'Покинуть группу?'))void act(async()=>{await api(path+(g.owner?'':'/leave'),g.owner?'DELETE':'POST',undefined,account);back();});}}>{g.owner?'Удалить группу':'Покинуть группу'}</button></details></>}
    {error&&<p role="alert">{error}</p>}</div>;
}

function ConsentManager({account}:{account:number}){
  const [opened,setOpen]=useState(false),[items,setItems]=useState<{id:string;title:string}[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[n,refresh]=useState(0);
  useEffect(()=>{if(!opened)return;let live=true;setLoading(true);setError('');void api<{courses:{id:string;title:string}[]}>('/consents','GET',undefined,account)
    .then(x=>{if(live)setItems(x.courses);}).catch(e=>{if(live)setError(message(e));}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[account,opened,n]);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>Мои разрешения на статистику</summary><div className="lf-stack"><small>Здесь можно отозвать согласие и удалить свои события даже после снятия программы с публикации.</small>{loading?<small>Загрузка…</small>:items.length?items.map(c=><div key={c.id} className="lf-row"><span>{c.title}</span><button className="btn btn-ghost btn-sm" onClick={async()=>{if(!window.confirm('Отозвать согласие и удалить все ваши события этой программы?'))return;
    setLoading(true);try{await api('/courses/'+encodeURIComponent(c.id)+'/consent','PUT',{enabled:false},account);refresh(k=>k+1);}catch(e){setError(message(e));setLoading(false);}
  }}>Отозвать и удалить события</button></div>):!error&&<small>Вы не разрешали сбор событий ни для одной программы.</small>}{error&&<p role="alert">{error}</p>}</div></details>;
}
