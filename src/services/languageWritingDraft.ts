/** Browser-local writing drafts never cross account or language boundaries. */
export const LANGUAGE_WRITING_DRAFT_LIMIT = 20_000;
export const LANGUAGE_WRITING_DRAFT_PREFIX = 'spriq_language_writing_draft_v1:';
type DraftStorage = Pick<Storage,'getItem'|'setItem'|'removeItem'>;
interface Draft { text: string; persisted: boolean }

export function languageWritingDraftKey(learnerScope: string, accentCode: string, promptId: string): string {
  const language = accentCode.trim().toLowerCase().split(/[-_]/u)[0];
  return LANGUAGE_WRITING_DRAFT_PREFIX + JSON.stringify([learnerScope.trim() || 'guest',language,promptId]);
}

export function readLanguageWritingDraft(key: string, storage?: DraftStorage): Draft {
  try {
    return {text:(storage ?? window.localStorage).getItem(key) ?? '',persisted:true};
  } catch {
    return {text:'',persisted:false};
  }
}

export function writeLanguageWritingDraft(key: string, text: string, storage?: DraftStorage): boolean {
  try {
    if(text.length > LANGUAGE_WRITING_DRAFT_LIMIT) return false;
    const target = storage ?? window.localStorage;
    if(text)target.setItem(key,text);
    else target.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
