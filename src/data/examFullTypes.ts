/** Authored 2027 mock exam content. Official specifications are references, not sources of copied questions. */
export interface FullExamAttachment {
  name: string;
  content: string;
  mimeType?: string;
}
export interface FullExamTaskSeed {
  taskNumber: number;
  part: 1 | 2;
  topic: string;
  prompt: string;
  options: string[] | null;
  /** Null means that an expert/self-review is required, irrespective of part. */
  correctAnswer: string | null;
  solutionText: string;
  /** Nominal maximum for this item, not an automatic mark. */
  maxPoints: number;
  answerAliases?: string[];
  scoring?: 'positional' | 'pair' | 'exact';
  caseSensitive?: boolean;
  audioText?: string;
  audioLocale?: string;
  audioUrl?: string;
  illustrationSvg?: string;
  attachments?: FullExamAttachment[];
  manualReason?: string;
}
export interface FullExamSpec {
  totalTasks: number;
  durationMinutes: number;
  maxPrimary: number;
  /** Jointly reviewed criteria outside the per-item maxima (e.g. OGE Russian literacy). */
  sharedManualPoints?: number;
  sourceUrl: string;
  notes: string;
  part1Count: number;
  part2Start: number | null;
}
