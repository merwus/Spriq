import { useState } from 'react';
import { Camera, Download } from 'lucide-react';
import { api, exportSnapshot, makeSnapshot, type Item, type Snapshot, type SnapshotInput } from './model';
import { SnapshotDisplay } from './SnapshotDisplay';

export function CaptureProduct({scope,input,unavailable}:{scope:string;input:SnapshotInput;unavailable?:string}){
  const [draft,setDraft]=useState<Snapshot|null>(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const account=/^account:([1-9]\d*)$/.exec(scope)?.[1];
  async function prepare(){
    setBusy(true);setMessage('');
    try{setDraft(await makeSnapshot(input));}catch(e){setMessage(e instanceof Error?e.message:'Снимок не подготовлен.');}
    finally{setBusy(false);}
  }
  async function save(){
    if(!account||!draft)return;
    setBusy(true);setMessage('');
    try{const item=await api<Item>('owners/'+account,'POST',draft);
      setMessage('Сохранена версия '+item.version+'. Доступ закрыт. Ссылку можно создать в профиле.');setDraft(null);}
    catch(e){setMessage(e instanceof Error?e.message:'Не сохранено.');}
    finally{setBusy(false);}
  }
  return <details className="portfolio-capture" data-testid="portfolio-capture"><summary><Camera size={16}/> Снимок в портфолио</summary>
    {draft?<div className="portfolio-stack">
      <label>Название версии<input maxLength={128} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
      <label>Что изменилось <small>(необязательно)</small><textarea maxLength={600} rows={2} placeholder="Например: добавил фильтр по дате" value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})}/></label>
      <SnapshotDisplay data={draft}/>
      <p>Проверьте, что в показанном результате нет личных данных. Исходники не отправляются.</p>
      <div className="portfolio-actions">{account?<button type="button" className="btn btn-primary" disabled={busy||!draft.title.trim()} onClick={()=>void save()}>Сохранить в портфолио</button>:<span>Войдите для хранения в профиле и доступа по ссылке. Без входа доступен ZIP.</span>}
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>{try{exportSnapshot(draft);}catch(e){setMessage(String(e));}}}><Download size={15}/> Скачать снимок</button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={()=>{setDraft(null);setMessage('');}}>Отменить</button></div>
    </div>:<><p>{unavailable??'Зафиксируйте именно этот результат. Сначала вы увидите, что войдёт в снимок.'}</p>
      <button type="button" className="btn btn-secondary" disabled={busy||!!unavailable} onClick={()=>void prepare()}>{busy?'Подготовка…':'Подготовить снимок'}</button></>}
    {message&&<p role="status">{message}</p>}
    {message.startsWith('Сохранена версия')&&<a href="#/profile">Открыть портфолио в профиле</a>}
  </details>;
}
