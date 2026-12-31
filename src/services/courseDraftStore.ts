import type { CustomCourse } from '../data/customCoursesCatalog';

export type CourseDraftScope = 'guest' | `${number}`;
export const COURSE_DRAFT_PREFIX = 'spriq_course_draft_v2_';
export interface LocalCourseDraft {
  course: CustomCourse;
  baseRevision: number;
  localRevision: number;
  savedAt: string;
}

interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}
const scopePrefix = (scope: CourseDraftScope) => `${COURSE_DRAFT_PREFIX}${scope}_`;
const keyFor = (scope: CourseDraftScope, courseId: string) => scopePrefix(scope) + courseId;
function safeRead(raw: string | null): LocalCourseDraft | null {
  try {
    const value = JSON.parse(raw ?? 'null') as LocalCourseDraft | null;
    if (!value || !value.course || typeof value.course.id !== 'string' || typeof value.course.title !== 'string'
      || !Array.isArray(value.course.modules) || !value.course.modules.every(m => m && Array.isArray(m.steps))
      || !Number.isInteger(value.baseRevision) || value.baseRevision < 0
      || !Number.isInteger(value.localRevision) || value.localRevision < 1 || typeof value.savedAt !== 'string') return null;
    return value;
  } catch { return null; }
}

export function asPrivateDraft(course: CustomCourse): CustomCourse {
  return {...course, isUserCreated: true, status: 'draft', visibility: 'private'};
}

export class LocalDraftConflict extends Error {
  constructor() { super('Этот черновик изменился в другой вкладке. Сохраните свою копию отдельно или откройте свежую редакцию.'); }
}

export function readLocalDraft(scope: CourseDraftScope, id: string, storage: DraftStorage = window.localStorage): LocalCourseDraft | null {
  try { return safeRead(storage.getItem(keyFor(scope,id))); } catch { return null; }
}

export function listLocalDrafts(scope: CourseDraftScope, storage: DraftStorage = window.localStorage): LocalCourseDraft[] {
  try {
    const drafts: LocalCourseDraft[] = [];
    for (let i=0; i<storage.length; i++) {
      const key=storage.key(i);
      if (!key?.startsWith(scopePrefix(scope))) continue;
      const item=safeRead(storage.getItem(key));
      if (item && key===keyFor(scope,item.course.id)) drafts.push(item);
    }
    return drafts.sort((a,b)=>b.savedAt.localeCompare(a.savedAt));
  } catch { return []; }
}

/** Per-course compare-and-swap prevents a stale tab from overwriting or deleting newer local work. */
export function writeLocalDraft(scope: CourseDraftScope, course: CustomCourse, baseRevision: number, expectedLocalRevision: number, storage: DraftStorage = window.localStorage): LocalCourseDraft {
  const key=keyFor(scope,course.id);
  const existingRaw=storage.getItem(key);
  const current=safeRead(existingRaw);
  if (existingRaw && !current) throw new Error('В хранилище обнаружен нечитаемый черновик. Экспортируйте текущие данные перед восстановлением.');
  if ((current?.localRevision ?? 0)!==expectedLocalRevision) throw new LocalDraftConflict();
  const next={course:asPrivateDraft(course),baseRevision,localRevision:expectedLocalRevision+1,savedAt:new Date().toISOString()};
  storage.setItem(key,JSON.stringify(next));
  return next;
}

export function removeLocalDraft(scope: CourseDraftScope, id: string, expectedLocalRevision: number, storage: DraftStorage = window.localStorage): void {
  const key=keyFor(scope,id);
  const raw=storage.getItem(key);
  if (!raw) return;
  const current=safeRead(raw);
  if (!current || current.localRevision!==expectedLocalRevision) throw new LocalDraftConflict();
  storage.removeItem(key);
}
