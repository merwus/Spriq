// End-to-end smoke: disposable origin, disposable browser profile, no account or external API calls.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER || (process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let resolve;const result=new Promise(r=>resolve=r);
const html=`<!doctype html><meta charset="utf-8"><iframe id="app" style="border:0;width:390px;height:780px"></iframe><script type="module">
const frame=document.getElementById('app'),checks=[];
const doc=()=>frame.contentDocument,sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label){const end=Date.now()+15000;while(Date.now()<end){const v=f();if(v)return v;await sleep(35);}throw Error('Timeout: '+label);}
const visible=e=>e&&e.getClientRects().length;
const find=(sel,p)=>[...doc().querySelectorAll(sel)].find(e=>visible(e)&&p(e));
const click=async(sel,p,label)=>{(await wait(()=>find(sel,p),label)).click();await sleep(15)};
const textclick=(s)=>click('button',b=>b.textContent.trim()===s,s);
const body=()=>doc()?.body?.innerText||'';
function check(ok,label){if(!ok)throw Error(label);checks.push(label);}
try{
 const {STUDY_COURSES}=await import('/src/data/studyPlaybooks.ts');
 const {INTERVIEW_TRACKS}=await import('/src/data/interviewCatalog.ts');
 const key='spriq_study_notes_v1';
 const note={id:'private-fixture',title:'Мой черновик',subject:'Черновики',content:'Сохранить без изменений.',tags:['личное'],sourceKind:'text',pinned:false,createdAt:'2026-01-01',updatedAt:'2026-01-02'};
 localStorage.setItem(key,JSON.stringify([note]));
 frame.src='/#/study_assistant';
 await click('.card-interactive',b=>b.textContent.includes('Тренажёр собеседований'),'Interview hub');
 async function verify(c){
   await wait(()=>find('.study-reader',e=>e.getAttribute('aria-label')===c.title),c.id);
   for(const [i,u] of c.units.entries()){
     await wait(()=>find('.study-lesson h3',e=>e.textContent.includes(u.title)),u.id);
     await textclick('Свериться с разбором');
     check(body().includes(u.review),c.id+'/'+u.id+' model');
     await click('.study-options button',b=>b.textContent===u.options[(u.key+1)%3],'incorrect');
     await wait(()=>body().includes('Пока нет.'),'corrective feedback');
     await click('.study-options button',b=>b.textContent===u.options[u.key],'correct');
     await wait(()=>body().includes('Верно. '),'success feedback');
     check(!doc().querySelector('.study-lesson textarea').disabled,c.id+'/'+u.id+' draft available');
     await textclick(i===3?'К итоговой работе':'Следующий шаг');
   }
   await wait(()=>body().includes(c.cap),'capstone');
   const boxes=doc().querySelectorAll('.study-criterion input');check(boxes.length===3,c.id+' three criteria');
   for(const box of boxes){box.click();await sleep(20);}
   await wait(()=>body().includes('3 из 3 критериев отмечено.'),'self assessment');
   check(doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,c.id+' fits mobile');
 }
 for(const t of INTERVIEW_TRACKS){
    const roles=await wait(()=>doc().querySelector('[data-testid=interview-role]'), 'role selector');roles.value=t.id;roles.dispatchEvent(new Event('change',{bubbles:true}));await sleep(35);
    await click('[data-testid=interview-preparation-example]>summary',()=>true,t.id);
    await verify(STUDY_COURSES.find(c=>c.id===t.id));
    await click('[data-testid=interview-preparation-example]>summary',()=>true,'close supplemental guide');
    await click('[data-testid=interview-start]',()=>true,'start simulator');
    if(doc().querySelector('[data-testid=interview-replace]'))await textclick('Заменить и начать');
    await wait(()=>doc().querySelector('.tools-interview-question')&&t.questions.some(q=>body().includes(q.prompt)),'selected role opens real simulator');
    await click('button',b=>b.getAttribute('aria-label')==='Выйти','exit simulator');
 }
 await textclick('Помощник в учёбе');
 for(const [id,title] of [['notes','Конспекты'],['defense','Спринт-защита']]){
   await click('.card-interactive',b=>b.textContent.includes(title),id+' tile');
   await click('.study-disclosure>summary',()=>true,id+' open route');
   await verify(STUDY_COURSES.find(c=>c.id===id));
   await textclick('Помощник в учёбе');
 }
 check(JSON.stringify(JSON.parse(localStorage.getItem(key)))===JSON.stringify([note]),'personal fixture note unchanged');
 await fetch('/__study_result',{method:'POST',body:JSON.stringify({ok:true,checks:checks.length})});
}catch(e){await fetch('/__study_result',{method:'POST',body:JSON.stringify({ok:false,checks:checks.length,error:String(e),last:checks.at(-1),text:body().slice(0,600)})});}
</script>`;
let edge,server,timeout;const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-study-test-'));
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'study-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  if(req.url==='/__study'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
  if(req.url==='/__study_result'){let body='';for await(const chunk of req)body+=chunk;res.end('ok');resolve(JSON.parse(body));return;}
  if(req.url?.startsWith('/api/')){res.setHeader('content-type','application/json');res.end(req.url.startsWith('/api/auth/me')?'{"authenticated":false}':'{}');return;}
  next();
 });}}]});await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__study'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timeout=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),120000);
 const outcome=await result;console.log(JSON.stringify(outcome));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-study-test-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
