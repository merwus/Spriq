import {LANGUAGE_EXAM_SUBJECTS,getLanguageExamFormat} from './languageExamFormat.ts';
import {fipiPacket} from './examLanguagePilots.ts';

export type EgeSubjectId =
  | 'russian'
  | 'math_prof'
  | 'math_base'
  | 'informatics'
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'history'
  | 'social'
  | 'geography'
  | 'literature'
  | 'english'
  | 'german' | 'french' | 'spanish' | 'chinese';

export interface EgeSourceLink {
  id: string;
  name: string;
  url: string;
}

export interface EgeSubjectMeta {
  id: EgeSubjectId;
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

export interface CriterionItem {
  code: string;
  name: string;
  max: number;
  desc: string;
}

export interface EgeFullTask {
  id: string;
  subject: EgeSubjectId;
  taskNumber: number;
  part: 1 | 2;
  year: number;
  sourceName: string;
  sourceUrl: string;
  topic: string;
  prompt: string;
  options: string[] | null;
  correctAnswer?: string | null;
  numericAnswer?: string | null;
  solutionText: string;
  maxPoints: number;
  criteriaKey: string | null;
  answerAliases?: string[];
  scoring?: 'positional' | 'pair' | 'exact';
  caseSensitive?: boolean;
  audioText?: string;
  audioLocale?: string;
  audioUrl?: string;
  illustrationSvg?: string;
  attachments?: { name: string; content: string; mimeType?: string }[];
  manualReason?: string;
}

export function additionalLanguageSubjects(exam:'ege'|'oge'):EgeSubjectMeta[]{
  const languages=[['german','de'],['french','fr'],['spanish','es'],['chinese','zh']] as const;
  return languages.flatMap(([id,code])=>{const format=getLanguageExamFormat(exam,id),packet=fipiPacket(exam,code);if(!format||!packet)return [];
    const name=LANGUAGE_EXAM_SUBJECTS[id].name;
    return [{id,name:name+' язык'+(exam==='oge'?' (ОГЭ)':''),shortName:name,
      part1Count:format.writtenTasks,part2Start:format.writtenTasks+1,totalTasks:format.writtenTasks+format.oralTasks,
      maxPrimary:format.writtenMax+format.oralMax,rubricKey:'general_extended',
      notes2026:'Письменная и устная части проверяются отдельно. Авторская тренировка по формату ФИПИ 2027.',
      sources:[{id:'fipi_packet',name:'ФИПИ · комплект 2027',url:packet}]}];
  })
}
export const EGE_SUBJECTS_CATALOG: EgeSubjectMeta[] = [
  {
    id: 'russian',
    name: 'Русский язык',
    shortName: 'Русский',
    part1Count: 26,
    part2Start: 27,
    totalTasks: 27,
    maxPrimary: 50,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_rus', name: 'РЕШУ ЕГЭ', url: 'https://rus-ege.sdamgia.ru/' },
    ],
    notes2026:
      'Сочинение (№27) оценивается по 10 критериям (К1–К10), макс. 22 балла. Порог объёма: <100 слов — 0 баллов.',
    rubricKey: 'russian_essay_27',
  },
  {
    id: 'math_prof',
    name: 'Математика (профиль)',
    shortName: 'Мат. профиль',
    part1Count: 12,
    part2Start: 13,
    totalTasks: 19,
    maxPrimary: 32,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/demoversii-specifikacii-kodifikatory' },
      { id: 'sdamgia_math', name: 'РЕШУ ЕГЭ', url: 'https://math-ege.sdamgia.ru/' },
    ],
    notes2026: '1–12: краткий ответ (по 1 б.). 13–19: развёрнутое решение (2–4 б.) с проверкой ОДЗ и ответа.',
    rubricKey: 'math_part2',
  },
  {
    id: 'math_base',
    name: 'Математика (база)',
    shortName: 'Мат. база',
    part1Count: 21,
    part2Start: null,
    totalTasks: 21,
    maxPrimary: 21,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_mathb', name: 'РЕШУ ЕГЭ', url: 'https://mathb-ege.sdamgia.ru/' },
    ],
    notes2026: '21 задание с кратким ответом (1 балл за каждое). Автоматическая проверка по базе.',
    rubricKey: 'general_extended',
  },
  {
    id: 'informatics',
    name: 'Информатика (КЕГЭ)',
    shortName: 'Информатика',
    part1Count: 27,
    part2Start: null,
    totalTasks: 27,
    maxPrimary: 29,
    sources: [
      { id: 'kompege', name: 'Сайт А. Кабанова (КЕГЭ)', url: 'https://kompege.ru/' },
      { id: 'kpolyakov', name: 'Сайт К.Ю. Полякова', url: 'https://kpolyakov.spb.ru/school/ege.htm' },
      { id: 'sdamgia_inf', name: 'РЕШУ ЕГЭ', url: 'https://inf-ege.sdamgia.ru/' },
    ],
    notes2026: 'В 2026 г. файлы в открытых форматах (*.ods для №3,9,18,22; *.odt для №10; *.txt для №17,24,26,27).',
    rubricKey: 'general_extended',
  },
  {
    id: 'physics',
    name: 'Физика',
    shortName: 'Физика',
    part1Count: 20,
    part2Start: 21,
    totalTasks: 26,
    maxPrimary: 45,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_phys', name: 'РЕШУ ЕГЭ', url: 'https://phys-ege.sdamgia.ru/' },
    ],
    notes2026: '№21–26: развёрнутое решение с исходными законами, выводом формул и единицами измерения.',
    rubricKey: 'physics_part2',
  },
  {
    id: 'chemistry',
    name: 'Химия',
    shortName: 'Химия',
    part1Count: 28,
    part2Start: 29,
    totalTasks: 34,
    maxPrimary: 56,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_chem', name: 'РЕШУ ЕГЭ', url: 'https://chem-ege.sdamgia.ru/' },
    ],
    notes2026: 'Часть 2 (№29–34): уравнения реакций, электронный баланс и расчётные задачи.',
    rubricKey: 'general_extended',
  },
  {
    id: 'biology',
    name: 'Биология',
    shortName: 'Биология',
    part1Count: 21,
    part2Start: 22,
    totalTasks: 28,
    maxPrimary: 57,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_bio', name: 'РЕШУ ЕГЭ', url: 'https://bio-ege.sdamgia.ru/' },
    ],
    notes2026: 'Часть 2 (№22–28): проверяются обязательные биологические элементы ответа.',
    rubricKey: 'general_extended',
  },
  {
    id: 'history',
    name: 'История',
    shortName: 'История',
    part1Count: 12,
    part2Start: 13,
    totalTasks: 21,
    maxPrimary: 42,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_hist', name: 'РЕШУ ЕГЭ', url: 'https://hist-ege.sdamgia.ru/' },
    ],
    notes2026: 'Часть 2: причинно-следственные связи (№18), термины с фактами (№19), сравнение и аргументация.',
    rubricKey: 'general_extended',
  },
  {
    id: 'social',
    name: 'Обществознание',
    shortName: 'Обществознание',
    part1Count: 16,
    part2Start: 17,
    totalTasks: 25,
    maxPrimary: 58,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_soc', name: 'РЕШУ ЕГЭ', url: 'https://soc-ege.sdamgia.ru/' },
    ],
    notes2026: 'Ключевые: сложный план (№24, ≥3 пунктов с подпунктами) и обоснование с примерами (№25).',
    rubricKey: 'social_plan_24',
  },
  {
    id: 'geography',
    name: 'География',
    shortName: 'География',
    part1Count: 21,
    part2Start: 22,
    totalTasks: 29,
    maxPrimary: 38,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_geo', name: 'РЕШУ ЕГЭ', url: 'https://geo-ege.sdamgia.ru/' },
    ],
    notes2026: 'Часть 2 (№22–29): анализ карт, расчёты и объяснение географических закономерностей.',
    rubricKey: 'general_extended',
  },
  {
    id: 'literature',
    name: 'Литература',
    shortName: 'Литература',
    part1Count: 5,
    part2Start: 6,
    totalTasks: 11,
    maxPrimary: 48,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_lit', name: 'РЕШУ ЕГЭ', url: 'https://lit-ege.sdamgia.ru/' },
    ],
    notes2026: 'Большое сочинение (№11): соответствие теме, опора на текст, термины и грамотность.',
    rubricKey: 'general_extended',
  },
  {
    id: 'english',
    name: 'Английский язык',
    shortName: 'Английский',
    part1Count: 36,
    part2Start: 37,
    totalTasks: 42,
    maxPrimary: 82,
    sources: [
      { id: 'fipi', name: 'ФИПИ', url: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege' },
      { id: 'sdamgia_en', name: 'РЕШУ ЕГЭ', url: 'https://en-ege.sdamgia.ru/' },
    ],
    notes2026: 'Письменная часть: письмо (№37, 100–140 слов) и эссе-проект (№38, 200–250 слов).',
    rubricKey: 'english_essay_38',
  },
  ...additionalLanguageSubjects('ege'),
];

