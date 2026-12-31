async function executeSQL(payload, ready) {
  const initSqlJs = new Function(payload.engineSource + '\nreturn initSqlJs;')();
  const SQL = await initSqlJs({ wasmBinary: payload.wasm });
  muteNetwork();
  ready();
  function evaluate(sql) {
    const db = new SQL.Database();
    let result = { columns: [], rows: [], keys: [] }, budget = 0;
    try {
      db.run(payload.seed);
      for (const stmt of db.iterateStatements(sql)) {
        const columns = stmt.getColumnNames();
        budget += columns.reduce((size, name) => size + name.length * 2 + 6, 0);
        if (budget > 16000) throw Error('Превышен лимит результата SQL (16 000 символов).');
        const rows = [], keys = [];
        while (stmt.step()) {
          if (!columns.length) continue;
          if (rows.length >= 1000) throw Error('Превышен лимит результата SQL (1000 строк). Уточните запрос или используйте LIMIT.');
          const values = stmt.get(null, { useBigInt: true }), displayed = [], typed = [];
          for (const val of values) {
            if (val instanceof Uint8Array) {
              if (val.length > 2000) throw Error('Слишком большое значение BLOB.');
              const hex = Array.from(val, byte => byte.toString(16).padStart(2, '0')).join('');
              displayed.push("X'" + hex + "'");
              typed.push(['blob', hex]);
            } else if (val === null) {
              displayed.push(null); typed.push(['null']);
            } else if (typeof val === 'bigint') {
              const exact = val.toString();
              displayed.push(val >= BigInt(Number.MIN_SAFE_INTEGER) && val <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(val) : exact);
              typed.push(['integer', exact]);
            } else if (typeof val === 'number') {
              displayed.push(Number.isFinite(val) ? val : nativeString(val));
              typed.push(['real', nativeString(val)]);
            } else {
              displayed.push(val); typed.push(['text', val]);
            }
          }
          budget += displayed.reduce((size, value) => size + nativeString(value).length + 3, 0);
          if (budget > 16000) throw Error('Превышен лимит результата SQL (16 000 символов).');
          rows.push(displayed); keys.push(nativeJSON(typed));
        }
        // Keep the last actual result set, as SQLite's former exec display did.
        if (columns.length) result = { columns, rows, keys };
      }
      return result;
    } finally { db.close(); }
  }
  let actual;
  try { actual = evaluate(payload.userSql); }
  catch (error) { return { ok:false, error:errorText(error), columns:[], rows:[], matchesExpected:false }; }
  if (payload.expectedSql === undefined) return { ok:true, columns:actual.columns, rows:actual.rows };
  let expected;
  try { expected = evaluate(payload.expectedSql); }
  catch (error) { return { ok:true, columns:actual.columns, rows:actual.rows, referenceError:errorText(error), verificationNote:'Эталонный запрос не выполнен.' }; }
  if (!actual.columns.length || !expected.columns.length) {
    return {
      ok:true, columns:actual.columns, rows:actual.rows,
      expectedColumns:expected.columns, expectedRows:expected.rows,
      verificationNote:'Запрос не вернул набор строк. Изменения схемы/данных требуют отдельной проверки.',
      matchesExpected: actual.columns.length !== expected.columns.length ? false : undefined
    };
  }
  const ak = payload.ordered ? actual.keys : actual.keys.slice().sort();
  const ek = payload.ordered ? expected.keys : expected.keys.slice().sort();
  return {
    ok:true, columns:actual.columns, rows:actual.rows,
    expectedColumns:expected.columns, expectedRows:expected.rows,
    matchesExpected:actual.columns.length===expected.columns.length && ak.length===ek.length && ak.every((key,i)=>key===ek[i])
  };
}
startTask(executeSQL);
