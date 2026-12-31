import type { ProjectRoutePlan } from '../data/projectRoutes/types';
import { runSandboxCode, type SandboxRunResult, type SandboxTestCase } from './codeSandbox';
import { runSqlTask, type SqlRunResult } from './sqlRunner';

export interface RouteCheckFile { path: string; code: string }
export interface ProjectRouteCheckResult {
  status: 'pass' | 'fail' | 'unavailable' | 'review';
  feedback: string;
  engine: string;
  run?: SandboxRunResult;
  sqlResult?: SqlRunResult;
  checkedPaths: string[];
}
const output = (value:string)=>value.replace(/\r\n/g,'\n').trimEnd();
const append = (source:string,next:string) => source+'\n;\n'+next;

/** Assemble only paths actually provided by the caller. Infrastructure supplied
 * by an author is allowed; reference solutions and missing earlier stages are
 * never inserted by this checker. For SQL, preserve authored milestone order. */
export function routeSqlScript(plan:ProjectRoutePlan,index:number,files:RouteCheckFile[]):string {
  const paths=plan.milestones.slice(0,index+1).map(m=>m.path);
  const known=new Map(files.map(f=>[f.path,f.code]));
  const support=plan.supportFiles?.map(f=>f.path).filter(p=>p.endsWith('.sql')&&!paths.includes(p))??[];
  const required=[...support,...new Set(paths)];
  for(const path of required)if(!known.has(path))throw Error('Не хватает сохранённого файла '+path+'. Вернитесь к предыдущему этапу.');
  return required.map(path=>known.get(path)!).reduce((sql,code)=>sql?append(sql,code):code,'');
}
function makeResult(status:ProjectRouteCheckResult['status'],feedback:string,engine:string,files:RouteCheckFile[],extra:{run?:SandboxRunResult;sqlResult?:SqlRunResult}={}):ProjectRouteCheckResult {
  return{status,feedback,engine,checkedPaths:files.map(f=>f.path),...extra};
}
function verifiedCriteria(plan:ProjectRoutePlan,index:number) {
  const m=plan.milestones[index];
  return plan.langId==='sql'?Boolean(m?.sqlCheck?.trim()&&m?.sqlExpected?.trim())
    : Boolean(m?.testCode?.trim()||m?.inputCases?.length||m?.expectedOutput!==undefined);
}

