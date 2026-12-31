import type { ProgTopic } from '../data/programmingCurriculum';
import { runSandboxCode } from './codeSandbox';

export type HintTier = 'question' | 'mechanism' | 'skeleton' | 'solution';

export interface HintResponse {
  nextCode: string;
  step: number;
  totalSteps: number;
  note: string;
  tier: HintTier;
  revealedSolution: boolean;
  complete: boolean;
  engine: string;
}

export interface CodeCheckResult {
  passed: boolean;
  feedback: string;
  engine: string;
  stdout?: string;
  stderr?: string;
  testResults?: Array<{ name: string; passed: boolean; detail: string }>;
}

function buildSkeleton(solutionCode: string): string {
  return solutionCode
    .split('\n')
    .map((line) => {
      if (!line.trim()) return line;
      const trimmed = line.trim();
      if (trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith('--')) {
        return line;
      }
      // Оставляем объявления, сигнатуры и структуру, скрывая правые выражения и литералы
      return line
        .replace(/=\s*.+$/, '= ___')
        .replace(/return\s+.+$/, 'return ___')
        .replace(/print\s*\(.+\)/, 'print(___)')
        .replace(/console\.log\s*\(.+\)/, 'console.log(___)');
    })
    .join('\n');
}

function detectConstructHint(lang: string, topic: ProgTopic): string {
  const sol = topic.solutionCode;
  const cues: string[] = [];
  if (/\bdef\b|\bfunction\b|\bfunc\b|\bfn\b/.test(sol)) cues.push('объявление функции');
  if (/\bclass\b|\bstruct\b|\binterface\b|\bdataclass\b/.test(sol)) cues.push('описание типа/модели');
  if (/\bfor\b|\bwhile\b/.test(sol)) cues.push('цикл обхода');
  if (/\bif\b|\bmatch\b|\bswitch\b/.test(sol)) cues.push('ветвление и проверка условий');
  if (/\btry\b|\bexcept\b|\bcatch\b|\bResult\b|\bOption\b/.test(sol)) cues.push('обработка ошибок');
  if (/\basync\b|\bawait\b|\bgo\s|\btokio\b/.test(sol)) cues.push('асинхронная координация');
  if (/\bSELECT\b|\bJOIN\b|\bGROUP BY\b/i.test(sol)) cues.push('структурированный SQL-запрос');
  const joined = cues.length > 0 ? cues.join(', ') : 'базовые конструкции текущего этапа';
  return `Нужные механизмы (${lang.toUpperCase()}): ${joined}. Сверьте имена переменных и формат возврата с условием.`;
}

function isRealCustomNote(note?: string): boolean {
  if (!note) return false;
  return !/^Добавлена строка решения \d+ из \d+\.?$/i.test(note.trim());
}

/**
 * 4-ступенчатые сократовские подсказки:
 *  - Шаг 1: наводящий вопрос (без раскрытия кода)
 *  - Шаг 2: нужные конструкции и краевой случай
 *  - Шаг 3: структурный скелет с пропусками ___
 *  - Шаг 4+: пошаговый показ эталонных строк (честно отмечается флагом revealedSolution)
 */
export async function requestIncrementalHint(
  lang: string,
  userCode: string,
  topic: ProgTopic,
  currentStep: number,
): Promise<HintResponse> {
  const solLines = topic.solutionCode.split('\n').filter((l) => l.trim().length > 0);
  const totalSteps = 3 + solLines.length;
  const nextStep = Math.min(totalSteps, Math.max(1, currentStep + 1));

  if (nextStep === 1) {
    const customNote = topic.hintNotes.find((n) => isRealCustomNote(n));
    return {
      nextCode: userCode,
      step: 1,
      totalSteps,
      tier: 'question',
      revealedSolution: false,
      complete: false,
      engine: 'socratic-coach',
      note: customNote
        ? `Наводящий вопрос: ${customNote} (Как поведёт себя код на пустых или граничных входах?)`
        : `Наводящий вопрос к «${topic.title}»: какие входные данные получает код, что именно он должен вернуть/вывести и что произойдёт на граничном случае (0, пустая строка/список, null)?`,
    };
  }

  if (nextStep === 2) {
    return {
      nextCode: userCode,
      step: 2,
      totalSteps,
      tier: 'mechanism',
      revealedSolution: false,
      complete: false,
      engine: 'socratic-coach',
      note: detectConstructHint(lang, topic),
    };
  }

  if (nextStep === 3) {
    return {
      nextCode: buildSkeleton(topic.solutionCode),
      step: 3,
      totalSteps,
      tier: 'skeleton',
      revealedSolution: false,
      complete: false,
      engine: 'socratic-coach',
      note: 'Подставлен каркас решения с пропусками `___`. Попробуйте заполнить выражения самостоятельно перед показом эталона.',
    };
  }

  const revealCount = Math.min(solLines.length, nextStep - 3);
  const nextCode = solLines.slice(0, revealCount).join('\n');
  const noteCandidate = topic.hintNotes[revealCount - 1];
  const note = isRealCustomNote(noteCandidate)
    ? `Эталон (шаг ${revealCount}/${solLines.length}): ${noteCandidate}`
    : `Показана строка эталона ${revealCount} из ${solLines.length} — разберите, почему она написана именно так.`;

  return {
    nextCode,
    step: nextStep,
    totalSteps,
    tier: 'solution',
    revealedSolution: true,
    complete: revealCount >= solLines.length,
    engine: 'socratic-coach',
    note,
  };
}

