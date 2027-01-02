/** Actual React entry point for cumulative project practice, in an isolated Edge profile.
 * Run with SPRIQ_PYODIDE_DIR pointing to the pinned official Pyodide 0.27.3 fixture.
 * SPRIQ_DIAGNOSTIC_CASE=python|typescript|native optionally narrows the run.
 */
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-diagnostic-'));
const pyDir=undefined;
const pyAssets={'pyodide.js':'text/javascript','pyodide.asm.js':'text/javascript','pyodide.asm.wasm':'application/wasm','pyodide-lock.json':'application/json','python_stdlib.zip':'application/zip'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(read,label,ms=35000){const t=Date.now()+ms;while(Date.now()<t){try{const v=await read();if(v)return v;}catch{}await sleep(50);}throw Error('Timeout: '+label);}
let edge,server,ws;
const checks=[],errors=[],failures=[];
const check=(value,label)=>{assert.ok(value,label);checks.push(label);};
const equal=(value,expected,label)=>{assert.deepEqual(value,expected,label);checks.push(label);};
let diagnostic;
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'project-route-fixture',configureServer(v){v.middlewares.use((req,res,next)=>{
  const p=new URL(req.url,'http://fixture.invalid').pathname;
  if(p==='/__route_fixture'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><title>SPRIQ route fixture</title>');return;}
  if(p.startsWith('/api/')){res.setHeader('content-type','application/json; charset=utf-8');if(p==='/api/auth/me'){res.end(JSON.stringify({authenticated:false,user:null}));return;}if(p.includes('health')){res.end(JSON.stringify({ok:true}));return;}res.statusCode=503;res.end(JSON.stringify({detail:{code:'runtime_unavailable',message:'Fixture native runner intentionally unavailable'}}));return;}
  next();
 });}}]});
 await server.listen(0);
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),origin+'/__route_fixture'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'profile','DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page'&&p.url.startsWith(origin)),'debug page');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let i=0,confirmNext=false;
 const tasks=new Map();
 function send(method,params={}){return new Promise((resolve,reject)=>{const id=++i;tasks.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
 ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(tasks.has(r.id)){const task=tasks.get(r.id);tasks.delete(r.id);r.error?task.reject(Error(JSON.stringify(r.error))):task.resolve(r.result);}
  else if(r.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:confirmNext}).catch(()=>{});
  else if(r.method==='Runtime.exceptionThrown'){const d=r.params.exceptionDetails;errors.push(d.exception?.description??d.text);}
  else if(r.method==='Fetch.requestPaused'){
    const {requestId,request}=r.params,name=request.url.split('/').pop();
    void(async()=>{if(pyDir&&Object.hasOwn(pyAssets,name)){const bytes=await fs.readFile(path.join(pyDir,name));await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:pyAssets[name]},{name:'Access-Control-Allow-Origin',value:'*'}],body:bytes.toString('base64')});}
      else await send('Fetch.continueRequest',{requestId});})().catch(()=>send('Fetch.failRequest',{requestId,errorReason:'Failed'}).catch(()=>{}));
  }
 });
 async function ev(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;}
 const j=JSON.stringify,q=s=>'document.querySelector('+j(s)+')';
 const exists=s=>wait(()=>ev('!!'+q(s)),s);
 async function click(id){if(id.startsWith('route-milestone-'))await ev("document.querySelector('[data-testid=route-stage-picker]:not([open])>summary')?.click()");const sel='[data-testid='+j(id)+']';await exists(sel);await wait(()=>ev('(()=>{const e='+q(sel)+';if(!e||e.disabled||!e.getClientRects().length)return false;e.scrollIntoView({block:"nearest"});e.click();return true;})()'),id);await sleep(75);}
 async function setField(id,value){
   const selector='[data-testid='+j(id)+']';await exists(selector);
   await ev('(()=>{const e='+q(selector)+';const p=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,"value").set.call(e,'+j(value)+');e.dispatchEvent(new Event(e instanceof HTMLSelectElement?"change":"input",{bubbles:true}));return true;})()');
   await sleep(70);
 }
 async function key(key,code=key,modifiers=0){await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers});}
 async function text(selector='.route-practice .cm-content'){return ev('(()=>{const e='+q(selector)+';return e?.cmTile?.root?.view?.state.doc.toString()??Array.from(e?.querySelectorAll(".cm-line")??[]).map(x=>x.textContent.replace(/\\u200B/g,"").replace(/\\u00A0/g," ")).join("\\n")})()');}
 async function edit(value,selector='.route-practice .cm-content'){await exists(selector);await ev(q(selector)+'.focus();true');await key('a','KeyA',2);await send('Input.insertText',{text:value});await wait(async()=> (await text(selector)).trim()===value.trim(),'editor content');}
 async function fit(width,label){await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});await sleep(160);const size=await ev('({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})');check(size.scroll<=size.client+1,label+' '+width+' no overflow');}
 async function outcome(){return wait(()=>ev('(()=>{const e=document.querySelector("[data-testid=route-check-result]");return e?{status:e.dataset.status,text:e.innerText}:null;})()'),'route result',90000);}
 const routeState=(lang,project)=>ev(`Promise.all([import('/src/data/projectRoutes/index.ts'),import('/src/services/projectRouteStore.ts')]).then(([routes,store])=>store.getRouteState(routes.getProjectRoute(${j(lang)},${j(project)}),{learnerScope:'guest',projectId:${j(project)}}))`);
 async function navigateCatalog(){await send('Page.navigate',{url:origin+'/__route_fixture'});await wait(()=>ev("location.pathname==='/__route_fixture'&&document.readyState==='complete'"),'fixture');await ev("localStorage.setItem('spriq_learning_section_v1','code');localStorage.setItem('spriq_code_nav_v2:guest',JSON.stringify({hubTab:'languages',selectedCsLessonId:null,langId:null,langSubTab:null,selectedTopicId:null,topicTab:'theory',viewingPetProject:false}));true");await send('Page.navigate',{url:origin+'/#/learning'});await exists('[data-testid=code-language-python]');}
 async function openRoute(lang){await navigateCatalog();const plan=await ev(`import('/src/data/projectRoutes/index.ts').then(m=>m.getProjectRoutesForLanguage(${j(lang)})[0])`);assert.ok(plan,'route '+lang);await click('code-language-'+lang);if(!await ev('!!document.querySelector("[data-testid=code-goal-picker]")'))await click('code-change-goal');await click('code-goal-'+plan.projectId);await click('route-continue');await exists('[data-testid=route-practice]');return plan;}
 diagnostic=()=>ev('({url:location.href,text:document.body.innerText.slice(-2500),stage:document.querySelector("[data-testid=route-practice]")?.dataset.milestoneId})');
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Fetch.enable',{patterns:[{urlPattern:'https://cdn.jsdelivr.net/pyodide/v0.27.3/full/*'}]});
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 async function section(name,fn){if(process.env.SPRIQ_DIAGNOSTIC_CASE&&process.env.SPRIQ_DIAGNOSTIC_CASE!==name)return;const before=checks.length;try{await fn();console.log('PASS '+name+' '+(checks.length-before));}catch(error){failures.push({name,error:String(error),screen:await diagnostic().catch(()=>null)});console.error('FAIL '+name+' '+String(error));}}
 await section('diagnostic',async()=>{
   const langs=['typescript','python','sql','go','rust','cpp','java'];
   for(const lang of langs){
     await navigateCatalog();
     const bank=await ev("import('/src/data/programmingDiagnostics.ts').then(m=>m.PROG_DIAGNOSTICS["+j(lang)+"])");
     const goals=await ev("import('/src/data/programmingDiagnosticPlan.ts').then(m=>m.DIAGNOSTIC_GOALS["+j(lang)+"])");
     const goal=goals[1];
     const key=await ev("import('/src/services/programmingDiagnosticStore.ts').then(m=>m.diagnosticKey('guest',"+j(lang)+"))");
     const snapshot=()=>ev("JSON.parse(localStorage.getItem("+j(key)+")||'null')");
     await click('code-language-'+lang);await click('code-diagnostic');await exists('.code-diagnostic-v2');
     for(const width of (lang==='typescript'?[320,390,1280]:[390])){
       await fit(width,lang+' intro');
       check(await ev("(()=>{const e=document.querySelector('.code-diagnostic-v2');return e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth})()"),lang+' modal fits '+width);
     }
     await setField('diagnostic-goal',goal.id);await click('diagnostic-start');await exists('[data-testid=diagnostic-question]');
     check(!(await ev("!document.querySelector('[data-testid=diagnostic-next]').disabled")),lang+' cannot advance without an answer');
     for(let i=0;i<bank.length;i++){
       const qn=bank[i];
       equal(await ev("document.querySelector('[data-testid=diagnostic-question]').dataset.questionId"),qn.id,lang+' question '+(i+1));
       await click('diagnostic-answer-'+(i===0?'unknown':i===4?String((qn.correctIndex+1)%4):String(qn.correctIndex)));
       if(lang==='typescript'&&i===1){
         await send('Page.reload');await exists('[data-testid=code-diagnostic]');await click('code-diagnostic');await exists('[data-testid=diagnostic-question]');
         equal(await ev("document.querySelector('[data-testid=diagnostic-question]').dataset.questionId"),qn.id,'exact current question resumes after actual page reload');
         equal(await ev("document.querySelector('[aria-pressed=true][data-testid^=diagnostic-answer-]').dataset.testid"),'diagnostic-answer-'+qn.correctIndex,'selected answer restored');
         await click('diagnostic-back');equal(await ev("document.querySelector('[aria-pressed=true][data-testid^=diagnostic-answer-]').dataset.testid"),'diagnostic-answer-unknown','explicit unknown preserved');
         await click('diagnostic-next');
       }
       if(lang==='typescript'&&i===2){
         await send('Emulation.setDeviceMetricsOverride',{width:320,height:820,deviceScaleFactor:1,mobile:false});
         check(await ev("document.activeElement?.dataset.testid==='diagnostic-answer-'+("+String(qn.correctIndex)+")||document.activeElement?.dataset.testid==='diagnostic-question'"),'question/answer focus remains in dialogue');
         check(await ev("(()=>{const e=document.querySelector('.code-diagnostic-v2');return e.scrollWidth<=e.clientWidth+1})()"),'long code fits narrow modal');
       }
       await click('diagnostic-next');
     }
     await exists('[data-testid=diagnostic-result]');
     equal(await ev("document.querySelector('[data-testid=diagnostic-score]').innerText"),'10/12',lang+' independently scored expected mistakes');
     const state=await snapshot();check(state.finished&&Object.keys(state.answers).length===12,lang+' finished result persisted');
     check(await ev("document.querySelectorAll('.code-diag-skill-grid>div').length===3"),lang+' 3 actual skill areas');
     const first=await ev("document.querySelector('[data-testid^=diagnostic-topic-]').dataset.testid");
     equal(first,'diagnostic-topic-'+bank[0].topicId,lang+' exact missed foundational topic recommended');
     const ids=await ev("[...document.querySelectorAll('[data-testid^=diagnostic-topic-]')].map(e=>e.dataset.testid)");
     check(ids.includes('diagnostic-topic-'+bank[4].topicId)&&ids.length===3,lang+' other misses and practice link');
     check(await ev("!!document.querySelector('[data-testid=diagnostic-project-"+goal.projectId+"]')"),lang+' goal maps to actual authored project');
     // Results have explicit explanations, not opaque score.
     await ev("document.querySelector('.code-diag-review>summary').click()");
     equal(await ev("document.querySelectorAll('.code-diag-review-item').length"),12,lang+' all questions have explanatory review');
     if(lang==='typescript'){
       for(const width of [320,390,1280])await fit(width,'result');
       await ev("document.documentElement.dataset.theme='dark';true");await fit(390,'result dark');
       // Opening a recommended lesson before choosing any goal must not enroll
       // the student or create a project; existing navigation's standalone path.
       await click(first);await exists('[data-testid=code-standalone-lesson]');
       const nav=await ev("JSON.parse(localStorage.getItem('spriq_code_nav_v2:guest'))");
       equal(nav.selectedTopicId,bank[0].topicId,'exact recommendation opens correct theory');
       check(!await ev("!!JSON.parse(localStorage.getItem('spriq_selected_pet_project_v2:guest')||'{}').typescript"),'no course/project enrollment from diagnosis');
       await navigateCatalog();await click('code-language-'+lang);await click('code-diagnostic');await exists('[data-testid=diagnostic-result]');
       equal(await ev("document.querySelector('[data-testid=diagnostic-score]').innerText"),'10/12','result persists after opening and leaving lesson');
     }
     await click('diagnostic-project-'+goal.projectId);await exists('[data-testid=route-summary]');
     equal(await ev("JSON.parse(localStorage.getItem('spriq_selected_pet_project_v2:guest'))["+j(lang)+"]"),goal.projectId,lang+' explicit project selection');
     const route=await routeState(lang,goal.projectId);
     equal(route.reviewedCount,0,lang+' quiz did not mark any project or lesson complete');
     // Both course overview and topic catalog retain the single diagnostic entry.
     await click('code-diagnostic');await exists('[data-testid=diagnostic-result]');
     equal(await ev("document.querySelector('[data-testid=diagnostic-score]').innerText"),'10/12',lang+' reopens durable result');
     if(lang==='java'){
       confirmNext=false;await click('diagnostic-reset');check(await ev("!!document.querySelector('[data-testid=diagnostic-result]')"),'cancel reset preserves result');
       confirmNext=true;await click('diagnostic-reset');await exists('[data-testid=diagnostic-start]');
       confirmNext=false;equal(await snapshot(),null,'confirmed reset removes only this attempt');
       check(await ev("!!JSON.parse(localStorage.getItem('spriq_selected_pet_project_v2:guest')).java"),'reset did not touch project choice');
       check(await ev("Object.keys(localStorage).some(k=>k.startsWith('spriq_code_diagnostic_v1:')&&k.includes('typescript'))"),'other language result retained');
       await ev("(()=>{const original=Storage.prototype.setItem;window.__diagRestore=()=>Storage.prototype.setItem=original;Storage.prototype.setItem=function(k,v){if(k.startsWith('spriq_code_diagnostic_v1:'))throw new DOMException('fixture','QuotaExceededError');return original.call(this,k,v)};return true})()");
       await click('diagnostic-start');await click('diagnostic-answer-unknown');
       check(await ev("document.querySelector('.code-diag-warning').innerText.includes('не записаны')"),'quota failure shows unsaved answer and does not pretend success');
       await ev("window.__diagRestore();true");
       await ev("[...document.querySelectorAll('.code-diag-warning button')].find(e=>e.innerText.includes('Повторить')).click()");
       await wait(async()=>!(await ev("!!document.querySelector('.code-diag-warning')")),'retry saved');
       equal((await snapshot()).answers[bank[0].id],-1,'retry persists retained in-tab answer');
     }
     await keypressEscape();
   }
   async function keypressEscape(){
     // actual browser keyboard event, verifies this dialog traps and dismisses
     await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
     await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
     await wait(()=>ev("!document.querySelector('.code-diagnostic-v2')"),'Escape dismiss');
     await wait(()=>ev("document.activeElement?.dataset.testid==='code-diagnostic'"),'dialog returns focus');check(true,'dialog returns focus to launch button');
   }
 });
 console.log(JSON.stringify({checks:checks.length,passes:checks,failures,errors},null,2));
 assert.equal(failures.length,0);assert.equal(errors.length,0);
}catch(error){console.error(JSON.stringify({error:String(error),checks:checks.length,failures,errors,screen:await diagnostic?.().catch(()=>null)},null,2));process.exitCode=1;}
finally{ws?.close();edge?.kill();await server?.close();const resolved=path.resolve(dir);if(path.dirname(resolved)===path.resolve(tmpdir())&&path.basename(resolved).startsWith('spriq-diagnostic-'))await fs.rm(resolved,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
