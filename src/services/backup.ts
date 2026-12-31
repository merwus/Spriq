/**
 * Единый экспорт, импорт и полный сброс всех локальных данных Spriq (все ключи `spriq_*`).
 */

import { ACCOUNT_CACHE_PREFIX, accountCacheKey } from './progressSync.ts';
const PREFIX = 'spriq_';
function inScope(key: string, id?: number) {
  return key.startsWith(PREFIX) && (!key.startsWith(ACCOUNT_CACHE_PREFIX) || (id !== undefined && key === accountCacheKey(id)));
}

export interface SpriqBackupPayload {
  app: 'Spriq';
  version: 2;
  exportedAt: string;
  entries: Record<string, string>;
}

export function buildFullBackup(id?: number): SpriqBackupPayload {
  const entries: Record<string, string> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && inScope(k, id)) {
      const val = window.localStorage.getItem(k);
      if (val !== null) entries[k] = val;
    }
  }
  return {
    app: 'Spriq',
    version: 2,
    exportedAt: new Date().toISOString(),
    entries,
  };
}

export function downloadFullBackup(id?: number): void {
  const payload = buildFullBackup(id);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `spriq-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function restoreFullBackup(rawJson: string, id?: number): number {
  const parsed = JSON.parse(rawJson) as Partial<SpriqBackupPayload>;
  if (!parsed || parsed.app !== 'Spriq' || (parsed.version !== undefined && parsed.version !== 2) || !parsed.entries || typeof parsed.entries !== 'object' || Array.isArray(parsed.entries)) {
    throw new Error('Неверный формат файла резервной копии Spriq.');
  }
  const changes: Array<[string, string, string | null]> = [];
  for (const [k, v] of Object.entries(parsed.entries)) {
    if (!inScope(k, id)) continue;
    if (typeof v !== 'string') throw new Error('В копии есть некорректная запись.');
    let next = v;
    if (k.startsWith(ACCOUNT_CACHE_PREFIX)) {
      const draft = JSON.parse(v);
      if (!draft?.state || typeof draft.state !== 'object' || Array.isArray(draft.state)) throw new Error('В копии повреждена статистика аккаунта.');
      next = JSON.stringify({ ...draft, dirty: true });
    }
    changes.push([k, next, window.localStorage.getItem(k)]);
  }
  if (!changes.length) throw new Error('Нет подходящих записей Spriq для восстановления.');
  let count = 0;
  try {
    for (const [k, value] of changes) { window.localStorage.setItem(k, value); count++; }
  } catch {
    // Restore in reverse order: a partial import must not mix two versions of the user's data.
    for (const [k, , old] of changes.slice(0, count).reverse()) {
      if (old === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, old);
    }
    throw new Error('Импорт отменён: браузер не смог сохранить все записи. Проверьте свободное место.');
  }
  return count;
}

export function clearAllSpriqStorage(id?: number): number {
  const keysToDelete: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && inScope(k, id)) keysToDelete.push(k);
  }
  for (const k of keysToDelete) {
    window.localStorage.removeItem(k);
  }
  return keysToDelete.length;
}
