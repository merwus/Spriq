import type { SandboxLang } from '../services/codeSandbox';
import { EXTRA_CUSTOM_COURSES } from './customCoursesExtra.ts';

export type CustomStepType =
  | 'theory'
  | 'quiz'
  | 'short_answer'
  | 'flashcards'
  | 'matching'
  | 'ordering'
  | 'fill_blank'
  | 'checklist'
  | 'code'
  | 'media'
  | 'resource'
  | 'assignment'
  | 'assessment';

export const STEP_TYPE_META: Record<CustomStepType, { label: string; desc: string }> = {
  theory: { label: 'Теория / Лекция', desc: 'Текст, тезисы, ссылки и разбор материала' },
  quiz: { label: 'Тест с вариантами', desc: 'Один или несколько правильных ответов' },
  short_answer: { label: 'Краткий ответ', desc: 'Текстовый или числовой ввод с автопроверкой' },
  flashcards: { label: 'Карточки запоминания', desc: 'Переворачиваемые пары «термин ↔ определение»' },
  matching: { label: 'Сопоставление пар', desc: 'Связать термины, даты, понятия и значения' },
  ordering: { label: 'Порядок / Хронология', desc: 'Расставить события, шаги или слова по порядку' },
  fill_blank: { label: 'Пропуски в тексте', desc: 'Вставить слова прямо внутрь текста ({{ответ}})' },
  checklist: { label: 'Практика / Чек-лист', desc: 'Пошаговый кейс или лабораторная с отметками' },
  media: { label: 'Мультимедиа', desc: 'Изображение, видео, аудио или внешняя ссылка с текстовым пояснением' },
  resource: { label: 'Материал и ссылка', desc: 'Учебный источник, конспект или внешнее чтение' },
  assignment: { label: 'Самостоятельная работа', desc: 'Открытый ответ с критериями и образцом для самопроверки' },
  assessment: { label: 'Итоговая проверка', desc: 'Несколько вопросов и проходной балл' },
  code: { label: 'Задача с кодом', desc: 'Редактор кода, проверка и терминал (JS / SQL / Python)' },
};

export const COURSE_CATEGORIES = [
  'Иностранные языки',
  'Математика и наука',
  'История и гуманитарные',
  'Бизнес и финансы',
  'Медицина и здоровье',
  'Право и общество',
  'Дизайн и творчество',
  'Подготовка к экзаменам',
  'Программирование',
  'Личная эффективность',
  'Другое',
];

export interface PairItem {
  left: string;
  right: string;
}

export interface CustomAssessmentQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndices: number[];
  explanation: string;
  kind?: 'single' | 'multi' | 'short';
  acceptedAnswers?: string[];
}

export interface CustomCourseStep {
  id: string;
  title: string;
  type: CustomStepType;
  body: string;
  hint?: string;
  explanation?: string;
  // theory
  keyPoints?: string[];
  resourceUrl?: string;
  // quiz
  options?: string[];
  correctIndex?: number;
  multiSelect?: boolean;
  correctIndices?: number[];
  // short_answer
  acceptedAnswers?: string[];
  // flashcards / matching
  pairs?: PairItem[];
  // ordering
  orderedItems?: string[];
  // fill_blank (использует шаблон с {{слово}})
  blankTemplate?: string;
  // checklist
  checklistItems?: string[];
  // code
  lang?: SandboxLang;
  starterCode?: string;
  expectedOutput?: string;
  sqlSolution?: string;
  mediaUrl?: string;
  mediaKind?: 'image' | 'audio' | 'video' | 'link';
  mediaAlt?: string;
  transcript?: string;
  resourceLabel?: string;
  rubric?: string[];
  sampleAnswer?: string;
  questions?: CustomAssessmentQuestion[];
  passPercent?: number;
  estimatedMinutes?: number;
}

export interface CustomCourseModule {
  id: string;
  title: string;
  goal?: string;
  steps: CustomCourseStep[];
}

export interface CustomCourse {
  id: string;
  title: string;
  author: string;
  description: string;
  category: string;
  keywords?: string[];
  level: 'Базовый' | 'Средний' | 'Продвинутый';
  accent: string;
  isUserCreated?: boolean;
  status?: 'draft' | 'published';
  visibility?: 'private' | 'public';
  revision?: number;
  publishedRevision?: number | null;
  publishedAt?: string | null;
  publishedVisibility?: 'public' | 'private' | null;
  authorUserId?: number | null;
  isServerBacked?: boolean;
  hasPublishedVersion?: boolean;
  objectives?: string[];
  prerequisites?: string[];
  audience?: string;
  estimatedMinutes?: number;
  learnersCount: number;
  updatedAt: string;
  modules: CustomCourseModule[];
}

