/** Real Edge/WebAudio capture, synthetic WAV source, fixture speech API. Never accesses a physical microphone. */
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { encodePcm16Wav } from '../src/services/pronunciationRecorder.ts';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture=path.join(root,'__pronunciation_fixture.js').replaceAll('\\','/');
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const samples=Float32Array.from({length:48000*3},(_,i)=>.12*Math.sin(2*Math.PI*320*i/48000)*(.65+.35*Math.sin(2*Math.PI*7*i/48000)));
const signalWav=Buffer.from(encodePcm16Wav(samples,48000));
const actualLocales={en:'en-US',de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN'};
let reports=[],mode='correct',resolve;
const result=new Promise(r=>resolve=r);
const fixtureJs=`
import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';
import {PronunciationPractice} from './src/components/languages/PronunciationPractice.tsx';
import './src/index.css';
const root=createRoot(document.getElementById('root'));
window.events=[];window.streams=[];window.micCalls=0;window.micMode='normal';window.activeUrls=new Set();window.modelCalls=[];window.captureFrames=0;window.captureRate=48000;
if(typeof AudioWorkletNode!=='undefined'){const Original=AudioWorkletNode;window.AudioWorkletNode=class extends Original{constructor(ctx,name,options){super(ctx,name,options);if(name==='spriq-pronunciation-capture'){window.captureRate=ctx.sampleRate;this.port.addEventListener('message',ev=>{window.captureFrames+=ev.data.length??0;});this.port.start();}}};}
const originalScript=AudioContext.prototype.createScriptProcessor;AudioContext.prototype.createScriptProcessor=function(...args){const node=originalScript.apply(this,args);window.captureRate=this.sampleRate;node.addEventListener('audioprocess',event=>{window.captureFrames+=event.inputBuffer.length});return node;};
const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
URL.createObjectURL=b=>{const url=create(b);window.activeUrls.add(url);return url;};
URL.revokeObjectURL=url=>{window.activeUrls.delete(url);return revoke(url);};
const synth=async silent=>{
 const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination();
 const buffer=await ctx.decodeAudioData(await (await fetch('/__fake-wav')).arrayBuffer());
 const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;source.loop=true;gain.gain.value=silent?0:1;source.connect(gain);gain.connect(dest);
 const [track]=dest.stream.getAudioTracks(),stop=track.stop.bind(track);
 track.stop=()=>{stop();try{source.stop();}catch{}void ctx.close().catch(()=>{});};
 source.start();await ctx.resume();
 window.streams.push(dest.stream);return dest.stream;
};
// Never call native getUserMedia. The capture is entirely a synthetic local WAV.
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
 window.micCalls++;window.captureFrames=0;
 const current=window.micMode;
 if(current==='denied')throw new DOMException('Denied','NotAllowedError');
 if(current==='pending')await new Promise(r=>window.releasePending=r);
 return synth(current==='silent');
}});
window.mount=(target='Good morning',locale='en-GB',playing=false)=>flushSync(()=>root.render(React.createElement(PronunciationPractice,{target,locale,modelPlaying:playing,onResult:r=>window.events.push(r),onBusyChange:b=>window.events.push({busy:b}),onPlayModel:rate=>window.modelCalls.push(rate),onStopModel:()=>window.modelCalls.push('stop')})));
window.unmount=()=>flushSync(()=>root.render(null));window.mount();
`;
const outer=`<!doctype html><meta charset="utf-8"><iframe id="site" src="/__pron_iframe" style="border:0;width:320px;height:800px"></iframe><script type=module>
const iframe=document.getElementById('site'),w=()=>iframe.contentWindow,d=()=>iframe.contentDocument,sleep=ms=>new Promise(r=>setTimeout(r,ms));
const text=()=>d().body.innerText,checks=[];
async function wait(f,l,timeout=14000){const end=Date.now()+timeout;while(Date.now()<end){let v;try{v=f()}catch{}if(v)return v;await sleep(35)}throw Error('Timeout: '+l)}
const el=id=>d().querySelector('[data-testid='+id+']');
function check(c,l){if(!c)throw Error(l);checks.push(l)}
async function click(id){const b=await wait(()=>el(id)&&!el(id).disabled&&el(id),id);b.click();await sleep(55)}
async function button(label){const b=await wait(()=>[...d().querySelectorAll('button')].find(x=>x.textContent.trim()===label&&!x.disabled),label);b.click();await sleep(55)}
async function scenario(value){await fetch('/__mode?value='+value)}
async function stats(){return(await(await fetch('/__stats')).json())}
const stopped=()=>w().streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'));
const latest=()=>w().events.filter(e=>e.outcome).at(-1);
async function pcmReady(){await wait(()=>w().captureFrames>=w().captureRate*.5,'captured PCM',6500)}
async function record(){await click('pronunciation-record');await wait(()=>el('pronunciation-stop'),'mic recording');await pcmReady();await click('pronunciation-stop')}
async function outcome(value){await wait(()=>el('pronunciation-result')?.dataset.outcome===value,'result '+value);check(latest()?.outcome===value,'outcome callback '+value);check(stopped(),'microphone tracks released '+value)}
async function retry(){await click('pronunciation-retry');check(w().activeUrls.size===0,'recording object URL revoked');}
try{
 await wait(()=>typeof w().mount==='function'&&el('pronunciation-record')&&!el('pronunciation-record').disabled,'fixture ready');
 localStorage.setItem('pron-test-sentinel','unchanged');
 const storageBefore=JSON.stringify({...localStorage});
 check(w().micCalls===0&&(await stats()).length===0,'no automatic mic or audio upload');
 check(text().includes('только по вашему действию')&&text().includes('сервере SPRIQ'),'explicit consent and server disclosure');
 await button('Образец');await button('Медленно');check(w().modelCalls.includes(1)&&w().modelCalls.includes(.72),'normal and slow model actions');
 await scenario('correct');await click('pronunciation-record');await wait(()=>el('pronunciation-stop'),'recording visible');
 check([...d().querySelectorAll('button')].filter(b=>['Образец','Медленно'].includes(b.textContent.trim())).every(b=>b.disabled),'model controls disabled during recording');
 await pcmReady();await click('pronunciation-stop');await outcome('matched');
 let requests=await stats();
 check(requests.length===1&&requests[0].valid&&requests[0].seconds>=.3&&requests[0].seconds<=4.01&&requests[0].rms>.002,'server received real 16k PCM16 mono WAV');
 check(text().includes('не оценка произношения')&&text().includes('en-US')&&text().includes('en-GB'),'actual ASR locale and confidence not phonetic score');
 check(w().activeUrls.size===1,'local playback URL exists only for current take');
 await click('pronunciation-replay');await wait(()=>text().includes('Остановить прослушивание'),'play own take');
 check((await stats()).length===1,'replay never uploads');
 await retry();
 await scenario('wrong');await record();await outcome('different');
 check(text().includes('morning')&&text().includes('evening'),'missing and extra words visible');
 await retry();await scenario('low');await record();await outcome('uncertain');
 check(text().includes('не засчитывается'),'low confidence cannot pass exact transcript');
 await retry();await scenario('server-empty');await record();await outcome('no-speech');await retry();
 const beforeSilence=(await stats()).length;w().micMode='silent';await record();await outcome('no-speech');
 check((await stats()).length===beforeSilence,'digital silence stays local');await retry();
 w().micMode='denied';await click('pronunciation-record');await wait(()=>text().includes('Доступ к микрофону не предоставлен'),'permission denied');
 check((await stats()).length===beforeSilence,'denial never uploads');
 w().micMode='pending';await click('pronunciation-record');await wait(()=>typeof w().releasePending==='function','permission pending');
 const countBeforeLate=w().streams.length;await click('pronunciation-cancel');w().releasePending();
 await wait(()=>w().streams.length===countBeforeLate+1&&stopped(),'late permission stream released');await sleep(100);
 check(!el('pronunciation-stop')&&w().events.at(-1)?.busy===false,'cancelling permission cannot restart recording');
 w().micMode='silent';await click('pronunciation-record');await wait(()=>el('pronunciation-stop'),'immediate take');await click('pronunciation-stop');await wait(()=>['uncertain','no-speech'].includes(el('pronunciation-result')?.dataset.outcome),'immediate empty take');
 check((await stats()).length===beforeSilence&&stopped(),'immediate empty take never uploads');await retry();
 w().micMode='normal';await click('pronunciation-record');await wait(()=>el('pronunciation-stop'),'record to cancel');
 await click('pronunciation-cancel');check(stopped()&&w().activeUrls.size===0&&(await stats()).length===beforeSilence,'cancel releases mic and never uploads');
 await click('pronunciation-record');await wait(()=>el('pronunciation-stop'),'record to hide by locale');
 w().mount('你好，世界','zh-TW');await wait(()=>stopped()&&el('pronunciation-record')&&!el('pronunciation-record').disabled,'locale changed');
 check(stopped()&&(await stats()).length===beforeSilence,'target and locale change cancels old take');
 await scenario('chinese');await record();await outcome('matched');
 check(text().includes('zh-CN')&&text().includes('zh-TW'),'Chinese spacing match and actual base locale');
 await retry();await scenario('slow');await record();await wait(()=>text().includes('Проверяем запись'),'request pending');
 const callbacks=w().events.filter(e=>e.outcome).length;
 await click('pronunciation-cancel');await sleep(1250);
 check(w().events.filter(e=>e.outcome).length===callbacks&&w().activeUrls.size===0&&stopped(),'cancellation aborts recognition and drops stale result');
 await scenario('chinese');await click('pronunciation-record');await wait(()=>el('pronunciation-stop'),'record to limit');
 const previous=(await stats()).length;await wait(()=>text().includes('Достигнут предел записи'),'record limit',8000);
 check(stopped()&&(await stats()).length===previous,'auto time limit stops mic without automatic upload');
 await button('Проверить запись');await outcome('matched');
 requests=await stats();check(requests.at(-1).valid&&requests.at(-1).seconds<=4.01,'bounded PCM after time limit');await retry();
 await click('pronunciation-record');await wait(()=>el('pronunciation-stop'),'record to playback interruption');
 w().mount('你好，世界','zh-TW',true);await wait(()=>stopped()&&text().includes('началось воспроизведение'),'external playback cancellation');
 w().mount('你好，世界','zh-TW',false);
 await click('pronunciation-skip');await outcome('skipped');check(w().activeUrls.size===0,'skip separate and no media retained');
 w().mount('bonjour','fr-CA');await wait(()=>text().includes('пока не установлена'),'unsupported ASR model');
 check(el('pronunciation-record').disabled,'unavailable language model cannot invoke mic');
 check(JSON.stringify({...localStorage})===storageBefore,'recordings and responses not persisted');
 check(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,'320px no horizontal overflow');
 const buttons=[...d().querySelectorAll('.pronunciation-practice button')].filter(b=>b.getClientRects().length);
 check(buttons.every(b=>b.getBoundingClientRect().height>=43),'mobile controls >=44px');
 w().mount();await wait(()=>el('pronunciation-record')&&!el('pronunciation-record').disabled,'final mic');
 await click('pronunciation-record');await wait(()=>el('pronunciation-stop'),'unmount during recording');w().unmount();
 await wait(()=>stopped()&&w().activeUrls.size===0,'unmount cleanup');
 check(w().events.at(-1)?.busy===false,'unmount resets busy');
 w().mount();await wait(()=>el('pronunciation-record')&&!el('pronunciation-record').disabled,'mount for pending unmount');
 w().micMode='pending';w().releasePending=undefined;const beforeUnmount=w().streams.length;await click('pronunciation-record');await wait(()=>typeof w().releasePending==='function','permission pending before unmount');w().unmount();w().releasePending();await wait(()=>w().streams.length===beforeUnmount+1&&stopped(),'pending unmount releases late device');check(stopped(),'pending unmount leaves no active mic');
 await fetch('/__res',{method:'POST',body:JSON.stringify({ok:true,checks:checks.length,requests:(await stats()).length})});
}catch(e){await fetch('/__res',{method:'POST',body:JSON.stringify({ok:false,checks:checks.length,last:checks.at(-1),error:String(e),text:text().slice(0,1000),stats:await stats()})})}
</script>`;
let edge,server,timer;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-pronunciation-'));
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
 name:'pronunciation-fixture',resolveId(id){if(id==='/__pronunciation_fixture.js')return fixture;},load(id){if(id===fixture)return fixtureJs;},configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=new URL(req.url,'http://127.0.0.1');const json=x=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(x));};
 if(u.pathname==='/__test'){res.setHeader('content-type','text/html; charset=utf-8');res.end(outer);return;}
 if(u.pathname==='/__pron_iframe'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><div id=root style="padding:8px"></div><script type=module src="/__pronunciation_fixture.js"></script>');return;}
 if(u.pathname==='/__fake-wav'){res.setHeader('content-type','audio/wav');res.end(signalWav);return;}
 if(u.pathname==='/__mode'){mode=u.searchParams.get('value');json({ok:true});return;}
 if(u.pathname==='/__stats'){json(reports);return;}
 if(u.pathname==='/__res'){let raw='';for await(const chunk of req)raw+=chunk;json({ok:true});resolve(JSON.parse(raw));return;}
 if(u.pathname==='/api/speech/status'){const asr=Object.fromEntries(Object.keys(actualLocales).map(l=>[l,{available:l!=='fr',engine:'vosk',model:l+'-fixture'}]));json({tts:{},asr,maxRecordingSeconds:4,maxTextChars:500});return;}
 if(u.pathname==='/api/speech/transcribe'){
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const raw=Buffer.concat(chunks);let seconds=0,rms=0,valid=false;
  if(raw.length>=44){seconds=(raw.length-44)/32000;let energy=0;for(let i=44;i+1<raw.length;i+=2){const n=raw.readInt16LE(i)/32768;energy+=n*n;}rms=Math.sqrt(energy/Math.max(1,(raw.length-44)/2));
   valid=raw.toString('ascii',0,4)==='RIFF'&&raw.toString('ascii',8,12)==='WAVE'&&raw.readUInt16LE(20)===1&&raw.readUInt16LE(22)===1&&raw.readUInt32LE(24)===16000&&raw.readUInt16LE(34)===16&&raw.readUInt32LE(40)===raw.length-44&&req.headers['content-type']==='audio/wav'&&seconds>=.3&&seconds<=4.01;
  }
  const locale=u.searchParams.get('locale');reports.push({mode,locale,seconds,rms,valid});const current=mode;
  if(current==='slow')await new Promise(r=>setTimeout(r,1000));
  const transcript=current==='wrong'?'good evening':current==='server-empty'?'':current==='chinese'||locale==='zh'?'你 好 世 界':'Good morning';
  const confidence=current==='low' ? .4 : transcript ? .94 : null;
  if(!res.destroyed)json({transcript,confidence,words:transcript.split(/\s+/).filter(Boolean).map((text,i)=>({text,start:i*.1,end:i*.1+.1,confidence})),engine:'vosk',locale:actualLocales[locale]});return;
 }
 next();
 });}
 }]});await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--autoplay-policy=no-user-gesture-required','--mute-audio','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__test'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),120000);
 const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-pronunciation-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
