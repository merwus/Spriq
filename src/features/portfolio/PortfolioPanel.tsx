import { useEffect, useRef, useState } from 'react';
import { BriefcaseBusiness, Download, Link2, RefreshCw } from 'lucide-react';
import { api, date, exportSnapshot, shareUrl, type Detail, type Item, type Snapshot } from './model';
import { SnapshotDisplay } from './SnapshotDisplay';
import type { ProgLangId } from '../../data/programmingCurriculum';
import { codeNavigationKey } from '../../services/codeDraftStore';
import { saveLearningSection } from '../../services/resumeTracker';
import { RequestReview } from '../../components/teacher/RequestReview';

const asError=(e:unknown)=>e instanceof Error?e.message:'Не получено подтверждение от сервера.';
const isActive=(value?:string|null)=>!!value&&new Date(value).getTime()>Date.now();
function reviewExcerpt(p:Snapshot){
  if(p.preview.kind==='table')return [p.preview.columns??[],...(p.preview.rows??[])].slice(0,12).map(row=>row.join(' | ')).join('\n').slice(0,2400);
  if(p.preview.kind==='text'||p.preview.kind==='json')return (p.preview.content??'').slice(0,2400);
  // A review is separate from sharing; never embed an unrequested link or pixel data.
  return p.note.trim();
}
export function PortfolioPanel({owner}:{owner:number|null}){
  const [open,setOpen]=useState(false),[items,setItems]=useState<Item[]>([]),[detail,setDetail]=useState<Detail|null>(null),[prior,setPrior]=useState<Detail|null>(null);
  const [selected,setSelected]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[fresh,setFresh]=useState(0),[link,setLink]=useState('');
  const pending=useRef(false);
  const path='owners/'+owner;
  useEffect(()=>{
    if(!owner||!open)return;
    const c=new AbortController();let alive=true;setLoading(true);
    void api<Item[]>(path,'GET',undefined,c.signal).then(result=>{if(alive)setItems(result);})
      .catch(e=>{if(alive)setMsg(asError(e));}).finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;c.abort();};
  },[open,owner,path,fresh]);
  const pick=async (id:string)=>{
    if(!owner||pending.current)return;
    pending.current=true;setBusy(true);setMsg('');setLink('');setPrior(null);setSelected('');setDetail(null);
    try{const item=await api<Detail>(path+'/'+id);setDetail(item);setSelected(id);}catch(e){setMsg(asError(e));}
    finally{pending.current=false;setBusy(false);}
  };
  async function resumeProject(){
    if(!owner||!detail||pending.current)return;
    const match=/^(python|typescript|sql|cpp|rust|go|java):([A-Za-z0-9][A-Za-z0-9:_-]{0,159})$/.exec(detail.payload.project);
    if(!match){setMsg('Цель проекта не найдена. Снимок остаётся доступен.');return;}
    pending.current=true;setBusy(true);
    try{
      const {saveSelectedPetProjectId}=await import('../../data/petProjectsCatalog');
      const scope='account:'+owner;
      saveSelectedPetProjectId(match[1] as ProgLangId,match[2],scope);
      localStorage.setItem(codeNavigationKey(scope),JSON.stringify({hubTab:'languages',langId:match[1],langSubTab:'product',
        selectedCsLessonId:null,selectedTopicId:null,viewingPetProject:false,topicTab:'theory',practiceKind:'project'}));
      saveLearningSection('code');location.hash='/learning';
    }catch{setMsg('Не удалось открыть рабочую цель на этом устройстве. Проверьте, что она не в архиве. Снимок не изменён.');}
    finally{pending.current=false;setBusy(false);}
  }
  async function act(action:'share'|'revoke'|'delete'|'compare'){
    if(!owner||!selected||!detail||pending.current)return;
    if(action==='delete'&&!window.confirm('Удалить снимок и отзывы к нему? Активная ссылка перестанет открываться. Исходники проекта останутся.'))return;
    if(action==='share'&&!window.confirm('Вы проверили снимок? Получатель ссылки увидит именно эту версию и сможет оставить отзыв. Срок: 30 дней. Прежняя ссылка этой версии перестанет работать.'))return;
    pending.current=true;setBusy(true);setMsg('');
    try{
      if(action==='share'){const r=await api<{token:string;expiry:string}>(path+'/'+selected+'/share','POST');setLink(shareUrl(r.token));setDetail({...detail,expiry:r.expiry});setMsg('Ссылка создана. Выберите, кому её передать.');}
      if(action==='revoke'){await api(path+'/'+selected+'/share','DELETE');setLink('');setDetail({...detail,expiry:null});setMsg('Ссылка отозвана. Ранее сделанные получателем копии удалить нельзя.');}
      if(action==='delete'){await api(path+'/'+selected,'DELETE');setLink('');setSelected('');setDetail(null);setPrior(null);setMsg('Снимок удалён.');}
      if(action==='compare'){const old=items.filter(i=>i.project===detail.payload.project&&i.version<detail.version).sort((a,b)=>b.version-a.version)[0];if(old)setPrior(await api<Detail>(path+'/'+old.id));}
      setFresh(n=>n+1);
    }catch(e){setMsg(asError(e));}finally{pending.current=false;setBusy(false);}
  }
  return <details className="card portfolio-profile" onToggle={e=>setOpen(e.currentTarget.open)} data-testid="portfolio-profile">
    <summary><BriefcaseBusiness size={19}/> Портфолио проектов</summary>
    {!owner?<p>Войдите, чтобы сохранять версии и открывать доступ к отдельному результату. Без входа снимок можно скачать во вкладке «Продукт».</p>:<>
      <div className="portfolio-toolbar"><span>{loading?'Загружаем…':items.length?'Сохранено версий: '+items.length:'Снимки появятся после выбора «Снимок в портфолио» в вашем проекте.'}</span>
        <button type="button" className="btn btn-ghost" aria-label="Обновить портфолио" disabled={busy||loading} onClick={()=>{setFresh(n=>n+1);if(selected)void pick(selected);}}><RefreshCw size={15}/></button></div>
      {!selected&&items.length>0&&<ul className="portfolio-list">{items.map(i=><li key={i.id}><button type="button" disabled={busy} onClick={()=>void pick(i.id)}>
        <strong>{i.title} · v{i.version}</strong><small>{date(i.made)} · {isActive(i.expiry)?'по ссылке':'закрыто'}{i.comments?' · отзывов: '+i.comments:''}</small></button></li>)}</ul>}
      {detail&&selected&&<article className="portfolio-stack">
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={()=>{setSelected('');setDetail(null);setPrior(null);setLink('');setMsg('');}}>← Все версии</button>
        <h3>{detail.payload.title} · v{detail.version}</h3><span>{date(detail.made)} · {isActive(detail.expiry)?'Ссылка до '+date(detail.expiry!):'Доступ закрыт'}</span>
        <SnapshotDisplay data={detail.payload}/>
        <div className="portfolio-actions"><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void act('share')}><Link2 size={15}/>{isActive(detail.expiry)?'Заменить ссылку':'Создать ссылку'}</button>
          {isActive(detail.expiry)&&<button type="button" className="btn btn-ghost" disabled={busy} onClick={()=>void act('revoke')}>Отозвать ссылку</button>}
          <button type="button" className="btn btn-ghost" onClick={()=>{try{exportSnapshot(detail.payload,detail.version);}catch(e){setMsg(asError(e));}}}><Download size={15}/> ZIP снимка</button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={()=>void act('delete')}>Удалить версию</button>
        </div>
        {link&&<div className="portfolio-stack"><label>Ссылка на эту версию<input aria-label="Ссылка на эту версию" readOnly value={link} onFocus={e=>e.currentTarget.select()}/></label>
          <button type="button" className="btn btn-secondary" onClick={async()=>{try{await navigator.clipboard.writeText(link);setMsg('Ссылка скопирована.');}catch{setMsg('Выделите ссылку и скопируйте вручную.');}}}>Скопировать</button>
          {['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&<small>Адрес localhost открывается только на этом компьютере. Для другого устройства нужен размещённый SPRIQ с той же базой данных.</small>}</div>}
        <details><summary>Отзывы ({detail.feedback?.length??0}) и доработка</summary>
          {detail.feedback?.length?<ul>{detail.feedback.map((f,i)=><li key={i}><small>{date(f.made)}</small><p>{f.text}</p></li>)}</ul>:<p>Пока нет отзывов к этой версии.</p>}
          <p>Откройте рабочий проект на этом устройстве, внесите изменения и сохраните новую версию. Исходники из снимка не восстанавливаются; отзывы остаются у исходной версии.</p>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void resumeProject()}>Открыть проект для доработки</button>
          {items.some(i=>i.project===detail.payload.project&&i.version<detail.version)&&<button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>prior?setPrior(null):void act('compare')}>{prior?'Скрыть предыдущую версию':'Сравнить с предыдущей версией'}</button>}
          {prior&&<div><h4>Предыдущая сохранённая версия · v{prior.version}</h4><SnapshotDisplay data={prior.payload}/></div>}
          {!!reviewExcerpt(detail.payload)&&<RequestReview accountId={owner} title={detail.payload.title+' · v'+detail.version} workKey={'portfolio:'+selected}
            prompt="Оцените показанный результат проекта и предложите конкретную доработку." answer={reviewExcerpt(detail.payload)}
            rubric={['Соответствие результата цели проекта','Понятность и удобство результата','Конкретный следующий шаг']}/>}
        </details>
      </article>}
    </>}
    {msg&&<p role="status">{msg}</p>}
  </details>;
}
