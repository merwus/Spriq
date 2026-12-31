// Opt-in check of actual localhost:5173, using a disposable guest browser profile. No user account or OS setting is changed.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=await mkdtemp(path.join(tmpdir(),'spriq-motion-local-final-'));
const exe=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const edge=spawn(exe,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws,seq=0,pending=new Map();const checks=[];
const check=(condition,label)=>{assert.ok(condition,label);checks.push(label);};
try{
 let port;for(let i=0;i<100;i++){try{port=Number((await readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break;}catch{}await sleep(100)}
 assert.ok(port);const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id&&pending.has(x.id)){pending.get(x.id)(x);pending.delete(x.id)}};
 const call=(method,params={})=>new Promise(r=>{const id=++seq;pending.set(id,r);ws.send(JSON.stringify({id,method,params}))});
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value};
 const wait=async(expr,label)=>{for(let n=0;n<150;n++){try{const v=await ev(expr);if(v)return v;}catch{}await sleep(100)}throw Error('Timeout '+label)};
 async function click(sel){let rect=await wait(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,sel);await call('Input.dispatchMouseEvent',{type:'mouseMoved',...rect});await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...rect});await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...rect});}
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:850,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:'http://localhost:5173/#/profile'});
 await wait('document.querySelector("[data-testid=motion-preference-system]")!==null','local Profile controls');
 const system=await ev('matchMedia("(prefers-reduced-motion: reduce)").matches');
 check(await ev('document.documentElement.dataset.motionPreference==="system"'),'fresh profile follows system');
 check(await ev('document.documentElement.dataset.motion')===(system?'reduced':'full'),'effective preference matches actual Windows');
 await click('[data-testid=motion-preference-full]');
 check(await ev('document.documentElement.dataset.motion==="full"&&localStorage.getItem("spriq_motion_preference_v1")==="full"'),'explicit full persists without Windows change');
 check(await ev('matchMedia("(prefers-reduced-motion: reduce)").matches')===system,'OS preference unchanged');
 await ev('location.hash="#/overview"');await wait('document.querySelector(".overview-continue")!==null','overview');await sleep(550);
 const rect=await ev('(()=>{const e=document.querySelector(".overview-continue");e.scrollIntoView({block:"center",behavior:"instant"});let r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:10,y:10});await sleep(500);
 const baseline=await ev('getComputedStyle(document.querySelector(".overview-continue > svg:last-child")).transform');
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',...rect});await sleep(350);
 const active=await ev('getComputedStyle(document.querySelector(".overview-continue > svg:last-child")).transform');
 check(active!==baseline && active!=='none','actual Overview CTA arrow visibly moves');
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:10,y:10});await sleep(500);
 check(await ev('getComputedStyle(document.querySelector(".overview-continue > svg:last-child")).transform')===baseline,'hover settles to neutral');
 await call('Page.reload',{});await wait('document.querySelector(".overview-continue")!==null','reload');
 check(await ev('document.documentElement.dataset.motion==="full"&&document.documentElement.dataset.motionPreference==="full"'),'full persists across actual localhost reload');
 await ev('location.hash="#/profile"');await wait('document.querySelector("[data-testid=motion-preference-reduced]")!==null','profile back');await click('[data-testid=motion-preference-reduced]');
 check(await ev('document.documentElement.dataset.motion==="reduced"'),'minimal explicit mode applied');
 await ev('location.hash="#/overview"');await wait('document.querySelector(".overview-continue")!==null','overview reduced');
 const reducedRect=await ev('(()=>{let r=document.querySelector(".overview-continue").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',...reducedRect});await sleep(350);
 const reduced=await ev('({transform:getComputedStyle(document.querySelector(".overview-continue > svg:last-child")).transform,transition:getComputedStyle(document.querySelector(".overview-continue > svg:last-child")).transitionDuration})');
 check(reduced.transform==='none'||reduced.transform===baseline,'minimal mode no decorative translation');
 // The map's direct enable button is especially important when the device
 // originally reported reduced motion. Verify the actual dev-server UI.
 await ev('location.hash="#/custom_courses"');
 await wait('document.querySelector("[data-testid=cloud-map-geometry]")!==null','local original map');
 await wait('Array.from(document.querySelectorAll("section.cloud-map button")).some(b=>b.textContent.includes("Включить плавное движение"))','map inline motion control');
 await ev('Array.from(document.querySelectorAll("section.cloud-map button")).find(b=>b.textContent.includes("Включить плавное движение")).click();true');
 await wait('document.documentElement.dataset.motion==="full"','local map full override');
 await ev('document.querySelector("[data-testid=cloud-map-geometry]").scrollIntoView({block:"center",behavior:"instant"});true');
 await sleep(600);
 const beforeMap=await ev('Array.from(document.querySelectorAll("[data-water-path]")).map(p=>p.getAttribute("d")).join("|")');
 const mapPoint=await ev('(()=>{const label=document.querySelector("[data-water-label]"),r=label.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',...mapPoint});
 await wait('document.querySelector("[data-testid=cloud-map-geometry]").dataset.waterActive==="true"&&document.querySelectorAll("[data-water-sub]").length>1','local map actual inline expansion');
 check(await ev('Array.from(document.querySelectorAll("[data-water-path]")).map(p=>p.getAttribute("d")).join("|")')!==beforeMap,'original local map flexes and shows subdivisions');
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:10,y:10});
 await wait('document.querySelector("[data-testid=cloud-map-geometry]").dataset.waterActive==="false"&&document.querySelectorAll("[data-water-sub]").length===0','local map settles');
 check(await ev('Array.from(document.querySelectorAll("[data-water-path]")).map(p=>p.getAttribute("d")).join("|")')===beforeMap,'original local map restores exact shape');
 console.log(JSON.stringify({nativeReduced:system,baseline,hoverFull:active,hoverMinimal:reduced,checks},null,2));
}finally{ws?.close();edge.kill();await sleep(200); if(path.basename(dir).startsWith('spriq-motion-local-final-')&&path.dirname(dir)===tmpdir())await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});}
