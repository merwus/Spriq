import {throwIfAiRefusal,isAiRefusalError} from './aiRefusal.ts';
import type { ProgTopic } from '../data/programmingCurriculum';
import { getProgrammingVerification } from '../data/programmingVerification';
import { compileTypeScriptWorkspace } from './tsTranspiler';
import { runSandboxCode, type SandboxRunResult, type SandboxLang } from './codeSandbox';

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
  verification: 'tests' | 'type-check' | 'example-output' | 'review' | 'failed';
  manualReviewAvailable: boolean;
  run?: SandboxRunResult;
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
export function buildIncrementalHint(
  lang: string,
  userCode: string,
  topic: ProgTopic,
  currentStep: number,
): HintResponse {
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
      note: 'Показан каркас решения с пропусками `___`. Ваш код не изменён. Попробуйте заполнить выражения самостоятельно перед показом эталона.',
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

export async function requestIncrementalHint(lang: string, userCode: string, topic: ProgTopic, currentStep: number): Promise<HintResponse> {
  return buildIncrementalHint(lang, userCode, topic, currentStep);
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
    await throwIfAiRefusal(res);
    if (res.ok) {
      const data = (await res.json()) as { prompt: string; engine: string };
      return data;
    }
  } catch(error) {
    if(isAiRefusalError(error))throw error;
    // Fallback
  }
  return { prompt: topic.taskPrompt, engine: 'local-curriculum' };
}

/**
 * The result is deliberately not inferred from source-text resemblance. Real
 * tests or a measurable reference output are required for an automatic pass.
 * A runnable declaration with no observable contract remains a self-review.
 */
const browserLanguages = new Set(['python', 'typescript', 'javascript', 'sql']);
const compiledLanguages = new Set(['go','rust','cpp','java']);
const normalizeOutput = (value: string) => value.replace(/\r\n/g, '\n').trimEnd();

async function runCompiledTopic(lang: string, code: string, signal?: AbortSignal): Promise<SandboxRunResult> {
  const started = Date.now();
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  const timer = setTimeout(() => controller.abort(), 45_000);
  const unavailable = (message: string): SandboxRunResult => ({
    ok: false, exitCode: 1, durationMs: Date.now() - started, stdout: '', stderr: message,
    engine: 'Изолированный компилятор недоступен', verification: 'unavailable',
  });
  try {
    const response = await fetch('/api/code/run', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang, code, action: 'run' }), signal: controller.signal,
    });
    if (!response.ok) return unavailable('Сервер выполнения ответил HTTP ' + response.status + '. Повторите позже.');
    const data = await response.json() as { available?: unknown; ok?: unknown; exitCode?: unknown; stdout?: unknown; stderr?: unknown; engine?: unknown; reason?: unknown; durationMs?: unknown; timedOut?: unknown; truncated?: unknown; action?: unknown };
    if (data.available !== true) return unavailable(typeof data.reason === 'string' ? data.reason : 'Изолированный компилятор для этого языка не установлен.');
    if (typeof data.ok !== 'boolean' || typeof data.stdout !== 'string' || typeof data.stderr !== 'string' || typeof data.exitCode !== 'number' || data.action !== 'run') return unavailable('Сервер вернул неполный результат выполнения.');
    const ok = data.ok && data.exitCode === 0 && data.timedOut !== true && data.truncated !== true;
    const detail = data.truncated === true ? '\nВывод превысил лимит; проверка не засчитывается.' : data.timedOut === true ? '\nПревышено время выполнения.' : '';
    return { ok, exitCode: ok ? 0 : 1, stdout: data.stdout, stderr: data.stderr + detail,
      durationMs: typeof data.durationMs === 'number' ? data.durationMs : Date.now() - started,
      engine: typeof data.engine === 'string' ? data.engine : 'Изолированный компилятор',
      verification: 'executed',
    };
  } catch {
    return unavailable(signal?.aborted ? 'Проверка отменена.' : 'Сервер выполнения недоступен или истекло время ожидания.');
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}

