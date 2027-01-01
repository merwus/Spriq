// Real German/French/Spanish/Chinese course routes with the shared voice conversation.
// Only synthetic oscillator audio + mocked local Qwen/Vosk/Piper endpoints; no real user data.
// Separate from the server's real-model smoke tests and from pronunciation grading.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const canonical={en:'en-US',de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN'};
const locales=['en-US','en-GB','de-DE','de-AT','fr-FR','fr-CA','es-ES','es-MX','zh-CN','zh-TW'];
const tts=Object.fromEntries(locales.map(locale=>[locale,{available:true,voice:'fixture-'+locale.slice(0,2),locale:canonical[locale.slice(0,2)],engine:'piper',model:'fixture-model'}]));
const asr=Object.fromEntries(Object.keys(canonical).map(id=>[id,{available:true,engine:'vosk',model:'fixture-'+id}]));
const langData={
 de:{greeting:'Guten Tag! Wie geht es dir?',reply:'Sehr gut! Was machst du heute?',typed:'Ich lerne Deutsch.',spoken:'Ich möchte einen Kaffee.'},
 fr:{greeting:'Bonjour ! Comment allez-vous ?',reply:'Très bien ! Que faites-vous aujourd’hui ?',typed:'Je parle français.',spoken:'Je voudrais un café.'},
 es:{greeting:'¡Hola! ¿Cómo estás?',reply:'¡Muy bien! ¿Qué haces hoy?',typed:'Estoy aprendiendo español.',spoken:'Quiero un café.'},
 zh:{greeting:'你好！今天怎么样？',reply:'很好！今天你想做什么？',typed:'我在学习中文。',spoken:'我想喝咖啡。'},
};
const calls={status:[],turn:[],speech:[],asr:[],warmup:[]};
let modelAvailable=true,asrMode='normal',modelMode='normal';
const status=()=>({available:modelAvailable,engine:'llama.cpp',
 profiles:{quality:{available:modelAvailable,ready:modelAvailable,model:modelAvailable?'Qwen fixture quality':null,reason:modelAvailable?null:'fixture unavailable'},fast:{available:modelAvailable,ready:modelAvailable,model:modelAvailable?'Qwen fixture fast':null,reason:modelAvailable?null:'fixture unavailable'}},
 limits:{maxMessages:13,maxMessageChars:500,maxHistoryChars:3500,maxJsonBytes:24576,maxOutputChars:700},
 supportedLocales:locales,scenarios:['daily','cafe','travel','shop','interview','study','free','hotel','restaurant','airport','directions','work','doctor'],levels:['A0','A1','A2','B1','B2','C1','C2']});
const samples=8000,wav=Buffer.alloc(44+samples*2);
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVE',8);wav.write('fmt ',12);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-world-voice-'));
let edge,server,timeout,finish;
const result=new Promise(r=>finish=r);

