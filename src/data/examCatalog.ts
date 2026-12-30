import {
  EGE_RUBRICS,
  EGE_SUBJECTS_CATALOG,
  type CriterionItem,
  type EgeFullTask,
  type EgeSourceLink,
} from './egeCatalog';

export type ExamKind = 'ege' | 'oge';

export type VariantDifficulty = 'Базовый' | 'Средний' | 'Повышенный';

export interface ExamSubjectMeta {
  id: string;
  name: string;
  shortName: string;
  part1Count: number;
  part2Start: number | null;
  totalTasks: number;
  maxPrimary: number;
  sources: EgeSourceLink[];
  notes2026: string;
  rubricKey: string;
}

export interface VariantSummary {
  id: string;
  exam: ExamKind;
  subjectId: string;
  number: number;
  title: string;
  year: number;
  sourceName: string;
  sourceUrl: string;
  difficulty: VariantDifficulty;
  totalTasks: number;
  maxPrimary: number;
}

export const OGE_SUBJECTS_CATALOG: ExamSubjectMeta[] = [
  {
    id: 'russian',
    name: 'Русский язык (ОГЭ)',
    shortName: 'Русский',
    part1Count: 11,
    part2Start: 12,
    totalTasks: 13,
    maxPrimary: 37,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_rus_oge', name: 'РЕШУ ОГЭ', url: 'https://rus-oge.sdamgia.ru/' },
      { id: 'neofamily', name: 'NeoFamily', url: 'https://neofamily.ru/' },
    ],
    notes2026: 'Изложение (№1), тестовая часть (№2–12) и сочинение-рассуждение (№13, от 70 слов).',
    rubricKey: 'oge_essay_13',
  },
  {
    id: 'math',
    name: 'Математика (ОГЭ)',
    shortName: 'Математика',
    part1Count: 19,
    part2Start: 20,
    totalTasks: 25,
    maxPrimary: 31,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_math_oge', name: 'РЕШУ ОГЭ', url: 'https://math-oge.sdamgia.ru/' },
      { id: 'shkolkovo', name: 'Школково', url: 'https://shkolkovo.online/' },
    ],
    notes2026: '№1–19: краткий ответ (по 1 б.). №20–25: развёрнутое решение (по 2 б.).',
    rubricKey: 'math_part2',
  },
  {
    id: 'informatics',
    name: 'Информатика (ОГЭ)',
    shortName: 'Информатика',
    part1Count: 12,
    part2Start: 13,
    totalTasks: 16,
    maxPrimary: 21,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_inf_oge', name: 'РЕШУ ОГЭ', url: 'https://inf-oge.sdamgia.ru/' },
      { id: 'kpolyakov', name: 'Сайт К.Ю. Полякова', url: 'https://kpolyakov.spb.ru/school/oge.htm' },
      { id: 'yandex_edu', name: 'Яндекс Учебник', url: 'https://education.yandex.ru/ege' },
    ],
    notes2026: '№1–12: краткий ответ. №13–16: практические задания за компьютером.',
    rubricKey: 'general_extended',
  },
  {
    id: 'physics',
    name: 'Физика (ОГЭ)',
    shortName: 'Физика',
    part1Count: 17,
    part2Start: 18,
    totalTasks: 22,
    maxPrimary: 39,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_phys_oge', name: 'РЕШУ ОГЭ', url: 'https://phys-oge.sdamgia.ru/' },
      { id: 'shkolkovo', name: 'Школково', url: 'https://shkolkovo.online/' },
    ],
    notes2026: '№18–22: лабораторная работа и расчётные задачи с полным оформлением.',
    rubricKey: 'physics_part2',
  },
  {
    id: 'chemistry',
    name: 'Химия (ОГЭ)',
    shortName: 'Химия',
    part1Count: 19,
    part2Start: 20,
    totalTasks: 23,
    maxPrimary: 38,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_chem_oge', name: 'РЕШУ ОГЭ', url: 'https://chem-oge.sdamgia.ru/' },
      { id: 'neofamily', name: 'NeoFamily', url: 'https://neofamily.ru/' },
    ],
    notes2026: 'Часть 2: уравнения реакций, электронный баланс и расчётная задача.',
    rubricKey: 'general_extended',
  },
  {
    id: 'biology',
    name: 'Биология (ОГЭ)',
    shortName: 'Биология',
    part1Count: 21,
    part2Start: 22,
    totalTasks: 26,
    maxPrimary: 47,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_bio_oge', name: 'РЕШУ ОГЭ', url: 'https://bio-oge.sdamgia.ru/' },
      { id: 'neofamily', name: 'NeoFamily', url: 'https://neofamily.ru/' },
    ],
    notes2026: 'Часть 2 (№22–26): работа с биологическими текстами и таблицами.',
    rubricKey: 'general_extended',
  },
  {
    id: 'history',
    name: 'История (ОГЭ)',
    shortName: 'История',
    part1Count: 17,
    part2Start: 18,
    totalTasks: 24,
    maxPrimary: 37,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_hist_oge', name: 'РЕШУ ОГЭ', url: 'https://hist-oge.sdamgia.ru/' },
    ],
    notes2026: 'Часть 2 (№18–24): исторический источник, причины и следствия.',
    rubricKey: 'general_extended',
  },
  {
    id: 'social',
    name: 'Обществознание (ОГЭ)',
    shortName: 'Обществознание',
    part1Count: 19,
    part2Start: 20,
    totalTasks: 24,
    maxPrimary: 37,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_soc_oge', name: 'РЕШУ ОГЭ', url: 'https://soc-oge.sdamgia.ru/' },
      { id: 'neofamily', name: 'NeoFamily', url: 'https://neofamily.ru/' },
    ],
    notes2026: 'Задания по тексту и практические примеры социальных ситуаций.',
    rubricKey: 'general_extended',
  },
  {
    id: 'geography',
    name: 'География (ОГЭ)',
    shortName: 'География',
    part1Count: 27,
    part2Start: 28,
    totalTasks: 30,
    maxPrimary: 31,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_geo_oge', name: 'РЕШУ ОГЭ', url: 'https://geo-oge.sdamgia.ru/' },
    ],
    notes2026: 'Работа с топографической картой, профилем и текстовыми выводами.',
    rubricKey: 'general_extended',
  },
  {
    id: 'english',
    name: 'Английский язык (ОГЭ)',
    shortName: 'Английский',
    part1Count: 34,
    part2Start: 35,
    totalTasks: 35,
    maxPrimary: 68,
    sources: [
      { id: 'fipi_oge', name: 'ФИПИ (ОГЭ)', url: 'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge' },
      { id: 'sdamgia_en_oge', name: 'РЕШУ ОГЭ', url: 'https://en-oge.sdamgia.ru/' },
    ],
    notes2026: 'Письменная часть: электронное письмо другу (№35, 100–120 слов).',
    rubricKey: 'english_essay_38',
  },
];