export const EGE_RUBRICS: Record<string, CriterionItem[]> = {
  russian_essay_27: [
    { code: 'К1', name: 'Отражение позиции автора', max: 1, desc: 'Позиция автора по проблеме сформулирована верно. При К1 = 0 обнуляются К2 и К3.' },
    { code: 'К2', name: 'Комментарий с опорой на текст', max: 3, desc: '2 примера-иллюстрации + пояснения к каждому + указанная и проанализированная смысловая связь.' },
    { code: 'К3', name: 'Собственное отношение к позиции автора', max: 2, desc: 'Тезис + обоснование + пример-аргумент (запрещены аниме, манга, комиксы, фанфики, видеоигры).' },
    { code: 'К4', name: 'Фактическая точность речи', max: 1, desc: 'Отсутствие фактических ошибок.' },
    { code: 'К5', name: 'Логичность речи', max: 2, desc: 'Связность текста и корректное абзацное членение.' },
    { code: 'К6', name: 'Соблюдение этических норм', max: 1, desc: 'Корректный тон без речевой агрессии.' },
    { code: 'К7', name: 'Орфографические нормы', max: 3, desc: '0 ошибок — 3 б., 1–2 — 2 б., 3–4 — 1 б., 5+ — 0 б.' },
    { code: 'К8', name: 'Пунктуационные нормы', max: 3, desc: '0 ошибок — 3 б., 1–2 — 2 б., 3–4 — 1 б., 5+ — 0 б.' },
    { code: 'К9', name: 'Грамматические нормы', max: 3, desc: '0 ошибок — 3 б., 1–2 — 2 б., 3–4 — 1 б., 5+ — 0 б.' },
    { code: 'К10', name: 'Речевые нормы', max: 3, desc: 'Без тавтологии, плеоназмов и лексических ошибок.' },
  ],
  math_part2: [
    { code: 'К1', name: 'Обоснованность шагов', max: 1, desc: 'Записаны формулы, ОДЗ / ограничения и логичные переходы.' },
    { code: 'К2', name: 'Отсутствие вычислительных ошибок', max: 1, desc: 'Все промежуточные преобразования корректны.' },
    { code: 'К3', name: 'Верный итоговый ответ', max: 1, desc: 'Итоговое число совпадает с базой ответов.' },
  ],
  physics_part2: [
    { code: 'К1', name: 'Исходные законы и формулы', max: 1, desc: 'Записаны необходимые законы в общем виде.' },
    { code: 'К2', name: 'Преобразования и единицы', max: 1, desc: 'Корректный вывод и подстановка с единицами измерения.' },
    { code: 'К3', name: 'Верный числовой ответ', max: 1, desc: 'Число совпадает с эталонным ответом из базы.' },
  ],
  social_plan_24: [
    { code: '24.1', name: 'Раскрытие темы по существу', max: 3, desc: '≥3 пунктов плана, из них ≥3 детализированы в подпунктах.' },
    { code: '24.2', name: 'Корректность формулировок', max: 1, desc: 'Отсутствие фактических ошибок в названиях пунктов.' },
  ],
  english_essay_38: [
    { code: 'К1', name: 'Решение коммуникативной задачи', max: 3, desc: '5 пунктов плана и объём 200–250 слов (±10%).' },
    { code: 'К2', name: 'Организация текста', max: 3, desc: 'Абзацное членение и средства связи.' },
    { code: 'К3', name: 'Лексика', max: 3, desc: 'Точность и уровень B2.' },
    { code: 'К4', name: 'Грамматика', max: 3, desc: 'Разнообразие и корректность структур.' },
    { code: 'К5', name: 'Орфография и пунктуация', max: 2, desc: 'Соблюдение норм письменной речи.' },
  ],
  general_extended: [
    { code: 'К1', name: 'Полнота раскрытия', max: 2, desc: 'Присутствуют все ключевые элементы ответа.' },
    { code: 'К2', name: 'Логика и точность', max: 1, desc: 'Нет фактических противоречий.' },
  ],
};

