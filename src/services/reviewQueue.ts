/** Read-only projection of existing spaced-repetition schedules. Never creates a
 * duplicate flashcard or records mastery. Counts are tasks due, not scores. */
export type ReviewLanguage = 'en' | 'de' | 'fr' | 'es' | 'zh';
export type ReviewTarget =
  | { kind: 'code'; langId: string; topicId: string }
  | { kind: 'language'; id: ReviewLanguage }
  | { kind: 'notes' };
export interface ReviewQueueItem {
  id: string;
  title: string;
  count: number;
  target: ReviewTarget;
}
const LANGUAGES: ReadonlyArray<[ReviewLanguage, string]> = [
  ['en', 'Английский'], ['de', 'Немецкий'], ['fr', 'Французский'], ['es', 'Испанский'], ['zh', 'Китайский'],
];
type CodeEntry = { dueAt: number; langId: string; topicId: string };
type DateEntry = {dueAt: number};
export interface ExistingReviewSchedules {
  code: readonly CodeEntry[];
  english: readonly {dueDate: string}[];
  world: Partial<Record<Exclude<ReviewLanguage, 'en'>, readonly DateEntry[]>>;
  notes: readonly DateEntry[];
  phrases?:Partial<Record<ReviewLanguage,readonly DateEntry[]>>;
}
export function buildReviewQueue(schedules: ExistingReviewSchedules, now: number, todayIso: string): ReviewQueueItem[] {
  const due = (entry: DateEntry) => entry != null && typeof entry.dueAt === 'number' && Number.isFinite(entry.dueAt) && entry.dueAt <= now;
  const result: ReviewQueueItem[] = [];
  const seen = new Set<string>();
  const code = schedules.code.filter(entry => due(entry) && /^[a-z0-9_-]+$/i.test(entry.langId) && /^[a-z0-9_.-]+$/i.test(entry.topicId)).sort((a,b)=>a.dueAt-b.dueAt||a.topicId.localeCompare(b.topicId)).filter(entry=>{
    const key = `${entry.langId}:${entry.topicId}`;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
  if (code.length) result.push({id:'code',title:'Программирование · темы',count:code.length,target:{kind:'code',langId:code[0].langId,topicId:code[0].topicId}});
  for (const [id,label] of LANGUAGES) {
    const count=id==='en' ? schedules.english.filter(entry=> entry && /^\d{4}-\d{2}-\d{2}$/.test(entry.dueDate) && entry.dueDate<=todayIso).length : (schedules.world[id]??[]).filter(due).length;
    const phrases=(schedules.phrases?.[id]??[]).filter(due).length;
    if(count+phrases) result.push({id,title:`${label} · ${phrases?(count?'слова и фразы':'фразы'):'слова'}`,count:count+phrases,target:{kind:'language',id}});
  }
  const notes=schedules.notes.filter(due).length;
  if (notes) result.push({id:'notes',title:'Конспекты · карточки',count:notes,target:{kind:'notes'}});
  return result;
}
