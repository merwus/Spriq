import { enrichCsLessons } from './csEnrich';
import { ALGORITHMS_LESSONS } from './algorithmsData';
import type { CsLesson, ProgrammingHubMeta, ProgrammingHubTab } from './csTypes';
import { ENGINEERING_LESSONS } from './engineeringData';
import { PATTERNS_LESSONS } from './patternsData';
import { PRINCIPLES_LESSONS } from './principlesData';
import { SYSTEM_DESIGN_LESSONS } from './systemDesignData';

export const CS_HUB_SECTIONS: ProgrammingHubMeta[] = [
  {
    id: 'algorithms',
    title: 'Алгоритмы и структуры данных',
    subtitle: 'Big-O, графы, DP, деревья и визуализатор',
    description:
      'Фундамент компьютерных наук: асимптотика, окна, хеширование, деревья, графы, динамическое программирование и интерактивный пошаговый разбор.',
    badge: '11 глав + визуализатор',
    color: '#0284c7',
    softBg: 'rgba(2, 132, 199, 0.11)',
    border: 'rgba(2, 132, 199, 0.36)',
  },
  {
    id: 'principles',
    title: 'Парадигмы и принципы',
    subtitle: 'ООП, SOLID, ФП, чистый код и рефакторинг',
    description:
      'Как писать поддерживаемый код: 4 столпа ООП, композиция, SOLID без догматизма, DRY/KISS/YAGNI, функциональное ядро и разборы «плохо vs хорошо».',
    badge: '5 глав + сравнения',
    color: '#7c3aed',
    softBg: 'rgba(124, 58, 237, 0.11)',
    border: 'rgba(124, 58, 237, 0.36)',
  },
  {
    id: 'patterns',
    title: 'Паттерны и архитектура',
    subtitle: 'GoF, Clean/Hexagonal, DDD, CQRS и Outbox',
    description:
      'Порождающие, структурные и поведенческие паттерны проектирования, границы доменов, модульный монолит vs микросервисы и гарантированная доставка событий.',
    badge: '5 глав + схемы кода',
    color: '#0d9488',
    softBg: 'rgba(13, 148, 136, 0.11)',
    border: 'rgba(13, 148, 136, 0.36)',
  },
  {
    id: 'system_design',
    title: 'Системный дизайн',
    subtitle: 'Сети, B-Tree/LSM, кэш, Raft, SLO и калькулятор',
    description:
      'Высоконагруженные распределённые системы: HTTP/gRPC/SSE, репликация и шардирование, CAP/PACELC, идемпотентность, наблюдаемость и расчёт QPS/диска.',
    badge: '4 главы + калькулятор',
    color: '#ea580c',
    softBg: 'rgba(234, 88, 12, 0.11)',
    border: 'rgba(234, 88, 12, 0.36)',
  },
  {
    id: 'engineering',
    title: 'Инженерная практика',
    subtitle: 'Git изнутри, тесты, OWASP, Linux и CI/CD',
    description:
      'Ежедневное мастерство разработчика: DAG в Git, пирамида тестирования и TDD, защита от SQLi/XSS/SSRF/IDOR, Docker, zero-downtime миграции и профилирование.',
    badge: '4 главы + практика',
    color: '#16a34a',
    softBg: 'rgba(22, 163, 74, 0.11)',
    border: 'rgba(22, 163, 74, 0.36)',
  },
];

const LESSONS_BY_SECTION: Record<Exclude<ProgrammingHubTab, 'languages'>, CsLesson[]> = {
  algorithms: enrichCsLessons(ALGORITHMS_LESSONS),
  principles: enrichCsLessons(PRINCIPLES_LESSONS),
  patterns: enrichCsLessons(PATTERNS_LESSONS),
  system_design: enrichCsLessons(SYSTEM_DESIGN_LESSONS),
  engineering: enrichCsLessons(ENGINEERING_LESSONS),
};

export const ALL_CS_LESSONS: CsLesson[] = [
  ...LESSONS_BY_SECTION.algorithms,
  ...LESSONS_BY_SECTION.principles,
  ...LESSONS_BY_SECTION.patterns,
  ...LESSONS_BY_SECTION.system_design,
  ...LESSONS_BY_SECTION.engineering,
];

export function getLessonsForSection(section: Exclude<ProgrammingHubTab, 'languages'>): CsLesson[] {
  return LESSONS_BY_SECTION[section] ?? [];
}

export function getHubMeta(section: Exclude<ProgrammingHubTab, 'languages'>): ProgrammingHubMeta {
  return CS_HUB_SECTIONS.find((s) => s.id === section) ?? CS_HUB_SECTIONS[0];
}
