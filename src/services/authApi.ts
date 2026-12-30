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

export async function logoutUser(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: getAuthHeaders(),
    });
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export async function updateServerProfile(
  username: string,
  avatarColor: string,
): Promise<AuthUser | null> {
  try {
    const res = await fetch('/api/auth/profile', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ username, avatarColor }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user: AuthUser };
    return data.user;
  } catch {
    return null;
  }
}

export async function fetchServerProgress(): Promise<Partial<AppDataState> | null> {
  try {
    const res = await fetch('/api/user/progress', {
      credentials: 'include',
      headers: getAuthHeaders(),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { progress: { state: Partial<AppDataState> } | null };
    return data.progress?.state ?? null;
  } catch {
    return null;
  }
}

export async function saveServerProgress(state: AppDataState): Promise<boolean> {
  try {
    const res = await fetch('/api/user/progress', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ state }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
