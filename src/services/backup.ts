import {PRIVATE_PREFIX, PRIVATE_META, legacyOnlyKey, scopeForKey} from './privateStudyKey.ts';
/**
 * Единый экспорт, импорт и полный сброс всех локальных данных Spriq (все ключи `spriq_*`).
 */

import { ACCOUNT_CACHE_PREFIX, accountCacheKey } from './progressSync.ts';
import { readRun } from '../components/exams/examAttempt.ts';
import { validateProjectBackupValue } from './projectBackupValidation.ts';
import { PROJECT_ROUTE_STORE_PREFIX } from './projectRouteStore.ts';
import { CODE_DIAGNOSTIC_PREFIX, diagnosticKeyParts, validateDiagnosticBackup } from './programmingDiagnosticStore.ts';
import { LANGUAGE_WRITING_DRAFT_LIMIT, LANGUAGE_WRITING_DRAFT_PREFIX } from './languageWritingDraft.ts';
const PREFIX = 'spriq_';
const COURSE_DRAFT_PREFIX = 'spriq_course_draft_v2_';
const EXAM_LEARNER_PREFIX = 'spriq_exam_v3:';
const LEGACY_EXAM_KEYS = new Set(['spriq_authored_exam_attempts_v2','spriq_exam_topic_nav_v1_ege','spriq_exam_topic_nav_v1_oge','spriq_exam_nav_v1']);
const LEARNER_PREFIXES = ['spriq_course_assignment_draft_v1:', 'spriq_course_assessment_draft_v1:', LANGUAGE_WRITING_DRAFT_PREFIX, EXAM_LEARNER_PREFIX];
const LEGACY_PROGRAMMING_KEYS = new Set([
  'spriq_saved_project_files_v1', 'spriq_custom_pet_projects_v1', 'spriq_selected_pet_project_v1',
  'spriq_code_nav_v1', 'spriq_lang_addons_v1', 'spriq_code_srs_v1', 'spriq_last_compile_v2',
]);
const PROGRAMMING_MAP_PREFIXES = [
  'spriq_saved_project_files_v2:', 'spriq_custom_pet_projects_v2:', 'spriq_selected_pet_project_v2:',
  'spriq_code_nav_v2:', 'spriq_lang_addons_v2:', 'spriq_code_srs_v2:',
  PROJECT_ROUTE_STORE_PREFIX + ':',
];
const PROGRAMMING_DRAFT_PREFIXES = ['spriq_code_draft_v2:', 'spriq_code_mode_v2:'];
const PROJECT_BUILD_PREFIX = 'spriq_last_compile_v3:';
const ROUTE_BUILD_PREFIX = 'spriq_route_product_build_v1:';
const DEVICE_MOTION_KEY = 'spriq_motion_preference_v1';
const isDerivedBuild = (key: string) => key === 'spriq_last_compile_v2' || key.startsWith(PROJECT_BUILD_PREFIX) || key.startsWith(ROUTE_BUILD_PREFIX);
function programmingScope(key: string, id?: number): boolean | null {
  const scope = id === undefined ? 'guest' : 'account:' + id;
  const encoded = encodeURIComponent(scope);
  if (LEGACY_PROGRAMMING_KEYS.has(key)) return id === undefined;
  if(key.startsWith(CODE_DIAGNOSTIC_PREFIX))return diagnosticKeyParts(key)?.scope===scope;
  const mapPrefix = PROGRAMMING_MAP_PREFIXES.find(prefix => key.startsWith(prefix));
  if (mapPrefix) return key === mapPrefix + encoded;
  const draftPrefix = PROGRAMMING_DRAFT_PREFIXES.find(prefix => key.startsWith(prefix));
  if (draftPrefix) {
    const expected = draftPrefix + encoded + ':';
    return key.startsWith(expected) && key.length > expected.length && key.length <= 640;
  }
  const buildPrefix = [PROJECT_BUILD_PREFIX, ROUTE_BUILD_PREFIX].find(prefix => key.startsWith(prefix));
  if (buildPrefix) {
    try {
      const parts: unknown = JSON.parse(key.slice(buildPrefix.length));
      return Array.isArray(parts) && parts.length === 3 && parts.every(p => typeof p === 'string') && parts[0] === scope;
    } catch { return false; }
  }
  return null;
}
// Interview answers, case details and vacancy-derived labels are device-only.
// Never attribute the old unscoped history to whoever happens to be logged in.
function interviewScope(key: string, id: number | undefined, resetting: boolean): boolean | null {
  const scope=encodeURIComponent(id===undefined?'guest':'account:'+id);
  if(key.startsWith('spriq.interview.')) {
    const prefix='spriq.interview.session.v1:'+scope+':';
    return resetting && key.startsWith(prefix) && key.length>prefix.length;
  }
  if(!key.startsWith('spriq_interview_'))return null;
  if(['spriq_interview_setup_v2:','spriq_interview_roadmap_v1:','spriq_interview_roadmap_v2:'].some(p=>key===p+scope))return true;
  return resetting && ['spriq_interview_active_v2:','spriq_interview_history_v2:'].some(p=>key===p+scope);
}
function inScope(key: string, id?: number, resetting=false) {
  const interview=interviewScope(key,id,resetting);if(interview!==null)return interview;
  // Accessibility choice belongs to the device, not a restored learner account.
  if (!key.startsWith(PREFIX) || key === DEVICE_MOTION_KEY) return false;
  if (key.startsWith(PRIVATE_META)||key.startsWith('spriq_private_sync_')) return false;
  if (key.startsWith(PRIVATE_PREFIX)) return scopeForKey(key)===(id===undefined?'guest':'account:'+id);
  if (legacyOnlyKey(key)||key==='spriq_app_state_v1') return id===undefined;
  // The legacy author list may contain documents from multiple identities.
  // Never transfer or erase the entire list as one learner's backup/reset.
  if(key==='spriq_custom_courses_v1')return false;
  if(['spriq_custom_enrolled_v1','spriq_custom_favorites_v1','spriq_custom_steps_done_v1',
      'spriq_spriki_learning_v1','spriq_spriki_section_v1'].includes(key))return id===undefined;
  const personalList=['spriq_custom_enrolled_v2:','spriq_custom_favorites_v2:','spriq_spriki_section_v2:'].find(p=>key.startsWith(p));
  if(personalList)return key===personalList+encodeURIComponent(id===undefined?'guest':'account:'+id);
  const gameKey=['spriq_chess_state_v1','spriq_battleship_state_v1','spriq_games_active_v1'].find(k=>key===k||key.startsWith(k+':'));
  if(gameKey)return resetting&&(id===undefined?key===gameKey:key===gameKey+':'+encodeURIComponent('account:'+id));

  if (LEGACY_EXAM_KEYS.has(key)) return id === undefined;
  if (key.startsWith(EXAM_LEARNER_PREFIX)) {
    try { const parts: unknown = JSON.parse(key.slice(EXAM_LEARNER_PREFIX.length)); return Array.isArray(parts) && parts.length === 3 && parts[0] === (id === undefined ? 'guest' : 'account:'+id) && ['ege','oge'].includes(parts[1]) && typeof parts[2] === 'string' && parts[2].length <= 180 && (/^(nav|topics)$/.test(parts[2]) || /^(mock|practice):[a-z0-9_]+$/.test(parts[2])); }
    catch { return false; }
  }
  // Last-course labels and personal notes can contain private draft names/text.
  // Never attribute records from the old unscoped store to a particular account.
  if(key==='spriq_last_learning_spot_v1'||key==='spriq_course_comments_v1')return false;
  const personalPrefix=['spriq_last_learning_spot_v2_','spriq_course_notes_v2_'].find(prefix=>key.startsWith(prefix));
  if(personalPrefix)return key===personalPrefix+(id===undefined?'guest':'account:'+id);
  const codeScope = programmingScope(key, id); if (codeScope !== null) return codeScope;
  if (key.startsWith(ACCOUNT_CACHE_PREFIX)) return id !== undefined && key === accountCacheKey(id);
  if (key.startsWith(COURSE_DRAFT_PREFIX)) return key.startsWith(`${COURSE_DRAFT_PREFIX}${id === undefined ? 'guest' : id}_`);
  const learnerPrefix = LEARNER_PREFIXES.find(prefix => key.startsWith(prefix));
  if (learnerPrefix) {
    try { const parts: unknown = JSON.parse(key.slice(learnerPrefix.length)); return Array.isArray(parts) && parts.length === 3 && parts.every(p => typeof p === 'string') && parts[0] === (id === undefined ? 'guest' : `account:${id}`); }
    catch { return false; }
  }
  return true;
}

