export type CefrLevel = 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type EnglishSkillKind = 'vocab' | 'grammar' | 'listening' | 'speaking';

export interface EnglishVocabItem {
  id: string;
  cefr: CefrLevel;
  word: string;
  transcription: string;
  partOfSpeech: string;
  translation: string;
  example: string;
  exampleRu: string;
  verbForms?: string;
}

export interface EnglishGrammarRule {
  title: string;
  formula?: string;
  explanation: string;
  examples: Array<{ en: string; ru: string; highlight?: string }>;
  commonMistake?: { wrong: string; right: string; why: string };
}

export interface EnglishMatchPair {
  en: string;
  ru: string;
}

export interface EnglishExerciseBase {
  id: string;
  prompt: string;
  explanation: string;
  skill?: EnglishSkillKind;
  vocabId?: string;
  cefr?: CefrLevel;
}

export interface TranslatePickExercise extends EnglishExerciseBase {
  type: 'translate_pick';
  direction: 'ru-en' | 'en-ru';
  sourceText: string;
  answerTokens: string[];
  distractors: string[];
  accept?: string[];
  audioText?: string;
}

export interface MultipleChoiceExercise extends EnglishExerciseBase {
  type: 'multiple_choice';
  sentence?: string;
  options: string[];
  correctIndex: number;
  audioText?: string;
}

export interface FillBlankExercise extends EnglishExerciseBase {
  type: 'fill_blank';
  sentence: string;
  answer: string;
  accept?: string[];
  hint?: string;
  translationRu: string;
}

export interface ListenExercise extends EnglishExerciseBase {
  type: 'listen';
  audioText: string;
  options: string[];
  correctIndex: number;
}

export interface MatchPairsExercise extends EnglishExerciseBase {
  type: 'match_pairs';
  pairs: EnglishMatchPair[];
}

export interface WordOrderExercise extends EnglishExerciseBase {
  type: 'word_order';
  translationRu: string;
  answerTokens: string[];
  distractors?: string[];
}

export interface SpeakExercise extends EnglishExerciseBase {
  type: 'speak';
  phrase: string;
  transcription?: string;
  translationRu: string;
}

export type EnglishExercise =
  | TranslatePickExercise
  | MultipleChoiceExercise
  | FillBlankExercise
  | ListenExercise
  | MatchPairsExercise
  | WordOrderExercise
  | SpeakExercise;

export interface EnglishLesson {
  id: string;
  title: string;
  desc: string;
  xp: number;
  exercises: EnglishExercise[];
}

export interface EnglishUnit {
  id: string;
  cefr: CefrLevel;
  title: string;
  subtitle: string;
  color: string;
  softBg: string;
  border: string;
  grammarGuide: EnglishGrammarRule[];
  vocab: EnglishVocabItem[];
  lessons: EnglishLesson[];
}

