// Real browser route verification. References are trusted synthetic test inputs;
// actual checker only receives the cumulative files we explicitly submit.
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
const fixture='<!doctype html><meta charset="utf-8"><title>SPRIQ Python/TS project routes</title><script type="module">const localAssets='+JSON.stringify(Boolean(pyDir))+';'+String.raw`
import {PYTHON_PROJECT_ROUTES} from '/src/data/projectRoutes/python.ts';
import {TYPESCRIPT_PROJECT_ROUTES} from '/src/data/projectRoutes/typescript.ts';
import {checkProjectRouteMilestone as check} from '/src/services/projectRouteChecker.ts';
import {PYODIDE_INDEX_URL} from '/src/services/pyodideRunner.ts';
const nativeFetch=window.fetch.bind(window);
if(localAssets)window.fetch=(url,options)=>{
 if(typeof url==='string'&&url.startsWith(PYODIDE_INDEX_URL))return nativeFetch('/__py-assets/'+url.slice(PYODIDE_INDEX_URL.length),options);
 return nativeFetch(url,options);
};
const traces=[],passed=[];
const plans=[...PYTHON_PROJECT_ROUTES,...TYPESCRIPT_PROJECT_ROUTES];
function filesFor(plan,i,wrong=false,missing=false){
 const files=new Map((plan.supportFiles??[]).map(f=>[f.path,{...f}]));
 for(let n=0;n<=i;n++){
   if(missing&&n===0)continue;
   const m=plan.milestones[n];
   files.set(m.path,{path:m.path,code:wrong&&n===i?m.starter:m.reference});
 }
 return [...files.values()];
}
async function verify(plan,i,expected,wrong=false,missing=false){
 const m=plan.milestones[i],files=filesFor(plan,i,wrong,missing);
 const r=await check(plan,i,files);
 const label=plan.projectId+':'+m.id+(wrong?' starter':missing?' missing prior':' reference');
 traces.push({label,status:r.status,feedback:r.feedback,stderr:r.run?.stderr?.slice(0,800),tests:r.run?.testResults?.map(x=>[x.name,x.passed,x.detail?.slice(0,180)])});
 if(r.status!==expected)throw Error(label+' expected '+expected+' got '+r.status+' '+JSON.stringify(traces.at(-1)));
 if(expected==='pass'&&i===plan.milestones.length-1&&!r.run?.stdout?.startsWith('<!doctype html>'))throw Error(label+' final must emit real HTML');
 passed.push(label);
 document.title='Proofs '+passed.length+' '+label;
}
try{
 for(const plan of plans){
  for(let i=0;i<plan.milestones.length;i++)await verify(plan,i,'pass');
  await verify(plan,0,'fail',true);
  await verify(plan,plan.milestones.length-1,'fail',true);
  const missing=await check(plan,plan.milestones.length-1,filesFor(plan,plan.milestones.length-1,false,true));
  if(!['fail','review'].includes(missing.status))throw Error(plan.projectId+' missing previous stage '+missing.status);
  passed.push(plan.projectId+' missing prior rejected');
  await nativeFetch('/__route-progress',{method:'POST',body:JSON.stringify({plan:plan.projectId,checks:passed.length})});
 }
 await nativeFetch('/__route-result',{method:'POST',body:JSON.stringify({ok:true,passed,traces})});
}catch(error){await nativeFetch('/__route-result',{method:'POST',body:JSON.stringify({ok:false,passed,traces,error:String(error)})});}
`+'</script>';
let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-python-ts-routes-'));
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
  name:'python-ts-route-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://127.0.0.1').pathname;
   if(u==='/__routes'){res.setHeader('content-type','text/html; charset=utf-8');res.end(fixture);return;}
   if(u==='/__route-result'||u==='/__route-progress'){let data='';for await(const part of req)data+=part;res.end('ok');const parsed=JSON.parse(data);if(u==='/__route-result')complete(parsed);else console.log('Progress',parsed);return;}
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
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__routes'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',error=>complete({ok:false,error:String(error)}));timeout=setTimeout(()=>complete({ok:false,error:'Browser timeout'}),330000);
 const output=await result;
 console.log(JSON.stringify({ok:output.ok,checks:output.passed?.length,error:output.error,last:output.traces?.slice(-4)},null,2));
 assert.equal(output.ok,true);assert.equal(output.passed.length,90);
}finally{
 clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-python-ts-routes-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
