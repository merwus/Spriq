// Execute each authored workspace against the real browser sandboxes.
// Requires local, verified Pyodide; set SPRIQ_BROWSER for a Chromium/Edge executable.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {extraFiles,bugs} from './interview-workspace-solutions.mjs';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-interview-workspace-'));
const fixture='<!doctype html><meta charset="utf-8"><script type="module">const refs='+JSON.stringify(extraFiles)+';const bugs='+JSON.stringify(bugs)+';'+String.raw`
import {INTERVIEW_WORKSPACE_QUESTIONS as banks} from '/src/data/interviewWorkspaceQuestions.ts';
import {runSandboxCode} from '/src/services/codeSandbox.ts';
const checks=[];
try {
 for(const q of Object.values(banks).flat()){
  const ws=q.workspace;
  const make=extras=>[...ws.starterFiles,...Object.entries(extras).map(([path,code])=>({path,code}))];
  const ok=make(refs[q.id]);
  const wrong=make({...refs[q.id],...bugs[q.id]});
  const missing=ok.filter(f=>f.path!==ws.requiredPaths.at(-1));
  const print=q.lang==='python'?'print('+JSON.stringify(q.expectedOutput)+')':'console.log('+JSON.stringify(q.expectedOutput)+')';
  const constant=ok.map(f=>f.path===ws.entryPath?{...f,code:print}:f);
  for(const [kind,files,expect] of [['correct',ok,true],['buggy',wrong,false],['missing',missing,false],['constant',constant,false]]){
   const code=files.find(f=>f.path===ws.entryPath)?.code??'';
   const r=await runSandboxCode(q.lang,code,q.expectedOutput,{testCode:q.testCode,files,entryPath:ws.entryPath,timeoutMs:10000});
   if(r.verification==='unavailable'||r.passedTest!==expect)throw Error(q.id+'/'+kind+': '+JSON.stringify(r).slice(0,2000));
   if(expect&&(!r.testResults||r.testResults.length<3||!r.testResults.every(t=>t.passed)))throw Error(q.id+': actual tests missing');
   checks.push({label:q.id+'/'+kind,passes:r.testResults?.filter(t=>t.passed).length??0,duration:r.durationMs});
   document.title=checks.length+' passed';
  }
 }
 await fetch('/__workspace-result',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(error){await fetch('/__workspace-result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error)})});}
`+'</script>';
let result,server,child,timeout;
const received=new Promise(r=>result=r);
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1'},plugins:[{name:'interview-workspace-fixture',configureServer(s){s.middlewares.use((req,res,next)=>{
  if(req.url==='/__workspace'){res.setHeader('content-type','text/html');res.end(fixture);return;}
  if(req.method==='POST'&&req.url==='/__workspace-result'){let body='';req.on('data',d=>body+=d);req.on('end',()=>{result(JSON.parse(body));res.end('ok')});return;}next();
 });}}]});
 await server.listen(0);
 child=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__workspace'],{stdio:'ignore',windowsHide:true});
 child.on('error',e=>result({ok:false,error:String(e)}));
 timeout=setTimeout(()=>result({ok:false,error:'Browser timeout'}),210000);
 const output=await received; console.log(JSON.stringify(output,null,2));assert.equal(output.ok,true,output.error);assert.equal(output.checks.length,36);
}finally{
 clearTimeout(timeout);child?.kill();await server?.close();
 await fs.rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});
}
