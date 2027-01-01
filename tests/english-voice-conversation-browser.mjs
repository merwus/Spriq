// Real English route/UI + actual streaming transport and local voice session.
// Only deterministic synthetic WAV/MediaStream and SSE fixture; no real user mic.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const turns=[],synth=[],asr=[];let mode='normal',aborted=0;
const chunkFail=process.env.SPRIQ_ENGLISH_VOICE_OFFLINE_CHUNK==='1';
const levels=['A0','A1','A2','B1','B2','C1','C2'];
const status={available:true,engine:'llama.cpp',profiles:{quality:{available:true,ready:true,model:'fixture-quality',reason:null},fast:{available:true,ready:true,model:'fixture-fast',reason:null}},supportedLocales:['en-US','en-GB'],scenarios:['cafe','travel','daily','free'],levels,limits:{maxMessages:13,maxMessageChars:500,maxHistoryChars:3500,maxJsonBytes:24576,maxOutputChars:700}};
function toneWav(){
 const samples=3200,b=Buffer.alloc(44+samples*2);
 b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVE',8);b.write('fmt ',12);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(samples*2,40);
 for(let i=0;i<samples;i++)b.writeInt16LE(Math.round(1000*Math.sin(i*2*Math.PI*180/16000)),44+i*2);
 return b;
}
const sample=toneWav();
const micFixture=`
window.__voiceEnglishFixture={active:0,opened:0,closed:0,maxActive:0,cloud:0};
const f=window.__voiceEnglishFixture;
Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:function(){f.cloud++;throw Error('Cloud speech forbidden in fixture')}});
Object.defineProperty(window,'webkitSpeechRecognition',{configurable:true,value:function(){f.cloud++;throw Error('Cloud speech forbidden in fixture')}});
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async function(){
 f.opened++;f.active++;f.maxActive=Math.max(f.maxActive,f.active);
 const ctx=new AudioContext(),osc=ctx.createOscillator(),gain=ctx.createGain(),dest=ctx.createMediaStreamDestination();
 osc.frequency.value=170;gain.gain.value=.12;osc.connect(gain);gain.connect(dest);
 osc.start();await ctx.resume();
 for(const track of dest.stream.getTracks()){
  const original=track.stop.bind(track);let done=false;
  Object.defineProperty(track,'stop',{value:()=>{if(done)return;done=true;original();f.active--;f.closed++;try{osc.stop()}catch{}void ctx.close().catch(()=>{});}});
 }
 return dest.stream;
}});
`;
const html=String.raw`<!doctype html><meta charset="utf-8"><title>SPRIQ English conversation fixture</title><style>body{margin:0}iframe{width:390px;height:780px;border:0}</style><iframe></iframe><script type="module">
const frame=document.querySelector('iframe'),d=()=>frame.contentDocument,w=()=>frame.contentWindow,t=()=>d()?.body?.innerText??'';
const checks=[],sleep=ms=>new Promise(r=>setTimeout(r,ms)),stats=()=>fetch('/__english_voice_stats').then(r=>r.json());
const node=id=>d()?.querySelector('[data-testid="'+id+'"]'),visible=e=>Boolean(e?.getClientRects().length);
const f=()=>w().__voiceEnglishFixture;
const phase=()=>node('voice-conversation')?.dataset.voicePhase;
async function wait(fun,label,ms=20000){const limit=Date.now()+ms;while(Date.now()<limit){const v=await fun();if(v)return v;await sleep(50);}throw Error('Timeout '+label);}
const check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label)};
async function click(id){const e=await wait(()=>[...(d()?.querySelectorAll('[data-testid="'+id+'"]')??[])].find(el=>visible(el)&&!el.disabled),id);e.click();await sleep(80);return e}
async function btn(match,label){const e=await wait(()=>[...(d()?.querySelectorAll('button')??[])].find(x=>visible(x)&&!x.disabled&&match(x)),label);e.click();await sleep(80);return e;}
function setInput(value){const el=node('voice-text');Object.getOwnPropertyDescriptor(w().HTMLTextAreaElement.prototype,'value').set.call(el,value);el.dispatchEvent(new (w().Event)('input',{bubbles:true}));}
async function width(label){for(const size of [320,390,1280]){
 frame.style.width=size+'px';await sleep(200);const max=d().documentElement.clientWidth;
 const wide=[...d().querySelectorAll('body *')].filter(el=>visible(el)&&el.getBoundingClientRect().right>max+1).slice(0,7).map(el=>[String(el.className),Math.round(el.getBoundingClientRect().right),String(el.textContent).slice(0,40)]);
 check(d().documentElement.scrollWidth<=max+1,label+' '+size+'px no overflow '+(d().documentElement.scrollWidth>max+1?JSON.stringify(wide):''));
 }frame.style.width='390px';await sleep(150);}
const progress=()=>JSON.parse(localStorage.getItem('spriq_english_progress_v1'));
const progressMarker=()=>JSON.stringify([progress()?.completedLessons,progress()?.xp??0,progress()?.skillXp??{},progress()?.dailyXp??0]);
const assistantTurns=()=>[...node('voice-turn-list')?.querySelectorAll('[data-message-role="assistant"]')??[]];
const userTurns=()=>[...node('voice-turn-list')?.querySelectorAll('[data-message-role="user"]')??[]];
const ready=()=>wait(()=>visible(node('voice-conversation'))&&visible(node('voice-start'))&&!node('voice-start').disabled&&node('voice-level')?.value,'Voice service ready');
const idle=()=>wait(()=>phase()==='idle'||phase()==='review','Voice idle');
const post=x=>fetch('/__english_voice_result',{method:'POST',body:JSON.stringify(x)});
try{
 localStorage.setItem('spriq_english_progress_v1',JSON.stringify({completedLessons:{a0_l1:90,a0_l2:100,a0_l3:85,a0_l4:95},unlockedUnitIndex:0,accent:'en-GB'}));
 frame.src='/#/learning';
 await btn(b=>b.dataset.track==='languages'||b.classList.contains('card-interactive')&&b.textContent.includes('Английский, немецкий'),'Language category');
 await btn(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Английский'),'English');
 const baseProgress=progressMarker();
 await width('Course voice CTA');
 const opener=await click('english-voice-open-course');
 if(chunkFail){
   await wait(()=>node('english-voice-panel')?.querySelector('[role="alert"]')?.textContent.includes('Не удалось загрузить разговорную практику'),'Lazy voice chunk unavailable');
   check(f().opened===0&&(await stats()).turns.length===0,'Failed voice chunk never opens mic or requests model');
   await click('english-voice-back');await wait(()=>!node('english-voice-panel'),'Back after unavailable chunk');
   check(visible(opener)&&d().activeElement===opener&&progressMarker()===baseProgress,'Failed lazy chunk preserves course, focus and progress');
   await post({ok:true,checks,fixture:f(),api:await stats()});
 }else{
 await ready();
 check(node('voice-level').value==='A0'&&node('english-voice-panel').textContent.includes('English · A0 · UK'),'Course passes A0 and selected UK accent');
 check(f().opened===0&&(await stats()).turns.length===0,'Opening AI voice does not record or request a model answer');
 check(d().activeElement===node('english-voice-back'),'Panel focuses its back control');
 check(!visible(d().querySelector('.lang-course')),'Course kept mounted but visually hidden during voice');
 await width('AI voice idle');
 d().activeElement.dispatchEvent(new (w().KeyboardEvent)('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 await wait(()=>!node('english-voice-panel'),'Escape closes panel');
 check(d().activeElement===opener&&visible(opener),'Escape restores focus to course opener');
 check(progressMarker()===baseProgress,'Opening and closing voice does not change progress');
 await click('english-voice-open-course');await ready();
 await click('voice-start');
 await wait(()=>visible(node('voice-partial')),'Streaming partial appears');
 check(assistantTurns().length===0,'Partial SSE answer is not committed early');
 await wait(()=>assistantTurns().length===1,'First committed assistant answer');await idle();
 const first=(await stats()).turns[0];
 check(first.locale==='en-GB'&&first.level==='A0'&&first.messages.length===0,'Opening turn sends exact CEFR/locale and empty conversation');
 check((await stats()).synth.length>0&&f().active===0,'Streamed sentence invokes local TTS, no microphone activated');
 await width('AI voice with conversation');
 setInput('My name is Alex.');await wait(()=>!node('voice-send').disabled,'Text enabled');await click('voice-send');
 await wait(()=>assistantTurns().length===2,'Text reply streamed');await idle();
 const typed=(await stats()).turns.at(-1);
 check(typed.messages.some(m=>m.role==='user'&&m.content==='My name is Alex.')&&userTurns().length===1,'Typed reply reaches SSE transport and is represented in transcript');
 const beforeRecord=(await stats()).turns.length;
 await click('voice-record');await wait(()=>f().active===1&&visible(node('voice-stop-recording')),'Synthetic voice recording active');
 await sleep(850);await click('voice-stop-recording');
 await wait(()=>f().active===0&&node('voice-text').value.includes('I would like tea'),'Vosk returned editable draft');
 check((await stats()).turns.length===beforeRecord&&phase()==='review','Manual recording releases mic before ASR and waits for explicit send');
 await click('voice-send');await wait(()=>assistantTurns().length===3,'Voice draft sent, assistant reply');await idle();
 check((await stats()).turns.at(-1).messages.some(m=>m.role==='user'&&m.content==='I would like tea.'),'Recognized voice draft sent via actual SSE request');
 check((await stats()).asr.length===1&&(await stats()).asr[0].validWav,'Exactly one valid synthetic WAV transcribed');
 // Review is explicit. Confirm/edit ASR text before extracting constructions; saving never stores it.
 await click('talk-finish');
 check(visible(node('talk-recap'))&&!visible(node('voice-record')),'Finishing opens ephemeral review and no recording control');
 const line=node('talk-recap').querySelectorAll('textarea')[0];
 Object.getOwnPropertyDescriptor(w().HTMLTextAreaElement.prototype,'value').set.call(line,'I am agree with you.');
 line.dispatchEvent(new (w().Event)('input',{bubbles:true}));
 await btn(b=>b.textContent==='Подтвердить текст','Confirm transcript for debrief');
 check(node('talk-recap').textContent.includes('I agree with you')&&node('talk-recap').textContent.includes('I would like tea'),'Verified correction and useful phrase grounded in confirmed lines');
 const getSaved=()=>Object.keys(localStorage).filter(k=>k.includes('speaking-practice'));
 check(!getSaved().length,'Debrief persisted no transcript or cards before opt-in');
 await btn(b=>b.textContent==='Повторить в другой ситуации','Opt into fresh practice after conversation');
 const savedRows=getSaved();check(savedRows.length===1&&!savedRows.some(k=>/Alex|agree with you|would like tea/i.test(localStorage.getItem(k))),'Only rule id and schedule stored, never transcript or audio');
 await wait(()=>node('talk-queue'),'Saved exercise displayed');node('talk-queue').querySelector('summary').click();
 await btn(b=>b.textContent==='Начать','Open fresh scenario');
 const exercise=node('talk-queue').querySelector('input');check(node('talk-queue').textContent.includes('совещании'),'Different construction use in an original workplace context');
 Object.getOwnPropertyDescriptor(w().HTMLInputElement.prototype,'value').set.call(exercise,'agree');exercise.dispatchEvent(new (w().Event)('input',{bubbles:true}));
 await btn(b=>b.textContent==='Проверить слово','Check against curated key');await wait(()=>node('talk-queue').textContent.includes('Верно.'),'Grounded practice check');
 check(JSON.parse(localStorage.getItem(savedRows[0])).round===1&&JSON.parse(localStorage.getItem(savedRows[0])).dueAt>Date.now(),'Repeat scheduled after exact independent answer');
 await btn(b=>b.textContent==='Вернуться в диалог','Return to same conversation');
 await fetch('/__english_voice_mode?mode=slow');setInput('Wait for a long answer.');await click('voice-send');
 await wait(()=>visible(node('voice-partial'))&&visible(node('voice-interrupt')),'Slow partial streaming');
 const oldCount=assistantTurns().length;
 await click('voice-interrupt');await wait(()=>!node('voice-partial')&&phase()==='review','Interrupted response restored draft');
 await sleep(1900);
 check(assistantTurns().length===oldCount&&node('voice-text').value==='Wait for a long answer.'&&(await stats()).aborted>0,'Interrupt aborts pending request, restores draft and suppresses late response');
 await fetch('/__english_voice_mode?mode=normal');
 await click('english-voice-back');await wait(()=>!node('english-voice-panel'),'Back to course');
 check(progressMarker()===baseProgress&&f().opened===f().closed,'AI conversation grants no course XP and releases audio capture');
 await btn(b=>b.textContent.includes('Живое произношение: знакомство'),'Existing speaking lesson');
 await wait(()=>visible(node('pronunciation-record')),'Existing lesson microphone control');
 const question=d().querySelector('.lang-question-title').textContent;
 await click('pronunciation-record');await wait(()=>f().active===1&&visible(node('pronunciation-stop')),'Old exercise mic active');
 const oldAsr=(await stats()).asr.length;
 await click('english-voice-open-lesson');await wait(()=>visible(node('voice-conversation'))&&f().active===0,'Opening AI stops old exercise capture');
 check(!node('pronunciation-record')&&!node('pronunciation-stop')&&f().opened===f().closed,'Old pronunciation component unmounted and mic stopped on AI entry');
 check((await stats()).asr.length===oldAsr&&progressMarker()===baseProgress,'Unfinished pronunciation was not sent, solved or rewarded');
 check(node('voice-level').value==='A0','Lesson passes actual lesson CEFR');
 // Lesson's global Enter/Space shortcuts must not mutate the hidden exercise.
 node('voice-conversation').dispatchEvent(new (w().KeyboardEvent)('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await click('english-voice-back');await wait(()=>visible(node('pronunciation-record')),'Resume original speaking prompt');
 check(d().querySelector('.lang-question-title').textContent===question&&progressMarker()===baseProgress,'Lesson question and grading state preserved on return');
 await click('english-voice-open-lesson');await wait(()=>visible(node('voice-record'))&&!node('voice-record').disabled,'Voice mic available');
 await click('voice-record');await wait(()=>f().active===1,'Voice mic active');
 await click('english-voice-back');await wait(()=>f().active===0&&!node('english-voice-panel'),'Back while speaking releases mic');
 check((await stats()).asr.length===oldAsr&&f().opened===f().closed,'Leaving active AI recording never submits unfinished WAV or leaks stream');
 await btn(b=>b.getAttribute('aria-label')==='Выйти из урока','Exit lesson');
 await btn(b=>b.textContent.trim()==='Практика','Practice tab');
 const level=await wait(()=>[...d().querySelectorAll('select')].find(x=>visible(x)&&x.parentElement.textContent.includes('Уровень практики')),'Practice level selector');
 level.value='B1';level.dispatchEvent(new (w().Event)('change',{bubbles:true}));await sleep(120);
 const dialogs=[...d().querySelectorAll('.lang-index button')];
 if(dialogs.length>1)dialogs[1].click();await sleep(100);
 const selected=d().querySelector('.lang-index button[aria-pressed="true"]')?.textContent;
 await click('english-voice-open-practice');await ready();
 check(node('voice-level').value==='B1'&&node('english-voice-panel').textContent.includes('B1 · UK'),'Practice entry passes selected practice CEFR without changing accent');
 await click('voice-start');await wait(()=>assistantTurns().length===1,'Practice model starts');await idle();
 check((await stats()).turns.at(-1).level==='B1'&&(await stats()).turns.at(-1).locale==='en-GB','Practice stream uses exact B1/UK request');
 await click('voice-close');await wait(()=>!node('english-voice-panel'),'Shared close returns to practice');
 check(level.value==='B1'&&d().querySelector('.lang-index button[aria-pressed="true"]')?.textContent===selected,'Practice filter and selected dialogue preserved');
 check(progressMarker()===baseProgress&&f().active===0&&f().maxActive===1&&f().cloud===0,'No XP changes, simultaneous microphone streams or browser cloud ASR');
 await btn(b=>b.textContent.trim()==='Путь','Path');
 await btn(b=>b.textContent.includes('Параметры'),'Speech preference');
 await btn(b=>b.textContent.trim()==='US','Select US');
 const afterAccent=progressMarker();
 await click('english-voice-open-course');await ready();await click('voice-start');await wait(()=>assistantTurns().length===1,'US turn');await idle();
 check((await stats()).turns.at(-1).locale==='en-US'&&node('english-voice-panel').textContent.includes('A0 · US'),'Changing preference opens fresh conversation with US locale');
 await click('english-voice-back');check(progressMarker()===afterAccent&&progress().accent==='en-US','Voice preserves new accent and progress');
 await post({ok:true,checks,fixture:f(),api:await stats()});
 }
}catch(error){await post({ok:false,checks,error:String(error),screen:t().slice(0,2500),fixture:f(),api:await stats()});}
</script>`.replace('const frame=', 'const chunkFail='+JSON.stringify(chunkFail)+';const frame=');
let complete;const outcome=new Promise(r=>complete=r);let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-english-conversation-'));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
  name:'english-voice-conversation-fixture',transformIndexHtml:{order:'pre',handler(){return [{tag:'script',children:micFixture,injectTo:'head-prepend'}];}},
  configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://127.0.0.1');
   const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
   if(chunkFail&&u.pathname==='/src/components/languages/VoiceConversation.tsx'){res.statusCode=503;res.end('Fixture chunk unavailable');return;}
   if(u.pathname==='/__english_voice'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
   if(u.pathname==='/__english_voice_stats'){json({turns,synth,asr,aborted});return;}
   if(u.pathname==='/__english_voice_mode'){mode=u.searchParams.get('mode');json({ok:true});return;}
   if(u.pathname==='/__english_voice_result'){let body='';for await(const data of req)body+=data;json({ok:true});complete(JSON.parse(body));return;}
   if(u.pathname==='/api/conversation/status'){json(status);return;}
   if(u.pathname==='/api/conversation/warmup'){json({ok:true});return;}
   if(u.pathname==='/api/conversation/turn'){
     let b='';for await(const data of req)b+=data;const payload=JSON.parse(b);turns.push(payload);
     const localMode=mode,parts=payload.messages.length?['Thanks for your answer.',' Tell me more.']:['Hello there.',' What is your name?'];
     let ended=false;res.on('close',()=>{if(!ended)aborted++;});
     res.statusCode=200;res.setHeader('content-type','text/event-stream; charset=utf-8');res.setHeader('cache-control','no-store');res.flushHeaders();
     const event=(name,data)=>{if(!res.destroyed)res.write('event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n');};
     event('delta',{reviewed:true,text:parts[0]});await delay(localMode==='slow'?1800:520);
     if(res.destroyed)return;
     event('delta',{reviewed:true,text:parts[1]});await delay(80);
     if(res.destroyed)return;
     event('done',{reviewed:true,text:parts.join(''),locale:payload.locale,profile:payload.profile});
     event('end',{ok:true});ended=true;res.end();return;
   }
   if(u.pathname==='/api/speech/status'){json({tts:{'en-US':{available:true,voice:'US fixture',locale:'en-US',engine:'piper',model:'fixture'},'en-GB':{available:true,voice:'UK fixture',locale:'en-GB',engine:'piper',model:'fixture'}},asr:{en:{available:true,model:'Vosk fixture',engine:'vosk'}},maxRecordingSeconds:15,maxTextChars:500});return;}
   if(u.pathname==='/api/speech/synthesize'){
     let b='';for await(const data of req)b+=data;const p=JSON.parse(b);synth.push(p);
     res.setHeader('content-type','audio/wav');res.setHeader('X-Speech-Locale',p.locale);res.setHeader('X-Speech-Voice','Fixture '+p.locale);res.setHeader('X-Speech-Model','fixture');res.end(sample);return;
   }
   if(u.pathname==='/api/speech/transcribe'){
     const parts=[];for await(const data of req)parts.push(data);const bytes=Buffer.concat(parts);
     const transcript='I would like tea.';asr.push({locale:u.searchParams.get('locale'),bytes:bytes.length,validWav:bytes.length>44&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.readUInt32LE(24)===16000});
     json({transcript,confidence:.95,words:transcript.replace('.','').split(' ').map((word,i)=>({text:word,start:i*.15,end:i*.15+.12,confidence:.95})),engine:'vosk',locale:'en-US'});return;
   }
   if(u.pathname.startsWith('/api/')){json(u.pathname==='/api/auth/me'?{authenticated:false}:{},u.pathname==='/api/auth/me'?200:503);return;}
   next();
  });}
 }]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__english_voice'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',error=>complete({ok:false,error:String(error)}));timeout=setTimeout(()=>complete({ok:false,error:'Browser timeout'}),190000);
 const output=await outcome;console.log(JSON.stringify(output,null,2));assert.equal(output.ok,true);assert.ok(output.checks.length>=(chunkFail?5:25));
}finally{
 clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-english-conversation-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