export async function requestGeneratedTask(
  lang: string,
  topic: ProgTopic,
): Promise<{ prompt: string; engine: string }> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/code/generate', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang,
        topicTitle: topic.title,
        level: topic.level,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { prompt: string; engine: string };
      return data;
    }
  } catch {
    // Fallback
  }
  return { prompt: topic.taskPrompt, engine: 'local-curriculum' };
}

/**
 * Честная проверка решения:
 * 1) Python -> реальный запуск в Pyodide WASM (синтаксис + выполнение + отсутствие ошибок) + структурный контракт.
 * 2) TypeScript / JavaScript -> транспиляция и запуск в изолированном Web Worker.
 * 3) SQL -> выполнение в SQLite WASM.
 * 4) Go / Rust / C++ / Java -> структурная проверка контракта с честным указанием движка.
 */
export async function checkCodeWithAi(
  lang: string,
  userCode: string,
  topic: ProgTopic,
  opts?: { testCode?: string; expectedOutput?: string },
): Promise<CodeCheckResult> {
  const trimmed = userCode.trim();
  if (!trimmed) {
    return {
      passed: false,
      feedback: 'Редактор пуст — напишите решение или нажмите «Подсказка» для наводящего вопроса.',
      engine: 'local-checker',
    };
  }

  const patternMatch = topic.requiredPatterns.every((rx) => rx.test(userCode));
  const normUser = userCode.replace(/\s+/g, '').toLowerCase();
  const normSol = topic.solutionCode.replace(/\s+/g, '').toLowerCase();
  const exactMatch = Boolean(normUser) && normUser === normSol;

  // Реальное выполнение для поддерживаемых браузерных рантаймов
  if (lang === 'python' || lang === 'typescript' || lang === 'javascript' || lang === 'sql') {
    const run = await runSandboxCode(lang, userCode, opts?.expectedOutput, {
      testCode: opts?.testCode,
    });
    const testsAllOk =
      !run.testResults || run.testResults.length === 0 || run.testResults.every((t) => t.passed);

    if (run.engine.includes('Pyodide WASM') || lang === 'typescript' || lang === 'javascript' || lang === 'sql') {
      if (!run.ok || run.exitCode !== 0 || !testsAllOk || run.passedTest === false) {
        return {
          passed: false,
          engine: run.engine,
          stdout: run.stdout,
          stderr: run.stderr,
          testResults: run.testResults,
          feedback: run.stderr
            ? `Ошибка выполнения (${run.engine}): ${run.stderr.split('\n')[0]}`
            : !testsAllOk
              ? 'Код выполнился, но часть автотестов не пройдена.'
              : 'Исправьте ошибки вывода и запустите проверку снова.',
        };
      }

      if (patternMatch || exactMatch || (opts?.testCode && run.testResults?.length && testsAllOk)) {
        return {
          passed: true,
          engine: run.engine,
          stdout: run.stdout,
          stderr: run.stderr,
          testResults: run.testResults,
          feedback: `Принято (${run.engine}). ${topic.expectedSummary}`,
        };
      }

      return {
        passed: false,
        engine: run.engine,
        stdout: run.stdout,
        stderr: run.stderr,
        testResults: run.testResults,
        feedback:
          'Код выполнился без ошибок, но не покрывает все требования этапа. Проверьте условие задачи или запросите наводящую подсказку.',
      };
    }
  }

  if (opts?.testCode || opts?.expectedOutput) {
    return { passed: false, engine: 'structural-check', feedback: 'Для этой задачи необходим реальный запуск автотестов. Рантайм недоступен; решение не зачтено.' };
  }
  // Fallback: структурный контракт (Go, Rust, C++, Java или Python в офлайне)
  if (patternMatch || exactMatch) {
    return {
      passed: true,
      feedback: `Контракт выполнен (статическая проверка). ${topic.expectedSummary}`,
      engine: 'structural-check',
    };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    const res = await fetch('/api/code/check', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang,
        userCode,
        solutionCode: topic.solutionCode,
        expectedSummary: topic.expectedSummary,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) return (await res.json()) as CodeCheckResult;
  } catch {
    // Fallback
  }

  return {
    passed: false,
    feedback:
      'Код пока не соответствует условию задачи. Нажмите «Подсказка» — сначала получите наводящий вопрос без раскрытия ответа.',
    engine: 'structural-check',
  };
}
