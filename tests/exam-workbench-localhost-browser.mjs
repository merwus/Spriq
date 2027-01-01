// Real localhost SPA entry point; disposable Chromium profile and synthetic guest data.
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const url=new URL(process.env.SPRIQ_URL||'http://localhost:5173');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-exams-qa-'));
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
 await width(390);await cmd('Page.navigate',{url:url.origin+'/#/learning'});
 await click('[data-track=ege]');await click('.exam-subject-card','Мат. база');
 await click('.exam-check input[type=checkbox]');await click('button','Начать полный вариант');
 await edit('.exam-task input:not([type=radio])','6');await click('button','Завершить досрочно');
 await has('[role=alertdialog] .btn-primary');await ev(`(()=>{const k=Object.keys(localStorage).find(k=>k.includes('mock:ege_math_base_mock2027_v1'));const r=JSON.parse(localStorage[k]);const real=Date.now;Date.now=()=>r.deadline+1;try{document.querySelector('[role=alertdialog] .btn-primary').click();}finally{Date.now=real;}})()`);
 await text('Время истекло');ok('deadline checked at confirmation and stored exactly at deadline',await ev(`(()=>{const k=Object.keys(localStorage).find(k=>k.includes('mock:ege_math_base_mock2027_v1'));const r=JSON.parse(localStorage[k]);return r.expired&&r.ended===r.deadline&&r.answers[1]==='6'})()`));
 await click('button','Разбор заданий');await has('.exam-worked');ok('review shows accepted answer and no change field', await ev(`document.querySelector('.exam-worked').innerText.includes('Верно')&&!document.querySelector('.exam-task input:not([type=radio])')`));
 await click('button','К результату');await click('button','К вариантам');await click('button','По номеру');
 const a='.exam-drill .exam-task input:not([type=radio])',num='.exam-drill .exam-field select';
 await has(a);await ev(`window.realStore=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(String(k).includes('practice:ege_math_base_mock2027_v1'))throw Error('synthetic quota');return window.realStore.call(this,k,v)}`);
 await edit(a,'draft one');await edit(num,2);await edit(a,'draft two');
 await text('не смог сохранить');
 await ev('Storage.prototype.setItem=window.realStore');
 await click('button','Повторить сохранение');await edit(num,1);
 ok('both unsaved drill drafts survived editing a second number',await ev(`(()=>{const k=Object.keys(localStorage).find(k=>k.includes('practice:ege_math_base_mock2027_v1'));const r=JSON.parse(localStorage[k]);return r[1].input==='draft one'&&r[2].input==='draft two'&&document.querySelector(${j(a)}).value==='draft one'})()`));
 await edit(a,'6');await click('button','Проверить ответ');await text('Верно');await click('button','Другая вариация № 1');
 ok('repeat practice keeps number and selects a different variation',await ev("document.querySelector('.exam-drill .exam-field select').value==='1'&&document.querySelector('[aria-label=\"Вариация задания\"]').value!=='1'"));
 await width(320);ok('exam drill 320px fits width',await fits());
 await click('button','Все разделы обучения');await click('[data-track=digital]');await click('.digital-card','От таблицы к решению');
 await edit('[aria-label="Перейти к этапу"]',4);
 await ev(`window.realStore=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(String(k).includes('digital-progress'))throw Error('synthetic quota');return window.realStore.call(this,k,v)}`);
 await edit('.digital-controls textarea:nth-of-type(1)','unsaved first');
 // Each textarea is inside a distinct label: target by the labels or index.
 await ev(`(()=>{const e=document.querySelectorAll('.digital-controls textarea')[1];Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'unsaved second');e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await text('Все изменения остались');await ev('Storage.prototype.setItem=window.realStore');await click('button','Повторить сохранение');
 ok('workshop retains both fields after quota failure', await ev(`(()=>{const k=Object.keys(localStorage).find(k=>k.includes('digital-progress'));const r=JSON.parse(localStorage[k]);return r.finding==='unsaved first'&&r.limit==='unsaved second'})()`));
 ok('workshop 320px fits width',await fits());
 await route('overview');await click('button','Настроить мой план');await click('button','Сохранить план');await has('.adaptive-plan');
 ok('plan stores scoped exam goal, not a global preference',await ev("Object.keys(localStorage).some(k=>k.includes('personal-week')&&k.includes('guest'))"));
 ok('overview plan 320px fits width',await fits());
 await route('spriki');await click('button','Математика');await click('button','1. Начальная школа');await has('.tools-answer-motion');
 ok('four distinct visible math answer options',await ev(`new Set([...document.querySelectorAll('.spriki-page .tools-answer-motion .tabular')].map(e=>e.textContent)).size===4`));
 await click('.spriki-page .tools-answer-motion');await has('.tools-feedback');ok('single math choice is locked after feedback',await ev("[...document.querySelectorAll('.spriki-page .tools-answer-motion')].every(e=>e.disabled)"));
 ok('Spriki 320px fits width',await fits());
 await click('button','Сообщить об ошибке в задаче');await text('Не удалось отправить сообщение об ошибке');
 ok('offline feedback never displays a success confirmation',!(await body()).includes('сообщение об ошибке сохранено'));
 await ev(`(()=>{const orig=window.fetch;window.fetch=(input,init)=>new URL(typeof input==='string'?input:input.url??input,location.href).pathname==='/api/feedback'?Promise.resolve(Response.json({ok:true})):orig(input,init)})()`);
 await click('button','Сообщить об ошибке в задаче');await text('Сообщение отправлено');ok('synthetic acknowledged feedback becomes confirmed',await ev(`[...document.querySelectorAll('button')].some(b=>b.disabled&&b.textContent.includes('Сообщение отправлено'))`));
 ok('no uncaught page exceptions',errors.length===0);
 console.log(JSON.stringify({passed:checks.length}));
}catch(error){if(ev)try{console.error('BODY',String(await ev('document.body.innerText.slice(-2500)')))}catch{}throw error;}
finally{ws?.close();if(edge&&edge.exitCode===null)edge.kill();const temp=await fs.realpath(os.tmpdir()),target=await fs.realpath(dir);if(path.dirname(target)===temp&&path.basename(target).startsWith('spriq-exams-qa-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});}
