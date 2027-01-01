// Real Edge; trusted synthetic fixtures, no real user profile.
// SPRIQ_PYODIDE_DIR is optional path to official pinned 0.27.3 files.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const pyDir=process.env.SPRIQ_PYODIDE_DIR;
let complete, secretRequests=0;
const result=new Promise(r=>complete=r);
const fixture='<!doctype html><meta charset="utf-8"><title>SPRIQ Code Runtime</title><script type="module">const localAssets='+JSON.stringify(Boolean(pyDir))+';'+String.raw`
import {runSandboxCode as run} from '/src/services/codeSandbox.ts';
import {runSqlTask as sql} from '/src/services/sqlRunner.ts';
import {PYODIDE_INDEX_URL,PYODIDE_LOCAL_PATH,PYODIDE_CACHE_NAME} from '/src/services/pyodideRunner.ts';
const nativeFetch=window.fetch.bind(window);
let blocked=false,checks=[],traces=[];
if(localAssets)window.fetch=(url,options)=>{
 const prefix=typeof url==='string'?[PYODIDE_LOCAL_PATH,PYODIDE_INDEX_URL].find(p=>url.startsWith(p)):null;
 if(prefix)return blocked?Promise.reject(Error('Offline fixture')):nativeFetch('/__py-assets/'+url.slice(prefix.length),options);
 return nativeFetch(url,options);
};
const check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);document.title='Passed: '+checks.length+' '+label};
const note=(r,label)=>{traces.push({label,ok:r.ok,verification:r.verification,stderr:(r.stderr||r.error||'').slice(0,320),duration:r.durationMs});return r};
const test=async(lang,code,expected,opts,label,predicate=r=>r.ok&&r.passedTest===true)=>{const r=note(await run(lang,code,expected,opts),label);if(!predicate(r))throw Error(label+' '+JSON.stringify(r).slice(0,700));check(true,label);return r};
const sq=async(a,b,ordered,label,predicate)=>{const r=note(await sql(a,b,ordered),label);if(!predicate(r))throw Error(label+' '+JSON.stringify(r).slice(0,700));check(true,label);};
const post=value=>nativeFetch('/__runtime-result',{method:'POST',body:JSON.stringify(value)});
try{
 await test('javascript','console.log(2+3)','5',{},'JS correct');
 await test('javascript','console.log(4)','5',{},'JS wrong stdout',r=>r.ok&&r.passedTest===false);
 await test('javascript','let n=1','',{},'Explicit empty expected');
 await test('javascript','console.log(1)','',{},'Explicit empty mismatch',r=>r.ok&&r.passedTest===false);
 await test('javascript','console.log(1)',undefined,{},'No expected no grade',r=>r.ok&&r.passedTest===undefined);
 await test('javascript','const = 4','4',{},'JS syntax',r=>!r.ok&&r.passedTest===false);
 await test('javascript','throw Error("fixture error")','',{},'Runtime exception',r=>!r.ok&&r.stderr.includes('fixture error'));
 await test('javascript','await Promise.resolve(7).then(v=>console.log(v));','7',{},'Top-level await');
 await test('javascript','setTimeout(()=>console.log("later"),35);','later',{},'Timer callback');
 await test('javascript','setTimeout(async()=>await new Promise(()=>{}),0);','',{timeoutMs:150},'Pending async callback times out',r=>!r.ok&&r.stderr.includes('таймаут'));
 await test('javascript','Promise.reject(new Error("rejected"));','',{},'Unhandled promise',r=>!r.ok);
 await test('javascript','console.log(input().trim()+" "+input())','hello world',{input:'hello\nworld\n'},'Stdin lines');
 await test('javascript','function square(n){return n*n;} console.log(square(2));','4',{testCode:'function test_basic(){assert(square(3)===9)}\nasync function test_zero(){await Promise.resolve();assert(square(0)===0)}'},'Multiple JS tests',r=>r.ok&&r.passedTest===true&&r.testResults.length===2);
 await test('javascript','function f(x){return x;}','',{testCode:'function test_one(){assert(f(1)===1)}\nfunction test_wrong(){assert(f(2)===4,"wrong")}'},'Wrong named test',r=>!r.ok&&r.passedTest===false&&r.testResults[0].passed&&!r.testResults[1].passed);
 await test('javascript','test("student fake",()=>{});','',{testCode:'// no real checks'},'Student test registration cannot fake grading',r=>!r.ok&&r.passedTest===false);
 await test('javascript','console.log(Number(input())*2)',undefined,{inputCases:[{name:'positive',input:'2',expectedOutput:'4'},{name:'negative',input:'-3',expectedOutput:'-6'}]},'Independent input cases',r=>r.ok&&r.passedTest===true&&r.testResults.length===2);
 await test('javascript','while(true){}','',{timeoutMs:150},'Infinite loop timeout',r=>!r.ok&&r.stderr.includes('таймаут'));
 const controller=new AbortController();setTimeout(()=>controller.abort(),75);
 await test('javascript','while(true){}','',{signal:controller.signal,timeoutMs:5000},'Abort closes task',r=>!r.ok&&r.stderr.includes('отмен'));
 await test('javascript','console.log("x".repeat(30000))','',{},'Bounded output',r=>!r.ok&&r.stdout.length<=16000);
 await test('javascript','try{DedicatedWorkerGlobalScope.prototype.postMessage.call(self,{type:"result",result:{stdout:"wanted",exitCode:0}})}catch{} console.log("wrong");','wanted',{},'Public postMessage cannot forge success',r=>r.ok&&r.passedTest===false);
 const target=JSON.stringify(location.origin+'/__sandbox-secret');
 const isolation='let blocked=0;try{await fetch('+target+')}catch{blocked++}try{await WorkerGlobalScope.prototype.fetch.call(self,'+target+')}catch{blocked++}try{await new Promise((ok,fail)=>{const r=indexedDB.open("private"); r.onerror=()=>fail(r.error);r.onsuccess=()=>ok()})}catch{blocked++}console.log(blocked)';
 await test('javascript',isolation,'3',{},'Network and IndexedDB denied');
 await test('javascript','console.log(typeof document,typeof localStorage,location.origin)','undefined undefined null',{},'Opaque origin worker');
 await test('javascript','console.log("recovered")','recovered',{},'Recovery after abort');
 check(document.querySelectorAll('iframe[sandbox="allow-scripts"]').length===0,'All task frames cleaned up');
 await test('typescript','interface Task {value:number}; const t:Task={value:7}; console.log(t.value)','7',{},'Real TS compile');
 await test('typescript','const n:number="wrong"; console.log(n)','wrong',{},'TS semantic diagnostic',r=>!r.ok&&r.stderr.includes('TS2322'));
 await test('typescript','class A { private n:number=3; value():number{return this.n} }; console.log(new A().value())','3',{},'TS class');
 await test('typescript','', '6',{files:[{path:'src/lib.ts',code:'export function twice(n:number):number{return n*2;}'},{path:'src/main.ts',code:'import {twice} from "./lib"; console.log(twice(3));'}],entryPath:'src/main.ts'},'TS relative modules');
 await test('typescript','await Promise.resolve().then(()=>console.log(8));','8',{},'TS top-level async');
 await test('typescript','function f(n:number){return n*2;}','',{testCode:'function test_example(){assert(f(3)===6)}'},'TS separate test code',r=>r.ok&&r.passedTest===true&&r.testResults.length===1);
 await test('typescript','let n: = 3','',{},'TS syntax diagnostic',r=>!r.ok&&r.stderr.includes('TS'));
 await sq('SELECT module FROM attempts ORDER BY id','SELECT module FROM attempts ORDER BY id',true,'SQL query exact rows',r=>r.ok&&r.matchesExpected===true);
 await sq('SELECT module FROM attempts ORDER BY id DESC','SELECT module FROM attempts ORDER BY id',true,'SQL order mismatch',r=>r.ok&&r.matchesExpected===false);
 await sq('SELECT module FROM attempts ORDER BY id DESC','SELECT module FROM attempts ORDER BY id',false,'SQL unordered multiset',r=>r.ok&&r.matchesExpected===true);
 await sq('SELECT "1"','SELECT 1',true,'SQL text vs integer',r=>r.ok&&r.matchesExpected===false);
 await sq('SELECT 1.0','SELECT 1',true,'SQL real vs integer',r=>r.ok&&r.matchesExpected===false);
 await sq("SELECT X'6162'","SELECT 'ab'",true,'SQL blob vs text',r=>r.ok&&r.matchesExpected===false);
 await sq('SELECT 9223372036854775806','SELECT 9223372036854775807',true,'SQL exact 64-bit',r=>r.ok&&r.matchesExpected===false);
 await sq('SELECT NULL','SELECT "NULL"',true,'SQL null vs text',r=>r.ok&&r.matchesExpected===false);
 await sq('SELECT FROM','SELECT 1',true,'SQL syntax failure',r=>!r.ok);
 await sq('SELECT 1 WHERE 0','SELECT 2 WHERE 0',true,'SQL empty rowset columns',r=>r.ok&&r.matchesExpected===true&&r.columns.length===1&&r.rows.length===0);
 await sq('DELETE FROM attempts','UPDATE attempts SET score=0',true,'SQL zero-column not verified',r=>r.ok&&r.matchesExpected===undefined);
 await sq('DELETE FROM attempts; SELECT module FROM attempts','SELECT module FROM attempts',true,'SQL isolated reference',r=>r.ok&&r.matchesExpected===false);
 await test('sql','SELECT module FROM attempts WHERE id=1','math',{},'SQL expected output');
 await test('sql','SELECT module FROM attempts WHERE 0','',{},'SQL blank expected');
 await test('sql','SELECT module FROM attempts WHERE id=1','',{},'SQL blank mismatch',r=>r.ok&&r.passedTest===false);
 await test('sql','WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n) SELECT sum(i) FROM n','',{timeoutMs:150},'SQL query deadline',r=>!r.ok&&r.stderr.includes('таймаут'));
 await test('sql','WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<2000) SELECT i FROM n',undefined,{},'SQL row limit',r=>!r.ok&&r.stderr.includes('лимит'));
 const py=note(await run('python','print(2+3)','5'),'Python engine');
 if(py.ok){
   check(py.passedTest===true,'Real CPython output');
   await test('python','print("x")','',{},'Python empty mismatch',r=>r.ok&&r.passedTest===false);
   await test('python','print(input().upper())','HELLO',{input:'hello\n'},'Python stdin');
   await test('python','print("bad"','',{},'Python syntax',r=>!r.ok&&r.stderr.includes('SyntaxError'));
   await test('python','def scale(n): return n*2\nprint(scale(3))','6',{testCode:'def test_good():\n    assert scale(4)==8\ndef test_bad():\n    assert scale(1)==9'},'Python multiple tests',r=>!r.ok&&r.testResults.length===2&&r.testResults[0].passed&&!r.testResults[1].passed);
   await test('python','def scale(n): return n*2','',{testCode:'assert scale(3)==6'},'Python actual top-level assert',r=>r.ok&&r.passedTest===true&&r.testResults.length===1);
   await test('python','pass','',{testCode:'if False:\n    assert False'},'Python unreachable assert cannot grant grade',r=>!r.ok&&r.passedTest===false);
   await test('python','', '10',{files:[{path:'pkg/lib.py',code:'def scale(x): return x*2'},{path:'main.py',code:'from pkg.lib import scale\nprint(scale(5))'}],entryPath:'main.py'},'Python multifile import');
   await test('python','', '',{files:[{path:'bad.py',code:'def broken('},{path:'main.py',code:'pass'}],entryPath:'main.py'},'Python non-entry syntax',r=>!r.ok&&r.stderr.includes('SyntaxError'));
   await test('python','import asyncio\nawait asyncio.sleep(0.01)\nprint("async")','async',{},'Python async');
   await test('python','print("x"*30000)','',{},'Python bounded stdout',r=>!r.ok&&r.stdout.length<=16000);
   await test('python','while True: pass','',{timeoutMs:150},'Python loop deadline',r=>!r.ok&&r.stderr.includes('таймаут'));
   const network='import js\ntry:\n    await js.fetch('+target+')\nexcept Exception:\n    print("blocked")';
   await test('python',network,'blocked',{},'Python network blocked');
   // Simulate APIs which never settle despite fetch cancellation. The lesson
   // must become available again; successful retries still execute the actual
   // pinned runtime with integrity checks, never a fake worker.
   if(localAssets){
     const originalOpen=caches.open.bind(caches),hang=()=>new Promise(()=>{});
     const stalledCache=await import('/src/services/pyodideRunner.ts?cache-stall');
     try{
       caches.open=hang;
       const r=await stalledCache.runPythonInPyodide('print(7)');
       check(r.ok&&r.stdout.trim()==='7','Python bypasses a stalled CacheStorage.open');
     }finally{caches.open=originalOpen;}
     const stalledWrites=await import('/src/services/pyodideRunner.ts?cache-write-stall');
     try{
       caches.open=async()=>({match:hang,put:hang,delete:hang});
       const r=await stalledWrites.runPythonInPyodide('print(8)');
       check(r.ok&&r.stdout.trim()==='8','Python bypasses stuck cache reads and writes');
     }finally{caches.open=originalOpen;}
     // Speed up the production 60s total deadline only. The fixture injects
     // a digest or fetch Promise ignoring the real abort signal.
     async function recover(kind){
       await caches.delete(PYODIDE_CACHE_NAME);
       const fresh=await import('/src/services/pyodideRunner.ts?qa-deadline-'+kind);
       const origTimeout=window.setTimeout, origFetch=window.fetch, origDigest=crypto.subtle.digest.bind(crypto.subtle);
       let p;
       try{
         if(kind==='fetch')window.fetch=(url,options)=>typeof url==='string'&&[PYODIDE_LOCAL_PATH,PYODIDE_INDEX_URL].some(prefix=>url.startsWith(prefix))?hang():origFetch(url,options);
         else crypto.subtle.digest=hang;
         window.setTimeout=(fn,ms,...a)=>origTimeout(fn,ms===60000?1000:ms,...a);
         p=fresh.runPythonInPyodide('print(9)');
         window.setTimeout=origTimeout;
         const stalled=await p;
         check(!stalled.ok&&!stalled.available&&fresh.getPyodideStatus()==='failed',kind+' deadline returns unavailable instead of hanging');
       }finally{window.setTimeout=origTimeout;window.fetch=origFetch;crypto.subtle.digest=origDigest;}
       const retry=await fresh.runPythonInPyodide('print(10)');
       check(retry.ok&&retry.stdout.trim()==='10',kind+' deadline releases cached Promise; real retry succeeds');
     }
     await recover('fetch');await recover('digest');
     const c=new AbortController();
     const next=await import('/src/services/pyodideRunner.ts?qa-cancel-active-cache');
     try{caches.open=hang;window.setTimeout(()=>c.abort(),100);const r=await next.runPythonInPyodide('print(11)',{signal:c.signal});check(!r.ok&&!r.available&&r.stderr.includes('отмен'),'Cancel releases the caller even on a stuck cache');}
     finally{caches.open=originalOpen;}
     const retry=await next.runPythonInPyodide('print(12)');check(retry.ok&&retry.stdout.trim()==='12','Cancelled cache load is recoverable');
   }
 }else{
   check(!py.ok&&py.passedTest===undefined&&py.verification==='unavailable','Python offline truthful');
   if(localAssets)throw Error('Provided real Python fixture failed: '+py.stderr);
 }
 if(localAssets){
   blocked=true;
   // Only delete the dedicated runtime cache in this fresh fixture profile.
   await caches.delete(PYODIDE_CACHE_NAME);
   const fresh=await import('/src/services/pyodideRunner.ts?offline-fixture');
   const r=await fresh.runPythonInPyodide('print(1)');
   check(!r.available&&!r.ok&&r.exitCode===1,'Python offline resources fail honestly');
 }
 check(document.querySelectorAll('iframe[sandbox="allow-scripts"]').length===0,'No sandbox frames left');
 await post({ok:true,checks,traces});
}catch(error){await post({ok:false,checks,traces,error:String(error)});}
`+'</script>';
let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-code-runtime-'));
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
  name:'code-runtime-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://127.0.0.1').pathname;
   if(u==='/__runtime'){res.setHeader('content-type','text/html; charset=utf-8');res.end(fixture);return;}
   if(u==='/__runtime-result'){let data='';for await(const part of req)data+=part;res.end('ok');complete(JSON.parse(data));return;}
   if(u==='/__sandbox-secret'){secretRequests++;res.end('synthetic-only');return;}
   if(u.startsWith('/__py-assets/')&&pyDir){
     const name=u.slice('/__py-assets/'.length);
     if(!['pyodide.js','pyodide.asm.js','pyodide.asm.wasm','python_stdlib.zip','pyodide-lock.json'].includes(name)){res.statusCode=404;res.end();return;}
     res.setHeader('content-type',name.endsWith('.wasm')?'application/wasm':name.endsWith('.js')?'application/javascript':name.endsWith('.json')?'application/json':'application/octet-stream');
     res.end(await fs.readFile(path.join(pyDir,name)));return;
   }
   next();
  });}
 }]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__runtime'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',error=>complete({ok:false,error:String(error)}));timeout=setTimeout(()=>complete({ok:false,error:'Browser timeout'}),210000);
 const output=await result;console.log(JSON.stringify({...output,secretRequests},null,2));assert.equal(output.ok,true);assert.equal(secretRequests,0,'No learner network request reached synthetic endpoint');
}finally{
 clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-code-runtime-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
