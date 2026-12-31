import { runPythonInPyodide } from './pyodideRunner';
import { runSqlTask } from './sqlRunner';
import { transpileTypeScriptToJs } from './tsTranspiler';

export type SandboxLang = 'javascript' | 'typescript' | 'python' | 'sql';

export interface SandboxTestCase {
  name: string;
  passed: boolean;
  detail: string;
}

export interface SandboxRunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: 0 | 1;
  durationMs: number;
  engine: string;
  passedTest?: boolean;
  testNote?: string;
  testResults?: SandboxTestCase[];
}

function formatSqlTable(
  columns: string[],
  rows: Array<Array<string | number | null>>,
): string {
  if (columns.length === 0) return '(запрос выполнен, строк нет)';
  const header = columns.join(' | ');
  const sep = columns.map((c) => '-'.repeat(Math.max(3, c.length))).join('-+-');
  const body = rows.map((r) => r.map((v) => (v === null ? 'NULL' : String(v))).join(' | '));
  return [header, sep, ...body].join('\n');
}

function runJsInWorker(
  code: string,
  timeoutMs = 2000,
): Promise<{ stdout: string; stderr: string; exitCode: 0 | 1; durationMs: number }> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const workerSrc = `
      self.onmessage = function(ev) {
        const logs = [];
        const errs = [];
        const safeFmt = (v) => {
          if (typeof v === 'string') return v;
          try { return JSON.stringify(v); } catch { return String(v); }
        };
        const console = {
          log: (...args) => logs.push(args.map(safeFmt).join(' ')),
          error: (...args) => errs.push(args.map(safeFmt).join(' ')),
          warn: (...args) => logs.push(args.map(safeFmt).join(' ')),
          info: (...args) => logs.push(args.map(safeFmt).join(' ')),
        };
        try {
          const fn = new Function('console', ev.data);
          const ret = fn(console);
          if (ret !== undefined) logs.push(safeFmt(ret));
          self.postMessage({ stdout: logs.join('\\n'), stderr: errs.join('\\n'), exitCode: errs.length ? 1 : 0 });
        } catch (e) {
          self.postMessage({ stdout: logs.join('\\n'), stderr: String(e && e.message ? e.message : e), exitCode: 1 });
        }
      };
    `;

    const blob = new Blob([workerSrc], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);

    const timer = window.setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({
        stdout: '',
        stderr: `Превышен таймаут выполнения (${timeoutMs} мс). Проверьте цикл на бесконечность.`,
        exitCode: 1,
        durationMs: Math.round(performance.now() - t0),
      });
    }, timeoutMs);

    worker.onmessage = (ev: MessageEvent<{ stdout: string; stderr: string; exitCode: 0 | 1 }>) => {
      window.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({
        ...ev.data,
        durationMs: Math.round(performance.now() - t0),
      });
    };

    worker.onerror = (ev) => {
      window.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({
        stdout: '',
        stderr: ev.message || 'Ошибка выполнения скрипта',
        exitCode: 1,
        durationMs: Math.round(performance.now() - t0),
      });
    };

    worker.postMessage(code);
  });
}

function checkPythonSyntaxStatic(code: string): { ok: boolean; err: string } {
  let parens = 0;
  let brackets = 0;
  let braces = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const prev = code[i - 1];
    if (ch === '#' && !inSingle && !inDouble) {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }
    if (ch === "'" && !inDouble && prev !== '\\') inSingle = !inSingle;
    else if (ch === '"' && !inSingle && prev !== '\\') inDouble = !inDouble;
    if (inSingle || inDouble) continue;
    if (ch === '(') parens++;
    else if (ch === ')') parens--;
    else if (ch === '[') brackets++;
    else if (ch === ']') brackets--;
    else if (ch === '{') braces++;
    else if (ch === '}') braces--;
    if (parens < 0 || brackets < 0 || braces < 0) {
      return { ok: false, err: 'SyntaxError: лишняя закрывающая скобка.' };
    }
  }
  if (inSingle || inDouble) return { ok: false, err: 'SyntaxError: незакрытая строка.' };
  if (parens !== 0 || brackets !== 0 || braces !== 0) {
    return { ok: false, err: 'SyntaxError: несбалансированные скобки.' };
  }
  return { ok: true, err: '' };
}

