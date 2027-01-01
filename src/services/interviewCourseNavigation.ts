import type { ProgLangId } from '../data/programmingCurriculum';

// Do not load the curriculum (or the question bank) into the initial app shell.
export const COURSE_INTERVIEWS = {
  python: { specialization: 'it_python', title: 'Python' },
  sql: { specialization: 'it_sql', title: 'SQL' },
  typescript: { specialization: 'it_typescript', title: 'TypeScript' },
  go: { specialization: 'it_go', title: 'Go' },
  rust: { specialization: 'it_rust', title: 'Rust' },
  cpp: { specialization: 'it_cpp', title: 'C++' },
  java: { specialization: 'it_java', title: 'Java' },
} as const satisfies Record<ProgLangId, { specialization: string; title: string }>;

// Only position, never answers, code, progress or credentials, goes in session history.
export interface CoursePosition {
  langId: ProgLangId;
  langSubTab: 'learn' | 'progress' | 'product' | null;
  selectedTopicId: string | null;
  topicTab: 'theory' | 'practice';
  practiceKind: 'project' | 'standalone';
  viewingPetProject: boolean;
  choosingPetProject: boolean;
}
export interface InterviewCourseVisit {
  scope: string;
  position: CoursePosition;
  pending: boolean;
}

export function readInterviewCourseVisit(): InterviewCourseVisit | null {
  const visit = window.history.state?.spriqCourseInterview;
  const pos = visit?.position;
  if (!pos || typeof visit.scope !== 'string' || typeof visit.pending !== 'boolean'
    || typeof pos.langId !== 'string' || !Object.hasOwn(COURSE_INTERVIEWS, pos.langId)
    || ![null, 'learn', 'progress', 'product'].includes(pos.langSubTab)
    || (pos.selectedTopicId !== null && (typeof pos.selectedTopicId !== 'string' || pos.selectedTopicId.length > 256))
    || !['theory','practice'].includes(pos.topicTab) || !['project','standalone'].includes(pos.practiceKind)
    || typeof pos.viewingPetProject !== 'boolean' || typeof pos.choosingPetProject !== 'boolean') return null;
  return visit;
}
