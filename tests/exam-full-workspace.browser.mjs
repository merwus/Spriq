async function scenario(){
 const checks=[],errors=[],app=document.querySelector('iframe'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const doc=()=>app.contentDocument, w=()=>app.contentWindow, nodes=s=>Array.from(doc()?.querySelectorAll(s)??[]),txt=()=>doc()?.body?.innerText??'';
 const check=(v,t)=>{if(!v)throw Error(t);checks.push(t)};
 async function until(f,t){const end=Date.now()+14000;while(Date.now()<end){const v=f();if(v)return v;await sleep(35)}throw Error('Timeout: '+t)}
 const button=(s)=>nodes('button').find(b=>b.getClientRects().length&&b.textContent.trim()===s&&!b.disabled);
 async function click(s){(await until(()=>button(s),'click '+s)).click();await sleep(40)}
 function edit(el,v){const p=el.tagName==='TEXTAREA'?w().HTMLTextAreaElement.prototype:el.tagName==='SELECT'?w().HTMLSelectElement.prototype:w().HTMLInputElement.prototype;
   Object.getOwnPropertyDescriptor(p,'value').set.call(el,String(v));el.dispatchEvent(new (w().Event)(el.tagName==='SELECT'?'change':'input',{bubbles:true}));}
 async function section(exam,name){
  await until(()=>nodes('button.card-interactive').some(e=>e.textContent.includes(name))||nodes('button.card-interactive').some(e=>e.textContent.includes(exam+'')&&e.textContent.includes('предметов')),'subject or section');
  let sec=nodes('button.card-interactive').find(e=>e.textContent.includes(exam)&&e.textContent.includes('предметов'));if(sec){sec.click();await sleep(60)}
  (await until(()=>nodes('.exam-subject-card').find(e=>e.querySelector('strong')?.textContent.trim()===name),'subject '+name)).click();await sleep(50);
 }
 const answer=async task=>{const e=await until(()=>doc().querySelector('.exam-task'),'task');
  const input=e.querySelector('input:not([type=radio]),textarea'),a=task.correctAnswer??'Моё полное решение с пояснением и проверкой.';
  if(input)edit(input,a);else {const radios=Array.from(e.querySelectorAll('input[type=radio]'));const r=radios.find(x=>x.value===a);if(!r)throw Error('Radio key not renderable #'+task.taskNumber);r.click();}await sleep(30)};
 try{
  const catalog=await import('/src/data/examCatalog.ts');
  app.src='/#/learning';await section('ЕГЭ','Мат. база');
  const cs=doc().querySelector('.exam-list-controls select');check(cs?.options.length===25,'25 EGE variants discoverable from subject');
  edit(cs,25);await sleep(85);const v=catalog.getVariantSummaries('ege','math_base')[24],ts=catalog.buildFullVariantTasks('ege','math_base',v);await click('Начать полный вариант');
  check(!doc().querySelector('.exam-worked')&&!txt().includes('Ключ: '),'No solutions before submission');
  for(let i=0;i<ts.length;i++){
    await until(()=>doc().querySelector('.exam-task .badge')?.textContent.includes('Задание '+(i+1)+' из'), 'current number '+(i+1));
    await answer(ts[i]);
    if(i===2){await click('Выйти');await click('Отмена');check(!doc().querySelector('[role=alertdialog]'),'Leave confirmation cancelled, answer retained');app.contentWindow.location.reload();
       await until(()=>doc().querySelector('.exam-task .badge')?.textContent.includes('Задание 3 из'),'resume after reload');check(doc().querySelector('.exam-task input:not([type=radio])')?.value===ts[i].correctAnswer||doc().querySelector('.exam-task input:checked')?.value===ts[i].correctAnswer,'Resumed same number with answer');}
    if(i<ts.length-1)await click('Следующее');
  }
  await click('Сдать вариант');check(txt().includes('Заполнено '+ts.length+' из '+ts.length),'Whole paper complete');await click('Сдать работу');
  await until(()=>doc().querySelector('.exam-result'),'EGE result');
  check(txt().includes(ts.length+'/'+ts.length),'EGE successful result visible');check(!doc().querySelector('.exam-task input'),'Submitted answers locked');
  await click('Разбор заданий');check(!!doc().querySelector('.exam-worked'),'Worked solutions only in review');await click('К результату');await click('К вариантам');
  await click('По номеру');const f=doc().querySelector('.exam-drill .exam-pre'),old=f.textContent;const d=doc().querySelector('.exam-drill .exam-field select');check(d.options.length===ts.length,'Every number in drill');
  await answer(ts[0]);await click('Проверить ответ');check(txt().includes('Проверено: 1 / 25'),'Checked variation counted');
  await click('Другая вариация № 1');check(doc().querySelector('.exam-drill .exam-field select').value==='1'&&doc().querySelector('.exam-drill .exam-pre').textContent!==old,'Next variation keeps chosen number, changes actual problem');
  await click('Все предметы');await click('Все разделы обучения');await section('ОГЭ','Математика');
  const ov=catalog.getVariantSummaries('oge','math')[0],os=catalog.buildFullVariantTasks('oge','math',ov);await click('Начать полный вариант');
  for(let i=0;i<os.length;i++){await until(()=>doc().querySelector('.exam-task .badge')?.textContent.includes('Задание '+(i+1)+' из'),'OGE task '+(i+1));await answer(os[i]);if(i+1<os.length)await click('Следующее')}
  await click('Сдать вариант');await click('Сдать работу');await until(()=>doc().querySelector('.exam-result'),'OGE result');check(txt().includes(os.length+'/'+os.length)&&txt().includes('ручной проверкой'),'Full OGE paper complete, extended answers not falsely auto-graded');
  check(doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,'No horizontal overflow on mobile');await click('К вариантам');await click('Начать заново');const modal=doc().querySelector('[role=alertdialog]');modal.querySelector('input[type=checkbox]').click();modal.querySelector('.btn-primary').click();await until(()=>doc().querySelector('[role=timer]'),'timer persists');
  const rk=Object.keys(localStorage).find(k=>k.includes('mock:'+ov.id)),saved=JSON.parse(localStorage.getItem(rk));saved.started=Date.now()-4000;saved.deadline=Date.now()-1000;localStorage.setItem(rk,JSON.stringify(saved));w().location.reload();
  await until(()=>txt().includes('Время истекло'),'deadline respected on reload');check(!!doc().querySelector('.exam-result'),'Expired work is read-only');
  await click('К вариантам');await click('Все предметы');await section('ОГЭ','Английский');
  const ev=catalog.getVariantSummaries('oge','english')[0],eng=catalog.buildFullVariantTasks('oge','english',ev);await click('Начать полный вариант');
  const transcript=eng[0].audioText;check(Boolean(transcript)&&!!button('Прослушать аудио')&&!txt().includes(transcript),'Listening stimulus available as audio, not printed in active exam');
  const details=doc().querySelector('.full-exam .exam-disclosure');details.querySelector('summary').click();(await until(()=>doc().querySelectorAll('.exam-number-grid button')[eng.length-1],'all English numbers'))?.click();await sleep(80);
  const rec=await until(()=>Array.from(doc().querySelectorAll('.exam-task summary')).find(e=>e.textContent.includes('Устный ответ и запись')),'oral practice');rec.click();await click('Отметить устный ответ');check(doc().querySelector('.exam-task textarea').value.includes('Устный ответ'),'Spoken answer can be explicitly marked without microphone');
  await click('Сдать вариант');await click('Сдать работу');await click('Разбор заданий');const tr=nodes('summary').find(e=>e.textContent==='Расшифровка аудио');check(!!tr,'Transcript released only after finishing');tr.click();check(txt().includes(transcript.substring(0,55)),'Review transcript is readable');await click('К результату');await click('К вариантам');await click('Все предметы');
  await section('ОГЭ','Информатика');await click('По номеру');const iv=catalog.getVariantSummaries('oge','informatics')[0],it=catalog.buildFullVariantTasks('oge','informatics',iv),filetask=it.find(t=>t.attachments?.length);
  check(!!filetask,'Practical computer-science task includes source file');edit(doc().querySelector('.exam-drill .exam-field select'),filetask.taskNumber);await until(()=>doc().querySelector('.exam-files button'),'file control');
  const wp=w(),anchorClick=wp.HTMLAnchorElement.prototype.click;let downloaded=null;wp.HTMLAnchorElement.prototype.click=function(){downloaded={name:this.download,url:this.href}};
  doc().querySelector('.exam-files button').click();wp.HTMLAnchorElement.prototype.click=anchorClick;
  check(downloaded?.name===filetask.attachments[0].name&&downloaded.url.startsWith('blob:'),'Download delivers the expected filename and local blob');const blob=await wp.fetch(downloaded.url).then(r=>r.blob());check(blob.size>0,'Practical input file is nonempty');
  await click('Все предметы');app.style.width='320px';
  let covered=0;
  for(const kind of ['oge','ege']){
    if(kind==='ege')await click('Все разделы обучения');
    for(const subject of catalog.getSubjectsForExam(kind)){
      await section(kind==='ege'?'ЕГЭ':'ОГЭ',subject.shortName);
      const pick=await until(()=>doc().querySelector('.exam-list-controls select'),'picker '+subject.id);
      if(pick.options.length!==25)throw Error(kind+'/'+subject.id+' variant count '+pick.options.length);
      edit(pick,24);await sleep(45);await click('Начать полный вариант');
      const grid=await until(()=>doc().querySelector('.exam-number-grid'),'navigator'),numbers=Array.from(grid.querySelectorAll('button'),b=>Number(b.textContent));
      const first=doc().querySelector('.exam-task .exam-pre')?.textContent?.trim().length;
      const disclosure=grid.closest('details');if(!disclosure.open)disclosure.querySelector('summary').click();grid.querySelector('button:last-child').click();
      await until(()=>doc().querySelector('.exam-task .badge')?.textContent==='Задание '+subject.totalTasks+' из '+subject.totalTasks,'last task '+subject.id);
      check(numbers.length===subject.totalTasks&&numbers.every((n,i)=>n===i+1)&&first>0&&doc().querySelector('.exam-task .exam-pre').textContent.trim().length>0&&doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,kind+'/'+subject.id+': 25 mock choices, complete numbered navigator, first/last task, 320px');
      covered++;await click('Выйти');(await until(()=>doc().querySelector('[role=alertdialog] .btn-primary'),'confirm exit')).click();await click('Все предметы');
    }
  }
  check(covered===23,'All 23 subject tracks reached through the product');
  await fetch('/__exam_result',{method:'POST',body:JSON.stringify({ok:true,checks,errors})});
 }catch(e){await fetch('/__exam_result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(e),text:txt().slice(0,2000)})})}
}
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let resolveResult,edge,server,timeout;const result=new Promise(r=>resolveResult=r);
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-full-exam-'));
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
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();const real=await fs.realpath(dir),temp=await fs.realpath(tmpdir());if(path.dirname(real)===temp&&path.basename(real).startsWith('spriq-full-exam-'))await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
