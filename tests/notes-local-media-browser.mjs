// Real notes page/modal in disposable Edge. Only synthetic microphone and
// local HTTP fixture data; no real user files, audio device, or cloud ASR.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let config={asr:true,media:true,slowASR:false,slowMedia:false,mediaError:false,generateError:false};
const asrCalls=[],mediaCalls=[],generateCalls=[];let abortedASR=0,abortedMedia=0;
const micFixture=`
window.__notesMicFixture={active:0,opened:0,closed:0,maxActive:0,denied:false,cloud:0};
const f=window.__notesMicFixture;
Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:function(){f.cloud++;throw Error('Cloud speech forbidden in fixture')}});
Object.defineProperty(window,'webkitSpeechRecognition',{configurable:true,value:function(){f.cloud++;throw Error('Cloud speech forbidden in fixture')}});
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async function(){
 if(f.denied)throw new DOMException('Denied fixture','NotAllowedError');
 f.active++;f.opened++;f.maxActive=Math.max(f.maxActive,f.active);
 const ctx=new AudioContext(),osc=ctx.createOscillator(),gain=ctx.createGain(),dest=ctx.createMediaStreamDestination();
 osc.frequency.value=170;gain.gain.value=.18;osc.connect(gain);gain.connect(dest);
 osc.start();await ctx.resume();
 for(const track of dest.stream.getTracks()){
  const original=track.stop.bind(track);let done=false;
  Object.defineProperty(track,'stop',{value:()=>{if(done)return;done=true;original();f.active--;f.closed++;try{osc.stop()}catch{}void ctx.close().catch(()=>{});}});
 }
 return dest.stream;
}});
`;
const html=String.raw`<!doctype html><meta charset="utf-8"><title>SPRIQ local notes media fixture</title><style>body{margin:0}iframe{width:390px;height:780px;border:0}</style><iframe></iframe><script>window.addEventListener('error',event=>fetch('/__notes_result',{method:'POST',body:JSON.stringify({ok:false,checks:[],error:'Fixture page '+String(event.message)})}));window.addEventListener('unhandledrejection',event=>fetch('/__notes_result',{method:'POST',body:JSON.stringify({ok:false,checks:[],error:'Fixture promise '+String(event.reason)})}));</script><script type=module>
const frame=document.querySelector('iframe'),d=()=>frame.contentDocument,w=()=>frame.contentWindow,t=()=>d()?.body?.innerText??'';
const checks=[],sleep=ms=>new Promise(r=>setTimeout(r,ms)),stats=()=>fetch('/__notes_stats').then(r=>r.json());
const node=id=>d()?.querySelector('[data-testid="'+id+'"]'),visible=e=>Boolean(e?.getClientRects().length),f=()=>w().__notesMicFixture;
const raw=()=>node('notes-source-input').value;
const notes=()=>JSON.parse(localStorage.getItem('spriq_study_notes_v1'));
const cards=()=>JSON.parse(localStorage.getItem('spriq_note_flashcards_v1'));
const changeMode=cfg=>fetch('/__notes_mode',{method:'POST',body:JSON.stringify(cfg)});
async function wait(fun,label,ms=16000){const limit=Date.now()+ms;while(Date.now()<limit){const v=await fun();if(v)return v;await sleep(50);}throw Error('Timeout '+label);}
const check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);void fetch('/__notes_progress',{method:'POST',body:JSON.stringify({check:label,count:checks.length})});};
async function click(id){const e=await wait(()=>[...(d()?.querySelectorAll('[data-testid="'+id+'"]')??[])].find(el=>visible(el)&&!el.disabled),id);e.click();await sleep(70);return e}
async function btn(match,label){const e=await wait(()=>[...(d()?.querySelectorAll('button')??[])].find(x=>visible(x)&&!x.disabled&&match(x)),label);e.click();await sleep(70);return e}
async function open(){await btn(b=>b.textContent.includes('Из материала'),'Open notes generator');await wait(()=>visible(node('notes-generator')),'Modal visible');}
async function audio(){await click('notes-source-audio');await wait(()=>visible(node('notes-dictation-language'))&&!node('notes-dictation-record').disabled,'Audio ready');}
function input(value){const el=node('notes-source-input');Object.getOwnPropertyDescriptor(w().HTMLTextAreaElement.prototype,'value').set.call(el,value);el.dispatchEvent(new (w().Event)('input',{bubbles:true}));}
function select(id,value){const el=node(id);el.value=value;el.dispatchEvent(new (w().Event)('change',{bubbles:true}));}
function chooseFile(name,mime){
 const input=node('notes-source-file'),dt=new (w().DataTransfer)();
 const file=new (w().File)([new Uint8Array(256)],name,{type:mime});
 dt.items.add(file);input.files=dt.files;input.dispatchEvent(new (w().Event)('change',{bubbles:true}));
}
async function width(label){for(const size of [320,390,1280]){
 frame.style.width=size+'px';await sleep(150);
 const max=d().documentElement.clientWidth,modal=d().querySelector('.notes-local-panel');
 const over=[...d().querySelectorAll('.notes-local-panel *')].filter(e=>visible(e)&&e.getBoundingClientRect().right>max+1).slice(0,5).map(e=>[String(e.className),Math.round(e.getBoundingClientRect().right)]);
 check(d().documentElement.scrollWidth<=max+1&&modal.scrollWidth<=modal.clientWidth+1,label+' '+size+'px no overflow '+JSON.stringify(over));
 }frame.style.width='390px';await sleep(100);}
const post=x=>fetch('/__notes_result',{method:'POST',body:JSON.stringify(x)});
try{
 const old={id:'old-note-fixture',title:'Сохранённый конспект',subject:'Тест',tags:['fixture'],content:'# Сохранённое содержание',sourceKind:'text',pinned:false,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'};
 const oldCard={id:'old-card-fixture',noteId:old.id,subject:'Тест',front:'Старый вопрос',back:'Старый ответ',reps:0,intervalDays:1,ease:2.5,dueAt:Date.now()};
 localStorage.setItem('spriq_study_notes_v1',JSON.stringify([old]));localStorage.setItem('spriq_note_flashcards_v1',JSON.stringify([oldCard]));
 localStorage.setItem('spriq_study_assistant_section_v1','notes');frame.src='/#/study_assistant';
 await wait(()=>t().includes('Конспекты')&&t().includes('Сохранённый конспект'),'Notes route');
 await open();check(f().opened===0&&f().cloud===0,'Opening note modal never activates mic or browser ASR');
 await width('Text modal');
 await audio();await width('Audio modal available');
 check(node('notes-dictation-status').textContent.includes('Vosk')&&node('notes-media-status').textContent.includes('whisper-small'),'Actual local Vosk and Whisper capability shown');
 input('Свой начальный тезис.');
 f().denied=true;await click('notes-dictation-record');await wait(()=>node('notes-dictation-error')?.textContent.includes('Доступ к микрофону'),'Denied microphone');
 check(f().active===0&&(await stats()).asrCalls.length===0&&raw()==='Свой начальный тезис.','Denied mic does not upload data or erase transcript');
 f().denied=false;await click('notes-dictation-record');await wait(()=>f().active===1&&visible(node('notes-dictation-stop')),'RU capture active');
 await sleep(1800);await click('notes-dictation-stop');
 await wait(()=>f().active===0&&raw().includes('Распознанная фраза'),'RU transcript appended');
 check(raw()==='Свой начальный тезис.\nРаспознанная фраза.'&&node('notes-dictation-result').textContent.includes('Vosk · ru-RU'),'RU Vosk appends actual text without overwriting existing source');
 check((await stats()).asrCalls[0].locale==='ru'&&(await stats()).asrCalls[0].validWav,'RU same-origin transcription receives genuine fixture PCM16k WAV');
 input('Свой начальный тезис.\nУточнённая фраза.');
 select('notes-dictation-language','en-US');await sleep(100);await click('notes-dictation-record');await wait(()=>f().active===1,'EN capture');
 await sleep(1800);await click('notes-dictation-stop');await wait(()=>raw().includes('Second phrase.'),'EN appended');
 check(raw()==='Свой начальный тезис.\nУточнённая фраза.\nSecond phrase.'&&(await stats()).asrCalls[1].locale==='en','EN speech appends to manually edited transcript');
 const beforeCancel=raw(),beforeAsr=(await stats()).asrCalls.length;
 await click('notes-dictation-record');await wait(()=>f().active===1,'Cancelable mic');
 await click('notes-dictation-cancel');await wait(()=>f().active===0,'Cancel releases track');
 check(raw()===beforeCancel&&(await stats()).asrCalls.length===beforeAsr,'Cancel active mic never transcribes or modifies text');
 await click('notes-dictation-record');await wait(()=>f().active===1,'Hidden mic');
 Object.defineProperty(d(),'hidden',{configurable:true,value:true});d().dispatchEvent(new (w().Event)('visibilitychange'));
 await wait(()=>f().active===0,'Hidden tab releases mic');delete d().hidden;d().dispatchEvent(new (w().Event)('visibilitychange'));
 check(raw()===beforeCancel&&(await stats()).asrCalls.length===beforeAsr,'Hidden tab discards unfinished recording only');
 await changeMode({slowASR:true});await click('notes-dictation-record');await wait(()=>f().active===1,'Slow ASR capture');await sleep(1800);await click('notes-dictation-stop');
 await wait(async()=>f().active===0&&(await stats()).asrCalls.length===beforeAsr+1,'Slow ASR request in flight');
 await click('notes-dictation-cancel');await sleep(1500);
 check(raw()===beforeCancel&&(await stats()).abortedASR>0,'Cancelling in-flight ASR ignores late transcript and preserves text');
 await changeMode({slowASR:false});await click('notes-dictation-record');await wait(()=>f().active===1,'Close modal active mic');
 await click('notes-generator-close');await wait(()=>!node('notes-generator')&&f().active===0,'Close releases recording');
 check(notes().length===1&&cards().length===1&&f().opened===f().closed&&f().cloud===0,'Closing mic modal does not save a new note, lose old records, or leave tracks');
 await open();await audio();
 input('Редактируемый исходный текст.');
 chooseFile('lecture.wav','audio/wav');select('notes-media-language','ru');await sleep(100);
 await changeMode({slowMedia:true});await click('notes-media-extract');
 await wait(async()=>(await stats()).mediaCalls.length===1,'Media extraction request');
 input('Исправленный пользователем текст во время обработки.');
 await wait(()=>node('notes-media-extraction')&&raw().includes('Расшифровка аудиофайла'),'Whisper extraction added');
 const first=(await stats()).mediaCalls[0];
 check(first.language==='ru'&&first.transcribeOnly==='true'&&first.transcript===''&&first.file==='lecture.wav','Audio upload passes selected RU and extraction-only flag, not existing user text');
 check(raw()==='Исправленный пользователем текст во время обработки.\nРасшифровка аудиофайла.'&&notes().length===1,'Whisper appends actual extracted text without creating or replacing notes');
 check(node('notes-media-extraction').textContent.includes('whisper-small')&&node('notes-media-extraction').textContent.includes('12 с'),'Extraction provenance and duration displayed');
 await changeMode({slowMedia:false});await click('notes-source-video');chooseFile('lecture.mp4','video/mp4');select('notes-media-language','en');await click('notes-media-extract');
 await wait(()=>node('notes-media-extraction')&&raw().includes('English video transcript.'),'Video extracted');
 const second=(await stats()).mediaCalls.at(-1);
 check(second.file==='lecture.mp4'&&second.language==='en'&&second.transcribeOnly==='true'&&second.transcript==='','Video upload sends selected EN locale with extraction-only contract');
 const reviewed=raw()+'\nEdited conclusion.';input(reviewed);
 await width('Video transcript review');
 const oldMediaCount=(await stats()).mediaCalls.length;
 await click('notes-generate');await wait(()=>!node('notes-generator')&&notes().length===2,'Reviewed note saved');
 const generated=(await stats()).generateCalls.at(-1);
 check(generated.rawText===reviewed&&generated.sourceKind==='video'&&(await stats()).mediaCalls.length===oldMediaCount,'Reviewed transcript generates note exactly once without reuploading media');
 check(notes().some(n=>n.id===old.id&&n.content===old.content)&&cards().some(c=>c.id===oldCard.id&&c.back===oldCard.back),'Original notes and flashcards unchanged');
 check(notes()[0].sourceName==='lecture.mp4'&&notes()[0].content.includes('Edited conclusion.')&&cards().some(c=>c.noteId===notes()[0].id),'Generated note and linked card use reviewed text and media metadata');
 check(notes()[0].content.includes('Составление: Локальная ИИ-модель')&&notes()[0].content.includes('Расшифровка файла lecture.wav')&&notes()[0].content.includes('Расшифровка файла lecture.mp4'),'Saved Markdown shows generation and actual transcription provenance separately');
 const saved=localStorage.getItem('spriq_study_notes_v1')+localStorage.getItem('spriq_note_flashcards_v1');
 check(!saved.includes('data:audio')&&!saved.includes('blob:')&&!saved.includes('audio/wav'),'No raw audio Blob/data URL persisted in notes/card storage');

 await changeMode({asr:false,media:false,generateError:true});await open();await click('notes-source-audio');
 await wait(()=>node('notes-media-status')?.textContent.includes('недоступна')&&node('notes-dictation-status')?.textContent.includes('недоступна'),'Local models unavailable');
 check(node('notes-dictation-record').disabled&&node('notes-media-extract').disabled,'Missing local models disable dictation and extraction, no cloud fallback');
 chooseFile('manual.wav','audio/wav');await sleep(100);check(node('notes-generate').disabled,'No extracted/manual text means no fake note');
 input('Ручной тезис — определение из собственного текста.');const manualUploads=(await stats()).mediaCalls.length;
 await click('notes-generate');await wait(()=>!node('notes-generator')&&notes().length===3,'Manual text fallback note');
 check((await stats()).mediaCalls.length===manualUploads&&notes()[0].content.includes('Ручной тезис'),'Manual fallback uses supplied text only, never uploads file without model');
 check(notes()[0].content.includes('Локальные правила (не ИИ)')&&notes()[0].content.includes('Файл manual.wav не распознан'),'Saved fallback note explicitly distinguishes rules and manual-only source');
 check(notes().some(n=>n.id===old.id)&&f().opened===f().closed&&f().maxActive===1&&f().cloud===0,'No lost old notes or concurrent audio/cloud ASR');

 await changeMode({asr:true,media:true,generateError:false,mediaError:true});await open();await audio();chooseFile('failure.wav','audio/wav');await click('notes-generate');
 await wait(()=>node('notes-generator-error')?.textContent.includes('Файл не распознан'),'Actual upload failure');
 check(notes().length===3&&visible(node('notes-generator')),'Failed direct creation keeps modal open and creates no fake note');
 await click('notes-generator-close');
 await changeMode({mediaError:false,slowMedia:true});await open();await audio();chooseFile('cancel.wav','audio/wav');input('Не удалять этот текст.');
 await click('notes-media-extract');await wait(()=>visible(node('notes-media-cancel')),'Cancel extraction visible');
 await wait(async()=>(await stats()).mediaCalls.at(-1)?.file==='cancel.wav','Extraction request started');await click('notes-media-cancel');await sleep(1500);
 check(raw()==='Не удалять этот текст.'&&notes().length===3&&(await stats()).abortedMedia>0,'Cancelled extraction retains text, ignores server reply and saves no fake note');
 await click('notes-generator-close');
 await changeMode({mediaError:false,slowMedia:false});await open();await audio();chooseFile('direct.wav','audio/wav');await click('notes-generate');
 await wait(()=>!node('notes-generator')&&notes().length===4,'Direct media generation saves actual note');
 check((await stats()).mediaCalls.at(-1).file==='direct.wav'&&(await stats()).mediaCalls.at(-1).transcribeOnly===null&&notes()[0].content.includes('Составление: Локальная ИИ-модель')&&notes()[0].content.includes('Извлечение: Whisper'),'Direct media generation retains distinct actual extraction and generation engines');
 check(f().active===0&&f().opened===f().closed,'All microphone streams released at final close');
 await post({ok:true,checks,fixture:f(),api:await stats()});
}catch(error){await post({ok:false,checks,error:String(error),stack:error?.stack,screen:t().slice(0,2500),fixture:f(),api:await stats()});}
</script>`;
let complete;const outcome=new Promise(r=>complete=r);let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-notes-local-media-'));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false,watch:{ignored:['**/backend/speech_models/**','**/backend/.speech-venv/**','**/backend/local_ai_models/**','**/backend/speech_runtime/**','**/.git/**']}},plugins:[{
  name:'notes-media-fixture',transformIndexHtml:{order:'pre',handler(){return [{tag:'script',children:micFixture,injectTo:'head-prepend'}];}},
  configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://127.0.0.1');
   const json=(data,status=200)=>{if(res.destroyed)return;res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
   if(u.pathname==='/__notes'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
   if(u.pathname==='/__notes_progress'){let b='';for await(const data of req)b+=data;json({ok:true});console.log('Progress',JSON.parse(b));return;}
   if(u.pathname==='/__notes_stats'){json({asrCalls,mediaCalls,generateCalls,abortedASR,abortedMedia});return;}
   if(u.pathname==='/__notes_mode'){let b='';for await(const data of req)b+=data;config={...config,...JSON.parse(b)};json({ok:true});return;}
   if(u.pathname==='/__notes_result'){let b='';for await(const data of req)b+=data;json({ok:true});complete(JSON.parse(b));return;}
   if(u.pathname==='/api/speech/status'){
     json({tts:{},asr:{ru:{available:config.asr,engine:'vosk',model:'vosk-ru-fixture'},en:{available:config.asr,engine:'vosk',model:'vosk-en-fixture'}},maxRecordingSeconds:15,maxTextChars:500});return;
   }
   if(u.pathname==='/api/notes/media-status'){
     json({transcription:{available:config.media,engine:'faster-whisper',model:'whisper-small',localOnly:true,formats:['wav','mp3','m4a','mp4','webm'],supportedLocales:['auto','ru-RU','en-US'],maxBytes:26214400,maxDurationSeconds:600,reason:config.media?null:'Модель не установлена'},ocr:{available:true,engine:'rapidocr',model:'PP-OCRv5-fixture',localOnly:true,formats:['png','jpg'],supportedLocales:['ru','en'],maxBytes:26214400,maxPixels:20000000}});return;
   }
   if(u.pathname==='/api/speech/transcribe'){
     const chunks=[];for await(const data of req)chunks.push(data);const b=Buffer.concat(chunks),locale=u.searchParams.get('locale');
     asrCalls.push({locale,validWav:b.length>44&&b.toString('ascii',0,4)==='RIFF'&&b.readUInt32LE(24)===16000,bytes:b.length});
     let ended=false;res.on('close',()=>{if(!ended)abortedASR++;});if(config.slowASR)await delay(1200);
     if(res.destroyed)return;
     const transcript=locale==='ru'?'Распознанная фраза.':'Second phrase.';
     ended=true;json({transcript,locale:locale==='ru'?'ru-RU':'en-US',engine:'vosk',confidence:.94,words:transcript.replace('.','').split(' ').map((word,i)=>({text:word,start:i*.2,end:i*.2+.18,confidence:.94}))});return;
   }
   if(u.pathname==='/api/notes/from-media'){
     const chunks=[];for await(const data of req)chunks.push(data);
     const form=await new Request('http://127.0.0.1/api/notes/from-media',{method:'POST',headers:{'content-type':req.headers['content-type']},body:Buffer.concat(chunks)}).formData();
     const file=form.get('file'),sourceKind=form.get('sourceKind');
     mediaCalls.push({file:file.name,bytes:file.size,language:form.get('language'),transcribeOnly:form.get('transcribeOnly'),transcript:form.get('transcript'),sourceKind});
     let ended=false;res.on('close',()=>{if(!ended)abortedMedia++;});if(config.slowMedia)await delay(1000);
     if(res.destroyed)return;
     ended=true;
     if(config.mediaError){json({detail:'Файл не распознан из-за ошибочного формата.'},422);return;}
     const transcript=sourceKind==='video'?'English video transcript.':'Расшифровка аудиофайла.';
     if(form.get('transcribeOnly')==='true')json({title:'Файл',sourceKind,sourceName:file.name,extractedText:transcript,engine:'faster-whisper',model:'whisper-small',durationSeconds:12,locale:sourceKind==='video'?'en-US':'ru-RU',markdown:'',cards:[],warnings:[]});
     else json({title:'Файл',sourceKind,sourceName:file.name,extractedText:transcript,engine:'local-ai',model:'fixture-note-qwen',extractionEngine:'faster-whisper',extractionModel:'whisper-small',markdown:'# Файл\n'+transcript,cards:[{front:'Вопрос',back:'Ответ'}],warnings:[]});return;
   }
   if(u.pathname==='/api/notes/generate'){
     let b='';for await(const data of req)b+=data;const payload=JSON.parse(b);generateCalls.push(payload);
     if(config.generateError){json({detail:'Локальная ИИ-модель недоступна.'},503);return;}
     json({markdown:'# '+payload.title+'\n'+payload.rawText,cards:[{front:'Вопрос из материала',back:'Ответ из материала'}],engine:'local-ai',model:'fixture-note-qwen',warnings:[]});return;
   }
   if(u.pathname.startsWith('/api/')){json(u.pathname==='/api/auth/me'?{authenticated:false}:{},u.pathname==='/api/auth/me'?200:503);return;}
   next();
  });}
 }]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__notes'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',error=>complete({ok:false,error:String(error)}));timeout=setTimeout(()=>complete({ok:false,error:'Browser timeout'}),210000);
 const output=await outcome;console.log(JSON.stringify(output,null,2));assert.equal(output.ok,true);assert.ok(output.checks.length>=30);
}finally{
 clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-notes-local-media-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
