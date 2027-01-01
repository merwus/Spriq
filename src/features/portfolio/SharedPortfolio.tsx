import { useEffect, useState } from 'react';
import { api, date, type Detail } from './model';
import { SnapshotDisplay } from './SnapshotDisplay';

export default function SharedPortfolio(){
  const [token,setToken]=useState(()=>location.hash.slice(1));
  const [snapshot,setSnapshot]=useState<Detail|null>(null),[error,setError]=useState(''),[text,setText]=useState(''),[msg,setMsg]=useState(''),[sending,setSending]=useState(false);
  useEffect(()=>{const update=()=>{setSnapshot(null);setText('');setMsg('');setToken(location.hash.slice(1));};window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update);},[]);
  useEffect(()=>{
    const ctrl=new AbortController();let alive=true;
    async function load(){
      if(!/^[A-Za-z0-9_-]{43}$/.test(token)){setSnapshot(null);setError('Ссылка недействительна.');return;}
      try{const data=await api<Detail>('open','POST',{token},ctrl.signal,true);if(alive){setSnapshot(data);setError('');}}
      catch(e){if(alive){setSnapshot(null);setError(e instanceof Error?e.message:'Не удалось открыть.');}}
    }
    const visible=()=>{if(!document.hidden)void load();};
    void load();window.addEventListener('pageshow',visible);document.addEventListener('visibilitychange',visible);
    return()=>{alive=false;ctrl.abort();window.removeEventListener('pageshow',visible);document.removeEventListener('visibilitychange',visible);};
  },[token]);
  return <main className="portfolio-public"><span className="learning-kicker">SPRIQ · Портфолио</span>
    {snapshot?<><h1>{snapshot.payload.title}</h1><p>Версия {snapshot.version} · {date(snapshot.made)}</p><SnapshotDisplay data={snapshot.payload}/>
      <form className="portfolio-stack" onSubmit={async e=>{e.preventDefault();if(!text.trim()||sending)return;setSending(true);setMsg('');
        try{await api('feedback','POST',{token,text:text.trim()},undefined,true);setText('');setMsg('Отзыв сохранён для автора этой версии.');}
        catch(err){setMsg(err instanceof Error?err.message:'Не отправлено.');}finally{setSending(false);}}}>
        <label>Отзыв автору <textarea placeholder="Что получилось? Что можно улучшить?" rows={3} maxLength={1200} value={text} onChange={e=>setText(e.target.value)}/></label>
        <button className="btn btn-secondary" disabled={sending||!text.trim()}>Оставить отзыв</button>{msg&&<p role="status">{msg}</p>}
      </form></>:<><h1>Показ проекта</h1><p role="status">{error||'Открываем версию…'}</p></>}
  </main>;
}
