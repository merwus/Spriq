import {accountOrLegacy} from './privateStudyKey.ts';
export const SPRIKI_REVIEW_DAY = 86_400_000;
export const sprikiReviewKey=(scope:string)=>accountOrLegacy(scope,'spriq_spriki_learning_v1','review','spriki-lessons');
export type SprikiResult = { score: number; possible: number; completedAt: number; dueAt: number; reviews: number };

export function readSprikiResults(scope:string,sizes:ReadonlyMap<string,number>,storage?:Pick<Storage,'getItem'>):Record<string,SprikiResult>{
  try{
    const raw=JSON.parse((storage??localStorage).getItem(sprikiReviewKey(scope))??'{}');
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
    return Object.fromEntries(Object.entries(raw).filter(([id,value])=>{
      const r=value as SprikiResult;
      return !!r&&r.possible===sizes.get(id)&&Number.isInteger(r.possible)&&r.possible>0&&Number.isInteger(r.score)&&r.score>=0&&r.score<=r.possible&&Number.isFinite(r.completedAt)&&r.completedAt>0&&Number.isFinite(r.dueAt)&&r.dueAt>=r.completedAt&&Number.isInteger(r.reviews)&&r.reviews>=0;
    })) as Record<string,SprikiResult>;
  }catch{return {};}
}

export function scheduleSprikiReview(previous: SprikiResult | undefined, score: number, possible: number, now: number): SprikiResult {
  const validPossible = Math.max(1, Math.trunc(possible));
  const validScore = Math.min(validPossible, Math.max(0, Math.trunc(score)));
  const correct = validScore === validPossible;
  const earlyReview = Boolean(correct && previous && previous.score === previous.possible && previous.dueAt > now);
  const reviews = correct ? (earlyReview ? previous!.reviews : (previous && previous.score === previous.possible ? previous.reviews + 1 : 1)) : 0;
  const interval = correct ? Math.min(30, 2 ** Math.max(0, reviews - 1) * 2) : 1;
  return { score: validScore, possible: validPossible, completedAt: now, dueAt: earlyReview ? previous!.dueAt : now + interval * SPRIKI_REVIEW_DAY, reviews };
}