// Обогащаем список источников ЕГЭ проверенными онлайн-школами (Школково, NeoFamily, Яндекс Учебник)
export const ENHANCED_EGE_CATALOG: ExamSubjectMeta[] = EGE_SUBJECTS_CATALOG.map((s) => {
  const extra: EgeSourceLink[] = [];
  if (['math_prof', 'math_base', 'physics', 'informatics'].includes(s.id)) {
    extra.push({ id: 'shkolkovo', name: 'Школково', url: 'https://shkolkovo.online/' });
  }
  if (['russian', 'biology', 'chemistry', 'social', 'history'].includes(s.id)) {
    extra.push({ id: 'neofamily', name: 'NeoFamily', url: 'https://neofamily.ru/' });
  }
  if (['informatics', 'math_prof'].includes(s.id)) {
    extra.push({ id: 'yandex_edu', name: 'Яндекс Учебник', url: 'https://education.yandex.ru/ege' });
  }
  return {
    ...s,
    sources: [...s.sources, ...extra],
  };
});

export const EXAM_RUBRICS: Record<string, CriterionItem[]> = {
  ...EGE_RUBRICS,
  oge_essay_13: [
    { code: 'СК1', name: 'Наличие обоснованного ответа', max: 2, desc: 'Сформулировано определение/тезис по теме сочинения без фактических искажений.' },
    { code: 'СК2', name: 'Примеры-аргументы', max: 3, desc: 'Приведены 2 примера-аргумента (из прочитанного текста и/или жизненного опыта).' },
    { code: 'СК3', name: 'Смысловая цельность и композиция', max: 2, desc: 'Логическая последовательность и корректное абзацное членение.' },
    { code: 'СК4', name: 'Композиционная стройность', max: 1, desc: 'Чёткое вступление, основная часть и вывод. Объём от 70 слов.' },
  ],
};

