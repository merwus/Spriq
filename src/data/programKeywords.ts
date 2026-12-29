/**
 * Списки ключевых слов для всех образовательных разделов и пользовательских направлений,
 * а также структура карты эллипсов-облаков востребованности за последние 3 месяца.
 */

export interface CloudSubDomain {
  id: string;
  label: string;
  demand3m: number;
  keywords: string[];
  /** Относительное смещение внутри родительского эллипса (-1..1). */
  ox: number;
  oy: number;
  rxScale: number;
  ryScale: number;
}

export interface CloudDomainNode {
  category: string;
  shortLabel: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Спокойный пастельный цвет большого облака (светлая / тёмная тема). */
  fillLight: string;
  fillDark: string;
  /** Минимально отличающийся оттенок для вложенных эллипсов-подразделов. */
  subFillLight: string;
  subFillDark: string;
  stroke: string;
  demand3m: number;
  keywords: string[];
  subdomains: CloudSubDomain[];
}

export const CLOUD_DOMAINS: CloudDomainNode[] = [
  {
    category: 'Программирование',
    shortLabel: 'Программирование',
    cx: 560,
    cy: 318,
    rx: 215,
    ry: 158,
    fillLight: '#d8ecea',
    fillDark: '#1b3838',
    subFillLight: '#c8e3e0',
    subFillDark: '#234747',
    stroke: '#0f766e',
    demand3m: 6840,
    keywords: [
      'код', 'программирование', 'python', 'питон', 'javascript', 'typescript', 'js', 'ts',
      'sql', 'бд', 'базы данных', 'go', 'golang', 'rust', 'cpp', 'c++', 'java', 'react',
      'backend', 'frontend', 'api', 'rest', 'алгоритмы', 'ооп', 'solid', 'fastapi', 'node',
    ],
    subdomains: [
      {
        id: 'sub_py_ai',
        label: 'Python и ИИ',
        demand3m: 2180,
        keywords: ['python', 'питон', 'fastapi', 'ии', 'ml', 'нейросети', 'pytest', 'pandas', 'автоматизация'],
        ox: -0.34,
        oy: -0.24,
        rxScale: 0.36,
        ryScale: 0.25,
      },
      {
        id: 'sub_js_web',
        label: 'JS и Web',
        demand3m: 1840,
        keywords: ['javascript', 'js', 'typescript', 'ts', 'react', 'frontend', 'веб', 'html', 'css', 'event loop', 'терминал'],
        ox: 0.35,
        oy: -0.21,
        rxScale: 0.34,
        ryScale: 0.24,
      },
      {
        id: 'sub_sql_data',
        label: 'SQL и данные',
        demand3m: 1290,
        keywords: ['sql', 'sqlite', 'postgres', 'аналитика', 'dbt', 'данные', 'запросы', 'dwh', 'etl'],
        ox: -0.28,
        oy: 0.32,
        rxScale: 0.32,
        ryScale: 0.23,
      },
      {
        id: 'sub_sys_cs',
        label: 'Go / Rust / CS',
        demand3m: 980,
        keywords: ['go', 'golang', 'rust', 'c++', 'cpp', 'java', 'алгоритмы', 'графы', 'паттерны', 'системный дизайн'],
        ox: 0.33,
        oy: 0.31,
        rxScale: 0.32,
        ryScale: 0.23,
      },
    ],
  },
  {
    category: 'Иностранные языки',
    shortLabel: 'Языки',
    cx: 214,
    cy: 170,
    rx: 138,
    ry: 96,
    fillLight: '#e0e7f8',
    fillDark: '#1f2842',
    subFillLight: '#d2dcf3',
    subFillDark: '#273354',
    stroke: '#3b82f6',
    demand3m: 4120,
    keywords: [
      'английский', 'english', 'язык', 'иностранные языки', 'cefr', 'a0', 'a1', 'a2', 'b1', 'b2', 'c1', 'c2',
      'словарь', 'лексика', 'грамматика', 'диалоги', 'аудирование', 'говорение', 'srs', 'испанский', 'немецкий',
    ],
    subdomains: [
      {
        id: 'sub_en_core',
        label: 'Английский',
        demand3m: 2650,
        keywords: ['английский', 'english', 'cefr', 'грамматика', 'диалоги', 'аудирование'],
        ox: -0.22,
        oy: 0.14,
        rxScale: 0.42,
        ryScale: 0.29,
      },
      {
        id: 'sub_vocab_srs',
        label: 'Словарь SM-2',
        demand3m: 1470,
        keywords: ['словарь', 'лексика', 'карточки', 'srs', 'sm-2', 'перевод'],
        ox: 0.42,
        oy: -0.08,
        rxScale: 0.36,
        ryScale: 0.26,
      },
    ],
  },
  {
    category: 'Бизнес и финансы',
    shortLabel: 'Бизнес и финансы',
    cx: 912,
    cy: 168,
    rx: 146,
    ry: 98,
    fillLight: '#dcf0e3',
    fillDark: '#1a3327',
    subFillLight: '#cde6d6',
    subFillDark: '#224233',
    stroke: '#059669',
    demand3m: 3480,
    keywords: [
      'финансы', 'бюджет', 'личные финансы', 'инвестиции', 'деньги', 'экономика', 'бизнес',
      'инфляция', 'сложный процент', 'ликвидность', 'подушка безопасности', 'kpi', 'маркетинг', '50/30/20',
    ],
    subdomains: [
      {
        id: 'sub_personal_fin',
        label: 'Личный бюджет',
        demand3m: 1960,
        keywords: ['личные финансы', 'бюджет', 'подушка безопасности', '50/30/20', 'сбережения', 'расходы'],
        ox: -0.26,
        oy: 0.14,
        rxScale: 0.42,
        ryScale: 0.29,
      },
      {
        id: 'sub_invest',
        label: 'Инвестиции',
        demand3m: 1520,
        keywords: ['инвестиции', 'сложный процент', 'ликвидность', 'акции', 'экономика', 'инфляция'],
        ox: 0.42,
        oy: -0.06,
        rxScale: 0.36,
        ryScale: 0.27,
      },
    ],
  },
  {
    category: 'Математика и наука',
    shortLabel: 'Математика и наука',
    cx: 215,
    cy: 454,
    rx: 144,
    ry: 98,
    fillLight: '#e3ecfa',
    fillDark: '#1e2c40',
    subFillLight: '#d4e2f7',
    subFillDark: '#263752',
    stroke: '#0284c7',
    demand3m: 3190,
    keywords: [
      'математика', 'алгебра', 'геометрия', 'матан', 'пределы', 'логарифмы', 'лопиталь',
      'физика', 'химия', 'биология', 'аналитика', 'статистика', 'логика', 'наука', 'sql',
    ],
    subdomains: [
      {
        id: 'sub_math_an',
        label: 'Матан и SQL',
        demand3m: 1850,
        keywords: ['матан', 'математика', 'статистика', 'sql', 'аналитика', 'данные', 'sqlite'],
        ox: -0.25,
        oy: 0.12,
        rxScale: 0.42,
        ryScale: 0.29,
      },
      {
        id: 'sub_science',
        label: 'Физика и наука',
        demand3m: 1340,
        keywords: ['физика', 'химия', 'биология', 'наука', 'логика', 'исследование'],
        ox: 0.42,
        oy: -0.08,
        rxScale: 0.36,
        ryScale: 0.26,
      },
    ],
  },
  {
    category: 'Подготовка к экзаменам',
    shortLabel: 'Экзамены',
    cx: 920,
    cy: 452,
    rx: 136,
    ry: 94,
    fillLight: '#f8edd8',
    fillDark: '#382c18',
    subFillLight: '#f0e0c3',
    subFillDark: '#47381f',
    stroke: '#b45309',
    demand3m: 2890,
    keywords: [
      'егэ', 'огэ', 'экзамен', 'варианты', 'фипи', 'кабанов', 'школково', 'neofamily',
      'подготовка', 'критерии', 'сочинение', 'информатика', 'русский', 'обществознание', 'олимпиада',
    ],
    subdomains: [
      {
        id: 'sub_ege',
        label: 'ЕГЭ',
        demand3m: 1790,
        keywords: ['егэ', 'фипи', 'кабанов', 'варианты', 'критерии', '11 класс'],
        ox: -0.31,
        oy: 0.10,
        rxScale: 0.35,
        ryScale: 0.28,
      },
      {
        id: 'sub_oge',
        label: 'ОГЭ',
        demand3m: 1100,
        keywords: ['огэ', '9 класс', 'варианты', 'экзамен'],
        ox: 0.35,
        oy: -0.06,
        rxScale: 0.34,
        ryScale: 0.26,
      },
    ],
  },
  {
    category: 'История и гуманитарные',
    shortLabel: 'История и гум.',
    cx: 560,
    cy: 536,
    rx: 138,
    ry: 68,
    fillLight: '#ece5f8',
    fillDark: '#2c2240',
    subFillLight: '#e0d6f2',
    subFillDark: '#382b52',
    stroke: '#7c3aed',
    demand3m: 1920,
    keywords: [
      'история', 'хронология', 'xx век', 'война', 'реформа', 'дипломатия', 'индустриализация',
      'литература', 'гуманитарные', 'ссср', 'гагарин', 'культура', 'искусство',
    ],
    subdomains: [
      {
        id: 'sub_hist_20',
        label: 'История XX в.',
        demand3m: 1210,
        keywords: ['история', 'xx век', 'хронология', 'ссср', '1914', '1961', 'дипломатия'],
        ox: -0.30,
        oy: 0.16,
        rxScale: 0.40,
        ryScale: 0.34,
      },
      {
        id: 'sub_humanities',
        label: 'Литература',
        demand3m: 710,
        keywords: ['литература', 'культура', 'сочинение', 'текст', 'гуманитарные'],
        ox: 0.38,
        oy: 0.10,
        rxScale: 0.34,
        ryScale: 0.32,
      },
    ],
  },
  {
    category: 'Личная эффективность',
    shortLabel: 'Продуктивность',
    cx: 560,
    cy: 92,
    rx: 124,
    ry: 60,
    fillLight: '#e8eef0',
    fillDark: '#232c30',
    subFillLight: '#dce5e8',
    subFillDark: '#2d383d',
    stroke: '#475569',
    demand3m: 1460,
    keywords: [
      'продуктивность', 'привычки', 'фокус', 'тайм-менеджмент', 'память', 'sm-2', 'обучение', 'планирование', 'защита',
    ],
    subdomains: [
      {
        id: 'sub_habits',
        label: 'Привычки и память',
        demand3m: 910,
        keywords: ['привычки', 'память', 'фокус', 'sm-2', 'повторение'],
        ox: 0,
        oy: 0.22,
        rxScale: 0.56,
        ryScale: 0.36,
      },
    ],
  },
  {
    category: 'Дизайн и творчество',
    shortLabel: 'Дизайн',
    cx: 130,
    cy: 312,
    rx: 88,
    ry: 58,
    fillLight: '#f8e5eb',
    fillDark: '#38212b',
    subFillLight: '#f0d5df',
    subFillDark: '#472a37',
    stroke: '#e11d48',
    demand3m: 1180,
    keywords: ['дизайн', 'ux', 'ui', 'figma', 'типографика', 'композиция', 'цвет', 'творчество', 'графика'],
    subdomains: [
      {
        id: 'sub_uxui',
        label: 'UX / UI',
        demand3m: 780,
        keywords: ['ux', 'ui', 'figma', 'интерфейсы', 'цвет'],
        ox: 0,
        oy: 0.24,
        rxScale: 0.56,
        ryScale: 0.35,
      },
    ],
  },
  {
    category: 'Медицина и здоровье',
    shortLabel: 'Здоровье',
    cx: 988,
    cy: 306,
    rx: 88,
    ry: 58,
    fillLight: '#e3f2ee',
    fillDark: '#1c332d',
    subFillLight: '#d4eae4',
    subFillDark: '#24423a',
    stroke: '#10b981',
    demand3m: 1090,
    keywords: ['медицина', 'здоровье', 'анатомия', 'сон', 'питание', 'биология', 'психология', 'профилактика'],
    subdomains: [
      {
        id: 'sub_health',
        label: 'Анатомия и сон',
        demand3m: 690,
        keywords: ['анатомия', 'сон', 'медицина', 'здоровье'],
        ox: 0,
        oy: 0.24,
        rxScale: 0.62,
        ryScale: 0.35,
      },
    ],
  },
];

