/// <reference lib="webworker" />
/* Trusted compiler only: parses/checks supplied source and returns JS text.
 * It never evaluates student code. Actual JS execution is an opaque worker.
 */
import ts from 'typescript-browser';

const declarations = import.meta.glob<string>(
  '/node_modules/typescript-browser/lib/lib.{es*,decorators*,webworker}.d.ts',
  { query: '?raw', import: 'default', eager: true },
);
const libs = new Map(Object.entries(declarations).map(([path, text]) => ['/lib/' + path.split('/').pop(), text]));
const extra = [
  'declare function input(prompt?: string): string;',
  'declare function prompt(prompt?: string): string;',
  'declare function print(...values: unknown[]): void;',
  'declare function assert(value: unknown, message?: string): asserts value;',
  'declare function test(name: string, fn: () => unknown): void;',
].join('\n');

interface CompileRequest {
  files: Array<{path: string; code: string}>;
  // The actual executable sources may include the trusted test harness.
  executionFiles: Array<{path: string; code: string}>;
  checkTypes: boolean;
  strict?: boolean;
}
function diagnostic(d: ts.Diagnostic) {
  const message = 'TS' + d.code + ': ' + ts.flattenDiagnosticMessageText(d.messageText, '\n');
  if (!d.file || d.start === undefined) return message;
  const position = d.file.getLineAndCharacterOfPosition(d.start);
  return d.file.fileName.replace('/project/', '') + ':' + (position.line + 1) + ':' + (position.character + 1) + ' — ' + message;
}
function compile(req: CompileRequest) {
  if (req.checkTypes) {
    const sources = new Map(libs);
    for (const f of req.files) sources.set('/project/' + f.path, f.code);
    sources.set('/project/__spriq_runtime.d.ts', extra);
    const options: ts.CompilerOptions = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      moduleDetection: ts.ModuleDetectionKind.Force,
      allowJs: true, checkJs: false, noEmit: true, skipLibCheck: true,
      strict: req.strict ?? false, types: [], lib: ['lib.es2022.d.ts', 'lib.webworker.d.ts'],
      noErrorTruncation: false,
    };
    const host: ts.CompilerHost = {
      getSourceFile(name, languageVersion) {
        const source = sources.get(name);
        return source === undefined ? undefined : ts.createSourceFile(name, source, languageVersion);
      },
      getDefaultLibFileName: () => '/lib/lib.es2022.d.ts',
      getDefaultLibLocation: () => '/lib',
      writeFile: () => undefined,
      getCurrentDirectory: () => '/project',
      getDirectories: () => [],
      fileExists: name => sources.has(name),
      readFile: name => sources.get(name),
      directoryExists: name => [...sources.keys()].some(path => path.startsWith(name.replace(/\/$/, '') + '/')),
      getCanonicalFileName: name => name,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => '\n',
      realpath: name => name,
    };
    const program = ts.createProgram([...req.files.map(f => '/project/' + f.path), '/project/__spriq_runtime.d.ts'], options, host);
    const errors = [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()]
      .filter(d => d.category === ts.DiagnosticCategory.Error);
    if (errors.length) return { files: [], diagnostics: errors.slice(0, 12).map(diagnostic).join('\n').slice(0, 8000) };
  }
  const files: Array<{path:string;code:string}> = [];
  for (const f of req.executionFiles) {
    const result = ts.transpileModule(f.code, {
      fileName: f.path,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS, esModuleInterop: true,
        sourceMap: false,
      },
      reportDiagnostics: true,
    });
    const errors = result.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error) ?? [];
    if (errors.length) return { files: [], diagnostics: errors.slice(0, 12).map(diagnostic).join('\n').slice(0, 8000) };
    files.push({ path: f.path, code: result.outputText });
  }
  return { files, diagnostics: '' };
}
self.onmessage = (ev: MessageEvent<CompileRequest>) => {
  try { self.postMessage(compile(ev.data)); }
  catch (error) { self.postMessage({ files: [], diagnostics: String(error).slice(0, 8000) }); }
};
