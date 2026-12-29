export type RouteId =
  | 'overview'
  | 'defense'
  | 'math'
  | 'ege'
  | 'oge'
  | 'code'
  | 'philosophy'
  | 'games'
  | 'profile';

export type DefenseStrictness = 'calm' | 'strict' | 'diploma';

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
}

export interface DefenseResult {
  engine: 'transformers' | 'local-nlp';
  model: string;
  questions: DefenseQuestion[];
}

export type MathDifficulty = 'basic' | 'medium' | 'advanced';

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

export interface PhilosophyPrompt {
  id: string;
  period: 'Вопрос дня' | 'Дилемма недели';
  theme: string;
  question: string;
  context: string;
}

export interface PhilosophyAnalysis {
  engine: 'transformers' | 'local-nlp';
  model: string;
  safe: boolean;
  school: string;
  thinkers: string;
  depthScore: number;
  comment: string;
}

export interface PhilosophyEntry {
  id: string;
  date: string;
  promptTitle: string;
  text: string;
  school: string;
  depthScore: number;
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

export interface AppDataState {
  isPro: boolean;
  theme: 'light' | 'dark';
  defenseDate: string | null;
  weeklyDefenseUsed: number;
  weeklyDefenseLimit: number;
  defenseCompleted: number;
  mathSolved: number;
  mathCorrect: number;
  mathBestStreak: number;
  egeSolved: number;
  egeCorrect: number;
  codeSolvedIds: string[];
  gamesWon: number;
  gamesPlayed: number;
  hardQuestions: DefenseQuestion[];
  philosophyEntries: PhilosophyEntry[];
  activityByDay: Record<string, number>;
}
