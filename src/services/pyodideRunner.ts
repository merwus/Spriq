import manifest from './pyodideAssets.json';
import workerCommon from './browserWorkerCommon.js?raw';
import pythonWorker from './pythonSandboxWorker.js?raw';
import harness from './pythonHarness.py?raw';
import { prepareVirtualFiles, runIsolatedWorker, validateTaskLimits, type VirtualFile } from './browserSandbox';
import { abortable } from './runtimeDeadline';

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

/** The fixed public release is shared with the explicit offline-mirror installer.
 * Native SRI protects each network response. A cached buffer is independently
 * hashed again before reuse. Only release bytes enter the isolated worker.
 */
export const PYODIDE_INDEX_URL = manifest.cdn;
export const PYODIDE_LOCAL_PATH = manifest.localPath;
export const PYODIDE_CACHE_NAME = 'spriq-pyodide-' + manifest.version;
const ASSETS = manifest.assets;
type ReleaseAsset = (typeof ASSETS)[number];
let assetsPromise: Promise<Record<string, ArrayBuffer>> | null = null;
let loadStatus: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
export function getPyodideStatus() { return loadStatus; }

function integrityFor(hash: string) {
  return 'sha256-' + btoa(hash.match(/../g)!.map(byte => String.fromCharCode(parseInt(byte, 16))).join(''));
}

async function verifiedBytes(bytes: ArrayBuffer, asset: ReleaseAsset) {
  if (bytes.byteLength !== asset.size) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, value => value.toString(16).padStart(2, '0')).join('') === asset.sha256;
}

const CACHE_TIMEOUT_MS=2000;
const cacheSignal=(signal:AbortSignal)=>AbortSignal.any([signal,AbortSignal.timeout(CACHE_TIMEOUT_MS)]);
async function lazyCache(signal:AbortSignal): Promise<Cache | null> {
  try {
    // CacheStorage and SubtleCrypto may be unavailable in non-secure or
    // restricted contexts. Native fetch SRI remains mandatory in that case.
    if (!globalThis.crypto?.subtle || !globalThis.caches) return null;
    return await abortable(caches.open(PYODIDE_CACHE_NAME),cacheSignal(signal));
  } catch { return null; }
}

async function readVerifiedCache(cache: Cache | null, key: string, asset: ReleaseAsset, signal:AbortSignal) {
  if (cache) {
    try {
      const bounded=cacheSignal(signal);
      const response = await abortable(cache.match(key),bounded);
      if (response) {
        const bytes = await abortable(response.arrayBuffer(),bounded);
        if (await abortable(verifiedBytes(bytes, asset),bounded)) return bytes;
        await abortable(cache.delete(key),bounded);
      }
    } catch { /* Corrupt/blocked cache is a miss, never an execution input. */ }
  }
  return null;
}

async function fromNetwork(url: string, asset: ReleaseAsset, signal: AbortSignal, local: boolean) {
  const res = await fetch(url, {
    signal, credentials: 'omit', mode: local ? 'same-origin' : 'cors', redirect: 'error',
    integrity: integrityFor(asset.sha256), referrerPolicy: 'no-referrer', cache: 'no-store',
  });
  if (!res.ok) throw Error('Не удалось загрузить ' + asset.name);
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength !== asset.size) throw Error('Неверный размер ресурса ' + asset.name);
  // SRI checks every fetch. Re-hash when possible as defense in depth before
  // writing any response into persistent storage.
  if (globalThis.crypto?.subtle && !(await verifiedBytes(bytes, asset))) {
    throw Error('Неверная контрольная сумма ресурса ' + asset.name);
  }
  return bytes;
}

async function fetchAsset(cache: Cache | null, asset: ReleaseAsset, signal: AbortSignal) {
  const key = new URL(PYODIDE_LOCAL_PATH + asset.name, location.href).href;
  const cached = await readVerifiedCache(cache, key, asset,signal);
  if (cached) return [asset.name, cached] as const;
  if (signal.aborted) throw Error('Загрузка отменена.');
  let bytes: ArrayBuffer;
  try {
    // Same-origin mirror first, with a shorter local limit so an absent or
    // unreachable mirror cannot consume the entire public-CDN fallback time.
    bytes = await fromNetwork(PYODIDE_LOCAL_PATH + asset.name, asset, AbortSignal.any([signal, AbortSignal.timeout(15_000)]), true);
  } catch (error) {
    if (signal.aborted) throw error;
    bytes = await fromNetwork(PYODIDE_INDEX_URL + asset.name, asset, signal, false);
  }
  if (cache && !signal.aborted) {
    try {
      await abortable(cache.put(key, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })),cacheSignal(signal));
    } catch { /* Storage quota/private mode must not stop Python execution. */ }
  }
  return [asset.name, bytes] as const;
}

function getAssets() {
  if (assetsPromise) return assetsPromise;
  loadStatus = 'loading';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  const loading=lazyCache(controller.signal).then(cache =>
    Promise.all(ASSETS.map(asset => fetchAsset(cache, asset, controller.signal))),
  ).then(pairs => Object.fromEntries(pairs));
  // Aborting fetch alone does not stop CacheStorage, response decoding or
  // crypto. A stuck operation must release the shared promise and permit retry.
  assetsPromise = abortable(loading,controller.signal).catch(error => {
    assetsPromise = null;
    loadStatus = 'failed';
    controller.abort();
    throw error;
  }).finally(() => clearTimeout(timer));
  return assetsPromise;
}

async function assetsForRun(signal?: AbortSignal) {
  if (signal?.aborted) throw Error('Запуск отменён.');
  return abortable(getAssets(),signal);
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
    return result(false, '', opts?.signal?.aborted ? 'Запуск отменён.' : 'Среда Python недоступна: не удалось загрузить проверенные ресурсы Pyodide 0.27.3. Повторите после восстановления сети. Администратор может установить локальную копию среды.', 1);
  }
  const isolated = await runIsolatedWorker<Omit<PyodideRunResult,'ok'|'available'|'durationMs'|'engine'>>(
    '(()=>{\n' + workerCommon + '\n' + pythonWorker + '\n})();',
    { ...project, assets, indexURL: PYODIDE_INDEX_URL, harness, testCode: opts?.testCode, input: opts?.input },
    { timeoutMs: opts?.timeoutMs ?? 5000, startupTimeoutMs: 30_000, signal: opts?.signal, onReady: () => { loadStatus = 'ready'; } },
  );
  if (!isolated.ready && isolated.status !== 'aborted') loadStatus = 'failed';
  if (!isolated.result) {
    return result(isolated.ready&&isolated.status!=='aborted'&&isolated.status!=='unavailable', '', isolated.error || 'Среда Python недоступна.', 1);
  }
  const py = isolated.result;
  return result(true, String(py.stdout ?? '').slice(0, 16000), String(py.stderr ?? '').slice(0, 8000), py.exitCode === 0 ? 0 : 1, py.testResults);
}
