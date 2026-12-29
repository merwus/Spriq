/**
 * Списки ключевых слов для всех образовательных разделов и пользовательских направлений,
 * а также геометрия и палитры интерактивной карты облаков востребованности за 3 месяца.
 */

export interface CloudSubDomain {
  id: string;
  label: string;
  demand3m: number;
  keywords: string[];
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface CloudDomainNode {
  category: string;
  shortLabel: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  labelY: number;
  fillLightTop: string;
  fillLightBottom: string;
  fillDarkTop: string;
  fillDarkBottom: string;
  /** Минимально отличающийся оттенок для вложенных эллипсов-подразделов. */
  subFillLight: string;
  subFillDark: string;
  stroke: string;
  glow: string;
  demand3m: number;
  keywords: string[];
  subdomains: CloudSubDomain[];
}

export const CLOUD_DOMAINS: CloudDomainNode[] = [
  {
    category: 'Программирование',
    shortLabel: 'Программирование',
    cx: 600,
    cy: 332,
    rx: 228,
    ry: 168,
    labelY: 206,
    fillLightTop: '#e6f5f3',
    fillLightBottom: '#cce7e4',
    fillDarkTop: '#1f4544',
    fillDarkBottom: '#152f2f',
    subFillLight: '#d4ece9',
    subFillDark: '#265150',
    stroke: '#0f766e',
    glow: 'rgba(15, 118, 110, 0.28)',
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
        cx: 508,
        cy: 294,
        rx: 82,
        ry: 43,
      },
      {
        id: 'sub_js_web',
        label: 'JS и Web',
        demand3m: 1840,
        keywords: ['javascript', 'js', 'typescript', 'ts', 'react', 'frontend', 'веб', 'html', 'css', 'event loop', 'терминал'],
        cx: 692,
        cy: 294,
        rx: 80,
        ry: 42,
      },
      {
        id: 'sub_sql_data',
        label: 'SQL и данные',
        demand3m: 1290,
        keywords: ['sql', 'sqlite', 'postgres', 'аналитика', 'dbt', 'данные', 'запросы', 'dwh', 'etl'],
        cx: 510,
        cy: 398,
        rx: 80,
        ry: 41,
      },
      {
        id: 'sub_sys_cs',
        label: 'Go / Rust / CS',
        demand3m: 980,
        keywords: ['go', 'golang', 'rust', 'c++', 'cpp', 'java', 'алгоритмы', 'графы', 'паттерны', 'системный дизайн'],
        cx: 690,
        cy: 398,
        rx: 80,
        ry: 41,
      },
    ],
  },
  {
    category: 'Иностранные языки',
    shortLabel: 'Языки',
    cx: 222,
    cy: 162,
    rx: 162,
    ry: 98,
    labelY: 112,
    fillLightTop: '#edf1fc',
    fillLightBottom: '#d8e2f8',
    fillDarkTop: '#263459',
    fillDarkBottom: '#1a233d',
    subFillLight: '#e0e8fa',
    subFillDark: '#2f3f6a',
    stroke: '#3b82f6',
    glow: 'rgba(59, 130, 246, 0.25)',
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
        cx: 158,
        cy: 186,
        rx: 66,
        ry: 32,
      },
      {
        id: 'sub_vocab_srs',
        label: 'Словарь SM-2',
        demand3m: 1470,
        keywords: ['словарь', 'лексика', 'карточки', 'srs', 'sm-2', 'перевод'],
        cx: 292,
        cy: 186,
        rx: 60,
        ry: 30,
      },
    ],
  },
  {
    category: 'Бизнес и финансы',
    shortLabel: 'Бизнес и финансы',
    cx: 978,
    cy: 162,
    rx: 164,
    ry: 98,
    labelY: 112,
    fillLightTop: '#e7f7ee',
    fillLightBottom: '#cdebd9',
    fillDarkTop: '#1f4030',
    fillDarkBottom: '#152b20',
    subFillLight: '#d8f0e2',
    subFillDark: '#264f3b',
    stroke: '#059669',
    glow: 'rgba(5, 150, 105, 0.25)',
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
        cx: 912,
        cy: 186,
        rx: 68,
        ry: 32,
      },
      {
        id: 'sub_invest',
        label: 'Инвестиции',
        demand3m: 1520,
        keywords: ['инвестиции', 'сложный процент', 'ликвидность', 'акции', 'экономика', 'инфляция'],
        cx: 1050,
        cy: 186,
        rx: 58,
        ry: 30,
      },
    ],
  },
  {
    category: 'Математика и наука',
    shortLabel: 'Математика и наука',
    cx: 224,
    cy: 518,
    rx: 168,
    ry: 98,
    labelY: 468,
    fillLightTop: '#eaf3fc',
    fillLightBottom: '#d0e4f8',
    fillDarkTop: '#1e3650',
    fillDarkBottom: '#152538',
    subFillLight: '#dcebfa',
    subFillDark: '#264463',
    stroke: '#0284c7',
    glow: 'rgba(2, 132, 199, 0.25)',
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
        cx: 156,
        cy: 542,
        rx: 68,
        ry: 31,
      },
      {
        id: 'sub_science',
        label: 'Физика и наука',
        demand3m: 1340,
        keywords: ['физика', 'химия', 'биология', 'наука', 'логика', 'исследование'],
        cx: 294,
        cy: 542,
        rx: 66,
        ry: 31,
      },
    ],
  },
  {
    category: 'Подготовка к экзаменам',
    shortLabel: 'Экзамены',
    cx: 976,
    cy: 518,
    rx: 164,
    ry: 98,
    labelY: 468,
    fillLightTop: '#fcf4e3',
    fillLightBottom: '#f2e0bd',
    fillDarkTop: '#47361a',
    fillDarkBottom: '#302411',
    subFillLight: '#f6e8cc',
    subFillDark: '#574220',
    stroke: '#b45309',
    glow: 'rgba(180, 83, 9, 0.25)',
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
        cx: 912,
        cy: 542,
        rx: 60,
        ry: 30,
      },
      {
        id: 'sub_oge',
        label: 'ОГЭ',
        demand3m: 1100,
        keywords: ['огэ', '9 класс', 'варианты', 'экзамен'],
        cx: 1042,
        cy: 542,
        rx: 56,
        ry: 30,
      },
    ],
  },
  {
    category: 'История и гуманитарные',
    shortLabel: 'История и гум.',
    cx: 600,
    cy: 582,
    rx: 162,
    ry: 66,
    labelY: 548,
    fillLightTop: '#f3edfc',
    fillLightBottom: '#e1d5f7',
    fillDarkTop: '#362752',
    fillDarkBottom: '#241a38',
    subFillLight: '#e8dff9',
    subFillDark: '#433166',
    stroke: '#7c3aed',
    glow: 'rgba(124, 58, 237, 0.25)',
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
        cx: 534,
        cy: 600,
        rx: 64,
        ry: 24,
      },
      {
        id: 'sub_humanities',
        label: 'Литература',
        demand3m: 710,
        keywords: ['литература', 'культура', 'сочинение', 'текст', 'гуманитарные'],
        cx: 672,
        cy: 600,
        rx: 56,
        ry: 24,
      },
    ],
  },
  {
    category: 'Личная эффективность',
    shortLabel: 'Продуктивность',
    cx: 600,
    cy: 74,
    rx: 140,
    ry: 60,
    labelY: 46,
    fillLightTop: '#f1f4f6',
    fillLightBottom: '#dde4e9',
    fillDarkTop: '#2c3740',
    fillDarkBottom: '#1d252b',
    subFillLight: '#e5ebf0',
    subFillDark: '#364450',
    stroke: '#475569',
    glow: 'rgba(71, 85, 105, 0.24)',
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
        cx: 600,
        cy: 96,
        rx: 82,
        ry: 22,
      },
    ],
  },
  {
    category: 'Дизайн и творчество',
    shortLabel: 'Дизайн',
    cx: 146,
    cy: 336,
    rx: 118,
    ry: 68,
    labelY: 300,
    fillLightTop: '#fceef3',
    fillLightBottom: '#f2d3df',
    fillDarkTop: '#472634',
    fillDarkBottom: '#2f1922',
    subFillLight: '#f6dde6',
    subFillDark: '#593041',
    stroke: '#e11d48',
    glow: 'rgba(225, 29, 72, 0.24)',
    demand3m: 1180,
    keywords: ['дизайн', 'ux', 'ui', 'figma', 'типографика', 'композиция', 'цвет', 'творчество', 'графика'],
    subdomains: [
      {
        id: 'sub_uxui',
        label: 'UX / UI',
        demand3m: 780,
        keywords: ['ux', 'ui', 'figma', 'интерфейсы', 'цвет'],
        cx: 146,
        cy: 358,
        rx: 64,
        ry: 24,
      },
    ],
  },
  {
    category: 'Медицина и здоровье',
    shortLabel: 'Здоровье',
    cx: 1054,
    cy: 336,
    rx: 118,
    ry: 68,
    labelY: 300,
    fillLightTop: '#e8f7f3',
    fillLightBottom: '#cdece4',
    fillDarkTop: '#1f3f38',
    fillDarkBottom: '#152b26',
    subFillLight: '#d8f1ea',
    subFillDark: '#264e45',
    stroke: '#10b981',
    glow: 'rgba(16, 185, 129, 0.24)',
    demand3m: 1090,
    keywords: ['медицина', 'здоровье', 'анатомия', 'сон', 'питание', 'биология', 'психология', 'профилактика'],
    subdomains: [
      {
        id: 'sub_health',
        label: 'Анатомия и сон',
        demand3m: 690,
        keywords: ['анатомия', 'сон', 'медицина', 'здоровье'],
        cx: 1054,
        cy: 358,
        rx: 68,
        ry: 24,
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
