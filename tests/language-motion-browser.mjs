// Real language UI motion, finite playback, and actual reduced-motion preference.
// Uses an isolated headless Edge profile and a synthetic silent local TTS response.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function poll(f,label){const end=Date.now()+15000;while(Date.now()<end){try{const v=await f();if(v)return v;}catch{}await pause(80);}throw Error('Timeout: '+label);}
const actual={en:'en-US',de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN'};
const tts=Object.fromEntries(['en-US','en-GB','de-DE','de-AT','fr-FR','fr-CA','es-ES','es-MX','zh-CN','zh-TW'].map(locale=>[locale,{available:true,voice:'fixture-'+locale,locale:actual[locale.slice(0,2)],engine:'piper',model:'fixture'}]));
const asr=Object.fromEntries(Object.keys(actual).map(id=>[id,{available:false,engine:'vosk',model:null}]));
const samples=25600,wav=Buffer.alloc(44+samples*2);
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVE',8);wav.write('fmt ',12);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-lang-motion-'));
let edge,server,ws,timeout,finish,setMedia,readyMedia;
const result=new Promise(r=>finish=r),mediaReady=new Promise(r=>readyMedia=r);

async function client(){
 const frame=document.querySelector('iframe'),d=()=>frame.contentDocument,w=()=>frame.contentWindow,txt=()=>d()?.body?.innerText??'';
 const checks=[],events=[],sleep=ms=>new Promise(r=>setTimeout(r,ms)),q=s=>d()?.querySelector(s);
 const visible=e=>e&&e.getClientRects().length;
 const wait=async(f,label)=>{const end=Date.now()+16000;while(Date.now()<end){const v=f();if(v)return v;await sleep(50);}throw Error('Timeout: '+label)};
 const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
 async function button(match,label){
   const b=await wait(()=>[...(d()?.querySelectorAll('button')??[])].find(el=>!el.disabled&&visible(el)&&(typeof match==='string'?el.textContent.trim()===match:match(el))),label??String(match));
   b.click();await sleep(45);return b;
 }
 const classButton=(cls,match)=>button(b=>b.classList.contains(cls)&&b.textContent.includes(match),cls+' '+match);
 const tab=name=>button(b=>b.classList.contains('segmented-btn')&&b.textContent.startsWith(name),name);
 const motionEvent=e=>{if(events.length<15000)events.push({target:e.target,name:e.animationName,type:e.type})};
 let reduced=false;
 async function pref(value){await fetch('/__lang_motion_pref?reduced='+(value?1:0));reduced=value;await wait(()=>w().matchMedia('(prefers-reduced-motion: reduce)').matches===value&&d().documentElement.dataset.motionPreference==='system'&&d().documentElement.dataset.motion===(value?'reduced':'full'),'effective system motion preference switched to '+value);check(true,'real media query '+value);}
 async function animated(el,name,duration,label,settle=true){
   const target=await wait(()=>typeof el==='string'?q(el):el,label);
   const css=w().getComputedStyle(target);
   if(reduced){check(css.animationName==='none',label+' reduced animation disabled ('+css.animationName+')');return target;}
   check(css.animationName.split(',').map(x=>x.trim()).includes(name),label+' '+name);
   check(css.animationDuration.split(',').some(t=>Math.abs(parseFloat(t)*1000-duration)<2),label+' '+duration+'ms duration');
   await wait(()=>events.some(e=>e.target===target&&e.name===name&&e.type==='animationstart'),label+' animation started');
   check(!css.animationIterationCount.split(',').some(x=>x.trim()==='infinite'),label+' finite');
   if(settle){await sleep(duration+55);check(target.getAnimations().every(a=>a.playState==='finished'||a.playState==='idle'),label+' animation settled without timers');}
   return target;
 }
 function transition(el,property,duration,label){
   const css=w().getComputedStyle(el);
   if(reduced){check(css.transitionDuration.split(',').every(t=>parseFloat(t)===0),label+' transition reduced');return;}
   const props=css.transitionProperty.split(',').map(s=>s.trim()),durations=css.transitionDuration.split(',').map(s=>parseFloat(s)*1000),index=props.indexOf(property);
   check(index>=0&&Math.abs(durations[index%durations.length]-duration)<2,label+' '+property+' '+duration+'ms transition');
 }
 async function set(el,value){const proto=el.tagName==='SELECT'?w().HTMLSelectElement.prototype:w().HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new (w().Event)(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await sleep(70);}
 function noOverflow(label){check(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,label+' no viewport overflow')}
 async function clickChoice(opt){await button(b=>b.classList.contains('lang-choice')&&(b.textContent.trim()===opt||[...b.querySelectorAll('span')].some(x=>x.textContent===opt)),'choice '+opt);await button('Проверить')}
 async function closeLesson(){await button(b=>['Выйти из урока','Закрыть'].includes(b.getAttribute('aria-label')),'close lesson');}
 async function feedback(correct,label){
   const el=await wait(()=>q('.lang-feedback'),label+' feedback');
   check(el.dataset.outcome===(correct?'correct':'wrong'),label+' semantic outcome');
   await animated(el,'spriqReveal',150,label+' answer feedback');
 }
 async function flow(id,lesson){
   const label=id+' '+(reduced?'reduced':'normal');
   await button(b=>b.classList.contains('lang-catalog-card')&&b.textContent.includes(id==='en'?'Английский':'Немецкий'),label+' course');
   await animated('.lang-course-header','spriqReveal',240,label+' course entry');
   await tab('Путь');
   transition(q('.lang-today .progress-track>div'),'width',240,label+' progress');
   transition(q('.lang-tabs .segmented-btn'),'background-color',150,label+' tabs');
   const rules=await wait(()=>[...d().querySelectorAll('button')].find(x=>x.textContent.trim()==='Правила'),'rules');
   rules.focus();rules.click();await animated('.lang-modal-panel','spriqEnter',300,label+' modal entrance');
   d().activeElement.dispatchEvent(new (w().KeyboardEvent)('keydown',{key:'Escape',bubbles:true,cancelable:true}));
   await wait(()=>!q('.lang-modal-panel'),'modal closed');check(d().activeElement===rules,label+' Escape focus restoration immediate');
   await classButton('lang-lesson-card',lesson.title);
   const first=await animated('.lang-exercise','spriqEnter',300,label+' exercise one');
   if(id==='en'){
     const choice=lesson.exercises[0];await clickChoice(choice.options.find((_,i)=>i!==choice.correctIndex));await feedback(false,label);
     await closeLesson();await classButton('lang-lesson-card',lesson.title);await wait(()=>q('.lang-exercise'),'reopened exercise');
     await clickChoice(choice.options[choice.correctIndex]);await feedback(true,label);
   }else{
     const [order]=lesson.exercises;for(const tok of order.tokens)await button(b=>b.classList.contains('btn-secondary')&&b.textContent.trim()===tok,'order '+tok);
     await button('Проверить');await feedback(true,label);
   }
   const previous=q('.lang-exercise');await button('Далее');
   const next=await wait(()=>q('.lang-exercise')!==previous&&q('.lang-exercise'),'new exercise DOM');
   check(next!==first,label+' exercise keyed by content, not answer state');
   await animated(next,'spriqEnter',300,label+' next exercise');
   if(id==='de'){const c=lesson.exercises[1];await clickChoice(c.options.find((_,i)=>i!==c.correctIndex));await feedback(false,label);}
   await closeLesson();
   await tab('Словарь');await animated('.lang-vocab','spriqReveal',240,label+' vocabulary tab');
   await wait(()=>q('.lang-word-card'),'words');
   await button('Карточки SM-2');await animated('.lang-vocab-face .lang-word-title','spriqLangCardFront',240,label+' flashcard front');
   if(id==='en'){q('.lang-vocab-face').click();await sleep(50);}
   else await button('Показать перевод');
   await animated(id==='en'?'.lang-vocab-face .lang-word-title':'.lang-vocab-reveal','spriqLangCardBack',240,label+' flashcard reveal');
   noOverflow(label+' flashcard');
   await tab('Грамматика');await animated('.lang-grammar','spriqReveal',240,label+' grammar tab');
   await set(q('.lang-grammar input[type=search],.lang-grammar input[aria-label]'),'zzq нет такого правила');
   await animated('.lang-empty','spriqReveal',240,label+' empty filter result');
   await button('Сбросить фильтры');await wait(()=>q('.lang-grammar-card'),'grammar restored');
   await tab('Практика');await button(b=>b.textContent.trim().startsWith('Диалоги'),label+' dialogue tab');
   const turn=await wait(()=>q('.lang-dialogue-turn'),'dialogue');
   const play=[...turn.querySelectorAll('button')].find(b=>b.textContent.includes('Слушать')||b.getAttribute('aria-label')?.startsWith('Озвучить'));
   play.click();
   const active=await wait(()=>{const e=q('.lang-dialogue-turn[data-active=true] .lang-play-mark');return e?.textContent.includes('Звучит')&&e;},label+' actual playback signal');
   await animated(active,'spriqLangVoiceSignal',240,label+' finite playback mark',false);
   await wait(()=>!q('.lang-dialogue-turn[data-active=true]'),label+' playback inactive');
   check(!q('.lang-play-mark'),label+' playback marker removed on real audio end');
   noOverflow(label+' dialogue');await button('Все языки');
   await wait(()=>q('.lang-catalog-card'),'catalog restored');
 }
 try{
   const english=(await import('/src/data/englishCourseData.ts')).ENGLISH_UNITS;
   const enLessons=english.flatMap(u=>u.lessons),enLesson=enLessons.find(l=>l.exercises.length>1&&l.exercises[0].type==='multiple_choice');
   const german=(await import('/src/data/languages/germanPack.ts')).GERMAN_PACK;
   const deLesson=german.units[0].lessons.find(l=>l.id.endsWith('_respond'));
   localStorage.setItem('spriq_english_progress_v1',JSON.stringify({completedLessons:Object.fromEntries(enLessons.map(l=>[l.id,80])),unlockedUnitIndex:english.length-1}));
   localStorage.setItem('spriq_lang_prog_de_v1',JSON.stringify({completedLessons:{},unlockedUnitIndex:1}));
   frame.src='/#/learning';await wait(()=>q('[data-track=languages]'),'learning');
   d().addEventListener('animationstart',motionEvent,true);d().addEventListener('animationend',motionEvent,true);
   await pref(false);await button(b=>b.dataset.track==='languages','languages');
   await animated('.lang-hub-hero','spriqEnter',300,'catalog');
   await flow('en',enLesson);await flow('de',deLesson);
   await pref(true);await animated('.lang-hub-hero','spriqEnter',300,'catalog reduced');
   const started=events.length;await flow('en',enLesson);await flow('de',deLesson);
   check(!events.slice(started).some(e=>e.type==='animationstart'&&(e.name.startsWith('spriqLang')||['spriqEnter','spriqReveal','spriqConfirm'].includes(e.name))), 'No language state animation starts with reduced motion');
   await fetch('/__lang_motion_result',{method:'POST',body:JSON.stringify({ok:true,checks})});
 }catch(e){await fetch('/__lang_motion_result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(e),screen:txt().slice(0,2200)})});}
}
const html='<!doctype html><meta charset="utf-8"><title>SPRIQ language motion</title><iframe style="width:390px;height:780px;border:0"></iframe><script type="module">('+client.toString()+')()</script>';
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'language-motion-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://fixture.invalid');const json=data=>{res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
   if(u.pathname==='/__lang_motion'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
   if(u.pathname==='/__lang_motion_result'){let raw='';for await(const chunk of req)raw+=chunk;json({ok:true});finish(JSON.parse(raw));return;}
   if(u.pathname==='/__lang_motion_pref'){await mediaReady;await setMedia(u.searchParams.get('reduced')==='1');json({ok:true});return;}
   if(u.pathname==='/api/speech/status'){json({tts,asr,maxRecordingSeconds:15,maxTextChars:500});return;}
   if(u.pathname==='/api/speech/synthesize'){let raw='';for await(const b of req)raw+=b;const voice=tts[JSON.parse(raw).locale]??tts['en-US'];res.setHeader('content-type','audio/wav');res.setHeader('X-Speech-Locale',voice.locale);res.setHeader('X-Speech-Voice',voice.voice);res.setHeader('X-Speech-Engine','piper');res.end(wav);return;}
   if(u.pathname.startsWith('/api/')){json({authenticated:false});return;}next();
 });}}]});
 await server.listen(0);
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,origin+'/__lang_motion'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>finish({ok:false,error:String(e)}));
 const port=await poll(async()=> (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await poll(async()=> (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'&&x.url.startsWith(origin+'/__lang_motion')),'debug target');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let seq=0;const requests=new Map();ws.addEventListener('message',e=>{const message=JSON.parse(e.data),entry=requests.get(message.id);if(entry){requests.delete(message.id);message.error?entry.reject(Error(JSON.stringify(message.error))):entry.resolve(message.result);}});
 function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;requests.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
 setMedia=reduced=>send('Emulation.setEmulatedMedia',{media:'screen',features:[{name:'prefers-reduced-motion',value:reduced?'reduce':'no-preference'}]});readyMedia();
 timeout=setTimeout(()=>finish({ok:false,error:'Browser timeout'}),190000);
 const out=await result;console.log(JSON.stringify({ok:out.ok,count:out.checks?.length??0,recent:out.checks?.slice(-10),error:out.error,screen:out.screen},null,2));assert.equal(out.ok,true);
}finally{
 clearTimeout(timeout);ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-lang-motion-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
