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
