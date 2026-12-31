export type ProgrammingHubTab =
  | 'languages'
  | 'algorithms'
  | 'principles'
  | 'patterns'
  | 'system_design'
  | 'engineering';

export interface CsQuizQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CsLesson {
  id: string;
  section: Exclude<ProgrammingHubTab, 'languages'>;
  group: string;
  title: string;
  level: 'Базовый' | 'Средний' | 'Продвинутый' | 'Экспертный';
  summary: string;
  theory: string[];
  internals: string;
  keyRules: string[];
  complexityOrTradeoffs?: string;
  badCode?: string;
  goodCode?: string;
  badLabel?: string;
  goodLabel?: string;
  exampleCode?: string;
  pitfalls: string[];
  realWorldCases: string[];
  quiz: CsQuizQuestion[];
  project?: { brief: string; rubric: string[]; example: string };
  references: Array<{ name: string; url: string }>;
}

export interface ProgrammingHubMeta {
  id: Exclude<ProgrammingHubTab, 'languages'>;
  title: string;
  subtitle: string;
  description: string;
  badge: string;
  color: string;
  softBg: string;
  border: string;
}

export interface CsWorkshop {
  id: string;
  goal: string;
  scenario: string;
  walkthrough: string;
  drill: { prompt: string; accepted: string[]; hint: string; solution: string };
  transfer: CsQuizQuestion;
}
export interface TaughtCsLesson extends CsLesson {
  workshop: CsWorkshop;
  extension: { prompt: string; solution: string };
}
