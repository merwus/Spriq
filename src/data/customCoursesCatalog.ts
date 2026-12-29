import type { SandboxLang } from '../services/codeSandbox';

export type CustomStepType = 'theory' | 'quiz' | 'code';

export interface CustomCourseStep {
  id: string;
  title: string;
  type: CustomStepType;
  body: string;
  // Для quiz
  options?: string[];
  correctIndex?: number;
  explanation?: string;
  // Для code
  lang?: SandboxLang;
  starterCode?: string;
  expectedOutput?: string;
  hint?: string;
}

export interface CustomCourseModule {
  id: string;
  title: string;
  steps: CustomCourseStep[];
}

export interface CustomCourse {
  id: string;
  title: string;
  author: string;
  description: string;
  category: string;
  level: 'Базовый' | 'Средний' | 'Продвинутый';
  accent: string;
  isUserCreated?: boolean;
  learnersCount: number;
  updatedAt: string;
  modules: CustomCourseModule[];
}

const COURSES_KEY = 'spriq_custom_courses_v1';
const ENROLLED_KEY = 'spriq_custom_enrolled_v1';
const STEP_DONE_KEY = 'spriq_custom_steps_done_v1';

export const STARTER_CUSTOM_COURSES: CustomCourse[] = [
  {
    id: 'cc_js_lab',
    title: 'Практический JavaScript с терминалом',
    author: 'alex_dev',
    description:
      'Пошаговый мини-курс в духе Stepik: переменные, замыкания, массивы и живое выполнение кода в изолированном браузерном терминале.',
    category: 'Программирование',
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
            body: 'В этом курсе каждый шаг с кодом запускается прямо в браузере через изолированный Web Worker. Используйте console.log(...) для вывода результата — терминал покажет stdout, ошибки и время выполнения.',
          },
          {
            id: 'cc_js_s2',
            title: 'Проверка: сумма чётных чисел',
            type: 'code',
            body: 'Напишите код, который выводит сумму всех чётных чисел от 1 до 10 через console.log().',
            lang: 'javascript',
            starterCode: `const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];\n// посчитайте сумму чётных и выведите через console.log\nconsole.log(0);`,
            expectedOutput: '30',
            hint: 'Используйте nums.filter(x => x % 2 === 0).reduce((a, b) => a + b, 0)',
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
            explanation: 'Очередь microtasks (Promise.then) всегда полностью опустошается до следующего macrotask.',
          },
        ],
      },
      {
        id: 'm2',
        title: 'Модуль 2. Строки и алгоритмы',
        steps: [
          {
            id: 'cc_js_s4',
            title: 'Задача: проверка палиндрома',
            type: 'code',
            body: 'Определите, является ли строка "spriq" палиндромом, и выведите true или false.',
            lang: 'javascript',
            starterCode: `const word = "spriq";\nconst reversed = word.split("").reverse().join("");\nconsole.log(word === reversed);`,
            expectedOutput: 'false',
            hint: 'Сравните word === reversed и выведите результат.',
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
      'Живая база attempts(id, user_id, module, score): пишите запросы, смотрите таблицу в терминале и разбирайтесь с оконными функциями.',
    category: 'Аналитика данных',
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
            title: 'Схема учебной базы attempts',
            type: 'theory',
            body: 'Встроенная база SQLite WASM содержит таблицу attempts (id, user_id, module, score) с попытками по модулям math, sql и ege. Все запросы выполняются локально в браузере.',
          },
          {
            id: 'cc_sql_s2',
            title: 'Практика: средний балл по модулям',
            type: 'code',
            body: 'Выведите module и COUNT(*) AS cnt для модуля sql из таблицы attempts (ожидаем увидеть строку sql в терминале).',
            lang: 'sql',
            starterCode: `SELECT module, COUNT(*) AS cnt\nFROM attempts\nGROUP BY module\nORDER BY cnt DESC;`,
            expectedOutput: 'sql',
            hint: 'Убедитесь, что выбрана таблица attempts и есть GROUP BY module.',
          },
        ],
      },
    ],
  },
  {
    id: 'cc_py_scripts',
    title: 'Python: быстрые скрипты и автоматизация',
    author: 'ivan_ml',
    description:
      'Короткий практикум для тех, кто хочет писать чистые скрипты Python: работа со строками, f-строками и проверками.',
    category: 'Программирование',
    level: 'Базовый',
    accent: '#16a34a',
    learnersCount: 1640,
    updatedAt: '2026-12-18',
    modules: [
      {
        id: 'pm1',
        title: 'Модуль 1. Быстрый старт',
        steps: [
          {
            id: 'cc_py_s1',
            title: 'Вывод результата в терминал',
            type: 'code',
            body: 'Объявите переменную name = "Spriq" и выведите "Hello, Spriq" с помощью f-строки.',
            lang: 'python',
            starterCode: `name = "Spriq"\nprint(f"Hello, {name}")`,
            expectedOutput: 'Hello, Spriq',
            hint: 'Проверьте точный регистр строки: Hello, Spriq.',
          },
          {
            id: 'cc_py_s2',
            title: 'Тест: списки vs кортежи',
            type: 'quiz',
            body: 'Какое главное свойство отличает tuple от list в Python?',
            options: [
              'В tuple нельзя хранить числа',
              'tuple неизменяем (immutable) и может быть ключом dict',
              'list всегда быстрее tuple',
              'tuple не поддерживает индексацию',
            ],
            correctIndex: 1,
            explanation: 'Неизменяемость позволяет хешировать кортеж (если его элементы также хешируемы).',
          },
        ],
      },
    ],
  },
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
    // Ignore quota errors
  }
}

export function getAllCustomCourses(): CustomCourse[] {
  return [...readUserCourses(), ...STARTER_CUSTOM_COURSES];
}

export function getUserCreatedCourses(): CustomCourse[] {
  return readUserCourses();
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

export function getEnrolledCourseIds(): string[] {
  try {
    const raw = window.localStorage.getItem(ENROLLED_KEY);
    if (!raw) return ['cc_js_lab'];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleEnrollCourse(courseId: string): string[] {
  const cur = new Set(getEnrolledCourseIds());
  if (cur.has(courseId)) cur.delete(courseId);
  else cur.add(courseId);
  const next = Array.from(cur);
  try {
    window.localStorage.setItem(ENROLLED_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function getDoneCustomStepIds(): string[] {
  try {
    const raw = window.localStorage.getItem(STEP_DONE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markCustomStepDone(stepId: string): string[] {
  const cur = new Set(getDoneCustomStepIds());
  cur.add(stepId);
  const next = Array.from(cur);
  try {
    window.localStorage.setItem(STEP_DONE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function countCourseSteps(course: CustomCourse): number {
  return course.modules.reduce((sum, m) => sum + m.steps.length, 0);
}