async function client(){
 const frame=document.querySelector('iframe'),d=()=>frame.contentDocument,w=()=>frame.contentWindow,text=()=>d()?.body?.innerText??'';
 const q=s=>d()?.querySelector(s),node=id=>q('[data-testid="'+id+'"]'),visible=e=>Boolean(e?.getClientRects().length);
 const checks=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const stats=()=>fetch('/__world_voice_stats').then(r=>r.json());
 const config=(value)=>fetch('/__world_voice_control',{method:'POST',body:JSON.stringify(value)});
 const wait=async(f,label,ms=20000)=>{const end=Date.now()+ms;while(Date.now()<end){const v=await f();if(v)return v;await sleep(55);}throw Error('Timeout: '+label)};
 const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
 async function click(id){const e=await wait(()=>{const el=node(id);return visible(el)&&!el.disabled?el:null},id);e.focus();e.click();await sleep(70);return e}
 async function btn(match,label){const e=await wait(()=>[...(d()?.querySelectorAll('button')??[])].find(el=>visible(el)&&!el.disabled&&(typeof match==='string'?el.textContent.trim()===match:match(el))),label??String(match));e.focus();e.click();await sleep(70);return e}
 async function set(el,value){
   const proto=el.tagName==='SELECT'?w().HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?w().HTMLTextAreaElement.prototype:w().HTMLInputElement.prototype;
   Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new (w().Event)(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await sleep(80);
 }
 let denied=false,silent=false,requests=0,cloudRecognitionCalls=0,nativeSpeechCalls=0;
 const tracks=[],contexts=[];
 function mockMic(){
   Object.defineProperty(w(),'SpeechRecognition',{configurable:true,value:function(){cloudRecognitionCalls++;throw Error('Cloud recognition forbidden')}});
   Object.defineProperty(w(),'webkitSpeechRecognition',{configurable:true,value:function(){cloudRecognitionCalls++;throw Error('Cloud recognition forbidden')}});
   if(w().speechSynthesis)Object.defineProperty(w().speechSynthesis,'speak',{configurable:true,value:()=>{nativeSpeechCalls++;throw Error('Fixture expects Piper')}});
   const devices=w().navigator.mediaDevices??{};
   if(!w().navigator.mediaDevices)Object.defineProperty(w().navigator,'mediaDevices',{configurable:true,value:devices});
   Object.defineProperty(devices,'getUserMedia',{configurable:true,value:async constraints=>{
     requests++;if(!constraints.audio||constraints.video)throw Error('Unexpected non-audio capture');
     if(denied)throw new (w().DOMException)('Fixture denied microphone','NotAllowedError');
     const context=new (w().AudioContext)(),dest=context.createMediaStreamDestination(),osc=context.createOscillator(),gain=context.createGain();
     contexts.push(context);osc.frequency.value=220;gain.gain.value=silent?0:.18;osc.connect(gain);gain.connect(dest);osc.start();await context.resume();
     const track=dest.stream.getAudioTracks()[0];tracks.push(track);
     const originalStop=track.stop.bind(track);let stopped=false;
     Object.defineProperty(track,'stop',{configurable:true,value:()=>{if(stopped)return;stopped=true;originalStop();try{osc.stop()}catch{}void context.close().catch(()=>{});}});
     return dest.stream;
   }});
 }
 async function size(label){
   for(const width of [320,390,1280]){
     frame.style.width=width+'px';await sleep(100);
     const max=d().documentElement.clientWidth,scroll=d().documentElement.scrollWidth;
     const over=[...d().querySelectorAll('.language-workspace *')].filter(el=>visible(el)&&el.getBoundingClientRect().right>max+1).slice(0,8).map(el=>[el.tagName,el.className,Math.round(el.getBoundingClientRect().right),String(el.textContent).slice(0,30)]);
     check(scroll<=max+1,label+' '+width+'px no viewport overflow '+(scroll>max+1?JSON.stringify(over):''));
   }
   frame.style.width='390px';await sleep(60);
 }
 const attrs=(locale,level)=>node('world-voice-workspace')?.dataset.locale===locale&&node('world-voice-workspace')?.dataset.level===level;
 async function closeVoice(id='world-voice-back'){await click(id);await wait(()=>!node('voice-conversation')&&!node('world-voice-workspace'),'conversation closed');}
 async function sendText(value,base,label){
   const input=await wait(()=>node('voice-text')&&!node('voice-text').disabled&&node('voice-text'),'text alternative');
   const before=await stats();await set(input,value);await click('voice-send');
   await wait(async()=>{const s=await stats();return s.turn.length>before.turn.length&&s.turn.at(-1).locale.toLowerCase().startsWith(base)&&s.turn.at(-1).messages.at(-1)?.content===value;},label+' local Qwen text request');
   await wait(()=>node('voice-turn-list')?.innerText.includes(value),label+' user turn visible');
   check(true,label+' user text sent to local language endpoint');
 }
 async function startConversation(base,locale,level,label){
   const before=await stats(),mic=requests;
   await wait(()=>node('voice-conversation')&&node('voice-start'),label+' component');
   check(attrs(locale,level),label+' requested course accent/level passed');
   check(requests===mic,label+' entry never opens microphone automatically');
   await click('voice-start');
   await wait(async()=>{const s=await stats();return s.turn.length>before.turn.length&&s.turn.at(-1).locale.toLowerCase().startsWith(base)&&s.turn.at(-1).messages.length===0;},label+' actual greeting request');
   const after=await stats();
   const modelLevel=base==='zh'?['A1','A2','B1','B2','C1','C2'][Number(level.replace(/\D/g,''))-1]:level;
   check(after.turn.at(-1).level===modelLevel,label+' course '+level+' maps to actual model '+modelLevel);
   if(base==='zh')check(node('voice-level-mapping')?.innerText.includes(level)&&node('voice-level-mapping')?.innerText.includes(modelLevel),label+' approximate HSK to CEFR explained visibly');
   check(requests===mic,label+' first assistant turn not microphone capture');
 }
 try{
   const packs=[];
   for(const [id,moduleName,exportName,locale] of [
     ['de','german','GERMAN_PACK','de-AT'],['fr','french','FRENCH_PACK','fr-CA'],['es','spanish','SPANISH_PACK','es-MX'],['zh','chinese','CHINESE_PACK','zh-TW']
   ]){
     const pack=(await import('/src/data/languages/'+moduleName+'Pack.ts'))[exportName];
     packs.push({id,pack,locale});const legacy=pack.units[0].lessons[0];
     localStorage.setItem('spriq_lang_prog_'+id+'_v1',JSON.stringify({accentCode:locale,completedLessons:{[legacy.id]:84},unlockedUnitIndex:1,xp:31,dailyXp:7,dailyGoal:40}));
   }
   frame.src='/#/learning';await btn(b=>b.dataset.track==='languages','Language category');await wait(()=>q('.lang-catalog-card'),'hub');mockMic();
   const copy=window.__worldVoiceFixtureData;
   for(const {id,pack,locale} of packs){
     const progKey='spriq_lang_prog_'+id+'_v1',rawBefore=localStorage.getItem(progKey),xpBefore=JSON.parse(localStorage.getItem('spriq_app_state_v1')||'{}').foreignLangSolved??0;
     const expectedLevel=pack.units[1].level;
     await btn(b=>b.classList.contains('lang-catalog-card')&&b.textContent.includes(pack.meta.name),id+' open');await wait(()=>q('.lang-course'),id+' route');
     await size(id+' overview');
     check(node('world-voice-open-overview')?.getBoundingClientRect().height>=44,id+' prominent overview dialog control touch-sized');
     const micAtEntry=requests;await click('world-voice-open-overview');await wait(()=>node('voice-conversation'),id+' lazy actual conversation');
     check(requests===micAtEntry,id+' lazy route opens without permission prompt');
     await size(id+' conversation');await startConversation(id,locale,expectedLevel,id+' overview conversation');
     await wait(()=>node('voice-turn-list')?.innerText.includes(copy[id].greeting),id+' authentic endpoint greeting rendered');
     await wait(async()=> (await stats()).speech.some(s=>s.locale===locale),id+' neural playback requested through selected locale');
     check(text().includes(({de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN'})[id]),id+' actual Piper voice locale disclosed');
     await sendText(copy[id].typed,id,id+' text alternative');
     await wait(()=>node('voice-turn-list')?.innerText.includes(copy[id].reply),id+' assistant stream rendered');
     // A real synthetic stream goes through the normal recorder to the mocked local Vosk endpoint.
     const previous=await stats();
     await click('voice-record');await wait(()=>node('voice-stop-recording')&&!node('voice-stop-recording').disabled,id+' recording control');
     await sleep(850);await click('voice-stop-recording');
     await wait(async()=> (await stats()).asr.length>previous.asr.length,id+' WAV reached mocked Vosk');
     check(tracks.at(-1)?.readyState==='ended',id+' physical capture released after stop');
     const sent=await wait(async()=>{const a=await stats();if(a.turn.length>previous.turn.length)return true;const send=node('voice-send');if(visible(send)&&!send.disabled&&String(node('voice-text')?.value).trim()===copy[id].spoken){send.click();return true;}return false;},id+' voice transcription offered/sent');
     check(sent,id+' recognized user speech processed by conversation');
     await wait(async()=>{const a=await stats();return a.turn.length>previous.turn.length&&a.turn.at(-1).messages.at(-1)?.content===copy[id].spoken},id+' transcribed phrase reaches Qwen');
     const a=await stats();check(a.asr.at(-1).lang===id&&a.asr.at(-1).wav,id+' WAV posted in correct language');
     // Permission denial must not fabricate a response, and typing remains possible.
     denied=true;const deniedBefore=await stats();const n=requests;
     await click('voice-record');await wait(()=>requests>n,id+' mic requested only on explicit press');
     await wait(()=>node('voice-text')&&!node('voice-text').disabled,id+' text fallback after denied mic');
     check((await stats()).asr.length===deniedBefore.asr.length,id+' denied mic never uploads audio');
     denied=false;
     await sendText(copy[id].typed,id,id+' text continues after denial');
     if(id==='de'){
       // A failed model response never invents an assistant turn; the pending learner text is retained.
       await config({modelMode:'fail'});const pending='Ich übe weiter, bitte.';
       const failedBefore=await stats();
       await set(await wait(()=>node('voice-text')&&!node('voice-text').disabled&&node('voice-text'),'model failure text'),pending);
       await click('voice-send');await wait(()=>node('voice-conversation')?.dataset.voicePhase==='error','local Qwen failure');
       check((await stats()).turn.length===failedBefore.turn.length+1&&node('voice-text').value===pending,'failed Qwen turn preserves typed text for retry');
       check(!node('voice-turn-list')?.innerText.includes(pending),'unconfirmed failed turn not presented as completed');
       await config({modelMode:'normal'});await sendText(pending,id,'model recovers on explicit retry');
       // Silence is intercepted locally; it must not upload meaningless audio.
       silent=true;const silenceBefore=await stats();await click('voice-record');await wait(()=>node('voice-stop-recording'),'silent recording');await sleep(850);await click('voice-stop-recording');
       await wait(()=>node('voice-conversation')?.dataset.voicePhase==='error','no speech error');
       const silenceAfter=await stats();check(silenceAfter.asr.length===silenceBefore.asr.length&&silenceAfter.turn.length===silenceBefore.turn.length,'local silence no Vosk upload or invented Qwen turn');silent=false;
       // Even with optional automatic turns, uncertain recognition is confirmed by the learner.
       await config({asrMode:'low'});await click('voice-autoturn');const lowBefore=await stats();await click('voice-record');await wait(()=>node('voice-stop-recording'),'low confidence recording');await sleep(850);await click('voice-stop-recording');
       await wait(()=>node('voice-text')?.value===copy[id].spoken,'low confidence transcript editable');await sleep(150);
       check((await stats()).turn.length===lowBefore.turn.length,'low confidence never auto-submits recognized words');
       await config({asrMode:'normal'});await click('voice-autoturn');await set(node('voice-text'),'');
       // Synthetic hidden-page lifecycle event, real recorder underneath.
       const hiddenBefore=await stats();await click('voice-record');await wait(()=>node('voice-stop-recording'),'active capture before visibility change');
       const hiddenTrack=tracks.at(-1),doc=d();const originalVisibility=Object.getOwnPropertyDescriptor(doc,'visibilityState');
       Object.defineProperty(doc,'visibilityState',{configurable:true,get:()=> 'hidden'});doc.dispatchEvent(new (w().Event)('visibilitychange'));
       await wait(()=>hiddenTrack.readyState==='ended','visibility change releases live mic');const hiddenAfter=await stats();
       check(hiddenAfter.asr.length===hiddenBefore.asr.length&&hiddenAfter.turn.length===hiddenBefore.turn.length,'hidden page cancels voice without Vosk upload or Qwen turn');
       if(originalVisibility)Object.defineProperty(doc,'visibilityState',originalVisibility);else delete doc.visibilityState;
       doc.dispatchEvent(new (w().Event)('visibilitychange'));await wait(()=>visible(node('voice-record'))&&!node('voice-record').disabled,'return to visible page re-enables manual recording');
       check(hiddenTrack.readyState==='ended','visible page does not automatically reopen hidden recording');
     }
     // Close a real in-flight conversation capture: track ends and no audio/turn is sent.
     const cancelling=await stats();await click('voice-record');await wait(()=>node('voice-stop-recording'),id+' active conversation capture');
     const cancelledTrack=tracks.at(-1);await closeVoice();await sleep(150);
     check(cancelledTrack?.readyState==='ended',id+' leaving active conversation releases capture immediately');
     const cancelled=await stats();check(cancelled.asr.length===cancelling.asr.length&&cancelled.turn.length===cancelling.turn.length,id+' cancelled voice capture no upload or Qwen turn');
     await wait(()=>q('.lang-course'),id+' overview restored');
     await wait(()=>d().activeElement===node('world-voice-open-overview'),id+' overview keyboard focus restoration',3000);check(true,id+' keyboard focus restored to overview launcher');
     check(localStorage.getItem(progKey)===rawBefore,id+' free dialogue cannot change course progress or XP');
     // Practice launcher inherits the chosen level and returns to practice.
     await btn(b=>b.classList.contains('segmented-btn')&&b.textContent.trim()==='Практика',id+' practice');
     await btn(b=>b.textContent.trim().startsWith('Диалоги ('),id+' practice dialogue tab');
     const practiceLevel=pack.units[Math.min(3,pack.units.length-1)].level;
     const select=await wait(()=>[...(d().querySelectorAll('.lang-practice select'))].find(x=>[...x.options].some(o=>o.value===practiceLevel)),id+' practice level');
     await set(select,practiceLevel);
     await click('world-voice-open-practice');await wait(()=>node('voice-conversation'),id+' practice launch');check(attrs(locale,practiceLevel),id+' chosen practice level routed');
     await closeVoice();check(q('.lang-practice')&&[...d().querySelectorAll('.lang-practice select')].some(s=>s.value===practiceLevel),id+' practice tab and level restored');
     // In-lesson optional dialogue must suspend rather than consume an exercise.
     await btn(b=>b.classList.contains('segmented-btn')&&b.textContent.trim()==='Путь',id+' path tab');
     const lesson=pack.units[0].lessons.find(x=>x.id.endsWith('_respond'));
     const [order,choice]=lesson.exercises;
     await btn(b=>b.classList.contains('lang-lesson-card')&&b.textContent.includes(lesson.title),id+' lesson');
     for(const token of order.tokens)await btn(b=>b.classList.contains('btn-secondary')&&b.textContent.trim()===token,id+' order token');
     await btn('Проверить');await wait(()=>text().includes('Верно!'),id+' order correct');await btn('Далее');
     await btn(choice.options[choice.correctIndex]);await btn('Проверить');await wait(()=>text().includes('Верно!'),id+' choice correct');await btn('Далее');
     await wait(()=>node('pronunciation-record'),id+' pronunciation exercise');
     const question=q('.lang-question-title').textContent,prior=await stats();
     await click('pronunciation-record');await wait(()=>node('pronunciation-stop'),id+' active pronunciation mic');
     const old=tracks.at(-1);await click('world-voice-open-lesson');await wait(()=>node('voice-conversation'),id+' lesson pause voice route');
     check(old.readyState==='ended',id+' opening dialogue ends prior pronunciation capture');
     check((await stats()).asr.length===prior.asr.length,id+' cancelled pronunciation not uploaded or marked');
     check(attrs(locale,pack.units[0].level),id+' lesson unit level used');
     await size(id+' paused lesson conversation');
     // Close a fresh dialog by keyboard; exact exercise and its typed/choice state survive.
     node('world-voice-back').focus();node('world-voice-back').dispatchEvent(new (w().KeyboardEvent)('keydown',{key:'Escape',bubbles:true,cancelable:true}));
     await wait(()=>node('pronunciation-record')&&!node('voice-conversation'),id+' Escape returns to pronunciation');
     check(q('.lang-question-title').textContent===question,id+' exact lesson exercise restored');
     await wait(()=>d().activeElement===node('world-voice-open-lesson'),id+' lesson keyboard focus restoration',3000);check(true,id+' focus restored to paused lesson launcher');
     check(![...d().querySelectorAll('button')].some(b=>visible(b)&&!b.disabled&&b.textContent.trim()==='Далее'),id+' unfinished speaking exercise still pending');
     check(localStorage.getItem(progKey)===rawBefore,id+' lesson pause does not complete or alter saved learning progress');
     check((JSON.parse(localStorage.getItem('spriq_app_state_v1')||'{}').foreignLangSolved??0)===xpBefore,id+' no conversation course XP or solved count');
     await btn(b=>b.getAttribute('aria-label')==='Закрыть',id+' leave lesson');await btn('Все языки');
   }
   // Real model unavailable status disables start; no simulated greeting or mic.
   await config({available:false});const unavailable=await stats(),micUnavailable=requests;
   const de=packs[0];await btn(b=>b.classList.contains('lang-catalog-card')&&b.textContent.includes(de.pack.meta.name),'unavailable fixture course');await click('world-voice-open-overview');
   await wait(()=>node('voice-conversation')&&text().includes('Локальная модель недоступна'),'model unavailable displayed');
   check(node('voice-start')?.disabled&&node('voice-record')?.disabled,'unavailable local model cannot imitate chat or request microphone');
   check((await stats()).turn.length===unavailable.turn.length&&requests===micUnavailable,'unavailable model no fake turn or mic capture');
   await closeVoice();await config({available:true});
   check(tracks.every(t=>t.readyState==='ended'),'all synthetic tracks released');
   check(cloudRecognitionCalls===0&&nativeSpeechCalls===0,'no browser cloud recognition or non-Piper speech');
   await fetch('/__world_voice_result',{method:'POST',body:JSON.stringify({ok:true,checks,requests,tracks:tracks.length})});
 }catch(error){await fetch('/__world_voice_result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),screen:text().slice(-2600),requests,tracks:tracks.length})});}
}
const html='<!doctype html><meta charset="utf-8"><title>SPRIQ world voice conversation QA</title><style>body{margin:0}iframe{display:block;border:0}</style><iframe style="width:390px;height:930px"></iframe><script type="module">window.__worldVoiceFixtureData='+JSON.stringify(langData)+';('+client.toString()+')()</script>';
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'world-voice-conversation-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://fixture.invalid'),p=u.pathname;
   const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
   const read=async()=>{let raw='';for await(const chunk of req)raw+=chunk;return raw?JSON.parse(raw):{};};
   if(p==='/__world_voice'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
   if(p==='/__world_voice_result'){const data=await read();json({ok:true});finish(data);return;}
   if(p==='/__world_voice_stats'){json(calls);return;}
   if(p==='/__world_voice_control'){const data=await read();if(typeof data.available==='boolean')modelAvailable=data.available;if(data.asrMode)asrMode=data.asrMode;if(data.modelMode)modelMode=data.modelMode;json({ok:true});return;}
   if(p==='/api/auth/me'){json({authenticated:false});return;}
   if(p==='/api/conversation/status'){calls.status.push(Date.now());json(status());return;}
   if(p==='/api/conversation/warmup'){calls.warmup.push(await read());json({ok:true});return;}
   if(p==='/api/conversation/turn'){
     const turn=await read();calls.turn.push(turn);
     if(!modelAvailable||modelMode==='fail'){json({detail:{code:'model_unavailable',message:'Fixture local Qwen unavailable'}},503);return;}
     const id=turn.locale.slice(0,2),entry=langData[id];
     if(!entry){json({detail:{code:'bad_locale',message:'Unsupported fixture locale'}},422);return;}
     const message=turn.messages?.length?entry.reply:entry.greeting;
     res.setHeader('Content-Type','text/event-stream; charset=utf-8');res.setHeader('Cache-Control','no-store');res.flushHeaders();
     const emit=(event,data)=>{if(!res.destroyed)res.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n');};
     const first=Array.from(message).slice(0,Math.ceil(Array.from(message).length/2)).join('');
     emit('delta',{reviewed:true,text:first});await new Promise(r=>setTimeout(r,50));emit('delta',{reviewed:true,text:message.slice(first.length)});
     emit('done',{reviewed:true,text:message,locale:canonical[id],profile:turn.profile});emit('end',{ok:true});if(!res.destroyed)res.end();return;
   }
   if(p==='/api/speech/status'){json({tts,asr,maxRecordingSeconds:15,maxTextChars:500});return;}
   if(p==='/api/speech/synthesize'){
     const data=await read();calls.speech.push(data);
     const voice=tts[data.locale]??tts[canonical[data.locale?.slice(0,2)]];
     if(!voice){json({detail:{code:'unavailable',message:'invalid language'}},422);return;}
     res.setHeader('content-type','audio/wav');res.setHeader('X-Speech-Locale',voice.locale);res.setHeader('X-Speech-Voice',voice.voice);res.setHeader('X-Speech-Engine','piper');res.setHeader('X-Speech-Model','fixture-model');res.end(wav);return;
   }
   if(p==='/api/speech/transcribe'){
     const parts=[];for await(const chunk of req)parts.push(chunk);const audio=Buffer.concat(parts),base=(u.searchParams.get('locale')??'').slice(0,2);
     calls.asr.push({lang:base,wav:audio.length>44&&audio.toString('ascii',0,4)==='RIFF'&&audio.readUInt32LE(24)===16000,bytes:audio.length});
     const transcript=asrMode==='silence'?'':langData[base]?.spoken??'';
     const conf=asrMode==='low'?.4:.95;
     json({transcript,confidence:transcript?conf:null,words:transcript?(base==='zh'?Array.from(transcript):transcript.split(/\s+/)).map((word,i)=>({text:word,start:i*.1,end:i*.1+.1,confidence:conf})):[],engine:'vosk',locale:canonical[base]});return;
   }
   if(p.startsWith('/api/')){json({},503);return;}next();
 });}}]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+path.join(dir,'profile'),'http://127.0.0.1:'+server.httpServer.address().port+'/__world_voice'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>finish({ok:false,error:String(e)}));timeout=setTimeout(()=>finish({ok:false,error:'Browser timeout'}),210000);
 const output=await result;console.log(JSON.stringify({ok:output.ok,count:output.checks?.length??0,recent:output.checks?.slice(-15),error:output.error,screen:output.screen,requests:output.requests,tracks:output.tracks,turnCalls:calls.turn.length,asrCalls:calls.asr.length,speechCalls:calls.speech.length},null,2));assert.equal(output.ok,true);
}finally{
 clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-world-voice-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
