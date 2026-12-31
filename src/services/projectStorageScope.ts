/** Scope is local browser storage, not a server authorization boundary. */
export interface ProjectScope {
  learnerScope: string;
  projectId: string;
}

export const LEGACY_SELECTION_KEY = 'spriq_selected_pet_project_v1';
export const GUEST_SCOPE = 'guest';
export function defaultProjectId(langId: string): string {
  return `default:${langId}`;
}

export function validProjectId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9:_-]{0,159}$/.test(id);
}

export function validateLearnerScope(scope = GUEST_SCOPE): string {
  if (scope !== GUEST_SCOPE && !/^account:[A-Za-z0-9_-]{1,128}$/.test(scope)) {
    throw new Error('Некорректная область хранения проекта.');
  }
  return scope;
}

export function storageKey(prefix: string, scope?: string): string {
  return `${prefix}:${encodeURIComponent(validateLearnerScope(scope))}`;
}

export function normalizeProjectScope(langId: string, scope?: ProjectScope): ProjectScope {
  const resolved = scope ?? { learnerScope: GUEST_SCOPE, projectId: legacyProjectId(langId) };
  validateLearnerScope(resolved.learnerScope);
  if (!validProjectId(resolved.projectId)) throw new Error('Некорректный идентификатор проекта.');
  return resolved;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Strict writes never interpret damaged or blocked storage as an empty map. Safe reads may degrade to empty. */
export function readProjectRecord(key: string, strict = false): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) throw new Error('Ожидался объект.');
    return value;
  } catch (error) {
    if (strict) throw new Error('Не удалось прочитать локальное хранилище проекта. Не очищайте данные; сначала сделайте резервную копию.', { cause: error });
    return null;
  }
}

export function writeProjectRecord(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    throw new Error('Не удалось сохранить проект: хранилище заполнено или доступ запрещён. Изменения не сохранены; сначала экспортируйте резервную копию.', { cause: error });
  }
}

/** v1 is read-only. Its frozen selection is the only evidence of which goal owned the old files. */
export function legacyProjectId(langId: string): string {
  const id = readProjectRecord(LEGACY_SELECTION_KEY)?.[langId];
  return validProjectId(id) ? id : defaultProjectId(langId);
}

export function newProjectEntityId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.();
  if (random) return `${prefix}_${random.replace(/-/g, '')}`;
  if (globalThis.crypto?.getRandomValues) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    return `${prefix}_${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}`;
  }
  throw new Error('Безопасная генерация идентификаторов недоступна в этом браузере.');
}
