// Real page interaction QA, isolated Edge profile. Site preference deliberately
// opposes emulated OS motion at each width. Only synthetic mic and API fixtures.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-workspace-motion-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,label,ms=16000){const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await sleep(35);}throw Error('Timeout: '+label);}
const fixtureScript=String.raw`
 window.__mic={active:0,opened:0,closed:0,max:0,cloud:0};
 for(const n of ['SpeechRecognition','webkitSpeechRecognition'])Object.defineProperty(window,n,{configurable:true,value:function(){window.__mic.cloud++;throw Error('Cloud ASR forbidden')}});
 Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async function(){
   const f=window.__mic;f.opened++;f.active++;f.max=Math.max(f.max,f.active);
   const ctx=new AudioContext(),osc=ctx.createOscillator(),gain=ctx.createGain(),dst=ctx.createMediaStreamDestination();
   osc.frequency.value=170;gain.gain.value=.12;osc.connect(gain);gain.connect(dst);osc.start();await ctx.resume();
   for(const track of dst.stream.getTracks()){const stop=track.stop.bind(track);let done=false;Object.defineProperty(track,'stop',{value:()=>{if(done)return;done=true;stop();f.active--;f.closed++;try{osc.stop()}catch{}void ctx.close().catch(()=>{});}});}
   return dst.stream;
 }});
 window.__events=[];for(const type of ['animationstart','transitionrun'])document.addEventListener(type,e=>{if(window.__events.length<4000){window.__events.push({type,name:e.animationName||e.propertyName,target:e.target,time:performance.now()})}},true);
 window.__waapi=[];const animate=Element.prototype.animate;Element.prototype.animate=function(...args){const result=animate.apply(this,args);if(window.__waapi.length<4000)window.__waapi.push({target:this,result});return result;};
`;
const levels=['A0','A1','A2','B1','B2','C1','C2'];
const actual={en:'en-US',ru:'ru-RU',de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN'};
const tts=Object.fromEntries(['en-US','en-GB','de-DE','de-AT','fr-FR','fr-CA','es-ES','es-MX','zh-CN','zh-TW'].map(locale=>[locale,{available:true,voice:'fixture',locale:actual[locale.slice(0,2)],engine:'piper',model:'fixture'}]));
const asr=Object.fromEntries(Object.keys(actual).map(id=>[id,{available:true,engine:'vosk',model:'fixture'}]));
const conversation={available:true,engine:'llama.cpp',profiles:{quality:{available:true,ready:true,model:'fixture-quality',reason:null},fast:{available:true,ready:true,model:'fixture-fast',reason:null}},supportedLocales:Object.values(actual).concat('en-GB'),scenarios:['cafe','travel','daily','free'],levels,limits:{maxMessages:13,maxMessageChars:500,maxHistoryChars:3500,maxJsonBytes:24576,maxOutputChars:700}};
const media={transcription:{available:true,engine:'faster-whisper',model:'whisper-small',localOnly:true,formats:['wav','mp3','mp4','m4a','webm'],supportedLocales:['auto','ru-RU','en-US'],maxBytes:26214400,maxDurationSeconds:600},ocr:{available:true,engine:'rapidocr',model:'fixture',localOnly:true,formats:['png','jpg'],supportedLocales:['auto','ru-RU','en-US'],maxBytes:10000000,maxPixels:20000000}};
let edge,server,ws;
const api={asr:0,turn:0,media:0};
const results=[],issues=[];
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false,watch:{ignored:['**/backend/speech_models/**','**/backend/.speech-venv/**','**/backend/local_ai_models/**','**/backend/speech_runtime/**','**/.git/**']}},plugins:[{name:'workspace-motion-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  const u=req.url?.split('?')[0];const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
  if(u==='/__workspace_motion'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><title>SPRIQ workspace motion</title>');return;}
  if(u==='/api/auth/me'){json({authenticated:false});return;}
  if(u==='/api/speech/status'){json({tts,asr,maxRecordingSeconds:15,maxTextChars:500});return;}
  if(u==='/api/conversation/status'){json(conversation);return;}
  if(u==='/api/notes/media-status'){json(media);return;}
  if(u==='/api/speech/transcribe'){api.asr++;json({},503);return;}
  if(u==='/api/conversation/turn'){api.turn++;json({},503);return;}
  if(u==='/api/notes/from-media'){api.media++;json({},503);return;}
  if(u?.startsWith('/api/')){json({},503);return;}next();
 });}}]});
 await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,origin+'/__workspace_motion'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=>{try{return (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];}catch{return false;}},'debug port');
 const page=await wait(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'Edge page');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let serial=0;const commands=new Map();
 ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(commands.has(r.id)){const {resolve,reject}=commands.get(r.id);commands.delete(r.id);r.error?reject(Error(JSON.stringify(r.error))):resolve(r.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++serial;commands.set(key,{resolve,reject});ws.send(JSON.stringify({id:key,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??JSON.stringify(r.exceptionDetails));return r.result.value;};
 const exists=selector=>wait(()=>ev('!!document.querySelector('+JSON.stringify(selector)+')'),selector);
 const node=id=>'[data-testid='+JSON.stringify(id)+']';
 const locator=(selector,label='')=>'[...document.querySelectorAll('+JSON.stringify(selector)+')].find(x=>x.getClientRects().length&&!x.disabled&&x.textContent.includes('+JSON.stringify(label)+'))';
 async function press(key){const codes={Enter:[13,'Enter'],Escape:[27,'Escape'],Tab:[9,'Tab']};const [code,name]=codes[key];await send('Input.dispatchKeyEvent',{type:'keyDown',key,code:name,windowsVirtualKeyCode:code,nativeVirtualKeyCode:code,...(key==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code:name,windowsVirtualKeyCode:code,nativeVirtualKeyCode:code});}
 async function click(sel,label='',keyboard=false){const e=locator(sel,label);await wait(()=>ev('(()=>{const e='+e+';if(!e)return false;e.scrollIntoView({block:"center"});'+(keyboard?'e.focus();':'e.click();')+'return true;})()'),sel+' '+label);if(keyboard)await press('Enter');}
 const resetEvents=()=>ev('window.__events=[];window.__waapi=[];true');
 async function route(r,pref,seed={}){
   await send('Page.navigate',{url:origin+'/__workspace_motion'});await wait(()=>ev('location.pathname==="/__workspace_motion"&&document.readyState==="complete"'),'fixture');
   await ev('localStorage.clear();localStorage.setItem("spriq_motion_preference_v1",'+JSON.stringify(pref)+');'+Object.entries(seed).map(([k,v])=>'localStorage.setItem('+JSON.stringify(k)+','+JSON.stringify(v)+');').join('')+'true');
   await send('Page.navigate',{url:origin+'/?workspaceMotion='+serial+'#/'+r});await wait(()=>ev('location.hash==="#/'+r+'"&&!!document.querySelector("main .route-scene")&&document.querySelector("main").innerText.length>30'),'route '+r);
   await ev('document.fonts.ready.then(()=>true)');
 }
 async function actualMotion(selector,label,reduced,record){
   await exists(selector);
   await sleep(70);
   const s=await ev('(()=>{const t=document.querySelector('+JSON.stringify(selector)+');const a=getComputedStyle(t),events=window.__events.filter(e=>e.type==="animationstart"&&(e.target===t||t.contains(e.target)));return {name:a.animationName,duration:a.animationDuration,iterations:a.animationIterationCount,events:events.map(e=>e.name),finite:t.getAnimations({subtree:true}).every(a=>a.effect.getTiming().iterations!==Infinity)}})()');
   const ok=reduced?s.name==='none'&&s.events.length===0:s.name!=='none'&&s.events.length>0&&s.finite;
   record(ok,label+' '+(reduced?'static in reduced':'finite actual animation'),s);
 }
 async function fit(label,record){
   const f=await ev('(()=>{const e=document.documentElement,m=document.querySelector("main");return {width:e.clientWidth,scroll:e.scrollWidth,mainWidth:m.clientWidth,mainScroll:m.scrollWidth}})()');
   record(f.scroll<=f.width+1&&f.mainScroll<=f.mainWidth+2,label+' no viewport overflow',f);
 }
 async function idle(selector,label,record){
   await exists(selector);await sleep(480);
   const state=await ev('new Promise(resolve=>{const e=document.querySelector('+JSON.stringify(selector)+');let changed=0;const obs=new MutationObserver(r=>changed+=r.length);obs.observe(e,{attributes:true,childList:true,characterData:true,subtree:true});setTimeout(()=>{obs.disconnect();resolve({changed,running:e.getAnimations({subtree:true}).filter(a=>a.playState==="running"||a.pending).map(a=>a.animationName||a.constructor.name),mic:window.__mic.active});},1100)})');
   record(state.running.length===0&&state.changed===0&&state.mic===0,label+' settled without animation/DOM/mic work',state);
 }
 async function openFocus(selector){await ev('window.__opener='+locator(selector)+';true');await click(selector,'',true);}
 async function focused(selector){return ev('document.activeElement?.matches('+JSON.stringify(selector)+')??false');}
 async function restoreFocus(label,record){record(await ev('document.activeElement===window.__opener&&!!window.__opener?.getClientRects().length'),label+' restores opener focus');}
 await send('Page.enable');await send('Page.addScriptToEvaluateOnNewDocument',{source:fixtureScript});
 const configs=[[320,760,'full',true],[320,760,'reduced',false],[390,844,'full',true],[390,844,'reduced',false],[1280,900,'full',true],[1280,900,'reduced',false]];
 for(const [width,height,pref,osReduced] of configs.filter(c=>!process.env.SPRIQ_WORKSPACE_MOTION_CASE||c[0]+':'+c[2]===process.env.SPRIQ_WORKSPACE_MOTION_CASE)){
   const reduced=pref==='reduced',report={width,pref,osReduced,checks:0};results.push(report);
   function record(ok,label,details=null){report.checks++;if(!ok)issues.push({width,pref,label,details});}
   async function flow(label,work){if(process.env.SPRIQ_WORKSPACE_MOTION_FLOW&&!label.includes(process.env.SPRIQ_WORKSPACE_MOTION_FLOW))return;try{await work();}catch(e){issues.push({width,pref,label,error:String(e),screen:await ev('document.body.innerText.slice(0,1200)').catch(()=>null)});}console.log(width+' '+pref+' '+label+' finished ('+report.checks+' checks)');}
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:osReduced?'reduce':'no-preference'}]});
   await flow('language workflow',async()=>{
     await route('profile','system');await click(node('motion-preference-'+pref),'',true);
     record(await ev('localStorage.getItem("spriq_motion_preference_v1")==='+JSON.stringify(pref)+'&&document.documentElement.dataset.motion==='+JSON.stringify(pref)+'&&document.querySelector('+JSON.stringify(node('motion-preference-'+pref))+').getAttribute("aria-pressed")==="true"'),'Actual Profile keyboard choice persists effective mode');
     await route('learning',pref,{'spriq_english_progress_v1':JSON.stringify({completedLessons:{a0_l1:100},unlockedUnitIndex:0,accent:'en-GB'})});
     record(await ev('document.documentElement.dataset.motion==='+JSON.stringify(pref)+'&&matchMedia("(prefers-reduced-motion: reduce)").matches==='+osReduced),'site overrides opposite OS');
     await click('button[data-track=languages]','',true);await exists('.lang-catalog-card');await sleep(320);
     // A real hover at desktop size: lift is visible in full, static under reduced.
     if(width>=1280){
       const r=await ev('(()=>{const e='+locator('.lang-catalog-card','Английский')+';e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width*.5,y:r.y+r.height*.5}})()');
       await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:r.x,y:r.y});await sleep(260);
       const hover=await ev('(()=>{const e='+locator('.lang-catalog-card','Английский')+';return {hover:e.matches(":hover"),transform:getComputedStyle(e).transform,transition:getComputedStyle(e).transitionDuration}})()');
       record(hover.hover&&(reduced?hover.transform==='none':hover.transform!=='none'),'language card real pointer hover',hover);
       await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:2,y:2});
     }
     await resetEvents();await click('.lang-catalog-card','Английский',true);
     await actualMotion('.lang-course-header','English course header',reduced,record);await fit('English course',record);
     await click('.segmented-btn','Путь',true);
     await ev('window.__opener='+locator('button','Правила')+';true');await resetEvents();await click('button','Правила',true);
     await actualMotion('.lang-modal-panel','English rules dialog',reduced,record);await press('Escape');await wait(()=>ev('!document.querySelector(".lang-modal-panel")'),'rules dismissed');await restoreFocus('Rules dialog',record);
     await resetEvents();await click('.lang-lesson-card','Местоимения и глагол to be',true);await actualMotion('.lang-exercise','English exercise',reduced,record);await fit('English exercise',record);
     await click('.lang-choice','are',true);await resetEvents();await click('button','Проверить',true);await actualMotion('.lang-feedback','English answer outcome',reduced,record);
     await resetEvents();await click('button','Далее',true);await actualMotion('.lang-exercise','English next question',reduced,record);
     await resetEvents();await openFocus(node('english-voice-open-lesson'));await exists(node('english-voice-panel'));await actualMotion('.voice-conversation','English conversation panel',reduced,record);await exists(node('voice-record'));
     record(await focused(node('english-voice-back')),'English conversation focuses back immediately');
     await wait(()=>ev('!document.querySelector('+JSON.stringify(node('voice-record'))+').disabled'),'record enabled');
     record(await ev('window.__mic.active===0&&window.__mic.opened===0'),'English voice panel did not auto-record');
     if(await ev('document.querySelector(".voice-settings-toggle").getAttribute("aria-expanded")==="true"')){await click('.voice-settings-toggle','',true);await wait(()=>ev('!document.querySelector(".voice-settings-body")'),'Settings collapsed');}await resetEvents();await click('.voice-settings-toggle','',true);await actualMotion('.voice-settings-body','Voice settings reveal',reduced,record);await fit('English voice settings',record);
     await resetEvents();await click(node('voice-record'),'',true);await wait(()=>ev('window.__mic.active===1'),'synthetic English recording');await actualMotion('.voice-record-dot','Recording start indicator',reduced,record);record(await focused(node('voice-stop-recording')),'Voice recording hands focus to Stop');
     await press('Escape');await wait(()=>ev('!document.querySelector('+JSON.stringify(node('english-voice-panel'))+')&&window.__mic.active===0'),'Escape cancels recording and voice');
     await restoreFocus('English voice',record);record(await ev('window.__mic.opened===window.__mic.closed&&window.__mic.cloud===0'),'English mic release and no browser ASR');
     await idle('.lang-exercise','English exercise',record);
     await click('button[aria-label="Выйти из урока"],button[aria-label="Закрыть"]','',true);await click('button','Все языки',true);
     await resetEvents();await click('.lang-catalog-card','Немецкий',true);await actualMotion('.lang-course-header','German course header',reduced,record);await fit('German course',record);
     await click('.segmented-btn','Словарь',true);await click('button','Карточки SM-2',true);await exists('.lang-vocab-face');
     await resetEvents();await click('button','Показать перевод',true);await actualMotion('.lang-vocab-reveal','German flashcard reveal',reduced,record);await fit('German flashcard',record);await idle('.lang-vocab','German flashcard',record);
   });
   await flow('studio workflow',async()=>{
     await route('custom_courses',pref);await click(node('studio-open'),'',true);await click('button','Создать по шаблону',true);
     await exists('.course-template-card');await resetEvents();await click('.course-template-card','Языковой практикум',true);
     await actualMotion('.course-template-preview','Template selection',reduced,record);record(await ev('document.activeElement?.tagName==="H3"'),'Template selection focuses heading');
     const draftField='.course-template-preview input';
     await ev('window.__field=document.querySelector('+JSON.stringify(draftField)+');window.__field.focus();true');await send('Input.insertText',{text:' QA'});
     record(await ev('document.activeElement===window.__field&&window.__field.isConnected&&window.__field.value.includes(" QA")'),'Template field remains mounted and focused while typing');
     await fit('Template picker',record);await click('button','Создать черновик',true);
     await exists(node('studio-editor'));await resetEvents();await click(node('module-row'),'',true);
     await actualMotion('.studio-module-fields','Module editor',reduced,record);
     await resetEvents();await click(node('step-row'),'',true);await actualMotion('.studio-selected-step','Step editor',reduced,record);await fit('Studio step editor',record);
     const order=await ev('[...document.querySelectorAll(".studio-module-row")].map(e=>e.dataset.motionRowId)');
     await resetEvents();await click(node('move-module-down'),'',true);await sleep(55);
     const moved=await ev('({order:[...document.querySelectorAll(".studio-module-row")].map(e=>e.dataset.motionRowId),animations:window.__waapi.filter(x=>x.target.matches(".studio-module-row")).map(x=>({state:x.result.playState,iterations:x.result.effect.getTiming().iterations}))})');
     record(moved.order[0]===order[1]&&moved.order[1]===order[0],'Keyboard moves actual module order',moved);
     // The desktop viewport fits both neighboring rows; smaller viewports may
     // legitimately skip FLIP for the offscreen row.
     if(width>=1280)record(reduced?moved.animations.length===0:moved.animations.length>0&&moved.animations.every(a=>a.iterations===1),'Visible module reorder respects effective preference',moved);
     await fit('Studio reorder',record);await idle(node('studio-editor'),'Studio editor',record);
   });
   await flow('notes and assistant workflow',async()=>{
     await route('study_assistant',pref);await click('button.card-interactive','Конспекты',true);await exists('.notes-page');
     await ev('window.__opener='+locator('button','Из материала')+';true');await resetEvents();await click('button','Из материала',true);
     await actualMotion('.tools-dialog-panel','Notes generator dialog',reduced,record);await fit('Notes generator',record);await press('Tab');record(await ev('document.activeElement?.closest("[data-testid=notes-generator]")!==null'),'Notes Tab stays in modal');
     await click(node('notes-source-audio'),'',true);await exists(node('notes-source-input'));
     await ev('window.__field=document.querySelector('+JSON.stringify(node('notes-source-input'))+');window.__field.focus();true');await send('Input.insertText',{text:'Editable source fixture'});
     record(await ev('document.activeElement===window.__field&&window.__field.value.includes("Editable source fixture")'),'Notes field stays focused while typing');
     record(await ev('window.__mic.opened===0'),'Notes source did not auto-record');
     await click(node('notes-dictation-record'),'',true);await wait(()=>ev('window.__mic.active===1&&!!document.querySelector("[data-testid=notes-dictation-stop]")'),'Notes synthetic capture');record(await focused(node('notes-dictation-stop')),'Notes recording hands focus to Stop');
     await press('Escape');await wait(()=>ev('!document.querySelector('+JSON.stringify(node('notes-generator'))+')&&window.__mic.active===0'),'Notes dismiss cancels mic');await restoreFocus('Notes generator',record);
     record(await ev('window.__mic.closed===window.__mic.opened&&window.__mic.cloud===0'),'Notes no hidden mic/browser ASR');
     await idle('.notes-page','Notes page',record);
     await click('summary','Учебный маршрут',true);await resetEvents();await click('button','Сделать вопросы-подсказки',true);
     await actualMotion('.study-lesson','Notes method step',reduced,record);await resetEvents();await click('.study-options button','',true);await actualMotion('.study-feedback','Notes learning feedback',reduced,record);await fit('Notes method',record);await idle('.study-reader','Notes learning',record);
   });
   await flow('interview feedback',async()=>{
     await route('study_assistant',pref,{'spriq_study_assistant_section_v1':'interview'});
     await resetEvents();await click(node('interview-start'),'',true);if(await ev('!!document.querySelector("[data-testid=interview-replace]")'))await click('button','Заменить и начать',true);await actualMotion('.tools-interview-question','Interview question',reduced,record);
     await click('.tools-answer','',true);await resetEvents();await click('button','Проверить',true);await actualMotion('.tools-interview-session .tools-feedback','Interview answer',reduced,record);await fit('Interview answer',record);await idle('.tools-interview-session','Interview feedback',record);
   });
   console.log(JSON.stringify({configuration:report,issues:issues.filter(i=>i.width===width&&i.pref===pref)}));
 }
 console.log(JSON.stringify({results,checks:results.reduce((a,b)=>a+b.checks,0),issues,api},null,2));
 assert.deepEqual(api,{asr:0,turn:0,media:0},'opening/closing microphone panels must not submit unreleased audio');
 assert.equal(issues.length,0,'workspace motion interaction defects');
}finally{
 ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-workspace-motion-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
