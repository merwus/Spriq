import { useEffect, useMemo, useRef, useState } from 'react';
import { getAllCustomCourses, type CustomCourse } from '../../data/customCoursesCatalog';
import { createCourseDraft, duplicateCourse, parseCourseImport, validateCourse } from '../../services/courseBuilder';
import { type AuthUser } from '../../services/authApi';
import { CourseApiError, fetchCourses, saveCourseDraft, publishCourse, withdrawCourse, deleteCourse, fetchCourseHistory, rollbackCourse } from '../../services/customCoursesApi';
import { asPrivateDraft, type CourseDraftScope, type LocalCourseDraft, listLocalDrafts, readLocalDraft, writeLocalDraft, removeLocalDraft, LocalDraftConflict } from '../../services/courseDraftStore';

export interface StudioRow { course: CustomCourse; source: 'local' | 'server' | 'legacy'; record?: LocalCourseDraft; server?: CustomCourse }
const norm=(s:string)=>s.trim().toLocaleLowerCase();
const msg=(error:unknown)=>error instanceof Error?error.message:'Операция не выполнена.';
const detail=(error:unknown)=>error instanceof CourseApiError && error.status===409
  ? 'Серверная версия изменилась. Ваша редакция сохранена локально; откройте серверную версию или создайте отдельную копию. Публикация не выполнена.'
  : error instanceof CourseApiError && error.status===0
    ? 'Сервер недоступен. Изменения остались в приватном локальном черновике.'
    : error instanceof CourseApiError && error.status===401
      ? 'Сессия истекла. Черновик остался локальным; для отправки войдите в аккаунт.'
      : msg(error);

