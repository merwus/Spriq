// Independent cross-route motion test in isolated Edge/Chromium.
// No real API, accounts, microphone or persistent browser state.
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
async function wait(fn,label,ms=15000){const end=Date.now()+ms;while(Date.now()<end){try {const result=await fn();if(result)return result;}catch{}await sleep(75);}throw Error('Timeout: '+label);}
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-motion-experience-'));
let edge,server,ws;
const routes=['overview','learning','study_assistant','spriki','custom_courses','profile'];
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'motion-experience-fixtures',configureServer(v){v.middlewares.use((req,res,next)=>{
  const url=req.url?.split('?')[0];if(url==='/__motion_fixture'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><title>Motion</title>');return;}
  if(url?.startsWith('/api/')){res.setHeader('content-type','application/json'); res.end(JSON.stringify(url==='/api/auth/me'?{authenticated:false}:url==='/api/courses'?{courses:[]}:{}));return;}next();
 });}}]});
 await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,origin+'/__motion_fixture'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'page');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let id=0;const commands=new Map();
 ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(commands.has(r.id)){const {resolve,reject}=commands.get(r.id);commands.delete(r.id);r.error?reject(Error(JSON.stringify(r.error))):resolve(r.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;commands.set(key,{resolve,reject});ws.send(JSON.stringify({id:key,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await send('Page.enable');
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`
 window.motionEvents=[];
 const log=e=>{if(window.motionEvents.length<500)window.motionEvents.push({type:e.type,name:e.animationName||e.propertyName,target:e.target.tagName,cls:typeof e.target.className==='string'?e.target.className:'',time:performance.now(),duration:e.elapsedTime});};
 document.addEventListener('animationstart',log,true);document.addEventListener('animationend',log,true);
 `});
 let count=0; const report=[];
 for(const [width,height,theme,reduced] of [[1280,900,'light',false],[390,844,'dark',false],[320,760,'light',true]]){
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduced?'reduce':'no-preference'}]});
   for(const route of routes){
     await send('Page.navigate',{url:origin+'/__motion_fixture'});
     await wait(()=>ev("location.pathname==='/__motion_fixture'&&document.readyState==='complete'"),'fixture');
     await ev(`localStorage.clear();localStorage.setItem('spriq_app_state_v1',JSON.stringify({theme:${JSON.stringify(theme)}}));true`);
     await send('Page.navigate',{url:origin+'/?motion='+route+'#/'+route});
     await wait(()=>ev(`location.hash==='#/${route}'&&document.querySelector('main')&&document.querySelector('main').innerText.trim().length>30&&document.querySelector('main .route-scene')&&document.documentElement.dataset.theme==='${theme}'`),route+' loaded').catch(async error=>{throw Error(error.message+' '+JSON.stringify(await ev("({url:location.href,theme:document.documentElement.dataset.theme,body:document.body.innerText.slice(0,600),scene:!!document.querySelector('.route-scene'),events:window.motionEvents})")))});
     await ev('document.fonts.ready.then(()=>true)');
     await sleep(450);
     const state=await ev(`(()=>{
       const main=document.querySelector('main'),m=getComputedStyle(main),events=window.motionEvents.filter(e=>e.type==='animationstart'&&(/spriq|fade|slide|reveal|enter|motion/i).test(e.name)&&!/spin|loading/i.test(e.name));
       const active=main.getAnimations({subtree:true}).filter(a=>a.playState==='running'&&a.effect?.getTiming().iterations===Infinity&&(!a.effect.target||!a.effect.target.classList.contains('spin')));
       return {events:events.map(({name,target,cls})=>({name,target,cls})),reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,activePersistent:active.length,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,mainScroll:main.scrollWidth,mainWidth:main.clientWidth,mainAnimation:m.animationName,sceneAnimation:document.querySelector('.route-scene')?getComputedStyle(document.querySelector('.route-scene')).animationName:null,hidden:document.hidden,rawEvents:window.motionEvents.slice(0,20)};
     })()`);
     assert.equal(state.reduced,reduced);assert.ok(state.scrollWidth<=state.width+2&&state.mainScroll<=state.mainWidth+2,route+' overflow');
     assert.equal(state.activePersistent,0,route+' no unbounded visual loop in main');
     if(reduced)assert.equal(state.events.length,0,route+' respects reduced motion');
     else assert.ok(state.events.length>0,route+' has a meaningful finite entrance '+JSON.stringify(state));
     report.push({route,width,theme,reduced,events:state.events.map(e=>e.name),persistent:state.activePersistent});
     count+=3;
   }
   const navSelector=width<760?'.mobile-nav-btn':'.sidebar-nav button';
   await ev(`window.motionEvents=[];[...document.querySelectorAll(${JSON.stringify(navSelector)})].filter(e=>e.getClientRects().length)[1].click();true`);
   await wait(()=>ev("location.hash==='#/learning'&&document.querySelector('main')&&document.querySelector('main').innerText.trim().length>30&&!!document.querySelector('main .route-scene')"),'SPA navigation').catch(async error=>{throw Error(error.message+' '+JSON.stringify(await ev("({url:location.href,body:document.body.innerText.slice(0,600),buttons:[...document.querySelectorAll('.sidebar-nav button,.mobile-nav-btn')].filter(e=>e.getClientRects().length).map(b=>({label:b.textContent,aria:b.getAttribute('aria-current')})),scene:!!document.querySelector('.route-scene'),events:window.motionEvents})")))});
   await sleep(400);
   const transitionEvents=await ev("window.motionEvents.filter(e=>e.type==='animationstart'&&(/spriq|fade|slide|reveal|enter|motion/i).test(e.name)&&!/spin|loading/i.test(e.name)).map(e=>e.name)");
   if(reduced)assert.equal(transitionEvents.length,0,'Reduced motion SPA navigation');
   else assert.ok(transitionEvents.length>0,'Meaningful same-document route animation');
   count++;
   report.push({route:'profile → learning',width,theme,reduced,events:transitionEvents,spa:true});
 }
 console.log(JSON.stringify({checks:count,configurations:report.length,report},null,2));
}finally{
 ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-motion-experience-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
