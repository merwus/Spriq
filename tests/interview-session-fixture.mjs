import React from 'react';
import {EditorView} from '@codemirror/view';
import { createRoot } from 'react-dom/client';
import { InterviewSessionRunner } from '../src/components/interview/InterviewSessionRunner.tsx';
import { hasInterviewDraft } from '../src/services/interviewSession.ts';
import '../src/index.css';
import '../src/motion.css';
const root=createRoot(document.querySelector('#root')), box=document.querySelector('#root');
const results=[],checks=[],base={level:'Junior',tags:[],explanation:'Объяснение после проверки.',competency:'Разработка'};
const single={...base,type:'single',id:'s',prompt:'Выберите протокол.',options:['UDP','HTTP'],correctIndex:1};
const open={...base,type:'open',id:'o',prompt:'Как вы объясните решение?',rubric:['Я привёл пример','Я объяснил компромисс'],modelAnswer:'Пример разбора решения.',minWords:300,keywords:['слово']};
const code={...base,type:'code',id:'c',prompt:'Реализуйте функцию add(n).',lang:'javascript',starterCode:'function add(n){return n+1;}\nconsole.log(add(1));',expectedOutput:'2',testCode:'function test_zero(){if(add(0)!==1)throw Error("zero")}\nfunction test_negative(){if(add(-2)!==-1)throw Error("negative")}',hint:'Прибавьте один.'};
const track={id:'fixture',title:'Тестовая тренировка',questions:[single,open,code],subtitle:'',softBg:'',border:'',accent:''};
const wait=async(f,label)=>{const end=Date.now()+20000;while(Date.now()<end){const v=f();if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error('Timeout: '+label);};
const check=(v,label)=>{if(!v)throw Error(label);checks.push(label);};
const text=()=>box.innerText,sel=s=>box.querySelector(s),btn=t=>[...box.querySelectorAll('button')].find(e=>e.textContent.trim()===t||e.getAttribute('aria-label')===t);
const click=async t=>{const b=await wait(()=>btn(t)&&!btn(t).disabled&&btn(t),t);if(b.closest('.ivw-sidebar[hidden]')){sel('.ivw-files-toggle').click();await wait(()=>!sel('.ivw-sidebar').hidden,'show explorer');}b.click();await new Promise(r=>setTimeout(r,25));};
const type=(el,value)=>{const d=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');d.set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));};
const mount=(sessionId,mode='mock',t=track,learnerScope='a',timeLimitMinutes)=>{root.render(React.createElement(React.StrictMode,null,React.createElement(InterviewSessionRunner,{sessionId,mode,learnerScope,track:t,timeLimitMinutes,onExit:()=>root.render(null),onFinish:(_,title,r)=>results.push(r)})));};
async function run(){
 mount('mock');await wait(()=>sel('h2'),'start');check(document.activeElement===sel('h2'),'First question receives keyboard focus');
 await click('UDP');await click('Отправить ответ');check(!text().includes(base.explanation)&&!text().includes('Нужно доработать'),'Mock hides key and correctness');await click('Следующий вопрос');
 let input=await wait(()=>sel('textarea'),'open');type(input,'Мой пример без ключевых слов.');await click('Выйти');await wait(()=>!sel('h2'),'left');
 mount('mock','mock',track,'b');await wait(()=>text().includes(single.prompt),'other scope');check(!text().includes('Мой пример'),'Other learner has fresh state');await click('Выйти');
 mount('mock');input=await wait(()=>sel('textarea'),'resume');check(input.value==='Мой пример без ключевых слов.','Same learner resumes exact question and unsubmitted text');await click('Отправить ответ');
 check(!text().includes(open.modelAnswer)&&!box.querySelector('.iv-rubric'),'Mock hides open exemplar/rubric');await click('Следующий вопрос');await wait(()=>sel('.cm-content'),'code editor');
 await click('Запустить и отправить');await wait(()=>text().includes('Ответ отправлен'),'JS check');check(!text().includes('test_negative')&&!text().includes('Протокол запуска'),'Mock hides executed test feedback');await click('К результатам');
 await wait(()=>text().includes('Разбор собеседования'),'report');let r=results.at(-1);check(r.checked===2&&r.correct===1&&r.manual===1&&r.scorePct===50,'Report separates real passed JS tests, wrong choice and open answer');
 check(!hasInterviewDraft('a','mock'),'Completion clears draft');check(!text().includes('готовность: 50%'),'No false readiness claim');
 const details=[...box.querySelectorAll('.iv-items details')];details[1].open=true;await wait(()=>text().includes(open.modelAnswer),'open review');check(text().includes('Мой пример без ключевых слов.'),'Review shows actual user answer next to rubric');
 sel('.iv-rubric input').click();await wait(()=>text().includes('Подтверждено вами: 1'),'rubric');check(results.at(-1).scorePct===50,'Self-rating cannot inflate objective score');
 check(box.clientWidth<=Number.parseInt(box.style.maxWidth,10)&&box.scrollWidth<=box.clientWidth+1&&document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'No horizontal overflow at '+box.style.maxWidth);
 await click('Повторить ошибки (1)');await click('HTTP');await click('Проверить');await wait(()=>text().includes(base.explanation),'practice feedback');await click('К результатам');await wait(()=>text().includes('Разбор собеседования'),'retry finish');check(results.length===1,'Targeted repeat cannot write a duplicate scored attempt');

 const noResults={...track,questions:[open,single]};mount('skip','practice',noResults);await wait(()=>sel('textarea'),'new practice');type(sel('textarea'),'   ');await new Promise(r=>setTimeout(r,40));check(btn('Сверить с критериями').disabled,'Whitespace-only text cannot be submitted');
 await click('Пропустить');await click('К обзору вопросов');check(text().includes('Отправлено: 0 из 2'),'Skipping does not silently submit');
 await click('Вернуться к вопросу');await click('Назад');type(sel('textarea'),'Короткий ответ');await click('Сверить с критериями');check(text().includes(open.modelAnswer)&&!text().includes('Зачтено'),'Practice open answer immediately offers rubric, not points');
 await click('Следующий вопрос');await click('К обзору вопросов');await click('Завершить и открыть разбор');await wait(()=>text().includes('Разбор собеседования'),'manual only');
 r=results.at(-1);check(r.scorePct===null&&r.manual===1&&r.skipped===1,'Manual + skipped attempt gets no percentage');
 const wrongCode={...code,starterCode:'function add(n){return 2;}\nconsole.log(add(1));'};
 mount('wrong','practice',{...track,questions:[wrongCode]});await wait(()=>sel('.cm-content'),'wrong code editor');await click('Запустить и отправить');await wait(()=>text().includes('Нужно доработать'),'actual failing tests');
 sel('.iv-feedback-body details').open=true;check(text().includes('test_negative'),'Hardcoded output fails a real hidden function test');
 await click('К результатам');await wait(()=>text().includes('Разбор собеседования'),'wrong report');check(results.at(-1).correct===0&&results.at(-1).checked===1,'Checked fail preserved in report');
 const slowCode={...code,starterCode:'await new Promise(r=>setTimeout(r,1500));\n'+code.starterCode};
 mount('cancel','practice',{...track,questions:[slowCode,open]});await wait(()=>sel('.cm-content'),'slow editor');await click('Запустить и отправить');await click('Отменить запуск');
 await click('Пропустить');await wait(()=>sel('textarea'),'skip after cancel');await new Promise(r=>setTimeout(r,1700));check(!sel('.tools-feedback'),'Cancelled worker cannot report stale evidence onto next question');
 await click('Выйти');await wait(()=>!sel('h2'),'leave cancellation');mount('timer','mock',{...track,questions:[open]},'a',0.02);await wait(()=>sel('textarea'),'timed');type(sel('textarea'),'Не отправленный вовремя черновик');
 await wait(()=>text().includes('Разбор собеседования'),'deadline');check(results.at(-1).scorePct===null&&results.at(-1).skipped===1,'Expired session does not score unsent text or turn it into zero');
 sel('.iv-items details').open=true;check(text().includes('Не отправленный вовремя черновик'),'Expired session preserves draft for debrief');
 mount('no-worker','practice',{...track,questions:[code]});await wait(()=>sel('.cm-content'),'offline code');
 const realWorker=window.Worker;try {window.Worker=undefined;await click('Запустить и отправить');await wait(()=>text().includes('Проверка недоступна'),'unavailable classification');}
 finally{window.Worker=realWorker;}
 check(!text().includes('Нужно доработать'),'Unavailable worker is neither a failed solution nor a pass');await click('Повторить запуск');await wait(()=>text().includes('Верно'),'restored checker');
 await click('К результатам');await wait(()=>text().includes('Разбор собеседования'),'offline recover');check(results.at(-1).correct===1&&results.at(-1).unavailable===0,'Successful retry replaces unavailable evidence');
 const matching={...base,type:'matching',id:'pairs',prompt:'Соотнесите понятия.',pairs:[{left:'Тезис',right:'Аргумент'},{left:'Тест',right:'Проверка'}]};
 const ordering={...base,type:'ordering',id:'order',prompt:'Восстановите порядок.',orderedItems:['Открыть','Закрыть']};
 const multi={...base,type:'multi',id:'multi',prompt:'Выберите числа.',options:['Один','Два','Ноль'],correctIndices:[1,0]};
 mount('types','mock',{...track,questions:[matching,ordering,multi]});
 const selects=await wait(()=>box.querySelectorAll('.iv-pair select').length===2&&box.querySelectorAll('.iv-pair select'),'matching');
 const choose=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));};
 choose(selects[0],'1');choose(selects[1],'0');await new Promise(r=>setTimeout(r,40));choose(selects[0],'0');await wait(()=>selects[1].value==='1','pair swaps');
 await click('Отправить ответ');check(!text().includes(base.explanation),'Matching also withholds mock feedback');await click('Следующий вопрос');
 await click('Переместить шаг 1 вниз');await click('Отправить ответ');await click('Следующий вопрос');await click('Один');await click('Два');await click('Отправить ответ');await click('Изменить ответ');await click('Отправить ответ');await click('К результатам');await wait(()=>text().includes('Разбор собеседования'),'mixed report');check(results.at(-1).correct===3&&results.at(-1).checked===3,'Reversible matching, arrow ordering, multi-checkbox and mock edits all graded correctly');
 const {runSandboxCode}=await import('../src/services/codeSandbox.ts');
 const reference='SELECT COUNT(*) FROM attempts',constant='SELECT 11';
 const sqlCases=[{name:'Две записи',seed:"DELETE FROM attempts; INSERT INTO attempts (id,user_id,module,score) VALUES (2,1,'sql',5),(3,2,'ege',10);"},
   {name:'Пустая таблица',seed:'DELETE FROM attempts;'}];
 const opts={sqlSolution:reference,sqlCases};
 const legacy=await runSandboxCode('sql',constant,undefined,{sqlSolution:reference});
 check(legacy.verification==='executed'&&legacy.passedTest===true,'Default-only SQL path still matches its existing reference fixture');
 const passing=await runSandboxCode('sql',reference,undefined,opts);
 check(passing.verification==='executed'&&passing.passedTest===true&&passing.testResults.length===3&&passing.testResults.every(c=>c.passed),'Actual SQLite checks correct query against default plus two independently seeded datasets');
 check(passing.sqlTable.rows[0][0]===11,'Visible default SQL output preserved across alternate checks');
 const failing=await runSandboxCode('sql',constant,undefined,opts);
 check(failing.passedTest===false&&failing.testResults.map(c=>c.passed).join(',')==='true,false,false','Hardcoded result fails unseen fixture including empty dataset');
 const mutation=await runSandboxCode('sql','DELETE FROM attempts; '+reference,undefined,opts);
 check(mutation.passedTest===false&&mutation.testResults.map(c=>c.passed).join(',')==='false,false,true','Reference and submission do not share data mutations');
 const bad=await runSandboxCode('sql',reference,undefined,{...opts,sqlCases:[{name:'bad',seed:'DROP TABLE attempts;'}]});
 check(bad.verification==='unavailable'&&bad.passedTest===undefined,'Malformed internal seed is not assessed');
 const invalidRef=await runSandboxCode('sql',reference,undefined,{...opts,sqlSolution:'SELECT FROM'});
 check(invalidRef.verification==='unavailable'&&invalidRef.passedTest===undefined,'Broken reference query remains pending, not wrong');
 const controller=new AbortController();const flight=runSandboxCode('sql','WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n) SELECT sum(i) FROM n',undefined,{...opts,signal:controller.signal});
 setTimeout(()=>controller.abort(),300);const stopped=await flight;
 check(stopped.verification==='unavailable'&&stopped.passedTest===undefined&&!document.querySelector('iframe[title="Изолированная среда выполнения учебного кода"]'),'Abort pending SQLite case without leaking sandbox frames');
 const sql={...code,id:'sql',lang:'sql',testCode:undefined,sqlSolution:reference,sqlCases,starterCode:constant,expectedOutput:'',prompt:'Подсчитайте строки attempts.'};
 mount('sql','practice',{...track,questions:[sql]});await wait(()=>sel('.cm-content'),'SQL editor');
 await click('Запустить и отправить');await wait(()=>text().includes('Нужно доработать'),'SQL result');
 sel('.iv-feedback-body details').open=true;check(text().includes('Две записи')&&text().includes('Пустая таблица'),'Actual interview mounts multi-dataset checker and displays case evidence');
 await click('К результатам');await wait(()=>text().includes('Разбор собеседования'),'SQL debrief');
 check(results.at(-1).checked===1&&results.at(-1).correct===0,'Failed alternate dataset prevents objective pass');
 const project={...code,id:'project',prompt:'Составьте небольшой проект.',starterCode:'',expectedOutput:'4',workspace:{entryPath:'main.js',starterFiles:[{path:'main.js',code:"import {add} from './src/math.js'; console.log(add(2,2));"}],requiredPaths:['src/math.js']},
   testCode:'function test_sum(){if(add(3,4)!==7)throw Error("sum")} function test_sign(){if(add(-3,4)!==1)throw Error("sign")}'};
 const projectTrack={...track,questions:[project]};
 const setInput=async selectorValue=>{const el=await wait(()=>sel('.ivw-form input'),'path field');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,selectorValue);el.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,40));};
 const replaceEditor=async source=>{const view=await wait(()=>sel('.cm-editor')&&EditorView.findFromDOM(sel('.cm-editor')),'editor view');view.dispatch({changes:{from:0,to:view.state.doc.length,insert:source}});await new Promise(r=>setTimeout(r,50));};
 const create=async (name,path)=>{await click(name);await setInput(path);await click('Создать');};
 mount('dev','mock',projectTrack);await wait(()=>sel('.ivw-workspace'),'project workspace');
 const fileToggle=sel('.ivw-files-toggle');
 if(!sel('.ivw-sidebar').hidden)fileToggle.click();await wait(()=>sel('.ivw-sidebar').hidden,'close file tree');
 await wait(()=>sel('.cm-content'),'code editor ready');
 check(fileToggle.getAttribute('aria-expanded')==='false'&&!sel('.ivw-sidebar').getClientRects().length&&!!sel('.cm-content'),'Collapsed file tree gives editor full workspace');
 fileToggle.click();await wait(()=>!sel('.ivw-sidebar').hidden,'open file tree');
 const treeControl=sel('.ivw-tree-row');treeControl.focus();treeControl.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await wait(()=>sel('.ivw-sidebar').hidden,'keyboard closes explorer');
 check(document.activeElement===fileToggle&&fileToggle.getAttribute('aria-expanded')==='false','Escape restores focus to the file explorer toggle');
 const priorTheme=document.documentElement.dataset.theme, savedWidth=box.style.maxWidth;
 const responsiveWidth=Number.parseInt(savedWidth,10)||320;
 for(const theme of ['light','dark']){
   document.documentElement.dataset.theme=theme;
   for(const width of [responsiveWidth]){
      box.style.maxWidth=width+'px';box.style.width='min(100%,'+width+'px)';
      await new Promise(r=>setTimeout(r,45));
      check(sel('.ivw-workspace').scrollWidth<=sel('.ivw-workspace').clientWidth+1,theme+' IDE stays within workspace at max '+width+'px');
   }
 }
 box.style.maxWidth=savedWidth;box.style.width='';if(priorTheme)document.documentElement.dataset.theme=priorTheme;else delete document.documentElement.dataset.theme;

 fileToggle.click();await wait(()=>!sel('.ivw-sidebar').hidden,'reopen explorer');

 check(btn('Запустить и отправить').disabled&&text().includes('src/math.js'),'Missing required virtual file disables submission with exact path');
 await click('Пробный запуск');await wait(()=>sel('.iv-sample'),'sample before required module');
 check(text().includes('Ошибка выполнения')&&!sel('.tools-feedback')&&sel('[role=progressbar]').getAttribute('aria-valuenow')==='0','Sample can diagnose missing import before final required path check without recording an answer');
 await click('Новая папка');await setInput('../outside');await click('Создать');await wait(()=>text().includes('Путь занят или недопустим'),'traversal rejected');
 await setInput('src');await click('Создать');await click('Новый файл');await setInput('src/math.js');await click('Создать');await wait(()=>sel('.ivw-file-head').textContent==='src/math.js','nested file created');
 check(!btn('Запустить и отправить').disabled&&!btn('Подсказка'),'Mock workspace has required files and no solution hints');
 await replaceEditor('export const add = (a,b) => 4;');await click('Пробный запуск');await wait(()=>sel('.iv-sample'),'unscored sample');
 check(sel('.iv-sample pre').textContent.trim()==='4'&&!text().includes('test_sum')&&!sel('.tools-feedback')&&sel('[role=progressbar]').getAttribute('aria-valuenow')==='0','Mock sample only displays actual output and no hidden tests or scored evidence');
 await replaceEditor('export const add = (a,b) => 3;');check(!sel('.iv-sample'),'Editing invalidates stale console output');
 await click('Пробный запуск');await wait(()=>sel('.iv-sample pre')?.textContent.trim()==='3','debug sample output');
 await replaceEditor('export const add = (a,b) => 4;');await click('Запустить и отправить');await wait(()=>text().includes('Ответ отправлен'),'multifile executed');
 check(!text().includes('test_sum'),'Mock hides project test evidence during interview');await click('Изменить ответ');await replaceEditor('export const add = (a,b) => a+b;');
 await create('Новый файл','src/notes.txt');await replaceEditor('draft private note');
 await click('Переименовать src/notes.txt');await setInput('src/renamed.txt');await click('Сохранить');await wait(()=>text().includes('src/renamed.txt'),'renamed');
 await click('Удалить src/renamed.txt');check(text().includes('Код в этих файлах будет потерян'),'Deletion requires explicit confirmation');await click('Отмена');check(Boolean(btn('Файл src/renamed.txt')),'Cancel keeps original file');
 await click('Удалить src/renamed.txt');await click('Удалить');check(!btn('Файл src/renamed.txt'),'Confirmed delete removes selected virtual file');
 await click('Файл src/math.js');await click('Выйти');await wait(()=>!sel('h2'),'project exit');
 mount('dev','mock',projectTrack,'b');await wait(()=>sel('.ivw-workspace'),'different account');check(!btn('Файл src/math.js'),'Project files isolated by learner');await click('Выйти');await wait(()=>!sel('h2'),'other exit');
 mount('dev','mock',projectTrack);await wait(()=>sel('.ivw-file-head')?.textContent==='src/math.js'&&sel('.cm-content')?.textContent.includes('a+b'),'resume project');
 check(box.querySelector('.ivw-workspace').scrollWidth<=box.querySelector('.ivw-workspace').clientWidth+1,'Workspace fits the narrow viewport and retains active edited file after resume');
 await click('Запустить и отправить');await wait(()=>text().includes('Ответ отправлен'),'correct imported modules');await click('К результатам');await wait(()=>text().includes('Разбор собеседования'),'project report');
 check(results.at(-1).checked===1&&results.at(-1).correct===1,'Real module imports and scoped functional assertions pass');
 sel('.iv-items details').open=true;const sourceDetail=[...box.querySelectorAll('.ivw-review details')].find(e=>e.querySelector('summary').textContent==='src/math.js');sourceDetail.open=true;
 check(text().includes('export const add = (a,b) => a+b;'),'Debrief shows actual submitted source files');
 mount('bad-dev','practice',{...track,questions:[{...project,workspace:{...project.workspace,starterFiles:[...project.workspace.starterFiles,{path:'src/math.js',code:'export const add=(a,b)=>4;'}]}}]});await wait(()=>sel('.ivw-workspace'),'wrong project');
 await click('Запустить и отправить');await wait(()=>text().includes('Нужно доработать'),'wrong imported result');sel('.iv-feedback-body details').open=true;
 check(text().includes('test_sum'),'Constant imported result fails genuine functional test, not only file count');
 await click('К результатам');await wait(()=>text().includes('Разбор собеседования'),'wrong project report');check(results.at(-1).correct===0,'Workspace failure cannot pass');
 const manualNative={...open,id:'native',manualCode:{lang:'cpp',starterCode:'int add(int a, int b) { return 0; }'}};
 mount('native','practice',{...track,questions:[manualNative]});await wait(()=>sel('.cm-content'),'native editor');
 check(text().includes('Код не компилируется автоматически')&&!btn('Пробный запуск'),'Native editor explicitly does not compile code');await replaceEditor('int add(int a,int b){return a+b;}');await click('Сверить с критериями');
 check(text().includes(open.modelAnswer)&&!text().includes('Верно'),'Native code shows manual rubric only');await click('К результатам');await wait(()=>text().includes('Разбор собеседования'),'native report');
 check(results.at(-1).scorePct===null&&results.at(-1).manual===1,'Native editor cannot yield fabricated automatic score');
 const slowSample={...code,id:'slow-sample',testCode:undefined,starterCode:'await new Promise(r=>setTimeout(r,1500));console.log(1);',expectedOutput:'8'};
 mount('sample-cancel','practice',{...track,questions:[slowSample]});await wait(()=>sel('.cm-content'),'slow scratch editor');
 await click('Пробный запуск');await click('Отменить запуск');await click('Пробный запуск');await replaceEditor('console.log(8);');
 await new Promise(r=>setTimeout(r,1650));check(!sel('.iv-sample')&&!sel('.tools-feedback')&&sel('[role=progressbar]').getAttribute('aria-valuenow')==='0','Editing or cancelling a running sample aborts its worker without stale preview or verdict');
 await click('Пробный запуск');await wait(()=>sel('.iv-sample pre')?.textContent.trim()==='8','fixed sample');await click('Запустить и отправить');await wait(()=>text().includes('Верно'),'submission after debugging');await click('К результатам');
 check(results.at(-1).correct===1&&results.at(-1).checked===1,'Multiple scratch runs remain unscored and final corrected submission is assessed once');



}
try {await run();await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});}catch(e){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,error:String(e),checks,body:text().slice(0,800)})});}