export function useCourseStudio({authUser, username, onPublicChanged, onToast}: {
  authUser:AuthUser|null; username:string; onPublicChanged:()=>void; onToast:(text:string)=>void;
}) {
  const scope=(authUser ? String(authUser.id):'guest') as CourseDraftScope;
  const author=authUser?.username || username || 'Автор';
  const [local,setLocal]=useState(()=>listLocalDrafts(scope));
  const [mine,setMine]=useState<CustomCourse[]>([]);
  const [mineState,setMineState]=useState<'loading'|'ready'|'offline'>('loading');
  const [editing,setEditing]=useState<LocalCourseDraft|null>(null);
  const current=useRef<LocalCourseDraft|null>(null);
  const localProblemRef=useRef('');
  const [localProblem,setLocalProblem]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [visibility,setVisibility]=useState<'public'|'private'>('private');
  const [history,setHistory]=useState<Awaited<ReturnType<typeof fetchCourseHistory>>>([]);
  const [historyOpen,setHistoryOpen]=useState(false);
  const alive=useRef(true);
  const running=useRef(false);
  const version=useRef(0);

  const refreshLocal=()=>setLocal(listLocalDrafts(scope));
  function setCurrent(next:LocalCourseDraft|null) {current.current=next;setEditing(next);}
  function setProblem(text:string) {localProblemRef.current=text;setLocalProblem(text);}
  function commit(course:CustomCourse, baseRevision:number, expectedRevision:number):LocalCourseDraft|null {
    const draft=asPrivateDraft({...course,updatedAt:new Date().toISOString()});
    try {
      const result=writeLocalDraft(scope,draft,baseRevision,expectedRevision);
      setCurrent(result);setProblem('');refreshLocal();return result;
    } catch (error) {
      const issue=error instanceof LocalDraftConflict?error.message:'Не удалось записать черновик в память браузера. Не закрывайте страницу: скачайте JSON или создайте копию.';
      setProblem(issue);
      setCurrent({course:draft,baseRevision,localRevision:expectedRevision,savedAt:new Date().toISOString()});
      return null;
    }
  }

  async function refreshMine() {
    const seq=++version.current;
    if (!authUser) {setMine([]);setMineState('ready');return;}
    setMineState('loading');
    try {
      const data=await fetchCourses('mine');
      if (alive.current&&seq===version.current) {setMine(data);setMineState('ready');}
    } catch {
      if(alive.current&&seq===version.current)setMineState('offline');
    }
  }
  useEffect(()=>{
    alive.current=true;
    void refreshMine();
    const onStorage=(event:StorageEvent)=>{
      if(!event.key||event.key.startsWith('spriq_course_draft_v2_'))refreshLocal();
    };
    const protectUnsaved=(event:BeforeUnloadEvent)=>{if(localProblemRef.current){event.preventDefault();event.returnValue='';}};
    window.addEventListener('storage',onStorage);window.addEventListener('beforeunload',protectUnsaved);
    return()=>{alive.current=false;++version.current;window.removeEventListener('storage',onStorage);window.removeEventListener('beforeunload',protectUnsaved);};
    // The parent remounts this workspace on account changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[scope]);

  const rows=useMemo<StudioRow[]>(()=>{
    const combined=new Map<string,StudioRow>();
    for (const item of mine) combined.set(item.id,{course:item,source:'server',server:item});
    for (const record of local) {
      const remote=combined.get(record.course.id)?.server;
      combined.set(record.course.id,{course:record.course,source:'local',record,server:remote});
    }
    // Older versions stored user programs in a shared browser list. Never put them into the public catalog.
    // Preserve IDs and original content for migration, but show only records attributable to the current identity.
    for(const c of getAllCustomCourses()) {
      if(!c.isUserCreated||combined.has(c.id))continue;
      if(c.authorUserId != null ? c.authorUserId===authUser?.id : norm(c.author)===norm(author)) {
        combined.set(c.id,{course:c,source:'legacy'});
      }
    }
    return [...combined.values()].sort((a,b)=>String(b.course.updatedAt).localeCompare(String(a.course.updatedAt)));
  },[mine,local,authUser?.id,author]);

  function maySwitch() {
    if(running.current)return false;
    if(localProblemRef.current) {
      setNotice('У текущего черновика есть несохранённая копия. Скачайте JSON, создайте дубликат или исправьте локальную ошибку.');
      return false;
    }
    return true;
  }
  function beginNew(course?:CustomCourse) {
    if(!maySwitch())return false;
    const draft=course??createCourseDraft(author);
    setVisibility('private');setHistoryOpen(false);setHistory([]);setNotice('');
    commit({...draft,author,authorUserId:authUser?.id,revision:0,hasPublishedVersion:false,publishedRevision:null,publishedAt:null,publishedVisibility:null},0,0);
    return true;
  }
  function openRow(row:StudioRow) {
    if(!maySwitch())return false;
    const saved=readLocalDraft(scope,row.course.id);
    setVisibility(row.server?.publishedVisibility==='public'||(row.server?.status==='published'&&row.server.visibility==='public')?'public':'private');
    setHistoryOpen(false);setHistory([]);setNotice('');
    if(saved){setCurrent(saved);setProblem('');return true;}
    const revision=row.server?.revision??0;
    commit({...row.course,author,authorUserId:authUser?.id},revision,0);
    return true;
  }
  function changeCourse(next:CustomCourse) {
    const active=current.current;
    if(!active||running.current||next.id!==active.course.id)return;
    commit({...next,id:active.course.id,author,authorUserId:authUser?.id},active.baseRevision,active.localRevision);
    setNotice('');
  }
  function closeEditor(){if(!maySwitch())return false;setCurrent(null);setHistoryOpen(false);setNotice('');return true;}

  function rememberServer(saved:CustomCourse,previous:LocalCourseDraft) {
    ++version.current;setMineState('ready');
    setMine(items=>[saved,...items.filter(x=>x.id!==saved.id)]);
    return commit(saved,saved.revision??previous.baseRevision,previous.localRevision);
  }
  async function saveWorking() {
    const snapshot=current.current;
    if(!snapshot||running.current)return false;
    // Local CAS is mandatory. A stale tab must not send a different draft unexpectedly.
    const committed=commit(snapshot.course,snapshot.baseRevision,snapshot.localRevision);
    if(!committed){setNotice('Сначала сохраните свою локальную редакцию.');return false;}
    if(!authUser){setNotice('Черновик сохранён только в этом браузере. Войдите в аккаунт, чтобы создать серверную версию.');onToast('Черновик сохранён локально');return true;}
    running.current=true;setBusy(true);setNotice('');
    try {
      const saved=await saveCourseDraft(committed.course,committed.baseRevision);
      if(!alive.current)return false;
      rememberServer(saved,committed);
      setNotice('Приватный черновик сохранён на сервере. Опубликованная версия не изменена.');
      onToast('Черновик сохранён');return true;
    }catch(error){if(alive.current)setNotice(detail(error));return false;}
    finally{running.current=false;if(alive.current)setBusy(false);}
  }
  async function publishWorking() {
    const snapshot=current.current;
    if(!snapshot||running.current)return false;
    if(!authUser){setNotice('Войдите в аккаунт для публикации. Черновик остаётся в этом браузере.');return false;}
    const errors=validateCourse(snapshot.course).filter(x=>x.severity==='error');
    if(errors.length){setNotice(`Исправьте ${errors.length} ошибок подготовки к публикации.`);return false;}
    if(!window.confirm(visibility==='public'?'Опубликовать эту редакцию в открытом каталоге? Она станет видна другим пользователям.':'Опубликовать приватную редакцию, доступную только вам?'))return false;
    const committed=commit(snapshot.course,snapshot.baseRevision,snapshot.localRevision);
    if(!committed){setNotice('Публикация отменена: локальная копия не сохранена.');return false;}
    running.current=true;setBusy(true);setNotice('');
    let stored=false;
    try {
      const working=await saveCourseDraft(committed.course,committed.baseRevision);
      if(!alive.current)return false;
      stored=true;
      const afterSave=rememberServer(working,committed);
      // If another local tab has changed the journal during save, retain both versions; do not publish a stale draft.
      if(!afterSave){setNotice('Серверный черновик сохранён, но локальная редакция изменилась. Публикация не выполнена.');return false;}
      const published=await publishCourse(working.id,working.revision??0,visibility);
      if(!alive.current)return false;
      rememberServer(published,afterSave);
      setNotice(visibility==='public'?'Опубликовано в каталоге. Версия подтверждена сервером.':'Приватная версия опубликована. Она доступна только владельцу.');
      onToast('Публикация подтверждена');onPublicChanged();return true;
    }catch(error){
      if(alive.current)setNotice((stored?'Приватный черновик сохранён, но публикация не подтверждена. ':'')+detail(error));
      return false;
    } finally { running.current=false;if(alive.current)setBusy(false); }
  }
  async function withdrawWorking() {
    const snapshot=current.current;if(!snapshot||running.current||!authUser||!snapshot.baseRevision)return;
    if(!window.confirm('Снять опубликованную версию с публикации? Черновик и история сохранятся.'))return;
    running.current=true;setBusy(true);setNotice('');
    try {
      const saved=await withdrawCourse(snapshot.course.id,snapshot.baseRevision);
      if(!alive.current)return;
      ++version.current;setMineState('ready');setMine(items=>[saved,...items.filter(x=>x.id!==saved.id)]);
      // Retain unsynced material, advance only its base revision after confirmed withdrawal.
      commit({...snapshot.course,hasPublishedVersion:false,publishedRevision:null,publishedAt:null,publishedVisibility:null},saved.revision??snapshot.baseRevision,snapshot.localRevision);
      setNotice('Публикация снята. Ваш черновик сохранён.');onPublicChanged();onToast('Публикация снята');
    }catch(error){if(alive.current)setNotice(detail(error));}
    finally{running.current=false;if(alive.current)setBusy(false);}
  }
  async function openHistory() {
    const snapshot=current.current;
    if(!snapshot||!authUser||!snapshot.baseRevision||running.current)return;
    setHistoryOpen(true);setNotice('');
    try{const items=await fetchCourseHistory(snapshot.course.id);if(alive.current&&current.current?.course.id===snapshot.course.id)setHistory(items);}
    catch(error){if(alive.current)setNotice(detail(error));}
  }
  async function restoreVersion(targetRevision:number) {
    const snapshot=current.current;
    if(!snapshot||!authUser||running.current||!snapshot.baseRevision)return;
    if(!window.confirm('Восстановить эту серверную редакцию как черновик? Текущая локальная редакция будет заменена. При необходимости скачайте JSON до восстановления.'))return;
    running.current=true;setBusy(true);setNotice('');
    try{
      const restored=await rollbackCourse(snapshot.course.id,snapshot.baseRevision,targetRevision);
      if(!alive.current)return;
      rememberServer(restored,snapshot);
      setNotice('Редакция восстановлена как приватный черновик. Публичная версия не изменилась.');
      setHistory(await fetchCourseHistory(restored.id));onPublicChanged();
    }catch(error){if(alive.current)setNotice(detail(error));}
    finally{running.current=false;if(alive.current)setBusy(false);}
  }
  async function reloadRemote() {
    const snapshot=current.current;
    if(!snapshot||!authUser||running.current)return;
    if(!window.confirm('Заменить текущий локальный черновик серверной редакцией? Скачайте JSON, если требуется сохранить обе.'))return;
    running.current=true;setBusy(true);
    try{
      const latest=await fetchCourses('mine');
      if(!alive.current)return;
      const remote=latest.find(c=>c.id===snapshot.course.id);
      if(!remote){setNotice('Серверная редакция не найдена. Локальная копия сохранена.');return;}
      setMine(latest);const actual=readLocalDraft(scope,snapshot.course.id);
      commit(remote,remote.revision??0,actual?.localRevision??0);
      setNotice('Открыта серверная редакция.');
    }catch(error){if(alive.current)setNotice(detail(error));}
    finally{running.current=false;if(alive.current)setBusy(false);}
  }
  function reloadLocal() {
    const snapshot=current.current;if(!snapshot||running.current)return false;
    const newest=readLocalDraft(scope,snapshot.course.id);
    if(!newest){setNotice('Новая локальная редакция не найдена. Текущая копия не удалена.');return false;}
    if(!window.confirm('Открыть последнюю локальную редакцию вместо несохранённой копии? При необходимости сначала скачайте JSON.'))return false;
    setCurrent(newest);setProblem('');setNotice('Открыта последняя локальная редакция.');return true;
  }
  function duplicateActive(course?:CustomCourse) {
    const source=course??current.current?.course;
    if(!source||running.current)return false;
    const draft=duplicateCourse(source,author);
    const previous=current.current;
    const previousError=localProblemRef.current;
    const result=commit({...draft,authorUserId:authUser?.id,revision:0,publishedRevision:null,publishedAt:null,publishedVisibility:null,hasPublishedVersion:false},0,0);
    if(!result&&previous&&previousError){setCurrent(previous);setProblem(previousError);return false;}
    setVisibility('private');setHistoryOpen(false);setNotice('Копия создана как отдельный приватный черновик.');return true;
  }
  async function deleteRow(row:StudioRow) {
    if(running.current||!maySwitch())return;
    if(row.source==='legacy'){setNotice('Старая локальная копия сохранена для миграции. Сначала создайте рабочий черновик.');return;}
    const record=readLocalDraft(scope,row.course.id);
    const server=row.server??(row.source==='server'?row.course:undefined);
    const serverDeletion=Boolean(server||(record?.baseRevision??0)>0);
    if(!window.confirm(serverDeletion?'Удалить курс, его публикацию и серверные версии? Это действие нельзя отменить.':'Удалить локальный черновик?'))return;
    running.current=true;setBusy(true);
    try{
      const rev=server?.revision??record?.baseRevision??0;
      if(rev>0){if(!authUser)throw new Error('Войдите в аккаунт, чтобы удалить серверную версию.');await deleteCourse(row.course.id,rev);onPublicChanged();}
      if(!alive.current)return;
      if(record)removeLocalDraft(scope,row.course.id,record.localRevision);
      ++version.current;setMine(all=>all.filter(c=>c.id!==row.course.id));refreshLocal();
      if(current.current?.course.id===row.course.id)setCurrent(null);
      setNotice('Удаление подтверждено.');
    }catch(error){if(alive.current)setNotice(detail(error));}
    finally{running.current=false;if(alive.current)setBusy(false);}
  }
  function importText(raw:string) {
    if(!maySwitch())return false;
    const saved:LocalCourseDraft[]=[];
    try{
      const imported=parseCourseImport(raw,author);
      if(!imported.length)throw new Error('В файле нет программ.');
      for(const course of imported) {
        saved.push(writeLocalDraft(scope,{...course,authorUserId:authUser?.id,revision:0,publishedRevision:null,publishedAt:null,publishedVisibility:null,hasPublishedVersion:false},0,0));
      }
      refreshLocal();setCurrent(saved[0]);setProblem('');setVisibility('private');setNotice(`Импортировано: ${saved.length}. Все программы сохранены как приватные черновики с новыми идентификаторами.`);
      setHistoryOpen(false);onToast('Импортировано в черновики');return true;
    }catch(error){refreshLocal();if(saved.length){setCurrent(saved[0]);setNotice(`Сохранено ${saved.length} черновиков. Остальные не записаны: `+msg(error));return true;}setNotice(msg(error));return false;}
  }
  function importGuest() {
    if(!authUser||!maySwitch())return false;
    const guest=listLocalDrafts('guest');
    if(!guest.length)return false;
    if(!window.confirm(`Создать в аккаунте приватные копии гостевых черновиков (${guest.length})? Гостевые оригиналы не изменятся.`))return false;
    try{const items=guest.map(g=>writeLocalDraft(scope,{...duplicateCourse(g.course,author),authorUserId:authUser.id,revision:0},0,0));refreshLocal();setCurrent(items[0]);setNotice('Гостевые черновики скопированы.');return true;}
    catch(error){refreshLocal();setNotice(msg(error));return false;}
  }

  const serverWorking=editing?mine.find(c=>c.id===editing.course.id):undefined;
  const issues=useMemo(()=>editing?validateCourse(editing.course):[],[editing]);
  return {scope,author,rows,editing,serverWorking,mineState,refreshMine,localProblem,notice,busy,visibility,setVisibility,history,historyOpen,issues,
    beginNew,openRow,changeCourse,closeEditor,saveWorking,publishWorking,withdrawWorking,openHistory,restoreVersion,reloadRemote,reloadLocal,duplicateActive,deleteRow,importText,importGuest,
    guestCount:authUser?listLocalDrafts('guest').length:0};
}
export type CourseStudioController=ReturnType<typeof useCourseStudio>;