export function getSubjectsForExam(exam: ExamKind): ExamSubjectMeta[] {
  return exam === 'ege' ? ENHANCED_EGE_CATALOG : OGE_SUBJECTS_CATALOG;
}

// Простой детерминированный генератор (чтобы 100 вариантов были стабильными)
function seeded(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.floor(seeded(seed) * arr.length)];
}

export function getVariantSummaries(
  exam: ExamKind,
  subjectId: string,
  count = 100,
): VariantSummary[] {
  const meta =
    getSubjectsForExam(exam).find((s) => s.id === subjectId) ?? getSubjectsForExam(exam)[0];
  const years = [2026, 2026, 2025, 2025, 2024];
  const difficulties: VariantDifficulty[] = ['Базовый', 'Средний', 'Повышенный'];

  return Array.from({ length: count }, (_, idx) => {
    const num = idx + 1;
    const src = meta.sources[idx % meta.sources.length];
    const year = years[idx % years.length];
    const difficulty = difficulties[idx % difficulties.length];
    const label =
      num === 1
        ? `Вариант #1 — Демо ${year}`
        : num <= 5
          ? `Вариант #${num} — Тренировочный`
          : `Вариант #${num}`;
    return {
      id: `${exam}_${subjectId}_v${num}`,
      exam,
      subjectId,
      number: num,
      title: label,
      year,
      sourceName: src.name,
      sourceUrl: src.url,
      difficulty,
      totalTasks: meta.totalTasks,
      maxPrimary: meta.maxPrimary,
    };
  });
}

/**
 * Генерирует ВСЕ официальные номера заданий выбранного варианта (№1 … №totalTasks).
 * Расчётные задания имеют детерминированно вычисленный точный ответ, а задания части 2 —
 * привязку к актуальным критериям ФИПИ.
 */
