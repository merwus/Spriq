import type { ProgLangId, ProgTopic } from './programmingCurriculum';

export type PracticeMode = 'build' | 'debug' | 'refactor' | 'blank';

export interface PracticeModeVariant {
  mode: PracticeMode;
  title: string;
  subtitle: string;
  starterCode: string;
  prompt: string;
  acceptanceChecklist: string[];
  bugHint?: string;
}

function injectRealisticBug(langId: ProgLangId, solution: string): { broken: string; hint: string } {
  const lines = solution.split('\n');
  const idxReturn = lines.findIndex((l) => /\breturn\b/.test(l) && /[+\-*/]/.test(l));
  if (idxReturn !== -1) {
    const orig = lines[idxReturn];
    const mutated = orig.includes('+')
      ? orig.replace('+', '-')
      : orig.includes('*')
        ? orig.replace('*', '+')
        : orig.includes('>=')
          ? orig.replace('>=', '>')
          : orig;
    if (mutated !== orig) {
      lines[idxReturn] = mutated;
      return {
        broken: lines.join('\n'),
        hint: 'Проверьте оператор в выражении возврата — из-за него результат расходится с контрактом задачи.',
      };
    }
  }

  if (langId === 'sql') {
    if (/\bWHERE\b/i.test(solution)) {
      return {
        broken: solution.replace(/>=/, '>').replace(/=/, '!='),
        hint: 'В условии фильтрации перепутан оператор сравнения — сравните выборку с требованием.',
      };
    }
    return {
      broken: solution.replace(/\bDESC\b/i, 'ASC'),
      hint: 'Проверьте направление сортировки или условие группировки.',
    };
  }

  if (/\b>=\b/.test(solution)) {
    return {
      broken: solution.replace('>=', '>'),
      hint: 'Классическая ошибка на границе (off-by-one): проверьте строгое и нестрогое сравнение.',
    };
  }
  if (/\b<=\b/.test(solution)) {
    return {
      broken: solution.replace('<=', '<'),
      hint: 'Проверьте граничное условие: включается ли само пороговое значение?',
    };
  }
  if (/\b==\b/.test(solution)) {
    return {
      broken: solution.replace('==', '!='),
      hint: 'Инвертировано условие равенства — проследите ветвление на простом примере.',
    };
  }

  const cmt = langId === 'python' ? '#' : '//';
  if (lines.length >= 2) {
    return {
      broken: `${cmt} TODO: найден сбой — исправьте логику в модуле\n${lines.slice(0, -1).join('\n')}`,
      hint: 'Последняя ключевая строка (вывод или возврат результата) потеряна — восстановите завершающий шаг.',
    };
  }

  return {
    broken: `${cmt} Проверьте синтаксис и ожидаемый результат\n${solution}`,
    hint: 'Внимательно сверьте имена и граничные значения с условием.',
  };
}

export function buildPracticeModeVariant(
  langId: ProgLangId,
  topic: ProgTopic,
  projectTitle: string,
  mode: PracticeMode,
): PracticeModeVariant {
  if (mode === 'build') {
    return {
      mode,
      title: 'Реализация этапа',
      subtitle: 'Пошаговая задача в контексте проекта',
      starterCode: topic.starterCode,
      prompt: `${topic.taskPrompt}\n\nКонтекст проекта «${projectTitle}»: убедитесь, что код читаем, обрабатывает пустые/краевые входы и не содержит лишних побочных эффектов.`,
      acceptanceChecklist: [
        'Соблюдены все требования условия этапа',
        'Нет синтаксических и runtime-ошибок при запуске',
        'Имена переменных/функций отражают предметную область проекта',
      ],
    };
  }

  if (mode === 'debug') {
    const { broken, hint } = injectRealisticBug(langId, topic.solutionCode);
    return {
      mode,
      title: 'Отладка (починить ошибку)',
      subtitle: 'Найдите и исправьте дефект в рабочем модуле',
      starterCode: broken,
      prompt: `Коллега сдал модуль для темы «${topic.title}» в проекте «${projectTitle}», но на приёмке обнаружился баг. Найдите ошибку, исправьте её и проверьте запуск.`,
      bugHint: hint,
      acceptanceChecklist: [
        'Локализована первопричина ошибки',
        'Исправление минимально и не ломает остальную логику',
        'Запуск и проверка проходят без ошибок',
      ],
    };
  }

  if (mode === 'refactor') {
    const cmt = langId === 'python' ? '#' : langId === 'sql' ? '--' : '//';
    return {
      mode,
      title: 'Рефакторинг и Code Review',
      subtitle: 'Улучшите читаемость и устойчивость кода',
      starterCode: `${cmt} Код проходит базовый сценарий, но требует рефакторинга:\n${cmt} 1) дайте говорящие имена; 2) выделите чистую логику; 3) учтите краевые случаи.\n${topic.solutionCode}`,
      prompt: `Вы проводите code review модуля «${topic.title}». Сохраните корректное поведение, но сделайте код чище: добавьте обработку граничных условий, понятные контракты/типы и короткий комментарий, объясняющий «почему», а не «что».`,
      acceptanceChecklist: [
        'Поведение кода полностью сохранено',
        'Устранены дублирования и неясные имена',
        'Добавлена защита от граничных значений или явный контракт типов',
      ],
    };
  }

  // 'blank' — максимальная самостоятельность без шаблона и поэтапных подсказок
  const cmt = langId === 'python' ? '#' : langId === 'sql' ? '--' : '//';
  return {
    mode: 'blank',
    title: 'Чистый лист (самостоятельность)',
    subtitle: 'Без шаблона кода и подсказок — как в реальной работе',
    starterCode: `${cmt} Реализуйте модуль «${topic.title}» с нуля.\n`,
    prompt: `Свободная реализация без шаблона: решите задачу «${topic.title}» для проекта «${projectTitle}» полностью самостоятельно.\n\nТребуемый результат: ${topic.expectedSummary}`,
    acceptanceChecklist: [
      'Решение написано с нуля без раскрытия эталона',
      'Код корректно работает на обычных и крайних входах',
      'Оформление соответствует идиомам выбранного языка',
    ],
  };
}
