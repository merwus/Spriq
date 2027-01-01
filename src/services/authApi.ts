import type { AppDataState } from '../types';

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  role: string;
  isPro: boolean;
  avatarColor: string;
  createdAt: string;
  lastLoginAt?: string | null;
}

const TOKEN_KEY = 'spriq_auth_token_hint_v1';
const TAB_LOCK_KEY='spriq_auth_tab_conflicted_v1';
const ACCOUNT_HINT_KEY='spriq_auth_account_hint_v1';
export const AUTH_SESSION_CONFLICT_EVENT='spriq:auth-session-conflict';
const SESSION_CONFLICT_MESSAGE='Сессия аккаунта изменилась в другой вкладке. Войдите в аккаунт снова.';
let lockedInMemory=false;
let confirmedAccount:number|null=null;
const validAccount=(id:unknown):id is number=>typeof id==='number'&&Number.isSafeInteger(id)&&id>0;
function expectedAccount():number|null{
  if(confirmedAccount!==null)return confirmedAccount;
  try{const id=Number(window.sessionStorage.getItem(ACCOUNT_HINT_KEY));return validAccount(id)?id:null;}catch{return null;}
}
function bindAccount(id:number|null){confirmedAccount=id;try{if(id===null)window.sessionStorage.removeItem(ACCOUNT_HINT_KEY);else window.sessionStorage.setItem(ACCOUNT_HINT_KEY,String(id));}catch{/* in-memory binding still isolates cookie-only tabs */}}
export class AuthSessionConflictError extends Error {constructor(){super(SESSION_CONFLICT_MESSAGE);this.name='AuthSessionConflictError';}}
export function isAuthSessionLocked(){try{return lockedInMemory||window.sessionStorage.getItem(TAB_LOCK_KEY)==='1';}catch{return lockedInMemory;}}
function emitSessionConflict(){if(typeof window!=='undefined')window.dispatchEvent(new Event(AUTH_SESSION_CONFLICT_EVENT));}
function lockTab(){
  const alreadyLocked=isAuthSessionLocked();lockedInMemory=true;bindAccount(null);
  try{window.sessionStorage.removeItem(TOKEN_KEY);window.sessionStorage.setItem(TAB_LOCK_KEY,'1');}catch{/* memory lock still prevents using current shared cookie */}
  if(!alreadyLocked)emitSessionConflict();
}
function establishExplicitAuth(token:unknown,id:number){
  lockedInMemory=false;bindAccount(id);
  try{window.sessionStorage.removeItem(TAB_LOCK_KEY);if(typeof token==='string'&&token)window.sessionStorage.setItem(TOKEN_KEY,token);else window.sessionStorage.removeItem(TOKEN_KEY);}catch{/* explicit successful login allows its cookie */}
}
/** An auth collision is not a version conflict, username collision or network error. */
export async function observeAuthSessionResponse(response:Response):Promise<void>{
  if(response.status!==409)return;
  const payload:unknown=await response.clone().json().catch(()=>null);
  const detail=payload&&typeof payload==='object'&&'detail' in payload?payload.detail:null;
  if(detail===SESSION_CONFLICT_MESSAGE||(detail&&typeof detail==='object'&&'code' in detail&&detail.code==='auth_session_conflict')){
    lockTab();throw new AuthSessionConflictError();
  }
}


export function getAuthHeaders(): Record<string, string> {
  // A locked tab must not silently adopt another tab's current auth cookie.
  // The non-secret sentinel can never authorize a request; it forces the
  // server's Cookie/Bearer collision guard to reject private actions.
  if(isAuthSessionLocked())return {Authorization:'Bearer spriq-tab-reauth-required'};
  const headers:Record<string,string>={};
  const account=expectedAccount();if(account!==null)headers['X-SPRIQ-Account']=String(account);
  try{const token=window.sessionStorage.getItem(TOKEN_KEY);if(token)headers.Authorization=`Bearer ${token}`;}catch{/* expected account still protects when storage is disabled */}
  return headers;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if(isAuthSessionLocked()){emitSessionConflict();return null;}
  try {
    const res = await fetch('/api/auth/me', {
      credentials: 'include',
      headers: getAuthHeaders(), signal:AbortSignal.timeout(8000),
    });
    await observeAuthSessionResponse(res);
    if (!res.ok) return null;
    const data = (await res.json()) as { authenticated: boolean; user: AuthUser | null };
    if(data.authenticated&&data.user&&validAccount(data.user.id)){
      const previous=expectedAccount();if(previous!==null&&previous!==data.user.id){lockTab();return null;}
      bindAccount(data.user.id);return data.user;
    }
    bindAccount(null);try{window.sessionStorage.removeItem(TOKEN_KEY);}catch{/* stale token is never adopted */}return null;
  } catch {
    return null;
  }
}

