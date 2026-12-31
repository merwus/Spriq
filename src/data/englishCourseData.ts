import { scenarioMaterials } from './englishScenarios.ts';
import { sourceLesson } from './englishSourceWorkshops.ts';
import { englishRoleDrills } from './englishSpeechStudio.ts';
import { englishTransfer } from './englishTransfer.ts';
import {
  ENGLISH_EXTRA_GRAMMAR,
  ENGLISH_SPEAKING_LESSONS,
} from './languages/englishExtraContent.ts';
import type { CefrLevel, EnglishUnit, EnglishVocabItem, PlacementQuestion } from './englishTypes.ts';
import { ENGLISH_UNITS_A } from './englishUnitsA.ts';
import { ENGLISH_UNITS_BC } from './englishUnitsBC.ts';

export * from './englishTypes.ts';

// Append rather than replace existing lessons: saved progress continues to use the original IDs.
export const ENGLISH_UNITS: EnglishUnit[] = [...ENGLISH_UNITS_A, ...ENGLISH_UNITS_BC].map((unit) => {
  const studio = scenarioMaterials(unit.cefr);
  const speaking = ENGLISH_SPEAKING_LESSONS.filter(e => e.cefr === unit.cefr)
    .map(({lesson}) => ({...lesson, exercises:[...lesson.exercises, ...englishRoleDrills(unit.cefr), studio.spoken]}));
  return {
    ...unit,
    vocab: [...unit.vocab, ...studio.vocab],
    grammarGuide: [...unit.grammarGuide, ...(ENGLISH_EXTRA_GRAMMAR[unit.cefr] ?? []), studio.grammar],
    lessons: [...unit.lessons.map(l => ({...l, exercises:[...l.exercises, ...englishTransfer(l.id)]})), ...speaking, studio.lesson, sourceLesson(unit.cefr)],
  };
});

export const ALL_ENGLISH_VOCAB: EnglishVocabItem[] = ENGLISH_UNITS.flatMap((u) => u.vocab);

export const CEFR_ORDER: CefrLevel[] = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const TOTAL_ENGLISH_LESSONS = ENGLISH_UNITS.reduce((s, u) => s + u.lessons.length, 0);

