import workerCommon from './browserWorkerCommon.js?raw';
import pythonWorker from './pythonSandboxWorker.js?raw';
import harness from './pythonHarness.py?raw';
import { prepareVirtualFiles, runIsolatedWorker, validateTaskLimits, type VirtualFile } from './browserSandbox';

export type PyodideProjectFile = VirtualFile;
export interface PyodideRunResult {
  available: boolean;
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: 0 | 1;
  durationMs: number;
  engine: 'pyodide-wasm' | 'pyodide-unavailable';
  testResults?: Array<{ name: string; passed: boolean; detail: string }>;
}

/** Only these immutable release files may be fetched. SHA-256 integrity
 * values were verified against the official versioned release on 2026-12-31.
 * Native browser SRI rejects unexpected bytes before transfer to the worker.
 * No general-purpose proxy or network permission is given to learner code.
 */
export const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.3/full/';
const ASSETS = [
  ['pyodide.js', 14810, '2068fc5f28b13fc31193b0075d55a1000312c47897f7efb0051d028496f4a731'],
  ['pyodide.asm.js', 1253506, '0ea527c5d589df084d79f306ddc9f99f1f67bb7d6529008c10d1a324a1a6dc22'],
  ['pyodide.asm.wasm', 10103006, 'abf462b9236af720a276be5a9db980aa31871972a323525abd33c1978cf844ce'],
  ['python_stdlib.zip', 2358654, 'cad21b7df47ac3d6efe8d97f0654feec8a51b089046100e9d21fba5954700a21'],
  ['pyodide-lock.json', 108706, 'bb75898cd30da9530e25a9cb7336755db7c3cc85ddd0e3da20ae794a589b3972'],
] as const;
let assetsPromise: Promise<Record<string, ArrayBuffer>> | null = null;
let loadStatus: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
export function getPyodideStatus() { return loadStatus; }

function getAssets() {
  if (assetsPromise) return assetsPromise;
  loadStatus = 'loading';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  assetsPromise = Promise.all(ASSETS.map(async ([name, size, hash]) => {
    const integrity = 'sha256-' + btoa(hash.match(/../g)!.map(byte => String.fromCharCode(parseInt(byte, 16))).join(''));
    const res = await fetch(PYODIDE_INDEX_URL + name, {
      signal: controller.signal, credentials: 'omit', mode: 'cors', redirect: 'error', integrity,
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) throw Error('Не удалось загрузить ' + name);
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength !== size) throw Error('Неверный размер ресурса ' + name);
    return [name, bytes] as const;
  })).then(pairs => Object.fromEntries(pairs)).catch(error => {
    assetsPromise = null;
    loadStatus = 'failed';
    controller.abort();
    throw error;
  }).finally(() => clearTimeout(timer));
  return assetsPromise;
}

async function assetsForRun(signal?: AbortSignal) {
  if (signal?.aborted) throw Error('Запуск отменён.');
  if (!signal) return getAssets();
  return new Promise<Record<string, ArrayBuffer>>((resolve, reject) => {
    const stop = () => reject(Error('Запуск отменён.'));
    signal.addEventListener('abort', stop, { once: true });
    getAssets().then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
    if (signal.aborted) stop();
  });
}

export async function runPythonInPyodide(
  code: string,
  opts?: { files?: PyodideProjectFile[]; entryPath?: string; testCode?: string; input?: string; timeoutMs?: number; signal?: AbortSignal },
): Promise<PyodideRunResult> {
  const start = performance.now();
  const result = (available: boolean, stdout: string, stderr: string, exitCode: 0 | 1, testResults?: PyodideRunResult['testResults']): PyodideRunResult => ({
    available, ok: exitCode === 0, stdout, stderr, exitCode,
    durationMs: Math.round(performance.now() - start),
    engine: available ? 'pyodide-wasm' : 'pyodide-unavailable', testResults,
  });
  let project: ReturnType<typeof prepareVirtualFiles>;
  try {
    validateTaskLimits(opts?.testCode, opts?.input);
    project = prepareVirtualFiles(code, 'main.py', opts?.files, opts?.entryPath);
  } catch (error) { return result(true, '', String(error), 1); }
  let assets: Record<string, ArrayBuffer>;
  try { assets = await assetsForRun(opts?.signal); }
  catch {
    return result(false, '', opts?.signal?.aborted ? 'Запуск отменён.' : 'Среда Python недоступна: не удалось загрузить проверенные ресурсы Pyodide 0.27.3. Повторите после восстановления сети.', 1);
  }
  const isolated = await runIsolatedWorker<Omit<PyodideRunResult,'ok'|'available'|'durationMs'|'engine'>>(
    '(()=>{\n' + workerCommon + '\n' + pythonWorker + '\n})();',
    { ...project, assets, indexURL: PYODIDE_INDEX_URL, harness, testCode: opts?.testCode, input: opts?.input },
    { timeoutMs: opts?.timeoutMs ?? 5000, startupTimeoutMs: 30_000, signal: opts?.signal, onReady: () => { loadStatus = 'ready'; } },
  );
  if (!isolated.ready && isolated.status !== 'aborted') loadStatus = 'failed';
  if (!isolated.result) {
    return result(isolated.ready, '', isolated.error || 'Среда Python недоступна.', 1);
  }
  const py = isolated.result;
  return result(true, String(py.stdout ?? '').slice(0, 16000), String(py.stderr ?? '').slice(0, 8000), py.exitCode === 0 ? 0 : 1, py.testResults);
}
