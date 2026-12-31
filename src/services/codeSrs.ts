/**
 * Интервальное повторение (SM-2) для тем программирования.
 * Помогает не забывать синтаксис, паттерны и внутреннее устройство языка через 1 / 3 / 7 / 21 день.
 */

export type CodeReviewQuality = 1 | 2 | 3 | 4;

const CODE_SRS_KEY = 'spriq_code_srs_v1';
const DAY_MS = 86_400_000;

export interface CodeSrsRecord {
  langId: string;
  topicId: string;
  reps: number;
  intervalDays: number;
  ease: number;
  dueAt: number;
  lastQuality: CodeReviewQuality;
  solvedIndependently: boolean;
}

type CodeSrsMap = Record<string, CodeSrsRecord>;

function makeKey(langId: string, topicId: string): string {
  return `${langId}::${topicId}`;
}

const srsKey = (learnerScope: string) => 'spriq_code_srs_v2:' + encodeURIComponent(learnerScope);
export function loadCodeSrsMap(learnerScope = 'guest'): CodeSrsMap {
  try {
    const raw = window.localStorage.getItem(srsKey(learnerScope))
      ?? (learnerScope === 'guest' ? window.localStorage.getItem(CODE_SRS_KEY) : null);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CodeSrsRecord>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([key, r]) => r && typeof r.langId === 'string' && typeof r.topicId === 'string' && key === makeKey(r.langId, r.topicId) && Number.isFinite(r.dueAt) && Number.isFinite(r.reps) && Number.isFinite(r.ease) && Number.isFinite(r.intervalDays) && [1,2,3,4].includes(r.lastQuality)));
  } catch {
    return {};
  }
}

export function saveCodeSrsMap(map: CodeSrsMap, learnerScope = 'guest'): void {
  const key=srsKey(learnerScope),existing=window.localStorage.getItem(key);
  if(existing!==null){try{const old=JSON.parse(existing);if(!old||typeof old!=='object'||Array.isArray(old))throw Error();}catch{throw new Error('Существующее расписание повреждено. Исходная копия сохранена.');}}
  window.localStorage.setItem(key, JSON.stringify(map));
}

export function gradeCodeTopicSrs(
  langId: string,
  topicId: string,
  quality: CodeReviewQuality,
  revealedSolution = false,
  learnerScope = 'guest',
): CodeSrsRecord {
  const map = loadCodeSrsMap(learnerScope);
  const key = makeKey(langId, topicId);
  const prev = map[key];
  const effectiveQ: CodeReviewQuality = revealedSolution && quality > 2 ? 2 : quality;

  let reps = prev?.reps ?? 0;
  let intervalDays = prev?.intervalDays ?? 1;
  let ease = prev?.ease ?? 2.5;

  // A repeated click in the same interval is not a spaced repetition.
  if (prev && prev.dueAt > Date.now() && prev.lastQuality >= 3 && effectiveQ >= 3) return prev;

  if (effectiveQ <= 2) {
    reps = effectiveQ === 1 ? 0 : 1;
    intervalDays = effectiveQ === 1 ? 1 : 2;
    ease = Math.max(1.3, ease - (effectiveQ === 1 ? 0.2 : 0.12));
  } else {
    reps += 1;
    if (reps === 1) intervalDays = 1;
    else if (reps === 2) intervalDays = 3;
    else if (reps === 3) intervalDays = 7;
    else intervalDays = Math.min(90, Math.round(intervalDays * ease));
    ease = Math.min(3.2, ease + (effectiveQ === 4 ? 0.12 : 0.02));
  }

  const next: CodeSrsRecord = {
    langId,
    topicId,
    reps,
    intervalDays,
    ease: Number(ease.toFixed(2)),
    dueAt: Date.now() + intervalDays * DAY_MS,
    lastQuality: effectiveQ,
    solvedIndependently: !revealedSolution && effectiveQ >= 3,
  };

  map[key] = next;
  saveCodeSrsMap(map, learnerScope);
  return next;
}

export function getDueCodeTopicIds(langId: string, allowedIds?: string[], learnerScope = 'guest'): string[] {
  const map = loadCodeSrsMap(learnerScope);
  const now = Date.now();
  const allowed = allowedIds ? new Set(allowedIds) : null;
  return Object.values(map)
    .filter((rec) => rec.langId === langId && rec.dueAt <= now && (!allowed || allowed.has(rec.topicId)))
    .sort((a, b) => a.dueAt - b.dueAt)
    .map((rec) => rec.topicId);
}

export function getCodeSrsSummary(langId: string, learnerScope = 'guest', allowedIds?: string[]): {
  tracked: number;
  due: number;
  mastered: number;
  assisted: number;
} {
  const map = loadCodeSrsMap(learnerScope);
  const allowed = allowedIds ? new Set(allowedIds) : null;
  const now = Date.now();
  let tracked = 0;
  let due = 0;
  let mastered = 0;
  let assisted = 0;

  for (const rec of Object.values(map)) {
    if (rec.langId !== langId || (allowed && !allowed.has(rec.topicId))) continue;
    tracked++;
    if (rec.dueAt <= now) due++;
    if (rec.intervalDays >= 14) mastered++;
    if (!rec.solvedIndependently) assisted++;
  }
  return { tracked, due, mastered, assisted };
}