const COURSES_KEY = 'spriq_custom_courses_v1';
const ENROLLED_KEY = 'spriq_custom_enrolled_v1';
const FAVORITES_KEY = 'spriq_custom_favorites_v1';
const STEP_DONE_KEY = 'spriq_custom_steps_done_v1';

export const STARTER_CUSTOM_COURSES: CustomCourse[] = [
  {
    id: 'cc_finance_life',
    title: 'Личные финансы и грамотное планирование',
    author: 'elena_fin',
    description:
      'Универсальный курс без программирования: подушка безопасности, сложный процент, защита от импульсивных трат — карточки, сопоставление, пропуски и практический чек-лист.',
    category: 'Бизнес и финансы',
    keywords: ['личные финансы', 'бюджет', '50/30/20', 'подушка безопасности', 'инфляция', 'сложный процент', 'ликвидность', 'сбережения', 'деньги'],
    level: 'Базовый',
    accent: '#0d9488',
    learnersCount: 1510,
    updatedAt: '2026-12-26',
    modules: [
      {
        id: 'fm1',
        title: 'Модуль 1. Основы личного бюджета',
        goal: 'Разобраться в базовых терминах и собрать собственный план расходов.',
        steps: [
          {
            id: 'cc_fin_s1',
            title: 'Правило распределения бюджета 50/30/20',
            type: 'theory',
            body: 'Метод помогает без сложных таблиц поддерживать баланс между текущим комфортом и финансовой устойчивостью.',
            keyPoints: [
              '50% — обязательные расходы (жильё, еда, связь, транспорт)',
              '30% — желания и отдых (кафе, хобби, поездки)',
              '20% — сбережения, подушка безопасности и долгосрочные цели',
            ],
          },
          {
            id: 'cc_fin_s2',
            title: 'Карточки ключевых терминов',
            type: 'flashcards',
            body: 'Переверните каждую карточку, чтобы закрепить финансовые понятия.',
            pairs: [
              { left: 'Ликвидность', right: 'Скорость превращения актива в деньги без заметной потери стоимости' },
              { left: 'Сложный процент', right: 'Начисление процентов не только на вклад, но и на уже накопленные проценты' },
              { left: 'Инфляция', right: 'Устойчивый рост общего уровня цен и снижение покупательной способности денег' },
              { left: 'Подушка безопасности', right: 'Резерв на 3–6 месяцев обязательных расходов на случай форс-мажора' },
            ],
          },
          {
            id: 'cc_fin_s3',
            title: 'Заполните пропуски в формуле',
            type: 'fill_blank',
            body: 'Впишите недостающие значения по правилу 50/30/20.',
            blankTemplate:
              'На обязательные расходы выделяют {{50}}% дохода, на желания — {{30}}%, а на сбережения и цели — {{20}}%.',
          },
          {
            id: 'cc_fin_s4',
            title: 'Чек-лист первой финансовой недели',
            type: 'checklist',
            body: 'Отметьте шаги, которые уже выполнены или готовы к запуску.',
            checklistItems: [
              'Посчитать сумму обязательных трат за месяц',
              'Определить размер подушки безопасности (минимум 3 месяца)',
              'Настроить автоматический перевод сбережений в день дохода',
              'Проверить и отключить неиспользуемые подписки',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'cc_history_20',
    title: 'История XX века: хронология и термины',
    author: 'dmitry_hist',
    description:
      'Интерактивный разбор ключевых этапов столетия: расстановка событий по хронологии, сопоставление понятий, краткий ответ и проверка фактов.',
    category: 'История и гуманитарные',
    keywords: ['история', 'xx век', 'хронология', '1914', '1922', '1939', '1961', 'ссср', 'гагарин', 'индустриализация', 'дипломатия', 'реформа'],
    level: 'Средний',
    accent: '#7c3aed',
    learnersCount: 940,
    updatedAt: '2026-12-24',
    modules: [
      {
        id: 'hm1',
        title: 'Модуль 1. От начала века до середины столетия',
        goal: 'Научиться уверенно выстраивать последовательность ключевых событий.',
        steps: [
          {
            id: 'cc_hist_s1',
            title: 'Выстройте события по хронологии',
            type: 'ordering',
            body: 'Расставьте события от самого раннего (сверху) к самому позднему (снизу).',
            orderedItems: [
              'Начало Первой мировой войны (1914)',
              'Образование СССР (1922)',
              'Начало Второй мировой войны (1939)',
              'Полёт Юрия Гагарина в космос (1961)',
            ],
            explanation: 'Последовательность: 1914 → 1922 → 1939 → 1961.',
          },
          {
            id: 'cc_hist_s2',
            title: 'Сопоставьте термин и значение',
            type: 'matching',
            body: 'Соедините каждое понятие с его точным определением.',
            pairs: [
              { left: 'Индустриализация', right: 'Ускоренное развитие крупной машинной промышленности' },
              { left: 'Дипломатия', right: 'Ведение международных переговоров и внешней политики' },
              { left: 'Реформа', right: 'Постепенное преобразование, проводимое властью' },
            ],
          },
          {
            id: 'cc_hist_s3',
            title: 'Краткий ответ: год первого полёта человека в космос',
            type: 'short_answer',
            body: 'Введите год первого полёта Ю. А. Гагарина в космос (четыре цифры).',
            acceptedAnswers: ['1961'],
            explanation: '12 апреля 1961 года состоялся первый полёт человека в космос.',
          },
        ],
      },
    ],
  },
  {
    id: 'cc_js_lab',
    title: 'Практический JavaScript с терминалом',
    author: 'alex_dev',
    description:
      'Пошаговый практикум: переменные, замыкания, массивы и живое выполнение кода в изолированном браузерном терминале.',
    category: 'Программирование',
    keywords: ['javascript', 'js', 'веб', 'функции', 'массивы', 'event loop', 'терминал', 'promise', 'код', 'фронтенд'],
    level: 'Базовый',
    accent: '#0891b2',
    learnersCount: 1248,
    updatedAt: '2026-12-20',
    modules: [
      {
        id: 'm1',
        title: 'Модуль 1. Функции и вывод',
        steps: [
          {
            id: 'cc_js_s1',
            title: 'Как работает этот практикум',
            type: 'theory',
            body: 'Каждый шаг с кодом запускается прямо в браузере через изолированный Web Worker. Используйте console.log(...) для вывода результата в терминал.',
          },
          {
            id: 'cc_js_s2',
            title: 'Проверка: сумма чётных чисел',
            type: 'code',
            body: 'Напишите код, который выводит сумму всех чётных чисел от 1 до 10 через console.log().',
            lang: 'javascript',
            starterCode: `const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];\nconsole.log(nums.filter(x => x % 2 === 0).reduce((a, b) => a + b, 0));`,
            expectedOutput: '30',
            hint: 'Используйте filter и reduce.',
          },
          {
            id: 'cc_js_s3',
            title: 'Тест: Event Loop',
            type: 'quiz',
            body: 'Что выполнится раньше в JavaScript после синхронного кода?',
            options: [
              'setTimeout(..., 0)',
              'Микрозадача Promise.then(...)',
              'setInterval(..., 0)',
              'requestAnimationFrame',
            ],
            correctIndex: 1,
            explanation: 'Очередь microtasks всегда полностью очищается до следующего macrotask.',
          },
        ],
      },
    ],
  },
  {
    id: 'cc_sql_dwh',
    title: 'SQL-аналитика на реальной SQLite',
    author: 'maria_data',
    description:
      'Живая база attempts(id, user_id, module, score): пишите запросы, смотрите таблицу в терминале и разбирайтесь с агрегатами.',
    category: 'Математика и наука',
    keywords: ['sql', 'sqlite', 'аналитика', 'запросы', 'group by', 'данные', 'агрегаты', 'базы данных'],
    level: 'Средний',
    accent: '#ea580c',
    learnersCount: 892,
    updatedAt: '2026-12-22',
    modules: [
      {
        id: 'sm1',
        title: 'Модуль 1. Агрегации и фильтры',
        steps: [
          {
            id: 'cc_sql_s1',
            title: 'Практика: подсчёт попыток по модулям',
            type: 'code',
            body: 'Для каждого модуля выведите его название и количество попыток. Сортируйте по убыванию количества, при равенстве — по алфавиту.',
            lang: 'sql',
            starterCode: `SELECT module, COUNT(*) AS cnt\nFROM attempts\n-- Добавьте группировку и сортировку\n;`,
            expectedOutput: 'math | 4\nsql | 4\nege | 3',
            sqlSolution: 'SELECT module, COUNT(*) AS cnt FROM attempts GROUP BY module ORDER BY cnt DESC, module ASC',
            hint: 'Проверьте GROUP BY module.',
          },
        ],
      },
    ],
  },
  ...EXTRA_CUSTOM_COURSES,
];

function readUserCourses(): CustomCourse[] {
  try {
    const raw = window.localStorage.getItem(COURSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomCourse[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserCourses(courses: CustomCourse[]): void {
  try {
    window.localStorage.setItem(COURSES_KEY, JSON.stringify(courses));
  } catch {
    // ignore
  }
}

export function getAllCustomCourses(): CustomCourse[] {
  return [...readUserCourses(), ...STARTER_CUSTOM_COURSES];
}

export function upsertUserCourse(course: CustomCourse): CustomCourse[] {
  const existing = readUserCourses();
  const idx = existing.findIndex((c) => c.id === course.id);
  const next =
    idx >= 0
      ? existing.map((c, i) => (i === idx ? course : c))
      : [{ ...course, isUserCreated: true }, ...existing];
  saveUserCourses(next);
  return next;
}

export function deleteUserCourse(courseId: string): CustomCourse[] {
  const next = readUserCourses().filter((c) => c.id !== courseId);
  saveUserCourses(next);
  return next;
}

type CourseLearnerScope = 'guest' | string;
const scopedCourseList=(base:string,scope:CourseLearnerScope)=>scope==='guest'?base:base.replace('_v1','_v2')+':'+encodeURIComponent(scope);
function readIds(key:string):string[]{
  try {
    const value:unknown=JSON.parse(window.localStorage.getItem(key)??'[]');
    return Array.isArray(value)?[...new Set(value.filter((id):id is string=>typeof id==='string'&&id.length>0&&id.length<=400))]:[];
  }catch{return [];}
}
function toggleId(key:string,id:string):string[]{
  const cur=new Set(readIds(key));
  if(cur.has(id))cur.delete(id);else cur.add(id);
  const next=Array.from(cur);
  try{window.localStorage.setItem(key,JSON.stringify(next));}catch{/* no durable storage */}
  return next;
}
export function getEnrolledCourseIds(scope:CourseLearnerScope='guest'):string[]{
  return readIds(scopedCourseList(ENROLLED_KEY,scope));
}
export function toggleEnrollCourse(courseId:string,scope:CourseLearnerScope='guest'):string[]{
  return toggleId(scopedCourseList(ENROLLED_KEY,scope),courseId);
}
export function getDoneCustomStepIds():string[]{return readIds(STEP_DONE_KEY);}
export function markCustomStepDone(stepId:string):string[]{
  const next=[...new Set([...getDoneCustomStepIds(),stepId])];
  try{window.localStorage.setItem(STEP_DONE_KEY,JSON.stringify(next));}catch{/* no durable storage */}
  return next;
}
export function getFavoriteCourseIds(scope:CourseLearnerScope='guest'):string[]{
  return readIds(scopedCourseList(FAVORITES_KEY,scope));
}
export function toggleFavoriteCourse(courseId:string,scope:CourseLearnerScope='guest'):string[]{
  return toggleId(scopedCourseList(FAVORITES_KEY,scope),courseId);
}
/** The old raw step IDs are safe only for the bundled curriculum. An author may
 * pick the same step ID in another course. Never treat a legacy raw ID as proof
 * of completing independently authored content or a different public revision. */
export function courseCompletionKey(course:Pick<CustomCourse,'id'|'isUserCreated'|'isServerBacked'|'publishedRevision'>,stepId:string,privateStudy=false):string{
  if(!course.isUserCreated&&!course.isServerBacked)return stepId;
  return 'course_step_v2:'+JSON.stringify([course.id,stepId,privateStudy?'private':course.publishedRevision??0]);
}
export function isBuiltInCourseId(id:string):boolean{return STARTER_CUSTOM_COURSES.some(c=>c.id===id);}

export function countCourseSteps(course: CustomCourse): number {
  return course.modules.reduce((sum, m) => sum + m.steps.length, 0);
}
