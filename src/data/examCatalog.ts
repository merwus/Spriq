import {
  EGE_RUBRICS,
  EGE_SUBJECTS_CATALOG,
  additionalLanguageSubjects,
  type CriterionItem,
  type EgeFullTask,
  type EgeSourceLink,
} from './egeCatalog.ts';

import { buildMathExam, mathExamSpecs } from './examFullMath.ts';
import { buildScienceExam, scienceExamSpecs } from './examFullScience.ts';
import { buildHumanitiesExam, humanitiesExamSpecs } from './examFullHumanities.ts';
import { buildRussianExam, russianExamSpecs } from './examFullRussian.ts';
import { buildEnglishExam, englishExamSpecs } from './examFullEnglish.ts';
import {buildGermanExam,germanExamSpecs} from './examFullGerman.ts';
import {buildFrenchExam,frenchExamSpecs} from './examFullFrench.ts';
import {buildSpanishExam,spanishExamSpecs} from './examFullSpanish.ts';
import {buildChineseExam,chineseExamSpecs} from './examFullChinese.ts';
import type { FullExamSpec, FullExamTaskSeed } from './examFullTypes.ts';
import { additionalExamSources } from './examExternalSources.ts';

const FULL_SPECIFICATIONS: Readonly<Record<string,FullExamSpec>> = {
  ...mathExamSpecs, ...scienceExamSpecs, ...humanitiesExamSpecs, ...russianExamSpecs, ...englishExamSpecs, ...germanExamSpecs, ...frenchExamSpecs, ...spanishExamSpecs, ...chineseExamSpecs,
};
const BUILDERS = [
  [mathExamSpecs, buildMathExam], [scienceExamSpecs, buildScienceExam],
  [humanitiesExamSpecs, buildHumanitiesExam], [russianExamSpecs, buildRussianExam], [englishExamSpecs, buildEnglishExam], [germanExamSpecs,buildGermanExam], [frenchExamSpecs,buildFrenchExam], [spanishExamSpecs,buildSpanishExam], [chineseExamSpecs,buildChineseExam],
] as const;
export const FULL_VARIANT_COUNT = 25;

export function getExamSpecification(exam:ExamKind,subjectId:string):FullExamSpec|undefined {
  return FULL_SPECIFICATIONS[`${exam}:${subjectId}`];
}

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
  durationMinutes: number;
  sharedManualPoints?: number;
  notes?: string;
}

const OGE_SUBJECTS_BASE: ExamSubjectMeta[] = [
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
  {id:'literature',name:'Литература (ОГЭ)',shortName:'Литература',part1Count:4,part2Start:5,totalTasks:5,maxPrimary:40,
   sources:[{id:'bank_oge_lit',name:'Открытый банк ФИПИ',url:'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge'}],
   notes2026:'Анализ эпизода, лирика, сопоставление и сочинение.',rubricKey:'general_extended'},
];

