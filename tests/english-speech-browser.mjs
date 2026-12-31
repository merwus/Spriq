// Actual Edge, isolated origin and profile; synthetic MediaStream replaces real microphone.
// The backend fixture returns a non-musical tone WAV and controlled Vosk-like transcripts.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const synthesizes=[], transcriptions=[];
let mode={kind:'matched',target:''},ttsFail=false;
function toneWav(){
 const rate=16000,samples=rate/4,b=Buffer.alloc(44+samples*2);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVE',8);b.write('fmt ',12);
 b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
 b.write('data',36);b.writeUInt32LE(samples*2,40);
 for(let i=0;i<samples;i++)b.writeInt16LE(Math.round(1000*Math.sin(i*2*Math.PI*180/rate)),44+i*2);
 return b;
}
const sample=toneWav();
const micFixture=`
 window.__englishSpeechFixture={active:0,opened:0,closed:0,native:0,nativeVoice:true};
 const f=window.__englishSpeechFixture;
 // This replaces the browser microphone before the application loads. No
 // actual getUserMedia call is forwarded to the browser or physical device.
 Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async function(){
   f.opened++;f.active++;
   const ctx=new AudioContext(),osc=ctx.createOscillator(),gain=ctx.createGain(),dest=ctx.createMediaStreamDestination();
   osc.frequency.value=170;gain.gain.value=.085;osc.connect(gain);gain.connect(dest);
   osc.start();await ctx.resume();
   for(const track of dest.stream.getTracks()){
     const original=track.stop.bind(track);let done=false;
     Object.defineProperty(track,'stop',{value:()=>{if(done)return;done=true;original();f.active--;f.closed++;try{osc.stop();}catch{}void ctx.close();}});
   }
   return dest.stream;
 }});
 let nativeTimer;
 const nativeVoice={name:'Local fixture',lang:'en-GB',localService:true,default:true,voiceURI:'local-fixture'};
 Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class {constructor(text){this.text=text;} }});
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
   getVoices:()=>f.nativeVoice?[nativeVoice]:[],
   addEventListener(){},removeEventListener(){},
   speak(utterance){f.native++;utterance.onstart?.({});nativeTimer=setTimeout(()=>utterance.onend?.({}),160);},
   cancel(){clearTimeout(nativeTimer);}
 }});
`;
const html=`<!doctype html><meta charset="utf-8"><title>SPRIQ English voice fixture</title><style>body{margin:0}iframe{width:390px;height:780px;border:0}</style><iframe></iframe><script type="module">
const frame=document.querySelector('iframe'), doc=()=>frame.contentDocument, t=()=>doc()?.body?.innerText??'';
const checks=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=16000){const limit=Date.now()+ms;while(Date.now()<limit){const v=f();if(v)return v;await sleep(60);}throw Error('Timeout: '+label);}
const btn=async(match,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>!el.disabled&&el.getClientRects().length&&match(el)),label);b.click();await sleep(100);return b;};
const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
const post=v=>fetch('/__speech_result',{method:'POST',body:JSON.stringify(v)});
const mode=async(kind,target='')=>fetch('/__speech_control',{method:'POST',body:JSON.stringify({kind,target})});
const status=()=>doc().querySelector('[data-testid="english-speech-status"]');
const fixture=()=>frame.contentWindow.__englishSpeechFixture;
const progress=()=>JSON.parse(localStorage.getItem('spriq_english_progress_v1'));
const stats=async()=>await (await fetch('/__speech_stats')).json();
const widget=()=>doc().querySelector('.pronunciation-practice');
const result=()=>doc().querySelector('[data-testid="pronunciation-result"]');
const target=()=>widget()?.querySelector('.pron-target')?.textContent?.trim()??'';
const testid=id=>b=>b.dataset.testid===id;
async function recognize(kind){
 await mode(kind,target());await btn(testid('pronunciation-record'),'Record '+kind);
 await wait(()=>fixture().active===1&&doc().querySelector('[data-testid="pronunciation-stop"]'),'Record active');
 await sleep(740);await btn(testid('pronunciation-stop'),'Stop and check');
 await wait(()=>fixture().active===0,'Track stopped');
 if(kind==='matched')await wait(()=>result()?.dataset.outcome==='matched'||t().includes('Слова совпали с образцом'),'Matched');
 else await wait(()=>result()?.dataset.outcome===kind,'Outcome '+kind);
}
async function resize(width,where) {
 frame.style.width=width+'px';await sleep(250);
 const d=doc(),client=d.documentElement.clientWidth;
 const wide=[...d.querySelectorAll('body *')].filter(el=>el.getClientRects().length&&el.getBoundingClientRect().right>client+1).map(el=>[String(el.className),Math.round(el.getBoundingClientRect().right),String(el.textContent).slice(0,40)]).slice(0,10);
 if(d.documentElement.scrollWidth>client+1)throw Error('Horizontal overflow '+where+' '+width+': '+JSON.stringify(wide));
 checks.push(where+' fits '+width+'px');
}
try{
 const legacy={a0_l1:90,a0_l2:100,a0_l3:85,a0_l4:95};
 localStorage.setItem('spriq_english_progress_v1',JSON.stringify({completedLessons:legacy,unlockedUnitIndex:0,accent:'en-GB'}));
 frame.src='/#/learning';
 await btn(b=>b.dataset.track==='languages'||b.classList.contains('card-interactive')&&b.textContent.includes('Английский, немецкий'),'Language category');
 await btn(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Английский'),'English');
 await btn(b=>b.textContent.includes('Живое произношение: знакомство'),'First speech lesson');
 await wait(()=>widget()&&target().includes('Hello, nice to meet you'),'Speech task');
 check(fixture().opened===0,'Entering exercise never activates microphone');
 for(const w of [320,390,1280,390])await resize(w,'Speaking exercise');
 await btn(b=>widget().contains(b)&&b.textContent.trim()==='Медленно','Piper slow model');
 await wait(()=>status()?.dataset.source==='piper'&&status()?.dataset.phase==='ended','Piper ended');
 check(status().dataset.locale==='en-US'&&status().textContent.includes('en-GB'),'Actual Piper locale is distinct from requested UK accent');
 check((await stats()).synthesizes.some(x=>x.text.includes('Hello')&&Math.abs(x.rate-.72)<.01),'Slow playback reaches neural endpoint with requested rate');
 check(fixture().opened===0,'Playing model does not access microphone');
 await recognize('different');
 check((progress().skillXp?.speaking??0)===0&&!t().includes('Слова совпали с образцом'),'Wrong recognized text does not solve or award speaking XP');
 await btn(testid('pronunciation-retry'),'Retry wrong');
 await recognize('uncertain');
 check((progress().skillXp?.speaking??0)===0,'Low confidence matching text does not award speaking XP');
 await btn(testid('pronunciation-retry'),'Retry uncertain');
 await recognize('matched');
 check(progress().skillXp.speaking===4&&t().includes('не оценка акцента')&&t().includes('уверенность распознавания'),'Reliable transcript match alone receives four speaking XP and honest feedback');
 await btn(b=>b.textContent.trim()==='Далее','Next speaking prompt');
 await wait(()=>target().includes('Where are you from'),'Next prompt gated by successful result');
 const beforeCancel=(await stats()).transcriptions.length;
 await btn(testid('pronunciation-record'),'Record for cancellation');
 await wait(()=>fixture().active===1,'Synthetic recording active');
 // No audio button may start model playback while recording.
 const disabledModels=[...widget().querySelectorAll('button')].filter(b=>b.textContent.trim()==='Образец'||b.textContent.trim()==='Медленно');
 check(disabledModels.every(b=>b.disabled),'Model playback disabled during recording');
 await btn(testid('pronunciation-cancel'),'Cancel mic');
 await wait(()=>fixture().active===0,'Cancelled track released');
 check((await stats()).transcriptions.length===beforeCancel,'Cancelling capture never submits audio');
 await mode('delayed',target());
 await btn(testid('pronunciation-record'),'Record for delayed server result');
 await wait(()=>fixture().active===1,'Recording before delayed response');await sleep(740);
 await btn(testid('pronunciation-stop'),'Submit delayed recognition');
 await wait(()=>t().includes('Проверяем запись на сервере SPRIQ'),'Delayed recognition pending');
 await btn(testid('pronunciation-cancel'),'Cancel pending recognition');await sleep(1300);
 check(progress().skillXp.speaking===4&&!t().includes('Слова совпали с образцом'),'Cancelling pending response cannot grant a stale success');
 await btn(testid('pronunciation-skip'),'Manual skip');
 check(t().includes('Проверка речи пропущена')&&progress().skillXp.speaking===4,'Manual skip visibly distinct and does not award speech XP');
 await btn(b=>b.textContent.trim()==='Далее','Advance skipped exercise');
 const course=await import('/src/data/englishCourseData.ts'),lesson=course.ENGLISH_UNITS[0].lessons.find(x=>x.id==='en_spk_a0');
 for(const ex of lesson.exercises.slice(2)){
   if(ex.type==='speak'){
     await btn(testid('pronunciation-skip'),'Skip remaining speaking prompt');
   }else if(ex.type==='listen'){
     await btn(b=>[...b.querySelectorAll('span')].some(s=>s.textContent===ex.options[ex.correctIndex]),'Listening answer');
     await btn(b=>b.textContent.trim()==='Проверить','Check listening');
   }else throw Error('Unexpected exercise '+ex.type);
   await btn(b=>b.textContent.trim()==='Далее','Finish step');
 }
 await wait(()=>t().includes('Сессия завершена'),'Completed speech lesson');
 const saved=progress();check(saved.skillXp.speaking===4&&saved.completedLessons.a0_l1===90&&saved.completedLessons.en_spk_a0<100,'Completed lesson preserves legacy score and skipped tasks affect accuracy');
 check(t().includes('Проверки речи, пропущенные вручную'),'Final result identifies skipped speech checks');
 await btn(b=>b.textContent.trim()==='Вернуться к курсу','Exit lesson');
 await btn(b=>b.textContent.trim()==='Практика','Practice');
 const turns=()=>[...doc().querySelectorAll('.lang-dialogue-turn')];
 await wait(()=>turns().length>2,'Dialogue available');
 await btn(b=>b.textContent.trim()==='Весь диалог','Play conversation');
 await wait(()=>turns()[0]?.dataset.active==='true'&&status()?.dataset.phase==='ended','First line ends');
 await btn(b=>b.textContent.trim()==='Остановить диалог','Cancel sequence in line gap');
 const cancelled=(await stats()).synthesizes.length;await sleep(650);
 check((await stats()).synthesizes.length===cancelled&&turns().every(el=>el.dataset.active==='false'),'Stop cancels queued dialogue continuation');
 await btn(b=>b.textContent.trim()==='Весь диалог','Replay conversation');
 await wait(()=>turns()[1]?.dataset.active==='true','Second line after first ends');
 await btn(b=>b.textContent.trim()==='Остановить диалог','Stop replay');
 check(turns().every(el=>el.dataset.active==='false'),'Neural dialogue chain advances only after actual end');
 await mode('tts-fail');const last=turns().length;
 await btn(b=>b.getAttribute('aria-label')==='Слушать реплику '+last,'Play a new phrase with unavailable neural engine');
 await wait(()=>status()?.dataset.source==='browser','Local device fallback');
 check(fixture().native>0&&status().textContent.includes('Резервный голос устройства'),'Browser fallback occurs only after neural request fails; source is explicit');
 await wait(()=>status().dataset.phase==='ended','Native fallback ends');
 fixture().nativeVoice=false;
 await btn(b=>b.getAttribute('aria-label')==='Слушать реплику '+(last-1),'Play with no local device voice');
 await wait(()=>status()?.dataset.phase==='error','Both sources unavailable');
 check(status().textContent.includes('Озвучка недоступна')&&turns().every(el=>el.dataset.active==='false'),'Both sources unavailable leaves dialogue readable and stops chain');
 fixture().nativeVoice=true;
 await btn(b=>b.getAttribute('aria-label')==='Повторить реплику 1','Open dialogue repetition');
 for(const w of [320,390,1280,390])await resize(w,'Dialogue practice');
 await recognize('matched');
 check(progress().skillXp.speaking===9&&turns()[0].textContent.includes('Слова совпали'),'Dialogue reward awarded for reliable match only');
 await btn(testid('pronunciation-retry'),'Repeat already matched line');
 await recognize('matched');
 check(progress().skillXp.speaking===9,'Repeated identical dialogue verification cannot farm reward in same lab');
 await btn(b=>b.getAttribute('aria-label')==='Закрыть проверку реплики 1','Close repetition');
 await btn(b=>b.textContent.startsWith('Словарь ('),'Vocabulary');
 await wait(()=>doc().querySelector('.lang-word-card'),'Vocabulary cards loaded');
 const firstBtn=await btn(b=>b.getAttribute('aria-label')?.startsWith('Тренировать произношение:'),'Vocabulary pronunciation');
 const beforeVocab=progress().skillXp.speaking, beforeWords=JSON.stringify(progress().learnedWordIds);
 await wait(()=>doc().querySelector('[role="dialog"][aria-label^="Практика речи:"]'),'Word pronunciation modal');
 for(const w of [320,390,1280,390])await resize(w,'Word practice');
 check(doc().activeElement?.getAttribute('aria-label')==='Закрыть практику речи','Word modal keyboard focus enters close control');
 await recognize('matched');
 check(progress().skillXp.speaking===beforeVocab&&JSON.stringify(progress().learnedWordIds)===beforeWords,'Vocabulary pronunciation not confused with memorization or course credit');
 if(doc().querySelector('[aria-label="Материал для произношения"]')){
   await btn(b=>b.textContent.trim()==='Фраза из примера','Select example phrase');
   check(target().length>0,'Example phrase is independently available');
 }
 doc().activeElement.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 await wait(()=>!doc().querySelector('[role="dialog"][aria-label^="Практика речи:"]'),'Escape closes modal');
 check(doc().activeElement===firstBtn,'Escape restores focus to the originating word button');
 await btn(b=>b.textContent.includes('Карточки SM-2'),'Flashcards');
 await btn(b=>b.textContent.trim()==='Произношение','Card pronunciation');
 await wait(()=>doc().querySelector('[role="dialog"][aria-label^="Практика речи:"]'),'Flashcard independent practice');
 check(fixture().active===0,'Mic remains off until explicit start');
 await btn(b=>b.getAttribute('aria-label')==='Закрыть практику речи','Close card practice');
 check(fixture().opened===fixture().closed,'Every synthetic microphone stream released');
 await post({ok:true,checks,fixture:fixture(),api:await stats()});
}catch(e){await post({ok:false,checks,error:String(e),screen:t().slice(0,2200),fixture:fixture(),api:await stats()})}
</script>`;
let done;const outcome=new Promise(r=>done=r);let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-english-speech-test-'));
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
  name:'english-speech-fixture',transformIndexHtml:{order:'pre',handler(){return [{tag:'script',children:micFixture,injectTo:'head-prepend'}];}},
  configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://127.0.0.1').pathname;
   const send=(status,ct,body)=>{res.statusCode=status;res.setHeader('content-type',ct);res.end(body);};
   const json=(data,status=200)=>send(status,'application/json',JSON.stringify(data));
   if(u==='/__speech'){send(200,'text/html; charset=utf-8',html);return;}
   if(u==='/__speech_stats'){json({synthesizes,transcriptions});return;}
   if(u==='/__speech_result'){let b='';for await(const part of req)b+=part;json({ok:true});done(JSON.parse(b));return;}
   if(u==='/__speech_control'){let b='';for await(const part of req)b+=part;const v=JSON.parse(b);if(v.kind==='tts-fail')ttsFail=true;else mode=v;json({ok:true});return;}
   if(u==='/api/speech/status'){json({tts:{'en-US':{available:true,voice:'US fixture',locale:'en-US',model:'fixture',engine:'piper'},'en-GB':{available:true,voice:'US fixture',locale:'en-US',model:'fixture',engine:'piper'}},asr:{en:{available:true,model:'fixture',engine:'vosk'}},maxRecordingSeconds:15,maxTextChars:500});return;}
   if(u==='/api/speech/synthesize'){
     let b='';for await(const part of req)b+=part;synthesizes.push(JSON.parse(b));
     if(ttsFail){json({detail:'Fixture Piper unavailable'},503);return;}
     res.setHeader('X-Speech-Locale','en-US');res.setHeader('X-Speech-Voice','Fixture US model');res.setHeader('X-Speech-Model','fixture');
     send(200,'audio/wav',sample);return;
   }
   if(u==='/api/speech/transcribe'){
     const parts=[];for await(const part of req)parts.push(part);const bytes=Buffer.concat(parts);
     const transcript=mode.kind==='different'?'wrong words':mode.target;
     const conf=mode.kind==='uncertain'?.32:.93;
     const words=(transcript.match(/[\p{L}\p{M}\p{N}]+/gu)||[]).map((text,index)=>({text,start:index*.12,end:(index+1)*.12,confidence:conf}));
     transcriptions.push({bytes:bytes.length,validWav:bytes.toString('ascii',0,4)==='RIFF'&&bytes.readUInt32LE(24)===16000,kind:mode.kind});
     if(mode.kind==='delayed')await new Promise(r=>setTimeout(r,1100));
     json({transcript,confidence:conf,words,engine:'vosk',locale:'en-US'});return;
   }
   if(u.startsWith('/api/')){json(u==='/api/auth/me'?{authenticated:false}:{},u==='/api/auth/me'?200:503);return;}
   next();
  });}
 }]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__speech'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));timeout=setTimeout(()=>done({ok:false,error:'Browser timeout'}),140000);
 const result=await outcome;console.log(JSON.stringify(result,null,2));assert.equal(result.ok,true);assert.ok(result.api.transcriptions.every(x=>x.validWav));
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-english-speech-test-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