const placementItems: PlacementQuestion[] = [
  {
    id: 'pl_1',
    cefr: 'A0',
    prompt: 'Выберите правильную форму глагола to be',
    sentence: 'They ___ my friends.',
    options: ['am', 'is', 'are', 'be'],
    correctIndex: 2,
    explanation: 'С подлежащим they используется are.',
  },
  {
    id: 'pl_2',
    cefr: 'A0',
    prompt: 'Выберите верный артикль',
    sentence: 'This is ___ apple.',
    options: ['a', 'an', 'are', '—'],
    correctIndex: 1,
    explanation: 'Слово apple начинается с гласного звука → an.',
  },
  {
    id: 'pl_3',
    cefr: 'A1',
    prompt: 'Выберите правильный вопрос в Present Simple',
    options: ['Does he works here?', 'Does he work here?', 'Do he work here?', 'Is he work here?'],
    correctIndex: 1,
    explanation: 'После does основной глагол ставится без -s.',
  },
  {
    id: 'pl_4',
    cefr: 'A1',
    prompt: 'Подберите предлоги времени',
    sentence: 'The class starts ___ 10:00 ___ Tuesday.',
    options: ['on / in', 'at / on', 'in / at', 'at / in'],
    correctIndex: 1,
    explanation: 'Точное время → at, день недели → on.',
  },
  {
    id: 'pl_5',
    cefr: 'A2',
    prompt: 'Выберите верную форму Past Simple',
    sentence: 'I didn’t ___ him yesterday.',
    options: ['saw', 'see', 'seen', 'seeing'],
    correctIndex: 1,
    explanation: 'После didn’t всегда идёт базовая форма глагола.',
  },
  {
    id: 'pl_6',
    cefr: 'A2',
    prompt: 'Выберите правильное сравнение',
    sentence: 'This route is ___ than the highway.',
    options: ['more short', 'shorter', 'shortest', 'shortly'],
    correctIndex: 1,
    explanation: 'Односложное short образует сравнение через -er.',
  },
  {
    id: 'pl_7',
    cefr: 'B1',
    prompt: 'Выберите правильную пару для длительного действия',
    sentence: 'She has been living here ___ 2019.',
    options: ['for', 'since', 'ago', 'from'],
    correctIndex: 1,
    explanation: 'Точка отсчёта в прошлом (2019) требует since.',
  },
  {
    id: 'pl_8',
    cefr: 'B1',
    prompt: 'Выберите 2nd Conditional',
    sentence: 'If I ___ more free time, I would learn chess.',
    options: ['have', 'will have', 'had', 'am having'],
    correctIndex: 2,
    explanation: 'Во 2-м типе условия после if ставится Past Simple.',
  },
  {
    id: 'pl_9',
    cefr: 'B2',
    prompt: 'Выберите отрицательную дедукцию в прошлом',
    sentence: 'He ___ left the office — his coat is still here.',
    options: ["mustn't have", "can't have", "won't have", "doesn't have"],
    correctIndex: 1,
    explanation: '«Не может быть, чтобы» о прошлом — can’t have + V3.',
  },
  {
    id: 'pl_10',
    cefr: 'B2',
    prompt: 'Что означает слово «actually»?',
    options: ['актуально', 'на самом деле', 'срочно', 'осторожно'],
    correctIndex: 1,
    explanation: 'Классический «ложный друг переводчика».',
  },
  {
    id: 'pl_11',
    cefr: 'C1',
    prompt: 'Выберите корректную инверсию',
    options: [
      'Never I have witnessed such calm.',
      'Never have I witnessed such calm.',
      'Never did I witnessed such calm.',
      'Never I witnessed such calm.',
    ],
    correctIndex: 1,
    explanation: 'После Never в начале предложения требуется инверсия вспомогательного глагола.',
  },
  {
    id: 'pl_12',
    cefr: 'C1',
    prompt: 'Выберите Mandative Subjunctive',
    sentence: 'The committee insists that every candidate ___ notified.',
    options: ['is', 'was', 'be', 'being'],
    correctIndex: 2,
    explanation: 'После insist that в формальном стиле сохраняется инфинитив be.',
  },
  {
    id: 'pl_13',
    cefr: 'C2',
    prompt: 'Завершите оборот уступки',
    sentence: '___ as I admire the draft, the premise remains untenable.',
    options: ['Very', 'Much', 'So', 'Quite'],
    correctIndex: 1,
    explanation: 'Устойчивый формальный оборот C2: Much as I admire…',
  },
  {
    id: 'pl_14',
    cefr: 'C2',
    prompt: 'Выберите точное значение слова «tacit»',
    options: ['сухо-резкий', 'негласный / молчаливый', 'мимолётный', 'беспрецедентный'],
    correctIndex: 1,
    explanation: 'Tacit approval — негласное одобрение.',
  },
];

// Preserve question and answer identities while avoiding the old “always choose the second option” cue.
const placementOrder = [2,0,3,1,2,3,0,2,1,3,0,1,3,2];
export const PLACEMENT_TEST_QUESTIONS = placementItems.map((item,i) => {
  const options = [...item.options];
  const [answer] = options.splice(item.correctIndex,1);
  const correctIndex = placementOrder[i % placementOrder.length];
  options.splice(correctIndex,0,answer);
  return {...item, options, correctIndex};
});

/** Определяет рекомендуемый стартовый индекс модуля по результатам теста. */
export function evaluatePlacementLevel(scoreByCefr: Record<CefrLevel, number>): {
  cefr: CefrLevel;
  unitIndex: number;
} {
  let highestPassed = 0;
  for (let i = 0; i < CEFR_ORDER.length; i++) {
    const lvl = CEFR_ORDER[i];
    if ((scoreByCefr[lvl] ?? 0) >= 2) {
      highestPassed = i;
    } else if ((scoreByCefr[lvl] ?? 0) === 1 && i === highestPassed + 1) {
      // Если ответил на 1 из 2 на следующем уровне — оставляем этот уровень как стартовый для изучения
      return { cefr: lvl, unitIndex: i };
    } else {
      return { cefr: lvl, unitIndex: i };
    }
  }
  const last = CEFR_ORDER.length - 1;
  return { cefr: CEFR_ORDER[last], unitIndex: last };
}
