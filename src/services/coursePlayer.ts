/**
 * Pure validation and scoring helpers for user-authored learning blocks.
 * Never interprets author text as markup or evaluates answer strings as code.
 */
export type AssessmentKind = 'single' | 'multi' | 'short';
export interface AssessmentQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndices: number[];
  explanation: string;
  kind?: AssessmentKind;
  acceptedAnswers?: string[];
}
export type Response = string | number[];
export type Responses = Record<string, Response>;
export const RICH_STEP_TYPES = ['media', 'resource', 'assignment', 'assessment'] as const;
export type RichStepType = typeof RICH_STEP_TYPES[number];
export function isRichCourseStep(type: string): type is RichStepType {
  return (RICH_STEP_TYPES as readonly string[]).includes(type);
}

export function safeCourseUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (/^\/api\/course-assets\/[0-9a-f]{32}$/.test(raw)) return raw;
  // Reject ambiguous whitespace, controls and backslashes before URL normalization.
  if (!/^https:\/\/[^/]/i.test(raw) || /[\s\\]/u.test(raw) || Array.from(raw).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function answerText(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('ru-RU');
}

export function questionKind(q: AssessmentQuestion): AssessmentKind {
  return q.kind ?? (q.correctIndices.length > 1 ? 'multi' : 'single');
}

export function validAssessment(raw: unknown): raw is AssessmentQuestion[] {
  if (!Array.isArray(raw) || !raw.length) return false;
  const seen = new Set<string>();
  for (const q of raw) {
    if (!q || typeof q.id !== 'string' || !q.id.trim() || seen.has(q.id) || typeof q.prompt !== 'string' || !q.prompt.trim()) return false;
    seen.add(q.id);
    if (!Array.isArray(q.options) || !Array.isArray(q.correctIndices) || typeof q.explanation !== 'string') return false;
    const kind = questionKind(q);
    if (kind === 'short') {
      if (!Array.isArray(q.acceptedAnswers) || q.acceptedAnswers.length === 0 || q.acceptedAnswers.some((s:unknown) => typeof s !== 'string' || !s.trim())) return false;
    } else {
      if (kind !== 'single' && kind !== 'multi') return false;
      if (q.options.length < 2 || q.options.some((s:unknown) => typeof s !== 'string' || !s.trim())) return false;
      if (new Set(q.options.map((s:string) => answerText(s))).size !== q.options.length) return false;
      if (q.correctIndices.length === 0 || (kind === 'single' && q.correctIndices.length !== 1)) return false;
      if (new Set(q.correctIndices).size !== q.correctIndices.length || q.correctIndices.some((i:unknown)=>typeof i !== 'number' || !Number.isInteger(i) || i<0 || i>=q.options.length)) return false;
    }
  }
  return true;
}

export function passThreshold(value?: number): number | null {
  if (value === undefined) return 70;
  return Number.isFinite(value) && value>=1 && value<=100 ? value : null;
}
export function questionAnswered(q: AssessmentQuestion, response: Response | undefined): boolean {
  if (questionKind(q) === 'short') return typeof response === 'string' && answerText(response).length>0;
  if (!Array.isArray(response) || !response.length || new Set(response).size !== response.length || response.some(i=>!Number.isInteger(i)||i<0||i>=q.options.length)) return false;
  return questionKind(q) !== 'single' || response.length === 1;
}
export function correctResponse(q: AssessmentQuestion, response: Response | undefined): boolean {
  if (!questionAnswered(q,response)) return false;
  if (questionKind(q) === 'short') return typeof response === 'string' && (q.acceptedAnswers ?? []).some(s=>answerText(s)===answerText(response));
  if (!Array.isArray(response)) return false;
  return response.length===q.correctIndices.length && q.correctIndices.every(i=>response.includes(i));
}

export interface AssessmentResult { correct: number; total: number; percent: number; passed: boolean }
export function gradeAssessment(questions: AssessmentQuestion[], responses: Responses, threshold: number): AssessmentResult | null {
  const required = passThreshold(threshold);
  if (!validAssessment(questions) || required===null || !questions.every(q=>questionAnswered(q,responses[q.id]))) return null;
  const total = questions.length;
  const correct = questions.filter(q=>correctResponse(q,responses[q.id])).length;
  return { correct, total, percent: correct/total*100, passed: correct*100>=required*total };
}
export function assignmentDraftKey(courseId: string, stepId: string, learnerScope: string): string {
  return 'spriq_course_assignment_draft_v1:' + JSON.stringify([learnerScope, courseId, stepId]);
}
export function assessmentDraftKey(courseId: string, stepId: string, learnerScope: string): string {
  return 'spriq_course_assessment_draft_v1:' + JSON.stringify([learnerScope, courseId, stepId]);
}
// Bind drafts to the exact visible question version, without storing answer keys.
export function assessmentRevision(questions: AssessmentQuestion[]): string {
  const serialized = JSON.stringify(questions.map(q => [q.id,q.prompt,questionKind(q),q.options]));
  let hash = 2166136261;
  for (let i=0;i<serialized.length;i++) hash=Math.imul(hash^serialized.charCodeAt(i),16777619);
  return (hash>>>0).toString(16);
}
export const DRAFT_LIMIT = 20_000;
