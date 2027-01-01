import type { ActivityCategory, AppDataState } from '../types';

const STORAGE_KEY = 'spriq_app_state_v1';

export function todayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getDefaultState(): AppDataState {
  return {
    isPro: false,
    theme: 'light',
    username: 'Студент',
    avatarColor: '#0f766e',
    defenseDate: null,
    weeklyDefenseUsed: 0,
    weeklyDefenseLimit: 2,
    defenseCompleted: 0,
    mathSolved: 0,
    mathCorrect: 0,
    mathBestStreak: 0,
    egeSolved: 0,
    egeCorrect: 0,
    ogeSolved: 0,
    ogeCorrect: 0,
    codeSolvedIds: [],
    csSolvedIds: [],
    customStepSolvedIds: [],
    foreignLangSolved: 0,
    gamesWon: 0,
    gamesPlayed: 0,
    hardQuestions: [],
    activityByDay: {},
    activityDetailsByDay: {},
  };
}

/**
 * Мягкая миграция старого состояния: отделяем ID глав CS и шагов пользовательских курсов
 * от массива тем языков программирования, не теряя ни одного решённого задания.
 */
export function migrateState(raw: Partial<AppDataState>): AppDataState {
  const merged: AppDataState = {
    ...getDefaultState(),
    ...raw,
    username: typeof raw.username === 'string' ? raw.username : 'Студент',
    theme: raw.theme === 'dark' ? 'dark' : 'light',
    hardQuestions: Array.isArray(raw.hardQuestions) ? raw.hardQuestions.filter(q => q && typeof q.id === 'string' && typeof q.question === 'string' && typeof q.referenceAnswer === 'string') : [],
    codeSolvedIds: [],
    activityByDay: raw.activityByDay && typeof raw.activityByDay === 'object' && !Array.isArray(raw.activityByDay) ? raw.activityByDay : {},
    ogeSolved: raw.ogeSolved ?? 0,
    ogeCorrect: raw.ogeCorrect ?? 0,
    csSolvedIds: Array.isArray(raw.csSolvedIds) ? raw.csSolvedIds : [],
    customStepSolvedIds: Array.isArray(raw.customStepSolvedIds) ? raw.customStepSolvedIds : [],
    foreignLangSolved: raw.foreignLangSolved ?? 0,
    activityDetailsByDay: raw.activityDetailsByDay ?? {},
  };

  if (Array.isArray(raw.codeSolvedIds)) {
    const langIds: string[] = [];
    const csSet = new Set(merged.csSolvedIds);
    const customSet = new Set(merged.customStepSolvedIds);
    for (const id of raw.codeSolvedIds) {
      if (typeof id !== 'string') continue;
      if (id.startsWith('cs_')) csSet.add(id);
      else if (id.startsWith('cc_') || id.startsWith('step_')) customSet.add(id);
      else langIds.push(id);
    }
    merged.codeSolvedIds = langIds;
    merged.csSolvedIds = Array.from(csSet);
    merged.customStepSolvedIds = Array.from(customSet);
  }

  return merged;
}

export function loadState(): AppDataState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    return migrateState(JSON.parse(raw) as Partial<AppDataState>);
  } catch {
    return getDefaultState();
  }
}

export function saveState(state: AppDataState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function bumpActivity(
  state: AppDataState,
  category?: ActivityCategory,
  amount = 1,
): AppDataState {
  const key = todayKey();
  const prevDetails = state.activityDetailsByDay[key] ?? {};
  const nextDetails = category
    ? {
        ...state.activityDetailsByDay,
        [key]: {
          ...prevDetails,
          [category]: (prevDetails[category] ?? 0) + amount,
        },
      }
    : state.activityDetailsByDay;

  return {
    ...state,
    activityByDay: {
      ...state.activityByDay,
      [key]: (state.activityByDay[key] ?? 0) + amount,
    },
    activityDetailsByDay: nextDetails,
  };
}

export function computeStreak(activityByDay: Record<string, number>): number {
  let streak = 0;
  const cursor = new Date();
  if (!activityByDay[todayKey(cursor)]) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activityByDay[todayKey(cursor)] && activityByDay[todayKey(cursor)] > 0) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
