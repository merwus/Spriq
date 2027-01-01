/** Actual learner routes in a disposable Edge profile. No personal data, recording or AI calls. */
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import assert from 'node:assert/strict';
const edge=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-lang-live-'));
let p,ws,server;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await f();if(v)return v;}catch{}await sleep(100)}throw Error('Timeout: '+label);}
try{
 p=spawn(edge,['--headless','--disable-gpu','--disable-extensions','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--window-size=1280,950','--user-data-dir='+dir,(process.env.SPRIQ_TEST_ORIGIN||'http://localhost:5173')+'/#/learning'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'Edge page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let serial=0;const pending=new Map();ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(pending.has(r.id)){const cb=pending.get(r.id);pending.delete(r.id);r.error?cb.reject(Error(JSON.stringify(r.error))):cb.resolve(r.result)}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const exists=sel=>wait(()=>ev('!!document.querySelector('+JSON.stringify(sel)+')'),sel);
 const click=async(sel,txt='')=>wait(()=>ev('(()=>{const e=[...document.querySelectorAll('+JSON.stringify(sel)+')].find(e=>e.getClientRects().length&&!e.disabled&&e.textContent.includes('+JSON.stringify(txt)+'));if(!e)return false;e.scrollIntoView({block:"center"});e.click();return true;})()'),sel+' '+txt);
 const checks=[];const check=(v,label)=>{assert.ok(v,label);checks.push(label);};
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await click('button[data-track=languages]');
 for(const name of ['Английский','Немецкий','Французский','Испанский','Китайский']){
  await click('button.lang-catalog-card',name);
  await wait(()=>ev('document.querySelector(".lang-display")?.textContent?.includes('+JSON.stringify(name)+')'),name);
  check(await ev('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),name+' route at 390px, no horizontal overflow');
  await click('button','Все языки');
 }
 await ev('location.hash="#/study_assistant"');
 await click('button.assistant-choice','Конспекты');
 await click('button','Из материала');await exists('[data-testid=notes-generator]');
 check(await ev('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),'Live note form fits 390px');
 await click('[data-testid=notes-generator-close]');await wait(()=>ev('!document.querySelector("[data-testid=notes-generator]")'),'close without saving');
 console.log(JSON.stringify({checks:checks.length,details:checks},null,2));
}finally{
 ws?.close();if(p&&p.exitCode===null)p.kill();
 const base=await fs.realpath(os.tmpdir()),target=await fs.realpath(dir);
 if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-lang-live-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});
}
