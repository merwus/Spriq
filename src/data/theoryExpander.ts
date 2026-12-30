import { buildSynthesizedDeepDive, LANG_BOOK_REFERENCES } from './deepTheoryContent';
import type { CourseSource, ProgLanguage, ProgTopic } from './programmingCurriculum';

export interface ExpandedTheory {
  intro: string;
  concept: string;
  howItWorks: string;
  internals: string;
  semantics: string[];
  performance: string;
  noviceVsPro: { novice: string; pro: string };
  idiomaticBad: string;
  idiomaticGood: string;
  pitfalls: string[];
  checklist: string[];
  interviewQA: Array<{ q: string; a: string }>;
  capstoneConnection: string;
  sources: CourseSource[];
}

export function getExpandedTheory(
  lang: ProgLanguage,
  topic: ProgTopic,
  stepNumber: number,
  totalSteps: number,
  addonMeta?: { name: string; sources: CourseSource[] },
): ExpandedTheory {
  const baseSources =
    addonMeta && addonMeta.sources.length > 0 ? addonMeta.sources : lang.sources;
  const bookSources = LANG_BOOK_REFERENCES[lang.id] ?? [];
  const seenUrls = new Set<string>();
  const effectiveSources: CourseSource[] = [];
  for (const s of [...baseSources, ...(topic.deepDive?.references ?? []), ...bookSources]) {
    if (!seenUrls.has(s.url)) {
      seenUrls.add(s.url);
      effectiveSources.push(s);
    }
  }
  const sourceNames = baseSources.map((s) => s.name).join(', ');

  const deep =
    topic.deepDive ??
    buildSynthesizedDeepDive(lang.id, lang.name, topic, addonMeta?.name);

  const levelNotes =
    topic.level === 'Базовый'
      ? `Опорная глава фундамента ${lang.name}. На курсах (${sourceNames}) ей уделяют максимум внимания, так как на ней строятся все дальнейшие конструкции языка.`
      : topic.level === 'Средний'
        ? `Переход к промышленной разработке: помимо синтаксиса здесь важны структуры данных, читаемость, контракты и граничные случаи.`
        : topic.level === 'Продвинутый'
          ? `Продвинутый уровень Middle+/Senior: управление сложностью, производительностью, безопасностью типов и конкурентностью.`
          : `Экспертный уровень (Internals / Staff): глубокое понимание рантайма, компилятора, планировщика и низкоуровневых компромиссов ${lang.name}.`;

  const sourcePlural =
    effectiveSources.length % 10 === 1 && effectiveSources.length % 100 !== 11
      ? 'источник'
      : [2, 3, 4].includes(effectiveSources.length % 10) &&
          ![12, 13, 14].includes(effectiveSources.length % 100)
        ? 'источника'
        : 'источников';

  return {
    intro: addonMeta
      ? `Дополнение «${addonMeta.name}» • раздел «${topic.title}». Опора на документацию и профильные книги (${sourceNames}).`
      : `Раздел «${topic.title}» (${topic.masteryGroup ?? 'Ядро языка'}) — разбор с опорой на ${effectiveSources.length} ${sourcePlural} (${sourceNames}).`,
    concept: topic.theory,
    howItWorks: levelNotes,
    internals: deep.internals,
    semantics: deep.semantics,
    performance: deep.performance,
    noviceVsPro: {
      novice:
        'Использует синтаксис по памяти без понимания модели выполнения, не проверяет краевые случаи и смешивает ответственность.',
      pro:
        'Опирается на внутреннее устройство языка, оценивает сложность и аллокации, фиксирует инварианты типами и пишет легко тестируемый код.',
    },
    idiomaticBad: deep.idiomaticBad,
    idiomaticGood: deep.idiomaticGood,
    pitfalls: deep.pitfalls,
    checklist: [
      'Понимаю ментальную модель и что именно делает рантайм / компилятор / СУБД под капотом.',
      'Знаю отличия идиоматичного кода от антипаттерна и могу назвать 2 частые ловушки.',
      'Могу ответить на вопросы самопроверки ниже без подглядывания.',
      `Готов реализовать «${topic.title}» на практике как этап ${stepNumber} проекта «${lang.petProject.title}».`,
    ],
    interviewQA: deep.interviewQA,
    capstoneConnection: addonMeta
      ? `Модуль дополнения «${addonMeta.name}» (этап ${stepNumber} из ${totalSteps}) для целевого проекта «${lang.petProject.title}».`
      : `Этап ${stepNumber} из ${totalSteps} пет-проекта «${lang.petProject.title}».`,
    sources: effectiveSources,
  };
}
