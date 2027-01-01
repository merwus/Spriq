import common from './browserWorkerCommon.js?raw';
import jsWorker from './jsSandboxWorker.js?raw';
import { runIsolatedWorker, prepareVirtualFiles, validateTaskLimits, type VirtualFile } from './browserSandbox';
import { runPythonInPyodide } from './pyodideRunner';
import { runSqlTask } from './sqlRunner';
import { normalizeSqlCases, type SqlSandboxCase } from './sqlInterviewFixture';
import { compileTypeScriptWorkspace } from './tsTranspiler';

export type SandboxLang = 'javascript' | 'typescript' | 'python' | 'sql';

export interface SandboxTestCase { name: string; passed: boolean; detail: string }
export interface SandboxRunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: 0 | 1;
  durationMs: number;
  engine: string;
  verification?: 'executed' | 'unavailable';
  passedTest?: boolean;
  testNote?: string;
  testResults?: SandboxTestCase[];
  sqlTable?: { columns: string[]; rows: Array<Array<string | number | null>> };
}
export interface SandboxRunOptions {
  testCode?: string;
  sqlSolution?: string;
  /** Optional bounded, authored replacements for the default attempts data. */
  sqlCases?: SqlSandboxCase[];
  files?: VirtualFile[];
  entryPath?: string;
  input?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Separate stdin/stdout fixtures evaluate each input in a fresh sandbox. */
  inputCases?: Array<{ name: string; input: string; expectedOutput: string }>;
}
interface WorkerResult {
  stdout: string; stderr: string; exitCode: 0 | 1; testResults?: SandboxTestCase[];
}

const norm = (value: string) => value.replace(/\r\n/g, '\n').trim();
const preview = (value: string) => norm(value).slice(0, 300) || '(пусто)';

function outputNote(expected: string, actual: string, passed: boolean) {
  return passed ? 'Вывод совпал с ожидаемым: «' + preview(expected) + '».' :
    'Ожидалось: «' + preview(expected) + '», получено: «' + preview(actual) + '».';
}
function evaluateExecution(res: SandboxRunResult, expectedOutput: string | undefined, testCode?: string) {
  const hasOutput = expectedOutput !== undefined;
  const hasTests = Boolean(testCode?.trim());
  if (res.verification === 'unavailable') {
    return { ...res, passedTest: undefined, testNote: 'Среда недоступна. Решение не зачтено.' };
  }
  const testsMatch = !hasTests || Boolean(res.testResults?.length && res.testResults.every(t => t.passed));
  const outputMatch = !hasOutput || norm(res.stdout) === norm(expectedOutput!);
  const passedTest = hasOutput || hasTests ? res.ok && testsMatch && outputMatch : undefined;
  return {
    ...res, passedTest,
    testNote: !res.ok ? (hasTests && !testsMatch ? 'Не все автотесты пройдены.' : 'Выполнение завершилось с ошибкой.')
      : !testsMatch ? 'Автотесты не выполнены.'
      : hasOutput ? outputNote(expectedOutput!, res.stdout, outputMatch)
      : hasTests ? 'Все автотесты пройдены.'
      : 'Код выполнен. Критерии проверки не заданы — результат не оценён.',
  };
}
function formatSqlTable(columns: string[], rows: Array<Array<string | number | null>>) {
  if (!columns.length) return '(запрос выполнен, набор строк отсутствует)';
  return [columns.join(' | '), columns.map(c => '-'.repeat(Math.max(3, c.length))).join('-+-'),
    ...rows.map(row => row.map(v => v === null ? 'NULL' : String(v)).join(' | '))].join('\n');
}

function declaredTestNames(source: string) {
  const names = new Set<string>();
  for (const match of source.matchAll(/\b(?:function\s+|(?:const|let|var)\s+)(test_[A-Za-z_$][\w$]*)\b/g)) names.add(match[1]);
  return [...names].slice(0, 100);
}

