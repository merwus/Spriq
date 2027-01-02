// Real localhost SPA entry point; disposable Chromium profile and synthetic guest data.
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const url=new URL(process.env.SPRIQ_URL||'http://localhost:5173');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-exam-ux-'));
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
 const baseline=process.env.SPRIQ_UX_BASELINE==='1', metrics=[];
 const snap=async(name,sel,primary)=>{await has(sel);const m=await ev('(()=>{const root=document.querySelector('+j(sel)+'),p=root.querySelector('+j(primary)+'),b=root.getBoundingClientRect();const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility==="visible";return {buttons:[...root.querySelectorAll("button")].filter(e=>visible(e)&&!e.disabled).length,primaryButtons:[...root.querySelectorAll(".btn-primary")].filter(e=>visible(e)&&!e.disabled).length,headlineY:Math.round(b.top),primaryY:p?Math.round(p.getBoundingClientRect().top):null,pageOverflow:document.documentElement.scrollWidth>innerWidth+1}})()');metrics.push({width:viewport,theme,name,...m});ok(name+' viewport fit',!m.pageOverflow);};
 let viewport=320,theme='light';
 async function fresh(hash){await cmd('Page.navigate',{url:url.origin+'/#/'+hash});await until(()=>ev('document.readyState!=="loading"&&!!document.body'),'document');await ev('(()=>{localStorage.clear();localStorage.setItem("spriq_app_state_v1",JSON.stringify({theme:'+j(theme)+'}));location.reload()})()');await wait(600);await until(()=>ev('document.documentElement.dataset.theme==='+j(theme)),'theme');}
 for(const w of (process.env.SPRIQ_UX_EXTRA_ONLY==='1'?[]:[320,390,1280]))for(theme of ['light','dark']){
   viewport=w;await width(w);
   await fresh('learning');await click('[data-track=ege]');await click('.exam-subject-card','Мат. база');
   await snap('exam setup','.exam-workspace','.exam-intro .btn-primary');ok('25 full variants',await ev('document.querySelector(".exam-list-controls select").options.length===25'));
   await click('.exam-check input[type=checkbox]');await click('.exam-intro button','Начать полный вариант');
   await snap('active timer','.exam-workspace','.exam-task .btn-primary');ok('timer present',await ev('!!document.querySelector("[role=timer]")'));
   const input='.exam-task input:not([type=radio])';await edit(input,'6');await click('.exam-task button','Следующее');await click('.exam-task button','Назад');ok('answer retained',await ev('document.querySelector('+j(input)+').value==="6"'));
   if(!baseline){ok('task heading keyboard focus',await ev('document.activeElement===document.querySelector(".exam-task h3")'));await cmd('Page.reload'); await has('.exam-task');ok('timed draft reload',await ev('!!document.querySelector("[role=timer]")&&document.querySelector('+j(input)+').value==="6"'));}
   await click('button','Завершить досрочно');await has('[role=alertdialog]');await click('[role=alertdialog] button','Отмена');ok('cancel submit retains draft',await ev('document.querySelector('+j(input)+').value==="6"'));
   await click('button','Завершить досрочно');await click('[role=alertdialog] button','Сдать работу');await has('.exam-result');await click('button','Разбор заданий');await has('.exam-worked');
   ok('answers locked after submission',await ev('document.querySelector(".exam-worked").innerText.includes("Ваш ответ: 6")&&!document.querySelector(".exam-task input")'));
   await click('button','К результату');await snap('result','.exam-workspace','.exam-result .btn-primary');await click('button','К вариантам');await click('button','По номеру');
   const variant='.exam-drill .exam-variation-picker select';const old=await ev('document.querySelector('+j(variant)+').value');await snap('number drill','.exam-workspace','.exam-drill .exam-task .btn-primary');await edit('.exam-drill .exam-task input','9999');
   await click('.exam-drill button','Проверить ответ');await has('.exam-drill .exam-worked');await snap('drill feedback','.exam-workspace','.exam-drill .exam-worked .btn-primary');
   await click('.exam-drill button','Другая вариация № 1');ok('fresh variation retains task number',await ev('document.querySelector('+j(variant)+').value!=='+j(old)+'&&document.querySelector(".exam-drill .exam-field select").value==="1"'));
   await fresh('learning');await click('[data-track=digital]');await click('.digital-card','От таблицы к решению');await snap('workshop entry','.digital-work','.digital-panel .btn-primary');
   await edit('.digital-stepnav select','1');await has('input[placeholder="=…"]');await edit('input[placeholder="=…"]','=C2/B2*100');await click('.digital-panel .btn-primary','Проверить и продолжить');ok('workshop has real controls',await ev('!!document.querySelector(".digital-controls")'));
   await fresh('spriki');await snap('spriki hub','.spriki-page','.spriki-entry-grid button');await click('.spriki-entry-grid button','Математика');await click('.tools-panel-enter .tools-entry-card');await snap('math practice','.spriki-page','.tools-answer-motion');
   await click('.tools-answer-motion');await has('.tools-feedback');ok('math answer gives feedback',await ev('!!document.querySelector(".tools-feedback")'));
 }
 if(!baseline){
   viewport=320;theme='dark';await width(viewport);await fresh('learning');await click('[data-track=oge]');await click('.exam-subject-card','Литература');
   ok('OGE literature offers all 25 complete variants',await ev('document.querySelector(".exam-list-controls select").options.length===25'));
   await ev('document.querySelector(".exam-list-controls select").focus()');await edit('.exam-list-controls select','2');ok('full-variant keyboard select retains focus after remount',await ev('document.activeElement===document.querySelector(".exam-list-controls select")&&document.activeElement.value==="2"'));
   await click('.exam-check input[type=checkbox]');await click('.exam-intro button','Начать полный вариант');
   await click('.full-exam .exam-disclosure > summary','Номера заданий');await click('.exam-number-grid button','5');
   ok('OGE number grid closes and transfers focus',await ev('document.querySelector(".full-exam .exam-disclosure").open===false&&document.activeElement===document.querySelector(".exam-task h3")'));
   await edit('.exam-task textarea','Авторское развёрнутое решение для теста.');
   await ev('window.scrollTo(0,window.scrollY+150)');await wait(180);
   ok('sticky timer in mobile viewport',await ev('(()=>{const h=document.querySelector(".exam-run-head"),r=h.getBoundingClientRect(),m=document.querySelector(".mobile-header").getBoundingClientRect();return getComputedStyle(h).position==="sticky"&&r.top>=m.bottom-2&&r.bottom<innerHeight})()'));
   await click('.exam-task .btn-primary','Сдать вариант');await has('[role=alertdialog]');
   ok('confirm portal covers viewport',await ev('(()=>{const r=document.querySelector(".exam-prompt-backdrop").getBoundingClientRect();return r.top===0&&r.left===0&&Math.abs(r.height-innerHeight)<=1&&Math.abs(r.width-document.documentElement.clientWidth)<=1})()'));
   await ev('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');await until(()=>ev('!document.querySelector("[role=alertdialog]")'),'escape closes');
   ok('Escape retains OGE manual draft',await ev('document.querySelector(".exam-task textarea").value==="Авторское развёрнутое решение для теста."'));
   await click('.exam-task .btn-primary','Сдать вариант');await click('[role=alertdialog] .btn-primary','Сдать работу');await has('.exam-result');await click('button','Разбор заданий');await click('.full-exam .exam-disclosure > summary','Номера заданий');await click('.exam-number-grid button','5');
   ok('OGE submitted manual answer stays in review without automated grading',await ev('document.querySelector(".exam-worked").innerText.includes("Нужна проверка")&&document.querySelector(".exam-worked").innerText.includes("Авторское развёрнутое решение для теста.")&&!document.querySelector(".exam-task textarea")'));
   await click('button','К результату');await click('button','К вариантам');await click('button','Начать заново');await has('[role=alertdialog]');await ev('(()=>{const p=document.querySelector("[role=alertdialog]"),last=p.querySelector(".btn-primary");last.focus();last.dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",bubbles:true,cancelable:true}))})()');
   ok('reset modal tab wraps to timer control',await ev('document.activeElement===document.querySelector("[role=alertdialog] input[type=checkbox]")'));
   await ev('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');await until(()=>ev('!document.querySelector("[role=alertdialog]")'),'reset dismissal');
   ok('reset dismissed without loss',await ev('[...document.querySelectorAll(".exam-intro button")].some(b=>b.textContent.includes("Открыть результат"))'));
   await click('button','По номеру');await has('.exam-drill .exam-variation-picker select');await ev('document.querySelector(".exam-drill .exam-variation-picker select").focus()');await edit('.exam-drill .exam-variation-picker select','3');ok('variation keyboard select retains focus after remount',await ev('document.activeElement===document.querySelector(".exam-drill .exam-variation-picker select")&&document.activeElement.value==="3"'));
 }
 console.log('METRICS '+JSON.stringify(metrics));
 ok('no uncaught page exceptions',errors.length===0);
 console.log(JSON.stringify({passed:checks.length}));
}catch(error){if(ev)try{console.error('BODY',String(await ev('document.body.innerText.slice(-2500)')))}catch{}throw error;}
finally{ws?.close();if(edge&&edge.exitCode===null)edge.kill();const temp=await fs.realpath(os.tmpdir()),target=await fs.realpath(dir);if(path.dirname(target)===temp&&path.basename(target).startsWith('spriq-exam-ux-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});}
