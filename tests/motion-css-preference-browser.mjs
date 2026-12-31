/** Actual production stylesheet smoke: independent of React preference plumbing.
 * Uses only synthetic DOM in an isolated Chromium/Edge profile, no account/network. */
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-motion-css-'));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(read,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await read();if(v)return v;}catch{}await sleep(35)}throw Error('Timeout: '+label)}
const stylePaths=['index.css','motion.css','learningTools.css','pages/learningWorkspace.css','components/StudyPlaybook.css','components/courses/courseExperience.css','components/courses/courseStudio.css','components/course-player/course-player.css','components/projectProduct.css','components/code/projectRoutePractice.css','components/code/studyCoach.css','components/notes/notesLocalMedia.css','components/languages/languageWorkspace.css','components/languages/pronunciationPractice.css','components/languages/voiceConversation.css'];
const fixtureId=path.join(root,'__motion_css_fixture.js').replaceAll('\\','/');
const fixtureScript=stylePaths.map(file=>'import '+JSON.stringify('./src/'+file)+';').join('\n')+`\nwindow.mountSamples=()=>{document.getElementById('sample-root').innerHTML=\`
<div class="route-scene" id="scene">Route content</div>
<div class="learning-workspace"><div class="learning-hero" id="learning">Learning content</div><div class="learning-feedback-enter" id="feedback">Answer feedback</div></div>
<div class="tools-page"><div class="tools-panel-enter" id="tools">Study tool</div><button id="card" class="card card-interactive tools-entry-card">Study card</button><div class="tools-progress" id="progress"><div class="tools-progress-fill" id="fill" style="transform:scaleX(.4)"></div></div></div>
<div class="study-lesson" id="playbook">Study lesson</div>
<div class="course-tab-panel" id="catalog">Course catalog</div>
<div class="studio-module-fields" id="studio">Course editor</div>
<div class="cp-result" id="player" data-result-state="correct">Course result</div>
<div class="language-workspace"><section class="lang-exercise" id="language">Language exercise</section></div>
<div class="pronunciation-practice"><div class="pron-result" id="pron">Speech result</div></div>
<div class="voice-conversation" id="voice-panel"><div class="voice-settings-body" id="voice-settings">Voice settings</div><article class="voice-turn" id="voice">Voice turn</article></div>
<div class="study-coach-result" id="coach">Mentor reply</div>
<div class="notes-local-result" id="notes">Local recognition result</div>
<div class="route-integration-result" id="product" data-check-status="pass">Actual product result</div>
<div class="route-result" id="route">Programming result</div>
<button class="btn" id="button">Action</button>
\`;};window.mountSamples();window.fixtureReady=true;`;
const html='<!doctype html><meta charset="utf-8"><style>body{padding:10px}#sample-root{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;max-width:560px;margin-inline:auto}#sample-root>*{min-width:0}#card{min-height:44px;width:100%;margin:0}#progress{height:8px}</style><main id="sample-root"></main><script type=module src="/__motion_css_fixture.js"></script>';
const checks=[];function check(ok,label){assert.ok(ok,label);checks.push(label)}
let server,edge,ws;
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'css-motion-preference-fixture',resolveId(id){if(id==='/__motion_css_fixture.js')return fixtureId},load(id){if(id===fixtureId)return fixtureScript},configureServer(s){s.middlewares.use((req,res,next)=>{if(req.url==='/__motion_css'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}next()})}}]});
 await server.listen(0);
 const url='http://127.0.0.1:'+server.httpServer.address().port+'/__motion_css';
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+dir,url],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=>(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const target=await wait(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'page');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let sequence=0;const pending=new Map();ws.addEventListener('message',e=>{const data=JSON.parse(e.data);const item=pending.get(data.id);if(!item)return;pending.delete(data.id);data.error?item.reject(Error(JSON.stringify(data.error))):item.resolve(data.result)});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const evalJs=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await wait(()=>evalJs('window.fixtureReady===true'),'stylesheet fixture ready');
 const ids=['scene','learning','feedback','tools','playbook','catalog','studio','player','language','pron','voice','voice-panel','voice-settings','coach','notes','product','route'];
 for(const [os,pref,reduced] of [['reduce','full',false],['no-preference','reduced',true],['reduce',null,true],['no-preference',null,false],['no-preference','full',false],['reduce','reduced',true]]){
  const label=os+' / '+(pref||'OS fallback');
  await send('Emulation.setEmulatedMedia',{media:'screen',features:[{name:'prefers-reduced-motion',value:os}]});
  const state=await evalJs(`(()=>{const root=document.documentElement;const pref=${JSON.stringify(pref)};if(pref)root.dataset.motion=pref;else root.removeAttribute('data-motion');window.mountSamples();return {os:matchMedia('(prefers-reduced-motion: reduce)').matches,style:Object.fromEntries(${JSON.stringify(ids)}.map(id=>{const e=document.getElementById(id),s=getComputedStyle(e);return [id,{name:s.animationName,ms:parseFloat(s.animationDuration)*1000,iterations:s.animationIterationCount}]})),button:getComputedStyle(document.getElementById('button')).transitionProperty,progress:new DOMMatrixReadOnly(getComputedStyle(document.getElementById('fill')).transform).a}})()`);
  check(state.os===(os==='reduce'),label+' OS emulation verified');
  for(const id of ids){const s=state.style[id];check(reduced?s.name==='none'&&s.ms===0:s.name!=='none'&&s.ms>=140&&s.ms<=340&&s.iterations==='1',label+' '+id+' finite motion policy: '+JSON.stringify(s));}
  check(reduced?state.button==='none':state.button.includes('scale'),label+' button policy');
  check(Math.abs(state.progress-.4)<.001,label+' real progress scale retained');
  if(!reduced){
    const motion=await evalJs(`(()=>{const e=document.getElementById('scene'),a=e.getAnimations()[0];if(!a)return null;a.pause();a.currentTime=0;const start=getComputedStyle(e);const initial={opacity:+start.opacity,translate:start.translate};a.currentTime=140;const middle={opacity:+getComputedStyle(e).opacity,translate:getComputedStyle(e).translate};a.currentTime=1000;const end={opacity:+getComputedStyle(e).opacity,translate:getComputedStyle(e).translate};a.play();return {initial,middle,end}})()`);
    check(motion&&motion.initial.opacity<.65&&motion.middle.opacity>motion.initial.opacity&&motion.middle.opacity<1&&motion.end.opacity===1,label+' visible smooth route progression');
    check(motion&&parseFloat(motion.initial.translate.split(' ')[1])>=9,label+' noticeable nonzero route movement');
  }
  await sleep(420);
  check(await evalJs('document.getAnimations().filter(a=>a.playState===\'running\').length===0'),label+' no idle animation clock');
  for(const width of [320,390,1280]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
   check(await evalJs('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),label+' '+width+' no overflow');
  }
 }
 await send('Emulation.setEmulatedMedia',{media:'screen',features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 for(const pref of ['full','reduced']){
  await evalJs(`document.documentElement.dataset.motion=${JSON.stringify(pref)};window.mountSamples();document.getElementById('card').scrollIntoView({block:'center',behavior:'instant'});true`);
  await sleep(350);
  const card=await evalJs("(()=>{const e=document.getElementById('card'),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,fine:matchMedia('(hover:hover) and (pointer:fine)').matches}})()");
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:card.x,y:card.y});await sleep(300);
  const lift=await evalJs("(()=>{const e=document.getElementById('card'),s=getComputedStyle(e);return {hover:e.matches(':hover'),dy:new DOMMatrixReadOnly(s.transform).f}})()");
  check(lift.hover&&(pref==='reduced'||!card.fine?Math.abs(lift.dy)<.1:lift.dy<=-1&&lift.dy>=-3.1),pref+' real pointer hover movement policy');
  await send('Input.dispatchMouseEvent',{type:'mousePressed',x:card.x,y:card.y,button:'left',clickCount:1});await sleep(180);
  const pressed=await evalJs("(()=>{const e=document.getElementById('card'),s=getComputedStyle(e);return {active:e.matches(':active'),scale:new DOMMatrixReadOnly(s.transform).a}})()");
  check(pressed.active&&(pref==='reduced'?Math.abs(pressed.scale-1)<.001:pressed.scale<1),pref+' real press feedback policy');
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:card.x,y:card.y,button:'left',clickCount:1});
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:3,y:3});
 }
 await evalJs("document.documentElement.dataset.motion='full';window.mountSamples();window.sameScene=document.getElementById('scene');true");
 await evalJs("document.documentElement.dataset.motion='reduced';true");
 check(await evalJs("document.getElementById('scene')===window.sameScene&&getComputedStyle(window.sameScene).animationName==='none'&&window.sameScene.getAnimations().length===0"),'in-flight local change stops motion without remount');
 await evalJs("document.documentElement.dataset.motion='full';window.mountSamples();true");
 await evalJs("document.documentElement.setAttribute('data-motion-hidden','');true");
 check(await evalJs("getComputedStyle(document.getElementById('scene')).animationPlayState==='paused'&&getComputedStyle(document.getElementById('button')).transitionProperty==='none'"),'hidden still pauses explicit full');
 await evalJs("document.documentElement.removeAttribute('data-motion-hidden');document.getElementById('card').focus();true");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 check(await evalJs("document.activeElement?.id==='button'&&document.activeElement.matches(':focus-visible')&&getComputedStyle(document.getElementById('button')).outlineStyle!=='none'&&parseFloat(getComputedStyle(document.getElementById('button')).outlineWidth)>=2"),'keyboard focus remains visible');
 await send('Emulation.setEmulatedMedia',{media:'print',features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 check(await evalJs("getComputedStyle(document.getElementById('scene')).animationName==='none'&&getComputedStyle(document.getElementById('button')).transitionProperty==='none'"),'print still static with explicit full');
 console.log(JSON.stringify({ok:true,checkCount:checks.length,checks},null,2));
}finally{
 ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-motion-css-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