// Локальная резервная база (зеркало backend/ege.db для автономного режима / PWA)
export const LOCAL_EGE_TASKS: EgeFullTask[] = [
  {
    id: 'rus_2026_4',
    subject: 'russian',
    taskNumber: 4,
    part: 1,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege',
    topic: 'Орфоэпические нормы',
    prompt: 'Укажите слово, в котором ВЕРНО выделена буква, обозначающая ударный гласный звук.',
    options: ['звОнишь', 'красИвее', 'тортЫ', 'средствА'],
    correctAnswer: 'красИвее',
    numericAnswer: null,
    solutionText: 'Верно: красИвее. Нормативные формы остальных слов: звонИшь, тОрты, срЕдства.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'rus_2026_11',
    subject: 'russian',
    taskNumber: 11,
    part: 1,
    year: 2026,
    sourceName: 'РЕШУ ЕГЭ',
    sourceUrl: 'https://rus-ege.sdamgia.ru/',
    topic: 'Правописание Н и НН',
    prompt: 'Укажите слово, в котором пишется две буквы Н.',
    options: ['жаре..ая рыба', 'вяза..ый шарф', 'решё..ая задача', 'лома..ая линия'],
    correctAnswer: 'решё..ая задача',
    numericAnswer: null,
    solutionText: '«Решённая» — причастие от глагола совершенного вида «решить», поэтому пишется НН.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'rus_2026_27',
    subject: 'russian',
    taskNumber: 27,
    part: 2,
    year: 2026,
    sourceName: 'ФИПИ (критерии К1–К10)',
    sourceUrl: 'https://fipi.ru/ege/demoversii-specifikacii-kodifikatory',
    topic: 'Сочинение-рассуждение',
    prompt:
      'Напишите сочинение-рассуждение по тексту о роли наставника и личной ответственности ученика. Сформулируйте позицию автора, прокомментируйте её двумя примерами с пояснениями и смысловой связью, выразите своё отношение с аргументом (рекомендуемый объём — от 150 слов).',
    options: null,
    correctAnswer: null,
    numericAnswer: null,
    solutionText:
      'Оценивается по критериям К1–К10 (макс. 22 балла). Порог объёма: 100 слов. Запрещены комиксы, аниме, манга, фанфики и видеоигры в качестве аргумента.',
    maxPoints: 22,
    criteriaKey: 'russian_essay_27',
  },
  {
    id: 'mp_2026_4',
    subject: 'math_prof',
    taskNumber: 4,
    part: 1,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege',
    topic: 'Теория вероятностей',
    prompt: 'В сборнике билетов 25 вопросов, 5 из них по теме «Логарифмы». Найдите вероятность, что попадётся билет по логарифмам.',
    options: null,
    correctAnswer: '0.2',
    numericAnswer: '0.2',
    solutionText: 'P = 5 / 25 = 0,2.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'mp_2026_7',
    subject: 'math_prof',
    taskNumber: 7,
    part: 1,
    year: 2026,
    sourceName: 'РЕШУ ЕГЭ',
    sourceUrl: 'https://math-ege.sdamgia.ru/',
    topic: 'Производная',
    prompt: 'Найдите значение производной функции f(x) = 3x² − 4x + 7 в точке x = 2.',
    options: null,
    correctAnswer: '8',
    numericAnswer: '8',
    solutionText: "f'(x) = 6x − 4. При x = 2: 6·2 − 4 = 8.",
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'mp_2026_13',
    subject: 'math_prof',
    taskNumber: 13,
    part: 2,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/demoversii-specifikacii-kodifikatory',
    topic: 'Уравнения (часть 2)',
    prompt:
      'Решите уравнение 2·sin²(x) − sin(x) = 0 и укажите наименьший положительный корень в градусах (введите число для сверки с БД и распишите ход решения).',
    options: null,
    correctAnswer: '30',
    numericAnswer: '30',
    solutionText: 'sin(x)·(2·sin(x) − 1) = 0 ⇒ x = πk или x = (−1)ⁿ·π/6 + πn. Наименьший положительный корень: 30°.',
    maxPoints: 2,
    criteriaKey: 'math_part2',
  },
  {
    id: 'mb_2026_1',
    subject: 'math_base',
    taskNumber: 1,
    part: 1,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege',
    topic: 'Прикладные задачи',
    prompt: 'Билет на автобус стоит 48 рублей. Какое максимальное число билетов можно купить на 300 рублей?',
    options: null,
    correctAnswer: '6',
    numericAnswer: '6',
    solutionText: '300 / 48 = 6,25 ⇒ максимум 6 билетов.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'inf_2026_1',
    subject: 'informatics',
    taskNumber: 1,
    part: 1,
    year: 2026,
    sourceName: 'КЕГЭ (сайт А. Кабанова)',
    sourceUrl: 'https://kompege.ru/',
    topic: 'Графы и модели',
    prompt: 'На графе 5 вершин, сумма степеней всех вершин равна 14. Сколько рёбер содержит этот граф?',
    options: null,
    correctAnswer: '7',
    numericAnswer: '7',
    solutionText: 'По лемме о рукопожатиях число рёбер равно 14 / 2 = 7.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'inf_2026_14',
    subject: 'informatics',
    taskNumber: 14,
    part: 1,
    year: 2026,
    sourceName: 'КЕГЭ (сайт А. Кабанова)',
    sourceUrl: 'https://kompege.ru/',
    topic: 'Системы счисления',
    prompt: 'Сколько единиц содержится в двоичной записи числа 4³ + 2² − 1?',
    options: null,
    correctAnswer: '3',
    numericAnswer: '3',
    solutionText: '64 + 4 − 1 = 67 = 1000011₂ (три единицы).',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'phys_2026_1',
    subject: 'physics',
    taskNumber: 1,
    part: 1,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege',
    topic: 'Кинематика',
    prompt: 'Тело движется равномерно со скоростью 15 м/с. Какой путь (в метрах) оно пройдёт за 8 секунд?',
    options: null,
    correctAnswer: '120',
    numericAnswer: '120',
    solutionText: 's = v · t = 15 · 8 = 120 м.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'phys_2026_22',
    subject: 'physics',
    taskNumber: 22,
    part: 2,
    year: 2026,
    sourceName: 'РЕШУ ЕГЭ',
    sourceUrl: 'https://phys-ege.sdamgia.ru/',
    topic: 'Механика (часть 2)',
    prompt: 'Тело массой 2 кг движется под действием силы 10 Н из состояния покоя. Найдите кинетическую энергию (в Дж) через 3 с.',
    options: null,
    correctAnswer: '225',
    numericAnswer: '225',
    solutionText: 'a = F/m = 5 м/с², v = at = 15 м/с, E_k = mv²/2 = 225 Дж.',
    maxPoints: 2,
    criteriaKey: 'physics_part2',
  },
  {
    id: 'chem_2026_26',
    subject: 'chemistry',
    taskNumber: 26,
    part: 1,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege',
    topic: 'Растворы',
    prompt: 'В 180 г воды растворили 20 г соли. Найдите массовую долю соли в полученном растворе (в %).',
    options: null,
    correctAnswer: '10',
    numericAnswer: '10',
    solutionText: 'm(р-ра) = 200 г, ω = 20 / 200 · 100% = 10%.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'bio_2026_4',
    subject: 'biology',
    taskNumber: 4,
    part: 1,
    year: 2026,
    sourceName: 'РЕШУ ЕГЭ',
    sourceUrl: 'https://bio-ege.sdamgia.ru/',
    topic: 'Генетика',
    prompt: 'При скрещивании Aa × Aa при полном доминировании сколько % потомков будут иметь рецессивный фенотип (aa)?',
    options: null,
    correctAnswer: '25',
    numericAnswer: '25',
    solutionText: '1 AA : 2 Aa : 1 aa ⇒ 25%.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'hist_2026_1',
    subject: 'history',
    taskNumber: 1,
    part: 1,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege',
    topic: 'Даты и события',
    prompt: 'В каком году произошла отмена крепостного права в Российской империи?',
    options: null,
    correctAnswer: '1861',
    numericAnswer: '1861',
    solutionText: 'Манифест подписан Александром II в 1861 году.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'soc_2026_5',
    subject: 'social',
    taskNumber: 5,
    part: 1,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege',
    topic: 'Экономика',
    prompt: 'Выберите верное суждение об инфляции.',
    options: [
      'Инфляция всегда повышает покупательную способность денег',
      'Гиперинфляция опасна разрушением сбережений и доверия к валюте',
      'Снижение общего уровня цен называется инфляцией',
      'Инфляция не влияет на процентные ставки банков',
    ],
    correctAnswer: 'Гиперинфляция опасна разрушением сбережений и доверия к валюте',
    numericAnswer: null,
    solutionText: 'Инфляция — устойчивый рост общего уровня цен.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'soc_2026_24',
    subject: 'social',
    taskNumber: 24,
    part: 2,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/demoversii-specifikacii-kodifikatory',
    topic: 'Сложный план (№24)',
    prompt: 'Составьте сложный план по теме «Рыночная экономика» (≥3 пунктов, из которых 3 детализированы в подпунктах).',
    options: null,
    correctAnswer: null,
    numericAnswer: null,
    solutionText: 'Обязательные пункты: 1. Признаки. 2. Функции рынка. 3. Преимущества и несовершенства рынка.',
    maxPoints: 4,
    criteriaKey: 'social_plan_24',
  },
  {
    id: 'geo_2026_1',
    subject: 'geography',
    taskNumber: 1,
    part: 1,
    year: 2026,
    sourceName: 'РЕШУ ЕГЭ',
    sourceUrl: 'https://geo-ege.sdamgia.ru/',
    topic: 'Реки России',
    prompt: 'Какая река является самой длинной в России?',
    options: ['Волга', 'Обь', 'Лена', 'Амур'],
    correctAnswer: 'Лена',
    numericAnswer: null,
    solutionText: 'Самая длинная река России — Лена (~4 400 км).',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'lit_2026_1',
    subject: 'literature',
    taskNumber: 1,
    part: 1,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege',
    topic: 'Жанры',
    prompt: 'Укажите жанр произведения А.С. Грибоедова «Горе от ума».',
    options: null,
    correctAnswer: 'комедия',
    numericAnswer: null,
    solutionText: '«Горе от ума» — стихотворная комедия.',
    maxPoints: 1,
    criteriaKey: null,
  },
  {
    id: 'en_2026_38',
    subject: 'english',
    taskNumber: 38,
    part: 2,
    year: 2026,
    sourceName: 'ФИПИ',
    sourceUrl: 'https://fipi.ru/ege/demoversii-specifikacii-kodifikatory',
    topic: 'Эссе-проект (№38)',
    prompt:
      'Write a 200–250 word report on why students use online study apps: introduction, 2–3 facts, 1–2 comparisons with comments, a problem and its solution, conclusion.',
    options: null,
    correctAnswer: null,
    numericAnswer: null,
    solutionText: 'Оценивается по критериям К1–К5 (макс. 14 баллов), объём 200–250 слов (±10%).',
    maxPoints: 14,
    criteriaKey: 'english_essay_38',
  },
];
