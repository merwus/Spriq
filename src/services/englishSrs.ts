import {accountOrLegacy,editedStudy} from './privateStudyKey.ts';
import type { CefrLevel } from '../data/englishTypes';
import type { ReviewQuality } from '../types';

export type WordSrsStatus = 'new' | 'learning' | 'review' | 'mastered';

export interface WordSrsRecord {
  reps: number;
  interval: number; // в днях
  ease: number;
  dueDate: string; // YYYY-MM-DD
  lapses: number;
  lastQuality: ReviewQuality;
  status: WordSrsStatus;
}

export type WordSrsMap = Record<string, WordSrsRecord>;

const SRS_STORAGE_KEY = 'spriq_en_srs_v1';

export const englishSrsKey=(scope='guest')=>accountOrLegacy(scope,SRS_STORAGE_KEY,'language','en:srs');
function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function loadEnglishSrsMap(scope='guest'): WordSrsMap {
  try {
    const raw = window.localStorage.getItem(englishSrsKey(scope));
    if (!raw) return {};
    return JSON.parse(raw) as WordSrsMap;
  } catch {
    return {};
  }
}

export function saveEnglishSrsMap(map: WordSrsMap,scope='guest'): void {
  try {
    window.localStorage.setItem(englishSrsKey(scope), JSON.stringify(map));editedStudy();
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Алгоритм SM-2 с поддержкой «трудных» слов (leeches) и прозрачного статуса освоения:
 * - again → сброс серии, повтор сегодня (+lapses)
 * - hard  → короткий интервал (1–1.2×), снижение ease
 * - good  → стандартный рост (1 → 4 → interval * ease)
 * - easy  → ускоренный рост (4 → 7 → interval * ease * 1.3)
 */
export function gradeWordSrs(
  prev: WordSrsRecord | undefined,
  quality: ReviewQuality,
): WordSrsRecord {
  let reps = prev?.reps ?? 0;
  let interval = prev?.interval ?? 0;
  let ease = prev?.ease ?? 2.5;
  let lapses = prev?.lapses ?? 0;

  if (quality === 'again') {
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
    lapses += 1;
  } else if (quality === 'hard') {
    if (reps === 0) interval = 1;
    else interval = Math.max(1, Math.round(interval * 1.2));
    reps += 1;
    ease = Math.max(1.3, ease - 0.14);
  } else if (quality === 'good') {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 4;
    else interval = Math.max(2, Math.round(interval * ease));
    reps += 1;
  } else {
    if (reps === 0) interval = 4;
    else if (reps === 1) interval = 7;
    else interval = Math.max(4, Math.round(interval * ease * 1.3));
    reps += 1;
    ease = Math.min(3.1, ease + 0.15);
  }

  let status: WordSrsStatus = 'learning';
  if (quality !== 'again' && interval >= 21) status = 'mastered';
  else if (quality !== 'again' && interval >= 4) status = 'review';

  return {
    reps,
    interval,
    ease: Number(ease.toFixed(2)),
    dueDate: todayIso(interval),
    lapses,
    lastQuality: quality,
    status,
  };
}

export function isWordDue(record: WordSrsRecord | undefined): boolean {
  if (!record) return false;
  return record.dueDate <= todayIso(0);
}

export function formatNextIntervalLabel(record: WordSrsRecord | undefined, quality: ReviewQuality): string {
  const simulated = gradeWordSrs(record, quality);
  if (simulated.interval === 0) return 'сегодня';
  if (simulated.interval === 1) return '1 дн.';
  if (simulated.interval < 30) return `${simulated.interval} дн.`;
  const months = Math.round(simulated.interval / 30);
  return `${months} мес.`;
}

export function nextEnglishReview(srsMap: WordSrsMap, preferred: CefrLevel): {level:CefrLevel; due:number} {
  const levels: CefrLevel[]=['A0','A1','A2','B1','B2','C1','C2'];
  const counts=new Map<CefrLevel,number>(), today=todayIso(0);
  for(const [id,rec] of Object.entries(srsMap)) {
    if(rec.dueDate>today) continue;
    const match=id.toUpperCase().split('_').find(token => levels.includes(token as CefrLevel)) as CefrLevel | undefined;
    if(match) counts.set(match,(counts.get(match) ?? 0)+1);
  }
  const level=counts.has(preferred) ? preferred : levels.find(x=>counts.has(x)) ?? preferred;
  return {level,due:counts.get(level) ?? 0};
}

export function getEnglishSrsSummary(srsMap: WordSrsMap, level?: CefrLevel) {
  const values = level ? Object.entries(srsMap).filter(([id])=>id.toLowerCase().split('_').includes(level.toLowerCase())).map(([,record])=>record) : Object.values(srsMap);
  let due = 0;
  let learning = 0;
  let review = 0;
  let mastered = 0;
  let leeches = 0;
  const today = todayIso(0);
  for (const r of values) {
    if (r.dueDate <= today) due += 1;
    if (r.status === 'learning') learning += 1;
    else if (r.status === 'review') review += 1;
    else if (r.status === 'mastered') mastered += 1;
    if (r.lapses >= 3) leeches += 1;
  }
  return { tracked: values.length, due, learning, review, mastered, leeches };
}
