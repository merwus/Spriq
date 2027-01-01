/** Real Edge UI + synthetic WebAudio microphone + same-origin HTTP/SSE speech fixture.
 * No physical mic and no real user conversation or external AI service is accessed. */
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {encodePcm16Wav} from '../src/services/pronunciationRecorder.ts';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture=path.join(root,'__voice_conversation_fixture.js').replaceAll('\\','/');
const voiceWav=Buffer.from(encodePcm16Wav(Float32Array.from({length:16000*.55},(_,i)=>.045*Math.sin(2*Math.PI*260*i/16000)),16000));
const baseLocale={en:'en-US',de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN'};
let config={available:false,asr:true,tts:true,mode:'normal',confidence:.95,transcript:'I would like tea',loaded:false};
const requests={turns:[],asr:[],tts:[],warmups:[]};
const capture=process.env.SPRIQ_VOICE_CAPTURE==='1';
let resolve;
const result=new Promise(r=>resolve=r);
const fixtureJs=[
"import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';",
"import {VoiceConversation} from './src/components/languages/VoiceConversation.tsx';import {invalidateSpeechStatus} from './src/services/speechApi.ts';import './src/index.css';",
"const root=createRoot(document.getElementById('root'));window.micCalls=0;window.micMode='normal';window.streams=[];window.activeUrls=new Set();window.conversationClosed=0;window.browserTts=0;window.browserAsr=0;",
"const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);URL.createObjectURL=b=>{const u=create(b);window.activeUrls.add(u);return u;};URL.revokeObjectURL=u=>{window.activeUrls.delete(u);return revoke(u);};",
"if(window.speechSynthesis){Object.defineProperty(window.speechSynthesis,'getVoices',{configurable:true,value:()=>[]});Object.defineProperty(window.speechSynthesis,'speak',{configurable:true,value:()=>{window.browserTts++}});}",
"window.SpeechRecognition=window.webkitSpeechRecognition=function(){window.browserAsr++;throw Error('Cloud/browser speech recognition forbidden in fixture')};",
"const synth=async mode=>{const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.value=310;gain.gain.value=mode==='silent'?0:.16;osc.connect(gain);gain.connect(dest);const [track]=dest.stream.getAudioTracks(),stop=track.stop.bind(track);track.stop=()=>{stop();try{osc.stop()}catch{}void ctx.close().catch(()=>{});};osc.start();await ctx.resume();if(mode==='auto')gain.gain.setValueAtTime(0,ctx.currentTime+.65);window.streams.push(dest.stream);return dest.stream;};",
"Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{window.micCalls++;const m=window.micMode;if(m==='denied')throw new DOMException('Denied','NotAllowedError');if(m==='pending'){await new Promise(r=>window.releasePending=r);}return synth(m);}});",
"let hidden=false;try{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>hidden?'hidden':'visible'});}catch{}window.hideFixture=value=>{hidden=value;document.dispatchEvent(new Event('visibilitychange'));};",
"window.mount=(locale='en-GB',level='B1')=>{invalidateSpeechStatus();flushSync(()=>root.render(React.createElement(VoiceConversation,{key:locale+'-'+level,locale,level,courseTitle:locale.startsWith('zh')?'Китайский':'Voice QA',onClose:()=>{window.conversationClosed++;root.render(null);}})));};window.unmount=()=>flushSync(()=>root.render(null));window.mount();"
].join('\n');

const outer=[
'<!doctype html><meta charset="utf-8"><iframe id="site" src="/__voice_iframe" style="border:0;width:320px;height:930px"></iframe><script type=module>',
"const f=document.querySelector('iframe'),w=()=>f.contentWindow,d=()=>f.contentDocument,text=()=>d().body.innerText,sleep=ms=>new Promise(r=>setTimeout(r,ms));const el=id=>d().querySelector('[data-testid='+id+']');let checks=[];",
"function check(ok,label){if(!ok)throw Error(label);checks.push(label)}",
"async function wait(fn,label,ms=18000){const end=Date.now()+ms;while(Date.now()<end){let v;try{v=await fn()}catch{}if(v)return v;await sleep(35)}throw Error('Timeout: '+label)}",
"async function click(id){const b=await wait(()=>el(id)&&!el(id).disabled&&el(id),id);b.click();await sleep(65)}",
"async function button(label){const b=await wait(()=>[...d().querySelectorAll('button')].find(x=>x.innerText.trim()===label&&!x.disabled),label);b.click();await sleep(65)}",
"const phase=()=>el('voice-conversation')?.dataset.voicePhase;",
"async function state(value,ms=18000){await wait(()=>phase()===value,'phase '+value,ms)}",
"async function control(values){await fetch('/__voice_control',{method:'POST',body:JSON.stringify(values)});}",
"async function stats(){return(await(await fetch('/__voice_stats')).json());}",
"const turns=()=>d().querySelectorAll('[data-message-role]');const stopped=()=>w().streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'));",
"function overflow(label){check(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,label+' no document overflow')}",
"async function select(id,value){const s=el(id);s.value=value;s.dispatchEvent(new (w().Event)('change',{bubbles:true}));await sleep(100)}",
"async function type(value){const t=el('voice-text');Object.getOwnPropertyDescriptor(w().HTMLTextAreaElement.prototype,'value').set.call(t,value);t.dispatchEvent(new (w().Event)('input',{bubbles:true}));await sleep(60)}",
"async function mount(locale='en-GB',level='B1'){w().unmount();await sleep(60);w().mount(locale,level);await wait(()=>el('voice-conversation'),'mounted');await sleep(160)}",
"async function idle(){await wait(()=>phase()==='idle'&&!w().activeUrls.size,'idle + released audio',22000)}",
"async function record(mode='normal'){w().micMode=mode;await click('voice-record');await state('listening');await wait(()=>Number(d().querySelector('[role=meter]')?.getAttribute('aria-valuenow'))>0,'actual voice meter');await sleep(450)}",
"try{",
"await wait(()=>typeof w().mount==='function'&&el('voice-retry-status'),'unavailable status');",
"localStorage.setItem('voice-qa-sentinel','unchanged');const storageBefore=JSON.stringify({...localStorage}),sessionBefore=JSON.stringify({...sessionStorage});",
"check(el('voice-start').disabled&&el('voice-record').disabled&&turns().length===0&&w().micCalls===0&&(await stats()).turns.length===0,'unavailable engine honest, no automatic mic or fake reply');",
"check(text().includes('без платного внешнего API')&&text().includes('Микрофон включается только по вашей команде'),'local/no external paid API + explicit microphone disclosure visible');",
"overflow('320 unavailable');await control({available:true});await click('voice-retry-status');await wait(()=>!el('voice-start').disabled&&!el('voice-record').disabled,'confirmed services');",
"check(text().includes('qa-quality')&&text().includes('Vosk')&&text().includes('Piper'),'actual status model and speech source shown');",
"await select('voice-scenario','cafe');await select('voice-level','B2');await select('voice-profile','fast');const speed=[...d().querySelectorAll('select')].find(e=>e.getAttribute('aria-label')==='Скорость речи');speed.value='0.8';speed.dispatchEvent(new (w().Event)('change',{bubbles:true}));",
"await click('voice-warmup');await state('warming');await idle();check((await stats()).warmups[0].profile==='fast','explicit warmup requested selected local profile');",
"await click('voice-start');await wait(()=>el('voice-partial')?.innerText.includes('QA reply'),'streamed actual partial');check(turns().length===0||[...turns()].every(e=>e.dataset.messageRole!=='user'),'opening does not invent a learner reply');",
"await wait(()=>turns().length===1&&!el('voice-partial'),'successful end committed assistant');await idle();",
"let st=await stats();check(st.turns[0].body.messages.length===0&&st.turns[0].body.level==='B2'&&st.turns[0].body.scenario==='cafe'&&st.turns[0].body.profile==='fast'&&st.turns[0].body.locale==='en-GB'&&st.turns[0].body.rate===.8,'actual opening exact configuration');",
"check(st.tts.length>=2&&st.tts[0].at<st.turns[0].completed&&st.tts[0].body.locale==='en-GB','complete sentence synthesized before SSE finished');",
"check(turns()[0].innerText.includes('QA reply 1. Please continue.'),'actual streamed text committed exactly');",
"const replay=d().querySelector('button[aria-label^=\"Прослушать ответ\"]');replay.click();await state('speaking');await wait(()=>w().activeUrls.size>0,'real replay object URL');await click('voice-interrupt');await idle();check(turns().length===1&&(await stats()).tts.length>=3,'explicit reply replay then interrupt releases audio without deleting history');",
"await type('I would like tea.');await click('voice-send');await wait(()=>turns().length===3&&!el('voice-partial'),'typed response completed');await idle();",
"st=await stats();check(st.turns[1].body.messages.at(-1).content==='I would like tea.'&&turns()[1].innerText.includes('I would like tea.'),'editable typed text actually submitted and displayed');",
"await control({mode:'error'});await type('Retry me');const previousCount=turns().length;await click('voice-send');await wait(()=>el('voice-error')?.innerText.includes('Fixture inference failed'),'error from local stream');",
"check(turns().length===previousCount&&el('voice-text').value==='Retry me'&&!el('voice-partial'),'failed stream discards incomplete assistant and restores actual learner draft');",
"await control({mode:'normal'});await click('voice-send');await wait(()=>turns().length===previousCount+2,'retry response');await idle();",
"const baseline=await stats();el('voice-record').focus();await record();check(d().activeElement===el('voice-stop-recording'),'keyboard recording focus handed to Stop');check((await stats()).asr.length===baseline.asr.length,'no raw audio uploaded during recording');",
"check(el('voice-record-meter')&&el('voice-status').innerText.includes('Запись вашей реплики'),'actual recording meter and state');await click('voice-stop-recording');await wait(()=>phase()==='transcribing'||phase()==='review','asr started');check(stopped(),'physical synthetic tracks released before ASR result');",
"await state('review');check(d().activeElement===el('voice-text'),'recognized review receives keyboard focus');check(el('voice-text').value==='I would like tea'&&(await stats()).turns.length===baseline.turns.length,'manual ASR draft editable, not automatically submitted');",
"st=await stats();check(st.asr.at(-1).valid&&st.asr.at(-1).seconds>=.3&&st.asr.at(-1).rms>.003,'actual mono 16k PCM16 WAV sent to same-origin ASR');",
"await type('I would like coffee instead.');await click('voice-send');await wait(()=>turns().length===previousCount+4,'ASR edited turn');await idle();check((await stats()).turns.at(-1).body.messages.at(-1).content==='I would like coffee instead.','edited recognized text is actual sent message');",
"await click('voice-autoturn');await control({confidence:.95,transcript:'Auto reply'});const autoBefore=await stats();w().micMode='auto';await click('voice-record');await state('listening');await wait(async()=>((await stats()).turns.length>autoBefore.turns.length),'automatic high confidence turn',15000);await idle();",
"check((await stats()).turns.at(-1).body.messages.at(-1).content==='Auto reply'&&stopped()&&w().micCalls===2,'explicit auto-turn after silence sends confident speech, never reopens mic');",
"await control({confidence:.3,transcript:'Uncertain reply'});const lowBefore=await stats();w().micMode='auto';await click('voice-record');await state('review',15000);check(el('voice-text').value==='Uncertain reply'&&el('voice-review-notice')&&(await stats()).turns.length===lowBefore.turns.length,'low confidence auto-turn stays editable review, no autonomous send');",
"await click('voice-clear-draft');check(!el('voice-text').value,'clear draft explicit');",
"w().micMode='denied';const deniedBefore=await stats();await click('voice-record');await wait(()=>el('voice-error')?.innerText.includes('Микрофон не разрешён'),'permission denied');check((await stats()).asr.length===deniedBefore.asr.length&&!el('voice-text').disabled,'permission denial no upload, text alternative available');",
"w().micMode='pending';const pendingStreams=w().streams.length;await click('voice-record');await state('permission');check(el('voice-status').innerText.includes('Запрашиваем доступ к микрофону'),'permission phase explicitly shown');await click('voice-cancel-recording');w().releasePending();await wait(()=>w().streams.length>pendingStreams&&stopped(),'late permission cleans track');check((await stats()).asr.length===deniedBefore.asr.length,'cancelled permission never uploads audio');",
"await click('voice-autoturn');await control({confidence:.95,transcript:'New spoken reply'});await record();w().hideFixture(true);await wait(stopped,'hidden cleanup');check(phase()!=='listening'&&(await stats()).asr.length===deniedBefore.asr.length,'hidden document releases mic without sending');w().hideFixture(false);await wait(()=>!el('voice-record').disabled,'status ready on return');",
"await control({mode:'slow'});await type('Pending original');await click('voice-send');await wait(()=>el('voice-partial'),'pending reply stream');w().micMode='normal';await click('voice-record');await state('listening');await wait(()=>Number(d().querySelector('[role=meter]')?.getAttribute('aria-valuenow'))>0,'barge-in actual level');await sleep(450);await click('voice-stop-recording');await state('review');",
"check(el('voice-text').value.includes('Pending original')&&el('voice-text').value.includes('New spoken reply')&&el('voice-review-notice'),'barge-in preserves pending text and new transcript for explicit review');",
"await wait(async()=>((await stats()).turns.at(-1).aborted===true),'SSE cancellation reaches localhost');check((await stats()).turns.at(-1).aborted===true&&stopped(),'interrupt aborts pending SSE and physical track ends');await control({mode:'normal'});",
"await click('voice-clear');check(Boolean(el('voice-clear-confirm'))&&turns().length>0,'new conversation requires confirmation');await button('Оставить диалог');check(turns().length>0&&el('voice-text').value.includes('Pending original'),'cancel clear preserves transcript and draft');",
"await click('voice-clear');await click('voice-confirm-clear');check(turns().length===0&&!el('voice-text').value,'confirmed clear erases only current transcript and draft');",
"await control({confidence:.95,mode:'normal'});await mount('zh-TW','HSK 2');await wait(()=>el('voice-level').value==='A2'&&!el('voice-start').disabled,'HSK available mapping');",
"check(el('voice-level-mapping').innerText.includes('примерно A2')&&!text().includes('Китайский · Тайвань · Китайский'),'HSK level approximate and no duplicated label');",
"await click('voice-speak-replies');const zhBefore=await stats();await click('voice-start');await wait(()=>turns().length===1,'Chinese opening');await idle();",
"st=await stats();check(st.turns.at(-1).body.locale==='zh-CN'&&st.turns.at(-1).body.level==='A2'&&turns()[0].querySelector('p').lang==='zh-CN','actual locale fallback and CEFR request disclosed in Mandarin');check(st.tts.length===zhBefore.tts.length,'text-only conversation does not synthesize reply');",
"await control({asr:false,tts:false});await mount('fr-FR','A1');await wait(()=>!el('voice-start').disabled&&el('voice-record').disabled,'voice unavailable text works');const beforeText=await stats();await click('voice-start');await wait(()=>turns().length===1,'French text actual reply');await idle();",
"check(el('voice-record').disabled&&d().querySelector('button[aria-label^=\"Прослушать ответ\"]').disabled&&text().includes('Без звука'),'unavailable speech models show no fake microphone or audio');check((await stats()).tts.length===beforeText.tts.length,'no external/browser fallback with no local voice');",
"await control({asr:true,tts:true});await mount('en-GB','B1');await wait(()=>!el('voice-start').disabled,'ready for screenshot');await click('voice-start');await wait(()=>turns().length===1,'fixture reply');await idle();await type('Could I have an example, please?');await click('voice-send');await wait(()=>turns().length===3,'fixture conversation screenshot');await idle();",
"overflow('320 complete');f.style.width='390px';await sleep(80);overflow('390 complete');f.style.width='1280px';await sleep(80);overflow('1280 complete');check([...d().querySelectorAll('button')].filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().height>=40),'visible controls at least 40px');",
"if((await stats()).capture){const shot=async(name)=>{const box=f.getBoundingClientRect();const res=await fetch('/__voice_capture',{method:'POST',body:JSON.stringify({name,x:box.x,y:box.y,width:box.width,height:Math.min(box.height,900)})});check(res.ok,'actual fixture screenshot '+name);};d().querySelector('.voice-settings-toggle').click();await sleep(140);await shot('voice-conversation-desktop');f.style.width='390px';await sleep(140);d().querySelector('.voice-session-status').scrollIntoView({block:'start'});await sleep(100);await shot('voice-conversation-mobile');}",
"el('voice-record').focus();await record();check(d().activeElement===el('voice-stop-recording'),'focus remains on stop while recording');d().activeElement.dispatchEvent(new (w().KeyboardEvent)('keydown',{key:'Escape',bubbles:true,cancelable:true}));await wait(()=>w().conversationClosed===1&&stopped()&&!el('voice-conversation'),'Escape close unmount release');check(true,'Escape closes active conversation and releases microphone');",
"await mount('en-GB','B1');await wait(()=>!el('voice-record').disabled,'keyboard permission fixture');w().micMode='pending';el('voice-record').focus();await click('voice-record');await state('permission');check(d().activeElement===el('voice-cancel-recording'),'permission focus handed to cancel control');",
"const outside=d().createElement('button');outside.textContent='Other control';d().body.append(outside);outside.focus();w().releasePending();await state('listening');check(d().activeElement===outside,'intentional external keyboard focus not stolen by recording transition');await click('voice-cancel-recording');await wait(stopped,'cancelled outside focus fixture');check(d().activeElement===outside,'intentional focus preserved on cancellation');outside.remove();",
"el('voice-record').focus();await record();d().activeElement.blur();check(d().activeElement===d().body,'removed-control fallback fixture focus on body');d().body.dispatchEvent(new (w().KeyboardEvent)('keydown',{key:'Escape',bubbles:true,cancelable:true}));await wait(()=>w().conversationClosed===2&&stopped()&&!el('voice-conversation'),'lost-focus Escape releases capture');check(true,'Escape fallback closes only owned mic interaction when focus lost');",
"check(!w().activeUrls.size&&!w().browserTts&&!w().browserAsr&&JSON.stringify({...localStorage})===storageBefore&&JSON.stringify({...sessionStorage})===sessionBefore,'close releases audio; no browser ASR/cloud TTS or stored conversation');",
"await fetch('/__voice_result',{method:'POST',body:JSON.stringify({ok:true,checkCount:checks.length,checks})});",
"}catch(error){await fetch('/__voice_result',{method:'POST',body:JSON.stringify({ok:false,checkCount:checks.length,checks,error:String(error),text:text()?.slice(0,1800)})});}",
"<\/script>"
].join('\n');

const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-voice-conversation-'));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let server,edge,timer;
const read=async(req)=>{let raw='';for await(const chunk of req)raw+=chunk;return JSON.parse(raw||'{}');};
function json(res,value,status=200){res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(value));}
function status(){
 const available=config.available;
 return{available,engine:'llama.cpp',profiles:{quality:{available,model:'qa-quality',loaded:config.loaded,reason:available?null:'Fixture local engine unavailable'},fast:{available,model:'qa-fast',loaded:config.loaded,reason:available?null:'Fixture local engine unavailable'}},supportedLocales:['en-US','en-GB','de-DE','fr-FR','es-ES','zh-CN'],scenarios:['daily','cafe','travel','shop','study','interview','free','hotel','restaurant','airport','directions','work','doctor'],levels:['A0','A1','A2','B1','B2','C1','C2'],limits:{maxMessages:13,maxMessageChars:500,maxHistoryChars:3500,maxJsonBytes:24576,maxOutputChars:700}};
}
function speechStatus(){
 const tts=Object.fromEntries(['en-US','en-GB','de-DE','fr-FR','es-ES','zh-CN'].map(locale=>[locale,{available:config.tts,engine:'piper',model:'fixture-piper',voice:'QA '+locale,locale}]));
 const asr=Object.fromEntries(Object.keys(baseLocale).map(base=>[base,{available:config.asr,engine:'vosk',model:'fixture-vosk-'+base}]));
 return{tts,asr,maxRecordingSeconds:5,maxTextChars:500};
}
async function captureBrowser(rect){
 if(!capture||!['voice-conversation-desktop','voice-conversation-mobile'].includes(rect.name))throw Error('Capture not enabled');
 const clip={x:Number(rect.x),y:Number(rect.y),width:Number(rect.width),height:Number(rect.height),scale:1};
 if(!Object.values(clip).every(Number.isFinite)||clip.x<0||clip.y<0||clip.width<100||clip.width>1440||clip.height<100||clip.height>1000)throw Error('Invalid capture region');
 const port=Number((await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json(),target=pages.find(p=>p.url.endsWith('/__voice'));
 if(!target?.webSocketDebuggerUrl)throw Error('Fixture tab missing');
 const ws=new WebSocket(target.webSocketDebuggerUrl);
 try{await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail});
  const data=await new Promise((ok,fail)=>{const timeout=setTimeout(()=>fail(Error('Capture timeout')),10000);ws.onmessage=event=>{const x=JSON.parse(event.data);if(x.id===1){clearTimeout(timeout);if(x.error)fail(Error(JSON.stringify(x.error)));else ok(x.result.data);}};ws.send(JSON.stringify({id:1,method:'Page.captureScreenshot',params:{format:'png',clip,captureBeyondViewport:true,fromSurface:true}}));});
  const dest=path.join(root,'docs','design-previews');await fs.mkdir(dest,{recursive:true});await fs.writeFile(path.join(dest,rect.name+'.png'),Buffer.from(data,'base64'));
 }finally{ws.close()}
}
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',optimizeDeps:{noDiscovery:true,include:['react','react-dom','react-dom/client','react/jsx-runtime','lucide-react']},server:{host:'127.0.0.1',hmr:false},plugins:[{
 name:'voice-conversation-fixture',resolveId(id){if(id==='/__voice_conversation_fixture.js')return fixture;},load(id){if(id===fixture)return fixtureJs;},configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__voice'){res.setHeader('content-type','text/html; charset=utf-8');res.end(outer);return;}
 if(u==='/__voice_iframe'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><div id="root" style="padding:8px"></div><script type=module src="/__voice_conversation_fixture.js"></script>');return;}
 if(u==='/__voice_control'){config={...config,...await read(req)};json(res,{ok:true});return;}
 if(u==='/__voice_stats'){json(res,{...requests,capture});return;}
 if(u==='/__voice_result'){let raw='';for await(const c of req)raw+=c;res.end('ok');resolve(JSON.parse(raw));return;}
 if(u==='/__voice_capture'){try{await captureBrowser(await read(req));res.end('ok');}catch(e){res.statusCode=500;res.end(String(e))}return;}
 if(u==='/api/conversation/status'){json(res,status());return;}
 if(u==='/api/conversation/warmup'){const body=await read(req);requests.warmups.push(body);await new Promise(r=>setTimeout(r,400));config.loaded=true;json(res,status());return;}
 if(u==='/api/conversation/turn'){
  const body=await read(req);const turn={body,started:Date.now(),completed:null,aborted:false};requests.turns.push(turn);const index=requests.turns.length,mode=config.mode;
  if(!config.available){json(res,{detail:{code:'unavailable',message:'Fixture local engine unavailable'}},503);return;}
  res.setHeader('content-type','text/event-stream; charset=utf-8');res.setHeader('Cache-Control','no-store');res.flushHeaders();
  const first=body.locale.startsWith('zh')?'你好。':('QA reply '+index+'. '),second=body.locale.startsWith('zh')?'请说说你的一天。':'Please continue.';
  const send=(event,value)=>{if(!res.destroyed&&!res.writableEnded)res.write('event: '+event+'\ndata: '+JSON.stringify(value)+'\n\n');};
  const timers=[];const later=(fn,ms)=>timers.push(setTimeout(fn,ms));
  later(()=>send('delta',{reviewed:true,text:first}),120);
  later(()=>{if(mode==='error'){send('error',{code:'fixture_inference',message:'Fixture inference failed'});send('end',{ok:false});}else{send('delta',{reviewed:true,text:second});send('done',{reviewed:true,text:first+second,locale:body.locale,profile:body.profile});send('end',{ok:true});}turn.completed=Date.now();res.end();},mode==='slow'?6000:950);
  res.on('close',()=>{timers.forEach(clearTimeout);if(!turn.completed)turn.aborted=true;});return;
 }
 if(u==='/api/speech/status'){json(res,speechStatus());return;}
 if(u==='/api/speech/synthesize'){const body=await read(req);requests.tts.push({body,at:Date.now()});if(!config.tts){json(res,{detail:'Fixture Piper unavailable'},503);return;}res.setHeader('content-type','audio/wav');res.setHeader('X-Speech-Engine','piper');res.setHeader('X-Speech-Locale',body.locale);res.setHeader('X-Speech-Voice','QA '+body.locale);res.setHeader('X-Speech-Model','fixture-piper');res.end(voiceWav);return;}
 if(u==='/api/speech/transcribe'){
  const parts=[];for await(const part of req)parts.push(part);const bytes=Buffer.concat(parts),locale=new URL(req.url,'http://127.0.0.1').searchParams.get('locale');
  const valid=bytes.length>=44&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE'&&bytes.readUInt16LE(20)===1&&bytes.readUInt16LE(22)===1&&bytes.readUInt32LE(24)===16000&&bytes.readUInt16LE(34)===16;
  let sum=0,n=0;for(let i=44;i+1<bytes.length;i+=2){sum+=(bytes.readInt16LE(i)/32768)**2;n++;}
  requests.asr.push({valid,locale,seconds:n/16000,rms:Math.sqrt(sum/Math.max(1,n)),at:Date.now()});
  const transcript=config.transcript,confidence=config.confidence;await new Promise(r=>setTimeout(r,260));
  json(res,{transcript,confidence,words:transcript.split(/\s+/).map((text,i)=>({text,start:i*.1,end:(i+1)*.1,confidence})),engine:'vosk',locale:baseLocale[locale]??'en-US'});return;
 }
 if(u?.startsWith('/api/')){json(res,{},503);return;}
 next();
 });}}
 ]});await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--autoplay-policy=no-user-gesture-required','--mute-audio','--window-size=1440,1080','--remote-debugging-port=0','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__voice'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),210000);
 const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-voice-conversation-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
