import type { DefenseQuestion, ReviewQuality } from '../types';
import { todayKey } from './store';

export function daysUntilDefense(defenseDate?: string | null): number | null {
  if (!defenseDate) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(`${defenseDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const diff = Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
}

export function isDueForReview(q: DefenseQuestion): boolean {
  if (!q.srs?.nextReviewDate) return true;
  return q.srs.nextReviewDate <= todayKey();
}

export function scheduleNextReview(
  question: DefenseQuestion,
  quality: ReviewQuality,
  defenseDate?: string | null,
): DefenseQuestion {
  const prev = question.srs ?? {
    reps: 0,
    interval: 0,
    ease: 2.5,
    nextReviewDate: todayKey(),
  };

  let reps = prev.reps;
  let ease = prev.ease;
  let interval = prev.interval;

  if (quality === 'again') {
    reps = 0;
    interval = 0; // Повторить сегодня
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
  } else if (quality === 'hard') {
    reps = Math.max(1, reps);
    interval = interval <= 1 ? 1 : Math.round(interval * 1.2);
    ease = Math.max(1.3, Number((ease - 0.15).toFixed(2)));
  } else if (quality === 'good') {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 3;
    else interval = Math.round(interval * ease);
  } else {
    // easy
    reps += 1;
    if (reps === 1) interval = 3;
    else if (reps === 2) interval = 6;
    else interval = Math.round(interval * ease * 1.3);
    ease = Number((ease + 0.15).toFixed(2));
  }

  // Если задана дата защиты — ограничиваем интервал, чтобы успеть повторить до неё
  const daysLeft = daysUntilDefense(defenseDate);
  if (daysLeft !== null && daysLeft > 1 && interval >= daysLeft) {
    interval = Math.max(1, daysLeft - 1);
  } else if (daysLeft !== null && daysLeft <= 1 && interval > 1) {
    interval = 0;
  }

  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + interval);

  return {
    ...question,
    srs: {
      reps,
      interval,
      ease,
      nextReviewDate: todayKey(nextDate),
      lastQuality: quality,
    },
  };
}

export function formatNextReview(nextReviewDate?: string): string {
  if (!nextReviewDate) return 'Сегодня';
  const today = todayKey();
  if (nextReviewDate <= today) return 'Сегодня';
  const now = new Date(`${today}T00:00:00`);
  const target = new Date(`${nextReviewDate}T00:00:00`);
  const days = Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (days === 1) return 'Завтра';
  return `Через ${days} дн.`;
}
