import type { PracticeMode } from '../data/programmingPracticeModes';

export interface DraftIdentity {
  learnerScope: string;
  projectId: string;
  langId: string;
  topicId: string;
}
export interface CodeDraft {
  code: string;
  hintStep: number;
  hintTotal: number | null;
  hintNote: string;
  revealedSolution: boolean;
}
const MODES: PracticeMode[] = ['build', 'debug', 'refactor', 'blank'];
const transientDrafts = new Map<string, CodeDraft>();
const transientModes = new Map<string, PracticeMode>();
let unloadGuardAttached=false;
const warnBeforeUnload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
function refreshUnloadGuard() {
  if(typeof window==='undefined'||typeof window.addEventListener!=='function')return;
  if(transientDrafts.size&&!unloadGuardAttached){window.addEventListener('beforeunload',warnBeforeUnload);unloadGuardAttached=true;}
  else if(!transientDrafts.size&&unloadGuardAttached){window.removeEventListener('beforeunload',warnBeforeUnload);unloadGuardAttached=false;}
}
const encode = encodeURIComponent;
const base = (id: DraftIdentity) => [id.learnerScope, id.projectId, id.langId, id.topicId].map(encode).join(':');
export const codeNavigationKey = (learnerScope = 'guest') => 'spriq_code_nav_v2:' + encode(learnerScope);
export const draftIdentityKey = base;
export const codeDraftKey = (id: DraftIdentity, mode: PracticeMode) => 'spriq_code_draft_v2:' + base(id) + ':' + mode;
export const codeModeKey = (id: DraftIdentity) => 'spriq_code_mode_v2:' + base(id);

export function createCodeDraft(code: string): CodeDraft {
  return { code, hintStep: 0, hintTotal: null, hintNote: '', revealedSolution: false };
}
function isDraft(value: unknown): value is CodeDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Partial<CodeDraft>;
  return typeof draft.code === 'string' && typeof draft.hintStep === 'number' && Number.isInteger(draft.hintStep)
    && draft.hintStep >= 0 && (draft.hintTotal === null || (typeof draft.hintTotal === 'number' && Number.isInteger(draft.hintTotal) && draft.hintTotal >= draft.hintStep))
    && typeof draft.hintNote === 'string' && typeof draft.revealedSolution === 'boolean';
}
export function isCodeDraftInMemoryOnly(id: DraftIdentity, mode: PracticeMode): boolean {
  return transientDrafts.has(codeDraftKey(id,mode));
}
export function readCodeDraft(id: DraftIdentity, mode: PracticeMode): CodeDraft | null {
  const key = codeDraftKey(id, mode);
  const recent = transientDrafts.get(key);
  if (recent) return recent;
  const raw = window.localStorage.getItem(key);
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  if (!isDraft(value)) throw new Error('Сохранённый черновик имеет неизвестный формат. Исходная копия не изменена.');
  return value;
}
/** Write each mode separately; an unavailable/quota-limited store still retains
 * the working copy in this tab, never merges it with another account or project. */
export function saveCodeDraft(id: DraftIdentity, mode: PracticeMode, draft: CodeDraft): void {
  const key = codeDraftKey(id, mode);
  transientDrafts.set(key, draft);
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) {
      let old: unknown;
      try { old = JSON.parse(raw); } catch { throw new Error('Не удалось прочитать старый черновик. Исходная копия не изменена.'); }
      if (!isDraft(old)) throw new Error('Не удалось прочитать старый черновик. Исходная копия не изменена.');
    }
    if(draft.code.length>500_000)throw new Error('Черновик слишком большой для локального сохранения (500 000 символов).');
    window.localStorage.setItem(key, JSON.stringify(draft));
    transientDrafts.delete(key);
  } finally { refreshUnloadGuard(); }
}
export function readCodeMode(id: DraftIdentity): PracticeMode {
  const key = codeModeKey(id);
  const memory = transientModes.get(key);
  if (memory) return memory;
  const mode = window.localStorage.getItem(key);
  return MODES.includes(mode as PracticeMode) ? mode as PracticeMode : 'build';
}
export function saveCodeMode(id: DraftIdentity, mode: PracticeMode): void {
  const key = codeModeKey(id);
  transientModes.set(key, mode);
  window.localStorage.setItem(key, mode);
  transientModes.delete(key);
}
