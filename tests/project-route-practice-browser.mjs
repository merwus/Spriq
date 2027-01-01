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
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-route-practice-'));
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
 async function runBrowserRoute(lang){
   const plan=await openRoute(lang),index=0,first=plan.milestones[index];
   check(await ev("document.querySelector('[data-testid=route-practice]').dataset.milestoneId==="+j(first.id)),lang+' route starts at first milestone, not generic exercise');
   equal((await text()).trim(),first.starter.trim(),lang+' unsolved stage opens authored starter only');
   check(await ev("!document.querySelector('[data-testid=route-stage-picker]').open"),lang+' stage list defaults closed above the editor');
   async function togglePlanWithKeyboard(){await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await send('Input.dispatchKeyEvent',{type:'char',key:'Enter',code:'Enter',text:'\r',windowsVirtualKeyCode:13});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});}
   await ev("document.querySelector('[data-testid=route-stage-picker]>summary').focus()");await togglePlanWithKeyboard();
   check(await ev("document.querySelector('[data-testid=route-stage-picker]').open"),lang+' keyboard opens full plan');
   await togglePlanWithKeyboard();
   check((await routeState(lang,plan.projectId)).reviewedCount===0,lang+' no generated completion');
   for(const width of [320,390,1280])await fit(width,lang+' route practice');
   await click('route-standalone-toggle');const generic='.code-practice-shell .cm-content';
   await exists(generic);const legacy=lang==='python'?'# fixture independent draft':'// fixture independent draft';await edit(legacy,generic);
   await click('route-project-toggle');equal((await text()).trim(),first.starter.trim(),lang+' generic draft cannot overwrite stage');
   await click('route-milestone-'+plan.milestones.at(-1).id);await exists('[data-testid=route-practice]');
   check(await ev("document.querySelector('[data-testid=route-check]').disabled"),lang+' future stage blocked until actual prior snapshots');
   await click('route-milestone-'+first.id);
   const wrong=lang==='python'?'raise AssertionError("incorrect fixture")':'throw new Error("incorrect fixture");';
   await edit(wrong);await sleep(150);
   await send('Page.reload');await exists('[data-testid=route-practice]');
   await wait(async()=>(await text()).trim()===wrong,lang+' editor rehydration');
   equal((await text()).trim(),wrong,lang+' stage draft restored after reload');
   await click('route-check');const failed=await outcome();check(failed.status==='fail',lang+' wrong runtime rejected: '+failed.text);
   equal((await routeState(lang,plan.projectId)).reviewedCount,0,lang+' wrong code did not advance');
   await click('route-standalone-toggle');equal((await text(generic)).trim(),legacy,lang+' original standalone draft preserved');
   await click('route-project-toggle');equal((await text()).trim(),wrong,lang+' route draft preserved across toggle');
   for(let i=0;i<plan.milestones.length;i++){
     const stage=plan.milestones[i];await wait(()=>ev("document.querySelector('[data-testid=route-practice]')?.dataset.milestoneId==="+j(stage.id)),'stage '+stage.id);
     await edit(stage.reference);await click('route-check');const result=await outcome();
     check(result.status==='pass',lang+' real stage '+(i+1)+' passes: '+result.text);
     const state=await routeState(lang,plan.projectId);equal(state.completedCount,i+1,lang+' verified stage count '+(i+1));
     equal(state.activeSnapshots.at(-1).code.trim(),stage.reference.trim(),lang+' actual submitted source saved');
     if(i+1<plan.milestones.length)await click('route-next');
   }
   const final=await routeState(lang,plan.projectId);equal(final.reviewedCount,plan.milestones.length,lang+' real full route complete');
   check(final.files.every(f=>f.origin==='support'||f.origin==='user'),lang+' workspace contains actual files and explicit infrastructure');
   await click('route-open-product');await wait(()=>ev("!document.querySelector('[data-testid=route-practice]')&&!!document.querySelector('.project-product, .route-product, [data-testid=route-product]')"),'product opens');
   // A previous verified stage changes: retain history, revoke dependent active stamps.
   await navigateCatalog();await click('code-language-'+lang);await click('route-continue');await click('route-milestone-'+first.id);
   const amended=first.reference+'\n'+(lang==='python'?'# fixture revision':'// fixture revision');
   await edit(amended);await click('route-check');check((await outcome()).status==='pass',lang+' changed earlier valid solution reverified');
   const revised=await routeState(lang,plan.projectId);equal(revised.completedCount,1,lang+' downstream checks invalidated after upstream change');check(revised.history.length>plan.milestones.length&&revised.staleMilestoneIds.length===plan.milestones.length-1,lang+' history preserved while future stages stale');
 }
 await section('python',()=>runBrowserRoute('python'));
 await section('typescript',()=>runBrowserRoute('typescript'));
 await section('native',async()=>{
   const plan=await openRoute('go'),first=plan.milestones[0],second=plan.milestones[1];
   const input=first.reference+'\n// fixture original';
   await edit(input);
   await ev("(()=>{const create=URL.createObjectURL.bind(URL);URL.createObjectURL=b=>{if(b.type==='application/zip')window.fixtureZip=b.arrayBuffer().then(a=>Array.from(new Uint8Array(a)));return create(b)};const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download?.endsWith('.zip'))return;click.call(this)};return true})()");
   await click('route-export-draft');
   const bytes=await wait(()=>ev('window.fixtureZip||null'),'draft ZIP');
   const view=new DataView(Uint8Array.from(bytes).buffer),decoder=new TextDecoder(),entries={};let at=0;
   while(at+30<=view.byteLength&&view.getUint32(at,true)===0x04034b50){const size=view.getUint32(at+18,true),len=view.getUint16(at+26,true),extra=view.getUint16(at+28,true),name=decoder.decode(new Uint8Array(view.buffer,at+30,len));at+=30+len+extra;entries[name]=decoder.decode(new Uint8Array(view.buffer,at,size));at+=size;}
   equal(entries[first.path].trim(),input.trim(),'draft ZIP includes current exact learner source');
   check(Object.entries(entries).some(([p,c])=>p.startsWith('SPRIQ_STAGE_REVIEW')&&c.includes('НЕ ПРОВЕРЕН')&&c.includes('Команды запуска')),'draft ZIP includes unverified instructions');
   equal((await routeState('go',plan.projectId)).reviewedCount,0,'draft ZIP does not mark progress');
   await click('route-check');let result=await outcome();check(result.status==='unavailable', 'native unavailable is not pass');
   equal((await routeState('go',plan.projectId)).reviewedCount,0,'native offline no automatic saved result');
   confirmNext=false;await click('route-manual-review');equal((await routeState('go',plan.projectId)).reviewedCount,0,'cancelled self-review does not save');
   confirmNext=true;await click('route-manual-review');check((await outcome()).status==='manual','explicit manual result shown');
   let state=await routeState('go',plan.projectId);equal(state.reviewedCount,1,'manual stage unlocks next');equal(state.completedCount,0,'manual never counted automatic');
   await click('route-next');await wait(()=>ev("document.querySelector('[data-testid=route-practice]')?.dataset.milestoneId==="+j(second.id)),'native stage2');
   if(second.path===first.path){equal((await text()).trim(),input.trim(),'later revision starts from actual prior learner code, not reference');}
   check(await ev("!document.querySelector('[data-testid=route-check]').disabled"),'next manual stage can be checked');
   await edit(second.reference);await click('route-check');check((await outcome()).status==='unavailable','next native check unavailable honestly');
   await click('route-manual-review');check((await outcome()).status==='manual','second manual stage saved');
   state=await routeState('go',plan.projectId);equal(state.reviewedCount,2,'two manual snapshots saved');equal(state.completedCount,0,'manual count separate from verified');check(state.history.length>=2,'native actual revisions retained');
 });
 await section('custom',async()=>{
   await navigateCatalog();const base=await ev("import('/src/data/projectRoutes/index.ts').then(m=>m.getProjectRoutesForLanguage('typescript')[0])");
   const before=await routeState('typescript',base.projectId);
   await click('code-language-typescript');if(!await ev('!!document.querySelector("[data-testid=code-goal-picker]")'))await click('code-change-goal');
   await click('code-new-goal');
   for(const [id,value] of [['goal-title','Fixture custom calendar'],['goal-problem','Track study tasks and deadlines in a synthetic planner'],['goal-audience','Students in a fixture classroom'],['goal-interface','Offline browser report'],['goal-storage','Local JSON records'],['goal-architecture','Separate model, validation, report']])await setField(id,value);
   await setField('goal-route-template',base.projectId);await click('goal-save');
   await wait(()=>ev("!document.querySelector('[data-testid=goal-title]')&&!!document.querySelector('[data-testid=route-summary]')"),'custom template saved');
   check(await ev("document.querySelector('[data-testid=route-summary]').innerText.includes('Шаблон для своей цели')"),'custom goal explains template acceptance scope');
   const custom=await ev("Promise.all([import('/src/services/customPetProjectsStore.ts'),import('/src/data/projectRoutes/index.ts')]).then(([store,routes])=>routes.getCustomProjectRoute(store.getCustomPresetsForLang('typescript','guest').find(p=>p.title==='Fixture custom calendar')))");
   check(custom.projectId!==base.projectId&&custom.baseTemplateId===base.projectId,'custom template has separate stable project identity');
   const stateFor=()=>ev(`import('/src/services/projectRouteStore.ts').then(m=>m.getRouteState(${j(custom)},{learnerScope:'guest',projectId:${j(custom.projectId)}}))`);
   equal((await stateFor()).reviewedCount,0,'custom template does not inherit base project progress');
   await click('route-continue');equal((await text()).trim(),custom.milestones[0].starter.trim(),'custom route starts its own starter, not shared saved source');
   await edit(custom.milestones[0].reference);await click('route-check');check((await outcome()).status==='pass','custom route actually verifies inherited template contract');
   equal((await stateFor()).completedCount,1,'custom snapshot recorded only for custom goal');
   const other=await routeState('typescript',base.projectId);
   equal(other.revision,before.revision,'custom stage did not alter base route revision');
   equal(other.activeSnapshots,before.activeSnapshots,'custom stage did not overwrite base route snapshots');
 });
 console.log(JSON.stringify({checks:checks.length,passes:checks,failures,errors},null,2));
 assert.equal(failures.length,0);assert.equal(errors.length,0);
}catch(error){console.error(JSON.stringify({error:String(error),checks:checks.length,failures,errors,screen:await diagnostic?.().catch(()=>null)},null,2));process.exitCode=1;}
finally{ws?.close();edge?.kill();await server?.close();const resolved=path.resolve(dir);if(path.dirname(resolved)===path.resolve(tmpdir())&&path.basename(resolved).startsWith('spriq-route-practice-'))await fs.rm(resolved,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
