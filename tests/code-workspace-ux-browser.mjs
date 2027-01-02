/** Actual React entry point for cumulative project practice, in an isolated Edge profile.
 * Run with SPRIQ_PYODIDE_DIR pointing to the pinned official Pyodide 0.27.3 fixture.
 * SPRIQ_ROUTE_CASE=python|typescript|native optionally narrows the run.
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
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-code-workspace-'));
const pyDir=process.env.SPRIQ_PYODIDE_DIR;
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
 async function section(name,fn){if(process.env.SPRIQ_ROUTE_CASE&&process.env.SPRIQ_ROUTE_CASE!==name)return;const before=checks.length;try{await fn();console.log('PASS '+name+' '+(checks.length-before));}catch(error){failures.push({name,error:String(error),screen:await diagnostic().catch(()=>null)});console.error('FAIL '+name+' '+String(error));}}
 // UI geometry + user journey, measured against the actual React app.
 await section('workspace',async()=>{
   const plan=await openRoute('typescript'),stage=plan.milestones[0];
   const metrics=[];
   async function measure(kind,width,selectors){
     await fit(width,kind);
     const data=await ev('(()=>{window.scrollTo(0,0);const targets='+j(selectors)+';return Object.fromEntries(targets.map(s=>{const e=document.querySelector(s),r=e?.getBoundingClientRect();return [s,r?{x:Math.round(r.left),y:Math.round(r.top+window.scrollY),w:Math.round(r.width),h:Math.round(r.height)}:null]}))})()');
     metrics.push({kind,width,...data});
     if(process.env.SPRIQ_UX_SCREEN_DIR&&width!==320){
       await fs.mkdir(process.env.SPRIQ_UX_SCREEN_DIR,{recursive:true});
       const screenshot=await send('Page.captureScreenshot',{format:'png'});
       await fs.writeFile(path.join(process.env.SPRIQ_UX_SCREEN_DIR,kind.replaceAll(' ','-')+'-'+width+'.png'),Buffer.from(screenshot.data,'base64'));
     }
   }
   for(const width of [320,390,1280])await measure('project practice',width,['.code-context','.learning-lesson-nav','.route-practice-header','.route-stage-picker','.route-requirements','.route-editor-chrome','[data-testid=route-check]']);
   await click('route-standalone-toggle');
   for(const width of [320,390,1280])await measure('standalone practice',width,['.code-practice-shell','.code-practice-brief','.code-editor-chrome','[data-testid=code-check]']);
   await click('route-project-toggle');
   await navigateCatalog();await click('code-language-typescript');await click('code-tab-product');
   for(const width of [320,390,1280])await measure('product',width,['.project-product-head','.project-visual-head','.project-preview-pane','[data-testid=route-product-next]']);
   console.log(JSON.stringify({geometry:metrics}));
   // The layout is substantive, not simply hiding a control behind an extra scroll.
   for(const width of [320,390,1280]){
     const project=metrics.find(m=>m.kind==='project practice'&&m.width===width);
     const solo=metrics.find(m=>m.kind==='standalone practice'&&m.width===width);
     const product=metrics.find(m=>m.kind==='product'&&m.width===width);
     check(project['[data-testid=route-check]'].y<project['.route-editor-chrome'].y,'project check before editor '+width);
     check(solo['[data-testid=code-check]'].y<solo['.code-editor-chrome'].y,'standalone check before editor '+width);
     check(product['.project-preview-pane'].y<product['.project-product-head'].y,'actual preview before files/ZIP metadata '+width);
   }
   await click('route-product-next');await exists('[data-testid=route-practice]');
   await fit(320,'route editor mobile');
   await edit(stage.starter+'\n// unsaved fixture');
   await click('code-lesson-product');await exists('[data-testid=route-product-draft]');
   check(await ev('!document.querySelector("[data-testid=route-build-result]")'),'unverified draft never generates product or earns progress');
   await click('code-return-from-product');
   equal((await text()).trim(),(stage.starter+'\n// unsaved fixture').trim(),'return to exact stage preserves the draft');
   check(await ev("document.querySelector('[data-testid=route-practice]').dataset.milestoneId==="+j(stage.id)),'returns to exact checkpoint');
   check(await ev("document.activeElement?.classList.contains('code-lesson')"),'keyboard focus restored to lesson area');
   check(await ev("!document.querySelector('.route-task-criteria').open"),'detailed criteria default closed');
   await ev("document.querySelector('.route-task-criteria>summary').click()");
   check(await ev("document.querySelector('.route-task-criteria').open&&document.querySelector('.route-task-criteria li').innerText.length>0"),'criteria remain reachable');
   await ev("document.querySelector('.route-task-criteria>summary').click()");
   await click('route-standalone-toggle');const solo='.code-practice-shell .cm-content';await exists(solo);
   await ev("document.querySelector('.code-mode-picker>summary').click()");await click('code-practice-mode-blank');await edit('// standalone fixture',solo);
   await ev("document.querySelector('.code-mode-picker>summary').click()");await click('code-practice-mode-build');
   await ev("document.querySelector('.code-mode-picker>summary').click()");await click('code-practice-mode-blank');
   equal((await text(solo)).trim(),'// standalone fixture','mode chooser keeps independent draft');
   await click('route-project-toggle');
   for(let index=0;index<plan.milestones.length;index++){
     const milestone=plan.milestones[index];
     await edit(milestone.reference);await click('route-check');check((await outcome()).status==='pass','real TypeScript stage '+(index+1));
     if(index===0){
       await click('route-check');check((await outcome()).status==='pass','check control repeats immediately');
       await click('route-open-product');await exists('[data-testid=route-product]');
       check((await routeState('typescript',plan.projectId)).completedCount===1,'opening partial product does not fabricate later progress');
       await click('code-return-from-product');await exists('[data-testid=route-practice]');
       equal((await text()).trim(),milestone.reference.trim(),'checked code preserved after product roundtrip');
     }
     if(index+1<plan.milestones.length)await click('route-next');
     else await click('route-open-product');
   }
   await exists('[data-testid=route-product]');
   await wait(()=>ev("document.querySelector('[data-testid=route-build-result]')?.dataset.buildStatus==='ok'"),'actual result of explicit show-product action',90000);
   check(await ev("!!document.querySelector('[data-testid=project-static-html], [data-testid=project-json-table], [data-testid=project-sql-table], [data-testid=project-display-output]')"),'actual artifact rendered in the visual pane immediately after checked route');
   await click('route-run');
   await wait(()=>ev("document.querySelector('[data-testid=route-build-result]')?.dataset.buildStatus==='ok'&&!document.querySelector('[data-testid=route-run]').disabled"),'repeat product run',90000);
   for(const width of [320,390,1280])await fit(width,'finished artifact');
   await ev("document.documentElement.dataset.theme='dark';true");await fit(390,'finished artifact dark');
   await click('code-return-from-product');await exists('[data-testid=route-practice]');
   equal((await text()).trim(),plan.milestones.at(-1).reference.trim(),'final product roundtrip returns exact verified source');
   check(await ev("!document.querySelector('.route-practice-grid').getAnimations().some(a=>a.effect.getTiming().iterations===Infinity)"),'no perpetual practice animation');

 });
 console.log(JSON.stringify({checks:checks.length,passes:checks,failures,errors},null,2));
 assert.equal(failures.length,0);assert.equal(errors.length,0);
}catch(error){console.error(JSON.stringify({error:String(error),checks:checks.length,failures,errors,screen:await diagnostic?.().catch(()=>null)},null,2));process.exitCode=1;}
finally{ws?.close();edge?.kill();await server?.close();const resolved=path.resolve(dir);if(path.dirname(resolved)===path.resolve(tmpdir())&&path.basename(resolved).startsWith('spriq-code-workspace-'))await fs.rm(resolved,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
