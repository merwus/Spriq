// Real isolated guest UI, both themes, keyboard and first-screen usability.
// SPRIQ_UX_BASELINE=1 measures only; SPRIQ_UX_SCREENSHOTS=1 keeps fixture PNGs.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))), dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-shell-ux-'));
const shots=process.env.SPRIQ_UX_SCREENSHOTS==='1'?await fs.mkdtemp(path.join(os.tmpdir(),'spriq-shell-ux-shots-')):null;
const baseline=process.env.SPRIQ_UX_BASELINE==='1';
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'):'chromium');
const pause=ms=>new Promise(r=>setTimeout(r,ms));const report=[],checks=[];let edge,server,ws,diagnose;const errors=[];
async function wait(fn,label,ms=20000){const t=Date.now()+ms;let err;while(Date.now()<t){try{const v=await fn();if(v)return v;}catch(e){err=e;}await pause(45);}throw Error('Timeout: '+label+(err?' '+err:''));}
function check(v,n){assert.ok(v,n);checks.push(n);}
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'shell-ux-fixture',configureServer(v){v.middlewares.use((req,res,next)=>{
  if(req.url==='/__fixture'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><title>Fixture</title>');return;}
  if(req.url.startsWith('/api/')){res.setHeader('content-type','application/json');res.end(JSON.stringify(req.url==='/api/auth/me'?{authenticated:false}:{}));return;}next();
 });}}]});
 await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore',windowsHide:true});
 const port=await wait(async()=>(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'test page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true});});const pending=new Map();let seq=0;
 ws.addEventListener('message',e=>{const x=JSON.parse(e.data),p=pending.get(x.id);if(p){pending.delete(x.id);x.error?p.no(Error(JSON.stringify(x.error))):p.ok(x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.exception?.description??x.params.exceptionDetails.text);});
 const send=(method,params={})=>new Promise((ok,no)=>{const id=++seq;pending.set(id,{ok,no});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 diagnose=()=>ev("({url:location.href,text:document.body?.innerText.slice(0,2000),focus:document.activeElement?.outerHTML.slice(0,300)})");
 const q=s=>'document.querySelector('+JSON.stringify(s)+')',has=s=>ev('!!'+q(s)),visible=s=>ev('Boolean('+q(s)+'?.getClientRects().length)');const key=(key,code=key,windowsVirtualKeyCode=key==='Enter'?13:9)=>send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode,nativeVirtualKeyCode:windowsVirtualKeyCode,...(key==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})}).then(()=>send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode}));
 const focus=selector=>ev(q(selector)+'.focus()');
 const photo=async n=>{if(shots){const {data}=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(shots,n+'.png'),Buffer.from(data,'base64'));}};
 await send('Page.enable');await send('Runtime.enable');
 for(const width of [320,390,1280])for(const theme of ['light','dark']){
  const height=width===320?760:width===390?844:900,name=width+'-'+theme;
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:origin+'/__fixture'});await wait(()=>ev("location.pathname==='/__fixture'&&document.readyState==='complete'"),'fixture');
  await ev("localStorage.clear();localStorage.setItem('spriq_app_state_v1',JSON.stringify({theme:"+JSON.stringify(theme)+"}));localStorage.setItem('spriq_sidebar_pinned_v1','0');localStorage.setItem('spriq_motion_preference_v1','full')");
  await send('Page.navigate',{url:origin+'/#/overview'});await wait(()=>visible('.overview-continue'),'overview');await ev('document.fonts.ready.then(()=>true)');await pause(350);
  const ov=await ev("(()=>{const box=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return Math.round(r.bottom)};const bottom=document.querySelector('.mobile-nav').getClientRects().length?document.querySelector('.mobile-nav').getBoundingClientRect().top:innerHeight;return {heroBottom:box('.overview-hero'),quickBottom:box('.overview-quick'),historyBottom:box('.overview-history-toggle'),available:Math.round(bottom),pageOverflow:document.documentElement.scrollWidth-innerWidth,primaryCount:document.querySelectorAll('main .btn-primary, main .overview-continue').length}})()");
  report.push({name,overview:ov});await photo('overview-'+name);
  if(!baseline){check(ov.primaryCount===1,name+' one clear primary action');check(ov.pageOverflow<=0,name+' overview fits');check(ov.historyBottom<=ov.available,name+' full first visit and history visible before the bottom navigation');}
  const profileBtn=width<=960?'.mobile-header .profile-chip':'.desktop-topbar .profile-chip';await focus(profileBtn);await key('Enter');await wait(()=>visible('.profile-identity-editor'),'keyboard profile entry');await pause(330);
  const profile=await ev("(()=>{const x=document.querySelector('[data-testid=motion-preference-full]'),r=x.getBoundingClientRect(),y=document.querySelector('.profile-identity-editor').getBoundingClientRect();const bottom=document.querySelector('.mobile-nav').getClientRects().length?document.querySelector('.mobile-nav').getBoundingClientRect().top:innerHeight;return {motionBottom:Math.round(r.bottom),identityBottom:Math.round(y.bottom),available:Math.round(bottom),scrollHeight:document.documentElement.scrollHeight,pageOverflow:document.documentElement.scrollWidth-innerWidth}})()");
  report.at(-1).profile=profile;await photo('profile-'+name);
  if(!baseline){
   check(profile.pageOverflow<=0,name+' profile fits');
   check(profile.motionBottom<=profile.available,name+' appearance and animation settings accessible above the fold');
   check(await ev("document.querySelector('.profile-data-summary').getClientRects().length&&!(document.querySelector('.profile-data')?.open)"),name+' destructive data controls hidden in named disclosure');
   await focus('.profile-data-summary');await key('Enter');await wait(()=>ev('document.querySelector(".profile-data").open'),'backup controls');check(await ev("[...document.querySelectorAll('.profile-backup button')].some(b=>b.textContent.includes('Полный сброс'))"),name+' keyboard disclosure exposes existing backup/reset');
   await focus('.profile-data-summary');await key('Enter');await wait(()=>ev('!document.querySelector(".profile-data").open'),'backup closed');
   await focus('[data-testid=motion-preference-reduced]');await key('Enter');await wait(()=>ev("document.documentElement.dataset.motion==='reduced'"),'motion reduced');check(await ev("document.activeElement?.dataset.testid==='motion-preference-reduced'"),name+' animation settings preserve keyboard focus');
   await focus('[data-testid=motion-preference-full]');await key('Enter');await wait(()=>ev("document.documentElement.dataset.motion==='full'"),'motion full');
   await focus(width<=960?'.mobile-brand-btn':'.brand-row');await key('Enter');await wait(()=>visible('.overview-continue'),'overview restored');
   await focus('.overview-history-toggle');await key('Enter');await wait(()=>has('.overview-day'),'history disclosures retain calendar');check(await ev("document.querySelectorAll('.overview-day').length===140"),name+' keyboard history retains all calendar cells');
  }
 }
 if(!baseline){
  // The due-review shortcut must land on the question rather than leaving the
  // learner to find it after account, stats, portfolio and other settings.
  for(const width of [320,1280]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:width===320?760:900,deviceScaleFactor:1,mobile:false});
   await send('Page.navigate',{url:origin+'/__fixture'});await wait(()=>ev("location.pathname==='/__fixture'&&document.readyState==='complete'"),'due fixture');
   await ev("localStorage.clear();localStorage.setItem('spriq_app_state_v1',JSON.stringify({theme:'light',hardQuestions:[{id:'review-fixture',question:'Sample hard question',referenceAnswer:'Synthetic answer',category:'Fixture'}]}));");
   await send('Page.navigate',{url:origin+'/#/overview'});await wait(()=>visible('.overview-review-link'),'due review');
   await focus('.overview-review-link');await key('Enter');await wait(()=>has('.profile-review-section'),'review open');
   check(await ev("location.hash==='#/profile?section=review'&&document.querySelector('.profile-review-section').getBoundingClientRect().top<document.querySelector('.profile-identity').getBoundingClientRect().top"),width+' review shortcut opens actual question first');
   check(await ev("document.activeElement?.id==='profile-review-title'"),width+' direct review announces destination with keyboard focus');
   await focus('.profile-review-section button');await key('Enter');await wait(()=>ev("document.querySelector('.profile-review-section').innerText.includes('Synthetic answer')"),'reveal');
   check(true,width+' direct review still reveals the actual answer');
   const chip=width<=960?'.mobile-header .profile-chip':'.desktop-topbar .profile-chip';
   await focus(chip);await key('Enter');await wait(()=>ev("location.hash==='#/profile'&&document.querySelector('.profile-identity').getBoundingClientRect().top<document.querySelector('.profile-review-section').getBoundingClientRect().top"),'normal profile');
   check(true,width+' normal profile restores default settings-first order');
  }
  assert.deepEqual(errors,[]);
 }
 console.log(JSON.stringify({checks:checks.length,report,shots},null,2));
}catch(e){console.error(await diagnose?.().catch(()=>''));throw e;}
finally{if(ws?.readyState===WebSocket.OPEN)ws.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();const real=await fs.realpath(dir),temp=await fs.realpath(os.tmpdir());if(path.dirname(real)===temp&&path.basename(real).startsWith('spriq-shell-ux-'))await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