async function nativeRun(plan:ProjectRoutePlan,files:RouteCheckFile[],entry:string,input:string,signal:AbortSignal):Promise<SandboxRunResult> {
  const start=performance.now();
  function unavailable(message:string):SandboxRunResult {return {ok:false,exitCode:1,stdout:'',stderr:message,engine:'Изолированный компилятор недоступен',verification:'unavailable',durationMs:Math.round(performance.now()-start)};}
  try {
    const single=files.length===1&&files[0].path===entry;
    const response=await fetch(single?'/api/code/run':'/api/project/compile',{
      method:'POST', credentials:'include',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.any([signal,AbortSignal.timeout(45_000)]),
      body:JSON.stringify(single
        ? {lang:plan.langId,code:files[0].code,stdin:input,action:'run'}
        : {lang:plan.langId,files,entryPath:entry,stdin:input,action:'run'}),
    });
    if(!response.ok){
      if([400,413,422].includes(response.status)){
        let detail='Проверьте размер, пути и состав файлов.';
        try{const json=await response.json();const value=json?.detail?.message??json?.detail; if(typeof value==='string')detail=value.slice(0,2000);}catch{/* keep message */}
        return {ok:false,exitCode:1,stdout:'',stderr:detail,engine:'Проверка состава проекта',verification:'executed',durationMs:Math.round(performance.now()-start)};
      }
      return unavailable(response.status===401||response.status===403?'Для запуска нескольких native-файлов войдите в аккаунт или проверьте локально.':'Изолированная среда недоступна (HTTP '+response.status+').');
    }
    const data=await response.json() as {available?:unknown;verified?:unknown;ok?:unknown;exitCode?:unknown;stdout?:unknown;stderr?:unknown;action?:unknown;timedOut?:unknown;truncated?:unknown;engine?:unknown;durationMs?:unknown;reason?:unknown};
    if(data.available!==true)return unavailable(typeof data.reason==='string'?data.reason:'На сервере не настроен изолированный компилятор. Проверьте проект локально.');
    if(typeof data.ok!=='boolean'||typeof data.stdout!=='string'||typeof data.stderr!=='string'||typeof data.exitCode!=='number'||data.action!=='run')return unavailable('Сервер вернул неполный результат выполнения.');
    const ok=data.verified===true&&data.ok&&data.exitCode===0&&data.timedOut!==true&&data.truncated!==true;
    return {ok,exitCode:ok?0:1,stdout:data.stdout.slice(0,65000),stderr:data.stderr.slice(0,12000)+(data.timedOut===true?'\nПревышено время выполнения.':'')+(data.truncated===true?'\nВывод обрезан; результат не засчитывается.':''),engine:typeof data.engine==='string'?data.engine:'Изолированный компилятор',verification:'executed',durationMs:typeof data.durationMs==='number'?data.durationMs:Math.round(performance.now()-start)};
  }catch{return unavailable(signal.aborted?'Запуск отменён.':'Не удалось выполнить проект: сервер недоступен или истекло время ожидания.');}
}
export async function checkProjectRouteMilestone(plan:ProjectRoutePlan,index:number,submitted:RouteCheckFile[],signal:AbortSignal=new AbortController().signal):Promise<ProjectRouteCheckResult> {
  const m=plan.milestones[index];
  const files=submitted.map(f=>({path:f.path,code:f.code}));
  if(!m)return makeResult('fail','Неизвестный этап проекта.','Проверка маршрута',files);
  if(signal.aborted)return makeResult('unavailable','Проверка отменена.','Проверка маршрута',files);
  const requiredPaths=[...new Set(plan.milestones.slice(0,index+1).map(stage=>stage.path))];
  const fileMap=new Map(files.map(f=>[f.path,f]));
  if(fileMap.size!==files.length)return makeResult('fail','В проекте есть дублирующиеся пути.','Проверка состава проекта',files);
  if(!fileMap.get(m.path)?.code.trim())return makeResult('fail','Файл этапа пуст. Напишите решение.','Проверка маршрута',files);
  const missing=requiredPaths.filter(path=>!fileMap.has(path));
  if(missing.length)return makeResult('review','Сначала сохраните фактические предыдущие модули: '+missing.join(', ')+'.','Проверка маршрута',files);
  if(!verifiedCriteria(plan,index))return makeResult('review','Для этапа не задан проверяемый результат. Выполнение или самопроверка не дают автоматический зачёт.','Проверка маршрута',files);
  try{
    if(plan.langId==='sql'){
      const actual=append(routeSqlScript(plan,index,files),m.sqlCheck!);
      const sqlResult=await runSqlTask(actual,m.sqlExpected!,true,{signal});
      const engine='SQLite WASM · накопленные SQL-скрипты';
      if(signal.aborted||sqlResult.verification!=='executed')return makeResult('unavailable',sqlResult.error||'SQLite недоступен. Автоматический зачёт не выдан.',engine,files,{sqlResult});
      if(sqlResult.referenceError||sqlResult.matchesExpected===undefined&&sqlResult.ok)return makeResult('review',sqlResult.referenceError||sqlResult.verificationNote||'Эталон не дал проверяемого результата.',engine,files,{sqlResult});
      return makeResult(sqlResult.ok&&sqlResult.matchesExpected===true?'pass':'fail',sqlResult.ok&&sqlResult.matchesExpected===true
        ? 'Накопленные скрипты выполнены. Проверочная выборка совпала с независимым эталоном.'
        : sqlResult.error||sqlResult.verificationNote||'Проверочная выборка не совпадает с эталоном. Проверьте состояние базы, значения и порядок строк.',engine,files,{sqlResult});
    }
    const entry=m.checkEntryPath??m.path,entryFile=fileMap.get(entry);
    if(!entryFile?.code.trim())return makeResult('fail','Не сохранён файл запуска '+entry+'.','Проверка состава проекта',files);
    if(plan.langId==='python'||plan.langId==='typescript'){
      // The TypeScript compiler consumes source files, not unrelated project
      // documentation. Python receives actual data and module files unchanged.
      const payload=plan.langId==='typescript'?files.filter(f=>/\.(?:[cm]?ts|tsx|[cm]?js|jsx)$/i.test(f.path)):files;
      const run=await runSandboxCode(plan.langId,entryFile.code,m.expectedOutput,{files:payload,entryPath:entry,testCode:m.testCode,inputCases:m.inputCases,signal});
      if(signal.aborted||run.verification!=='executed')return makeResult('unavailable',run.stderr||run.testNote||'Среда выполнения недоступна. Автоматический зачёт не выдан.',run.engine,files,{run});
      const requiresCases=Boolean(m.testCode?.trim()||m.inputCases?.length);
      const evidence=!requiresCases||Boolean(run.testResults?.length&&run.testResults.every(t=>t.passed));
      const exact=m.inputCases?.length||m.expectedOutput===undefined||output(run.stdout)===output(m.expectedOutput);
      if(run.ok&&run.exitCode===0&&run.passedTest===true&&evidence&&exact)return makeResult('pass','Тесты этапа пройдены в фактическом рабочем проекте. Сохранены только ваши файлы; проверены заданные случаи.',run.engine,files,{run});
      return makeResult('fail',run.stderr||run.testNote||'Проверки этапа не пройдены.',run.engine,files,{run});
    }
    if(m.testCode?.trim()&&!m.inputCases?.length&&m.expectedOutput===undefined)return makeResult('review','В native-среде для этого этапа нет исполняемых критериев ввода и вывода. Нужна локальная самопроверка.','Изолированный компилятор',files);
    const cases=m.inputCases?.length?m.inputCases:m.expectedOutput!==undefined?[{name:'Ожидаемый вывод',input:'',expectedOutput:m.expectedOutput}]:[];
    if(!cases.length||cases.length>10)return makeResult('review','Не задан корректный набор проверок ввода и вывода.','Изолированный компилятор',files);
    const testResults:SandboxTestCase[]=[];
    const started=performance.now();
    let last:SandboxRunResult|undefined;
    for(const c of cases){
      last=await nativeRun(plan,files,entry,c.input,signal);
      if(signal.aborted||last.verification!=='executed')return makeResult('unavailable',last.stderr||'Среда недоступна.',last.engine,files,{run:{...last,testResults}});
      const passed=last.ok&&last.exitCode===0&&output(last.stdout)===output(c.expectedOutput);
      testResults.push({name:c.name,passed,detail:passed?'Вывод совпал.':last.stderr||'Ожидалось: '+c.expectedOutput.slice(0,500)+'; получено: '+last.stdout.slice(0,500)});
    }
    const passed=testResults.length===cases.length&&testResults.every(t=>t.passed);
    const run={...last!,ok:passed,exitCode:passed?0 as const:1 as const,passedTest:passed,testResults,durationMs:Math.round(performance.now()-started)};
    return makeResult(passed?'pass':'fail',passed?'Все проверки ввода и вывода реального проекта пройдены ('+testResults.length+').':'Не все проверки проекта пройдены. Посмотрите результат каждого сценария.',run.engine,files,{run});
  }catch(error){return makeResult('unavailable',signal.aborted?'Проверка отменена.':'Среда проверки недоступна: '+(error instanceof Error?error.message:'повторите позже.'),'Среда выполнения',files);}
}
