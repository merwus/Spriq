import {accountOrLegacy,editedStudy} from './privateStudyKey.ts';
import type { WorldLangId, WorldLangProgress } from '../data/languages/types';

const DAY_MS = 86_400_000;

export interface LangWordSrs {
  reps: number;
  intervalDays: number;
  ease: number;
  dueAt: number;
  lapses: number;
}

export type LangWordSrsMap = Record<string, LangWordSrs>;

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function defaultLangProgress(defaultAccent: string): WorldLangProgress {
  return {
    xp: 0,
    dailyXp: 0,
    dailyDate: todayStr(),
    dailyGoal: 50,
    streakDays: 0,
    lastStudyDate: null,
    completedLessons: {},
    completedReadings: [],
    completedWritings: [],
    learnedWordIds: [],
    unlockedUnitIndex: 0,
    placementLevel: null,
    accentCode: defaultAccent,
    showReading: true,
  };
}

export const worldLangKey=(lang:string,kind:'srs'|'prog',scope='guest')=>accountOrLegacy(scope,`spriq_lang_${kind}_${lang}_v1`,'language',lang+':'+kind);
export function loadWorldLangProgress(
  langId: WorldLangId,
  defaultAccent: string, scope='guest',
): WorldLangProgress {
  try {
    const raw = window.localStorage.getItem(worldLangKey(langId,'prog',scope));
    if (!raw) return defaultLangProgress(defaultAccent);
    const parsed = JSON.parse(raw) as Partial<WorldLangProgress>;
    const today = todayStr();
    const alive = parsed.lastStudyDate === today || parsed.lastStudyDate === yesterdayStr();
    return {
      ...defaultLangProgress(defaultAccent),
      ...parsed,
      dailyXp: parsed.dailyDate === today ? (parsed.dailyXp ?? 0) : 0,
      dailyDate: today,
      streakDays: alive ? (parsed.streakDays ?? 0) : 0,
      completedLessons: parsed.completedLessons ?? {},
      completedReadings: Array.isArray(parsed.completedReadings) ? parsed.completedReadings : [],
      completedWritings: Array.isArray(parsed.completedWritings) ? parsed.completedWritings : [],
      learnedWordIds: Array.isArray(parsed.learnedWordIds) ? parsed.learnedWordIds : [],
    };
  } catch {
    return defaultLangProgress(defaultAccent);
  }
}

export function saveWorldLangProgress(langId: WorldLangId, state: WorldLangProgress,scope='guest'): void {
  try {
    window.localStorage.setItem(worldLangKey(langId,'prog',scope), JSON.stringify(state));editedStudy();
  } catch {
    // ignore quota
  }
}

export function bumpWorldStreak(
  prev: WorldLangProgress,
): Pick<WorldLangProgress, 'streakDays' | 'lastStudyDate'> {
  const today = todayStr();
  if (prev.lastStudyDate === today) {
    return { streakDays: Math.max(1, prev.streakDays), lastStudyDate: today };
  }
  if (prev.lastStudyDate === yesterdayStr()) {
    return { streakDays: prev.streakDays + 1, lastStudyDate: today };
  }
  return { streakDays: 1, lastStudyDate: today };
}

export function loadWorldSrs(langId: WorldLangId,scope='guest'): LangWordSrsMap {
  try {
    const raw = window.localStorage.getItem(worldLangKey(langId,'srs',scope));
    return raw ? (JSON.parse(raw) as LangWordSrsMap) : {};
  } catch {
    return {};
  }
}

export function saveWorldSrs(langId: WorldLangId, map: LangWordSrsMap,scope='guest'): void {
  try {
    window.localStorage.setItem(worldLangKey(langId,'srs',scope), JSON.stringify(map));editedStudy();
  } catch {
    // ignore
  }
}

export function gradeWorldWord(
  langId: WorldLangId,
  wordId: string,
  quality: 1 | 2 | 3 | 4, scope='guest',
): LangWordSrsMap {
  const map = loadWorldSrs(langId,scope);
  const prev = map[wordId];
  let reps = prev?.reps ?? 0;
  let intervalDays = prev?.intervalDays ?? 1;
  let ease = prev?.ease ?? 2.5;
  let lapses = prev?.lapses ?? 0;

  if (quality === 1) {
    reps = 0;
    intervalDays = 1;
    ease = Math.max(1.3, ease - 0.2);
    lapses += 1;
  } else if (quality === 2) {
    reps = Math.max(1, reps);
    intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
    ease = Math.max(1.3, ease - 0.12);
  } else {
    reps += 1;
    if (reps === 1) intervalDays = 1;
    else if (reps === 2) intervalDays = 3;
    else if (reps === 3) intervalDays = 7;
    else intervalDays = Math.min(180, Math.round(intervalDays * ease));
    ease = Math.min(3.2, ease + (quality === 4 ? 0.15 : 0.02));
  }

  map[wordId] = { reps, intervalDays, ease: Number(ease.toFixed(2)), dueAt: Date.now() + intervalDays * DAY_MS, lapses };
  saveWorldSrs(langId, map,scope);
  return map;
}

export function summarizeWorldSrs(map: LangWordSrsMap): {
  tracked: number;
  due: number;
  mastered: number;
} {
  const now = Date.now();
  let tracked = 0;
  let due = 0;
  let mastered = 0;
  for (const rec of Object.values(map)) {
    tracked++;
    if (rec.dueAt <= now) due++;
    if (rec.intervalDays >= 14) mastered++;
  }
  return { tracked, due, mastered };
}
