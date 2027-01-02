// Real React runner and real sandbox Worker on a disposable loopback origin.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const testWidth=Number(process.env.SPRIQ_IV_WIDTH||320);
assert.ok([320,390,1280].includes(testWidth));
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-interview-runner-'));
const browser=process.env.SPRIQ_BROWSER || (process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let resolve;const result=new Promise(r=>{resolve=r;});let child,timer,server;
try {
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'warn',server:{host:'127.0.0.1',hmr:false,fs:{allow:[root,await fs.realpath(path.join(root,'node_modules'))]}},plugins:[{name:'interview-runner-test',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  if(req.url==='/__result'){let body='';for await(const c of req)body+=c;res.end('ok');resolve(JSON.parse(body));return;}
  if(req.url==='/__interview'){res.setHeader('content-type','text/html; charset=utf-8');res.end(await v.transformIndexHtml('/__interview','<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root" style="max-width:'+testWidth+'px"></div><script type="module" src="/tests/interview-session-fixture.mjs"></script>'));return;}
  next();
 });}}]});await server.listen(0);
 child=spawn(browser,['--headless','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--disable-extensions','--window-size='+testWidth+',850',...(process.env.SPRIQ_CHROMIUM_NO_SANDBOX==='1'?['--no-sandbox']:[]),'--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__interview'],{stdio:'ignore',windowsHide:true});
 child.on('error',e=>resolve({ok:false,error:String(e)}));child.on('exit',code=>{if(code)resolve({ok:false,error:'Browser exited '+code});});
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),75000);const out=await result;console.log(JSON.stringify(out,null,2));assert.equal(out.ok,true);
} finally {clearTimeout(timer);child?.kill();await server?.close();const d=await fs.realpath(dir);if(path.dirname(d)===await fs.realpath(os.tmpdir())&&path.basename(d).startsWith('spriq-interview-runner-'))await fs.rm(d,{recursive:true,force:true,maxRetries:4}).catch(()=>{});}