export async function registerUser(
  username: string,
  email: string,
  password: string,
  avatarColor: string,
): Promise<AuthUser> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password, avatarColor }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    user?: AuthUser;
    token?: string;
    detail?: string;
  };
  if (!res.ok || !data.user || !validAccount(data.user.id)) {
    throw new Error(data.detail ?? 'Не удалось зарегистрироваться. Запустите Python backend.');
  }
  establishExplicitAuth(data.token,data.user.id);
  return data.user;
}

export async function loginUser(identifier: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    user?: AuthUser;
    token?: string;
    detail?: string;
  };
  if (!res.ok || !data.user || !validAccount(data.user.id)) {
    throw new Error(data.detail ?? 'Не удалось войти. Проверьте данные или запуск Python backend.');
  }
  establishExplicitAuth(data.token,data.user.id);
  return data.user;
}

export async function logoutUser(): Promise<boolean> {
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: getAuthHeaders(), signal: AbortSignal.timeout(8000) });
    await observeAuthSessionResponse(response);
    if (!response.ok && response.status !== 401) return false;
  } catch { return false; }
  bindAccount(null);
  try { window.sessionStorage.removeItem(TOKEN_KEY); } catch { /* cookies may still work */ }
  return true;
}

export async function updateServerProfile(changes:{username?:string;avatarColor?:string},userId:number):Promise<AuthUser> {
  let res:Response;
  try {
    res=await fetch('/api/auth/profile',{
      method:'PUT',credentials:'include',headers:{'Content-Type':'application/json',...getAuthHeaders()},
      body:JSON.stringify(changes),signal:AbortSignal.timeout(8000),
    });
  }catch{throw Error('Нет подтверждения от сервера. Проверьте соединение и повторите.');}
  await observeAuthSessionResponse(res);
  if(!res.ok){
    if(res.status===409)throw Error('Это имя уже занято. Выберите другое.');
    if(res.status===401)throw Error('Сессия истекла. Войдите в аккаунт ещё раз.');
    if(res.status===422||res.status===400)throw Error('Сервер отклонил изменения. Проверьте имя и цвет.');
    throw Error('Не удалось сохранить профиль. Попробуйте ещё раз.');
  }
  const user=(await res.json().catch(()=>({}))).user;
  if(user?.id!==userId||typeof user.username!=='string'||typeof user.avatarColor!=='string')throw Error('Сервер не подтвердил изменения этого профиля.');
  return user;
}

export interface RemoteProgress { state: Partial<AppDataState> | null; revision: string | null }

export async function fetchServerProgress(userId: number, signal: AbortSignal): Promise<RemoteProgress> {
  const res = await fetch('/api/user/progress', {
    credentials: 'include', headers: getAuthHeaders(), cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  await observeAuthSessionResponse(res);
  if (!res.ok) throw new Error('Не удалось получить серверную копию.');
  const data = await res.json();
  if (data.userId !== userId){lockTab();throw new AuthSessionConflictError();}
  if (data.progress === null) return { state: null, revision: null };
  if (!data.progress?.state || typeof data.progress.state !== 'object' || Array.isArray(data.progress.state) || typeof data.progress.updatedAt !== 'string')
    throw new Error('Некорректная серверная копия.');
  return { state: data.progress.state, revision: data.progress.updatedAt };
}

export async function saveServerProgress(userId: number, state: AppDataState, expectedUpdatedAt: string | null, signal: AbortSignal): Promise<string> {
  const res = await fetch('/api/user/progress', {
    method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ userId, state, expectedUpdatedAt }), signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  await observeAuthSessionResponse(res);
  if (!res.ok) throw new Error('Запись прогресса не подтверждена.');
  const data = await res.json();
  if (typeof data.updatedAt !== 'string') throw new Error('Неизвестная версия записи.');
  return data.updatedAt;
}
