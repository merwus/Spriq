import type { ProgLangId } from '../programmingCurriculum';

/** Each milestone produces an actual source file revision. No reference is silently materialized. */
export interface ProjectRouteMilestone {
  id: string;
  title: string;
  /** Real curriculum topic IDs taught by this stage. All core topics are mapped to a stage. */
  topicIds: string[];
  /** Relative to runnable project root; repeated paths represent cumulative revisions. */
  path: string;
  prompt: string;
  starter: string;
  reference: string;
  hints: string[];
  acceptance: string[];
  /** Browser JS/TS/Python test harness, called on current actual file and previous learner files. */
  testCode?: string;
  expectedOutput?: string;
  inputCases?: { name: string; input: string; expectedOutput: string }[];
  /** SQL appends this read-only checking query to learner's actual ordered scripts; sqlExpected is independent reference SQL. */
  sqlCheck?: string;
  sqlExpected?: string;
  /** Run current path unless a different submitted entry is required. */
  checkEntryPath?: string;
}
export interface ProjectRoutePlan {
  projectId: string;
  /** Optional explicit base template; custom goal keeps its own project identity. */
  baseTemplateId?: string;
  langId: ProgLangId;
  title: string;
  summary: string;
  features: string[];
  outcome: string;
  /** `workspace` reuses latest file per path; `sql-script` concatenates ordered learner scripts. */
  mode: 'workspace' | 'sql-script';
  milestones: ProjectRouteMilestone[];
  entryPath: string;
  /** Extra infrastructure only, never actual solved lesson code. */
  supportFiles?: { path: string; code: string }[];
  runCommands: string[];
  /** Explicit optional ideas, not promised as core product. */
  extensions: string[];
  /** Advanced topics not needed for the MVP: optional, project-specific implementation suggestions. */
  topicExtensions?: Record<string, string>;
}
