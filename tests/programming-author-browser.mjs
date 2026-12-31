/** Actual browser engines validate advanced authored contracts with synthetic inputs.
 * Set SPRIQ_PYODIDE_DIR to the five pinned official Pyodide 0.27.3 release assets.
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
const pyDir=process.env.SPRIQ_PYODIDE_DIR;
let complete;const result=new Promise(resolve=>complete=resolve);
const fixture='<!doctype html><meta charset="utf-8"><title>SPRIQ Author Contracts</title><script type="module">const localAssets='+JSON.stringify(Boolean(pyDir))+';'+String.raw`
import {PROGRAMMING_LANGUAGES} from '/src/data/programmingCurriculum.ts';
import {checkCodeWithAi} from '/src/services/codeApi.ts';
import {checkProgrammingSql} from '/src/services/programmingSqlCheck.ts';
import {PYODIDE_INDEX_URL} from '/src/services/pyodideRunner.ts';
const nativeFetch=window.fetch.bind(window);
if(localAssets)window.fetch=(url,options)=>typeof url==='string'&&url.startsWith(PYODIDE_INDEX_URL)?nativeFetch('/__py-assets/'+url.slice(PYODIDE_INDEX_URL.length),options):nativeFetch(url,options);
const byId=id=>PROGRAMMING_LANGUAGES.flatMap(l=>l.topics.map(t=>({...t,lang:l.id}))).find(t=>t.id===id);
const checks=[], notes=[], post=v=>nativeFetch('/__result',{method:'POST',body:JSON.stringify(v)});
const check=(condition,label,detail)=>{if(!condition)throw Error(label+': '+JSON.stringify(detail).slice(0,2000));checks.push(label);document.title='Passed '+checks.length+' '+label};
try{
 for(const id of ['py_files','py_packaging_profiling','py_security_std','py_async','py_asyncio_deep','py_context_mgr','py_typing_protocols']){
   const t=byId(id),r=await checkCodeWithAi(t.lang,t.solutionCode,t,{testCode:t.testCode});
   notes.push({id,verification:r.verification,engine:r.engine,feedback:r.feedback});
   if(!localAssets&&r.verification==='review'&&r.run?.verification==='unavailable'){checks.push(id+' unavailable honestly (provide pinned assets)');break;}
   check(r.passed&&r.verification==='tests'&&r.run?.verification==='executed',id+' actual Python tests',r);
 }
 for(const id of ['ts_ambient_dts','ts_mapped_types','ts_unknown_never','ts_modules_tsconfig','ts_generic_constraints','ts_partial','ts_readonly']){
   const t=byId(id),r=await checkCodeWithAi(t.lang,t.solutionCode,t,{testCode:t.testCode});
   notes.push({id,verification:r.verification,engine:r.engine,feedback:r.feedback});
   check(r.passed,id+' actual TypeScript contract',r);
 }
 for(const [id,bad] of [['ts_funcs','function sum(a:number,b:number){return a-b}; function assert(){}'],['ts_mapped_types','type Nullable<T>=T;'],['ts_ambient_dts','declare module "legacy-lib" { export function run(code:number):string; }']]){
   const t=byId(id),r=await checkCodeWithAi(t.lang,bad,t);check(!r.passed,id+' incorrect reference rejected',r);
 }
 for(const id of ['sql_schema_constraints_v2','sql_dml_safe_v2','sql_indexes','sql_normalization','sql_views_triggers','sql_transactions','sql_window']){
   const t=byId(id),r=await checkProgrammingSql(t.solutionCode,t);check(r.ok&&r.matchesExpected===true,id+' actual SQLite result/state',r);
 }
 const t=byId('sql_views_triggers'),bad=await checkProgrammingSql("CREATE TABLE top_sql AS SELECT user_id,score FROM attempts WHERE module='sql' AND score>=80;",t);
 check(bad.matchesExpected===false,'Static copy fails dynamic view test',bad);
 for(const id of ['py_gil_concurrency','ts_event_loop']){const t=byId(id),r=await checkCodeWithAi(t.lang,t.solutionCode,t);check(!r.passed&&r.manualReviewAvailable&&r.verification==='review',id+' explicit manual-only exercise',r);}
 await post({ok:true,checks,notes});
}catch(error){await post({ok:false,checks,notes,error:String(error)});}
`+'</script>';
let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-author-browser-'));
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
  name:'author-contract-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://127.0.0.1').pathname;
   if(u==='/__author'){res.setHeader('content-type','text/html; charset=utf-8');res.end(fixture);return;}
   if(u==='/__result'){let data='';for await(const part of req)data+=part;res.end('ok');complete(JSON.parse(data));return;}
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
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+path.join(dir,'profile'),'http://127.0.0.1:'+server.httpServer.address().port+'/__author'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',error=>complete({ok:false,error:String(error)}));timeout=setTimeout(()=>complete({ok:false,error:'Browser timeout'}),210000);
 const output=await result;console.log(JSON.stringify(output,null,2));assert.equal(output.ok,true);
}finally{
 clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-author-browser-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
