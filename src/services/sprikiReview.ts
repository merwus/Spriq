export const SPRIKI_REVIEW_DAY = 86_400_000;
export type SprikiResult = { score: number; possible: number; completedAt: number; dueAt: number; reviews: number };

export function scheduleSprikiReview(previous: SprikiResult | undefined, score: number, possible: number, now: number): SprikiResult {
  const validPossible = Math.max(1, Math.trunc(possible));
  const validScore = Math.min(validPossible, Math.max(0, Math.trunc(score)));
  const correct = validScore === validPossible;
  const earlyReview = Boolean(correct && previous && previous.score === previous.possible && previous.dueAt > now);
  const reviews = correct ? (earlyReview ? previous!.reviews : (previous && previous.score === previous.possible ? previous.reviews + 1 : 1)) : 0;
  const interval = correct ? Math.min(30, 2 ** Math.max(0, reviews - 1) * 2) : 1;
  return { score: validScore, possible: validPossible, completedAt: now, dueAt: earlyReview ? previous!.dueAt : now + interval * SPRIKI_REVIEW_DAY, reviews };
}
