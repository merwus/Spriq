import { runSqlTask } from './sqlRunner';

export type SandboxLang = 'javascript' | 'python' | 'sql';

export interface SandboxRunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: 0 | 1;
  durationMs: number;
  engine: string;
  passedTest?: boolean;
  testNote?: string;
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

function runJsInWorker(code: string, timeoutMs = 2000): Promise<{ stdout: string; stderr: string; exitCode: 0 | 1; durationMs: number }> {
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
        };
        try {
          const fn = new Function('console', ev.data);
          const ret = fn(console);
          if (ret !== undefined) logs.push(safeFmt(ret));
          self.postMessage({ stdout: logs.join('\\n'), stderr: errs.join('\\n'), exitCode: errs.length ? 1 : 0 });
        } catch (e) {
          self.postMessage({ stdout: logs.join('\\n'), stderr: String(e && e.stack ? e.message : e), exitCode: 1 });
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
        stderr: `Превышен таймаут выполнения (${timeoutMs} мс). Проверьте цикл на зацикливание.`,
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

function previewPythonPrints(code: string): { stdout: string; stderr: string; exitCode: 0 | 1 } {
  const lines = code.split('\n');
  const vars: Record<string, string | number> = {};
  const out: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const assignNum = line.match(/^([A-Za-z_]\w*)\s*=\s*(-?\d+(?:\.\d+)?)$/);
    if (assignNum) {
      vars[assignNum[1]] = Number(assignNum[2]);
      continue;
    }
    const assignStr = line.match(/^([A-Za-z_]\w*)\s*=\s*["']([^"']*)["']$/);
    if (assignStr) {
      vars[assignStr[1]] = assignStr[2];
      continue;
    }
    const printMatch = line.match(/^print\s*\((.*)\)$/);
    if (printMatch) {
      const inner = printMatch[1].trim();
      const strLit = inner.match(/^["']([\s\S]*)["']$/);
      if (strLit) {
        out.push(strLit[1]);
        continue;
      }
      if (inner in vars) {
        out.push(String(vars[inner]));
        continue;
      }
      const fMatch = inner.match(/^f["']([\s\S]*)["']$/);
      if (fMatch) {
        out.push(fMatch[1].replace(/\{([A-Za-z_]\w*)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`)));
        continue;
      }
      if (/^[\d\s+\-*/().]+$/.test(inner)) {
        try {
          const val = Function(`"use strict"; return (${inner});`)() as number;
          out.push(String(val));
          continue;
        } catch {
          // fall through
        }
      }
      out.push(inner);
    }
  }

  const openP = (code.match(/\(/g) ?? []).length;
  const closeP = (code.match(/\)/g) ?? []).length;
  if (openP !== closeP) {
    return {
      stdout: out.join('\n'),
      stderr: `SyntaxError: несбалансированные скобки (${openP} открывающих / ${closeP} закрывающих)`,
      exitCode: 1,
    };
  }

  return { stdout: out.join('\n'), stderr: '', exitCode: 0 };
}

export async function runSandboxCode(
  lang: SandboxLang,
  code: string,
  expectedOutput?: string,
): Promise<SandboxRunResult> {
  const expectedNorm = (expectedOutput ?? '').trim();

  if (lang === 'javascript') {
    const res = await runJsInWorker(code);
    const actual = res.stdout.trim();
    const hasExpect = expectedNorm.length > 0;
    const passedTest = hasExpect ? res.exitCode === 0 && actual === expectedNorm : res.exitCode === 0;
    return {
      ok: res.exitCode === 0,
      stdout: res.stdout,
      stderr: res.stderr,
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      engine: 'Web Worker JS (sandbox)',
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
    const sqlRes = await runSqlTask(code, code);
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
    const passedTest = expectedNorm
      ? table.toLowerCase().includes(expectedNorm.toLowerCase())
      : true;
    return {
      ok: true,
      stdout: table,
      stderr: '',
      exitCode: 0,
      durationMs: dur,
      engine: 'SQLite WASM',
      passedTest,
      testNote: expectedNorm
        ? passedTest
          ? `Результат содержит ожидаемый фрагмент «${expectedNorm}».`
          : `В выводе не найден ожидаемый фрагмент «${expectedNorm}».`
        : `Выполнено успешно (${sqlRes.rows.length} строк).`,
    };
  }

  // Python: пробуем реальный backend /api/project/compile, иначе безопасный локальный предпросмотр
  const t0 = performance.now();
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3500);
    const resp = await fetch('/api/project/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: 'python', files: [{ path: 'main.py', code }] }),
      signal: ctrl.signal,
    });
    window.clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as {
        status: string;
        engine: string;
        durationMs: number;
        stdout: string;
        stderr: string;
      };
      const cleanStdout = data.stdout
        .replace(/^\[OK\].*\n?/, '')
        .replace(/^\s*--- Вывод программы ---\s*\n?/, '')
        .trim();
      const passedTest = expectedNorm
        ? data.status === 'ok' && cleanStdout === expectedNorm
        : data.status === 'ok';
      return {
        ok: data.status !== 'error',
        stdout: cleanStdout || data.stdout,
        stderr: data.stderr,
        exitCode: data.status === 'error' ? 1 : 0,
        durationMs: data.durationMs,
        engine: `Backend (${data.engine})`,
        passedTest,
        testNote: expectedNorm
          ? passedTest
            ? `Вывод Python совпал с ожидаемым («${expectedNorm}»).`
            : `Ожидалось: «${expectedNorm}», получено: «${cleanStdout || 'пусто'}».`
          : data.status === 'ok'
            ? 'Код выполнен без ошибок.'
            : 'Проверьте вывод stderr.',
      };
    }
  } catch {
    // Offline fallback
  }

  const preview = previewPythonPrints(code);
  const actual = preview.stdout.trim();
  const hasExpect = expectedNorm.length > 0;
  const passedTest = hasExpect
    ? preview.exitCode === 0 && (actual === expectedNorm || code.includes(expectedNorm))
    : preview.exitCode === 0;
  return {
    ok: preview.exitCode === 0,
    stdout: preview.stdout || '(локальный предпросмотр print(); для полного CPython запустите backend)',
    stderr: preview.stderr,
    exitCode: preview.exitCode,
    durationMs: Math.round(performance.now() - t0),
    engine: 'local-preview (Python)',
    passedTest,
    testNote: hasExpect
      ? passedTest
        ? `Проверка пройдена («${expectedNorm}»).`
        : `Ожидалось: «${expectedNorm}», получено: «${actual || 'пусто'}».`
      : 'Синтаксис скобок проверен (запустите backend для полного Python).',
  };
}
