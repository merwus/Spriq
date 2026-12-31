// Actual 4-language learner UI + synthetic microphone + mocked local speech service.
// No real microphone, voice models, user API, personal files or system speech output.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const actual={en:'en-US',de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN'};
const requested=['en-US','en-GB','de-DE','de-AT','fr-FR','fr-CA','es-ES','es-MX','zh-CN','zh-TW'];
const tts=Object.fromEntries(requested.map(locale=>[locale,{available:true,voice:'fixture-'+locale.slice(0,2),locale:actual[locale.slice(0,2)],engine:'piper',model:'fixture-model'}]));
const asr=Object.fromEntries(Object.keys(actual).map(id=>[id,{available:true,engine:'vosk',model:'fixture-'+id}]));
const synthCalls=[],transcribeCalls=[];
let recognizer={mode:'correct',target:'',base:'de'};
function fixtureWave(){
 const samples=6400,buf=Buffer.alloc(44+samples*2);
 buf.write('RIFF',0);buf.writeUInt32LE(buf.length-8,4);buf.write('WAVE',8);buf.write('fmt ',12);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(16000,24);buf.writeUInt32LE(32000,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(samples*2,40);
 return buf;
}
const wav=fixtureWave();

async function client(){
 const frame=document.querySelector('iframe'),d=()=>frame.contentDocument,w=()=>frame.contentWindow,text=()=>d()?.body?.innerText??'';
 const checks=[],sleep=ms=>new Promise(r=>setTimeout(r,ms)),stats=()=>fetch('/__world_speech_stats').then(r=>r.json());
 const node=id=>d()?.querySelector('[data-testid="'+id+'"]'),visible=e=>e&&e.getClientRects().length;
 const wait=async(f,label)=>{const end=Date.now()+18000;while(Date.now()<end){const v=await f();if(v)return v;await sleep(60);}throw Error('Timeout: '+label)};
 const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
 async function click(id,scope=d()){const e=await wait(()=>[...scope.querySelectorAll('[data-testid="'+id+'"]')].find(x=>visible(x)&&!x.disabled),id);e.click();await sleep(70);}
 async function btn(match,label){const e=await wait(()=>[...(d()?.querySelectorAll('button')??[])].find(x=>visible(x)&&!x.disabled&&(typeof match==='string'?x.textContent.trim()===match:match(x))),label??String(match));e.click();await sleep(70);}
 const control=(mode,target,base)=>fetch('/__world_speech_control',{method:'POST',body:JSON.stringify({mode,target,base})});
 let denied=false,silent=false,requests=0,cloudRecognitionCalls=0,nativeSpeechCalls=0;const tracks=[],contexts=[];
 function mockMic(){
   Object.defineProperty(w(),'SpeechRecognition',{configurable:true,value:function(){cloudRecognitionCalls++;throw Error('Cloud recognition forbidden in fixture')}});
   Object.defineProperty(w(),'webkitSpeechRecognition',{configurable:true,value:function(){cloudRecognitionCalls++;throw Error('Cloud recognition forbidden in fixture')}});
   if(w().speechSynthesis)Object.defineProperty(w().speechSynthesis,'speak',{configurable:true,value:()=>{nativeSpeechCalls++;throw Error('Fixture expects Piper')}});
   const devices=w().navigator.mediaDevices??{};
   if(!w().navigator.mediaDevices)Object.defineProperty(w().navigator,'mediaDevices',{configurable:true,value:devices});
   Object.defineProperty(devices,'getUserMedia',{configurable:true,value:async constraints=>{
     requests++;
     if(!constraints.audio||constraints.video)throw Error('Unexpected non-audio capture');
     if(denied)throw new (w().DOMException)('Fixture denied microphone','NotAllowedError');
     const context=new (w().AudioContext)(),dest=context.createMediaStreamDestination(),osc=context.createOscillator(),gain=context.createGain();
     contexts.push(context);osc.frequency.value=240;gain.gain.value=silent?0:.18;osc.connect(gain);gain.connect(dest);osc.start();await context.resume();
     const track=dest.stream.getAudioTracks()[0];tracks.push(track);
     const originalStop=track.stop.bind(track);let stopped=false;
     Object.defineProperty(track,'stop',{configurable:true,value:()=>{if(stopped)return;stopped=true;originalStop();try{osc.stop()}catch{}void context.close().catch(()=>{});}});
     return dest.stream;
   }});
 }
 function noNext(){return ![...d().querySelectorAll('button')].some(b=>visible(b)&&!b.disabled&&b.textContent.trim()==='Далее')}
 async function attempt(mode,target,id,layout=false){
   silent=mode==='local-silence';
   await control(mode,target,id);
   const before=await stats();
   await click('pronunciation-record');
   await wait(()=>node('pronunciation-stop'),id+' recording');
   check(node('world-model-normal').disabled&&node('world-model-slow').disabled,id+' '+mode+' model controls unavailable during mic');
   if(layout)await width(id+' recording');
   await sleep(850);
   await click('pronunciation-stop');
   const outcome=mode==='correct'?'matched':mode==='wrong'?'different':mode==='low'?'uncertain':'no-speech';
   await wait(()=>node('pronunciation-result')?.dataset.outcome===outcome,id+' '+outcome);
   check(tracks.at(-1)?.readyState==='ended',id+' '+mode+' releases synthetic mic track');
   const after=await stats();
   check(mode==='local-silence'?after.transcribe.length===before.transcribe.length:after.transcribe.length===before.transcribe.length+1,id+' '+mode+' only expected WAV upload');
   if(mode!=='correct'){
     check(noNext(),id+' '+outcome+' does not solve speaking exercise');
     await click('pronunciation-retry');
   }else check(text().includes('Слова совпали'),id+' exact transcript confirms words, not phonetics');
   silent=false;
 }
 async function width(label){
   for(const size of [320,390,1280]){
     frame.style.width=size+'px';await sleep(100);
     const max=d().documentElement.clientWidth;
     const overflowing=[...d().querySelectorAll('.language-workspace *')].filter(e=>visible(e)&&e.getBoundingClientRect().right>max+1).slice(0,8).map(e=>[e.tagName,e.className,Math.round(e.getBoundingClientRect().right),String(e.textContent).slice(0,35)]);
     check(d().documentElement.scrollWidth<=max+1,label+' '+size+'px no page overflow '+(d().documentElement.scrollWidth>max+1?JSON.stringify(overflowing):''));
     const modal=node('world-pronunciation-modal');
     if(modal)check(modal.scrollWidth<=modal.clientWidth+1,label+' '+size+'px modal content stays within panel');
   }
   frame.style.width='390px';await sleep(80);
 }
 try{
   const packs=[];
   for(const [id,moduleName,exportName,locale] of [
     ['de','german','GERMAN_PACK','de-AT'],['fr','french','FRENCH_PACK','fr-CA'],['es','spanish','SPANISH_PACK','es-MX'],['zh','chinese','CHINESE_PACK','zh-TW']
   ]){
     const pack=(await import('/src/data/languages/'+moduleName+'Pack.ts'))[exportName];
     packs.push({id,pack,locale});const legacy=pack.units[0].lessons[0];
     localStorage.setItem('spriq_lang_prog_'+id+'_v1',JSON.stringify({accentCode:locale,completedLessons:{[legacy.id]:84},unlockedUnitIndex:1}));
   }
   frame.src='/#/learning';await btn(b=>b.dataset.track==='languages','Language category');
   await wait(()=>d().querySelector('.lang-catalog-card'),'hub');mockMic();
   for(const {id,pack,locale} of packs){
     const canonical=({de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN'})[id];
     const prog=()=>JSON.parse(localStorage.getItem('spriq_lang_prog_'+id+'_v1'));
     await btn(b=>b.classList.contains('lang-catalog-card')&&b.textContent.includes(pack.meta.name),id+' open');
     await wait(()=>d().querySelector('.lang-course'),id+' route');
     await btn('Параметры');
     check([...d().querySelectorAll('a')].some(a=>a.getAttribute('href')==='/speech-credits.html'&&a.target==='_blank'&&a.rel.includes('noopener')),id+' voice license link in settings');
     check(prog().accentCode===locale,id+' selected accent persists');
     await btn('Параметры');
     const lesson=pack.units[0].lessons.find(x=>x.id.endsWith('_respond'));
     const [order,choice,speak]=lesson.exercises;
     await btn(b=>b.classList.contains('lang-lesson-card')&&b.textContent.includes(lesson.title),id+' speaking lesson');
     for(const tok of order.tokens)await btn(b=>b.classList.contains('btn-secondary')&&b.textContent.trim()===tok,id+' order '+tok);
     await btn('Проверить');await wait(()=>text().includes('Верно!'),id+' order correct');await btn('Далее');
     await btn(choice.options[choice.correctIndex]);await btn('Проверить');await wait(()=>text().includes('Верно!'),id+' choice correct');await btn('Далее');
     await wait(()=>node('world-model-normal'),id+' speaking controls');
     check(text().includes(id==='zh'?'не оценивает четыре тона':'Это не оценка акцента'),id+' text/phonetics distinction');
     const micAtStart=requests;
     await width(id+' speaking');
     let before=await stats();await click('world-model-normal');
     await wait(async()=>{const s=await stats();return s.synth.length>before.synth.length&&s.synth.at(-1).locale===locale&&s.synth.at(-1).rate===1;},id+' normal model request');
     await wait(()=>[...d().querySelectorAll('[data-testid=world-voice-status]')].some(e=>e.textContent.includes('Piper')&&e.textContent.includes(canonical)&&e.textContent.includes(locale)),id+' actual fallback voice');
     check(requests===micAtStart,id+' audio playback never requests microphone');
     before=await stats();await click('world-model-slow');
     await wait(async()=>{const s=await stats();return s.synth.length>before.synth.length&&Math.abs(s.synth.at(-1).rate-.72)<.01;},id+' slow playback request');
     await wait(()=>node('pronunciation-record')&&!node('pronunciation-record').disabled,id+' mic unlocked after model');
     denied=true;before=await stats();await click('pronunciation-record');
     await wait(()=>text().includes('Доступ к микрофону не предоставлен'),id+' denied');
     check((await stats()).transcribe.length===before.transcribe.length&&noNext(),id+' denied permission no WAV upload and no solved state');
     denied=false;
     await attempt('wrong',speak.phrase,id,id==='de');
     await attempt('low',speak.phrase,id);
     if(id==='de')await attempt('local-silence',speak.phrase,id);
     await attempt('silence',speak.phrase,id);
     await attempt('correct',speak.phrase,id);
     check(node('pronunciation-result').textContent.includes(canonical)&&node('pronunciation-result').textContent.includes(locale),id+' ASR result shows actual and requested locale');
     await width(id+' recognition result');
     await btn('Далее');await wait(()=>text().includes('Урок завершён'),id+' finish');
     check(text().includes('Совпали распознанные слова: 1')&&text().includes('Текстовая альтернатива: 0'),id+' summary separately reports speech and text');
     check(prog().completedLessons[lesson.id]===100&&prog().completedLessons[pack.units[0].lessons[0].id]===84,id+' correct attempt and legacy progress preserved');
     await btn('К курсу');
     if(id==='de'){
       await btn(b=>b.classList.contains('lang-lesson-card')&&b.textContent.includes(lesson.title),'repeat lesson to check skip');
       for(const tok of order.tokens)await btn(b=>b.classList.contains('btn-secondary')&&b.textContent.trim()===tok,'repeat '+tok);
       await btn('Проверить');await btn('Далее');await btn(choice.options[choice.correctIndex]);await btn('Проверить');await btn('Далее');
       const noCapture=requests;await click('pronunciation-skip');
       await wait(()=>text().includes('Пропущено без зачёта'),'explicit skipped feedback');await btn('Далее');
       await wait(()=>text().includes('Урок завершён'),'skip lesson summary');
       check(requests===noCapture&&text().includes('Пропущено: 1')&&text().includes('Совпали распознанные слова: 0')&&text().includes('Точность: 67%'),'Explicit skip never counts as a matched speaking answer');
       check(prog().completedLessons[lesson.id]===100,'Repeating with skipped speech keeps previous best score');
       await btn('К курсу');
     }
     const localBefore=JSON.stringify(prog());
     // Vocabulary list and flashcard each expose an independent no-XP pronunciation panel.
     await btn(b=>b.classList.contains('segmented-btn')&&b.textContent.startsWith('Словарь'),id+' vocabulary');
     await wait(()=>d().querySelector('.lang-word-card'),id+' words');
     const micBefore=requests;await click('world-pronunciation-open',d().querySelector('.lang-word-card'));
     await wait(()=>node('world-pronunciation-modal'),id+' vocab modal');
     check(requests===micBefore,id+' opening trainer does not start recording');
     await width(id+' vocabulary pronunciation modal');
     await btn(b=>b.getAttribute('aria-label')==='Закрыть тренажёр произношения',id+' close vocab modal');
     await btn('Карточки SM-2');await wait(()=>d().querySelector('.lang-vocab-face'),id+' flashcard');
     await click('world-pronunciation-open',d().querySelector('.lang-vocab-face'));await wait(()=>node('world-pronunciation-modal'),id+' flashcard modal');
     await btn(b=>b.getAttribute('aria-label')==='Закрыть тренажёр произношения',id+' close cards modal');
     await btn('Практика');await btn(b=>b.textContent.trim().startsWith('Диалоги ('),id+' dialogues');
     await wait(()=>d().querySelector('.lang-dialogue-turn'),id+' line');await click('world-pronunciation-open',d().querySelector('.lang-dialogue-turn'));
     await wait(()=>node('world-pronunciation-modal'),id+' dialogue modal');
     await control('correct','unused',id);before=await stats();await click('pronunciation-record');await wait(()=>node('pronunciation-stop'),id+' dialogue mic');
     await btn(b=>b.getAttribute('aria-label')==='Закрыть тренажёр произношения',id+' cancel recording on modal close');
     await wait(()=>tracks.at(-1)?.readyState==='ended',id+' modal close releases mic');
     check((await stats()).transcribe.length===before.transcribe.length,id+' closing modal does not upload recording');
     check(JSON.stringify(prog())===localBefore,id+' extra vocabulary/dialogue practice does not mutate course progress');
     await btn('Все языки');
   }
   check(cloudRecognitionCalls===0&&nativeSpeechCalls===0,'All four languages use mounted neural playback and own local ASR, no browser recognition or native fallback attempted');
   check(tracks.every(t=>t.readyState==='ended'),'All synthetic audio tracks released');
   await fetch('/__world_speech_result',{method:'POST',body:JSON.stringify({ok:true,checks})});
 }catch(e){await fetch('/__world_speech_result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(e),screen:text().slice(0,2400)})});}
 finally{for(const t of tracks)t.stop();for(const ctx of contexts)if(ctx.state!=='closed')void ctx.close().catch(()=>{});}
}
const html='<!doctype html><meta charset="utf-8"><title>SPRIQ world speech fixture</title><iframe style="width:390px;height:780px;border:0"></iframe><script type="module">('+client.toString()+')()</script>';
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-world-speech-'));
const read=async req=>{const parts=[];for await(const chunk of req)parts.push(chunk);return Buffer.concat(parts)};
let edge,server,timeout,finish;const outcome=new Promise(r=>finish=r);
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'world-speech-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://fixture.invalid');const json=(value,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(value));};
   if(u.pathname==='/__world_speech'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
   if(u.pathname==='/__world_speech_result'){const data=JSON.parse((await read(req)).toString());json({ok:true});finish(data);return;}
   if(u.pathname==='/__world_speech_stats'){json({synth:synthCalls,transcribe:transcribeCalls});return;}
   if(u.pathname==='/__world_speech_control'){recognizer=JSON.parse((await read(req)).toString());json({ok:true});return;}
   if(u.pathname==='/api/speech/status'){json({tts,asr,maxRecordingSeconds:15,maxTextChars:500});return;}
   if(u.pathname==='/api/speech/synthesize'&&req.method==='POST'){
     const data=JSON.parse((await read(req)).toString());synthCalls.push(data);
     const voice=tts[data.locale];if(!voice){json({detail:{code:'unsupported_locale',message:'Unsupported fixture voice'}},422);return;}
     res.setHeader('content-type','audio/wav');res.setHeader('X-Speech-Locale',voice.locale);res.setHeader('X-Speech-Voice',voice.voice);res.setHeader('X-Speech-Engine','piper');res.setHeader('X-Speech-Model','fixture-model');res.end(wav);return;
   }
   if(u.pathname==='/api/speech/transcribe'&&req.method==='POST'){
     const bytes=await read(req),base=u.searchParams.get('locale');
     const isWav=req.headers['content-type']==='audio/wav'&&bytes.length>44&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE'&&bytes.readUInt16LE(22)===1&&bytes.readUInt32LE(24)===16000&&bytes.readUInt16LE(34)===16;
     if(!isWav||base!==recognizer.base){json({detail:{code:'invalid_wav',message:'Expected 16kHz mono PCM16 WAV and correct language'}},422);return;}
     transcribeCalls.push({base,mode:recognizer.mode,bytes:bytes.length});
     const wrong={de:'Gute Nacht',fr:'La gare est fermée',es:'No entiendo',zh:'我 不 知 道'}[base];
     let transcript=recognizer.mode==='silence'||recognizer.mode==='local-silence'?'':recognizer.mode==='wrong'?wrong:recognizer.target;
     if(base==='zh'&&recognizer.mode==='correct')transcript=Array.from(transcript).join(' ');
     const confidence=transcript?recognizer.mode==='low'?.3:.96:null;
     const units=transcript.match(/[\p{L}\p{M}\p{N}]+/gu)??[];
     const words=units.map((text,i)=>({text,start:i*.1,end:(i+1)*.1,confidence}));
     json({transcript,confidence,words,engine:'vosk',locale:actual[base]});return;
   }
   if(u.pathname.startsWith('/api/')){json({authenticated:false});return;}next();
 });}}]});
 await server.listen(0);edge=spawn(browser,['--headless','--disable-gpu','--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__world_speech'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>finish({ok:false,error:String(e)}));
 timeout=setTimeout(()=>finish({ok:false,error:'Browser timeout',checks:[],synthCalls:synthCalls.length,transcribeCalls:transcribeCalls.length}),200000);
 const result=await outcome;console.log(JSON.stringify({ok:result.ok,count:result.checks?.length??0,recent:result.checks?.slice(-12),error:result.error,screen:result.screen,synthCalls:synthCalls.length,transcribeCalls:transcribeCalls.length},null,2));assert.equal(result.ok,true);
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-world-speech-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
