import type { SandboxLang, SandboxRunResult } from './codeSandbox';

/** Course authors can explicitly require no stdout. Missing expectedOutput is distinct.
 * Do not turn a static/offline result or a failed execution into a pass.
 * SQL has separate result-set/reference semantics.
 */
export function enforceCourseStdout(lang:SandboxLang,expectedOutput:string|undefined,result:SandboxRunResult):SandboxRunResult {
  if(lang==='sql'||expectedOutput===undefined||expectedOutput.trim()!==''||result.passedTest!==true||!result.ok||result.exitCode!==0)return result;
  const passedTest=result.stdout.trim()==='';
  return {...result,passedTest,testNote:passedTest
    ? 'Код выполнен без ошибок; вывод пуст, как требуется.'
    : 'Ожидался пустой вывод, но программа вывела текст. Уберите лишний вывод и повторите проверку.'};
}