export async function checkCodeWithAi(
  lang: string,
  userCode: string,
  topic: ProgTopic,
  opts?: { testCode?: string; expectedOutput?: string; signal?: AbortSignal },
): Promise<CodeCheckResult> {
  const trimmed = userCode.trim();
  const result = (
    verification: CodeCheckResult['verification'], feedback: string,
    run?: SandboxRunResult, manualReviewAvailable = verification === 'review',
  ): CodeCheckResult => ({
    passed: verification === 'tests' || verification === 'type-check' || verification === 'example-output',
    verification, manualReviewAvailable, feedback,
    engine: run?.engine ?? 'Проверка учебного задания',
    ...(run ? { run, stdout: run.stdout, stderr: run.stderr, testResults: run.testResults } : {}),
  });
  if (!trimmed) return result('failed', 'Редактор пуст — напишите решение.');
  if (opts?.signal?.aborted) return result('failed', 'Проверка отменена.');
  const contract=getProgrammingVerification(topic.id);
  if (contract?.manualReason) return result('review',contract.manualReason);
  const testCode=opts?.testCode || contract?.testCode;
  const expectedOutput=opts?.expectedOutput ?? contract?.expectedOutput;
  const executableSource=contract?.setup ? contract.setup+'\n'+userCode : userCode;
  const entryPath=lang==='python'?'main.py':lang==='typescript'?'main.ts':'main.js';
  const runtimeFiles=contract?.files?.length?[{path:entryPath,code:executableSource},...contract.files]:undefined;
  if (lang==='typescript' && contract?.typeTestCode) {
    // ts-nocheck would defeat a genuine compile-time acceptance contract.
    if (/^\s*\/\/\s*@ts-nocheck\b/m.test(userCode)) return result('failed','Для проверки типов удалите @ts-nocheck.');
    const checkEntry=contract.typeEntryPath??entryPath;
    const typeFiles=[{path:checkEntry,code:contract.separateTypeProbe?executableSource:executableSource+'\n'+contract.typeTestCode},...(contract.files??[]),...(contract.separateTypeProbe?[{path:'contract-probe.ts',code:contract.typeTestCode}]:[])];
    const compilation=await compileTypeScriptWorkspace(typeFiles,[],true,opts?.signal,true);
    if (opts?.signal?.aborted) return result('failed','Проверка отменена.');
    if (compilation.unavailable) return {...result('review',compilation.diagnostics||'Компилятор TypeScript недоступен. Автоматический зачёт не выдан.'),engine:'Компилятор TypeScript недоступен'};
    if (compilation.diagnostics) return {...result('failed','Контракт типов не пройден: '+compilation.diagnostics),engine:'TypeScript 5.9 · проверка типов'};
    if (!testCode && expectedOutput===undefined) return {...result('type-check','Контракт типов подтверждён реальным компилятором TypeScript. JS не выполнялся: задание проверяет типы.'),engine:'TypeScript 5.9 · проверка типов',testResults:[{name:'Контракт типов',passed:true,detail:'Компилятор принял все типовые ограничения.'}]};
  }
  if (lang === 'sql') {
    const run = await runSandboxCode('sql', userCode, undefined, { sqlSolution: topic.solutionCode, signal: opts?.signal });
    if (run.verification !== 'executed') return result('review', 'SQLite недоступен. Автоматический зачёт не выполнен.', run);
    return run.ok && run.passedTest === true ? result('tests', 'Результат SQLite совпал с эталонной выборкой.', run)
      : result('failed', run.testNote || run.stderr || 'Результат запроса отличается.', run);
  }
  if (!browserLanguages.has(lang) && !compiledLanguages.has(lang)) {
    return result('review', 'Встроенное выполнение этого языка недоступно. Проверьте решение в своей изолированной учебной среде.');
  }
  const usesBrowser = browserLanguages.has(lang);
  const run = usesBrowser
    ? await runSandboxCode(lang as SandboxLang, executableSource, expectedOutput, { testCode, signal: opts?.signal, files:runtimeFiles, entryPath:runtimeFiles?entryPath:undefined })
    : await runCompiledTopic(lang, userCode, opts?.signal);
  if (opts?.signal?.aborted) return result('failed', 'Проверка отменена.');
  if (run.verification !== 'executed') {
    return result('review', 'Рантайм недоступен. Код не был выполнен, автоматический зачёт не выдан. ' + (run.stderr || ''), run);
  }
  if (testCode && !usesBrowser) {
    return result('review','Запуск выполнен, но для этого языка встроенный запуск авторских тестов отсутствует. Автоматический зачёт не выдан.',run);
  }
  if (testCode && usesBrowser) {
    const testResults = run.testResults ?? [];
    if (!run.ok || run.exitCode !== 0 || run.passedTest === false || testResults.some(t => !t.passed)) {
      return result('failed', run.stderr || run.testNote || 'Часть автотестов не пройдена. Посмотрите терминал и исправьте решение.', run);
    }
    if(expectedOutput!==undefined&&normalizeOutput(run.stdout)!==normalizeOutput(expectedOutput))return result('failed','Вывод отличается от требуемого, даже если проверка значений пройдена.',run);
    if (!testResults.length || run.passedTest !== true) {
      return result('review', 'Код выполнился, но подтверждения запуска авторских автотестов нет. Автоматический зачёт не выдан.', run);
    }
    return result('tests', (contract?.typeTestCode?'Контракт типов и автотесты':'Автотесты')+' пройдены (' + testResults.length + '). Проверены заданные случаи, не все возможные входы.', run);
  }
  // With an explicit expected string (including the empty string), compare exactly.
  if (expectedOutput !== undefined) {
    return run.ok && run.exitCode === 0 && normalizeOutput(run.stdout) === normalizeOutput(expectedOutput)
      ? result('example-output', 'Получен требуемый вывод. Проверен этот пример, а не все возможные входы.', run)
      : result('failed', run.stderr || 'Вывод отличается от ожидаемого.', run);
  }
  if (!run.ok || run.exitCode !== 0) {
    // Compiled catalog entries can intentionally be module fragments: report
    // the actual compiler result, then allow an explicitly manual local review
    // only when the reference itself is not a standalone executable.
    if (!usesBrowser && topic.solutionCode.trim()) {
      const reference = await runCompiledTopic(lang, topic.solutionCode, opts?.signal);
      if (opts?.signal?.aborted) return result('failed', 'Проверка отменена.');
      if (reference.verification !== 'executed' || !reference.ok) {
        return result('review', 'Задача содержит учебный фрагмент, которому нужна полная локальная программа. Встроенный запуск не прошёл; автоматического зачёта нет. Проверьте код в своей среде.', run);
      }
    }
    return result('failed', run.stderr || 'Выполнение завершилось с ошибкой. Посмотрите терминал.', run);
  }
  if (!topic.solutionCode.trim()) return result('review', 'Код выполнился, но для задания не задан проверяемый эталон. Нужна самопроверка.', run);
  const reference = usesBrowser
    ? await runSandboxCode(lang as SandboxLang, topic.solutionCode, undefined, { signal: opts?.signal })
    : await runCompiledTopic(lang, topic.solutionCode, opts?.signal);
  if (opts?.signal?.aborted) return result('failed', 'Проверка отменена.');
  if (reference.verification !== 'executed' || !reference.ok || reference.exitCode !== 0) {
    return result('review', 'Ваш код запустился, но эталон задачи не выполнился в текущей среде. Автоматический зачёт не выдан.', run);
  }
  if (!normalizeOutput(reference.stdout)) {
    return result('review', 'Запуск без ошибок подтверждён, но у задачи нет автотестов или ненулевого наблюдаемого результата. Сверьте поведение и граничные случаи самостоятельно; автоматического зачёта нет.', run);
  }
  if (normalizeOutput(run.stdout) !== normalizeOutput(reference.stdout)) {
    return result('failed', 'Ваш вывод не совпадает с эталонным примером. Ожидалось: ' + reference.stdout.trim().slice(0, 500) + '.', run);
  }
  return result('example-output', 'Вывод совпал с выполненным эталонным примером. Это проверка конкретных данных, не полное покрытие граничных случаев.', run);
}
