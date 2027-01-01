import {getAuthHeaders,observeAuthSessionResponse} from './authApi.ts';
import {PRIVATE_META, PRIVATE_PREFIX, PRIVATE_EDITED, PRIVATE_REMOTE, isImmutableStudyKey, scopeForKey} from './privateStudyKey.ts';
interface Row {key:string; revision:number; value:string|null}
interface Marker {r:number; hash:string|null}
interface Meta {v:1; cursor:number; records:Record<string,Marker>}
export interface StudyConflict {key:string; local:string|null; server:Row}
export type StudyStatus='off'|'checking'|'saved'|'offline'|'conflict'|'limit'|'error';
export interface StudySnapshot {status:StudyStatus; count:number; last:number|null; conflicts:StudyConflict[]}
const OFF:StudySnapshot={status:'off',count:0,last:null,conflicts:[]};
export const PRIVATE_OPT='spriq_private_sync_enabled_v1:';
const missing=()=>({v:1 as const,cursor:0,records:{}});
const revision=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>0;
async function digest(value:string|null){if(value===null)return null;
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
function isRow(row:unknown,scope:string):row is Row {if(!row||typeof row!=='object')return false;
  const r=row as Row;return revision(r.revision)&&typeof r.key==='string'&&scopeForKey(r.key)===scope&&(r.value===null||typeof r.value==='string');}
async function request(path:string,signal:AbortSignal,method='GET',body?:unknown){
  const res=await fetch('/api/user/study'+path,{method,signal:AbortSignal.any([signal,AbortSignal.timeout(14000)]),cache:'no-store',credentials:'include',headers:{...getAuthHeaders(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  await observeAuthSessionResponse(res);
  if(!res.ok){
    const failure=await res.json().catch(()=>({}));
    throw Object.assign(Error('Сервер не подтвердил операцию.'),{status:res.status,row:failure?.detail?.code==='document_conflict'?failure.detail.row:undefined});
  }
  return res.json();
}
export class PrivateStudySession {
  readonly userId:number; readonly scope:string; private store:Storage; private stopSignal=new AbortController();
  private view:StudySnapshot=OFF; private listeners=new Set<()=>void>(); private job:Promise<void>|null=null;
  private hashes=new Map<string,{value:string|null;hash:string|null}>(); private timer:ReturnType<typeof setTimeout>|null=null;
  private heartbeat:ReturnType<typeof setInterval>|null=null;
  constructor(userId:number,store?:Storage){this.userId=userId;this.scope='account:'+userId;this.store=store??window.localStorage;}
  subscribe=(cb:()=>void)=>{this.listeners.add(cb);return ()=>{this.listeners.delete(cb);};};
  snapshot=()=>this.view;
  private report(patch:Partial<StudySnapshot>){this.view={...this.view,...patch};for(const fn of this.listeners)fn();}
  enabled(){try{return this.store.getItem(PRIVATE_OPT+this.scope)==='yes';}catch{return false;}}
  private check(){if(this.stopSignal.signal.aborted||!this.enabled())throw Error('Синхронизация остановлена.');}
  private readMeta():Meta {const raw=this.store.getItem(PRIVATE_META+this.scope);if(!raw)return missing();
    const m=JSON.parse(raw) as Meta;
    if(m?.v!==1||!Number.isSafeInteger(m.cursor)||m.cursor<0||!m.records||Array.isArray(m.records)||typeof m.records!=='object'||!Object.entries(m.records).every(([key,v])=>scopeForKey(key)===this.scope&&v&&revision(v.r)&&(v.hash===null||typeof v.hash==='string'&&/^[a-f0-9]{64}$/.test(v.hash))))throw Error('Метки версий повреждены. Сначала экспортируйте материалы.');
    return m;}
  private persist(m:Meta){this.check();this.store.setItem(PRIVATE_META+this.scope,JSON.stringify(m));}
  private async hash(k:string,v:string|null){const hit=this.hashes.get(k);if(hit&&hit.value===v)return hit.hash;
    const hash=await digest(v);this.hashes.set(k,{value:v,hash});return hash;}
  private keys(){const keys=[];for(let i=0;i<this.store.length;i++){const k=this.store.key(i);if(k&&scopeForKey(k)===this.scope)keys.push(k);}return keys;}
  private async locked<T>(fn:()=>Promise<T>):Promise<T> {const manager=globalThis.navigator?.locks;
    return manager?manager.request('spriq-private-study:'+this.scope,{signal:this.stopSignal.signal},fn):fn();}
  // Pull the remote change feed first, then PUT only documents whose confirmed digest differs.
  // Never update a document based on browser timestamps or on another learner's credentials.
  private async exchange(){
    this.check();const changed=new Set<string>(), conflicts=new Map<string,StudyConflict>();
    try {
      const m=this.readMeta();let after=m.cursor, contiguous=m.cursor, blocked=false;
      while(true){
        const pkg=await request('?userId='+this.userId+'&after='+after,this.stopSignal.signal);this.check();
        if(pkg?.userId!==this.userId||!Array.isArray(pkg.rows)||typeof pkg.more!=='boolean'||(pkg.more&&!pkg.rows.length))throw Error('Некорректный ответ сервера.');
        for(const candidate of pkg.rows){
          if(!isRow(candidate,this.scope)||candidate.revision<=after)throw Error('Некорректная запись.');
          const row=candidate;after=row.revision;const old=m.records[row.key];
          if(!old||old.r<row.revision){
            const local=this.store.getItem(row.key), remoteHash=await digest(row.value);
            const localHash=await this.hash(row.key,local);this.check();
            // The learner may have typed while hashing. Keep that live revision, retry the pull.
            if(this.store.getItem(row.key)!==local)throw Error('Изменения ожидают повторной сверки.');
            if(localHash===remoteHash||localHash===(old?.hash??null)){
              if(local!==row.value){
                if(row.value===null)this.store.removeItem(row.key);else this.store.setItem(row.key,row.value);
                changed.add(row.key);
              }
              m.records[row.key]={r:row.revision,hash:remoteHash};
            }else{conflicts.set(row.key,{key:row.key,local,server:row});blocked=true;}
          }
          if(!blocked)contiguous=after;
        }
        m.cursor=contiguous;this.persist(m);
        if(!pkg.more)break;
      }
      for(const key of new Set([...Object.keys(m.records),...this.keys()])){
        if(conflicts.has(key))continue;
        const old=m.records[key], value=this.store.getItem(key), hash=await this.hash(key,value);this.check();
        if(hash===(old?.hash??null))continue;
        if(this.store.getItem(key)!==value)continue;
        let ack;
        try{ack=await request('',this.stopSignal.signal,'PUT',{userId:this.userId,key,expected:old?.r??0,value});}
        catch(e){
          const remote=(e as {row?:unknown})?.row;
          if(isRow(remote,this.scope)&&remote.key===key){
            conflicts.set(key,{key,local:this.store.getItem(key),server:remote});continue;
          }
          throw e;
        }
        this.check();
        if(ack.userId!==this.userId||!revision(ack.revision))throw Error('Нет подтверждения записи.');
        m.records[key]={r:ack.revision,hash};this.persist(m);
      }
      this.report({status:conflicts.size?'conflict':'saved',conflicts:[...conflicts.values()],count:Object.values(m.records).filter(x=>x.hash!==null).length,last:Date.now()});
    }finally{
      if(changed.size&&!this.stopSignal.signal.aborted&&typeof window.dispatchEvent==='function')
        window.dispatchEvent(new CustomEvent(PRIVATE_REMOTE,{detail:{scope:this.scope,keys:[...changed]}}));
    }
  }
  sync=():Promise<void>=>{
    if(this.job)return this.job;
    if(this.stopSignal.signal.aborted||!this.enabled())return Promise.resolve();
    this.report({status:'checking'});
    this.job=this.locked(()=>this.exchange()).catch((e:unknown)=>{if(this.stopSignal.signal.aborted||!this.enabled())return;
      const status=(e as {status?:number})?.status;
      this.report({status:status===413?'limit':status===422||(e instanceof DOMException&&e.name==='QuotaExceededError')?'error':'offline'});
    }).finally(()=>{this.job=null;});return this.job;
  };
  private schedule=(delay=600)=>{if(this.timer)clearTimeout(this.timer);
    this.timer=setTimeout(()=>{this.timer=null;void this.sync();},delay);};
  private edited=()=>{if(this.enabled())this.schedule();};private focus=()=>{if(!document.hidden)this.schedule(100);};
  private visibility=()=>{if(document.hidden){if(this.enabled())void this.sync();}else this.focus();};
  private storage=(e:StorageEvent)=>{if(e.key===PRIVATE_OPT+this.scope){if(!this.enabled())this.report(OFF);else this.schedule();}
    else if(e.key&&scopeForKey(e.key)===this.scope)this.schedule();};
  start(){
    window.addEventListener(PRIVATE_EDITED,this.edited);window.addEventListener('storage',this.storage);
    window.addEventListener('online',this.focus);window.addEventListener('focus',this.focus);document.addEventListener('visibilitychange',this.visibility);document.addEventListener('change',this.edited);document.addEventListener('input',this.edited);
    this.heartbeat=setInterval(()=>{if(!document.hidden&&this.enabled())void this.sync();},20000);
    if(this.enabled())void this.sync();
  }
  async setEnabled(flag:boolean){this.store.setItem(PRIVATE_OPT+this.scope,flag?'yes':'no');if(flag)await this.sync();else this.report(OFF);}
  async resolve(c:StudyConflict,useServer:boolean){
    if(this.job)await this.job;
    await this.locked(async()=>{
      this.check();const meta=this.readMeta(),current=this.store.getItem(c.key);
      if(!this.view.conflicts.some(x=>x.key===c.key&&x.server.revision===c.server.revision)||current!==c.local)throw Error('Материал изменился, обновите сравнение.');
      if(!useServer&&current!==null&&isImmutableStudyKey(c.key))throw Error('Завершённое событие неизменяемо. Сохраните локальную версию отдельно.');
      const hash=await digest(c.server.value);this.check();if(this.store.getItem(c.key)!==current)throw Error('Материал изменился.');
      if(useServer){
        if(c.server.value===null)this.store.removeItem(c.key);else this.store.setItem(c.key,c.server.value);
      }
      meta.records[c.key]={r:c.server.revision,hash};this.persist(meta);
      if(useServer)window.dispatchEvent(new CustomEvent(PRIVATE_REMOTE,{detail:{scope:this.scope,keys:[c.key]}}));
    });
    await this.sync();
  }
  async erase(){
    if(this.job)await this.job;
    // Explicit bulk delete requires a current server clock. Concurrent writes force reconfirmation.
    await this.locked(async()=>{
      const signal=this.stopSignal.signal;let after=0;
      while(true){const p=await request('?userId='+this.userId+'&after='+after,signal);if(p.userId!==this.userId||!Array.isArray(p.rows)||p.more&&!p.rows.length)throw Error('Не удалось проверить журнал.');for(const r of p.rows){if(!isRow(r,this.scope)||r.revision<=after)throw Error('Некорректная ревизия.');after=r.revision;}if(!p.more)break;}
      const ack=await request('?userId='+this.userId+'&expected='+after,signal,'DELETE');
      if(ack.userId!==this.userId||!Number.isSafeInteger(ack.revision)||signal.aborted)throw Error('Удаление не подтверждено.');
      const keys=this.keys();this.store.setItem(PRIVATE_OPT+this.scope,'no');for(const key of keys)this.store.removeItem(key);
      this.store.removeItem(PRIVATE_META+this.scope);this.hashes.clear();this.report(OFF);
      if(keys.length)window.dispatchEvent(new CustomEvent(PRIVATE_REMOTE,{detail:{scope:this.scope,keys}}));
    });
  }
  close(){this.stopSignal.abort();if(this.timer)clearTimeout(this.timer);if(this.heartbeat)clearInterval(this.heartbeat);
    window.removeEventListener(PRIVATE_EDITED,this.edited);window.removeEventListener('storage',this.storage);
    window.removeEventListener('online',this.focus);window.removeEventListener('focus',this.focus);document.removeEventListener('visibilitychange',this.visibility);document.removeEventListener('change',this.edited);document.removeEventListener('input',this.edited);}
}
export function docLabel(key:string){try{
  if(key.startsWith(PRIVATE_PREFIX)){const [,kind,id]=JSON.parse(key.slice(PRIVATE_PREFIX.length));
    const label:Record<string,string>={notes:'Конспекты',flashcards:'Карточки',language:'Иностранный язык',attempt:'Попытка',plan:'Мой план',skill:'Навык','practice-event':'Упражнение',review:'Повторение','digital-progress':'Цифровые навыки','speaking-practice':'Разговорная практика'};return (label[kind]??'Материал')+' · '+String(id).slice(0,65);}
  if(key.startsWith('spriq_exam_v3:'))return 'Экзамен · '+String(JSON.parse(key.slice('spriq_exam_v3:'.length))[2]).slice(0,65);
  return key.includes('writing')?'Письменное задание':'Практика программирования';
}catch{return 'Учебный материал';}}
