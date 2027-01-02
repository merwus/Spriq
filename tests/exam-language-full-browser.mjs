// Real localhost SPA entry point; disposable Chromium profile and synthetic guest data.
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const url=new URL(process.env.SPRIQ_URL||'http://localhost:5173');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-foreign-exam-qa-'));
const wait=ms=>new Promise(r=>setTimeout(r,ms)), j=JSON.stringify, checks=[];
let edge,ws,ev;
function ok(label,condition){assert.ok(condition,label);checks.push(label);console.log('PASS',label);}
async function until(fn,label,ms=20000){const end=Date.now()+ms;let err;while(Date.now()<end){try{const result=await fn();if(result)return result;}catch(e){err=e;}await wait(80);}throw Error('Timeout: '+label+(err?' '+String(err):''));}
try {
 edge=spawn(browser,['--headless','--disable-background-networking','--disable-extensions','--no-first-run','--disable-gpu','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,...(process.env.SPRIQ_CHROMIUM_NO_SANDBOX==='1'?['--no-sandbox']:[]),'about:blank'],{stdio:'ignore',windowsHide:true});
 const port=await until(async()=>(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'browser');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 const calls=new Map(),errors=[];let seq=0;
 ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.exception?.description??x.params.exceptionDetails.text);if(x.method==='Page.javascriptDialogOpening')void cmd('Page.handleJavaScriptDialog',{accept:false});const c=calls.get(x.id);if(c){calls.delete(x.id);x.error?c.fail(Error(JSON.stringify(x.error))):c.ok(x.result);}});
 const cmd=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;calls.set(id,{ok,fail});ws.send(JSON.stringify({id,method,params}));});
 ev=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const has=s=>until(()=>ev('Boolean(document.querySelector('+j(s)+')?.getClientRects().length)'),s);
 const body=()=>ev('document.body.innerText');
 const text=t=>until(async()=>String(await body()).includes(t),t);
 const click=async(s,txt='')=>{await until(()=>ev(`(()=>{const e=[...document.querySelectorAll(${j(s)})].find(e=>e.getClientRects().length&&!e.disabled&&e.textContent.includes(${j(txt)}));if(!e)return false;e.scrollIntoView({block:'center'});e.click();return true;})()`),s+' '+txt);await wait(80);};
 const edit=async(s,value)=>{await has(s);await ev(`(()=>{const e=document.querySelector(${j(s)});const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${j(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(110);};
 const fits=()=>ev('document.documentElement.scrollWidth<=innerWidth+1');
 const route=async hash=>{await ev('location.hash='+j('#/'+hash));await wait(160);};
 const width=width=>cmd('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});
 await cmd('Page.enable');await cmd('Runtime.enable');
 await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const fetchActual=window.fetch.bind(window);window.fetch=(input,init)=>new URL(typeof input==='string'?input:input.url??input,location.href).pathname.startsWith('/api/')?Promise.resolve(Response.json({},{status:503})):fetchActual(input,init);})()`});
 await width(390);await cmd('Page.navigate',{url:url.origin+'/#/overview'});
 await until(()=>ev('document.readyState==="complete"&&!!document.querySelector(".overview-workspace")'),'overview');
 ok('foreign-exam modules do not load on the initial overview',!(await ev('performance.getEntriesByType("resource").some(r=>/examFull(?:German|French|Spanish|Chinese)\.ts/.test(r.name))')));
 const captureDir=process.env.SPRIQ_EXAM_CAPTURE_DIR;if(captureDir)await fs.mkdir(captureDir,{recursive:true});
 async function capture(label,view){if(!captureDir)return;await wait(250);const frame=await cmd('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(captureDir,label.replace(':','-')+'-'+view+'.png'),Buffer.from(frame.data,'base64'));}
 const cases=[['ege','german','Немецкий','de-DE',38,4,190,17],['oge','german','Немецкий','de-DE',35,3,120,15],['ege','french','Французский','fr-FR',38,4,190,17],['oge','french','Французский','fr-FR',35,3,120,15],['ege','spanish','Испанский','es-ES',38,4,190,17],['oge','spanish','Испанский','es-ES',35,3,120,15],['ege','chinese','Китайский','zh-CN',29,3,180,14]];
 if(process.env.SPRIQ_EXAM_COMPAT==='1')cases.unshift(['ege','english','Английский','en-GB',38,4,190,17]);
 async function fresh(exam){await ev('(()=>{localStorage.clear();location.hash="#/learning";location.reload()})()');await wait(550);await click('[data-track='+exam+']');}
 for(let k=0;k<cases.length;k++){
  const [exam,subject,name,locale,written,oral,minutes,spokenMinutes]=cases[k],label=exam+':'+subject,firstOral=written+1,total=written+oral;
  if(process.env.SPRIQ_EXAM_FILTER&&!label.includes(process.env.SPRIQ_EXAM_FILTER))continue;
  await width([320,390,1280][k%3]);await fresh(exam);if(exam==='oge')ok(label+' no unsupported Chinese OGE',!(await body()).includes('Китайский язык'));
  await click('.exam-subject-card',name);ok(label+' all 25 papers and written/oral timing',await ev('document.querySelector(".exam-list-controls select").options.length===25&&document.querySelector(".exam-intro").innerText.includes("Письменная: '+minutes+' мин")&&document.querySelector(".exam-intro").innerText.includes("Устная: '+spokenMinutes+' мин отдельно")'));
  if(subject==='english'){await click('button','По номеру');await edit('.exam-drill .exam-field select',firstOral)}else{await click('button','Разделы работы');await has('.exam-language-sections');ok(label+' five actual sections',await ev('document.querySelectorAll(".exam-language-sections .exam-topic-card").length===5'));await click('.exam-language-sections button','Говорение');}await has('.exam-drill .exam-task');ok(label+' spoken drill starts at first oral task',await ev('document.querySelector(".exam-drill .exam-field select").value==="'+firstOral+'"&&document.querySelector(".exam-task").textContent.includes("Устное № 1")'));
  await click('.exam-drill .exam-task summary','Устный ответ');await click('.exam-drill .exam-task button','Отметить устный ответ');await click('.exam-drill button','Сверить с образцом');await has('.exam-worked');ok(label+' manual oral review only',await ev('document.querySelector(".exam-worked").textContent.includes("Образец для самопроверки")'));
  await click('.exam-drill button','Другая вариация № '+firstOral);ok(label+' oral repeat keeps position',await ev('document.querySelector(".exam-drill .exam-field select").value==="'+firstOral+'"&&document.querySelector("[aria-label=\\"Вариация задания\\"]").value!=="1"'));
  await click('button','Пробные варианты');await edit('.exam-list-controls select','25');await ev('document.querySelector(".exam-intro").scrollIntoView({block:"start"})');await capture(label,'setup');
  const spec=await ev('(async()=>{const c=await import("/src/data/examCatalog.ts");const v=c.getVariantSummaries('+j(exam)+','+j(subject)+')[24];const ts=c.buildFullVariantTasks(v.exam,v.subjectId,v);return {id:v.id,answer:ts[0].correctAnswer,max:ts[0].maxPoints,audioLocale:ts[0].audioLocale}})()');
  ok(label+' first audio locale matches source',spec.audioLocale===locale);
  await click('.exam-check input[type=checkbox]');ok(label+' distinct two-part/combined choice',await ev('document.querySelector(".exam-timing-control select").value==="parts"&&document.querySelector(".exam-timing-control select").options.length===2'));
  await click('.exam-intro button','Начать полный вариант');await has('.exam-task');
  const runkey='spriq_exam_v3:'+JSON.stringify(['guest',exam,'mock:'+spec.id]);
  const read='JSON.parse(localStorage.getItem('+j(runkey)+'))';
  ok(label+' written deadline is exact',await ev('(()=>{const r='+read+';return r.languagePhase.stage==="written"&&r.deadline-r.started==='+minutes+'*60000})()'));
  ok(label+' written navigator excludes oral and no transcript solutions',await ev('document.querySelectorAll(".exam-number-grid button").length==='+written+'&&!document.querySelector(".exam-worked")&&![...document.querySelectorAll(".exam-task summary")].some(e=>e.textContent.includes("Расшифровка"))'));
  await click('.exam-task .exam-audio button','Прослушать аудио');
  ok(label+' UI requests correct speech locale, even when service unavailable',await until(()=>ev('(async()=>{const p=await import("/src/services/speechPlayback.ts");return p.getSpeechPlaybackState().requestedLocale==='+j(locale)+'})()'),label+' speech locale'));
  const input='.exam-task input:not([type=radio])';
  if(await ev('!!document.querySelector('+j(input)+')'))await edit(input,spec.answer);else await ev('(()=>{const r=[...document.querySelectorAll(".exam-task input[type=radio]")].find(r=>r.value==='+j(spec.answer)+');if(!r)throw Error("key not reachable");r.click()})()');
  ok(label+' answer saved',await ev(read+'.answers[1]==='+j(spec.answer)));
  await cmd('Page.reload');await has('.exam-task');ok(label+' reload preserves written answer+timer',await ev('('+read+').answers[1]==='+j(spec.answer)+'&&!!document.querySelector("[role=timer]")'));
  await click('button','Завершить письменную досрочно');await has('[role=alertdialog]');
  if(subject==='chinese'){await ev('(()=>{const r='+read+';r.deadline=Math.max(r.started,Date.now()-1);localStorage.setItem('+j(runkey)+',JSON.stringify(r))})()');await cmd('Page.reload');}
  else await click('[role=alertdialog] button','Закрыть письменную часть');
  await has('[aria-label="Перерыв между частями"]');await capture(label,'phase');
  ok(label+' phase boundary preserves answers, stops clock, hides solutions and final history',await ev('(()=>{const r='+read+';return r.languagePhase.stage==="awaiting-oral"&&r.ended===null&&r.deadline===null&&r.answers[1]==='+j(spec.answer)+'&&!document.querySelector(".exam-worked")&&!Object.keys(localStorage).some(x=>x.startsWith("spriq_private_v1:")&&x.includes("\\"attempt\\""))})()'));
  if(subject==='chinese')ok('Chinese written expiry on restore is independent of page timer',await ev(read+'.languagePhase.writtenExpired===true'));
  await cmd('Page.reload');await has('[aria-label="Перерыв между частями"]');
  if(subject==='english'||subject==='german'||subject==='chinese'){await ev('(()=>{window.realSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='+j(runkey)+'&&JSON.parse(v).languagePhase?.stage==="oral")throw new DOMException("fixture quota","QuotaExceededError");return window.realSet.call(this,k,v)}})()');await click('button','Начать устную часть');await text('Не удалось сохранить переход');ok(label+' failed storage cannot start an unsaved oral timer',await ev('!!document.querySelector("[aria-label=\\"Перерыв между частями\\"]")&&!document.querySelector("[role=timer]")&&'+read+'.languagePhase.stage==="awaiting-oral"'));await ev('Storage.prototype.setItem=window.realSet');await cmd('Page.reload');await has('[aria-label="Перерыв между частями"]');}
  await click('button','Начать устную часть');await has('.exam-task');
  ok(label+' oral deadline and lock on written positions',await ev('(()=>{const r='+read+';return r.languagePhase.stage==="oral"&&r.cursor==='+firstOral+'&&r.deadline-Date.now()<='+spokenMinutes+'*60000&&r.deadline-Date.now()>'+spokenMinutes+'*60000-10000&&document.querySelectorAll(".exam-number-grid button").length==='+oral+'})()'));
  await click('.exam-task summary','Устный ответ');await click('.exam-task button','Отметить устный ответ');await click('button','Завершить досрочно');await click('[role=alertdialog] button','Сдать работу');await has('.exam-result');
  ok(label+' full result counts only keyed points, preserves oral pending',await ev('document.querySelector(".exam-result .exam-metrics>div:nth-child(2) strong").textContent.startsWith("'+spec.max+'/")&&document.querySelector(".exam-result").innerText.includes("требует проверки")'));
  await click('button','Разбор заданий');await has('.exam-worked');
  ok(label+' transcript after submission, not before',await ev('[...document.querySelectorAll(".exam-task summary")].some(e=>e.textContent.includes("Расшифровка"))&&document.querySelector(".exam-worked").innerText.includes("Верно")'));
  await click('.full-exam .exam-disclosure > summary','Номера заданий');await click('.exam-number-grid button',String(firstOral));await has('.exam-worked');
  ok(label+' oral marked manual after submission',await ev('document.querySelector(".exam-worked").innerText.includes("Нужна проверка")&&!document.querySelector(".exam-task textarea")'));
  ok(label+' responsive',await fits());
  await click('button','К результату');await click('button','К вариантам');
  if(exam==='ege'&&subject==='german'){await ev('(()=>{const key='+j(runkey)+',raw=localStorage.getItem(key);sessionStorage.setItem("fixture-run-save",raw);localStorage.setItem(key,JSON.stringify({...JSON.parse(raw),cursor:'+String(total+1)+'}))})()');await cmd('Page.reload');await text('Сохранённая попытка повреждена');ok(label+' phased cursor beyond paper rejected without archive or auto-reset',await ev('!document.querySelector(".exam-task")&&'+read+'.cursor==='+String(total+1)));await ev('(()=>{localStorage.setItem('+j(runkey)+',sessionStorage.getItem("fixture-run-save"));sessionStorage.removeItem("fixture-run-save")})()');await cmd('Page.reload');await text('Открыть результат');
   await click('button','Начать заново');await click('[role=alertdialog] input[type=checkbox]');await edit('[role=alertdialog] .exam-timing-control select','combined');await click('[role=alertdialog] .btn-primary','Начать заново');await has('.exam-task');
   ok(label+' explicitly combined timed practice keeps old v1 run format and whole navigator',await ev('(()=>{const r='+read+';return r.languagePhase===undefined&&r.deadline-r.started==='+String(minutes+spokenMinutes)+'*60000&&document.querySelectorAll(".exam-number-grid button").length==='+String(total)+'})()'));}
 }
 ok('no uncaught page exceptions',errors.length===0);
 console.log(JSON.stringify({passed:checks.length}));
}catch(error){if(ev)try{console.error('BODY',String(await ev('document.body.innerText.slice(-2500)')))}catch{}throw error;}
finally{ws?.close();if(edge&&edge.exitCode===null)edge.kill();const temp=await fs.realpath(os.tmpdir()),target=await fs.realpath(dir);if(path.dirname(target)===temp&&path.basename(target).startsWith('spriq-foreign-exam-qa-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});}
