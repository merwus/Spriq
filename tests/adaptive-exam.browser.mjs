async function scenario(){
 const frame=document.querySelector('iframe'),w=()=>frame.contentWindow,d=()=>frame.contentDocument,sleep=n=>new Promise(r=>setTimeout(r,n)),all=s=>[...d().querySelectorAll(s)],text=()=>d().body?.innerText??'',checks=[];
 const ok=(x,title)=>{if(!x)throw Error(title);checks.push(title);};
 async function until(fn,name){const t=Date.now();while(Date.now()-t<15000){const x=fn();if(x)return x;await sleep(35)}throw Error('Timeout: '+name);}
 async function click(name){const b=await until(()=>all('button').find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.trim()===name),'click '+name);b.click();await sleep(70);}
 function edit(el,value){const proto=el.tagName==='SELECT'?w().HTMLSelectElement.prototype:w().HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,String(value));el.dispatchEvent(new (w().Event)(el.tagName==='SELECT'?'change':'input',{bubbles:true}));}
 try{
 frame.src='/#/overview';await click('Настроить мой план');await until(()=>d().querySelector('select option[value=informatics]'),'subjects');await click('Сохранить план');
 ok(!!d().querySelector('section[aria-label="Мой план"]'),'Overview plan replaces hero when configured');const week=d().querySelector('.adaptive-week');week.querySelector('summary').click();ok(week.querySelectorAll('ol li').length===7,'Seven local calendar days scheduled');
 await click('Пройти короткую диагностику');const session=()=>d().querySelector('[aria-label="Персональная практика"]');
 await until(()=>session()?.innerText.includes('Количество программ исполнителя'),'diagnostic focus');const first=session().querySelector('.exam-pre').textContent;ok(!session().innerText.includes('Ключ:'),'No key or tutor shortcut for unattempted diagnostic');edit(session().querySelector('input'),'-99999');await click('Проверить мой ответ');ok(session().innerText.includes('Не совпало с ключом')&&session().innerText.includes('Ключ:'),'A real checked mistake with solution');
 await click('К готовности');await click('Исправить слабую тему');await until(()=>session()?.innerText.includes('Количество программ исполнителя'),'same skill');ok(session().querySelector('.exam-pre').textContent!==first&&!session().innerText.includes('Кратчайший путь'),'Fresh task with exact skill, not another same-number skill');ok(session().innerText.includes('знакомого шаблона'),'Honest family label');
 await click('К готовности');await click('К предмету');await click('Начать полный вариант');await until(()=>d().querySelector('.exam-task input:not([type=radio])'),'first full answer');edit(d().querySelector('.exam-task input:not([type=radio])'),'-42');await click('Завершить досрочно');await click('Сдать работу');await until(()=>d().querySelector('.exam-result'),'first full result');ok(text().includes('История и навыки'),'Result links to immutable history');await click('К вариантам');await click('Начать заново');const modal=d().querySelector('[role=alertdialog]');ok(modal.innerText.includes('останется в истории'),'Reset tells user which data stays');modal.querySelector('.btn-primary').click();await until(()=>d().querySelector('.exam-task'),'second run');await click('Завершить досрочно');await click('Сдать работу');await click('История и навыки');
 const h=await until(()=>all('summary').find(q=>q.innerText.includes('История пробников · 2')),'two runs');h.click();const records=h.parentElement.querySelectorAll(':scope>details');ok(records.length===2,'Two submitted versions of the same paper survive');records[1].querySelector('summary').click();records[1].querySelector(':scope>details>summary').click();ok(records[1].innerText.includes('-42'),'First submitted answer survives and can be reopened');ok(!records[0].innerText.includes('-42'),'Second run does not inherit answers');
 w().location.hash='#/overview';await until(()=>d().querySelector('section[aria-label="Мой план"]'),'plan after return');ok(text().includes('Исправить ошибку'),'Overview recommends actual unsolved error');
 const disclosure=d().querySelector('.adaptive-week');if(!disclosure.open)disclosure.querySelector('summary').click();disclosure.querySelector(':scope>details>summary').click();
 const chooser=disclosure.querySelector('select');edit(chooser,'mock');await sleep(120);const primary=d().querySelector('.adaptive-plan .btn-primary');primary.click();await until(()=>d().querySelector('.full-exam'),'planned paper');ok(text().includes('ПОЛНЫЙ ПРОБНЫЙ'),'Manual schedule routes to complete exam, not a random drill');
 frame.style.width='320px';await sleep(100);ok(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,'320px exam UI fits');w().location.hash='#/overview';await until(()=>d().querySelector('.adaptive-plan'),'plan mobile');ok(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,'320px plan fits');
 await fetch('/__exam_result',{method:'POST',body:JSON.stringify({ok:true,checks})});
 }catch(e){await fetch('/__exam_result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(e),text:text().slice(0,3200)})});}
}
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let resolveResult,edge,server,timeout;const result=new Promise(r=>resolveResult=r);
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-adaptive-exam-'));
try{
 const html='<!doctype html><meta charset="utf-8"><iframe style="width:390px;height:760px"></iframe><script type="module">('+scenario.toString()+')()</script>';
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),optimizeDeps:{noDiscovery:true,include:['react','react-dom','react-dom/client','react/jsx-runtime','react/jsx-dev-runtime','lucide-react','chess.js']},logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'full-exam-test',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const uri=req.url?.split('?')[0];if(uri==='/__exam_harness'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
   if(uri==='/__exam_result'){let body='';for await(const s of req)body+=s;res.end('ok');resolveResult(JSON.parse(body));return;}
   if(uri?.startsWith('/api/')){res.statusCode=uri==='/api/auth/me'?200:503;res.setHeader('content-type','application/json');res.end(uri==='/api/auth/me'?'{"authenticated":false}':'{}');return;}next();
 })}}]});await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__exam_harness'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolveResult({ok:false,error:String(e)}));
 timeout=setTimeout(()=>resolveResult({ok:false,error:'Browser timeout'}),120000);
 const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();const real=await fs.realpath(dir),temp=await fs.realpath(tmpdir());if(path.dirname(real)===temp&&path.basename(real).startsWith('spriq-adaptive-exam-'))await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
