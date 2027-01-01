// Real route flow from Learning > Programming > SQL, all five authored products.
// Browser and API fixture are isolated. SQLite executes actual learner-authored scripts.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-sql-project-route-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),j=JSON.stringify;
async function wait(f,label,ms=20000){const t=Date.now()+ms;while(Date.now()<t){try{const v=await f();if(v)return v;}catch{}await sleep(50);}throw Error('Timeout: '+label);}
let server,edge,ws,serial=0,account=null;
const checks=[],failures=[],runtimeErrors=[];
const fixture={id:81,username:'SQL Route Fixture',email:'route-sql@example.invalid',role:'user',isPro:false,avatarColor:'#075b59',createdAt:'2026-01-01'};
let remote={codeSolvedIds:[],csSolvedIds:[]},revision='r0',writes=0;
const check=(v,label)=>{assert.ok(v,label);checks.push(label);},equal=(a,b,label)=>{assert.deepEqual(a,b,label);checks.push(label);};
const reports={
 sql_edtech_dwh:[['2026-01','2026-01',2,2,100],['2026-01','2026-02',2,1,50],['2026-01','2026-03',2,0,0],['2026-02','2026-02',2,2,100],['2026-02','2026-03',2,0,0]],
 sql_ecom_clickhouse:[['search','A',2,2,2,1,50,2800,1400],['search','B',2,2,2,2,100,3600,1800],['social','A',1,1,0,0,0,0,0],['social','B',1,1,1,1,100,3200,3200]],
 sql_fintech_fraud:[[3,1,5,14000,1,1,1,4],[11,4,57,11000,1,0,0,2]],
 sql_airflow_dbt:[[1,'2026-04-01',3,2,1,0,66.7,'review',2],[2,'2026-04-02',3,2,0,1,66.7,'review',3],[3,'2026-04-04',4,4,0,0,100,'ok',4]],
 sql_saas_mrr:[['2026-01',0,4000,0,0,0,0,4000,1,3,1333.3,null],['2026-02',4000,1000,0,1000,-1000,-1000,4000,1,3,1333.3,33.3],['2026-03',4000,1000,1000,1000,0,-1000,6000,1,4,1500,33.3]],
};
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'sql-route-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  const p=new URL(req.url,'http://fixture.invalid').pathname;
  const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
  if(p==='/__sql_route_test'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset=utf-8><title>SQL route QA</title>');return;}
  if(p==='/api/auth/me'){json({authenticated:account!==null,user:account?fixture:null});return;}
  if(p==='/api/user/progress'){
    if(!account){json({},401);return;}
    if(req.method==='GET'){json({userId:fixture.id,progress:{state:remote,updatedAt:revision}});return;}
    let body='';for await(const c of req)body+=c;const value=JSON.parse(body);
    if(value.userId!==fixture.id||value.expectedUpdatedAt!==revision){json({},409);return;}
    remote=value.state;revision='r'+(++writes);json({updatedAt:revision});return;
  }
  if(p.startsWith('/api/')){json({detail:'fixture backend disabled'},503);return;}next();
 });}}]});
 await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'browser'),origin+'/__sql_route_test'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'browser','DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'&&x.url.startsWith(origin)),'debug page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let seq=0;const commands=new Map();
 ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(commands.has(r.id)){const c=commands.get(r.id);commands.delete(r.id);r.error?c.reject(Error(JSON.stringify(r.error))):c.resolve(r.result);}
  else if(r.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:false}).catch(()=>{});
  else if(r.method==='Runtime.exceptionThrown'){const d=r.params.exceptionDetails;runtimeErrors.push(d.exception?.description??d.text);}
 });
 function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;commands.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
 async function ev(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;}
 const query=s=>'document.querySelector('+j(s)+')';
 const exists=s=>wait(()=>ev('!!'+query(s)),s);
 const body=()=>ev("document.body.innerText");
 const button=id=>'[data-testid="'+id+'"]';
 async function click(selector,text=''){
   await wait(()=>ev('(()=>{const e=[...document.querySelectorAll('+j(selector)+')].find(x=>x.getClientRects().length&&!x.disabled&&x.textContent.includes('+j(text)+'));if(!e)return false;e.scrollIntoView({block:"nearest"});e.click();return true})()'),selector+' '+text);
   await sleep(55);
 }
 const byId=async id=>{if(id.startsWith('route-milestone-'))await ev("document.querySelector('[data-testid=route-stage-picker]:not([open])>summary')?.click()");await click(button(id));};
 const resize=async(width,height=900)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(110);};
 async function fit(label){const measure=await ev("({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})");check(measure.scroll<=measure.width+1,label+' width '+measure.width+' / scroll '+measure.scroll);}
 async function key(key,code=key,modifiers=0){await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers});}
 async function code(value){
   await exists('[data-testid=route-code] .cm-content');
   await ev(query('[data-testid=route-code] .cm-content')+'.focus();true');await key('a','KeyA',2);await send('Input.insertText',{text:value});
   // Actual input event must reach autosave; read only our fixture's own draft keys.
   await wait(()=>ev("Object.keys(localStorage).filter(k=>k.startsWith('spriq_code_draft_v2:')).some(k=>{try{return JSON.parse(localStorage[k]).code==="+j(value)+"}catch{return false}})"),'route draft actual text saved',11000);
 }
 async function outcome(){await exists(button('route-check-result'));return ev(query(button('route-check-result'))+'.dataset.status');}
 async function run(value){await code(value);await byId('route-check');return outcome();}
 async function state(plan,scope=account?'account:'+fixture.id:'guest'){
   return ev("Promise.all([import('/src/data/projectRoutes/sql.ts'),import('/src/services/projectRouteStore.ts')]).then(([a,b])=>{const p=a.SQL_PROJECT_ROUTES.find(p=>p.projectId==="+j(plan.projectId)+");const s=b.getRouteState(p,{learnerScope:"+j(scope)+",projectId:"+j(plan.projectId)+"});return {completedCount:s.completedCount,reviewedCount:s.reviewedCount,nextIndex:s.nextIndex,history:s.history,activeSnapshots:s.activeSnapshots,files:s.files,staleMilestoneIds:s.staleMilestoneIds}})");
 }
 async function start(reset=false){
   await send('Page.navigate',{url:origin+'/__sql_route_test?n='+(++serial)});
   await wait(()=>ev("location.pathname==='/__sql_route_test'&&document.readyState==='complete'"),'fixture blank');
   if(reset)await ev('localStorage.clear();sessionStorage.clear();true');
   await send('Page.navigate',{url:origin+'/?sqlRouteQA='+(++serial)+'#/learning'});
   await wait(()=>ev("document.readyState==='complete'&&!!document.querySelector('.learning-workspace')"),'Learning entry',35000);
   if(account)await wait(()=>ev("!!localStorage.getItem('spriq_account_progress_v1_81')&&document.querySelector('.profile-chip')?.getAttribute('aria-label')==='Профиль'"),'account loaded');
 }
 async function hub(){
   if(await ev("!!document.querySelector('button[data-track=code]')"))await click('button[data-track=code]');
   for(let i=0;i<8;i++){
     if(await ev("!!document.querySelector('.code-hub-feature')"))return;
     const back=await ev("(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.getClientRects().length&&/^(К разделам программирования|Все языки|К списку тем|К выбору \\(|Назад к )/u.test(b.textContent.trim()));if(b){b.click();return true}return false})()");
     if(!back)break;await sleep(130);
   }
   await exists('.code-hub-feature');
 }
 async function goal(plan){
   await hub();await click('.code-hub-feature');await byId('code-language-sql');
   // Initial language has picker; with prior goal selected, use change-goal.
   await wait(()=>ev("!!document.querySelector('[data-testid=code-goal-picker],[data-testid=code-change-goal]')"),'SQL goal workspace');
   if(!await ev("!!document.querySelector('[data-testid=code-goal-picker]')"))await byId('code-change-goal');
   await byId('code-goal-'+plan.projectId);await exists(button('route-summary'));await byId('route-continue');await exists(button('route-practice'));
   check((await body()).includes(plan.title),plan.projectId+' selected domain project');
 }
 async function stage(plan,i){
   await byId('route-milestone-'+plan.milestones[i].id);await wait(()=>ev(query(button('route-practice'))+'?.dataset.milestoneId==='+j(plan.milestones[i].id)),plan.projectId+' stage '+(i+1));
 }
 async function verifyStage(plan,i){
   const m=plan.milestones[i];
   const submitted=m.reference+'\n-- QA learner fixture '+plan.projectId+' '+(i+1);
   const result=await run(submitted);equal(result,'pass',m.id+' real cumulative SQLite check passed');
   const s=await state(plan);
   equal(s.completedCount,i+1,m.id+' completed stage count');equal(s.activeSnapshots.at(-1)?.code,submitted,m.id+' actual submitted source saved');
   check(s.activeSnapshots.at(-1)?.verification==='executed',m.id+' runtime provenance');
 }
 async function zip(){
   await ev("(()=>{window.__routeZip=[];const o=URL.createObjectURL;URL.createObjectURL=function(b){if(b?.type==='application/zip')window.__routeZip.push(b);return o.call(this,b)};document.addEventListener('click',e=>{if(e.target instanceof HTMLAnchorElement&&e.target.download?.endsWith('.zip'))e.preventDefault()},true);return true})()");
   await byId('route-export-current');const a=await wait(()=>ev("window.__routeZip[0]?.arrayBuffer().then(a=>Array.from(new Uint8Array(a)))"),'download zip blob');
   let off=0;const data=new Uint8Array(a),dv=new DataView(data.buffer),dec=new TextDecoder(),files={};
   while(off+30<=data.length&&dv.getUint32(off,true)===0x04034b50){const method=dv.getUint16(off+8,true),size=dv.getUint32(off+18,true),len=dv.getUint16(off+26,true),extra=dv.getUint16(off+28,true),start=off+30+len+extra;
     assert.equal(method,0);const name=dec.decode(data.subarray(off+30,off+30+len));assert.ok(!name.startsWith('/')&&!name.includes('..')&&!name.includes('\\'));
     files[name]=dec.decode(data.subarray(start,start+size));off=start+size;
   }
   return files;
 }
 async function product(plan,expected){
   await byId('route-open-product');await exists(button('route-product'));equal(await ev(query(button('route-product'))+'.dataset.projectId'),plan.projectId,plan.projectId+' actual product selected');
   equal(await ev(query(button('route-final-status'))+'.dataset.finalStatus'),'verified',plan.projectId+' accepted real final cumulative check confirms same saved graph');
   for(const width of [320,390,1280]){await resize(width);await fit(plan.projectId+' product');}
   await byId('route-integrated-check');await wait(()=>ev(query(button('route-integration-result'))+'?.dataset.checkStatus==="pass"'),plan.projectId+' real final integration',45000);
   equal(await ev(query(button('route-final-status'))+'.dataset.finalStatus'),'verified',plan.projectId+' final runtime integration verified');
   await byId('route-run');await wait(()=>ev(query(button('route-build-result'))+'?.dataset.buildStatus==="ok"'),plan.projectId+' genuine product run',45000);
   const output=await ev(query(button('route-stdout'))+'?.innerText');
   check(!!output,plan.projectId+' terminal actual SQL report');
   if(expected){
     const resultRows=output.split('\n').slice(2).filter(x=>x.trim()).map(x=>x.split(' | ').map(s=>s.trim()));
     const expectedRows=expected.map(r=>r.map(v=>v===null?'NULL':String(v)));
     equal(resultRows,expectedRows,plan.projectId+' report data exactly matches independent expected table');
   }
   const exported=await zip(),s=await state(plan);
   equal(Object.keys(exported).filter(n=>n.endsWith('.sql')).length,plan.milestones.length,plan.projectId+' exactly all actual SQL source files exported');
   for(const snapshot of s.activeSnapshots){const found=Object.entries(exported).find(([name])=>name.endsWith('/'+snapshot.path));equal(found?.[1],snapshot.code,plan.projectId+' ZIP actual bytes '+snapshot.path);}
   check(Object.keys(exported).some(n=>/README\.md$/i.test(n)),plan.projectId+' ZIP has run documentation');
 }
 await send('Page.enable');await send('Runtime.enable');
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await resize(1280);await start(true);
 const plans=await ev("import('/src/data/projectRoutes/sql.ts').then(m=>m.SQL_PROJECT_ROUTES)");
 equal(plans.length,5,'5 SQL plans exposed to browser');
 for(const plan of plans){
  try{
   await start();await goal(plan);const initial=await state(plan);equal(initial.completedCount,0,plan.projectId+' fresh workspace isolated from prior projects');
   // Later stage can be read/drafted, but check is locked; no source is fabricated.
   await stage(plan,7);check(await ev(query(button('route-check'))+'.disabled'),plan.projectId+' final stage locked before prerequisites');
   equal((await state(plan)).files.length,0,plan.projectId+' no silent generated solutions');
   await click('button','К списку тем');await byId('code-tab-product');await exists(button('route-product'));
   equal(await ev(query(button('route-final-status'))+'.dataset.finalStatus'),'incomplete',plan.projectId+' incomplete graph not reported ready');
   check(!await ev("!!document.querySelector('[data-testid=route-integrated-check]')"),plan.projectId+' final integration unavailable before prerequisites');
   check(await ev("document.querySelector('[data-testid=route-run]')?.disabled"),plan.projectId+' no code cannot be run as product');
   await click('button','К контрольному этапу');await exists(button('route-practice'));await stage(plan,0);
   for(const width of [320,390,1280]){await resize(width);await fit(plan.projectId+' stage editor');}
   let result=await run('SELECT 1; -- wrong schema fixture');equal(result,'fail',plan.projectId+' missing schema not passed');equal((await state(plan)).completedCount,0,plan.projectId+' failed schema no saved progress');
   await verifyStage(plan,0);await byId('route-next');
   await code('-- unsolved fixture draft '+plan.projectId);await start();
   if(!await ev("!!document.querySelector('[data-testid=route-practice]')")){await goal(plan);await stage(plan,1);}
   check(await ev("document.querySelector('[data-testid=route-code] .cm-content')?.textContent.includes("+j('unsolved fixture draft '+plan.projectId)+")"),plan.projectId+' unsolved stage draft survives reload');
   equal((await state(plan)).completedCount,1,plan.projectId+' draft separate from verified progress');
   await verifyStage(plan,1);await byId('route-next');
   result=await run('SELECT 1; -- fake correction without state change');equal(result,'fail',plan.projectId+' fake SELECT cannot replace actual mutation');equal((await state(plan)).completedCount,2,plan.projectId+' fake mutation leaves two completed stages');
   for(let i=2;i<8;i++){if(i>2)await byId('route-next');await verifyStage(plan,i);}
   await product(plan,reports[plan.projectId]);
   console.log('PASS '+plan.projectId+' cumulative 8-step route, actual final product and ZIP');
  }catch(error){let screen='';try{screen=(await body()).slice(-1800)}catch{}failures.push({projectId:plan.projectId,error:String(error),screen});console.error('FAIL '+plan.projectId+': '+String(error));}
 }
 try{
   const first=plans[0];account=81;await start();await goal(first);equal((await state(first)).completedCount,0,'new account cannot see guest route files');equal((await state(first)).files.length,0,'new account no guest source');
   account=null;await start();await goal(first);equal((await state(first)).completedCount,8,'guest route restored with all eight stages');
   await stage(first,2);const changed=first.milestones[2].reference+'\n-- QA changed checked prerequisite';const r=await run(changed);equal(r,'pass','edited prior SQL script rechecked');
   const stale=await state(first);equal(stale.completedCount,3,'changed prior file invalidates later stage checks');check(stale.history.length>=9&&stale.staleMilestoneIds.length===5,'previous revisions preserved and downstream stages stale');
   await stage(first,7);check(await ev(query(button('route-check'))+'.disabled'),'stale later stages blocked until earlier stages rechecked');
  }catch(error){failures.push({projectId:'scope/revision',error:String(error),screen:(await body()).slice(-1600)});console.error('FAIL route scope/revision: '+String(error));}
 console.log(JSON.stringify({checks:checks.length,passes:checks,failures,runtimeErrors},null,2));
 assert.equal(failures.length,0,'SQL project-route UI failures');assert.equal(runtimeErrors.length,0,'Uncaught browser runtime errors');
}finally{
 ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-sql-project-route-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