async function runSingle(lang: SandboxLang, code: string, expectedOutput?: string, opts?: SandboxRunOptions, alternateSeed?:string): Promise<SandboxRunResult> {
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const fail = (engine: string, stderr: string, verification: 'executed'|'unavailable'): SandboxRunResult =>
    evaluateExecution({ ok:false, stdout:'', stderr:stderr.slice(0,8000), exitCode:1, durationMs:elapsed(), engine, verification }, expectedOutput, opts?.testCode);
  if (opts?.signal?.aborted) return fail('Среда выполнения', 'Запуск отменён.', 'unavailable');

  if (lang === 'javascript' || lang === 'typescript') {
    const engine = lang === 'typescript' ? 'TypeScript 5.9 → JS (изолированный Worker)' : 'JavaScript (изолированный Worker)';
    try {
      validateTaskLimits(opts?.testCode, opts?.input);
      const project = prepareVirtualFiles(code, lang === 'typescript' ? 'main.ts' : 'main.js', opts?.files, opts?.entryPath);
      const hasTests = Boolean(opts?.testCode?.trim());
      // Random harness identifiers prevent collisions with normal learner variables.
      const suffix = Math.random().toString(36).slice(2);
      const beginName = '__spriq_begin_' + suffix, runName = '__spriq_run_' + suffix;
      let files = project.files.map(file => {
        if (file.path !== project.entry || !hasTests) return file;
        const names = declaredTestNames(opts!.testCode!);
        const refs = names.map(name => '[ ' + JSON.stringify(name) + ', typeof ' + name + ' === "function" ? ' + name + ' : undefined ]').join(',');
        return { ...file, code: file.code + '\n; await ' + beginName + '();\n' + opts!.testCode! +
          '\n; await ' + runName + '([' + refs + '].filter(([,fn])=>typeof fn==="function"));\n' };
      });
      // TS uses a genuine compiler and checks user source. JS project imports
      // use the compiler's JS-to-CJS emit; simple JS is executed unchanged.
      const useCompiler = lang === 'typescript' || files.length > 1 || files.some(f => /^\s*(?:import\s+(?!\()|export\s+)/m.test(f.code));
      if (useCompiler) {
        const compiled = await compileTypeScriptWorkspace(project.files, files, lang === 'typescript', opts?.signal);
        if (compiled.diagnostics) return fail(engine, compiled.diagnostics, compiled.unavailable ? 'unavailable' : 'executed');
        files = compiled.files;
      }
      const isolated = await runIsolatedWorker<WorkerResult>(
        '(()=>{\n' + common + '\n' + jsWorker + '\n})();',
        { files, entry:project.entry, input:opts?.input, hasTests, beginName, runName },
        { timeoutMs:opts?.timeoutMs ?? 2500, signal:opts?.signal },
      );
      if (!isolated.result) return fail(engine, isolated.error || 'Среда выполнения недоступна.', isolated.ready ? 'executed' : 'unavailable');
      const res = isolated.result;
      const exitCode = res.exitCode === 0 ? 0 : 1;
      return evaluateExecution({
        ok:exitCode === 0, stdout:String(res.stdout ?? '').slice(0,16000), stderr:String(res.stderr ?? '').slice(0,8000),
        exitCode, durationMs:elapsed(), engine, verification:'executed', testResults:res.testResults,
      }, expectedOutput, opts?.testCode);
    } catch (error) {
      return fail(engine, error instanceof Error ? error.message : String(error), 'executed');
    }
  }

  if (lang === 'sql') {
    const engine = 'SQLite WASM (изолированный Worker)';
    const res = await runSqlTask(code, opts?.sqlSolution, opts?.sqlSolution !== undefined, { signal:opts?.signal, timeoutMs:opts?.timeoutMs, seed:alternateSeed });
    if (!res.ok) return fail(engine, res.error ?? 'Ошибка SQL', res.verification ?? 'executed');
    const stdout = formatSqlTable(res.columns, res.rows);
    const rowsText = res.rows.map(row => row.map(v => v === null ? 'NULL' : String(v)).join(' | ')).join('\n');
    const hasReference = opts?.sqlSolution !== undefined;
    const passedTest = hasReference ? res.matchesExpected :
      expectedOutput !== undefined ? res.columns.length > 0 && (norm(stdout) === norm(expectedOutput) || norm(rowsText) === norm(expectedOutput)) : undefined;
    return {
      ok:true, stdout, stderr:res.referenceError ?? '', exitCode:0, durationMs:elapsed(), engine, verification:res.verification,
      sqlTable:{ columns:res.columns, rows:res.rows }, passedTest,
      testNote:res.verificationNote ?? (passedTest === undefined ? 'Запрос выполнен без оценки (' + res.rows.length + ' строк).'
        : passedTest ? 'Значения и порядок строк совпали с ожидаемым результатом.'
        : 'Результат отличается от ожидаемого. Проверьте столбцы, значения и порядок строк.'),
    };
  }

  const py = await runPythonInPyodide(code, {
    files:opts?.files, entryPath:opts?.entryPath, testCode:opts?.testCode,
    input:opts?.input, timeoutMs:opts?.timeoutMs, signal:opts?.signal,
  });
  return evaluateExecution({
    ok:py.ok, stdout:py.stdout, stderr:py.stderr, exitCode:py.exitCode, durationMs:elapsed(),
    engine:py.available ? 'Pyodide WASM (изолированный CPython)' : 'Pyodide недоступен',
    verification:py.available ? 'executed' : 'unavailable', testResults:py.testResults,
  }, expectedOutput, opts?.testCode);
}

async function runSqlCases(lang:SandboxLang,code:string,expectedOutput:string|undefined,opts:SandboxRunOptions):Promise<SandboxRunResult> {
  const cases=normalizeSqlCases(opts.sqlCases), start=performance.now();
  const elapsed=()=>Math.round(performance.now()-start);
  const pending=(note:string):SandboxRunResult=>({ok:false,exitCode:1,durationMs:elapsed(),engine:'SQLite WASM (наборы данных)',stdout:'',stderr:'',verification:'unavailable',testNote:note});
  if(lang!=='sql'||!opts.sqlSolution?.trim()||!cases||opts.inputCases?.length)return pending('Набор проверок SQL настроен некорректно. Оценка не ставится.');
  const testResults:SandboxTestCase[]=[];
  let first:SandboxRunResult|undefined, allExecuted=true;
  const datasets=[{name:'Основной набор',seed:undefined},...cases];
  for(const dataset of datasets){
    if(opts.signal?.aborted)return {...pending('Проверка отменена.'), testResults};
    // New worker and independent databases for both submitted and reference
    // queries on every dataset. Only the default dataset drives visible output.
    const res=await runSingle('sql',code,expectedOutput,{...opts,sqlCases:undefined},dataset.seed);
    first??=res;
    if(opts.signal?.aborted||res.verification!=='executed'||res.passedTest===undefined) {
      return {...first,ok:false,exitCode:1,verification:'unavailable',passedTest:undefined,
        testResults,durationMs:elapsed(),testNote:opts.signal?.aborted?'Проверка отменена.':'Набор «'+dataset.name+'» не удалось проверить. Оценка не ставится.',stderr:''};
    }
    const passed=res.ok&&res.exitCode===0&&res.passedTest===true;
    testResults.push({name:dataset.name,passed,detail:res.stderr||res.testNote||'Результат не совпал.'});
    allExecuted&&=res.ok&&res.exitCode===0;
  }
  const passedTest=testResults.every(t=>t.passed);
  return {...first!,ok:allExecuted,exitCode:allExecuted?0:1,passedTest,testResults,durationMs:elapsed(),
    testNote:passedTest?'Все наборы данных пройдены: '+testResults.length+'.':'Пройдено наборов: '+testResults.filter(t=>t.passed).length+' из '+testResults.length+'.'};
}
export async function runSandboxCode(lang: SandboxLang, code: string, expectedOutput?: string, opts?: SandboxRunOptions): Promise<SandboxRunResult> {
  if (opts?.sqlCases!==undefined) return runSqlCases(lang,code,expectedOutput,opts);
  if (!opts?.inputCases?.length) return runSingle(lang, code, expectedOutput, opts);
  if (opts.inputCases.length > 10 || lang === 'sql') {
    return { ok:false, exitCode:1, durationMs:0, engine:'Набор проверок', verification:'unavailable', stdout:'', stderr:'Поддерживается до 10 stdin/stdout-проверок для JS, TS и Python.' };
  }
  const start = performance.now(), testResults: SandboxTestCase[] = [];
  let last: SandboxRunResult | undefined;
  for (const test of opts.inputCases) {
    last = await runSingle(lang, code, test.expectedOutput, { ...opts, input:test.input, inputCases:undefined });
    testResults.push({ name:test.name, passed:last.passedTest === true, detail:last.stderr || last.testNote || 'Результат не оценён.' });
    if (last.verification === 'unavailable' || opts.signal?.aborted) {
      return { ...last, passedTest:undefined, testResults, durationMs:Math.round(performance.now()-start) };
    }
  }
  const passedTest = testResults.every(test => test.passed);
  return { ...last!, ok:last!.ok && passedTest, exitCode:passedTest ? 0 : 1, passedTest, testResults, durationMs:Math.round(performance.now()-start),
    testNote:passedTest ? 'Все входные наборы пройдены.' : 'Не все входные наборы пройдены.' };
}