export const CATEGORY_SUGGESTED_KEYWORDS: Record<string, string[]> = {
  Программирование: ['python', 'javascript', 'sql', 'backend', 'frontend', 'алгоритмы', 'api', 'терминал'],
  'Иностранные языки': ['английский', 'cefr', 'словарь', 'грамматика', 'диалоги', 'аудирование', 'sm-2'],
  'Бизнес и финансы': ['бюджет', 'личные финансы', 'инвестиции', 'инфляция', 'сложный процент', 'kpi'],
  'Математика и наука': ['математика', 'аналитика', 'статистика', 'sql', 'физика', 'логика', 'пределы'],
  'История и гуманитарные': ['история', 'xx век', 'хронология', 'дипломатия', 'реформа', 'литература'],
  'Подготовка к экзаменам': ['егэ', 'огэ', 'фипи', 'критерии', 'варианты', 'сочинение', 'информатика'],
  'Дизайн и творчество': ['ux', 'ui', 'типографика', 'цвет', 'композиция', 'графика'],
  'Медицина и здоровье': ['здоровье', 'анатомия', 'сон', 'психология', 'биология'],
  'Право и общество': ['право', 'закон', 'договор', 'общество', 'конституция'],
  'Личная эффективность': ['привычки', 'фокус', 'память', 'sm-2', 'планирование'],
  Другое: ['практика', 'интенсив', 'карточки', 'чек-лист'],
};

