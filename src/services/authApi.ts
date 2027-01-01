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

export function getAuthHeaders(): Record<string, string> {
  try {
    const token = window.sessionStorage.getItem(TOKEN_KEY);
    if (token) return { Authorization: `Bearer ${token}` };
  } catch {
    // Ignore storage errors
  }
  return {};
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const res = await fetch('/api/auth/me', {
      credentials: 'include',
      headers: getAuthHeaders(),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { authenticated: boolean; user: AuthUser | null };
    return data.authenticated ? data.user : null;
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
  if (!res.ok || !data.user) {
    throw new Error(data.detail ?? 'Не удалось зарегистрироваться. Запустите Python backend.');
  }
  if (data.token) {
    try {
      window.sessionStorage.setItem(TOKEN_KEY, data.token);
    } catch {
      // ignore
    }
  }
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
  if (!res.ok || !data.user) {
    throw new Error(data.detail ?? 'Не удалось войти. Проверьте данные или запуск Python backend.');
  }
  if (data.token) {
    try {
      window.sessionStorage.setItem(TOKEN_KEY, data.token);
    } catch {
      // ignore
    }
  }
  return data.user;
}

export async function logoutUser(): Promise<boolean> {
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: getAuthHeaders(), signal: AbortSignal.timeout(8000) });
    if (!response.ok && response.status !== 401) return false;
  } catch { return false; }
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
  if (!res.ok) throw new Error('Не удалось получить серверную копию.');
  const data = await res.json();
  if (data.userId !== userId) throw new Error('Сессия аккаунта изменилась.');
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
  if (!res.ok) throw new Error('Запись прогресса не подтверждена.');
  const data = await res.json();
  if (typeof data.updatedAt !== 'string') throw new Error('Неизвестная версия записи.');
  return data.updatedAt;
}
