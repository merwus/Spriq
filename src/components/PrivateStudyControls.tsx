import {useState,useSyncExternalStore} from 'react';
import {docLabel,type PrivateStudySession} from '../services/privateStudySync';
import {isImmutableStudyKey} from '../services/privateStudyKey';
export function PrivateStudyControls({session}:{session:PrivateStudySession}){
  const view=useSyncExternalStore(session.subscribe,session.snapshot),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function act(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Не получено подтверждение.');}finally{setBusy(false);}}
  const status={off:'Только на этом устройстве',checking:'Сверяем версии…',saved:'Последняя сверка завершена',offline:'Сервер не подтвердил запись. Материалы остаются на устройстве.',conflict:'Есть несовпадающие версии. Обе сохранены до вашего выбора.',limit:'Достигнут лимит облачной копии. Экспортируйте материалы.',error:'Не удалось сохранить документ. Проверьте формат и свободное место.'}[view.status];
  return <details className="study-sync-controls" style={{marginTop:12}}>
    <summary style={{cursor:'pointer',fontWeight:650}}>Учебные материалы · {status}</summary>
    <p>Пробники, план, конспекты, карточки и исходные файлы проектов можно продолжить на другом устройстве. После включения их копия отправляется в ваш аккаунт на сервер SPRIQ. Данные гостя и аудиозаписи не отправляются.</p>
    {view.last!==null&&<p>Проверено: {new Date(view.last).toLocaleString('ru-RU')} · Документов: {view.count}</p>}
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      {session.enabled()?<>
        <button className="btn btn-secondary btn-sm" disabled={busy||view.status==='checking'} onClick={()=>void act(session.sync)}>Сверить сейчас</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>void act(()=>session.setEnabled(false))}>Приостановить на устройстве</button>
      </>:<button className="btn btn-primary btn-sm" disabled={busy} onClick={()=>void act(()=>session.setEnabled(true))}>Включить синхронизацию материалов</button>}
    </div>
    {view.conflicts.map(c=><details key={c.key} style={{marginTop:8}}>
      <summary>{docLabel(c.key)} · сравнить версии</summary>
      <p>Устройство</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:170,overflow:'auto'}}>{c.local??'Удалено'}</pre>
      <p>Сервер · версия {c.server.revision}</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:170,overflow:'auto'}}>{c.server.value??'Удалено'}</pre>
      <p>Перед заменой можно скачать локальную копию через «Экспорт JSON» в профиле.</p>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
        <button disabled={busy} className="btn btn-secondary btn-sm" onClick={()=>{if(window.confirm('Заменить этот документ на устройстве серверной версией?'))void act(()=>session.resolve(c,true));}}>Оставить серверную</button>
        {(!isImmutableStudyKey(c.key)||c.local===null)&&<button disabled={busy} className="btn btn-secondary btn-sm" onClick={()=>{if(window.confirm('Заменить этот документ на сервере локальной версией?'))void act(()=>session.resolve(c,false));}}>Оставить локальную</button>}
      </div>
    </details>)}
    {error&&<p role="alert">{error}</p>}
  </details>;
}
