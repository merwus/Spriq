import common from './browserWorkerCommon.js?raw';
import sqlWorker from './sqlSandboxWorker.js?raw';
import { MAX_SOURCE_CHARS, runIsolatedWorker } from './browserSandbox';
import { canonicalSqlCaseSeed } from './sqlInterviewFixture';

export interface SqlRunResult {
  ok: boolean;
  error?: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  matchesExpected?: boolean;
  expectedColumns?: string[];
  expectedRows?: Array<Array<string | number | null>>;
  referenceError?: string;
  verificationNote?: string;
  verification?: 'executed' | 'unavailable';
}

const SEED_SQL = `
CREATE TABLE attempts (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  module TEXT NOT NULL,
  score INTEGER NOT NULL
);
INSERT INTO attempts (id, user_id, module, score) VALUES
  (1, 101, 'math', 85), (2, 101, 'sql', 92), (3, 101, 'ege', 74),
  (4, 101, 'math', 90), (5, 102, 'sql', 60), (6, 102, 'math', 82),
  (7, 102, 'ege', 68), (8, 103, 'sql', 95), (9, 103, 'math', 88),
  (10, 103, 'ege', 91), (11, 103, 'sql', 79);
`;

let enginePromise: Promise<{ engineSource: string; wasm: ArrayBuffer }> | null = null;
function getAssets() {
  if (!enginePromise) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    enginePromise = Promise.all([
      import('sql.js/dist/sql-wasm.js?raw'),
      fetch('/sql-wasm.wasm', { credentials: 'omit', signal: controller.signal }).then(res => {
        if (!res.ok) throw Error('SQLite WASM недоступен.');
        return res.arrayBuffer();
      }),
    ]).then(([engine, wasm]) => ({ engineSource: engine.default, wasm }))
      .catch(error => { enginePromise = null; throw error; })
      .finally(() => clearTimeout(timer));
  }
  return enginePromise;
}

export async function runSqlTask(
  userSql: string, expectedSql?: string, ordered = false,
  opts?: { signal?: AbortSignal; timeoutMs?: number; seed?: string },
): Promise<SqlRunResult> {
  const fail = (error:string, verification:'executed'|'unavailable'): SqlRunResult => ({
    ok:false, error, columns:[], rows:[], verification,
    matchesExpected: verification === 'executed' ? false : undefined,
  });
  if (userSql.length > MAX_SOURCE_CHARS || (expectedSql?.length ?? 0) > MAX_SOURCE_CHARS) return fail('Превышен лимит исходного текста SQL.', 'executed');
  if (opts?.signal?.aborted) return fail('Запуск отменён.', 'unavailable');
  const extra=opts?.seed===undefined?'':canonicalSqlCaseSeed(opts.seed);
  if(extra===null)return fail('Дополнительный набор данных некорректен.', 'unavailable');
  let assets;
  try {
    assets = await new Promise<Awaited<ReturnType<typeof getAssets>>>((resolve, reject) => {
      const stop = () => reject(Error('Запуск отменён.'));
      opts?.signal?.addEventListener('abort', stop, { once:true });
      getAssets().then(resolve, reject).finally(() => opts?.signal?.removeEventListener('abort', stop));
      if (opts?.signal?.aborted) stop();
    });
  } catch { return fail(opts?.signal?.aborted ? 'Запуск отменён.' : 'Среда SQLite WASM недоступна.', 'unavailable'); }
  const isolated = await runIsolatedWorker<SqlRunResult>(
    '(()=>{\n' + common + '\n' + sqlWorker + '\n})();',
    { ...assets, seed:SEED_SQL+extra, userSql, expectedSql, ordered },
    { timeoutMs:opts?.timeoutMs ?? 3000, startupTimeoutMs:15_000, signal:opts?.signal },
  );
  if (!isolated.result) return fail(isolated.error || 'Среда SQLite WASM недоступна.', isolated.ready && isolated.status !== 'aborted' && isolated.status !== 'unavailable' ? 'executed' : 'unavailable');
  return { ...isolated.result, verification:'executed' };
}
