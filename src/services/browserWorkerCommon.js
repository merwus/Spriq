// Trusted bootstrap helpers. The whole worker program is wrapped in a closure.
const nativeSetTimeout = self.setTimeout.bind(self);
const nativeClearTimeout = self.clearTimeout.bind(self);
const nativeSetInterval = self.setInterval.bind(self);
const nativeClearInterval = self.clearInterval.bind(self);
const nativeImportScripts = self.importScripts?.bind(self);
const nativeJSON = JSON.stringify.bind(JSON);
const nativeString = String;
const outputLimit = 16000, errorLimit = 8000;
function errorText(error) {
  try { return nativeString(error?.stack || error?.message || error).slice(0, errorLimit); }
  catch { return 'Ошибка выполнения.'; }
}
function muteNetwork() {
  // Defense-in-depth: the actual cross-origin/network boundary is the iframe CSP.
  const deny = () => { throw Error('Сеть недоступна в учебной песочнице.'); };
  for (const name of ['fetch','XMLHttpRequest','WebSocket','WebTransport','EventSource','importScripts','Worker','SharedWorker']) {
    try { Object.defineProperty(self, name, { value: deny, writable: false, configurable: false }); }
    catch { /* CSP remains enforced */ }
  }
  // The host never listens to the public worker channel.
  try { Object.defineProperty(self, 'postMessage', { value: () => undefined, writable: false, configurable: false }); } catch {}
}
function makeOutput(limit) {
  let value = '', exceeded = false;
  return {
    add(chunk) {
      chunk = nativeString(chunk);
      if (chunk.length > limit - value.length) {
        value += chunk.slice(0, Math.max(0, limit - value.length));
        exceeded = true;
        throw Error('Превышен лимит вывода (' + limit + ' символов).');
      }
      value += chunk;
    },
    get value() { return value; },
    get exceeded() { return exceeded; }
  };
}
function startTask(task) {
  self.addEventListener('message', async ev => {
    if (ev.ports.length !== 1) return;
    const port = ev.ports[0], send = port.postMessage.bind(port);
    const ready = () => send({ type: 'ready' });
    try {
      const result = await task(ev.data, ready);
      send({ type: 'result', result });
    } catch (error) {
      send({ type: 'failure', error: errorText(error) });
    } finally { port.close(); }
  }, { once: true });
}