/** Списки синонимов и ключевых слов для быстрого поиска (Ctrl+K и фильтры). */
export const EDUCATIONAL_KEYWORDS = {
  overview: ['главная', 'обзор', 'сетка', 'активность', 'продолжить', 'серия', 'стрик', 'dashboard'],
  learning: ['обучение', 'учёба', 'курсы', 'подготовка', 'экзамен', 'язык', 'код'],
  ege: ['егэ', '11 класс', 'фипи', 'кабанов', 'школково', 'neofamily', 'яндекс учебник', 'варианты', 'информатика', 'математика', 'русский', 'сочинение', 'критерии'],
  oge: ['огэ', '9 класс', 'варианты', 'экзамен', 'аттестат', 'математика', 'русский', 'информатика'],
  languages: ['английский', 'english', 'иностранные языки', 'cefr', 'a0', 'a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'словарь', '8501', 'sm-2', 'srs', 'диалоги', 'аудирование', 'озвучка', 'произношение', 'тест уровня'],
  defense: ['спринт-защита', 'защита', 'диплом', 'курсовая', 'реферат', 'комиссия', 'вопросы', 'отчёт', 'документ', 'презентация'],
  spriki: ['сприки', 'быстрая математика', 'счёт', 'пределы', 'логарифмы', 'лопиталь', 'логика', 'судоку', 'спички', 'мини-игры', 'шахматы', 'морской бой', 'финансы', 'блиц'],
  custom_courses: ['пользовательские программы', 'курсы', 'конструктор', 'создать курс', 'облака', 'карта', 'карточки', 'тест', 'чек-лист', 'код', 'хронология'],
  profile: ['профиль', 'аккаунт', 'вход', 'регистрация', 'бэкап', 'экспорт', 'импорт', 'сброс', 'sm-2', 'тема', 'тёмная'],
  programmingLangs: {
    python: ['python', 'питон', 'пайтон', 'fastapi', 'pytest', 'sqlalchemy', 'pandas', 'celery', 'ml', 'ии', 'бэкенд'],
    sql: ['sql', 'скьюэл', 'sqlite', 'postgres', 'clickhouse', 'dbt', 'airflow', 'bi', 'запросы', 'базы данных', 'аналитика'],
    typescript: ['typescript', 'ts', 'javascript', 'js', 'react', 'nextjs', 'nestjs', 'node', 'zod', 'frontend', 'веб'],
    go: ['go', 'golang', 'го', 'gin', 'grpc', 'docker', 'postgres', 'горутины', 'микросервисы', 'sre'],
    rust: ['rust', 'раст', 'tokio', 'axum', 'serde', 'sqlx', 'память', 'системное', 'cli'],
    cpp: ['cpp', 'c++', 'си++', 'cmake', 'gtest', 'opengl', 'asio', 'stl', 'графика', 'производительность', 'gamedev'],
    java: ['java', 'джава', 'spring', 'hibernate', 'kafka', 'junit', 'enterprise', 'jvm'],
  } as Record<string, string[]>,
  csGroups: {
    algorithms: ['алгоритмы', 'графы', 'bfs', 'dfs', 'dijkstra', 'дейкстра', 'динамика', 'дп', 'бинарный поиск', 'структуры данных', 'хеш'],
    principles: ['принципы', 'ооп', 'solid', 'dry', 'kiss', 'yagni', 'инкапсуляция', 'полиморфизм', 'наследование'],
    patterns: ['паттерны', 'шаблоны проектирования', 'singleton', 'factory', 'strategy', 'observer', 'adapter', 'gof'],
    system_design: ['системный дизайн', 'архитектура', 'кэш', 'redis', 'балансировщик', 'шардинг', 'очереди', 'kafka', 'cap'],
    engineering: ['инженерия', 'git', 'ci/cd', 'тесты', 'профилирование', 'docker', 'observability', 'безопасность'],
  } as Record<string, string[]>,
};

export function collectAllPopularKeywords(): string[] {
  const counts = new Map<string, number>();
  for (const dom of CLOUD_DOMAINS) {
    for (const kw of dom.keywords.slice(0, 6)) {
      counts.set(kw, (counts.get(kw) ?? 0) + Math.round(dom.demand3m / 500));
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 16)
    .map(([kw]) => kw);
}
