// Independent security and correctness checks against the actual browser sandbox.
// No user data, account, endpoint or external target is accessed.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER || (process.platform==='win32' ? path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let resolveResult, probeRequests=0;
const result=new Promise(resolve=>{resolveResult=resolve;});
const page=`<!doctype html><meta charset="utf-8"><title>Spriq isolated runtime checks</title><script type="module">
import {runSandboxCode as run} from '/src/services/codeSandbox.ts';
const checks=[];
function check(condition,label,context){if(!condition)throw Error(label+' '+JSON.stringify(context??{}));checks.push(label);}
try{
 const success=await run('javascript','console.log(2 + 3)','5');
 check(success.ok&&success.verification==='executed'&&success.passedTest===true,'Real JS execution',success);
 const wrong=await run('javascript','console.log(2 + 2)','5');
 check(wrong.passedTest===false,'Wrong output must fail',wrong);
 const noExpected=await run('javascript','console.log("demo")');
 check(noExpected.ok&&noExpected.passedTest===undefined,'No expected result: not automatically mastered',noExpected);
 const empty=await run('javascript','const x=1;','');
 check(empty.ok&&empty.passedTest===true,'Explicit empty stdout criterion',empty);
 const extra=await run('javascript','console.log("extra")','');
 check(extra.passedTest===false,'Extra stdout rejected when expected empty',extra);
 const asyncRun=await run('javascript','const x=await Promise.resolve(6);console.log(x*7)','42');
 check(asyncRun.ok&&asyncRun.passedTest===true,'Await real JS code',asyncRun);
 const thrown=await run('javascript','throw Error("fixture")','fixture');
 check(!thrown.ok&&thrown.passedTest===false,'Exceptions are not successful solutions',thrown);
 const fake=await run('javascript','self.postMessage({type:"result",result:{ok:true,stdout:"fake",exitCode:0}});while(true){}','fake',{timeoutMs:350});
 check(fake.passedTest!==true&&!fake.ok,'False worker postMessage cannot forge execution success',fake);
 const blockedUrl=JSON.stringify(location.origin+'/__protected');
 const fetchTest=await run('javascript','try{await fetch('+blockedUrl+', {credentials:"include"});console.log("leaked")}catch(e){console.log("blocked")}','blocked');
 check(fetchTest.passedTest===true,'Authenticated-origin request blocked',fetchTest);
 const storage=await run('javascript','try{if(typeof indexedDB==="undefined")throw Error("unavailable");await new Promise((ok,no)=>{const r=indexedDB.open("protected-fixture");r.onsuccess=ok;r.onerror=no;});console.log("leaked");}catch{console.log("blocked")}','blocked');
 check(storage.passedTest===true,'Storage unavailable to learner worker',storage);
 const dom=await run('javascript','console.log(typeof document==="undefined" && typeof localStorage==="undefined")','true');
 check(dom.passedTest===true,'Worker cannot read DOM or local storage',dom);
 const ts=await run('typescript','interface Item { value:number }; const items:Item[]=[{value:3},{value:4}]; console.log(items.reduce((sum,it)=>sum+it.value,0))','7');
 check(ts.ok&&ts.passedTest===true&&ts.verification==='executed','Actual TypeScript compile and execution',ts);
 const badTs=await run('typescript','const = 1;','1');
 check(!badTs.ok&&badTs.passedTest!==true,'Malformed TypeScript syntax rejected',badTs);
 const reference='SELECT 2 AS n UNION ALL SELECT 1';
 const sql=await run('sql',reference,undefined,{sqlSolution:reference});
 check(sql.ok&&sql.passedTest===true,'Actual SQL result verified',sql);
 const wrongOrder=await run('sql','SELECT 1 AS n UNION ALL SELECT 2',undefined,{sqlSolution:reference});
 check(wrongOrder.ok&&wrongOrder.passedTest===false,'SQL row order is meaningful',wrongOrder);
 await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(error){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error)})});}
</script>`;
let server,edge,timer;const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-program-security-'));
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'programming-security-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  const url=req.url?.split('?')[0];if(url==='/__security'){res.setHeader('content-type','text/html; charset=utf-8');res.end(page);return;}
  if(url==='/__protected'){probeRequests++;res.end('fixture only');return;}
  if(url==='/__result'){let body='';for await(const chunk of req)body+=chunk;res.end('ok');resolveResult(JSON.parse(body));return;}next();
 });}}]});
 await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,origin+'/__security'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>resolveResult({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolveResult({ok:false,error:'Browser timeout'}),120000);
 const outcome=await result;
 console.log(JSON.stringify({...outcome,probeRequests},null,2));
 assert.equal(probeRequests,0,'No HTTP request from learner code reached protected fixture');
 assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-program-security-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
