/**
 * The trusted host creates a new opaque-origin frame for every task. Only the
 * frame's bootstrap creates a Blob worker; learner code is never in HTML.
 * Blob worker inherits this CSP, including connect-src 'none'. A private
 * MessagePort carries results; Worker.postMessage from learner code is ignored.
 */
export interface IsolatedOutcome<T> {
  ready: boolean;
  status: 'result' | 'unavailable' | 'timeout' | 'aborted';
  result?: T;
  error?: string;
}

export const MAX_SOURCE_CHARS = 256_000;
export const MAX_OUTPUT_CHARS = 16_000;
export const MAX_ERROR_CHARS = 8_000;
export const MAX_FILES = 80;
export const MAX_INPUT_CHARS = 32_000;

const FRAME_DOCUMENT = '<!doctype html><meta charset="utf-8">' +
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\' blob:; worker-src blob:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'">' +
  '<script>(' + function () {
    let used = false;
    window.addEventListener('message', (ev: MessageEvent) => {
      if (used || ev.source !== window.parent || ev.data?.type !== 'spriq-isolated-run' || ev.ports.length !== 1) return;
      used = true;
      const upstream = ev.ports[0];
      let worker: Worker | undefined;
      let url: string | undefined;
      let internal: MessagePort | undefined;
      const finish = () => {
        worker?.terminate();
        if (url) URL.revokeObjectURL(url);
        internal?.close();
      };
      upstream.onmessage = event => {
        if (event.data?.type === 'stop') finish();
      };
      try {
        const channel = new MessageChannel();
        internal = channel.port1;
        url = URL.createObjectURL(new Blob([ev.data.workerSource], { type: 'application/javascript' }));
        worker = new Worker(url);
        worker.onerror = event => {
          upstream.postMessage({ type: 'failure', error: event.message || 'Ошибка изолированной среды.' });
          finish();
        };
        // Do not install worker.onmessage. Student postMessage cannot supply a result.
        internal.onmessage = event => {
          upstream.postMessage(event.data);
          if (event.data?.type === 'result' || event.data?.type === 'failure') finish();
        };
        worker.postMessage(ev.data.payload, [channel.port2]);
      } catch (error) {
        upstream.postMessage({ type: 'failure', error: String(error) });
        finish();
      }
    });
  }.toString() + ')()</script>';

export function runIsolatedWorker<T>(
  workerSource: string,
  payload: unknown,
  opts: { timeoutMs?: number; startupTimeoutMs?: number; signal?: AbortSignal; onReady?: () => void } = {},
): Promise<IsolatedOutcome<T>> {
  if (typeof document === 'undefined' || typeof Worker === 'undefined') {
    return Promise.resolve({ ready: false, status: 'unavailable', error: 'Изолированная среда браузера недоступна.' });
  }
  if (opts.signal?.aborted) return Promise.resolve({ status: 'aborted', ready: false, error: 'Запуск отменён.' });
  return new Promise(resolve => {
    let finished = false;
    let ready = false;
    const timeoutMs = Math.max(50, Math.min(20_000, opts.timeoutMs ?? 2500));
    const startupMs = Math.max(50, Math.min(90_000, opts.startupTimeoutMs ?? 5000));
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('title', 'Изолированная среда выполнения учебного кода');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;visibility:hidden;pointer-events:none;border:0';
    const channel = new MessageChannel();
    let timer = window.setTimeout(() => complete('unavailable', 'Не удалось запустить изолированную среду.'), startupMs);
    function complete(status: IsolatedOutcome<T>['status'], error?: string, result?: T) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', abort);
      // A best-effort explicit terminate plus removal of the worker-owning frame.
      try { channel.port1.postMessage({ type: 'stop' }); } catch { /* detached */ }
      channel.port1.close();
      frame.remove();
      resolve({ status, ready, error, result });
    }
    const abort = () => complete('aborted', 'Запуск отменён.');
    opts.signal?.addEventListener('abort', abort, { once: true });
    channel.port1.onmessage = ev => {
      const msg = ev.data;
      if (msg?.type === 'ready' && !ready) {
        ready = true;
        try{opts.onReady?.();}catch{complete('unavailable','Не удалось подготовить изолированную среду.');return;}
        clearTimeout(timer);
        timer = window.setTimeout(() => complete('timeout', 'Превышен таймаут выполнения (' + timeoutMs + ' мс).'), timeoutMs);
      } else if (msg?.type === 'result' && ready) {
        complete('result', undefined, msg.result as T);
      } else if (msg?.type === 'failure') {
        complete(ready ? 'result' : 'unavailable', String(msg.error || 'Ошибка запуска изолированной среды.'));
      }
    };
    channel.port1.onmessageerror = () => complete('unavailable', 'Некорректный ответ изолированной среды.');
    frame.onload = () => {
      try {
        frame.contentWindow?.postMessage({ type: 'spriq-isolated-run', workerSource, payload }, '*', [channel.port2]);
      } catch { complete('unavailable', 'Не удалось передать код изолированной среде.'); }
    };
    frame.onerror = () => complete('unavailable', 'Не удалось создать изолированную среду.');
    frame.srcdoc = FRAME_DOCUMENT;
    try {document.body.appendChild(frame);}
    catch {complete('unavailable','Не удалось создать изолированную среду.');return;}
    if (opts.signal?.aborted) abort();
  });
}

export interface VirtualFile { path: string; code: string }
export function normalizeVirtualPath(path: string): string {
  const clean = path.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts: string[] = [];
  for (const part of clean.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!parts.length) throw Error('Путь выходит за пределы учебного проекта.');
      parts.pop();
    } else {
      if (/[\u0000-\u001f]/.test(part)) throw Error('Недопустимый путь файла.');
      parts.push(part);
    }
  }
  if (!parts.length || clean.length > 400) throw Error('Недопустимый путь файла.');
  return parts.join('/');
}

export function prepareVirtualFiles(code: string, defaultPath: string, supplied?: VirtualFile[], entryPath?: string) {
  const input = supplied?.length ? supplied : [{ path: defaultPath, code }];
  if (input.length > MAX_FILES) throw Error('Слишком много файлов учебного проекта (максимум 80).');
  let size = 0;
  const seen = new Set<string>();
  const files = input.map(file => {
    const path = normalizeVirtualPath(file.path);
    if (seen.has(path)) throw Error('Повторяющийся путь: ' + path);
    seen.add(path);
    size += file.code.length;
    return { path, code: file.code };
  });
  if (size > MAX_SOURCE_CHARS) throw Error('Превышен лимит исходного текста (256 000 символов).');
  const entry = normalizeVirtualPath(entryPath ?? files[files.length - 1].path);
  if (!seen.has(entry)) throw Error('Точка входа не найдена: ' + entry);
  return { files, entry };
}

export function validateTaskLimits(testCode?: string, input?: string) {
  if ((testCode?.length ?? 0) > MAX_SOURCE_CHARS) throw Error('Слишком большой набор автотестов.');
  if ((input?.length ?? 0) > MAX_INPUT_CHARS) throw Error('Слишком большой ввод (максимум 32 000 символов).');
}