export async function runSandboxCode(
  lang: SandboxLang,
  code: string,
  expectedOutput?: string,
  opts?: { testCode?: string; sqlSolution?: string; files?: Array<{ path: string; code: string }>; entryPath?: string },
): Promise<SandboxRunResult> {
  const expectedNorm = (expectedOutput ?? '').trim();

  if (lang === 'javascript' || lang === 'typescript') {
    const jsCode = lang === 'typescript' ? transpileTypeScriptToJs(code) : code;
    const res = await runJsInWorker(jsCode);
    const actual = res.stdout.trim();
    const hasExpect = expectedNorm.length > 0;
    const passedTest = hasExpect
      ? res.exitCode === 0 && actual === expectedNorm
      : res.exitCode === 0;
    return {
      ok: res.exitCode === 0,
      stdout: res.stdout,
      stderr: res.stderr,
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      engine: lang === 'typescript' ? 'TS → JS Web Worker (sandbox)' : 'Web Worker JS (sandbox)',
      passedTest,
      testNote: hasExpect
        ? passedTest
          ? `Вывод точно совпал с ожидаемым («${expectedNorm}»).`
          : `Ожидалось: «${expectedNorm}», получено: «${actual || 'пусто'}».`
        : res.exitCode === 0
          ? 'Код выполнен без ошибок.'
          : 'Исправьте ошибки в терминале.',
    };
  }

  if (lang === 'sql') {
    const t0 = performance.now();
    const sqlRes = await runSqlTask(code, opts?.sqlSolution, Boolean(opts?.sqlSolution));
    const dur = Math.round(performance.now() - t0);
    if (!sqlRes.ok) {
      return {
        ok: false,
        stdout: '',
        stderr: sqlRes.error ?? 'Ошибка SQL',
        exitCode: 1,
        durationMs: dur,
        engine: 'SQLite WASM',
        passedTest: false,
        testNote: 'Ошибка синтаксиса или запроса SQL.',
      };
    }
    const table = formatSqlTable(sqlRes.columns, sqlRes.rows);
    const passedTest = opts?.sqlSolution ? sqlRes.matchesExpected === true
      : expectedNorm ? table.trim() === expectedNorm || sqlRes.rows.map(row => row.map(v => v ?? 'NULL').join(' | ')).join('\n') === expectedNorm : undefined;
    return {
      ok: true,
      stdout: table,
      stderr: '',
      exitCode: 0,
      durationMs: dur,
      engine: 'SQLite WASM',
      passedTest,
      testNote: passedTest === undefined ? `Запрос выполнен без оценки (${sqlRes.rows.length} строк).`
        : passedTest ? 'Строки, значения и порядок совпали с эталоном.'
        : 'Результат отличается от эталона. Проверьте столбцы, агрегаты и порядок строк.',
    };
  }

  // Python: основной безопасный движок — Pyodide WebAssembly прямо в браузере
  const t0 = performance.now();
  const pyRes = await runPythonInPyodide(code, {
    files: opts?.files,
    entryPath: opts?.entryPath,
    testCode: opts?.testCode,
  });

  if (pyRes.available) {
    const actual = pyRes.stdout.trim();
    const testsAllPassed =
      !pyRes.testResults || pyRes.testResults.length === 0
        ? !opts?.testCode?.trim()
        : pyRes.testResults.every((t) => t.passed);
    const hasExpect = expectedNorm.length > 0;
    const outputMatch = !hasExpect || actual === expectedNorm;
    const passedTest = pyRes.exitCode === 0 && testsAllPassed && outputMatch;

    return {
      ok: pyRes.exitCode === 0,
      stdout: pyRes.stdout,
      stderr: pyRes.stderr,
      exitCode: pyRes.exitCode,
      durationMs: pyRes.durationMs,
      engine: 'Pyodide WASM (CPython в браузере)',
      passedTest,
      testResults: pyRes.testResults,
      testNote: !testsAllPassed
        ? 'Часть автотестов не пройдена — проверьте детали ниже.'
        : hasExpect && !outputMatch
          ? `Ожидалось: «${expectedNorm}», получено: «${actual || 'пусто'}».`
          : pyRes.exitCode === 0
            ? 'Реальное выполнение Python в браузере прошло успешно.'
            : 'Исправьте исключение Python в терминале.',
    };
  }

  // Честный офлайн fallback: ТОЛЬКО синтаксическая проверка (не имитируем успешный запуск)
  const syn = checkPythonSyntaxStatic(code);
  return {
    ok: syn.ok,
    stdout: syn.ok
      ? '[Офлайн-режим] Сеть недоступна для загрузки Pyodide WASM — выполнена статическая проверка скобок и строк.'
      : '',
    stderr: syn.ok ? '' : syn.err,
    exitCode: syn.ok ? 0 : 1,
    durationMs: Math.round(performance.now() - t0),
    engine: 'Статическая проверка (Pyodide офлайн)',
    passedTest: undefined,
    testNote: 'Для полного выполнения Python и автотестов требуется доступ к Pyodide WASM.',
  };
}
