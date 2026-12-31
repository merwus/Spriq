import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';

export interface SqlRunResult {
  ok: boolean;
  error?: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  matchesExpected?: boolean;
  expectedColumns?: string[];
  expectedRows?: Array<Array<string | number | null>>;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSqlEngine(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
    });
  }
  return sqlPromise;
}

const SEED_SQL = `
CREATE TABLE attempts (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  module TEXT NOT NULL,
  score INTEGER NOT NULL
);

INSERT INTO attempts (id, user_id, module, score) VALUES
  (1, 101, 'math', 85),
  (2, 101, 'sql', 92),
  (3, 101, 'ege', 74),
  (4, 101, 'math', 90),
  (5, 102, 'sql', 60),
  (6, 102, 'math', 82),
  (7, 102, 'ege', 68),
  (8, 103, 'sql', 95),
  (9, 103, 'math', 88),
  (10, 103, 'ege', 91),
  (11, 103, 'sql', 79);
`;

function normalizeResult(res: ReturnType<Database['exec']>) {
  if (!res.length) return { columns: [] as string[], rows: [] as Array<Array<string | number | null>> };
  const last = res[res.length - 1];
  const rows = last.values.map((r) =>
    r.map((val) => {
      if (val === null || val === undefined) return null;
      if (typeof val === 'number' || typeof val === 'string') return val;
      return String(val);
    }),
  );
  return { columns: last.columns, rows };
}

function sameRows(
  a: Array<Array<string | number | null>>,
  b: Array<Array<string | number | null>>,
): boolean {
  if (a.length !== b.length) return false;
  const sortKey = (row: Array<string | number | null>) => JSON.stringify(row);
  const sa = [...a].map(sortKey).sort();
  const sb = [...b].map(sortKey).sort();
  return sa.every((val, idx) => val === sb[idx]);
}

export async function runSqlTask(userSql: string, expectedSql?: string, ordered = false): Promise<SqlRunResult> {
  const SQL = await getSqlEngine();
  const db = new SQL.Database();
  try {
    db.run(SEED_SQL);

    const userRes = normalizeResult(db.exec(userSql));
    if (expectedSql === undefined) return { ok: true, ...userRes };
    // Execute the reference against its own fixture, never against a database modified by the learner.
    const reference = new SQL.Database();
    let expected: ReturnType<typeof normalizeResult>;
    try {
      reference.run(SEED_SQL);
      expected = normalizeResult(reference.exec(expectedSql));
    } finally { reference.close(); }
    const matchesExpected = userRes.columns.length === expected.columns.length
      && (ordered ? JSON.stringify(userRes.rows) === JSON.stringify(expected.rows) : sameRows(userRes.rows, expected.rows));

    return {
      ok: true,
      columns: userRes.columns,
      rows: userRes.rows,
      matchesExpected,
      expectedColumns: expected.columns,
      expectedRows: expected.rows,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Ошибка выполнения SQL',
      columns: [],
      rows: [],
      matchesExpected: false,
    };
  } finally {
    db.close();
  }
}
