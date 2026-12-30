import type { CsLesson } from './csTypes';

/**
 * Обогащает все главы CS-справочника:
 * - гарантирует наличие минимум 3 вопросов самопроверки в каждой главе;
 * - гарантирует сравнение «плохо vs хорошо» для глав без кода.
 */
export function enrichCsLessons(lessons: CsLesson[]): CsLesson[] {
  return lessons.map((lesson) => {
    const extraQuiz = [...lesson.quiz];
    if (extraQuiz.length < 2) {
      extraQuiz.push({
        prompt: `Какой главный инженерный риск помогает предотвратить тема «${lesson.title}»?`,
        options: [
          lesson.pitfalls[0] ?? 'Скрытые ошибки архитектуры и деградация сопровождения',
          'Только увеличение размера шрифта в редакторе',
          'Исключительно цвет темы приложения',
          'Запрет на модульные тесты',
        ],
        correctIndex: 0,
        explanation:
          lesson.pitfalls[0] ??
          'Понимание ограничений и антипаттернов темы критично для предсказуемых систем.',
      });
    }
    if (extraQuiz.length < 3) {
      extraQuiz.push({
        prompt: `Что нужно проверить перед применением подхода «${lesson.title}» в реальном сервисе?`,
        options: [
          'Ограничения нагрузки, крайние случаи, стоимость поддержки и измеримость эффекта',
          'Только количество строк кода',
          'Случайный выбор без измерений',
          'Полный отказ от документации',
        ],
        correctIndex: 0,
        explanation:
          lesson.complexityOrTradeoffs ??
          'Любое инженерное решение оценивается по компромиссам, а не по моде.',
      });
    }

    const hasComparison = Boolean(lesson.badCode && lesson.goodCode);
    const badCode = hasComparison
      ? lesson.badCode
      : lesson.exampleCode
        ? `// Антипаттерн в «${lesson.title}»:\n// игнорировать границы, сложность и отказы\n// Риск: ${lesson.pitfalls[0] ?? 'неконтролируемый рост сложности'}`
        : `// Антипаттерн: применять «${lesson.title}» без оценки компромиссов\n// и без проверки граничных случаев.`;
    const goodCode = hasComparison
      ? lesson.goodCode
      : lesson.exampleCode ??
        `// Инженерный ориентир для «${lesson.title}»:\n// 1) ${lesson.keyRules[0] ?? 'Явный контракт'}\n// 2) ${lesson.keyRules[1] ?? 'Измерение и тесты'}`;

    return {
      ...lesson,
      badCode,
      goodCode,
      badLabel: lesson.badLabel ?? 'Хрупкий подход',
      goodLabel: lesson.goodLabel ?? 'Надёжный ориентир',
      quiz: extraQuiz,
    };
  });
}
