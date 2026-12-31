export type WorldLangId = 'en' | 'de' | 'fr' | 'es' | 'zh';

export type LangAccentOption = {
  code: string;
  label: string;
  short: string;
};

export interface WorldLangMeta {
  id: WorldLangId;
  name: string;
  nativeName: string;
  codeBadge: string;
  frameworkLabel: string; // 'CEFR A0–C2' | 'CEFR A0–C1' | 'HSK 1–6'
  tagline: string;
  accentColor: string;
  softBg: string;
  border: string;
  accents: LangAccentOption[];
  specialDrillTitle?: string;
  specialDrillDesc?: string;
  levels: string[];
}

export interface WorldVocabItem {
  id: string;
  level: string;
  word: string;
  reading?: string; // транскрипция / пиньинь
  article?: string; // der/die/das, le/la, el/la
  gender?: 'm' | 'f' | 'n';
  measureWord?: string; // китайские счётные слова: 个, 本, 杯…
  radical?: string; // ключ иероглифа
  tonePattern?: string; // напр. "1-3"
  topic?: string;
  pos: string;
  ru: string;
  example: string;
  exampleRu: string;
  verbForms?: string;
}

export interface WorldGrammarRule {
  title: string;
  formula?: string;
  explanation: string;
  examples: Array<{ target: string; ru: string; reading?: string }>;
  commonMistake?: { wrong: string; right: string; why: string };
}

export interface WorldReadingQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface WorldReadingPassage {
  id: string;
  level: string;
  title: string;
  genre: string;
  text: string;
  reading?: string; // пиньинь для китайского
  translationRu: string;
  glossary: Array<{ term: string; ru: string }>;
  questions: WorldReadingQuestion[];
}

export interface WorldWritingPrompt {
  id: string;
  level: string;
  title: string;
  scenario: string;
  minWords: number;
  targetKeywords: string[]; // обязательные маркеры/конструкции (проверяются автоматически)
  rubricChecklist: string[];
  modelAnswer: string;
  modelTranslationRu: string;
}

export interface WorldDialogueLine {
  speaker: 'A' | 'B';
  name: string;
  text: string;
  reading?: string;
  ru: string;
}

export interface WorldDialogue {
  id: string;
  level: string;
  title: string;
  situation: string;
  keyPhrases: Array<{ text: string; reading?: string; ru: string }>;
  lines: WorldDialogueLine[];
}

