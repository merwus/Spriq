// All built-in Computer Science chapters, including project/manual rubric and automatic feedback.
// Real app route on a fresh loopback origin and a disposable browser profile.
// Requires Edge/Chrome (or SPRIQ_BROWSER) and the project dependencies. No real API or user DB.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser = process.env.SPRIQ_BROWSER || (process.platform === 'win32' ? path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe') : 'chromium');
let resolveResult;
const result = new Promise(r => { resolveResult = r; });
const puts = [];
let revision = 'v1', state = { mathSolved: 23, mathCorrect: 20 };
const user = { id: 7, username: 'Учебный профиль', avatarColor:'#0f766e', email:'fixture@example.invalid', isPro:false, role:'user' };
const html = `<!doctype html><meta charset="utf-8"><title>SPRIQ Studio assets regression</title><div id="root" style="width:390px"></div><script type="module" src="/tests/course-studio-assets-fixture.mjs"></script>`;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-studio-asset-ui-'));
let edge, server, timeout;
try {
  server=await createServer({root,cacheDir:path.join(dir,'vite'), logLevel:'error', server:{host:'127.0.0.1',hmr:false}, plugins:[{name:'fixture-api',configureServer(v){
    v.middlewares.use(async(req,res,next)=>{
      const url=req.url?.split('?')[0];const json=(v,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(v));};
      if(url==='/__smoke'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
      if(url==='/api/course-assets'&&req.method==='POST'){let raw='';for await(const part of req)raw+=part;const match=raw.match(/course_[a-f0-9-]{36}/);await new Promise(r=>setTimeout(r,500));json({id:'a'.repeat(32),courseId:match?.[0],url:'/api/course-assets/'+'a'.repeat(32),name:'fixture.png',mimeType:'image/png',size:19,createdAt:''});return;}
      if(url==='/api/course-assets'){const courseId=new URL(req.url,'http://127.0.0.1').searchParams.get('course_id');json({assets:[{id:'b'.repeat(32),courseId,url:'/api/course-assets/'+'b'.repeat(32),name:'fixture.pdf',mimeType:'application/pdf',size:29,createdAt:''}]});return;}
      if(url==='/__stats'){json({puts:puts.length});return;}
      if(url==='/__result'){let body=''; for await(const part of req)body+=part;json({ok:true});resolveResult(JSON.parse(body));return;}
      if(url==='/api/auth/me'){json({authenticated:true,user});return;}
      if(url==='/api/user/progress'){
        if(req.method==='GET'){json({userId:user.id,progress:{state,updatedAt:revision}});return;}
        let body='';for await(const part of req)body+=part;const value=JSON.parse(body);
        if(value.userId!==user.id||value.expectedUpdatedAt!==revision){json({},409);return;}
        puts.push(value);state=value.state;revision='v'+(puts.length+1);json({updatedAt:revision});return;
      }
      if(url?.startsWith('/api/')){json({},503);return;}
      next();
    });
  }}]});
  await server.listen(0);
  const url='http://127.0.0.1:'+server.httpServer.address().port+'/__smoke';
  edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,url],{windowsHide:true,stdio:'ignore'});
  edge.on('error',e=>resolveResult({ok:false,error:String(e)}));
  timeout=setTimeout(()=>resolveResult({ok:false,error:'Browser timeout'}),120000);
  const outcome=await result;
  console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
} finally {
  clearTimeout(timeout);
  if(edge && edge.exitCode===null)edge.kill();
  if(server)await server.close();
  // Only remove the directory returned by mkdtemp in this run.
  const real=await fs.realpath(dir), temp=await fs.realpath(tmpdir());
  if(path.dirname(real)===temp && path.basename(real).startsWith('spriq-studio-asset-ui-'))
    await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
