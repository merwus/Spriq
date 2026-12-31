import type { VirtualFile } from './browserSandbox';

export interface CompileWorkspaceResult {
  files: VirtualFile[];
  diagnostics: string;
  unavailable?: boolean;
}

/** Microsoft TypeScript 5.9.3 compiler; the project itself uses TS7 CLI.
 * A dedicated trusted worker checks types and transpiles; no source is evaluated
 * there. Separate opaque execution starts only after successful compilation.
 */
export function compileTypeScriptWorkspace(
  files: VirtualFile[],
  executionFiles: VirtualFile[],
  checkTypes: boolean,
  signal?: AbortSignal,
  strict = false,
): Promise<CompileWorkspaceResult> {
  if (signal?.aborted) return Promise.resolve({ files: [], diagnostics: 'Запуск отменён.', unavailable: true });
  return new Promise(resolve => {
    let worker: Worker;
    try { worker = new Worker(new URL('./tsCompiler.worker.ts', import.meta.url), { type: 'module' }); }
    catch { resolve({ files: [], diagnostics: 'Компилятор TypeScript недоступен.', unavailable: true }); return; }
    let finished = false;
    const complete = (result: CompileWorkspaceResult) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      worker.terminate();
      resolve(result);
    };
    const abort = () => complete({ files: [], diagnostics: 'Запуск отменён.', unavailable: true });
    const timer = window.setTimeout(() => complete({ files: [], diagnostics: 'Превышено время проверки TypeScript.', unavailable: true }), 15_000);
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ev => complete(ev.data as CompileWorkspaceResult);
    worker.onerror = () => complete({ files: [], diagnostics: 'Компилятор TypeScript недоступен.', unavailable: true });
    worker.postMessage({ files, executionFiles, checkTypes, strict });
    if (signal?.aborted) abort();
  });
}
