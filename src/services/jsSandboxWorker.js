const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const SyncFunction = Function;
function safeFormat(v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'bigint') return v.toString() + 'n';
  if (v === undefined) return 'undefined';
  try {
    const json = nativeJSON(v);
    return json === undefined ? nativeString(v) : json;
  } catch { return nativeString(v); }
}
async function executeJS(payload, ready) {
  const out = makeOutput(outputLimit), err = makeOutput(errorLimit);
  const stdout = () => out.value, stderr = () => err.value;
  let testing = false, startedTests = false, assertions = 0, asynchronousError = '', activeCallbacks = 0;
  let exitCode = 0;
  const testResults = [];
  let inputLines = payload.input === '' || payload.input == null ? [] : payload.input.replace(/\r\n/g, '\n').split('\n');
  const input = (prompt = '') => {
    if (prompt) write(out, [prompt]);
    if (!inputLines.length) throw Error('Нет входных данных. Укажите строки в поле ввода.');
    return inputLines.shift();
  };
  const write = (target, values) => {
    if (testing) return;
    target.add((target.value ? '\n' : '') + values.map(safeFormat).join(' '));
  };
  const localConsole = Object.freeze({
    log: (...args) => write(out, args), info: (...args) => write(out, args),
    warn: (...args) => write(err, args), error: (...args) => write(err, args),
    debug: (...args) => write(out, args)
  });
  const queuedTests = [], pendingTimers = new Set(), timerTypes = new Map();
  function assert(value, detail = 'Условие не выполнено') {
    assertions++;
    if (!value) throw Error(nativeString(detail));
  }
  assert.equal = (actual, expected, detail) => assert(Object.is(actual, expected), detail || 'Ожидалось ' + safeFormat(expected) + ', получено ' + safeFormat(actual));
  assert.deepEqual = (actual, expected, detail) => assert(nativeJSON(actual) === nativeJSON(expected), detail || 'Значения не совпадают.');
  function test(name, fn) {
    if (queuedTests.length >= 100) throw Error('Слишком много тестов (максимум 100).');
    if (typeof fn !== 'function') throw Error('test(name, fn): вторым аргументом должна быть функция.');
    queuedTests.push([nativeString(name), fn]);
  }
  function clearTimer(id) {
    pendingTimers.delete(id);
    const isInterval = timerTypes.get(id);
    timerTypes.delete(id);
    if (isInterval) nativeClearInterval(id); else nativeClearTimeout(id);
  }
  function trackedTimer(interval, fn, delay, ...args) {
    if (typeof fn !== 'function') throw TypeError('Таймер принимает функцию.');
    let id;
    const tick = () => {
      if (!interval) { pendingTimers.delete(id); timerTypes.delete(id); }
      try {
        const ret = fn(...args);
        if (ret && typeof ret.then === 'function') {
          activeCallbacks++;
          Promise.resolve(ret).catch(error => { asynchronousError ||= errorText(error); }).finally(() => activeCallbacks--);
        }
      } catch (error) { asynchronousError ||= errorText(error); }
    };
    id = (interval ? nativeSetInterval : nativeSetTimeout)(tick, delay);
    timerTypes.set(id, interval);
    pendingTimers.add(id);
    return id;
  }
  const settleTimers = async () => {
    // Covers final microtasks and non-awaited callback timers. Active intervals
    // must clear themselves, otherwise the parent enforces the deadline.
    await new Promise(resolve => nativeSetTimeout(resolve, 0));
    while ((pendingTimers.size || activeCallbacks > 0) && !asynchronousError) {
      await new Promise(resolve => nativeSetTimeout(resolve, 4));
    }
    await new Promise(resolve => nativeSetTimeout(resolve, 0));
    if (asynchronousError) throw Error(asynchronousError);
  };
  self.addEventListener('unhandledrejection', event => { asynchronousError ||= errorText(event.reason); event.preventDefault(); });
  self.addEventListener('error', event => { asynchronousError ||= event.message || 'Асинхронная ошибка.'; event.preventDefault(); });
  self.console = localConsole;
  self.setTimeout = (...args) => trackedTimer(false, ...args);
  self.setInterval = (...args) => trackedTimer(true, ...args);
  self.clearTimeout = clearTimer;
  self.clearInterval = clearTimer;
  muteNetwork();
  const beginTests = async () => {
    await settleTimers();
    startedTests = true;
    testing = true;
    assertions = 0;
    // Only the supplied test harness may register grading cases.
    queuedTests.length = 0;
  };
  const runTests = async (named) => {
    for (const [name, fn] of named) test(name, fn);
    for (const [name, fn] of queuedTests) {
      try { await fn(); await settleTimers(); testResults.push({ name, passed: true, detail: 'OK' }); }
      catch (error) { testResults.push({ name, passed: false, detail: errorText(error).slice(0, 1000) }); }
    }
    if (!queuedTests.length) {
      testResults.push({ name: 'Проверки', passed: assertions > 0, detail: assertions > 0 ? 'Все assert-проверки выполнены.' : 'Не выполнено ни одной проверки.' });
    }
  };
  const modules = new Map(payload.files.map(file => [file.path, file.code]));
  const cache = new Map();
  const normalize = path => {
    const parts = [];
    for (const p of path.split('/')) {
      if (p === '.' || !p) continue;
      if (p === '..') { if (!parts.length) throw Error('Импорт за пределами проекта.'); parts.pop(); } else parts.push(p);
    }
    return parts.join('/');
  };
  function locate(from, specifier) {
    if (typeof specifier !== 'string' || !specifier.startsWith('.')) throw Error('Доступны только относительные импорты файлов проекта: ' + nativeString(specifier));
    const base = normalize(from.split('/').slice(0,-1).join('/') + '/' + specifier);
    const candidates = [base, base + '.ts', base + '.js', base.replace(/\.js$/, '.ts'), base + '/index.ts', base + '/index.js'];
    const found = candidates.find(path => modules.has(path));
    if (!found) throw Error('Файл импорта не найден: ' + specifier);
    return found;
  }
  function moduleParams(path, module) {
    return [
      specifier => loadModule(locate(path, specifier)), module, module.exports,
      localConsole, input, input, localConsole.log, assert, test, beginTests, runTests
    ];
  }
  const args = ['require','module','exports','console','input','prompt','print','assert','test',payload.beginName,payload.runName];
  function loadModule(path) {
    if (cache.has(path)) return cache.get(path).exports;
    const module = { exports: {} };
    cache.set(path, module);
    const fn = new SyncFunction(...args, modules.get(path));
    fn(...moduleParams(path, module));
    return module.exports;
  }
  ready();
  try {
    const entry = { exports: {} };
    cache.set(payload.entry, entry);
    const fn = new AsyncFunction(...args, modules.get(payload.entry));
    const ret = await fn(...moduleParams(payload.entry, entry));
    if (ret !== undefined && !startedTests) write(out, [ret]);
    await settleTimers();
    if (payload.hasTests && (!startedTests || !testResults.length)) {
      testResults.push({ name: 'Автотесты', passed: false, detail: 'Автотесты не завершены.' });
    }
    if (out.exceeded || err.exceeded) throw Error('Превышен лимит вывода.');
    if (testResults.some(t => !t.passed)) exitCode = 1;
  } catch(error) {
    exitCode = 1;
    if (startedTests && !testResults.length) testResults.push({ name: 'Автотесты', passed: false, detail: errorText(error).slice(0, 1000) });
    try { err.add((err.value ? '\n' : '') + errorText(error)); } catch {}
  } finally {
    for (const id of timerTypes.keys()) clearTimer(id);
  }
  return { stdout: stdout(), stderr: stderr(), exitCode, testResults };
}
startTask(executeJS);
