import type {
  CefrLevel,
  EnglishExercise,
  EnglishLesson,
  EnglishVocabItem,
} from '../data/englishTypes';
import type { WordSrsMap } from './englishSrs';

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function escapeRx(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pickDistractors(
  target: EnglishVocabItem,
  pool: EnglishVocabItem[],
  count: number,
  field: 'translation' | 'word',
): string[] {
  const targetVal = target[field].toLowerCase();
  const samePos = pool.filter(
    (item) =>
      item.id !== target.id &&
      item.partOfSpeech === target.partOfSpeech &&
      item[field].toLowerCase() !== targetVal,
  );
  const fallback = pool.filter(
    (item) => item.id !== target.id && item[field].toLowerCase() !== targetVal,
  );
  const source = samePos.length >= count + 2 ? samePos : fallback;
  const picks: string[] = [];
  const used = new Set<string>([targetVal]);
  for (const cand of shuffle(source)) {
    const val = cand[field];
    if (!used.has(val.toLowerCase())) {
      used.add(val.toLowerCase());
      picks.push(val);
    }
    if (picks.length >= count) break;
  }
  return picks;
}

/** Создаёт контекстное упражнение cloze из реального примера Oxford / куратора. */
function makeClozeExercise(item: EnglishVocabItem, idx: number): EnglishExercise | null {
  if (!item.example || item.example.length < 14) return null;
  const wordRx = new RegExp(`\\b${escapeRx(item.word)}(?:s|es|ed|ing)?\\b`, 'i');
  const match = item.example.match(wordRx);
  if (!match) return null;
  const exactForm = match[0];
  const masked = item.example.replace(wordRx, '___');
  if (masked === item.example) return null;

  return {
    id: `dyn_cloze_${item.id}_${idx}`,
    type: 'fill_blank',
    skill: 'vocab',
    vocabId: item.id,
    cefr: item.cefr,
    prompt: 'Впишите слово в контекст реального предложения',
    sentence: masked,
    answer: exactForm,
    accept: exactForm.toLowerCase() !== item.word.toLowerCase() ? [item.word] : [],
    hint: `Базовая форма: «${item.word.slice(0, 2)}…» (${item.partOfSpeech})`,
    translationRu: `Подсказка по смыслу: «${item.translation}»${item.exampleRu ? ` — ${item.exampleRu}` : ''}`,
    explanation: `${item.word} ${item.transcription} — ${item.translation}. Полная фраза: «${item.example}».`,
  };
}

function makeMcqEnToRu(item: EnglishVocabItem, pool: EnglishVocabItem[], idx: number): EnglishExercise {
  const distractors = pickDistractors(item, pool, 3, 'translation');
  const options = shuffle([item.translation, ...distractors]);
  return {
    id: `dyn_mc_ru_${item.id}_${idx}`,
    type: 'multiple_choice',
    skill: 'vocab',
    vocabId: item.id,
    cefr: item.cefr,
    prompt: 'Выберите точный перевод слова',
    sentence: `${item.word} ${item.transcription} (${item.partOfSpeech})`,
    audioText: item.word,
    options,
    correctIndex: options.indexOf(item.translation),
    explanation: `${item.word} — ${item.translation}.${item.verbForms ? ` Формы: ${item.verbForms}.` : ''}${item.example ? ` Пример: «${item.example}».` : ''}`,
  };
}

function makeListenExercise(item: EnglishVocabItem, pool: EnglishVocabItem[], idx: number): EnglishExercise {
  const distractors = pickDistractors(item, pool, 3, 'word');
  const options = shuffle([item.word, ...distractors]);
  return {
    id: `dyn_lis_${item.id}_${idx}`,
    type: 'listen',
    skill: 'listening',
    vocabId: item.id,
    cefr: item.cefr,
    prompt: 'Прослушайте слово и выберите верное написание',
    audioText: item.word,
    options,
    correctIndex: options.indexOf(item.word),
    explanation: `Прозвучало: ${item.word} ${item.transcription} — ${item.translation}.`,
  };
}

function makeTypeWordExercise(item: EnglishVocabItem, idx: number): EnglishExercise {
  return {
    id: `dyn_type_${item.id}_${idx}`,
    type: 'fill_blank',
    skill: 'vocab',
    vocabId: item.id,
    cefr: item.cefr,
    prompt: 'Напишите слово по-английски (активное воспроизведение)',
    sentence: '___',
    answer: item.word,
    hint: `Начинается на «${item.word.slice(0, 2)}», ${item.word.length} букв (${item.partOfSpeech})`,
    translationRu: `${item.translation}${item.verbForms ? ` (неправильный глагол: ${item.verbForms})` : ''}`,
    explanation: `${item.word} ${item.transcription} — ${item.translation}.${item.example ? ` Пример: «${item.example}».` : ''}`,
  };
}

function makeSpeakExercise(item: EnglishVocabItem, idx: number): EnglishExercise {
  const phrase = item.example && item.example.length <= 68 ? item.example : item.word;
  return {
    id: `dyn_spk_${item.id}_${idx}`,
    type: 'speak',
    skill: 'speaking',
    vocabId: item.id,
    cefr: item.cefr,
    prompt: 'Прослушайте и повторите вслух (метод теневого чтения)',
    phrase,
    transcription: phrase === item.word ? item.transcription : undefined,
    translationRu: phrase === item.word ? item.translation : `${item.word} — ${item.translation}`,
    explanation: `Ключевое слово: ${item.word} ${item.transcription} (${item.translation}). Регулярный повтор вслух закрепляет артикуляцию и беглость.`,
  };
}

function makeMatchExercise(items: EnglishVocabItem[], idx: number): EnglishExercise {
  return {
    id: `dyn_match_${idx}_${Date.now()}`,
    type: 'match_pairs',
    skill: 'vocab',
    cefr: items[0]?.cefr,
    prompt: 'Быстрая разминка: сопоставьте пары слово ↔ перевод',
    explanation: 'Быстрое извлечение из памяти укрепляет связь между формой и значением.',
    pairs: items.map((x) => ({ en: x.word, ru: x.translation })),
  };
}

export type DynamicSessionKind = 'new_words' | 'srs_review' | 'level_sprint';

export function buildDynamicVocabSession(
  kind: DynamicSessionKind,
  cefr: CefrLevel,
  pool: EnglishVocabItem[],
  srsMap: WordSrsMap,
  learnedIds: Set<string>,
): EnglishLesson {
  const today = new Date().toISOString().slice(0, 10);
  let targets: EnglishVocabItem[] = [];

  if (kind === 'new_words') {
    const fresh = pool.filter((x) => !srsMap[x.id] && !learnedIds.has(x.id));
    targets = (fresh.length >= 6 ? fresh : shuffle(pool)).slice(0, 8);
  } else if (kind === 'srs_review') {
    const due = pool.filter((x) => srsMap[x.id] && srsMap[x.id].dueDate <= today);
    const weak = pool
      .filter((x) => srsMap[x.id] && srsMap[x.id].lapses > 0)
      .sort((a, b) => (srsMap[b.id]?.lapses ?? 0) - (srsMap[a.id]?.lapses ?? 0));
    const merged: EnglishVocabItem[] = [];
    const seen = new Set<string>();
    for (const item of [...due, ...weak, ...shuffle(pool)]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= 8) break;
    }
    targets = merged;
  } else {
    targets = shuffle(pool).slice(0, 8);
  }

  const exercises: EnglishExercise[] = [];
  if (targets.length >= 4) {
    exercises.push(makeMatchExercise(targets.slice(0, 4), 0));
  }

  targets.forEach((item, idx) => {
    const roll = idx % 5;
    if (roll === 0) {
      exercises.push(makeMcqEnToRu(item, pool, idx));
    } else if (roll === 1) {
      exercises.push(makeClozeExercise(item, idx) ?? makeTypeWordExercise(item, idx));
    } else if (roll === 2) {
      exercises.push(makeListenExercise(item, pool, idx));
    } else if (roll === 3) {
      exercises.push(makeTypeWordExercise(item, idx));
    } else {
      exercises.push(makeSpeakExercise(item, idx));
    }
  });

  const titles: Record<DynamicSessionKind, string> = {
    new_words: `Новые слова ${cefr} (${targets.length} шт.)`,
    srs_review: `Умное повторение SRS (${cefr})`,
    level_sprint: `4-навыковый спринт ${cefr}`,
  };

  const descs: Record<DynamicSessionKind, string> = {
    new_words: 'Знакомство с частотной лексикой через контекст, слух, письмо и речь',
    srs_review: 'Адаптивная очередь интервального повторения и трудных слов',
    level_sprint: 'Чередование чтения, аудирования, контекста, письма и говорения',
  };

  return {
    id: `dyn_${kind}_${cefr}_${Date.now()}`,
    title: titles[kind],
    desc: descs[kind],
    xp: 30,
    exercises,
  };
}