export interface WorldChoiceExercise {
  id: string;
  type: 'choice' | 'listen';
  prompt: string;
  targetText?: string;
  reading?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface WorldFillExercise {
  id: string;
  type: 'fill';
  prompt: string;
  sentence: string; // содержит ___
  answer: string;
  accept?: string[];
  translationRu: string;
  hint?: string;
  explanation: string;
}

export interface WorldOrderExercise {
  id: string;
  type: 'order';
  prompt: string;
  translationRu: string;
  tokens: string[];
  distractors?: string[];
  explanation: string;
}

export interface WorldMatchExercise {
  id: string;
  type: 'match';
  prompt: string;
  pairs: Array<{ target: string; ru: string; reading?: string }>;
  explanation: string;
}

export interface WorldSpeakExercise {
  id: string;
  type: 'speak';
  prompt: string;
  phrase: string;
  reading?: string;
  translationRu: string;
  explanation: string;
}

export type WorldExercise =
  | WorldChoiceExercise
  | WorldFillExercise
  | WorldOrderExercise
  | WorldMatchExercise
  | WorldSpeakExercise;

export interface WorldLesson {
  id: string;
  title: string;
  desc: string;
  xp: number;
  exercises: WorldExercise[];
}

export interface WorldLevelUnit {
  id: string;
  level: string;
  title: string;
  subtitle: string;
  color: string;
  softBg: string;
  border: string;
  grammarGuide: WorldGrammarRule[];
  lessons: WorldLesson[];
}

export interface WorldPlacementQuestion {
  id: string;
  level: string;
  prompt: string;
  sentence?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface WorldSpecialDrillItem {
  id: string;
  prompt: string;
  word: string;
  reading?: string;
  ru: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  badgeColor?: string;
}

export interface WorldLanguagePack {
  meta: WorldLangMeta;
  units: WorldLevelUnit[];
  dialogues: WorldDialogue[];
  readings: WorldReadingPassage[];
  writings: WorldWritingPrompt[];
  placement: WorldPlacementQuestion[];
  specialDrill?: WorldSpecialDrillItem[];
  themeVocab?: WorldVocabItem[];
  vocabUrl: string;
}

export interface WorldLangProgress {
  xp: number;
  dailyXp: number;
  dailyDate: string;
  dailyGoal: number;
  streakDays: number;
  lastStudyDate: string | null;
  completedLessons: Record<string, number>;
  completedReadings: string[];
  completedWritings: string[];
  learnedWordIds: string[];
  unlockedUnitIndex: number;
  placementLevel: string | null;
  accentCode: string;
  showReading: boolean; // для пиньинь/транскрипции
}

export const WORLD_LANGS_META: WorldLangMeta[] = [
  {
    id: 'en',
    name: 'Английский',
    nativeName: 'English',
    codeBadge: 'EN',
    frameworkLabel: 'CEFR A0–C2',
    tagline: '8 501 слово, 49 правил, чтение, письмо, диалоги и речь',
    accentColor: '#0b5d6b',
    softBg: 'rgba(11, 93, 107, 0.10)',
    border: 'rgba(11, 93, 107, 0.30)',
    accents: [
      { code: 'en-US', label: 'США (en-US)', short: 'US' },
      { code: 'en-GB', label: 'Британия (en-GB)', short: 'UK' },
    ],
    levels: ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  },
  {
    id: 'de',
    name: 'Немецкий',
    nativeName: 'Deutsch',
    codeBadge: 'DE',
    frameworkLabel: 'CEFR A0–C1',
    tagline: 'Род и артикли der/die/das, 4 падежа, порядок слов V2 и практика речи',
    accentColor: '#b45309',
    softBg: 'rgba(180, 83, 9, 0.10)',
    border: 'rgba(180, 83, 9, 0.30)',
    accents: [
      { code: 'de-DE', label: 'Германия (de-DE)', short: 'DE' },
      { code: 'de-AT', label: 'Австрия (de-AT)', short: 'AT' },
    ],
    specialDrillTitle: 'Тренажёр der / die / das',
    specialDrillDesc: 'Определение рода немецких существительных по суффиксам и семантике',
    levels: ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'],
  },
  {
    id: 'fr',
    name: 'Французский',
    nativeName: 'Français',
    codeBadge: 'FR',
    frameworkLabel: 'CEFR A0–C1',
    tagline: 'Род le/la, связывание (liaison), Passé Composé vs Imparfait и живые диалоги',
    accentColor: '#1d4ed8',
    softBg: 'rgba(29, 78, 216, 0.10)',
    border: 'rgba(29, 78, 216, 0.30)',
    accents: [
      { code: 'fr-FR', label: 'Франция (fr-FR)', short: 'FR' },
      { code: 'fr-CA', label: 'Канада (fr-CA)', short: 'CA' },
    ],
    specialDrillTitle: 'Тренажёр le / la и liaison',
    specialDrillDesc: 'Род французских существительных, частичные артикли и непроизносимые окончания',
    levels: ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'],
  },
  {
    id: 'es',
    name: 'Испанский',
    nativeName: 'Español',
    codeBadge: 'ES',
    frameworkLabel: 'CEFR A0–C1',
    tagline: 'Глаголы ser/estar, предлоги por/para, Indefinido/Imperfecto и произношение',
    accentColor: '#be123c',
    softBg: 'rgba(190, 18, 60, 0.10)',
    border: 'rgba(190, 18, 60, 0.30)',
    accents: [
      { code: 'es-ES', label: 'Испания (es-ES)', short: 'ES' },
      { code: 'es-MX', label: 'Латинская Америка (es-MX)', short: 'MX' },
    ],
    specialDrillTitle: 'Тренажёр ser/estar и por/para',
    specialDrillDesc: 'Выбор правильной пары в реальных контекстах',
    levels: ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'],
  },
  {
    id: 'zh',
    name: 'Китайский',
    nativeName: '中文 (普通话)',
    codeBadge: 'ZH',
    frameworkLabel: 'HSK 1–6',
    tagline: 'Иероглифы, пиньинь с цветовой разметкой тонов, ключи и счётные слова',
    accentColor: '#0f766e',
    softBg: 'rgba(15, 118, 110, 0.10)',
    border: 'rgba(15, 118, 110, 0.30)',
    accents: [
      { code: 'zh-CN', label: 'Путунхуа (zh-CN)', short: 'CN' },
      { code: 'zh-TW', label: 'Тайвань (zh-TW)', short: 'TW' },
    ],
    specialDrillTitle: 'Тренажёр тонов и счётных слов',
    specialDrillDesc: 'Распознавание 4 тонов пиньиня и выбор правильных счётных слов (个, 本, 杯, 张)',
    levels: ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'],
  },
];

export const TONE_COLORS: Record<string, string> = {
  '1': '#dc2626', // высокий ровный — красный
  '2': '#d97706', // восходящий — янтарный
  '3': '#059669', // нисходяще-восходящий — зелёный
  '4': '#2563eb', // нисходящий — синий
  '5': '#64748b', // нейтральный — серый
};

export const GENDER_COLORS: Record<'m' | 'f' | 'n', { color: string; bg: string; label: string }> = {
  m: { color: '#1d4ed8', bg: 'rgba(29,78,216,0.12)', label: 'муж. р.' },
  f: { color: '#be123c', bg: 'rgba(190,18,60,0.12)', label: 'жен. р.' },
  n: { color: '#059669', bg: 'rgba(5,150,105,0.12)', label: 'ср. р.' },
};
