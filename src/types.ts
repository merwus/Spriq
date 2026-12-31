export type RouteId =
  | 'overview'
  | 'learning'
  | 'study_assistant'
  | 'spriki'
  | 'custom_courses'
  | 'profile';

export type StudyAssistantSectionId = 'defense' | 'notes' | 'interview';

export type DefenseStrictness = 'standard' | 'commission' | 'custom';

export type ReviewQuality = 'again' | 'hard' | 'good' | 'easy';

export interface SrsMetadata {
  reps: number;
  interval: number;
  ease: number;
  nextReviewDate: string;
  lastQuality?: ReviewQuality;
}

export interface DefenseQuestion {
  id: string;
  question: string;
  referenceAnswer: string;
  sourceLocation: string;
  category: string;
  documentName?: string;
  srs?: SrsMetadata;
  evidence?: { excerpt: string; start: number; end: number; sourceLocation: string };
}

export interface DefenseExplanationSection {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
}

export interface DefenseMcqQuestion {
  id: string;
  sectionId: string;
  sectionTitle: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface DefenseQuizSection {
  sectionId: string;
  sectionTitle: string;
  questions: DefenseMcqQuestion[];
}

export interface DefenseResult {
  engine: 'transformers' | 'local-nlp';
  model: string;
  mode: DefenseStrictness;
  customPrompt?: string;
  explanationSections: DefenseExplanationSection[];
  quizSections: DefenseQuizSection[];
  questions: DefenseQuestion[];
  /** Optional, source-grounded questions for self-review, never MCQ grades. */
  aiQuestions?: DefenseQuestion[];
  aiEngine?: 'local-ai';
  aiModel?: string;
  aiReason?: string;
}

export type MathDifficulty = 'elementary' | 'powers' | 'highschool' | 'university';

export interface MathProblem {
  id: string;
  category: string;
  question: string;
  correctAnswer: number;
  options: number[];
  explanation: string;
  isPartnerExample?: boolean;
  partnerBrand?: string;
  erid?: string;
}

export type EgeSubject = 'russian' | 'math';

export interface EgeQuestion {
  id: string;
  subject: EgeSubject;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export type CodeLang = 'sql' | 'python';

export interface CodeTask {
  id: string;
  lang: CodeLang;
  level: 'Базовый' | 'Средний';
  title: string;
  theory: string;
  prompt: string;
  starterCode: string;
  solution: string;
  hint: string;
  requiredPatterns: RegExp[];
  expectedSummary: string;
}

export interface BackendHealth {
  ok: boolean;
  engine: 'transformers' | 'local-nlp';
  transformersInstalled: boolean;
  transformersEnabled: boolean;
  device: string;
  genModel: string;
  genLoaded: boolean;
  toxicityModel: string;
  toxicityLoaded: boolean;
}

export type ActivityCategory =
  | 'ege'
  | 'oge'
  | 'lang'
  | 'cs'
  | 'foreign_lang'
  | 'custom'
  | 'defense'
  | 'notes'
  | 'interview'
  | 'spriki'
  | 'games';

export type DayActivityBreakdown = Partial<Record<ActivityCategory, number>>;

export interface AppDataState {
  isPro: boolean;
  theme: 'light' | 'dark';
  username: string;
  avatarColor: string;
  defenseDate: string | null;
  weeklyDefenseUsed: number;
  weeklyDefenseLimit: number;
  defenseCompleted: number;
  mathSolved: number;
  mathCorrect: number;
  mathBestStreak: number;
  egeSolved: number;
  egeCorrect: number;
  ogeSolved: number;
  ogeCorrect: number;
  codeSolvedIds: string[];
  csSolvedIds: string[];
  customStepSolvedIds: string[];
  foreignLangSolved: number;
  gamesWon: number;
  gamesPlayed: number;
  hardQuestions: DefenseQuestion[];
  activityByDay: Record<string, number>;
  activityDetailsByDay: Record<string, DayActivityBreakdown>;
}
