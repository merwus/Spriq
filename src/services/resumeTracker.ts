export type LearningSectionId = 'ege' | 'oge' | 'code' | 'languages';

export interface LastLearningSpot {
  route: 'learning' | 'custom_courses';
  learningSection?: LearningSectionId;
  label: string;
  subtitle: string;
  updatedAt: string;
}

const RESUME_KEY = 'spriq_last_learning_spot_v1';
export const LEARNING_SECTION_KEY = 'spriq_learning_section_v1';
export const EXAM_NAV_KEY = 'spriq_exam_nav_v1';

export interface SavedExamNav {
  exam: 'ege' | 'oge';
  subjectId: string | null;
  mode: 'variants' | 'number' | 'criteria';
  activeVariantNumber: number | null;
  activeTaskId: string | null;
  selectedNumber: number;
}

export function saveLastLearningSpot(spot: Omit<LastLearningSpot, 'updatedAt'>): void {
  try {
    const payload: LastLearningSpot = {
      ...spot,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(RESUME_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function getLastLearningSpot(): LastLearningSpot | null {
  try {
    const raw = window.localStorage.getItem(RESUME_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LastLearningSpot;
  } catch {
    return null;
  }
}

export function saveLearningSection(section: LearningSectionId | null): void {
  try {
    if (section === null) {
      window.localStorage.removeItem(LEARNING_SECTION_KEY);
    } else {
      window.localStorage.setItem(LEARNING_SECTION_KEY, section);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadLearningSection(): LearningSectionId | null {
  try {
    const raw = window.localStorage.getItem(LEARNING_SECTION_KEY);
    if (raw === 'ege' || raw === 'oge' || raw === 'code' || raw === 'languages') return raw;
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function saveExamNav(nav: SavedExamNav): void {
  try {
    const mapRaw = window.localStorage.getItem(EXAM_NAV_KEY);
    const map = mapRaw ? (JSON.parse(mapRaw) as Record<string, SavedExamNav>) : {};
    map[nav.exam] = nav;
    window.localStorage.setItem(EXAM_NAV_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function loadExamNav(exam: 'ege' | 'oge'): SavedExamNav | null {
  try {
    const mapRaw = window.localStorage.getItem(EXAM_NAV_KEY);
    if (!mapRaw) return null;
    const map = JSON.parse(mapRaw) as Record<string, SavedExamNav>;
    return map[exam] ?? null;
  } catch {
    return null;
  }
}
