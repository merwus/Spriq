import type { AppDataState } from '../types';

const STORAGE_KEY = 'spriq_app_state_v1';

export function todayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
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
    codeSolvedIds: [],
    gamesWon: 0,
    gamesPlayed: 0,
    hardQuestions: [],
    activityByDay: {},
  };
}

export function loadState(): AppDataState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    return { ...getDefaultState(), ...parsed };
  } catch {
    return getDefaultState();
  }
}

export function saveState(state: AppDataState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function bumpActivity(state: AppDataState, amount = 1): AppDataState {
  const key = todayKey();
  return {
    ...state,
    activityByDay: {
      ...state.activityByDay,
      [key]: (state.activityByDay[key] ?? 0) + amount,
    },
  };
}

export function computeStreak(activityByDay: Record<string, number>): number {
  let streak = 0;
  const cursor = new Date();
  // Если сегодня ещё нет активности, проверяем со вчерашнего дня
  if (!activityByDay[todayKey(cursor)]) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activityByDay[todayKey(cursor)] && activityByDay[todayKey(cursor)] > 0) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
