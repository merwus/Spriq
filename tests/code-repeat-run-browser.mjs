// Actual local SPRIQ UI, disposable browser, real browser runtimes and synthetic code only.
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const base=new URL(process.env.SPRIQ_URL||'http://localhost:5173');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-repeat-qa-'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const passed=[];
function check(test,label){assert.ok(test,label);passed.push(label);console.log('PASS',label);}
async function until(fn,label,ms=20000){const end=Date.now()+ms;let err;while(Date.now()<end){try {const result=await fn();if(result)return result;}catch(e){err=e;}await wait(80);}throw Error('Timeout: '+label+(err?' '+String(err):''));}
let edge,ws;
try{
 edge=spawn(browser,['--headless','--disable-background-networking','--disable-extensions','--no-first-run','--disable-gpu','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,...(process.env.SPRIQ_CHROMIUM_NO_SANDBOX==='1'?['--no-sandbox']:[]),'about:blank'],{stdio:'ignore',windowsHide:true});
 const port=await until(async()=>(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'browser page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 const inflight=new Map(),errors=[];let seq=0,confirm=false;
 ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.exception?.description??x.params.exceptionDetails.text);if(x.method==='Page.javascriptDialogOpening')void cmd('Page.handleJavaScriptDialog',{accept:confirm});const c=inflight.get(x.id);if(c){inflight.delete(x.id);x.error?c.fail(Error(JSON.stringify(x.error))):c.ok(x.result);}});
 const cmd=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;inflight.set(id,{ok,fail});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const j=JSON.stringify, tid=id=>'[data-testid='+j(id)+']',q=s=>'document.querySelector('+j(s)+')';
 const present=s=>until(()=>ev('Boolean('+q(s)+'?.getClientRects().length)'),s);
 const enabled=s=>ev('Boolean('+q(s)+' && !'+q(s)+'.disabled)');
 const click=async(s,txt='')=>{await until(()=>ev(`(()=>{const e=[...document.querySelectorAll(${j(s)})].find(e=>e.getClientRects().length&&!e.disabled&&e.textContent.includes(${j(txt)}));if(!e)return false;e.scrollIntoView({block:'center'});e.click();return true;})()`),s+' '+txt);await wait(80);};
 const key=(key,code,modifiers=0)=>cmd('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers}).then(()=>cmd('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers}));
 const editorText=()=>ev(String.raw`Array.from(document.querySelectorAll('.cm-content .cm-line')).map(e=>e.textContent.replace(/\u200B/g,'').replace(/\u00A0/g,' ')).join('\n')`);
 async function edit(value){await present('.cm-content');await ev(q('.cm-content')+'.focus()');await key('a','KeyA',2);await cmd('Input.insertText',{text:value});await until(async()=> (await editorText()).trim()===value.trim(),'editor changed');}
 const frames=()=>ev(`document.querySelectorAll('iframe[sandbox="allow-scripts"][aria-hidden=true]').length`);
 const watchRun=button=>ev(`(()=>{window.__qaObserver?.disconnect();window.__qaStarts=0;const node=${q(button)};window.__qaObserver=new MutationObserver(records=>{window.__qaStarts+=records.filter(r=>r.attributeName==='disabled'&&r.oldValue===null).length;});window.__qaObserver.observe(node,{attributes:true,attributeOldValue:true,attributeFilter:['disabled']});})()`);
 const watchedRun=label=>until(()=>ev('window.__qaStarts>0'),label+' actually started',10000);
 async function idle(button,label){await until(()=>enabled(button),label+' releases run control',100000);check(await frames()===0,label+' releases runtime frames');}
 async function run(button,result,expect,label,keyboard=false){
   check(await enabled(button),label+' enabled before check');
   await watchRun(button);
   if(keyboard){await ev(q('.cm-content')+'.focus()');await key('Enter','Enter',2);}else await click(button);
   await watchedRun(label);
   const state=await until(()=>ev(`(()=>{const e=${q(result)};return e&&e.dataset.status!=='idle'&&!${q(button)}?.disabled?{status:e.dataset.status,text:e.innerText}:null})()`),label+' result',100000);
   assert.equal(state.status,expect,label+': '+state.text);await idle(button,label);
   return state;
 }
 async function navLanguage(id,goal){await click(tid('code-language-'+id));await click(tid('code-goal-'+goal));await present(tid('code-tab-learn'));}
 async function task(id){await click(tid('code-tab-learn'));await click(tid('code-topic-'+id));await click(tid('code-open-practice'));await present('.cm-content');}
 async function topics(){await click('button','К списку тем');await present('.code-curriculum');}
 async function catalog(){for(let i=0;i<6;i++){
   if(await ev('Boolean(document.querySelector(".code-language-card"))'))return;
   const moved=await ev(String.raw`(()=>{const e=[...document.querySelectorAll('button')].find(e=>e.getClientRects().length&&!e.disabled&&/^(Все языки|К списку тем|К выбору \(|Назад к )/.test(e.textContent.trim()));if(!e)return false;e.scrollIntoView({block:'center'});e.click();return true;})()`);
   if(!moved)break;await wait(100);
 }throw Error('No programming language catalog');}
 await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:1280,height:950,deviceScaleFactor:1,mobile:false});
 await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
  const fetchActual=window.fetch.bind(window),fixture={id:'fixture_py_repeat',title:'Python: повторные проверки QA',author:'fixture',authorUserId:42,description:'Проверяем повторные запуски учебного кода.',category:'Программирование',keywords:['Python'],level:'Базовый',accent:'#11676a',isUserCreated:true,isServerBacked:true,revision:1,publishedRevision:1,status:'published',visibility:'public',updatedAt:'2027-01-01',learnersCount:0,modules:[{id:'m1',title:'Два упражнения',steps:[{id:'qa_py_1',title:'Число семь',type:'code',body:'Выведите 7.',lang:'python',starterCode:'print(7)',expectedOutput:'7'},{id:'qa_py_2',title:'Число девять',type:'code',body:'Выведите 9.',lang:'python',starterCode:'print(9)',expectedOutput:'9'}]}]};
  // Only ignore the Vite development HMR transport in this disposable page.
  // Other agents' source saves must not reload the UI during an observed run.
  const RealSocket=window.WebSocket;window.WebSocket=class extends RealSocket{constructor(url,protocols){if(protocols==='vite-hmr'||Array.isArray(protocols)&&protocols.includes('vite-hmr')){const socket=new EventTarget();Object.assign(socket,{readyState:RealSocket.OPEN,send(){},close(){}});queueMicrotask(()=>socket.dispatchEvent(new Event('open')));return socket;}super(url,protocols);}};
  window.__qaMode='';const actualTimeout=window.setTimeout,open=CacheStorage.prototype.open,digest=SubtleCrypto.prototype.digest;
  window.setTimeout=(fn,ms,...a)=>actualTimeout(fn,window.__qaMode&&ms===60000?1000:ms,...a);
  CacheStorage.prototype.open=function(...a){return window.__qaMode==='cache'?new Promise(()=>{}):open.apply(this,a)};
  SubtleCrypto.prototype.digest=function(...a){return window.__qaMode==='digest'?new Promise(()=>{}):digest.apply(this,a)};
  window.fetch=(input,init)=>{const u=new URL(typeof input==='string'?input:input.url??input,location.href);if(u.pathname==='/api/courses'&&u.searchParams.get('scope')==='public')return Promise.resolve(Response.json({courses:[fixture]}));if(u.pathname.startsWith('/api/'))return Promise.resolve(Response.json({},{status:503}));if(window.__qaMode==='fetch'&&u.pathname.includes('/pyodide/'))return new Promise(()=>{});return fetchActual(input,init);};
 })()`});
 await cmd('Page.navigate',{url:base.origin+'/#/learning'});await click('[data-track=code]');await click('.code-hub-feature');await present('.code-language-card');
 const data=await ev(`Promise.all([import('/src/data/programmingCurriculum.ts'),import('/src/data/petProjectsCatalog.ts'),import('/src/data/projectRoutes/python.ts')]).then(([a,b,c])=>({topics:a.PROGRAMMING_LANGUAGES.map(l=>({id:l.id,topics:l.topics})),goals:b.PET_PROJECTS_CATALOG,plans:c.PYTHON_PROJECT_ROUTES}))`);
 const topic=(lang,id)=>data.topics.find(l=>l.id===lang).topics.find(t=>t.id===id);
 const py=topic('python','py_vars');
 const legacyGoal='default:python';
 const section=process.env.SPRIQ_REPEAT_CASE;
 async function productRun(button,result,label){check(await enabled(button),label+' enabled');await watchRun(button);await click(button);await watchedRun(label);await until(()=>ev(`${q(result)}?.dataset.buildStatus==='ok'&&!${q(button)}?.disabled`),label+' real output',100000);await idle(button,label);}
 if(!section||section==='standalone'){
 await navLanguage('python',legacyGoal);await task(py.id);
 if(await ev('Boolean('+q(tid('route-standalone-toggle'))+')'))await click(tid('route-standalone-toggle'));
 await edit(py.solutionCode);
 for(let i=0;i<5;i++){await run(tid('code-check'),tid('code-check-result'),'pass','Python standalone repeated '+(i+1),i===2);check(await ev(`document.querySelector('.code-run-log')?.innerText.includes('Pyodide WASM')&&document.querySelector('.code-run-log')?.innerText.includes('exit 0')`),'Python actual pass '+(i+1));}
 await edit('print(');await run(tid('code-check'),tid('code-check-result'),'fail','Python syntax error');
 await edit('while True: pass');await run(tid('code-check'),tid('code-check-result'),'fail','Python timeout');
 await edit('while True: pass');await click(tid('code-check'));await until(async()=>!(await enabled(tid('code-check'))),'Python running');await click('button','Отменить проверку');await idle(tid('code-check'),'Python explicit cancel');
 await edit(py.solutionCode);await run(tid('code-check'),tid('code-check-result'),'pass','Python after cancel');
 await edit('while True: pass');await click(tid('code-check'));await edit(py.solutionCode);await idle(tid('code-check'),'Python edit cancels independent run');await run(tid('code-check'),tid('code-check-result'),'pass','Python after edit cancel');
 await edit('while True: pass');await click(tid('code-check'));await click('button.segmented-btn','Теория');await until(async()=>await frames()===0,'leaving practice terminates the runner');await click(tid('code-open-practice'));await edit(py.solutionCode);await run(tid('code-check'),tid('code-check-result'),'pass','Python after theory navigation');
 // New document, same saved exercise. Each injected API stall must visibly
 // finish (not leave the run button disabled) and a real second check must work.
 for(const fault of ['cache','fetch','digest']){
   await ev(`import('/src/services/pyodideRunner.ts').then(m=>caches.delete(m.PYODIDE_CACHE_NAME))`);
   await cmd('Page.reload',{ignoreCache:true});await present(tid('code-check'));await ev(`window.__qaMode=${j(fault)}`);
   await run(tid('code-check'),tid('code-check-result'),'review','Python injected '+fault+' deadline');
   await ev(`window.__qaMode=''`);await run(tid('code-check'),tid('code-check-result'),'pass','Python retry after '+fault+' deadline');
 }
 await topics();const other=topic('python','py_arithmetic_fundamentals_v2');await task(other.id);if(await ev('Boolean('+q(tid('route-standalone-toggle'))+')'))await click(tid('route-standalone-toggle'));await edit(other.solutionCode);await run(tid('code-check'),tid('code-check-result'),'pass','Python next lesson');
 await topics();await click(tid('code-tab-product'));await present('.project-product');
 await present(tid('project-run'));for(let i=0;i<5;i++)await productRun(tid('project-run'),tid('project-build-result'),'Python saved product repeated '+(i+1));
 }
 if(!section||section==='route'){
 await catalog();
 const plan=data.plans.find(p=>data.goals.python.some(g=>g.id===p.projectId));assert.ok(plan);
 await click(tid('code-language-python'));if(await ev('Boolean('+q(tid('code-change-goal'))+')'))await click(tid('code-change-goal'));await click(tid('code-goal-'+plan.projectId));await task(plan.milestones[0].topicIds[0]);await present(tid('route-check'));
 await edit(plan.milestones[0].reference);for(let i=0;i<5;i++){await run(tid('route-check'),tid('route-check-result'),'pass','Python project repeated '+(i+1));check(await ev(`document.querySelector('.route-terminal').innerText.includes('test_parse')&&document.querySelector('.route-terminal').innerText.includes('test_invalid')`),'Multiple authored project checks execute again '+(i+1));}
 await edit('def broken(:');await run(tid('route-check'),tid('route-check-result'),'fail','Python project syntax error');
 await edit('while True: pass');await run(tid('route-check'),tid('route-check-result'),'fail','Python project timeout');
 await edit('while True: pass');await click(tid('route-check'));await click('button','Отменить');await idle(tid('route-check'),'Python project cancel');await edit(plan.milestones[0].reference);await run(tid('route-check'),tid('route-check-result'),'pass','Python project retry');
 // Finish the actual cumulative route, not a seeded fake product.
 for(let i=1;i<plan.milestones.length;i++){
   await click(tid('route-next'));await present(tid('route-check'));await edit(plan.milestones[i].reference);await run(tid('route-check'),tid('route-check-result'),'pass','Python project stage '+(i+1));
 }
 await click(tid('route-open-product'));await present(tid('route-run'));await until(()=>ev("document.querySelector('[data-testid=route-build-result]')?.dataset.buildStatus==='ok'&&!document.querySelector('[data-testid=route-run]')?.disabled"),'explicit show-product actual preview',100000);await idle(tid('route-run'),'automatic preview');for(let i=0;i<5;i++)await productRun(tid('route-run'),tid('route-build-result'),'Python cumulative product repeated '+(i+1));
 await click(tid('route-integrated-check'));await until(()=>ev(`${q(tid('route-integration-result'))}?.dataset.checkStatus==='pass'`),'real route integration',100000);await idle(tid('route-integrated-check'),'Python integration');
 }
 if(!section||section==='sql-ts'){
 await catalog();
 for(const [lang,id] of [['sql','sql_select'],['typescript','ts_funcs']]){
   await navLanguage(lang,'default:'+lang);await task(id);if(await ev('Boolean('+q(tid('route-standalone-toggle'))+')'))await click(tid('route-standalone-toggle'));await edit(topic(lang,id).solutionCode);
   for(let i=0;i<5;i++)await run(tid('code-check'),tid('code-check-result'),'pass',lang+' repeated '+(i+1));
   await topics();await catalog();
 }
 }
 if(!section||section==='course'){
 await cmd('Page.navigate',{url:base.origin+'/#/custom_courses?course=fixture_py_repeat'});await present(tid('course-code-run'));await edit('print(7)');
 for(let i=0;i<5;i++)await run(tid('course-code-run'),tid('course-code-output'),'pass','Published Python exercise repeated '+(i+1),i===2);
 await edit('print(');await run(tid('course-code-run'),tid('course-code-output'),'fail','Published Python syntax error');
 await edit('while True: pass');await run(tid('course-code-run'),tid('course-code-output'),'fail','Published Python timeout');
 await edit('while True: pass');await click(tid('course-code-run'));await click(tid('course-code-cancel'));await idle(tid('course-code-run'),'Published Python cancel');
 await edit('print(7)');await run(tid('course-code-run'),tid('course-code-output'),'pass','Published Python after cancel');
 await edit('while True: pass');await click(tid('course-code-run'));await edit('print(7)');await idle(tid('course-code-run'),'Published Python edit cancels current check');await run(tid('course-code-run'),tid('course-code-output'),'pass','Published Python after edit');
 await edit('while True: pass');await click(tid('course-code-run'));await click('button','Следующий шаг');await edit('print(9)');await idle(tid('course-code-run'),'Published Python switching exercise cancels old run');await run(tid('course-code-run'),tid('course-code-output'),'pass','Published Python next exercise');
 }
 if(!section||section==='interview'){
   await cmd('Page.navigate',{url:base.origin+'/#/study_assistant'});await click('button.assistant-choice','Тренажёр собеседований');await present(tid('interview-specialization'));
   const choose=(id,value)=>ev(`(()=>{const e=${q(tid(id))};e.value=${j(value)};e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await choose('interview-specialization','it_python');await choose('interview-task-kind','code');await click(tid('interview-start'));await present('.cm-content');
   const sample=async(value,label)=>{await click('button','Пробный запуск');await until(()=>ev(`document.body.innerText.includes('Выполняется код')`),label+' running');await until(()=>ev(`document.querySelector('.iv-sample')?.innerText.includes(${j(value)})`),label+' actual terminal',100000);await until(()=>ev(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Пробный запуск')&&!b.disabled)`),label+' retry button');check(await frames()===0,label+' releases runtime frames');};
   await edit('print(7)');for(let i=0;i<5;i++)await sample('Выполнение завершено','Interview Python sample '+(i+1));
   await edit('print(');await sample('SyntaxError','Interview Python syntax');await edit('while True: pass');await sample('таймаут','Interview Python timeout');
   await edit('while True: pass');await click('button','Пробный запуск');await click('button','Отменить запуск');await edit('print(7)');await sample('Выполнение завершено','Interview Python recovery');
   check(await ev(`!document.querySelector('.tools-feedback')`),'sample run is unscored and never submits the exercise');
 }
 check(errors.length===0,'no uncaught page exceptions: '+errors.join('; '));
 console.log(JSON.stringify({passed:passed.length}));
}catch(error){try{console.error('BODY',await new Promise(resolve=>{const id=999999;ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.id===id)resolve(x.result?.result?.value);});ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression:'document.body.innerText.slice(-2800)',returnByValue:true}}));}));}catch{}throw error;}
finally{ws?.close();if(edge&&edge.exitCode===null)edge.kill();const temp=await fs.realpath(os.tmpdir()),target=await fs.realpath(dir);if(path.dirname(target)===temp&&path.basename(target).startsWith('spriq-repeat-qa-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});}
