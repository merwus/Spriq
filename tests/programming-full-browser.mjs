// Real programming entry point, isolated Edge and API fixture. No user DB/profile.
// Native toolchains are intentionally not mocked as passing; unsupported/offline must not solve.
// JS/TS/SQL and (when verified local or CDN assets are available) Python execute the real browser runtime.
// Optional SPRIQ_PYODIDE_DIR points to the five untouched official 0.27.3 release files.
// Browser's production SRI validation is still enforced. SPRIQ_PROGRAMMING_CASE filters test groups.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-programming-full-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=16000){const t=Date.now()+ms;while(Date.now()<t){try{const v=await f();if(v)return v;}catch{}await sleep(60);}throw Error('Timeout: '+label);}
let edge,server,ws,account=null,serial=0;
const accounts=new Map([71,72].map(id=>[id,{user:{id,username:'QA Account '+id,email:'fixture-'+id+'@example.invalid',role:'user',isPro:false,avatarColor:'#075b59',createdAt:'2026-01-01'},state:{codeSolvedIds:[],csSolvedIds:[],mathSolved:id,mathCorrect:10},revision:'v0',writes:0}]));
const apiCalls=[],checks=[],failures=[],skips=[],runtimeErrors=[];
const selected=process.env.SPRIQ_PROGRAMMING_CASE;
// Optional untouched official 0.27.3 files, not a simulator. Useful offline.
const pyodideDir=process.env.SPRIQ_PYODIDE_DIR;
const pyAssets={'pyodide.js':'text/javascript','pyodide.asm.js':'text/javascript','pyodide.asm.wasm':'application/wasm','pyodide-lock.json':'application/json','python_stdlib.zip':'application/zip'};
let offlinePython=false;
const check=(condition,label)=>{assert.ok(condition,label);checks.push(label);};
const equal=(actual,expected,label)=>{assert.deepEqual(actual,expected,label);checks.push(label);};
async function readJson(req){let raw='';for await(const chunk of req)raw+=chunk;return raw?JSON.parse(raw):{};}
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'programming-full-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  const u=new URL(req.url,'http://fixture.invalid'),p=u.pathname;
  const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
  if(p==='/__programming_fixture'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><title>SPRIQ programming QA</title>');return;}
  if(!p.startsWith('/api/')){next();return;}
  apiCalls.push({path:p,method:req.method,account});
  const a=account===null?null:accounts.get(account);
  if(p==='/api/auth/me'){json({authenticated:!!a,user:a?.user??null});return;}
  if(p==='/api/auth/logout'){account=null;json({ok:true});return;}
  if(p==='/api/user/progress'){
    if(!a){json({detail:'fixture requires login'},401);return;}
    if(req.method==='GET'){json({userId:a.user.id,progress:{state:a.state,updatedAt:a.revision}});return;}
    const body=await readJson(req);if(body.userId!==a.user.id||body.expectedUpdatedAt!==a.revision){json({detail:'revision conflict'},409);return;}
    a.state=body.state;a.revision='v'+(++a.writes);json({updatedAt:a.revision});return;
  }
  // No synthetic success for generated hints/native compilers/chat.
  // Local fallback (if offered) has to transparently represent it.
  json({detail:{code:'runtime_unavailable',message:'Fixture server runtime intentionally unavailable'}},503);
 });}}]});
 await server.listen(0);
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'browser'),origin+'/__programming_fixture'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'browser','DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'&&x.url.startsWith(origin)),'debug target');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let seq=0;const commands=new Map();
 ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(commands.has(r.id)){const c=commands.get(r.id);commands.delete(r.id);r.error?c.reject(Error(JSON.stringify(r.error))):c.resolve(r.result);}
  else if(r.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:confirmNext}).catch(()=>{});
  else if(r.method==='Fetch.requestPaused'){
    const {requestId,request}=r.params;
    const name=request.url.split('/').pop();
    void (async()=>{
      if(offlinePython){await send('Fetch.failRequest',{requestId,errorReason:'InternetDisconnected'});return;}
      if(pyodideDir&&Object.hasOwn(pyAssets,name)){
        const asset=await fs.readFile(path.join(pyodideDir,name));
        await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:pyAssets[name]},{name:'Access-Control-Allow-Origin',value:'*'}],body:asset.toString('base64')});return;
      }
      await send('Fetch.continueRequest',{requestId});
    })().catch(async()=>{try{await send('Fetch.failRequest',{requestId,errorReason:'Failed'})}catch{}});
  }
  else if(r.method==='Runtime.exceptionThrown'){const d=r.params.exceptionDetails;runtimeErrors.push(d.exception?.description??d.text);}
 });
 function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;commands.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
 let confirmNext=false;
 async function ev(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??JSON.stringify(r.exceptionDetails));return r.result.value;}
 const j=JSON.stringify;
 const q=s=>'document.querySelector('+j(s)+')';
 const exists=s=>wait(()=>ev('!!'+q(s)),s);
 const body=()=>ev("document.body.innerText");
 const fit=async(label)=>{const size=await ev("({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})");check(size.scroll<=size.width+1,label+' viewport '+size.width+' / scroll '+size.scroll);};
 const resize=async(width,height=900)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(150);};
 async function click(selector,text='',exact=false,ms=16000){
  await wait(()=>ev('(()=>{const e=[...document.querySelectorAll('+j(selector)+')].find(x=>x.getClientRects().length&&!x.disabled&&('+exact+'?x.textContent.trim()==='+j(text)+':x.textContent.includes('+j(text)+')));if(!e)return false;e.scrollIntoView({block:"nearest"});e.click();return true})()'),selector+' '+text,ms);await sleep(80);
 }
 async function byId(id,fallback='button',text='',exact=false){if(id.startsWith('code-practice-mode-'))await ev("document.querySelector('.code-mode-picker:not([open])>summary')?.click()");if(await ev('!!'+q('[data-testid="'+id+'"]')))return click('[data-testid="'+id+'"]');return click(fallback,text,exact);}
 async function setField(selector,value){await exists(selector);await ev('(()=>{const e='+q(selector)+';const p=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,"value").set.call(e,'+j(value)+');e.dispatchEvent(new Event(e instanceof HTMLSelectElement?"change":"input",{bubbles:true}));return true;})()');await sleep(80);}
 async function key(key,code=key,modifiers=0){await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers});}
 async function editorText(){return ev('Array.from(document.querySelectorAll(".code-practice-shell .cm-content .cm-line")).map(x=>x.textContent.replace(/\\u200B/g,"").replace(/\\u00A0/g," ")).join("\\n")');}
 async function code(value){await exists('.code-practice-shell .cm-content');await ev(q('.code-practice-shell .cm-content')+'.focus();true');await key('a','KeyA',2);await send('Input.insertText',{text:value});try{await wait(async()=> (await editorText()).trim()===value.trim(),'CodeMirror replacement',6000);}catch(e){throw Error(String(e)+' expected '+JSON.stringify(value.slice(0,400))+' actual '+JSON.stringify((await editorText()).slice(0,400)));}}
 async function outcome(){return wait(()=>ev('(()=>{const t=document.querySelector("[data-testid=code-check-result]");if(t)return {status:t.dataset.status,text:t.innerText};const e=document.querySelector(".code-practice-shell .learning-feedback-enter[role=status]");return e?{status:e.classList.contains("learning-success")?"pass":"fail",text:e.innerText}:null;})()'),'check result',65000);}
 async function run(value,keyboard=false){await code(value);await wait(()=>ev('!document.querySelector("[data-testid=code-check-result]") || document.querySelector("[data-testid=code-check-result]").dataset.status==="idle"'),'previous result cleared',7000).catch(()=>{});if(keyboard)await key('Enter','Enter',2);else await byId('code-check','.code-editor-actions button.btn-primary');return outcome();}
 async function state(){return ev('JSON.parse(localStorage.getItem('+j(account===null?'spriq_app_state_v1':'spriq_account_progress_v1_'+account)+')||"{}")'+(account===null?'':'.state??{}'));}
 async function noSolve(id,label){await sleep(750);const s=await state();check(!(s.codeSolvedIds??[]).includes(id),label+' no solved id');}
 async function solved(id,label){await wait(async()=> (await state()).codeSolvedIds?.includes(id),label+' persisted solved ID');check(true,label+' persisted solved ID');}
 async function start({reset=false}={}){
  await send('Page.navigate',{url:origin+'/__programming_fixture?serial='+(++serial)});await wait(()=>ev("location.pathname==='/__programming_fixture'&&document.readyState==='complete'"),'fixture blank');
  if(reset){await ev('localStorage.clear();sessionStorage.clear();true');}
  await send('Page.navigate',{url:origin+'/?programmingQA='+(++serial)+'#/learning'});
  await wait(()=>ev("document.readyState==='complete'&&!!document.querySelector('.learning-workspace')"),'Learning entry',30000);
  if(account!==null){
    await wait(()=>ev('!!localStorage.getItem('+j('spriq_account_progress_v1_'+account)+')'),'account progress loaded');
    await wait(()=>ev("document.body.innerText.includes("+j('QA Account '+account)+") || document.querySelector('.profile-chip')?.getAttribute('aria-label')==='Профиль'"),'fixture account UI loaded');
   }else await wait(()=>ev("document.querySelector('.profile-chip')?.getAttribute('aria-label')==='Гостевой профиль и вход'"),'guest UI loaded');
 }
 async function hub(){
  if(await ev("!!document.querySelector('.code-hub-feature')"))return;
  if(await ev("!!document.querySelector('button[data-track=code]')")){await click('button[data-track=code]');}
  for(let i=0;i<6;i++){
   if(await ev("!!document.querySelector('.code-hub-feature')"))return;
   const back=await ev("(()=>{const a=[...document.querySelectorAll('button')].find(b=>b.getClientRects().length&&/^(К разделам программирования|Все языки|К списку тем|К выбору \\(|Назад к |К списку \\()/u.test(b.textContent.trim()));if(a){a.click();return true}return false})()");
   if(!back)break;await sleep(130);
  }
  await exists('.code-hub-feature');
 }
 async function catalog(){await hub();await click('.code-hub-feature');await exists('.code-language-card');}
 let langs,goals,sections,contracts;
 async function openLang(lang,goalIndex=0,{pick=true}={}){
  await catalog();await byId('code-language-'+lang.id,'.code-language-card',lang.name);
  await wait(()=>ev("!!document.querySelector('[data-testid=code-goal-picker], [data-testid=code-tab-learn]')||document.body.innerText.includes('Выберите целевой')||document.body.innerText.includes('Полный курс')"),lang.id+' goal/workspace');
  if(pick&&await ev("document.body.innerText.includes('Выберите целевой') || !!document.querySelector('[data-testid=code-goal-"+goals[lang.id][goalIndex].id+"]')")){await byId('code-goal-'+goals[lang.id][goalIndex].id,'.card-interactive',goals[lang.id][goalIndex].title);}
 }
 async function tab(name){await byId('code-tab-'+name,'button.segmented-btn, button.card-interactive',({learn:'Обучение',progress:'Прогресс',product:'Продукт'})[name]);}
 async function standalonePractice(){
   await wait(()=>ev("!!document.querySelector('.code-practice-shell .cm-content,[data-testid=route-standalone-toggle]')"),'practice surface');
   if(await ev("!!document.querySelector('[data-testid=route-standalone-toggle]')"))await byId('route-standalone-toggle');
   await exists('.code-practice-shell .cm-content');
 }
 async function topic(t){await tab('learn');await byId('code-topic-'+t.id,'button.code-topic-row',t.title);await exists('.code-theory-sheet');check((await body()).includes(t.title),t.id+' theory reachable');await byId('code-open-practice','button.segmented-btn','Практика',true);await standalonePractice();}
 async function backTopics(){await click('button','К списку тем');await exists('.code-curriculum');}
 async function chooseGoal(){if(await ev('!!'+q('[data-testid=code-goal-picker]')))return;await byId('code-change-goal','button.card-interactive','Изменить целевой продукт');await wait(()=>ev("document.body.innerText.includes('Выберите целевой') || !!document.querySelector('[data-testid=code-new-goal]')"),'goal picker');}
 async function captureZip(){
   await ev("(()=>{window.__programmingZips=[];const orig=URL.createObjectURL;URL.createObjectURL=function(b){if(b?.type==='application/zip')window.__programmingZips.push(b);return orig.call(this,b)};document.addEventListener('click',e=>{if(e.target instanceof HTMLAnchorElement&&e.target.download?.endsWith('.zip'))e.preventDefault()},true);return true})()");
   await click('button','Скачать ZIP');const bytes=await wait(()=>ev("window.__programmingZips[0]?.arrayBuffer().then(a=>Array.from(new Uint8Array(a)))"),'download zip blob');
   let off=0;const data=new Uint8Array(bytes),dv=new DataView(data.buffer),dec=new TextDecoder(),entries={};
   while(off+30<=data.length&&dv.getUint32(off,true)===0x04034b50){const method=dv.getUint16(off+8,true),size=dv.getUint32(off+18,true),len=dv.getUint16(off+26,true),extra=dv.getUint16(off+28,true);check(method===0,'export uses readable ZIP file entries');const start=off+30+len+extra,name=dec.decode(data.subarray(off+30,off+30+len));check(!name.startsWith('/')&&!name.includes('..')&&!name.includes('\\'),'safe relative ZIP entry '+name);entries[name]=dec.decode(data.subarray(start,start+size));off=start+size;}
   check(Object.keys(entries).length>=2,'real ZIP includes code and README');return entries;
 }
 async function section(name,fn){if(selected&&!name.includes(selected))return;const before=checks.length;try{await fn();console.log('PASS '+name+' ('+(checks.length-before)+')');}catch(e){let screen='';try{screen=(await body()).slice(-1800)}catch{}failures.push({name,error:String(e),screen});console.error('FAIL '+name+': '+String(e));}}
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Fetch.enable',{patterns:[{urlPattern:'https://cdn.jsdelivr.net/pyodide/v0.27.3/full/*'}]});
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await resize(1280);await start({reset:true});
 langs=await ev("import('/src/data/programmingCurriculum.ts').then(m=>m.PROGRAMMING_LANGUAGES.map(l=>({id:l.id,name:l.name,topics:l.topics.map(t=>({id:t.id,title:t.title,solutionCode:t.solutionCode,starterCode:t.starterCode,testCode:t.testCode}))})))");
 goals=await ev("import('/src/data/petProjectsCatalog.ts').then(m=>m.PET_PROJECTS_CATALOG)");
 contracts=await ev("import('/src/data/programmingVerification.ts').then(m=>m.PROGRAMMING_VERIFICATION)");
 sections=await ev("import('/src/data/cs/csHubCatalog.ts').then(m=>m.CS_HUB_SECTIONS.map(s=>({id:s.id,title:s.title,lessons:m.getLessonsForSection(s.id).map(l=>({id:l.id,title:l.title}))})))");
 const lang=id=>langs.find(l=>l.id===id),get=(l,id)=>l.topics.find(t=>t.id===id)||l.topics[0];
 await section('real JS sandbox',async()=>{
   const r=await ev("import('/src/services/codeSandbox.ts').then(async m=>({good:await m.runSandboxCode('javascript','console.log(2+3)','5'),bad:await m.runSandboxCode('javascript','console.log(2+2)','5')}))");
   check(r.good.verification==='executed'&&r.good.passedTest===true&&r.good.stdout.trim()==='5','real Worker executes correct JavaScript');check(r.bad.verification==='executed'&&r.bad.passedTest===false,'real Worker rejects wrong output');
 });
 await section('catalog and CS',async()=>{
   await hub();equal(langs.length,7,'all 7 language tracks in curriculum');equal(sections.length,5,'5 engineering sections');
   for(const width of [320,390,1280]){await resize(width);await fit('programming hub');}
   for(const s of sections){await hub();await click('.code-hub-card',s.title);await exists('.cs-lesson-row');check((await body()).includes(s.lessons[0].title),s.id+' chapter list available');await click('.cs-lesson-row',s.lessons[0].title);await exists('#cs-drill');await resize(320);await fit(s.id+' chapter');check(await ev("!!document.querySelector('#cs-drill')"),s.id+' chapter drill available');}
   await resize(1280);await catalog();equal(await ev("document.querySelectorAll('.code-language-card').length"),7,'7 visible language cards');
 });
 // A real language curriculum and editor route for each of the 7 tracks.
 for(const l of langs)await section(l.id+' route and checker',async()=>{
   offlinePython=false;await send('Network.setBlockedURLs',{urls:[]});
   await start();await openLang(l);check((await body()).includes(goals[l.id][0].title),l.id+' selected goal shown');
   const t=get(l,{python:'py_vars',sql:'sql_select',typescript:'ts_nullish_runtime_v2',go:'go_func',rust:'rs_vars',cpp:'cpp_io',java:'java_vars'}[l.id]);
   await topic(t);
   check(await ev("document.querySelector('.cm-content').getAttribute('aria-label')==='Редактор кода'"),l.id+' accessible editor');
   for(const width of [320,390,1280]){await resize(width);await fit(l.id+' practice');}
   const wrong=l.id==='sql'?'SELECT 0 AS user_id, 0 AS score;':l.id==='typescript'?'function points(v:number|null|undefined):number { return v || 5; }\nconsole.log(points(0),points(null),points(7),points(undefined));':l.id==='python'?'lang = "Python"\nyear = 2026\nprint(f"wrong {year}")':t.solutionCode.split('\n').map(s=>'// '+s).join('\n');
   // First hint must not reveal/submit or mutate the draft.
   const before=await editorText();await byId('code-hint','.code-editor-actions button','Подсказка');await wait(()=>ev("document.body.innerText.includes('Шаг 1:')||!!document.querySelector('[data-testid=code-hint-result]')"),l.id+' hint');equal(await editorText(),before,l.id+' first hint does not alter answer');await noSolve(t.id,l.id+' hint');
   if(l.id==='python'){
     // Cold offline: clear only the isolated fixture's public runtime cache,
     // then deny both fixed asset origins, including an installed local mirror.
     await ev("import('/src/services/pyodideRunner.ts').then(m=>caches.delete(m.PYODIDE_CACHE_NAME))");
     offlinePython=true;await send('Network.setBlockedURLs',{urls:['*/runtime/pyodide/0.27.3/*','*cdn.jsdelivr.net/pyodide/*','*pyodide.org/*']});
     const offline=await run(t.solutionCode,true);check(!['pass','manual'].includes(offline.status),'offline Pyodide cannot auto-pass: '+offline.text);await noSolve(t.id,'offline Python');
     offlinePython=false;await send('Network.setBlockedURLs',{urls:[]});await start();
     // Saved navigation/draft may already restore the exercise.
     if(!await ev("!!document.querySelector('.code-practice-shell .cm-content')")){await openLang(l);await topic(t);}
   }
   const bad=await run(wrong,true);check(!['pass','manual'].includes(bad.status),l.id+' wrong answer not passed: '+bad.text);await noSolve(t.id,l.id+' wrong answer');
   if(['typescript','sql','python'].includes(l.id)){
     const good=await run(t.solutionCode);
     if(l.id==='python'&&!pyodideDir&&!['pass'].includes(good.status)&&/недоступ|offline|офлайн|рантайм|Pyodide.*не загруж/i.test(good.text)){
       skips.push('Python verified local/CDN runtime unavailable; offline protection passed');await noSolve(t.id,'unavailable Python');return;
     }
     equal(good.status,'pass',l.id+' real runtime passes reference: '+good.text);await solved(t.id,l.id+' actual execution');
     if(l.id==='sql'){
       check((await body()).includes('SQLite')&&((await body()).includes('user_id')||await ev("!!document.querySelector('.code-practice-shell table')")),'SQL row result visible');
       await backTopics();const f=get(l,'sql_order');await topic(f);
       const reversed=await run(f.solutionCode.replace(/DESC/i,'ASC'));check(!['pass','manual'].includes(reversed.status),'SQLite wrong order/lowest scores cannot pass');await noSolve(f.id,'wrong SQL ordering');
       const correct=await run(f.solutionCode);equal(correct.status,'pass','SQLite ordered selection passes');await solved(f.id,'SQL order task');
       await backTopics();const mutation=get(l,'sql_dml_safe_v2');await topic(mutation);
       const fakeRows=await run('SELECT id, CASE WHEN id=5 THEN 75 ELSE score END AS score FROM attempts WHERE id IN (5,6) ORDER BY id;');
       check(!['pass','manual'].includes(fakeRows.status),'matching rows without required database UPDATE rejected');await noSolve(mutation.id,'SQL fake mutation');
       const realMutation=await run(mutation.solutionCode);equal(realMutation.status,'pass','SQLite real isolated UPDATE state and output match');await solved(mutation.id,'SQL state-changing task');

     }
     if(l.id==='typescript'){
       await backTopics();const f=get(l,'ts_funcs');await topic(f);
       check(Boolean(contracts.ts_funcs?.testCode),'TS sum has authored behavioral tests');
       const wrongFunction=await run('function sum(a: number, b: number): number { return a - b; }');
       check(!['pass','manual'].includes(wrongFunction.status),'TS wrong implementation fails authored behavioral tests');await noSolve(f.id,'TS failed behavioral tests');
       const passedFunction=await run(f.solutionCode);equal(passedFunction.status,'pass','TS authored function tests execute and pass');await solved(f.id,'TS tested function');
       await backTopics();const typeOnly=get(l,'ts_readonly');await topic(typeOnly);
       const wrongType=await run('interface Config { port: string; }');check(!['pass','manual'].includes(wrongType.status),'TS wrong readonly/type contract rejected by real compiler');await noSolve(typeOnly.id,'TS failed type contract');
       const rightType=await run(typeOnly.solutionCode);equal(rightType.status,'pass','TS type-only contract verified by compiler');await solved(typeOnly.id,'TS verified type contract');
       await backTopics();const manual=get(l,'ts_event_loop');await topic(manual);
       const review=await run(manual.solutionCode);equal(review.status,'review','external TypeScript exercise explicitly requires manual review');await noSolve(manual.id,'external TS task');
     }
     if(l.id==='python'){await backTopics();const f=get(l,'py_arithmetic_fundamentals_v2');await topic(f);const broken='def split_minutes(n):\n    return (0, 0)';const failed=await run(broken);check(!['pass','manual'].includes(failed.status),'Python wrong function fails authored boundary tests');await noSolve(f.id,'failed Python boundary tests');const passed=await run(f.solutionCode);equal(passed.status,'pass','Python authored tests execute and pass');await solved(f.id,'Python autograded topic');}
   }else{
     const good=await run(t.solutionCode);check(!['pass','manual'].includes(good.status),l.id+' unavailable native toolchain not automatically solved');await noSolve(t.id,l.id+' unsupported runner');
     if(l.id==='go'){
       await exists('[data-testid=code-manual-review]');confirmNext=false;await byId('code-manual-review','button','Я проверил локально');await sleep(300);
       await noSolve(t.id,'cancelled self-review');
       confirmNext=true;await byId('code-manual-review','button','Я проверил локально');const manual=await outcome();equal(manual.status,'manual','explicit self-review marked separately from automatic execution');await solved(t.id,'manual result recorded after consent');confirmNext=false;
       check(await ev("Object.keys(localStorage).filter(k=>k.startsWith('spriq_saved_project_files_v2:')).some(k=>Object.values(JSON.parse(localStorage[k])).some(f=>f.topicId==="+j(t.id)+"&&f.verification==='manual'))"),'manual file provenance recorded');
     }
   }
 });
 await section('typescript stale check cancellation',async()=>{
   const l=lang('typescript'),t=get(l,'ts_runtime_json_v2');await start();await openLang(l);await topic(t);
   // Correct, harmless, bounded learner computation gives us time to edit or navigate.
   const slow='const qaStart=Date.now(); while(Date.now()-qaStart<1000) {}\n'+t.solutionCode;
   await code(slow);await byId('code-check','.code-editor-actions button.btn-primary');await wait(()=>ev("document.querySelector('[data-testid=code-check]')?.disabled"),'real check in progress');
   await code('const x:number=999;');await sleep(3300);
   check(!await ev("document.querySelector('[data-testid=code-check-result]')?.dataset.status==='pass'"),'old successful response cannot replace edited draft');
   equal((await editorText()).trim(),'const x:number=999;','editing during check preserves latest code');await noSolve(t.id,'stale edited check');
   await code(slow);await byId('code-check','.code-editor-actions button.btn-primary');await wait(()=>ev("document.querySelector('[data-testid=code-check]')?.disabled"),'second real check in progress');
   await backTopics();await sleep(3300);await noSolve(t.id,'stale check after navigation');check(await ev("!!document.querySelector('.code-curriculum')"),'late response does not navigate away from chosen curriculum');
 });
 await section('SQL goal switch and draft reload',async()=>{
   const l=lang('sql'),t=get(l,'sql_where');await start();await openLang(l);await topic(t);
   const draft='SELECT user_id, score FROM attempts WHERE score >= 86; -- fixture unsolved draft';
   await code(draft);await sleep(350);
   await byId('code-practice-mode-blank','.code-mode-segment button','Чистый лист');await code('SELECT 37 AS separate_blank_draft;');
   await byId('code-practice-mode-build','.code-mode-segment button','Задача');equal((await editorText()).trim(),draft,'build versus blank mode drafts independent');
   await byId('code-practice-mode-blank','.code-mode-segment button','Чистый лист');equal((await editorText()).trim(),'SELECT 37 AS separate_blank_draft;','blank draft restored');await byId('code-practice-mode-build','.code-mode-segment button','Задача');
   await sleep(350);await start();
   if(!await ev("!!document.querySelector('.code-practice-shell .cm-content')")){await openLang(l);await topic(t);}
   equal((await editorText()).trim(),draft,'unsolved draft preserved on reload');
   await noSolve(t.id,'unsolved draft');await backTopics();await click('button','К выбору (');
   await chooseGoal();await byId('code-goal-'+goals.sql[1].id,'.card-interactive',goals.sql[1].title);
   await topic(t);check(!(await editorText()).includes('fixture unsolved draft'),'different goal cannot see first goal draft');await backTopics();await click('button','К выбору (');await chooseGoal();await byId('code-goal-'+goals.sql[0].id,'.card-interactive',goals.sql[0].title);await topic(t);equal((await editorText()).trim(),draft,'switching back restores original draft');
 });
 await section('TypeScript project tree, add-on, preview and ZIP',async()=>{
   const l=lang('typescript'),t=get(l,'ts_nullish_runtime_v2');await start();await openLang(l,0,{pick:false});await chooseGoal();await byId('code-goal-default:typescript');
   // Legacy standalone file-product remains independently usable; new routes are tested separately.
   const other=get(l,'ts_funcs');await topic(other);const otherSaved=await run(other.solutionCode);equal(otherSaved.status,'pass','second saved TypeScript source is available');await backTopics();await topic(t);
   const clean=t.solutionCode+'\n// QA-PRODUCT';const r=await run(clean);equal(r.status,'pass','TypeScript actual practice code saved');await solved(t.id,'project file saved');
   await backTopics();await tab('progress');await exists('.project-schema');await exists('.project-file-row[role=button]');
   // A focusable file responds to keyboard and reveals its content.
   await ev(q('.project-file-row[role=button]')+'.focus();true');await key(' ','Space');await exists('.project-file-preview');check(await ev("!!document.querySelector('.project-file-row[aria-current=true]')"),'keyboard selects project file');
   for(const width of [320,390,1280]){await resize(width);await fit('project scheme and tree');}
   const addon=await ev("(()=>{const b=document.querySelector('.skill-tree-node[aria-pressed=false]');return b?.getAttribute('aria-label')})()");
   if(addon){
     const addonData=await ev("import('/src/data/langAddonsCatalog.ts').then(m=>m.getAddonsForLanguage('typescript').find(a=>"+j(addon)+".startsWith(a.name)))");
     await click('.skill-tree-node[aria-pressed=false]');check(await ev("!!document.querySelector('.skill-tree-node[aria-pressed=true]')"),'addon enabled on dependency tree');await tab('learn');
     const n=await ev("document.querySelectorAll('.code-topic-row').length");check(n>l.topics.length,'enabled add-on adds curriculum topics');
     if(addonData){const extra=addonData.topics.find(x=>x.solutionCode?.trim())??addonData.topics[0];await byId('code-topic-'+extra.id,'button.code-topic-row',extra.title);await exists('.code-theory-sheet');await byId('code-open-practice','button.segmented-btn','Практика',true);await standalonePractice();const noRunner=await run(extra.solutionCode||'// fixture requires an external framework runtime');check(!['pass','manual'].includes(noRunner.status),'framework unavailable does not auto-credit add-on task');await noSolve(extra.id,'framework unavailable');await backTopics();}
     await tab('progress');
   }
   else skips.push('All available add-ons selected; no optional branch to enable');
   await tab('product');await exists('.project-product');for(const width of [320,390,1280]){await resize(width);await fit('product preview');}
   const entries=await captureZip();check(Object.values(entries).some(s=>s.includes('QA-PRODUCT')),'ZIP contains actual saved learner code');check(Object.entries(entries).some(([name,content])=>name.endsWith('/lessons/ts_nullish_runtime_v2.ts')&&content.includes('QA-PRODUCT')),'stable gap-topic path names same content in tree/export');check(Object.keys(entries).some(n=>/README\.md$/i.test(n)),'ZIP includes README');check(Object.values(entries).some(s=>/каркас|сгенерирован|generated|TODO|заглушк/i.test(s)),'ZIP discloses generated scaffold');check(!Object.values(entries).some(s=>s.includes(get(l,'ts_primitives').solutionCode)),'ZIP does not silently insert missed lesson solution');
   await exists('[data-testid=project-entrypoint]');
   const selectedPath=await ev("Array.from(document.querySelector('[data-testid=project-entrypoint]').options).find(o=>o.textContent.includes("+j(t.title)+"))?.value");
   check(!!selectedPath,'saved learner file is an explicit product entrypoint');await setField('[data-testid=project-entrypoint]',selectedPath);
   await byId('project-run','button','Запустить выбранный файл');await exists('[data-testid=project-build-result]');
   equal(await ev(q('[data-testid=project-build-result]')+'.dataset.buildStatus'),'ok','product actual runtime successful');
   equal((await ev(q('[data-testid=project-stdout]')+'.innerText')).trim(),'0 5 7 5','product executes learner code and prints expected result');
   await tab('learn');await byId('code-topic-'+t.id,'button.code-topic-row',t.title);await byId('code-open-practice','button.segmented-btn','Практика',true);await standalonePractice();
   const revised=await run(t.solutionCode+'\n// QA-PRODUCT revision two');equal(revised.status,'pass','saved project code edited');
   await backTopics();await tab('product');await sleep(600);
   check(!await ev("!!document.querySelector('[data-testid=project-build-result]')"),'old product runtime result invalidated on file change');
   await setField('[data-testid=project-entrypoint]',selectedPath);await byId('project-run','button','Запустить выбранный файл');await exists('[data-testid=project-build-result]');equal(await ev(q('[data-testid=project-build-result]')+'.dataset.buildStatus'),'ok','rebuild after source revision');
   await tab('learn');await click('button','К выбору (');await chooseGoal();await byId('code-goal-'+goals.typescript[1].id,'.card-interactive',goals.typescript[1].title);await tab('product');
   await exists('.project-product');check(!await ev("!!document.querySelector('[data-testid=project-build-result]')"),'different goal no previous build cache');
   check(!await ev("!!document.querySelector('[data-testid=project-run]')"),'unsolved different goal cannot run generated scaffold');
 });
 // Goal editor should survive reload and provide reversible archive/restore.
 let customTitle='QA Study Ledger',customEdited='QA Study Ledger Edited',customId='';
 await section('custom goal create edit archive restore',async()=>{
   const l=lang('python');await start();await openLang(l,0,{pick:false});
   if(!await ev("!!document.querySelector('[data-testid=code-new-goal]')"))await chooseGoal();
   await byId('code-new-goal','button','Описать свою идею');await exists('[role=dialog]');
   for(const width of [320,390,1280]){await resize(width);await fit('custom goal dialog');}
   const field=(id,value)=>setField('[data-testid=goal-'+id+']',value);
   check(await ev('document.querySelector("[data-testid=goal-save]").disabled'),'empty goal not saveable');
   await field('title',customTitle);await field('problem','Track student reading and show weekly completion');await field('audience','Students');await field('interface','CLI');await field('storage','SQLite');await field('architecture','Layered models and repository');await field('constraints','Keep all fixture data local');
   await byId('goal-save','[role=dialog] button','Сохранить');await wait(()=>ev("!document.querySelector('[role=dialog]') && document.body.innerText.includes("+j(customTitle)+")"),'saved custom goal');check(true,'custom goal created from editable specification');
   await start();await openLang(l,0,{pick:false});check((await body()).includes(customTitle),'custom goal selection survives reload');
   await chooseGoal();customId=await ev("(()=>{const e=[...document.querySelectorAll('[data-testid^=code-edit-goal-]')].find(x=>x.closest('.card')?.textContent.includes("+j(customTitle)+"));return e?.dataset.testid.replace('code-edit-goal-','')})()")||'';
   if(customId)await byId('code-edit-goal-'+customId,'button','Скорректировать');else await click('button','Скорректировать');
   await exists('[data-testid=goal-title]');equal(await ev(q('[data-testid=goal-title]')+'.value'),customTitle,'saved goal reopens original fields');await field('title',customEdited);await byId('goal-save','[role=dialog] button','Сохранить');await wait(()=>ev("!document.querySelector('[role=dialog]') && document.body.innerText.includes("+j(customEdited)+")"),'edited goal');
   await chooseGoal();if(customId)await byId('code-edit-goal-'+customId,'button','Скорректировать');else await click('button','Скорректировать');
   await byId('goal-archive','[role=dialog] button','Архив');await exists('[data-testid=goal-confirm]');
   await click('[role=dialog] button','Продолжить редактирование');check(await ev("!!document.querySelector('[data-testid=goal-title]')"),'cancelled archive preserves editor and goal');
   await byId('goal-archive','[role=dialog] button','Архив');await byId('goal-confirm','[role=dialog] button','В архив');await wait(()=>ev("!document.querySelector('[role=dialog]')"),'archive dialog closed');
   const restore='[data-testid^=code-restore-goal-]';await exists(restore);check(true,'archived goal can be restored');await click(restore);await wait(()=>ev("document.body.innerText.includes("+j(customEdited)+")"),'restored goal');check(true,'goal archive reversible');confirmNext=false;
 });
 await section('guest versus fixture accounts',async()=>{
   const l=lang('sql'),t=get(l,'sql_select');account=71;await start();await openLang(lang('python'),0,{pick:false});check(!(await body()).includes(customTitle)&&!(await body()).includes(customEdited),'new account cannot see guest custom goals');await openLang(l,0,{pick:false});
   check(!(await body()).includes(goals.sql[0].title+' • выбран')||await ev("!!document.querySelector('[data-testid=code-new-goal]')"),'fresh account is not preselected from guest');
   if(await ev("!!document.querySelector('[data-testid=code-goal-"+goals.sql[0].id+"]')")){
     await byId('code-goal-'+goals.sql[0].id,'.card-interactive',goals.sql[0].title);
   }
   await topic(t);await noSolve(t.id,'account 71 starts independently');const fixture=t.solutionCode+' -- account-71-private-fixture';const good=await run(fixture);equal(good.status,'pass','account 71 real SQL execution');await solved(t.id,'account progress');
   await wait(()=>accounts.get(71).state.codeSolvedIds.includes(t.id),'account 71 server sync');check(accounts.get(71).writes>0,'account 71 writes mock server only');
   account=72;await start();await openLang(l);await topic(t);check(!(await editorText()).includes('account-71-private-fixture'),'account 72 must not see account 71 code');await noSolve(t.id,'account 72 no account 71 progress');
   account=null;await start();await openLang(l);await topic(t);check(!(await editorText()).includes('account-71-private-fixture'),'guest must not see account 71 code');
   account=71;await start();await openLang(l);await topic(t);check((await editorText()).includes('account-71-private-fixture'),'account 71 restores own file');await solved(t.id,'account 71 reloaded progress');
 });
 console.log(JSON.stringify({checks:checks.length,passes:checks,failures,skips,apiCalls:apiCalls.length,runtimeErrors:runtimeErrors.slice(0,8)},null,2));
 assert.equal(failures.length,0,'Programming end-to-end failures');
 assert.equal(runtimeErrors.length,0,'Unexpected browser exceptions');
}finally{
 ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-programming-full-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
