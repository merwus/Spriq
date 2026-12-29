/**
 * Единый экспорт, импорт и полный сброс всех локальных данных Spriq (все ключи `spriq_*`).
 */

const PREFIX = 'spriq_';

export interface SpriqBackupPayload {
  app: 'Spriq';
  version: 2;
  exportedAt: string;
  entries: Record<string, string>;
}

export function buildFullBackup(): SpriqBackupPayload {
  const entries: Record<string, string> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(PREFIX)) {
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

export function downloadFullBackup(): void {
  const payload = buildFullBackup();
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

export function restoreFullBackup(rawJson: string): number {
  const parsed = JSON.parse(rawJson) as Partial<SpriqBackupPayload>;
  if (parsed.app !== 'Spriq' || !parsed.entries || typeof parsed.entries !== 'object') {
    throw new Error('Неверный формат файла резервной копии Spriq.');
  }
  let count = 0;
  for (const [k, v] of Object.entries(parsed.entries)) {
    if (k.startsWith(PREFIX) && typeof v === 'string') {
      window.localStorage.setItem(k, v);
      count += 1;
    }
  }
  return count;
}

export function clearAllSpriqStorage(): number {
  const keysToDelete: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(PREFIX)) keysToDelete.push(k);
  }
  for (const k of keysToDelete) {
    window.localStorage.removeItem(k);
  }
  return keysToDelete.length;
}
