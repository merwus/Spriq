import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let resolveResult;
const result=new Promise(r=>{resolveResult=r;});
const html='<!doctype html><meta charset="utf-8"><title>SPRIQ persistent route fixture</title><script type="module" src="/tests/project-route-store-fixture.mjs"></script>';
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-route-test-'));
let edge,server,timeout;
try{
  server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'route-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
    const url=req.url?.split('?')[0];if(url==='/__route'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
    if(url==='/__result'){let body='';for await(const part of req)body+=part;res.end('ok');resolveResult(JSON.parse(body));return;}
    if(url?.startsWith('/api/')){res.statusCode=503;res.end('{}');return;}
    next();
  });}}]});
  await server.listen(0);
  const url='http://127.0.0.1:'+server.httpServer.address().port+'/__route';
  edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,url],{windowsHide:true,stdio:'ignore'});
  edge.on('error',e=>resolveResult({ok:false,error:String(e)}));
  timeout=setTimeout(()=>resolveResult({ok:false,error:'Browser timeout'}),90000);
  const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{
  clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
  const actual=await fs.realpath(dir),base=await fs.realpath(tmpdir());
  if(path.dirname(actual)===base&&path.basename(actual).startsWith('spriq-route-test-'))await fs.rm(actual,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
