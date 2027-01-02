// Quantitative browser usability checks: disposable profile; read-only/fake status API.
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
const origin=process.env.SPRIQ_TEST_ORIGIN||'http://localhost:5173';
const edge=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'):'chromium');
const baseline=process.argv.includes('--baseline'),dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-language-ux-'));
let inspect;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const checks=[],metrics=[];let child,ws;
async function wait(f,label,ms=12000){const limit=Date.now()+ms;while(Date.now()<limit){const x=await Promise.resolve().then(f).catch(()=>false);if(x)return x;await sleep(60);}throw Error('timeout '+label);}
function check(b,label){if(!baseline)assert.ok(b,label);checks.push([label,Boolean(b)]);}
try{
 child=spawn(edge,['--headless','--disable-gpu','--disable-extensions','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore',windowsHide:true});
 const port=await wait(async()=>(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
 const calls=new Map();let seq=0;ws.addEventListener('message',e=>{const out=JSON.parse(e.data);if(calls.has(out.id)){const req=calls.get(out.id);calls.delete(out.id);out.error?req.no(Error(out.error.message)):req.ok(out.result);}});
 const send=(method,params={})=>new Promise((ok,no)=>{const id=++seq;calls.set(id,{ok,no});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 inspect=()=>ev('document.body.innerText.slice(0,1000)');
 const exists=sel=>wait(()=>ev('!!document.querySelector('+JSON.stringify(sel)+')'),sel);
 const click=async(sel,label='')=>wait(()=>ev('(()=>{const e=[...document.querySelectorAll('+JSON.stringify(sel)+')].find(e=>e.getClientRects().length&&!e.disabled&&e.textContent.includes('+JSON.stringify(label)+'));if(!e)return false;e.scrollIntoView({block:"center"});e.click();return true;})()'),sel+' '+label);
 const measure=async(label,selector)=>{await exists(selector);for(const theme of ['light','dark'])for(const width of [320,390,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:840,deviceScaleFactor:1,mobile:false});await ev('document.documentElement.dataset.theme='+JSON.stringify(theme));await ev('document.documentElement.style.scrollBehavior="auto"; window.scrollTo(0,0);document.querySelector("main")?.scrollTo(0,0)');await sleep(150);
  const m=await ev('(()=>{const el=document.querySelector('+JSON.stringify(selector)+'),r=el.getBoundingClientRect();const ctx=document.createElement("canvas").getContext("2d");const nodes=[];for(let n=el;n;n=n.parentElement)nodes.unshift(n);ctx.fillStyle=document.documentElement.dataset.theme==="dark"?"#101719":"#ffffff";ctx.fillRect(0,0,1,1);for(const n of nodes){ctx.fillStyle=getComputedStyle(n).backgroundColor;ctx.fillRect(0,0,1,1)}const bg=ctx.getImageData(0,0,1,1).data;ctx.fillStyle=getComputedStyle(el).color;ctx.fillRect(0,0,1,1);const fg=ctx.getImageData(0,0,1,1).data;const lum=v=>{const a=[...v].slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2]};return {top:Math.round(r.top),bottom:Math.round(r.bottom),height:r.height,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,contrast:Math.round((Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05)*100)/100,lock:document.documentElement.hasAttribute("data-no-scroll")};})()');
  metrics.push({label,theme,width,...m});check(!m.overflow,label+' no overflow '+width+' '+theme);check(m.contrast>=4.5,label+' control contrast '+width+' '+theme);check(m.height>=40,label+' target height '+width+' '+theme);if(label.endsWith('tabs')||label.endsWith('next'))check(m.top<740,label+' first-screen action '+width+' '+theme);
 }};
 await send('Page.enable');await send('Runtime.enable');
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`const originalFetch=globalThis.fetch.bind(globalThis);globalThis.fetch=(input,init={})=>{const url=new URL(typeof input==="string"?input:input.url,location.href);if(!url.pathname.startsWith("/api/"))return originalFetch(input,init);const b=url.pathname==="/api/auth/me"?{authenticated:false}:url.pathname==="/api/health"?{ok:true}:{};return Promise.resolve(new Response(JSON.stringify(b),{status: url.pathname.includes("/status")?503:200,headers:{"Content-Type":"application/json"}}));};`});
 await send('Page.navigate',{url:origin+'/#/learning'});await click('button[data-track=languages]');
 for(const name of ['Английский','Немецкий']){
  await click('button.lang-catalog-card',name);await exists('.lang-today');
  await measure(name+' tabs','.lang-tabs .segmented-btn.active');
  await measure(name+' next','.lang-today-main>.btn');
  check(await ev('document.querySelector(".lang-tabs").compareDocumentPosition(document.querySelector(".lang-today"))&4'),name+' tabs occur before next card in DOM');
  await click('.lang-tabs button','Практика');await exists('.lang-practice');
  check(await ev('!document.querySelector(".lang-today")'),name+' practice has no competing course-level lesson CTA');
  await click('button','Все языки');
 }
 await ev('location.hash="#/study_assistant"');await click('button.assistant-choice','Конспекты');
 await click('button','Из материала');await exists('[data-testid=notes-generator]');
 await measure('notes source','.notes-source-tabs .segmented-btn.active');
 await ev('(()=>{const e=document.querySelector("[data-testid=notes-source-input]");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(e,"Учебный пример текста конспекта.");e.dispatchEvent(new Event("input",{bubbles:true}));})()');
 await wait(()=>ev('!document.querySelector("[data-testid=notes-generate]").disabled'),'note action enabled');
 await measure('notes generate','[data-testid=notes-generate]');
 check(await ev('document.querySelector(".notes-source-tabs").compareDocumentPosition(document.querySelector(".notes-local-grid"))&4'),'source chooser first');
 await click('[data-testid=notes-generator-close]');await wait(()=>ev('!document.querySelector("[data-testid=notes-generator]")'),'close notes');
 await click('.tools-backbar button');await click('button.assistant-choice','Спринт-защита');await exists('[data-testid=defense-generate]');
 await measure('defense start','[data-testid=defense-generate]');
 check(await ev('!document.documentElement.hasAttribute("data-no-scroll")'),'defense page naturally scrolls');
 check(await ev('!document.querySelector(".tools-defense-demo")'),'defense long walkthrough unmounted until requested');
 if(!baseline){await click('.defense-preview summary');await exists('.tools-defense-demo');check(true,'preview opens on explicit request');await click('.defense-preview summary');await wait(()=>ev('!document.querySelector(".tools-defense-demo")'),'preview unmounted');check(true,'closing preview removes animation activity');
 await click('.defense-mode-choice','Свой вариант');await exists('#defense-custom-prompt');check(await ev('document.querySelector(".defense-mode-choice[aria-pressed=true]").textContent.includes("Свой вариант")'),'custom format action exposes active selection and prompt');}
 console.log(JSON.stringify({baseline,checks,metrics},null,2));
}catch(e){console.error(JSON.stringify({checks,metrics,body:await inspect?.().catch(()=>null),error:e.message},null,2));process.exitCode=1;}finally{ws?.close();if(child&&child.exitCode===null)child.kill();const base=await fs.realpath(os.tmpdir()),target=await fs.realpath(dir);if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-language-ux-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});}