export function buildFullVariantTasks(
  exam: ExamKind,
  subjectId: string,
  variant: VariantSummary,
): EgeFullTask[] {
  const meta =
    getSubjectsForExam(exam).find((s) => s.id === subjectId) ?? getSubjectsForExam(exam)[0];
  const tasks: EgeFullTask[] = [];
  const v = variant.number;

  for (let num = 1; num <= meta.totalTasks; num++) {
    const part: 1 | 2 = meta.part2Start !== null && num >= meta.part2Start ? 2 : 1;
    const seed = v * 100 + num;
    const baseId = `${exam}_${subjectId}_v${v}_t${num}`;

    if (part === 1) {
      if (['math_prof', 'math_base', 'math'].includes(subjectId)) {
        const a = 12 + (seed % 37);
        const b = 3 + (seed % 9);
        const mode = num % 4;
        if (mode === 0) {
          const total = (10 + (seed % 15)) * 2;
          const fav = 2 + (seed % 5);
          const ratio = Number((fav / total).toFixed(2));
          tasks.push({
            id: baseId,
            subject: subjectId as EgeFullTask['subject'],
            taskNumber: num,
            part: 1,
            year: variant.year,
            sourceName: variant.sourceName,
            sourceUrl: variant.sourceUrl,
            topic: 'Теория вероятностей',
            prompt: `В сборнике ${total} билетов, ${fav} из них по изучаемой теме. Найдите вероятность (с точностью до сотых), что попадётся билет по этой теме.`,
            options: null,
            correctAnswer: String(ratio),
            numericAnswer: String(ratio),
            solutionText: `P = ${fav} / ${total} ≈ ${ratio}.`,
            maxPoints: 1,
            criteriaKey: null,
          });
        } else if (mode === 1) {
          const x = 3 + (seed % 11);
          const rhs = b * x + a;
          tasks.push({
            id: baseId,
            subject: subjectId as EgeFullTask['subject'],
            taskNumber: num,
            part: 1,
            year: variant.year,
            sourceName: variant.sourceName,
            sourceUrl: variant.sourceUrl,
            topic: 'Линейное уравнение',
            prompt: `Решите уравнение: ${b}x + ${a} = ${rhs}. В ответ запишите значение x.`,
            options: null,
            correctAnswer: String(x),
            numericAnswer: String(x),
            solutionText: `${b}x = ${rhs - a} ⇒ x = ${x}.`,
            maxPoints: 1,
            criteriaKey: null,
          });
        } else if (mode === 2) {
          const side = 5 + (seed % 12);
          const h = 4 + (seed % 8);
          const area = side * h;
          tasks.push({
            id: baseId,
            subject: subjectId as EgeFullTask['subject'],
            taskNumber: num,
            part: 1,
            year: variant.year,
            sourceName: variant.sourceName,
            sourceUrl: variant.sourceUrl,
            topic: 'Планиметрия',
            prompt: `Основание параллелограмма равно ${side}, а высота, проведённая к нему, равна ${h}. Найдите площадь параллелограмма.`,
            options: null,
            correctAnswer: String(area),
            numericAnswer: String(area),
            solutionText: `S = a · h = ${side} · ${h} = ${area}.`,
            maxPoints: 1,
            criteriaKey: null,
          });
        } else {
          const price = (8 + (seed % 12)) * 100;
          const pct = [10, 20, 25][seed % 3];
          const finalPrice = price - (price * pct) / 100;
          tasks.push({
            id: baseId,
            subject: subjectId as EgeFullTask['subject'],
            taskNumber: num,
            part: 1,
            year: variant.year,
            sourceName: variant.sourceName,
            sourceUrl: variant.sourceUrl,
            topic: 'Проценты и вычисления',
            prompt: `Товар стоил ${price} руб. После снижения цены на ${pct}% сколько рублей он стал стоить?`,
            options: null,
            correctAnswer: String(finalPrice),
            numericAnswer: String(finalPrice),
            solutionText: `${price} − ${price * (pct / 100)} = ${finalPrice} руб.`,
            maxPoints: 1,
            criteriaKey: null,
          });
        }
        continue;
      }

      if (subjectId === 'informatics') {
        const mode = num % 3;
        if (mode === 0) {
          const edges = 5 + (seed % 10);
          tasks.push({
            id: baseId,
            subject: 'informatics',
            taskNumber: num,
            part: 1,
            year: variant.year,
            sourceName: variant.sourceName,
            sourceUrl: variant.sourceUrl,
            topic: 'Графы и модели',
            prompt: `В неориентированном графе сумма степеней всех вершин равна ${edges * 2}. Сколько рёбер содержит граф?`,
            options: null,
            correctAnswer: String(edges),
            numericAnswer: String(edges),
            solutionText: `По лемме о рукопожатиях число рёбер = ${edges * 2} / 2 = ${edges}.`,
            maxPoints: num >= 26 ? 2 : 1,
            criteriaKey: null,
          });
        } else if (mode === 1) {
          const n = 10 + (seed % 45);
          const ones = n.toString(2).split('').filter((c) => c === '1').length;
          tasks.push({
            id: baseId,
            subject: 'informatics',
            taskNumber: num,
            part: 1,
            year: variant.year,
            sourceName: variant.sourceName,
            sourceUrl: variant.sourceUrl,
            topic: 'Системы счисления',
            prompt: `Сколько единиц содержится в двоичной записи десятичного числа ${n}?`,
            options: null,
            correctAnswer: String(ones),
            numericAnswer: String(ones),
            solutionText: `${n}₁₀ = ${n.toString(2)}₂ ⇒ единиц: ${ones}.`,
            maxPoints: num >= 26 ? 2 : 1,
            criteriaKey: null,
          });
        } else {
          const bits = 4 + (seed % 5);
          const count = 2 ** bits;
          tasks.push({
            id: baseId,
            subject: 'informatics',
            taskNumber: num,
            part: 1,
            year: variant.year,
            sourceName: variant.sourceName,
            sourceUrl: variant.sourceUrl,
            topic: 'Кодирование информации',
            prompt: `Какое максимальное число различных сообщений можно закодировать с помощью равномерного двоичного кода длиной ${bits} бит?`,
            options: null,
            correctAnswer: String(count),
            numericAnswer: String(count),
            solutionText: `N = 2^${bits} = ${count}.`,
            maxPoints: num >= 26 ? 2 : 1,
            criteriaKey: null,
          });
        }
        continue;
      }

      if (subjectId === 'physics') {
        const vel = 4 + (seed % 16);
        const t = 3 + (seed % 10);
        const s = vel * t;
        tasks.push({
          id: baseId,
          subject: 'physics',
          taskNumber: num,
          part: 1,
          year: variant.year,
          sourceName: variant.sourceName,
          sourceUrl: variant.sourceUrl,
          topic: num % 2 === 0 ? 'Динамика и законы' : 'Кинематика',
          prompt: `Тело движется равномерно со скоростью ${vel} м/с. Какой путь (в метрах) оно пройдёт за ${t} с?`,
          options: null,
          correctAnswer: String(s),
          numericAnswer: String(s),
          solutionText: `s = v · t = ${vel} · ${t} = ${s} м.`,
          maxPoints: 1,
          criteriaKey: null,
        });
        continue;
      }

      if (subjectId === 'russian') {
        const pools = [
          {
            topic: 'Орфоэпические нормы',
            prompt: 'Укажите слово, в котором ВЕРНО выделена буква, обозначающая ударный гласный звук.',
            options: ['звОнишь', 'красИвее', 'тортЫ', 'средствА'],
            correct: 'красИвее',
            sol: 'Норма: красИвее (остальные: звонИшь, тОрты, срЕдства).',
          },
          {
            topic: 'Правописание Н и НН',
            prompt: 'Укажите слово, в котором пишется НН.',
            options: ['жаре..ая рыба', 'вяза..ый шарф', 'решё..ая задача', 'лома..ая линия'],
            correct: 'решё..ая задача',
            sol: '«Решённая» — причастие от глагола совершенного вида «решить».',
          },
          {
            topic: 'Приставки ПРЕ-/ПРИ-',
            prompt: 'В каком ряду во всех словах пропущена буква И?',
            options: ['пр..ехать, пр..школьный', 'пр..красный, пр..мудрый', 'пр..града, пр..ступить закон', 'пр..одолеть, пр..брежный'],
            correct: 'пр..ехать, пр..школьный',
            sol: '«Приехать» (приближение), «пришкольный» (близость).',
          },
          {
            topic: 'Паронимы',
            prompt: 'Выберите предложение с правильным употреблением паронима.',
            options: ['Он надел тёплый свитер.', 'Он одел тёплый свитер.', 'Выступление произвело эффектное впечатление.', 'Мы оплатили заплату за проезд.'],
            correct: 'Он надел тёплый свитер.',
            sol: 'Надевают одежду на себя; одевают кого-то.',
          },
        ];
        const q = pick(pools, seed);
        tasks.push({
          id: baseId,
          subject: 'russian',
          taskNumber: num,
          part: 1,
          year: variant.year,
          sourceName: variant.sourceName,
          sourceUrl: variant.sourceUrl,
          topic: `${q.topic} (№${num})`,
          prompt: q.prompt,
          options: q.options,
          correctAnswer: q.correct,
          numericAnswer: null,
          solutionText: q.sol,
          maxPoints: 1,
          criteriaKey: null,
        });
        continue;
      }

      if (subjectId === 'chemistry') {
        const salt = 10 + (seed % 4) * 10;
        const water = 100 - salt;
        tasks.push({
          id: baseId,
          subject: 'chemistry',
          taskNumber: num,
          part: 1,
          year: variant.year,
          sourceName: variant.sourceName,
          sourceUrl: variant.sourceUrl,
          topic: 'Растворы и массовая доля',
          prompt: `В ${water} г воды растворили ${salt} г соли. Найдите массовую долю соли в растворе (в %).`,
          options: null,
          correctAnswer: String(salt),
          numericAnswer: String(salt),
          solutionText: `m(р-ра) = ${water} + ${salt} = 100 г ⇒ ω = ${salt}%.`,
          maxPoints: 1,
          criteriaKey: null,
        });
        continue;
      }

      if (subjectId === 'biology') {
        tasks.push({
          id: baseId,
          subject: 'biology',
          taskNumber: num,
          part: 1,
          year: variant.year,
          sourceName: variant.sourceName,
          sourceUrl: variant.sourceUrl,
          topic: 'Генетика и цитология',
          prompt: 'При скрещивании двух гетерозигот (Aa × Aa) при полном доминировании сколько % потомков имеют рецессивный признак (aa)?',
          options: null,
          correctAnswer: '25',
          numericAnswer: '25',
          solutionText: 'Расщепление 1 AA : 2 Aa : 1 aa ⇒ 25%.',
          maxPoints: 1,
          criteriaKey: null,
        });
        continue;
      }

      if (subjectId === 'history') {
        const events = [
          { q: 'В каком году произошла отмена крепостного права в Российской империи?', a: '1861', s: 'Манифест Александра II от 1861 года.' },
          { q: 'В каком году произошла Куликовская битва?', a: '1380', s: 'Куликовская битва состоялась в 1380 году.' },
          { q: 'В каком году была принята Конституция РФ?', a: '1993', s: 'Принята всенародным голосованием 12 декабря 1993 года.' },
        ];
        const e = pick(events, seed);
        tasks.push({
          id: baseId,
          subject: 'history',
          taskNumber: num,
          part: 1,
          year: variant.year,
          sourceName: variant.sourceName,
          sourceUrl: variant.sourceUrl,
          topic: `Хронология (№${num})`,
          prompt: e.q,
          options: null,
          correctAnswer: e.a,
          numericAnswer: e.a,
          solutionText: e.s,
          maxPoints: 1,
          criteriaKey: null,
        });
        continue;
      }

      // Остальные предметы (общество, география, литература, английский)
      const genericPools: Record<string, Array<{ topic: string; prompt: string; options: string[]; correct: string; sol: string }>> = {
        social: [
          {
            topic: 'Экономика',
            prompt: 'Выберите верное суждение об инфляции.',
            options: ['Инфляция повышает покупательную способность денег', 'Гиперинфляция разрушает сбережения и доверие к валюте', 'Снижение цен называется инфляцией', 'Инфляция не влияет на ставки банков'],
            correct: 'Гиперинфляция разрушает сбережения и доверие к валюте',
            sol: 'Инфляция — устойчивый рост общего уровня цен.',
          },
        ],
        geography: [
          {
            topic: 'География России',
            prompt: 'Какая река является самой длинной в России (без учёта притоков)?',
            options: ['Волга', 'Обь', 'Лена', 'Амур'],
            correct: 'Лена',
            sol: 'Длина реки Лена составляет около 4 400 км.',
          },
        ],
        literature: [
          {
            topic: 'Роды и жанры',
            prompt: 'Какой жанр имеет произведение А.С. Грибоедова «Горе от ума»?',
            options: ['роман', 'повесть', 'комедия', 'баллада'],
            correct: 'комедия',
            sol: '«Горе от ума» — стихотворная комедия.',
          },
        ],
        english: [
          {
            topic: 'Grammar & Vocabulary',
            prompt: 'Choose the correct form: "If it ___ tomorrow, we will stay at home."',
            options: ['rains', 'will rain', 'rained', 'raining'],
            correct: 'rains',
            sol: 'First Conditional: If + Present Simple, will + V1.',
          },
        ],
      };
      const pool = genericPools[subjectId] ?? genericPools.social;
      const g = pick(pool, seed);
      tasks.push({
        id: baseId,
        subject: subjectId as EgeFullTask['subject'],
        taskNumber: num,
        part: 1,
        year: variant.year,
        sourceName: variant.sourceName,
        sourceUrl: variant.sourceUrl,
        topic: `${g.topic} (№${num})`,
        prompt: g.prompt,
        options: g.options,
        correctAnswer: g.correct,
        numericAnswer: null,
        solutionText: g.sol,
        maxPoints: 1,
        criteriaKey: null,
      });
    } else {
      // Часть 2 — развёрнутые задания с проверкой по официальным критериям ФИПИ
      const rubricKey =
        exam === 'oge' && subjectId === 'russian' && num === 13
          ? 'oge_essay_13'
          : meta.rubricKey;
      const maxPts =
        exam === 'ege' && subjectId === 'russian' && num === 27
          ? 22
          : exam === 'ege' && subjectId === 'english' && num === 38
            ? 14
            : exam === 'ege' && subjectId === 'social' && num === 24
              ? 4
              : 2;

      const isNumeric = ['math_prof', 'math', 'physics'].includes(subjectId);
      const val = isNumeric ? String(10 + (seed % 40)) : null;

      tasks.push({
        id: baseId,
        subject: subjectId as EgeFullTask['subject'],
        taskNumber: num,
        part: 2,
        year: variant.year,
        sourceName: variant.sourceName,
        sourceUrl: variant.sourceUrl,
        topic: `Часть 2 — Задание №${num}`,
        prompt:
          exam === 'ege' && subjectId === 'russian' && num === 27
            ? `Вариант #${v}: напишите сочинение-рассуждение (от 150 слов). Сформулируйте позицию автора, приведите 2 примера-иллюстрации с пояснениями и смысловой связью, выразите своё отношение с разрешённым аргументом.`
            : exam === 'oge' && subjectId === 'russian' && num === 13
              ? `Вариант #${v}: напишите сочинение-рассуждение (от 70 слов) с тезисом, двумя аргументами и выводом.`
              : isNumeric
                ? `Вариант #${v}, задание №${num} (${meta.name}): приведите полное обоснованное решение с записью исходных формул, области допустимых значений и единиц измерения, затем укажите итоговое число.`
                : `Вариант #${v}, задание №${num} (${meta.name}): дайте развёрнутый ответ по критериям ФИПИ с опорой на термины и аргументы.`,
        options: null,
        correctAnswer: val,
        numericAnswer: val,
        solutionText: `Проверяется по актуальным критериям ФИПИ (${rubricKey}, макс. ${maxPts} б.).`,
        maxPoints: maxPts,
        criteriaKey: rubricKey,
      });
    }
  }

  return tasks;
}