export interface PlacementQuestion {
  id: string;
  cefr: CefrLevel;
  prompt: string;
  sentence?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface EnglishSkillXp {
  vocab: number;
  grammar: number;
  listening: number;
  speaking: number;
}

export interface EnglishProgressState {
  xp: number;
  dailyXp: number;
  dailyDate: string;
  dailyGoal: number;
  streakDays: number;
  lastStudyDate: string | null;
  skillXp: EnglishSkillXp;
  completedLessons: Record<string, number>;
  learnedWordIds: string[];
  unlockedUnitIndex: number;
  hearts: number;
  softHearts: boolean;
  placementCefr: CefrLevel | null;
  accent: 'en-US' | 'en-GB';
}

export const ENGLISH_PROGRESS_KEY = 'spriq_english_progress_v1';

function todayStr(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayStr(d);
}

export function getDefaultEnglishProgress(): EnglishProgressState {
  return {
    xp: 0,
    dailyXp: 0,
    dailyDate: todayStr(),
    dailyGoal: 50,
    streakDays: 0,
    lastStudyDate: null,
    skillXp: { vocab: 0, grammar: 0, listening: 0, speaking: 0 },
    completedLessons: {},
    learnedWordIds: [],
    unlockedUnitIndex: 0,
    hearts: 5,
    softHearts: true,
    placementCefr: null,
    accent: 'en-US',
  };
}

export function loadEnglishProgress(): EnglishProgressState {
  try {
    const raw = window.localStorage.getItem(ENGLISH_PROGRESS_KEY);
    if (!raw) return getDefaultEnglishProgress();
    const parsed = JSON.parse(raw) as Partial<EnglishProgressState>;
    const today = todayStr();
    const last = parsed.lastStudyDate ?? null;
    const streakAlive = last === today || last === yesterdayStr();
    return {
      ...getDefaultEnglishProgress(),
      ...parsed,
      dailyXp: parsed.dailyDate === today ? (parsed.dailyXp ?? 0) : 0,
      dailyDate: today,
      streakDays: streakAlive ? (parsed.streakDays ?? 0) : 0,
      lastStudyDate: last,
      skillXp: {
        vocab: parsed.skillXp?.vocab ?? 0,
        grammar: parsed.skillXp?.grammar ?? 0,
        listening: parsed.skillXp?.listening ?? 0,
        speaking: parsed.skillXp?.speaking ?? 0,
      },
      softHearts: parsed.softHearts ?? true,
      completedLessons: parsed.completedLessons ?? {},
      learnedWordIds: Array.isArray(parsed.learnedWordIds) ? parsed.learnedWordIds : [],
    };
  } catch {
    return getDefaultEnglishProgress();
  }
}

export function saveEnglishProgress(state: EnglishProgressState): void {
  try {
    window.localStorage.setItem(ENGLISH_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function recordEnglishStudyStreak(prev: EnglishProgressState): Pick<EnglishProgressState, 'streakDays' | 'lastStudyDate'> {
  const today = todayStr();
  if (prev.lastStudyDate === today) {
    return { streakDays: Math.max(1, prev.streakDays), lastStudyDate: today };
  }
  if (prev.lastStudyDate === yesterdayStr()) {
    return { streakDays: prev.streakDays + 1, lastStudyDate: today };
  }
  return { streakDays: 1, lastStudyDate: today };
}

/** Нормализует строку ответа для терпимой проверки. */
export function normalizeEnglishAnswer(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[.,!?;:"()—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Расстояние Левенштейна для определения опечаток в 1–2 символа. */
export function levenshteinDistance(a: string, b: string): number {
  const s = a.length;
  const t = b.length;
  if (s === 0) return t;
  if (t === 0) return s;
  const prev = Array.from({ length: t + 1 }, (_, i) => i);
  const curr = new Array<number>(t + 1);
  for (let i = 1; i <= s; i++) {
    curr[0] = i;
    for (let j = 1; j <= t; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t; j++) prev[j] = curr[j];
  }
  return prev[t];
}

export function evaluateTypedEnglish(
  userInput: string,
  expected: string,
  accept: string[] = [],
  allowSpellingTolerance = true,
): { ok: boolean; almost: boolean; matchedTarget: string } {
  const userNorm = normalizeEnglishAnswer(userInput);
  const candidates = [expected, ...accept].map(normalizeEnglishAnswer).filter(Boolean);
  if (!userNorm) return { ok: false, almost: false, matchedTarget: expected };
  if (candidates.includes(userNorm)) {
    return { ok: true, almost: false, matchedTarget: expected };
  }
  if (!allowSpellingTolerance) return { ok:false, almost:false, matchedTarget:expected };
  for (const cand of candidates) {
    const dist = levenshteinDistance(userNorm, cand);
    const maxTypo = cand.length >= 6 ? 2 : 1;
    if (cand.length >= 4 && dist <= maxTypo) {
      return { ok: true, almost: true, matchedTarget: expected };
    }
  }
  return { ok: false, almost: false, matchedTarget: expected };
}

/** Простая доля совпадения слов при распознавании речи (0..1). */
export function scoreSpeechSimilarity(spoken: string, target: string): number {
  const a = normalizeEnglishAnswer(spoken).split(' ').filter(Boolean);
  const b = normalizeEnglishAnswer(target).split(' ').filter(Boolean);
  if (b.length === 0) return 0;
  if (a.length === 0) return 0;
  let hits = 0;
  for (const word of b) {
    if (a.some((sw) => sw === word || (word.length >= 4 && levenshteinDistance(sw, word) <= 1))) {
      hits += 1;
    }
  }
  return hits / b.length;
}

// === Улучшенный Web Speech API (кэш голосов + остановка + цепочки диалогов) ===
let cachedVoices: SpeechSynthesisVoice[] = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const refresh = () => {
    try {
      cachedVoices = window.speechSynthesis.getVoices();
    } catch {
      cachedVoices = [];
    }
  };
  refresh();
  if (typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', refresh);
  }
}

function pickEnglishVoice(lang: 'en-US' | 'en-GB'): SpeechSynthesisVoice | undefined {
  const list = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
  const exact = list.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
  if (exact) return exact;
  const prefix = list.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  return prefix;
}

export function stopEnglishSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakEnglish(
  text: string,
  rate = 1,
  lang: 'en-US' | 'en-GB' = 'en-US',
  onEnd?: () => void,
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = rate;
    const match = pickEnglishVoice(lang);
    if (match) utter.voice = match;
    if (onEnd) {
      utter.onend = onEnd;
      utter.onerror = onEnd;
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function isSpeechRecognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function recognizeEnglishOnce(
  lang: 'en-US' | 'en-GB',
  onResult: (transcript: string) => void,
  onError: (reason: string) => void,
): () => void {
  const w = window as unknown as Record<string, new () => {
    lang: string;
    interimResults: boolean;
    maxAlternatives: number;
    onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  }>;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    onError('Браузер не поддерживает распознавание речи');
    return () => undefined;
  }
  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (e) => {
    const t = e.results?.[0]?.[0]?.transcript ?? '';
    onResult(t);
  };
  rec.onerror = (e) => {
    onError(e.error === 'not-allowed' ? 'Доступ к микрофону запрещён' : `Ошибка микрофона: ${e.error}`);
  };
  try {
    rec.start();
  } catch {
    onError('Не удалось запустить микрофон');
  }
  return () => {
    try {
      rec.stop();
    } catch {
      // ignore
    }
  };
}
