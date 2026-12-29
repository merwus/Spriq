/**
 * Списки ключевых слов для всех образовательных разделов и пользовательских направлений,
 * а также геометрия тесной карты облаков с клубАми-подразделами (спрос за 3 месяца).
 */

export interface CloudPuff {
  ox: number;
  oy: number;
  rx: number;
  ry: number;
}

export interface CloudSubDomain {
  id: string;
  label: string;
  demand3m: number;
  keywords: string[];
  cx: number;
  cy: number;
  /** Масштаб клубка относительно родителя — напрямую зависит от востребованности! */
  baseR: number;
}

export interface CloudDomainNode {
  category: string;
  shortLabel: string;
  cx: number;
  cy: number;
  /** Главный размер облака — пропорционален спросу за 3 месяца. */
  mainRx: number;
  mainRy: number;
  labelX: number;
  labelY: number;
  /** Составные лопасти большого облака (относительно cx, cy) — создают живой силуэт облака. */
  lobes: CloudPuff[];
  /** Чётко различимые оттенки разных разделов (светлая / тёмная тема). */
  fillLightTop: string;
  fillLightBottom: string;
  fillDarkTop: string;
  fillDarkBottom: string;
  /** Минимально отличающийся оттенок для вложенных клубков-подразделов. */
  subFillLight: string;
  subFillLightHi: string;
  subFillDark: string;
  subFillDarkHi: string;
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
    cy: 300,
    mainRx: 214,
    mainRy: 158,
    labelX: 560,
    labelY: 194,
    lobes: [
      { ox: -102, oy: -42, rx: 112, ry: 90 },
      { ox: 102, oy: -38, rx: 112, ry: 88 },
      { ox: -116, oy: 48, rx: 110, ry: 88 },
      { ox: 114, oy: 46, rx: 110, ry: 88 },
      { ox: 0, oy: -70, rx: 132, ry: 86 },
      { ox: 0, oy: 64, rx: 136, ry: 84 },
    ],
    // Насыщенный мягкий бирюзовый (Teal)
    fillLightTop: '#bcebe5',
    fillLightBottom: '#93dcd3',
    fillDarkTop: '#1f5e5b',
    fillDarkBottom: '#14413f',
    subFillLight: '#aadfd8',
    subFillLightHi: '#c8f0eb',
    subFillDark: '#266e6a',
    subFillDarkHi: '#1c5350',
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
        cx: 482,
        cy: 266,
        baseR: 54,
      },
      {
        id: 'sub_js_web',
        label: 'JS и Web',
        demand3m: 1840,
        keywords: ['javascript', 'js', 'typescript', 'ts', 'react', 'frontend', 'веб', 'html', 'css', 'event loop', 'терминал'],
        cx: 632,
        cy: 268,
        baseR: 49,
      },
      {
        id: 'sub_sql_data',
        label: 'SQL и данные',
        demand3m: 1290,
        keywords: ['sql', 'sqlite', 'postgres', 'аналитика', 'dbt', 'данные', 'запросы', 'dwh', 'etl'],
        cx: 492,
        cy: 362,
        baseR: 41,
      },
      {
        id: 'sub_sys_cs',
        label: 'Go / Rust / CS',
        demand3m: 980,
        keywords: ['go', 'golang', 'rust', 'c++', 'cpp', 'java', 'алгоритмы', 'графы', 'паттерны', 'системный дизайн'],
        cx: 626,
        cy: 362,
        baseR: 36,
      },
    ],
  },
  {
    category: 'Иностранные языки',
    shortLabel: 'Языки',
    cx: 274,
    cy: 196,
    mainRx: 146,
    mainRy: 108,
    labelX: 262,
    labelY: 132,
    lobes: [
      { ox: -72, oy: -12, rx: 82, ry: 68 },
      { ox: 72, oy: -18, rx: 82, ry: 66 },
      { ox: -56, oy: 42, rx: 78, ry: 60 },
      { ox: 56, oy: 40, rx: 76, ry: 58 },
      { ox: 0, oy: -44, rx: 94, ry: 62 },
    ],
    // Кобальтово-синий (Cobalt Blue)
    fillLightTop: '#c9d9fb',
    fillLightBottom: '#a7c1f8',
    fillDarkTop: '#28457a',
    fillDarkBottom: '#1c3157',
    subFillLight: '#bacff9',
    subFillLightHi: '#d4e2fc',
    subFillDark: '#305291',
    subFillDarkHi: '#223b69',
    stroke: '#2563eb',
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
        cx: 224,
        cy: 204,
        baseR: 50,
      },
      {
        id: 'sub_vocab_srs',
        label: 'Словарь SM-2',
        demand3m: 1470,
        keywords: ['словарь', 'лексика', 'карточки', 'srs', 'sm-2', 'перевод'],
        cx: 332,
        cy: 214,
        baseR: 38,
      },
    ],
  },
  {
    category: 'Бизнес и финансы',
    shortLabel: 'Бизнес и финансы',
    cx: 844,
    cy: 192,
    mainRx: 142,
    mainRy: 102,
    labelX: 854,
    labelY: 132,
    lobes: [
      { ox: -68, oy: -12, rx: 78, ry: 64 },
      { ox: 70, oy: -12, rx: 80, ry: 64 },
      { ox: -54, oy: 38, rx: 76, ry: 58 },
      { ox: 58, oy: 38, rx: 76, ry: 58 },
      { ox: 0, oy: -40, rx: 92, ry: 60 },
    ],
    // Изумрудно-зелёный (Emerald)
    fillLightTop: '#c2f0d5',
    fillLightBottom: '#9ae2ba',
    fillDarkTop: '#1e5e3d',
    fillDarkBottom: '#14422a',
    subFillLight: '#b0e8c8',
    subFillLightHi: '#cff5df',
    subFillDark: '#25704a',
    subFillDarkHi: '#194f34',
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
        cx: 802,
        cy: 204,
        baseR: 45,
      },
      {
        id: 'sub_invest',
        label: 'Инвестиции',
        demand3m: 1520,
        keywords: ['инвестиции', 'сложный процент', 'ликвидность', 'акции', 'экономика', 'инфляция'],
        cx: 904,
        cy: 210,
        baseR: 39,
      },
    ],
  },
  {
    category: 'Математика и наука',
    shortLabel: 'Математика и наука',
    cx: 288,
    cy: 432,
    mainRx: 140,
    mainRy: 100,
    labelX: 274,
    labelY: 376,
    lobes: [
      { ox: -68, oy: -8, rx: 78, ry: 62 },
      { ox: 66, oy: -12, rx: 76, ry: 60 },
      { ox: -54, oy: 36, rx: 74, ry: 56 },
      { ox: 52, oy: 38, rx: 72, ry: 56 },
      { ox: 0, oy: -38, rx: 88, ry: 58 },
    ],
    // Небесно-голубой (Sky Cyan)
    fillLightTop: '#bae8fd',
    fillLightBottom: '#93d5f7',
    fillDarkTop: '#1d4f70',
    fillDarkBottom: '#13374f',
    subFillLight: '#a9e0fa',
    subFillLightHi: '#cbedfe',
    subFillDark: '#235e85',
    subFillDarkHi: '#18425e',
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
        cx: 244,
        cy: 446,
        baseR: 43,
      },
      {
        id: 'sub_science',
        label: 'Физика и наука',
        demand3m: 1340,
        keywords: ['физика', 'химия', 'биология', 'наука', 'логика', 'исследование'],
        cx: 342,
        cy: 452,
        baseR: 36,
      },
    ],
  },
  {
    category: 'Подготовка к экзаменам',
    shortLabel: 'Экзамены',
    cx: 836,
    cy: 430,
    mainRx: 136,
    mainRy: 98,
    labelX: 846,
    labelY: 374,
    lobes: [
      { ox: -66, oy: -10, rx: 74, ry: 60 },
      { ox: 66, oy: -10, rx: 76, ry: 60 },
      { ox: -52, oy: 36, rx: 72, ry: 54 },
      { ox: 52, oy: 36, rx: 72, ry: 54 },
      { ox: 0, oy: -36, rx: 86, ry: 56 },
    ],
    // Тёплый янтарно-золотой (Amber Gold)
    fillLightTop: '#fce8b8',
    fillLightBottom: '#f7d288',
    fillDarkTop: '#6b4d18',
    fillDarkBottom: '#4a3510',
    subFillLight: '#f9dfa2',
    subFillLightHi: '#fdeec7',
    subFillDark: '#7d5b1d',
    subFillDarkHi: '#5a4114',
    stroke: '#d97706',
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
        cx: 794,
        cy: 444,
        baseR: 42,
      },
      {
        id: 'sub_oge',
        label: 'ОГЭ',
        demand3m: 1100,
        keywords: ['огэ', '9 класс', 'варианты', 'экзамен'],
        cx: 888,
        cy: 448,
        baseR: 33,
      },
    ],
  },
  {
    category: 'История и гуманитарные',
    shortLabel: 'История и гум.',
    cx: 560,
    cy: 500,
    mainRx: 122,
    mainRy: 74,
    labelX: 560,
    labelY: 462,
    lobes: [
      { ox: -62, oy: 4, rx: 68, ry: 50 },
      { ox: 62, oy: 4, rx: 68, ry: 50 },
      { ox: 0, oy: -22, rx: 82, ry: 48 },
      { ox: 0, oy: 24, rx: 86, ry: 46 },
    ],
    // Лавандово-фиолетовый (Violet)
    fillLightTop: '#dfd3fb',
    fillLightBottom: '#c7b4f7',
    fillDarkTop: '#4c327c',
    fillDarkBottom: '#342156',
    subFillLight: '#d3c4f9',
    subFillLightHi: '#e7defc',
    subFillDark: '#5a3b91',
    subFillDarkHi: '#412b69',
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
        cx: 516,
        cy: 514,
        baseR: 35,
      },
      {
        id: 'sub_humanities',
        label: 'Литература',
        demand3m: 710,
        keywords: ['литература', 'культура', 'сочинение', 'текст', 'гуманитарные'],
        cx: 616,
        cy: 516,
        baseR: 27,
      },
    ],
  },
  {
    category: 'Личная эффективность',
    shortLabel: 'Продуктивность',
    cx: 560,
    cy: 102,
    mainRx: 106,
    mainRy: 62,
    labelX: 560,
    labelY: 72,
    lobes: [
      { ox: -52, oy: 4, rx: 58, ry: 42 },
      { ox: 52, oy: 4, rx: 58, ry: 42 },
      { ox: 0, oy: -20, rx: 70, ry: 40 },
    ],
    // Холодный серо-индиго (Indigo Slate)
    fillLightTop: '#dde3ed',
    fillLightBottom: '#c2cce0',
    fillDarkTop: '#36415a',
    fillDarkBottom: '#252d3e',
    subFillLight: '#d0d8e6',
    subFillLightHi: '#e6eaf2',
    subFillDark: '#414f6e',
    subFillDarkHi: '#2f384e',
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
        cx: 560,
        cy: 112,
        baseR: 28,
      },
    ],
  },
  {
    category: 'Дизайн и творчество',
    shortLabel: 'Дизайн',
    cx: 138,
    cy: 318,
    mainRx: 94,
    mainRy: 62,
    labelX: 134,
    labelY: 288,
    lobes: [
      { ox: -44, oy: 4, rx: 52, ry: 42 },
      { ox: 44, oy: 4, rx: 52, ry: 42 },
      { ox: 0, oy: -20, rx: 62, ry: 38 },
    ],
    // Кораллово-розовый (Coral Rose)
    fillLightTop: '#fcd5e2',
    fillLightBottom: '#f7b4ca',
    fillDarkTop: '#6b2c44',
    fillDarkBottom: '#4a1d2f',
    subFillLight: '#fac4d6',
    subFillLightHi: '#fde0ea',
    subFillDark: '#7d3450',
    subFillDarkHi: '#592438',
    stroke: '#e11d48',
    demand3m: 1180,
    keywords: ['дизайн', 'ux', 'ui', 'figma', 'типографика', 'композиция', 'цвет', 'творчество', 'графика'],
    subdomains: [
      {
        id: 'sub_uxui',
        label: 'UX / UI',
        demand3m: 780,
        keywords: ['ux', 'ui', 'figma', 'интерфейсы', 'цвет'],
        cx: 136,
        cy: 330,
        baseR: 27,
      },
    ],
  },
  {
    category: 'Медицина и здоровье',
    shortLabel: 'Здоровье',
    cx: 984,
    cy: 314,
    mainRx: 90,
    mainRy: 58,
    labelX: 988,
    labelY: 286,
    lobes: [
      { ox: -42, oy: 4, rx: 48, ry: 40 },
      { ox: 42, oy: 4, rx: 48, ry: 40 },
      { ox: 0, oy: -18, rx: 58, ry: 36 },
    ],
    // Свежий мятно-лаймовый (Lime Mint)
    fillLightTop: '#daf3c4',
    fillLightBottom: '#bde89c',
    fillDarkTop: '#3a5e22',
    fillDarkBottom: '#284217',
    subFillLight: '#cceeaf',
    subFillLightHi: '#e3f7d2',
    subFillDark: '#457029',
    subFillDarkHi: '#314f1d',
    stroke: '#65a30d',
    demand3m: 1090,
    keywords: ['медицина', 'здоровье', 'анатомия', 'сон', 'питание', 'биология', 'психология', 'профилактика'],
    subdomains: [
      {
        id: 'sub_health',
        label: 'Анатомия и сон',
        demand3m: 690,
        keywords: ['анатомия', 'сон', 'медицина', 'здоровье'],
        cx: 986,
        cy: 326,
        baseR: 26,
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
