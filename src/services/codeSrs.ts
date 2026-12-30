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

export function loadCodeSrsMap(): CodeSrsMap {
  try {
    const raw = window.localStorage.getItem(CODE_SRS_KEY);
    return raw ? (JSON.parse(raw) as CodeSrsMap) : {};
  } catch {
    return {};
  }
}

export function saveCodeSrsMap(map: CodeSrsMap): void {
  try {
    window.localStorage.setItem(CODE_SRS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function gradeCodeTopicSrs(
  langId: string,
  topicId: string,
  quality: CodeReviewQuality,
  revealedSolution = false,
): CodeSrsRecord {
  const map = loadCodeSrsMap();
  const key = makeKey(langId, topicId);
  const prev = map[key];
  const effectiveQ: CodeReviewQuality = revealedSolution && quality > 2 ? 2 : quality;

  let reps = prev?.reps ?? 0;
  let intervalDays = prev?.intervalDays ?? 1;
  let ease = prev?.ease ?? 2.5;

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
    solvedIndependently: !revealedSolution && (prev?.solvedIndependently ?? true),
  };

  map[key] = next;
  saveCodeSrsMap(map);
  return next;
}

export function getDueCodeTopicIds(langId: string, allowedIds?: string[]): string[] {
  const map = loadCodeSrsMap();
  const now = Date.now();
  const allowed = allowedIds ? new Set(allowedIds) : null;
  return Object.values(map)
    .filter((rec) => rec.langId === langId && rec.dueAt <= now && (!allowed || allowed.has(rec.topicId)))
    .sort((a, b) => a.dueAt - b.dueAt)
    .map((rec) => rec.topicId);
}

export function getCodeSrsSummary(langId: string): {
  tracked: number;
  due: number;
  mastered: number;
  assisted: number;
} {
  const map = loadCodeSrsMap();
  const now = Date.now();
  let tracked = 0;
  let due = 0;
  let mastered = 0;
  let assisted = 0;

  for (const rec of Object.values(map)) {
    if (rec.langId !== langId) continue;
    tracked++;
    if (rec.dueAt <= now) due++;
    if (rec.intervalDays >= 14) mastered++;
    if (!rec.solvedIndependently) assisted++;
  }
  return { tracked, due, mastered, assisted };
}
