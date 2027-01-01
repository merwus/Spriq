// Real browser coverage of placement keyboard focus and browser-local writing
// drafts. All requests use this isolated loopback fixture; no real user data.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture=path.join(root,'__language_draft_focus_fixture.js').replaceAll('\\','/');
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await f();if(v)return v;}catch{}await sleep(75);}throw Error('Timeout: '+label);}
const fixtureJs=`
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';
import { ForeignLanguagesPage } from './src/pages/ForeignLanguagesPage.tsx';import './src/index.css';
const root=createRoot(document.getElementById('root'));
localStorage.setItem('spriq_lang_selected_v1',new URL(location.href).searchParams.get('lang')||'de');
window.mountWritingScope=(learnerScope='guest')=>flushSync(()=>root.render(React.createElement(ForeignLanguagesPage,{learnerScope,onLessonSolved:()=>{}})));
window.mountWritingScope('account:801');
`;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-language-draft-focus-'));
let edge,server,ws;
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
   name:'language-draft-focus-fixture',resolveId(id){if(id==='/__language_draft_focus_fixture.js')return fixture;},load(id){if(id===fixture)return fixtureJs;},configureServer(v){v.middlewares.use((req,res,next)=>{
     const url=req.url?.split('?')[0];if(url==='/__language_draft_seed'||url==='/__language_draft_scope'){
       res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><div id=root></div>'+ (url==='/__language_draft_scope'?'<script type="module" src="/__language_draft_focus_fixture.js"></script>':''));return;
     }
     if(url?.startsWith('/api/')){res.setHeader('content-type','application/json');res.end(JSON.stringify(url==='/api/auth/me'?{authenticated:false}:url==='/api/courses'?{courses:[]}:{}));return;}next();
   });}
 }]});await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,origin+'/__language_draft_seed'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'page');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let id=0;const commands=new Map();
 ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(commands.has(r.id)){const {resolve,reject}=commands.get(r.id);commands.delete(r.id);if(r.error)reject(Error(JSON.stringify(r.error)));else resolve(r.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;commands.set(key,{resolve,reject});ws.send(JSON.stringify({id:key,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const checks=[];function check(c,label){assert.ok(c,label);checks.push(label);}
 async function click(text,scope='body',prefix=false){
   const expr=`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(scope)}+' button')].find(e=>e.getClientRects().length&&!e.disabled&&(${prefix?'e.textContent.trim().startsWith('+JSON.stringify(text)+')':'e.textContent.trim()==='+JSON.stringify(text)}));if(!b)return false;b.focus();b.click();return true;})()`;
   await wait(()=>ev(expr),text);await sleep(100);
 }
 async function key(key,shift=false){
   const windowsVirtualKeyCode={Enter:13,Tab:9,Escape:27}[key];
   const params={key,code:key,windowsVirtualKeyCode,nativeVirtualKeyCode:windowsVirtualKeyCode,modifiers:shift?8:0};
   await send('Input.dispatchKeyEvent',{type:'keyDown',...params,...(key==='Enter'?{text:'\r'}:{})});
   await send('Input.dispatchKeyEvent',{type:'keyUp',...params});
   await sleep(110);
 }
 const dialog='[role=dialog][aria-label="Тест уровня"]';
 const focusedIn=()=>ev(`!!document.activeElement?.closest(${JSON.stringify(dialog)})`);
 const writeSelector='#language-written-answer';
 const currentDraft=()=>ev(`document.querySelector('${writeSelector}')?.value`);
 const setDraft=text=>ev(`(()=>{const t=document.querySelector('${writeSelector}');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,${JSON.stringify(text)});t.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
 async function writing(){
   await click('Практика','body');
   await click('Письмо','body',true);await wait(()=>ev(`!!document.querySelector('${writeSelector}')`),'writing textarea');
 }
 async function waitCourse(){await wait(()=>ev("!!document.querySelector('.lang-course-header')"),'language course');}
 async function changeLevel(level){
   await ev(`(()=>{const s=[...document.querySelectorAll('label select')].find(s=>[...s.options].some(o=>o.value===${JSON.stringify(level)}));if(!s)throw Error('missing level');s.value=${JSON.stringify(level)};s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await sleep(120);
 }
 await send('Page.enable');
 for(const size of [320,390]){
   await send('Emulation.setDeviceMetricsOverride',{width:size,height:780,deviceScaleFactor:1,mobile:false});
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   await send('Page.navigate',{url:origin+'/__language_draft_seed'});
   await wait(()=>ev("location.pathname==='/__language_draft_seed'&&document.readyState==='complete'"),'seed');
   await ev("localStorage.clear();localStorage.setItem('spriq_learning_section_v1','languages');localStorage.setItem('spriq_lang_selected_v1','de');true");
   await send('Page.navigate',{url:origin+'/#/learning'});await waitCourse();
   await click('Параметры'); await click('Пройти тест уровня');await wait(()=>ev(`!!document.querySelector(${JSON.stringify(dialog)})`),'placement dialog');
   check(await focusedIn(),size+' focus starts inside placement dialog');
   await ev(`(()=>{const choice=document.querySelector(${JSON.stringify(dialog)}+' .lang-choice');choice.focus();choice.click();return true;})()`);
   await ev(`[...document.querySelectorAll(${JSON.stringify(dialog)}+' button')].find(b=>b.textContent.trim()==='Далее').focus()`);
   await key('Enter');
   check(await ev(`document.querySelector(${JSON.stringify(dialog)}).textContent.includes('Вопрос 2')`),size+' Next advances with real Enter');
   check(await focusedIn(),size+' focus stays in modal when Next becomes disabled');
   await key('Tab');check(await focusedIn(),size+' Tab cannot step behind the modal');
   await key('Escape');
   check(await ev(`!document.querySelector(${JSON.stringify(dialog)})`),size+' Escape closes modal');
   check(await ev("document.activeElement?.textContent.trim()==='Параметры'"),size+' focus returns to persistent settings trigger');
   await writing();const first='Mein Entwurf bleibt erhalten '+size;await setDraft(first);await sleep(100);
   await changeLevel('A1');await changeLevel('ALL');
   check(await currentDraft()===first,size+' writing preserved after level changes');
   await click('Чтение (','body',true);await click('Письмо (','body',true);
   check(await currentDraft()===first,size+' writing preserved after practice tab switch');
   await send('Page.reload');await waitCourse();await writing();
   check(await currentDraft()===first,size+' writing preserved after full reload');
   check(await ev("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1"),size+' no page overflow in writing lab');
 }
 // Direct component fixture with intentionally changing learner scope while the
 // same writing screen remains mounted, using the very same local origin.
 await send('Page.navigate',{url:origin+'/__language_draft_scope?lang=de'});await waitCourse();await writing();
 check(!(await currentDraft()),'Account A cannot read the guest draft');
 await setDraft('Account A has a private draft');
 await ev("window.mountWritingScope('account:802')");await sleep(150);
 check(!(await currentDraft()),'Account B cannot read account A draft');
 await setDraft('Account B has a different private draft');
 await ev("window.mountWritingScope('account:801')");await sleep(150);
 check(await currentDraft()==='Account A has a private draft','Returning to account A restores only its draft');
 await ev("window.mountWritingScope('guest')");await sleep(150);
 check(await currentDraft()==='Mein Entwurf bleibt erhalten 390','Guest restores only guest draft');
 // English writing uses this shared component and explicit account scope, too.
 await send('Page.navigate',{url:origin+'/__language_draft_scope?lang=en'});await waitCourse();
 await click('Практика','body',true);await click('Письмо','body',true);await wait(()=>ev(`!!document.querySelector('${writeSelector}')`),'English writing');
 check(!(await currentDraft()),'Account A German draft not shown for English task');
 await setDraft('My English draft');
 await ev("window.mountWritingScope('account:802')");await sleep(150);
 check(!(await currentDraft()),'English draft isolated by account');
 await ev("window.mountWritingScope('account:801')");await sleep(150);
 check(await currentDraft()==='My English draft','English writing restored for correct account');
 console.log(JSON.stringify({checks:checks.length,details:checks},null,2));
}finally{
 ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-language-draft-focus-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
