/** Real isolated Edge Overview hover/focus/touch and data verification.
 * SPRIQ_OVERVIEW_SCREENSHOTS=1 retains synthetic dashboard images in a temporary directory.
 * No external API or signed-in storage/profile is accessed.
 */
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER || (process.platform==='win32' ? path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){try{const result=await fn();if(result)return result;}catch{}await sleep(35);}throw Error('Timeout: '+label);}
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-overview-hover-'));
const screenshots=process.env.SPRIQ_OVERVIEW_SCREENSHOTS==='1'?await fs.mkdtemp(path.join(tmpdir(),'spriq-overview-shots-')):null;
let edge,server,ws,ev;
const checks=[],report=[],errors=[];
function check(value,label){assert.ok(value,label);checks.push(label);}
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'overview-hover-fixtures',configureServer(v){v.middlewares.use((req,res,next)=>{
  const url=req.url?.split('?')[0];if(url==='/__overview_fixture'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><title>Overview fixture</title>');return;}
  if(url?.startsWith('/api/')){res.setHeader('content-type','application/json');res.end(JSON.stringify(url==='/api/auth/me'?{authenticated:false}:url==='/api/courses'?{courses:[]}:{}));return;}next();
 });}}]});
 await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,origin+'/__overview_fixture'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'page');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let id=0;const commands=new Map();
 ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(commands.has(r.id)){const {resolve,reject}=commands.get(r.id);commands.delete(r.id);r.error?reject(Error(JSON.stringify(r.error))):resolve(r.result);}if(r.method==='Runtime.exceptionThrown') errors.push(r.params.exceptionDetails?.exception?.description||r.params.exceptionDetails?.text);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;commands.set(key,{resolve,reject});ws.send(JSON.stringify({id:key,method,params}));});
 ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['https://fonts.googleapis.com/*','https://fonts.gstatic.com/*']});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"window.overviewRafCalls=0;let origRAF=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=(cb)=>{window.overviewRafCalls++;return origRAF(cb)};"});
 const snapshot=async name=>{if(!screenshots)return;const {data}=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(screenshots,name+'.png'),Buffer.from(data,'base64'));};
 const position=async selector=>ev('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e)throw Error("Missing selector");e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};})()');
 const move=async selector=>{const pos=await position(selector);await send('Input.dispatchMouseEvent',{type:'mouseMoved',...pos});return pos;};
 const click=async selector=>{const pos=await move(selector);await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...pos});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...pos});};
 const key=async (name,code,vk)=>{const entry={key:name,code,windowsVirtualKeyCode:vk};await send('Input.dispatchKeyEvent',{type:'keyDown',...entry,...(name==='Enter'?{text:'\r',unmodifiedText:'\r'}:name===' '?{text:' ',unmodifiedText:' '}: {})});await send('Input.dispatchKeyEvent',{type:'keyUp',...entry});};
 const touch=async selector=>{const pos=await position(selector);await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pos]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
 const leave=()=>send('Input.dispatchMouseEvent',{type:'mouseMoved',x:3,y:3});
 const computed=selector=>ev('(()=>{let e=document.querySelector('+JSON.stringify(selector)+');return e?{transform:getComputedStyle(e).transform,background:getComputedStyle(e).backgroundColor,border:getComputedStyle(e).borderColor,scale:getComputedStyle(e).scale,translate:getComputedStyle(e).translate,transition:getComputedStyle(e).transitionProperty}:null})()');
 let fixture;
 async function load({width,height,theme,preference,osReduce,touchMode=false}){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await send('Emulation.setTouchEmulationEnabled',{enabled:touchMode,maxTouchPoints:1});
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:osReduce?'reduce':'no-preference'}]});
  await send('Page.navigate',{url:origin+'/__overview_fixture'});
  await wait(()=>ev("location.pathname==='/__overview_fixture'&&document.readyState==='complete'"),'fixture');
  fixture=await ev('(()=>{localStorage.clear();const date=new Date(),counts=[0,2,5,0,9,1,4],byDay={},details={},keys=[];function k(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};for(let i=0;i<7;i++){const d=new Date(date);d.setDate(date.getDate()-6+i);const day=k(d);keys.push(day);byDay[day]=counts[i];if(counts[i])details[day]={lang:counts[i]};}details[keys[4]]={lang:6,notes:3};localStorage.setItem("spriq_app_state_v1",JSON.stringify({theme:'+JSON.stringify(theme)+',username:"Тестовый студент",activityByDay:byDay,activityDetailsByDay:details}));localStorage.setItem("spriq_motion_preference_v1",'+JSON.stringify(preference)+');return {keys,counts};})()');
  await send('Page.navigate',{url:origin+'/#/overview'});
  const expected=preference==='system'?(osReduce?'reduced':'full'):preference;
  await wait(()=>ev("document.querySelector('.overview-weekplot')&&document.documentElement.dataset.motion==="+JSON.stringify(expected)),'Overview and resolved motion');
  await ev('document.fonts.ready.then(()=>true)');await sleep(280);
  return expected;
 }
 const configs=[
  {width:1280,height:900,theme:'light',preference:'full',osReduce:true},
  {width:1280,height:900,theme:'dark',preference:'reduced',osReduce:false},
  {width:390,height:844,theme:'dark',preference:'full',osReduce:true},
  {width:320,height:760,theme:'light',preference:'system',osReduce:true},
  {width:390,height:844,theme:'light',preference:'full',osReduce:false,touchMode:true},
 ];
 for(const cfg of configs){
  const tag=cfg.width+'-'+cfg.theme+'-'+cfg.preference+(cfg.touchMode?'-touch':'');
  const resolved=await load(cfg);
  check(await ev("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),tag+' no horizontal overflow');
  await snapshot(tag+'-initial');
  check(await ev("document.querySelectorAll('.overview-weekbar').length===7&&document.querySelectorAll('.overview-day').length===140"),tag+' real 7-day / 20-week chart');
  const data=await ev("Array.from(document.querySelectorAll('.overview-weekbar'),b=>Number(b.dataset.count))");
  assert.deepEqual(data,fixture.counts,tag+' count fixture');checks.push(tag+' actual values, not fabricated');
  const count=fixture.counts[4], day=fixture.keys[4], week='.overview-weekbar[data-day-key="'+day+'"]',cell='.overview-day[data-day-key="'+day+'"]';
  if(cfg.touchMode){
   await touch(week);
   await wait(()=>ev("!!document.querySelector('.overview-day-detail')"),tag+' touch selection');
   check(await ev("document.querySelector('.overview-day-preview').dataset.preview==='selected'"),tag+' touch no hover pseudo-state');
   check(await ev("document.querySelector('.overview-day-detail').innerText.includes('6')&&document.querySelector('.overview-day-detail').innerText.includes('3')"),tag+' touch actual category totals');
   await snapshot(tag+'-selected');
   report.push({...cfg,resolved,touch:true});continue;
  }
  await move(week);
  await wait(()=>ev("document.querySelector('.overview-week-readout').dataset.previewKey==="+JSON.stringify(day)),tag+' weekly hover readout');
  check(await ev("document.querySelector('.overview-week-readout').dataset.count==="+JSON.stringify(String(count))+"&&!document.querySelector('.overview-day-detail')"),tag+' week hover previews without selection');
  await leave();await sleep(100);
  // Seven-day plot is independently keyboard operable and previews real data.
  await ev("document.querySelector('.overview-weekbar').focus();true");
  await key('ArrowRight','ArrowRight',39);
  check(await ev("document.activeElement?.dataset.dayKey==="+JSON.stringify(fixture.keys[1])+"&&document.querySelector('.overview-week-readout').dataset.previewKey==="+JSON.stringify(fixture.keys[1])+"&&!document.querySelector('.overview-day-detail')"),tag+' chart keyboard preview');
  await move(cell);
  await wait(()=>ev("document.querySelector('.overview-day-preview').dataset.previewKey==="+JSON.stringify(day)),tag+' calendar hover preview');
  check(await ev("document.querySelector('.overview-day-preview').dataset.count==="+JSON.stringify(String(count))+"&&document.querySelector('.overview-day-preview').innerText.includes('Конспекты: 3')&&!document.querySelector('.overview-day-detail')"),tag+' hover reveals real breakdown');
  await sleep(230);
  const cellHover=await computed(cell);
  check(resolved==='full'?cellHover.transform!=='none':cellHover.transform==='none',tag+' calendar motion preference');
  await snapshot(tag+'-calendar-hover');
  await leave();await sleep(100);
  // Real keyboard traversal and arrow selection: no click or fake hover.
  const dayToday='.overview-day[aria-current="date"]';
  await ev("document.querySelector("+JSON.stringify(dayToday)+").focus();true");
  await key('ArrowUp','ArrowUp',38);
  const focused=await ev("({key:document.activeElement?.dataset.dayKey,preview:document.querySelector('.overview-day-preview').dataset.previewKey,pressed:!!document.querySelector('.overview-day-detail')})");
  check(focused.key===fixture.keys[5]&&focused.preview===focused.key&&!focused.pressed,tag+' keyboard date preview without selection');
  await key(' ','Space',32);
  await wait(()=>ev("!!document.querySelector('.overview-day-detail')&&document.querySelector('.overview-day[aria-pressed=true]').dataset.dayKey==="+JSON.stringify(fixture.keys[5])),tag+' keyboard selects actual date');checks.push(tag+' keyboard selects actual date');
  await click('.overview-day-detail button');
  check(await ev("!document.querySelector('.overview-day-detail')&&document.activeElement.classList.contains('overview-day')"),tag+' close restores calendar focus');
  const quick='.overview-link:first-child';
  await key('Tab','Tab',9);
  check(await ev("document.activeElement===document.querySelector('.overview-link:first-child')&&document.activeElement.matches(':focus-visible')"),tag+' destination keyboard focus');
  await move('.overview-continue');await sleep(310);
  const spotlight=await ev("Number(getComputedStyle(document.querySelector('.overview-hero'),'::after').opacity)");
  check(resolved==='full'?spotlight>.95:spotlight===0,tag+' CTA spotlight only in full pointer mode');
  await snapshot(tag+'-cta-hover');
  await move(quick);await sleep(310);
  const hover=await computed(quick);
  check(resolved==='full'?hover.transform!=='none':hover.transform==='none',tag+' destination hover motion mode');
  check(await ev("Number(getComputedStyle(document.querySelector('.overview-link:first-child'),'::before').opacity)>.95"),tag+' both modes meaningful hover highlight');
  await snapshot(tag+'-destination-hover');
  await leave();await sleep(320);
  const idle=await ev("(()=>{const node=document.querySelector('.overview-workspace');window.overviewMutationCount=0;window.overviewObserver?.disconnect();window.overviewObserver=new MutationObserver(records=>window.overviewMutationCount+=records.length);window.overviewObserver.observe(node,{subtree:true,attributes:true,childList:true,characterData:true});window.overviewRafCalls=0;return true})()");
  await sleep(500);
  const settled=await ev("({writes:window.overviewMutationCount,raf:window.overviewRafCalls,animations:document.querySelector('.overview-workspace').getAnimations({subtree:true}).filter(a=>a.playState==='running').length})");
  check(settled.writes===0&&settled.raf===0&&settled.animations===0,tag+' idle settles with zero writes/rAF/animations');
  check(await ev("Array.from(document.querySelectorAll('.overview-weekbar,.overview-link,.overview-continue,.overview-day:not(:disabled)')).every(e=>e.getBoundingClientRect().width>=24&&e.getBoundingClientRect().height>=24)"),tag+' targets >=24 px');
  report.push({...cfg,resolved,settled,cellHover:cellHover.transform,destinationHover:hover.transform,spotlight});
  await click(quick);
  await wait(()=>ev("location.hash==='#/learning'"),tag+' real destination navigation');
  checks.push(tag+' real quick link');
 }
 assert.deepEqual(errors,[],'No JS exceptions');
 console.log(JSON.stringify({ok:true,checks:checks.length,labels:checks,report,screenshots},null,2));
}catch(error){
 console.error(JSON.stringify({ok:false,checks:checks.length,labels:checks,error:String(error),errors:errors.slice(-10),state:await ev?.("({url:location.href,motion:document.documentElement.dataset.motion,body:document.body?.innerText?.slice(0,1000),active:document.activeElement?.outerHTML?.slice(0,300)})").catch(()=>null),screenshots},null,2));
 process.exitCode=1;
}finally{
 ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-overview-hover-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
