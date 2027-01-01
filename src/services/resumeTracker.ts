export type LearningSectionId = 'ege' | 'oge' | 'code' | 'languages' | 'digital';

export interface LastLearningSpot {
  route: 'learning' | 'custom_courses';
  learningSection?: LearningSectionId;
  language?: { id:'en'|'de'|'fr'|'es'|'zh'; lessonId?:string; review?:boolean };
  course?: { id: string; stepId: string; private: boolean };
  label: string;
  subtitle: string;
  updatedAt: string;
}

const RESUME_KEY = 'spriq_last_learning_spot_v2_';
const sections = ['ege','oge','code','languages','digital'];
const boundedText = (s:unknown, max:number): s is string => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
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

export function saveLastLearningSpot(spot: Omit<LastLearningSpot, 'updatedAt'>, scope='guest'): void {
  try {
    const payload: LastLearningSpot = {
      ...spot,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(RESUME_KEY + scope, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function getLastLearningSpot(scope='guest'): LastLearningSpot | null {
  try {
    const raw = window.localStorage.getItem(RESUME_KEY + scope);
    if (!raw) return null;
    const spot = JSON.parse(raw);
    if (!spot || !boundedText(spot.label,500) || !boundedText(spot.subtitle,1000) || !boundedText(spot.updatedAt,50)) return null;
    if (spot.route==='learning' && sections.includes(spot.learningSection))
      return {route:'learning',learningSection:spot.learningSection,
        ...(spot.learningSection==='languages'&&['en','de','fr','es','zh'].includes(spot.language?.id)?
          {language:{id:spot.language.id,...(boundedText(spot.language.lessonId,256)?{lessonId:spot.language.lessonId}:{}),...(spot.language.review===true?{review:true}:{})}}:{}),
        label:spot.label,subtitle:spot.subtitle,updatedAt:spot.updatedAt};
    if (spot.route==='custom_courses' && boundedText(spot.course?.id,256) && boundedText(spot.course?.stepId,256) && typeof spot.course.private==='boolean')
      return {route:'custom_courses',course:{id:spot.course.id,stepId:spot.course.stepId,private:spot.course.private},label:spot.label,subtitle:spot.subtitle,updatedAt:spot.updatedAt};
    return null;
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
    if (raw === 'ege' || raw === 'oge' || raw === 'code' || raw === 'languages' || raw === 'digital') return raw;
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
    const nav=map?.[exam];
    return nav?.exam===exam && ['variants','number','criteria'].includes(nav.mode) && Number.isInteger(nav.selectedNumber) && nav.selectedNumber>=1 ? nav : null;
  } catch {
    return null;
  }
}