function validExamBackup(key:string,raw:string):boolean {
  if(raw.length>4_800_000)return false;
  try {
    const [, ,slot]=JSON.parse(key.slice(EXAM_LEARNER_PREFIX.length)) as [string,string,string];
    if(slot.startsWith('mock:'))return readRun(raw)!==null;
    const value:unknown=JSON.parse(raw);
    if(!value||typeof value!=='object'||Array.isArray(value))return false;
    const record=value as Record<string,unknown>;
    if(slot==='nav'){
      return (record.subjectId===null||typeof record.subjectId==='string'&&record.subjectId.length<=80)&&
        typeof record.mode==='string'&&['topics','variants','number','criteria'].includes(record.mode)&&
        (record.topicId===null||typeof record.topicId==='string'&&record.topicId.length<=120)&&
        typeof record.number==='number'&&Number.isInteger(record.number)&&record.number>=1&&record.number<=100&&
        typeof record.selected==='number'&&Number.isInteger(record.selected)&&record.selected>=1&&record.selected<=150&&typeof record.opened==='boolean';
    }
    const rows=Object.entries(record);
    if(rows.length>1500)return false;
    return rows.every(([id,row])=>{
      if(!row||typeof row!=='object'||Array.isArray(row))return false;
      const r=row as Record<string,unknown>;
      if(slot.startsWith('practice:'))return /^[1-9]\d{0,2}$/.test(id)&&typeof r.input==='string'&&r.input.length<=30000&&typeof r.checked==='boolean';
      return id.length<=220&&/^[a-zA-Z0-9_:-]+$/.test(id)&&
        (r.input===undefined||typeof r.input==='string'&&r.input.length<=30000)&&
        (r.correct===undefined||typeof r.correct==='boolean')&&(r.reviewed===undefined||typeof r.reviewed==='boolean');
    });
  }catch{return false;}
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
    if (k && inScope(k, id) && !isDerivedBuild(k)) {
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
    if (!inScope(k, id) || isDerivedBuild(k)) continue;
    if (typeof v !== 'string') throw new Error('В копии есть некорректная запись.');
    let next = v;
    if(k.startsWith(PRIVATE_PREFIX)){
      if(v.length>2_500_000)throw Error('Слишком большой учебный документ.');
      const parsed=JSON.parse(v);if(!parsed||typeof parsed!=='object')throw Error('Некорректный учебный документ.');
      const [,kind] = JSON.parse(k.slice(PRIVATE_PREFIX.length));
      if(kind==='notes'&&(!Array.isArray(parsed)||!parsed.every(n=>n&&typeof n.id==='string'&&typeof n.title==='string'&&typeof n.content==='string'&&typeof n.subject==='string'&&typeof n.updatedAt==='string'&&Array.isArray(n.tags)&&n.tags.every((t:unknown)=>typeof t==='string'))))throw Error('Некорректный конспект.');
      if(kind==='flashcards'&&(!Array.isArray(parsed)||!parsed.every(c=>c&&typeof c.id==='string'&&typeof c.front==='string'&&typeof c.back==='string'&&typeof c.subject==='string'&&Number.isFinite(c.dueAt))))throw Error('Некорректная карточка.');
    }
    if (k.startsWith(ACCOUNT_CACHE_PREFIX)) {
      const draft = JSON.parse(v);
      if (!draft?.state || typeof draft.state !== 'object' || Array.isArray(draft.state)) throw new Error('В копии повреждена статистика аккаунта.');
      next = JSON.stringify({ ...draft, dirty: true });
    } else if (k.startsWith(COURSE_DRAFT_PREFIX)) {
      const draft = JSON.parse(v);
      const scopePrefix = `${COURSE_DRAFT_PREFIX}${id === undefined ? 'guest' : id}_`;
      if (!draft?.course || typeof draft.course.title !== 'string' || typeof draft.course.id !== 'string' || k !== scopePrefix + draft.course.id || !Array.isArray(draft.course.modules) || !draft.course.modules.every((m: unknown) => m && typeof m === 'object' && Array.isArray((m as { steps?: unknown }).steps)) || !Number.isInteger(draft.baseRevision) || draft.baseRevision < 0 || !Number.isInteger(draft.localRevision) || draft.localRevision < 1) throw new Error('В копии повреждён черновик курса.');
      let localRevision = draft.localRevision;
      try { const current = JSON.parse(window.localStorage.getItem(k) ?? 'null'); if (Number.isInteger(current?.localRevision)) localRevision = Math.max(localRevision, current.localRevision + 1); } catch { /* malformed prior data will be replaced by explicitly restored draft */ }
      next = JSON.stringify({ ...draft, localRevision, course: { ...draft.course, isUserCreated: true, status: 'draft', visibility: 'private' } });
    } else if (k.startsWith(LEARNER_PREFIXES[0])) {
      if (v.length > 20000) throw new Error('Черновик ответа превышает допустимую длину.');
    } else if (k.startsWith(LANGUAGE_WRITING_DRAFT_PREFIX)) {
      if (v.length > LANGUAGE_WRITING_DRAFT_LIMIT) throw new Error('Письменный черновик превышает допустимую длину.');
    } else if (k.startsWith(EXAM_LEARNER_PREFIX)) {
      if(!validExamBackup(k,v)) throw new Error('Некорректная запись экзамена. Старые данные не заменены.');
    } else if (k.startsWith(LEARNER_PREFIXES[1])) {
      const draft = JSON.parse(v);
      if (!draft || typeof draft.revision !== 'string' || !draft.answers || typeof draft.answers !== 'object' || Array.isArray(draft.answers) || v.length > 200000) throw new Error('В копии повреждён черновик теста.');
    }
    if(k.startsWith(CODE_DIAGNOSTIC_PREFIX)&&!validateDiagnosticBackup(k,v))throw Error('Некорректная или неподдерживаемая версия диагностики. Старые данные не заменены.');
    // New programming sources and drafts have explicit account ownership.
    // Derived build caches (including the old executable preview) are never restored.
    if (PROGRAMMING_MAP_PREFIXES.some(prefix => k.startsWith(prefix))) {
      if (v.length > 5_000_000) throw new Error('Слишком большой раздел проекта в резервной копии.');
      const value: unknown = JSON.parse(v);
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Некорректное хранилище проекта в резервной копии.');
      const prefix = PROGRAMMING_MAP_PREFIXES.find(p=>k.startsWith(p))!;
      if ((PROGRAMMING_MAP_PREFIXES.slice(0,3).includes(prefix) || prefix === PROJECT_ROUTE_STORE_PREFIX + ':') && !validateProjectBackupValue(prefix.slice(0,-1),value)) {
        throw new Error('Некорректная структура файлов или целей проекта. Старые данные не заменены.');
      }
    } else if (k.startsWith(PROGRAMMING_DRAFT_PREFIXES[0])) {
      if (v.length > 3_100_000) throw new Error('Слишком большой черновик кода в резервной копии.');
      const draft = JSON.parse(v);
      if (!draft || typeof draft.code !== 'string' || draft.code.length > 500000 ||
          !Number.isInteger(draft.hintStep) || draft.hintStep < 0 || draft.hintStep > 10000 ||
          !(draft.hintTotal === null || (Number.isInteger(draft.hintTotal) && draft.hintTotal >= draft.hintStep && draft.hintTotal <= 10000)) ||
          typeof draft.hintNote !== 'string' || draft.hintNote.length > 10000 || typeof draft.revealedSolution !== 'boolean') {
        throw new Error('Некорректный черновик кода в резервной копии.');
      }
    } else if (k.startsWith(PROGRAMMING_DRAFT_PREFIXES[1])) {
      if (!['build','debug','refactor','blank'].includes(v)) throw new Error('Некорректный режим практики.');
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
    if (k && inScope(k, id, true)) keysToDelete.push(k);
  }
  for (const k of keysToDelete) {
    window.localStorage.removeItem(k);
  }
  return keysToDelete.length;
}
