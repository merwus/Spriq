export type CefrLevel = 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface EnglishVocabItem {
  id: string;
  cefr: CefrLevel;
  word: string;
  transcription: string;
  partOfSpeech: string;
  translation: string;
  example: string;
  exampleRu: string;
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
}

export interface TranslatePickExercise extends EnglishExerciseBase {
  type: 'translate_pick';
  direction: 'ru-en' | 'en-ru';
  sourceText: string;
  answerTokens: string[];
  distractors: string[];
  /** Альтернативные допустимые варианты строки (нормализуются без пунктуации). */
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
  /** Текст с пропуском вида `___`. */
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

export type EnglishExercise =
  | TranslatePickExercise
  | MultipleChoiceExercise
  | FillBlankExercise
  | ListenExercise
  | MatchPairsExercise
  | WordOrderExercise;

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

export interface EnglishProgressState {
  xp: number;
  dailyXp: number;
  dailyDate: string;
  dailyGoal: number;
  completedLessons: Record<string, number>;
  learnedWordIds: string[];
  unlockedUnitIndex: number;
  hearts: number;
  placementCefr: CefrLevel | null;
  accent: 'en-US' | 'en-GB';
}

export const ENGLISH_PROGRESS_KEY = 'spriq_english_progress_v1';

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDefaultEnglishProgress(): EnglishProgressState {
  return {
    xp: 0,
    dailyXp: 0,
    dailyDate: todayStr(),
    dailyGoal: 50,
    completedLessons: {},
    learnedWordIds: [],
    unlockedUnitIndex: 0,
    hearts: 5,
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
    return {
      ...getDefaultEnglishProgress(),
      ...parsed,
      dailyXp: parsed.dailyDate === today ? (parsed.dailyXp ?? 0) : 0,
      dailyDate: today,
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

/** Нормализует строку ответа для терпимой проверки (регистр, лишние пробелы, пунктуация, апострофы). */
export function normalizeEnglishAnswer(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[.,!?;:"()—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Озвучивает английскую фразу через встроенный синтезатор речи браузера (Web Speech API). */
export function speakEnglish(text: string, rate = 1, lang: 'en-US' | 'en-GB' = 'en-US'): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (match) utter.voice = match;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}
