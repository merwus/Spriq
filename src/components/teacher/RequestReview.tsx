import { useState } from 'react';
import { inviteHref, learningFeedback, type Ticket } from '../../services/learningFeedback';
import './teacher.css';

export function InviteLink({ticket,kind}:{ticket:Ticket;kind:'review'|'group'}){
  const href=inviteHref(kind,ticket.token);
  const [message,setMessage]=useState('');
  return <div className="lf-ticket" role="status"><label>Ссылка для приглашения<input className="input" readOnly value={href} onFocus={e=>e.target.select()}/></label>
    <button type="button" className="btn btn-secondary btn-sm" onClick={()=>void navigator.clipboard?.writeText(href).then(()=>setMessage('Ссылка скопирована.')).catch(()=>setMessage('Выделите ссылку в поле и скопируйте.'))}>Копировать ссылку</button>
    <small>{message||'Действует до '+new Date(ticket.expiresAt).toLocaleDateString('ru-RU')+'. Отправьте её лично нужному человеку.'}</small>{['localhost','127.0.0.1','[::1]'].includes(window.location.hostname)&&<small>Вы на localhost. Чтобы другой человек открыл приглашение со своего компьютера, используйте общий адрес размещённого SPRIQ.</small>}</div>;
}
export type ReviewRequestProps={title:string;workKey:string;answer:string;rubric:string[];prompt?:string;accountId?:number|null};
export function RequestReview(props:ReviewRequestProps){return <RequestReviewForm key={JSON.stringify([props.workKey,props.accountId])} {...props}/>;}
function RequestReviewForm({title,workKey,answer,rubric,prompt='',accountId}:ReviewRequestProps){
  const [open,setOpen]=useState(false),[draft,setDraft]=useState(''),[ticket,setTicket]=useState<Ticket|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  if(!answer.trim())return null;
  const context=prompt.slice(0,6000);
  const criteria=rubric.map(x=>x.trim()).filter(Boolean).slice(0,16).map(x=>x.slice(0,400));
  if(!criteria.length)criteria.push('Понятен ход решения и обоснован результат.');
  return <details className="lf-panel" onToggle={e=>{const next=e.currentTarget.open;setOpen(next);if(next&&!ticket)setDraft(answer);}}>
    <summary>Запросить проверку у преподавателя</summary>
    {open&&<div className="lf-stack"><p>Приглашённый увидит только условие, критерии и текст ниже. Удалите личные данные и секреты. Весь курс и профиль остаются закрыты.</p>
    {!ticket?<><strong>{title}</strong>{context&&<details><summary>Условие и критерии</summary><p>{context}</p><ul>{criteria.map((x,i)=><li key={i}>{x}</li>)}</ul></details>}
      {!context&&<ul>{criteria.map((x,i)=><li key={i}>{x}</li>)}</ul>}
      <label>Текст для проверки<textarea className="textarea" rows={4} maxLength={16000} value={draft} onChange={e=>setDraft(e.target.value)}/></label>
      <button type="button" className="btn btn-secondary btn-sm" disabled={accountId===null||busy||!draft.trim()||draft.length>16000} onClick={async()=>{if(accountId===null)return;setBusy(true);setError('');try{
        setTicket(await learningFeedback<Ticket>('/reviews','POST',{title:title.slice(0,180),workKey:workKey.slice(0,260),prompt:context,answer:draft,rubric:criteria},accountId));
      }catch(e){setError(e instanceof Error?e.message:'Сохранение не удалось.');}finally{setBusy(false);}}}>{busy?'Создаём приглашение…':'Создать приватную ссылку'}</button>
      {accountId===null&&<small>Для приватного приглашения войдите в свой аккаунт. Текст пока никому не передаётся.</small>}{draft.length>16000&&<small>Оставьте до 16 000 символов. Исходная работа не изменится.</small>}</>:<>
      <InviteLink ticket={ticket} kind="review"/><small>Ответ и управление доступом: <a href="#/custom_courses?desk=1">Мои работы</a>.</small>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={async()=>{setBusy(true);try{await learningFeedback('/reviews/'+ticket.id+'/revoke','POST',undefined,accountId);setTicket(null);setDraft(answer);setError('Доступ отозван.');}catch(e){setError(String(e));}finally{setBusy(false);}}}>Отозвать доступ</button></>}
    {error&&<p role="status">{error}</p>}</div>}
  </details>;
}