// Обогащаем список источников ЕГЭ проверенными онлайн-школами (Школково, NeoFamily, Яндекс Учебник)
const ENHANCED_EGE_BASE: ExamSubjectMeta[] = EGE_SUBJECTS_CATALOG.map((s) => {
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

function withFullSpec(exam:ExamKind,subject:ExamSubjectMeta):ExamSubjectMeta {
  const spec=getExamSpecification(exam,subject.id);
  if(!spec)return subject;
  const links=[{id:'fipi_subject_spec_2027',name:'ФИПИ · документы предмета 2027',url:spec.sourceUrl},...additionalExamSources(exam,subject.id),...subject.sources];
  const sources=links.filter((link,i)=>links.findIndex(other=>other.url===link.url)===i);
  return {...subject,part1Count:spec.part1Count,part2Start:spec.part2Start,totalTasks:spec.totalTasks,maxPrimary:spec.maxPrimary,notes2026:spec.notes,sources};
}
export const OGE_SUBJECTS_CATALOG=[...OGE_SUBJECTS_BASE,...additionalLanguageSubjects('oge')].filter(s=>getExamSpecification('oge',s.id)).map(s=>withFullSpec('oge',s));
export const ENHANCED_EGE_CATALOG=ENHANCED_EGE_BASE.filter(s=>getExamSpecification('ege',s.id)).map(s=>withFullSpec('ege',s));

export function getSubjectsForExam(exam: ExamKind): ExamSubjectMeta[] {
  return exam === 'ege' ? ENHANCED_EGE_CATALOG : OGE_SUBJECTS_CATALOG;
}

// Каталог ниже — собственные учебные материалы Spriq, не импорт официальных КИМ.
type ShortExercise = [topic: string, prompt: string, answer: string, options: string[] | null, solution: string];
type ExtendedExercise = [topic: string, prompt: string, solution: string];
interface PracticeSet { title: string; short: ShortExercise[]; extended: ExtendedExercise; }

const AUTHOR = 'Авторские задания Spriq';
const FIXED_SETS: Record<string, PracticeSet> = {
  russian: {
    title: "Редактирование и чтение",
    short: [
      ["Правописание","Выберите предложение с верным написанием частицы НЕ.","Я не заметил ошибки.",["Я незаметил ошибки.","Я не заметил ошибки.","Я незаметилошибки."],"Частица «не» с глаголом «заметил» пишется раздельно."],
      ["Связь предложений","Какое слово показывает противопоставление в тексте: «Было холодно. Однако на поляне уже цвели подснежники»?","Однако",["Было","Уже","Однако"],"«Однако» связывает две мысли, противопоставляя холод и появление цветов."],
      ["Пунктуация","Где верно расставлены знаки в предложении с обращением?","Маша, передай мне карандаш.",["Маша передай, мне карандаш.","Маша, передай мне карандаш.","Маша передай мне, карандаш."],"Имя того, к кому обращаются, в начале предложения отделяется запятой."],
    ],
    extended: ["Интерпретация","Прочитайте авторский текст: «Пока все спорили, кто виноват в опоздании, Лена открыла расписание и нашла другой поезд. Спор утих, когда на столе появился маршрут». Какое качество проявила Лена? Сформулируйте тезис и подкрепите его деталью из текста.","Возможный тезис: Лена умеет сосредоточиться на решении проблемы. Пока другие выясняли, кто виноват, она нашла другой поезд. Появление маршрута изменило ход разговора — группе стало что делать дальше."],
  },
  biology: {
    title: "Наследование и наблюдение",
    short: [
      ["Наследование","При скрещивании гороха Aa × aa каждая гамета первого родителя с равной вероятностью содержит A или a, второго — только a. Какая доля потомства имеет генотип aa (в процентах)?","50",null,"Половина сочетаний — Aa, половина — aa. Поэтому доля aa равна 1/2, или 50%."],
      ["Экология","В цепи «трава → кузнечик → лягушка» какой организм получает органическое вещество непосредственно от продуцента?","Кузнечик",["Лягушка","Кузнечик","Трава"],"Продуцент — трава. Кузнечик питается растением и выступает консументом первого порядка."],
      ["Клетка","Какая структура зелёной растительной клетки осуществляет фотосинтез?","Хлоропласт",["Митохондрия","Вакуоль","Хлоропласт"],"В хлоропластах световая энергия используется для синтеза органического вещества. Митохондрии участвуют в клеточном дыхании."],
    ],
    extended: ["Чтение таблицы","Две одинаковые группы проростков фасоли сначала имели среднюю высоту 5 см. Через неделю на подоконнике средняя высота была 8 см, на полке — 10 см. Можно ли заключить только из этих данных, что растения на полке здоровее? Назовите наблюдение и ограничение вывода.","На полке средний прирост высоты больше: 5 см против 3 см. Высота — только один показатель, из неё нельзя вывести общее здоровье. Для более обоснованного сравнения полезны одинаковые условия, кроме проверяемого фактора, и дополнительные наблюдения за листьями или массой."],
  },
  history: {
    title: "Хронология и чтение источника",
    short: [
      ["Хронология","В 1861 году в Российской империи отменили крепостное право. В 1864 году началась земская реформа. Сколько лет разделяют эти даты?","3",null,"1864 − 1861 = 3 года."],
      ["Письменный источник","Что является первичным источником при изучении того, как участник экспедиции описал её события?","Его путевой дневник, написанный в экспедиции",["Современный учебник с пересказом","Его путевой дневник, написанный в экспедиции","Художественная экранизация спустя сто лет"],"Дневник непосредственно фиксирует свидетельство участника. Это не гарантирует объективности: позицию автора тоже анализируют."],
      ["Век","К какому веку относится 1701 год? Ответ запишите арабскими цифрами.","18",null,"XVIII век охватывает годы с 1701 по 1800 включительно."],
    ],
    extended: ["Факт и вывод","В учебном примере письмо купца 1852 года сообщает: «Путь до пристани после дождя занял у нас три дня». Какой вывод это письмо подтверждает непосредственно, а какой делать рано?","Автор сообщает продолжительность одной поездки после дождя. По одному письму нельзя установить обычную скорость всех перевозок или доказать, что задержку вызвал именно дождь. Для этого нужны независимые сведения о других поездках и состоянии дороги."],
  },
  social: {
    title: "Экономический выбор",
    short: [
      ["Альтернативная стоимость","На свободный вечер у Веры два допустимых плана: поработать за 900 ₽ или бесплатно посетить лекцию. Что является упущенным доходом, если она выберет лекцию? Ответ в рублях.","900",null,"Она отказывается от доступной оплачиваемой работы, поэтому упущенный доход по условию — 900 ₽."],
      ["Общественные блага","В учебной модели уличное освещение доступно всем прохожим, и проход одного не уменьшает освещённость для другого. Какое свойство описывает вторая часть?","Несоперничество в потреблении",["Несоперничество в потреблении","Недоступность блага","Износ каждой лампы одним прохожим"],"Использование света одним прохожим не лишает другого его доли света. Это несоперничество, в отличие от невозможности исключить пользователя."],
      ["Спрос","Цена товара снизилась, а прочие условия не менялись. Согласно закону спроса, что обычно произойдёт с величиной спроса?","Увеличится",["Увеличится","Станет нулевой","Обязательно уменьшится"],"Речь о движении вдоль неизменной кривой спроса, а не о сдвиге всей кривой."],
    ],
    extended: ["Аргумент","Город выбирает между ремонтом читального зала и устройством нового спортивного двора. Денег достаточно на один проект. Объясните, почему это пример ограниченности ресурсов и как можно сравнить альтернативы.","Бюджет не позволяет выполнить оба проекта. Выбор одного означает отказ от результата другого. Сравнить проекты можно по числу жителей, доступности существующих площадок, ожидаемому использованию и стоимости содержания."],
  },
  geography: {
    title: "Масштаб и пространственные данные",
    short: [
      ["Масштаб","На карте масштаба 1:100 000 расстояние между двумя пунктами по прямой равно 4 см. Сколько это километров на местности?","4",null,"1 см соответствует 100 000 см, то есть 1 км. Четыре сантиметра соответствуют 4 км."],
      ["Относительная высота","Основание холма находится на отметке 140 м над уровнем моря, вершина на отметке 235 м. Вычислите относительную высоту, в метрах.","95",null,"Относительная высота — разность отметок: 235 − 140 = 95 м."],
      ["Направление","Точка B лежит на том же меридиане, что и A, но её северная широта больше. В каком направлении от A находится B?","К северу",["К востоку","К югу","К северу"],"На одном меридиане долгота не меняется. Большая северная широта ближе к Северному полюсу."],
    ],
    extended: ["Сравнение территорий","В районе А 40 000 жителей на 200 км², в районе Б 45 000 жителей на 300 км². Где плотность населения выше? Обоснуйте ответ расчётом и объясните, почему сравнения одной численности недостаточно.","В районе А плотность 40 000 / 200 = 200 человек/км²; в районе Б 45 000 / 300 = 150 человек/км². В Б жителей больше по числу, но они распределены по большей площади, поэтому плотность выше в А."],
  },
  literature: {
    title: "Чтение художественного текста",
    short: [
      ["Троп","В авторской фразе «Туман укрыл улицу серым одеялом» какое выражение строится на переносе по сходству?","Серым одеялом",["Улицу","Серым одеялом","Туман"],"Слой тумана уподоблен одеялу без прямого «как». Это метафорический образ."],
      ["Композиция","В начале и в конце рассказа повторяется одна и та же сцена у ворот. Как называется такое построение?","Кольцевая композиция",["Кольцевая композиция","Диалог","Внутренний монолог"],"Повтор начальной сцены в финале создаёт композиционное кольцо."],
      ["Повествователь","В каком примере повествование ведётся от первого лица?","Я вернулся к воротам до рассвета.",["Он вернулся к воротам до рассвета.","Я вернулся к воротам до рассвета.","Герой вернулся к воротам до рассвета."],"Местоимение «я» и форма глагола показывают, что повествователь сам участвует в событиях."],
    ],
    extended: ["Деталь и характер","В авторском миниатюрном рассказе сказано: «Увидев на столе два билета, Миша спрятал один в карман. За дверью раздался кашель брата. Миша вынул билет и положил рядом с первым». Как финальный жест меняет представление о герое?","Сначала действие можно прочитать как желание оставить билет себе. Услышав брата, Миша возвращает билет: этот поступок допускает прочтение как пересмотр решения. Говорить, что герой всё объяснил брату, нельзя: этого в тексте нет."],
  },
  english: {
    title: "Grammar and comprehension",
    short: [
      ["Past Simple","Choose the correct form: Yesterday Maya ___ a postcard to her friend.","sent",["sends","has send","sent"],"Yesterday marks a finished past time. The past simple of send is sent."],
      ["Quantifiers","Choose the correct word: There are only a ___ seats left on the bus.","few",["little","few","much"],"Seats are countable. A few is used with a plural count noun; a little goes with an uncountable noun."],
      ["Reading","Read: “The workshop begins at ten. Doors open half an hour earlier.” When do the doors open?","09:30",["09:30","10:00","10:30"],"Half an hour before 10:00 is 09:30."],
    ],
    extended: ["A short reply","Write a two- or three-sentence reply to a classmate: “Can we practise English on Friday? I am free after 4 pm.” Suggest a time after 4 pm and a place, and ask whether your plan works.","One possible answer: Friday works for me. Shall we meet at the library at 4:30 pm? Let me know if that is convenient for you. Check that you offered both a place and a time after 4 pm, and asked for confirmation."],
  },
};

function makePractice(subjectId: string, n: number, exam: ExamKind): PracticeSet {
  const fixed = FIXED_SETS[subjectId];
  if (fixed) return fixed;
  const k = n + (exam === 'ege' ? 3 : 0);
  const x = 3 + k, b = 2 + k, a = 5 + k;
  if (subjectId === 'informatics') {
    const num = 19 + 3 * k, bits = 3 + k, edges = 6 + k;
    return { title: 'Графы и представление данных', short: [
      ['Двоичная запись', `Сколько единиц в двоичной записи десятичного числа ${num}?`, String(num.toString(2).split('1').length - 1), null, `Двоичная запись: ${num.toString(2)}. Сосчитайте разряды, в которых записана единица.`],
      ['Кодирование', `Каждому сообщению отведено ровно ${bits} бит. Сколько различных двоичных цепочек этой длины существует?`, String(2 ** bits), null, `В каждом разряде два варианта; всего 2^${bits} = ${2 ** bits}.`],
      ['Степени вершин', `Сумма степеней вершин неориентированного графа равна ${2*edges}. Сколько у него рёбер?`, String(edges), null, `Каждое ребро учитывается дважды, значит, ${edges*2} / 2 = ${edges}.`]],
      extended: ['Инвариант', `Ученица утверждает: существует неориентированный граф, в котором ровно ${2*k+1} вершин нечётной степени, а остальные степени чётные. Объясните, возможно ли это.`, 'Нет. В сумме степеней нечётные слагаемые встречались бы нечётное число раз, значит, сумма была бы нечётной. Но она равна удвоенному числу рёбер и потому чётна.'] };
  }
  if (subjectId === 'physics') {
    const speed = 4+k, time = 3+k, mass = 2+k, force=3*mass, ohms=2+k, volts=3*ohms;
    return { title:'Механика и электрическая цепь', short:[
      ['Равномерное движение', `Тележка равномерно движется со скоростью ${speed} м/с в течение ${time} с. Найдите путь в метрах.`, String(speed*time),null,`s = vt = ${speed} × ${time} = ${speed*time} м.`],
      ['Второй закон Ньютона',`На тело массой ${mass} кг действует равнодействующая ${force} Н. Найдите модуль ускорения в м/с².`,String(force/mass),null,`a = F/m = ${force}/${mass} = 3 м/с².`],
      ['Закон Ома',`Напряжение на резисторе сопротивлением ${ohms} Ом равно ${volts} В. Найдите силу тока в амперах.`,'3',null,`I = U/R = ${volts}/${ohms} = 3 А.`]],
      extended:['Средняя скорость',`Пешеход шёл ${k+1} ч со скоростью 4 км/ч, затем ${k+2} ч со скоростью 6 км/ч, без остановок. Как найти среднюю скорость за весь путь? Укажите точную дробь или число.`,`Общий путь равен 4 × ${k+1} + 6 × ${k+2} = ${4*(k+1)+6*(k+2)} км, время — ${2*k+3} ч. Искомая скорость: ${4*(k+1)+6*(k+2)}/${2*k+3} км/ч. Полусумма скоростей неверна, потому что интервалы времени различны.`] };
  }
  if (subjectId === 'chemistry') {
    const total = 100+20*k, salt=total/10;
    return { title:'Состав и расчёты', short:[
      ['Массовая доля',`В растворе общей массой ${total} г содержится ${salt} г поваренной соли. Какова массовая доля соли в процентах?`,'10',null,`ω = ${salt} / ${total} × 100% = 10%.`],
      ['Количество вещества',`Масса образца воды ${18*k} г. Примите молярную массу воды равной 18 г/моль. Сколько молей воды в образце?`,String(k),null,`n = m/M = ${18*k}/18 = ${k} моль.`],
      ['Формула вещества',`Сколько атомов кислорода содержится в ${k} молекулах CO₂?`,String(2*k),null,`В каждой молекуле два атома кислорода; всего 2 × ${k} = ${2*k}.`]],
      extended:['Разбавление раствора',`К ${total} г 10%-го водного раствора поваренной соли добавили ${total} г чистой воды. Вещества не терялись. Объясните, как изменились масса соли и её массовая доля.`,`Масса соли осталась ${salt} г, поскольку добавили только воду. Общая масса стала ${2*total} г. Новая массовая доля — ${salt}/${2*total} × 100% = 5%.`] };
  }
  if (!['math','math_prof','math_base'].includes(subjectId)) throw new Error('Неизвестный предмет');
  const area=(4+k)*(3+k), price=(10+k)*100;
  const set:PracticeSet = {title:'Уравнения, геометрия и проценты', short:[
    ['Линейное уравнение',`Решите уравнение: ${b}x + ${a} = ${b*x+a}. Запишите x.`,String(x),null,`Переносим ${a} вправо: ${b}x = ${b*x}. Делим на ${b}: x = ${x}.`],
    ['Площадь',`Основание параллелограмма равно ${4+k} см, высота к этому основанию — ${3+k} см. Найдите площадь в см².`,String(area),null,`S = основание × высота = ${4+k} × ${3+k} = ${area} см².`],
    ['Процент от числа',`Книга стоила ${price} ₽. Сколько рублей она стоит после скидки 20%?`,String(price*0.8),null,`После скидки остаётся 80% начальной цены: ${price} × 0,8 = ${price*0.8} ₽.`]],
    extended:['Проверка рассуждения',`Цену покупки ${price} ₽ сначала увеличили на 20%, затем снизили на 20% от новой цены. Вернулась ли исходная цена? Объясните на числах.`,`После повышения цена равна ${price*1.2} ₽, после снижения — ${Math.round(price*.96)} ₽. Множитель 1,2 × 0,8 = 0,96: итог на 4% ниже исходной цены. Проценты взяты от разных оснований.`] };
  if(subjectId==='math_prof') {
    set.title='Функции, вероятность и квадратные уравнения';
    set.short[0]=['Производная',`Найдите значение производной f(x) = x² + ${b}x в точке x = ${x}.`,String(2*x+b),null,`f′(x) = 2x + ${b}; f′(${x}) = ${2*x+b}.`];
    set.short[1]=['Вероятность',`В коробке ${k} белых и ${3*k} синих шаров. Все шары равновероятны при выборе. Какова вероятность выбрать белый шар? Ответ запишите десятичной дробью.`,'0.25',null,`P = ${k}/${4*k} = 0,25.`];
    set.extended=['Квадратное уравнение',`Найдите оба корня уравнения x² − ${2*k+2}x + ${k*(k+2)} = 0. Приведите разложение на множители.`,`(x − ${k})(x − ${k+2}) = 0. Произведение равно нулю, когда x = ${k} или x = ${k+2}. Проверка: сумма корней ${2*k+2}, произведение ${k*(k+2)}.`];
  }
  return set;
}

export function getLegacyVariantSummaries(exam:ExamKind,subjectId:string,count=6):VariantSummary[] {
  const limit=FIXED_SETS[subjectId]?1:6;
  return Array.from({length:Math.min(Math.max(0,count),limit)},(_,i)=>{
    const number=i+1, set=makePractice(subjectId,number,exam);
    return {id:`${exam}_${subjectId}_practice2_v${number}`,exam,subjectId,number,title:`Тренировка ${number}: ${set.title}`, year:2026,sourceName:AUTHOR,sourceUrl:'',difficulty:'Базовый',totalTasks:set.short.length+1,maxPrimary:set.short.length,durationMinutes:25};
  });
}
function buildLegacyVariantTasks(exam:ExamKind,subjectId:string,variant:VariantSummary):EgeFullTask[] {
  const set=makePractice(subjectId,variant.number,exam);
  const base={subject:subjectId as EgeFullTask['subject'],year:variant.year,sourceName:AUTHOR,sourceUrl:'',criteriaKey:null};
  return [...set.short.map(([topic,prompt,answer,options,solution],i):EgeFullTask=>({...base,id:`${variant.id}_t${i+1}`,taskNumber:i+1,part:1,topic,prompt,options,correctAnswer:answer,numericAnswer:options?null:answer,solutionText:solution,maxPoints:1})),
    {...base,id:`${variant.id}_t${set.short.length+1}`,taskNumber:set.short.length+1,part:2,topic:set.extended[0],prompt:set.extended[1],options:null,correctAnswer:null,numericAnswer:null,solutionText:set.extended[2],maxPoints:0}];
}


/** These are new authored mock exams, deliberately distinct from the old four-item practice IDs. */
export function getVariantSummaries(exam:ExamKind,subjectId:string,count=FULL_VARIANT_COUNT):VariantSummary[] {
  const spec=getExamSpecification(exam,subjectId);
  if(!spec)return [];
  const length=Number.isFinite(count)?Math.min(FULL_VARIANT_COUNT,Math.max(0,Math.floor(count))):0;
  return Array.from({length},(_,i)=>({
    id:`${exam}_${subjectId}_mock2027_v${i+1}`, exam, subjectId, number:i+1,
    title:`Пробный вариант №${i+1}`, year:2027, sourceName:AUTHOR, sourceUrl:spec.sourceUrl,
    difficulty:'Средний',totalTasks:spec.totalTasks,maxPrimary:spec.maxPrimary,
    durationMinutes:spec.durationMinutes,notes:spec.notes,sharedManualPoints:spec.sharedManualPoints,
  }));
}

export function buildFullVariantTasks(exam:ExamKind,subjectId:string,variant:VariantSummary):EgeFullTask[] {
  if(variant.exam!==exam||variant.subjectId!==subjectId)return [];
  if(variant.id===`${exam}_${subjectId}_practice2_v${variant.number}`)return buildLegacyVariantTasks(exam,subjectId,variant);
  if(!Number.isInteger(variant.number)||variant.number<1||variant.number>FULL_VARIANT_COUNT||
    variant.id!==`${exam}_${subjectId}_mock2027_v${variant.number}`)return [];
  const id=`${exam}:${subjectId}`;
  const builder=BUILDERS.find(([spec])=>Object.prototype.hasOwnProperty.call(spec,id))?.[1];
  if(!builder)return [];
  const tasks:FullExamTaskSeed[]=builder(exam,subjectId,variant.number);
  return tasks.map((seed):EgeFullTask=>({
    ...seed,id:`${variant.id}_t${seed.taskNumber}`,subject:subjectId as EgeFullTask['subject'],
    year:2027,sourceName:AUTHOR,sourceUrl:'',criteriaKey:null,
    numericAnswer:seed.options||seed.correctAnswer===null?null:seed.correctAnswer,
  }));
}
