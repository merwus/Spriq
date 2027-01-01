// Requires the official Pyodide assets (python scripts/setup_pyodide.py) and a Chromium browser.
// Exercises actual isolated browser runtimes through the same public entry point as the interview UI.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { solutions, counterexamples } from './interview-dynamic-solutions.mjs';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-interview-dynamic-'));
const fixture='<!doctype html><meta charset="utf-8"><script type="module">const refs='+JSON.stringify(solutions)+';const wrong='+JSON.stringify(counterexamples)+';'+String.raw`
import { IT_DYNAMIC_SPECIALIZATIONS as tracks } from '/src/data/interviewSpecializationsDynamic.ts';
import { runSandboxCode } from '/src/services/codeSandbox.ts';
const checks=[];
try {
 for(const t of tracks) for(const q of t.questions.filter(q=>q.type==='code')){
  for(const [kind,source,expect] of [['reference',refs[q.id],true],['wrong',wrong[q.id],false]]){
   const res=await runSandboxCode(q.lang,source,q.expectedOutput,{testCode:q.testCode,sqlSolution:q.sqlSolution,sqlCases:q.sqlCases,timeoutMs:10000});
   if(res.passedTest!==expect || res.verification==='unavailable') throw Error(q.id+'/'+kind+': '+JSON.stringify(res).slice(0,900));
   if(q.lang==='sql'){
    if(res.testResults?.length!==1+q.sqlCases.length)throw Error(q.id+': не все наборы проверены');
    if(expect){
     // A memorised table must pass the public seed but fail the other two.
     const literal=v=>v===null?'NULL':typeof v==='number'?String(v):"'"+v.replaceAll("'","''")+"'";
     const replay=res.sqlTable.rows.map(r=>'SELECT '+r.map(literal).join(',')).join(' UNION ALL ');
     const fixed=await runSandboxCode('sql',replay,'',{sqlSolution:q.sqlSolution,sqlCases:q.sqlCases});
     if(fixed.passedTest!==false||!fixed.testResults[0].passed||fixed.testResults.slice(1).every(t=>t.passed))throw Error(q.id+': константная таблица прошла');
     checks.push(q.id+'/replay-rejected');
    }
   }
   checks.push(q.id+'/'+kind); document.title=checks.length+' passed';
  }
 }
 await fetch('/__report',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(err){await fetch('/__report',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(err)})});}
`+'</script>';
let result,server,child,timeout;
const received=new Promise(r=>result=r);
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1'},plugins:[{name:'interview-test',configureServer(s){s.middlewares.use((req,res,next)=>{
  if(req.url==='/__interview'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}
  if(req.method==='POST'&&req.url==='/__report'){let body='';req.on('data',d=>body+=d);req.on('end',()=>{result(JSON.parse(body));res.end('ok')});return;}next();
 });}}]});
 await server.listen(0);
 child=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__interview'],{stdio:'ignore',windowsHide:true});
 child.on('error',e=>result({ok:false,error:String(e)}));
 timeout=setTimeout(()=>result({ok:false,error:'Browser timeout'}),210000);
 const output=await received; console.log(JSON.stringify(output,null,2));assert.equal(output.ok,true,output.error);assert.equal(output.checks.length,27);
}finally{
 clearTimeout(timeout);child?.kill();await server?.close();
 await fs.rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});
}
