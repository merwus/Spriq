/** Actual learner routes in a disposable Edge profile. No personal data, recording or AI calls. */
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import assert from 'node:assert/strict';import {createServer} from 'vite';
const edge=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-lang-notes-'));
let p,ws,server;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await f();if(v)return v;}catch{}await sleep(100)}throw Error('Timeout: '+label);}
try{
 let blocked=false,release;
 const gate=new Promise(r=>release=r);
 const vocab=await fs.readFile('public/data/vocab/en_a0.json');
 server=await createServer({root:process.cwd(),cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'delayed-fixture-vocab',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  if(req.url?.split('?')[0]==='/data/vocab/en_a0.json'){blocked=true;await Promise.race([gate,sleep(10000)]);res.setHeader('content-type','application/json');res.end(vocab);return;}
  if(req.url?.startsWith('/api/')){res.statusCode=503;res.setHeader('content-type','application/json');res.end(JSON.stringify({detail:'Fixture offline'}));return;}
  next();
 });}}]});await server.listen(0);
 p=spawn(edge,['--headless','--disable-gpu','--disable-extensions','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--window-size=1280,950','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/#/learning'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'Edge page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let serial=0;const pending=new Map();ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(pending.has(r.id)){const cb=pending.get(r.id);pending.delete(r.id);r.error?cb.reject(Error(JSON.stringify(r.error))):cb.resolve(r.result)}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const exists=sel=>wait(()=>ev('!!document.querySelector('+JSON.stringify(sel)+')'),sel);
 const click=async(sel,txt='')=>wait(()=>ev('(()=>{const e=[...document.querySelectorAll('+JSON.stringify(sel)+')].find(e=>e.getClientRects().length&&!e.disabled&&e.textContent.includes('+JSON.stringify(txt)+'));if(!e)return false;e.scrollIntoView({block:"center"});e.click();return true;})()'),sel+' '+txt);
 const checks=[];function check(v,label){assert.ok(v,label);checks.push(label);}
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await click('button[data-track=languages]');
 const pack=await ev('(async()=>{const p=(await import("/src/data/languages/germanPack.ts")).GERMAN_PACK;return p.units.map(u=>({level:u.level,lessons:u.lessons.map(l=>({id:l.id,title:l.title,prompt:l.exercises[0].prompt}))}));})()');
 await ev('localStorage.setItem("spriq_lang_prog_de_v1",JSON.stringify({unlockedUnitIndex:1,completedLessons:{}}));localStorage.setItem("spriq_en_srs_v1",JSON.stringify({v_a0_1:{reps:0,interval:0,ease:2.5,dueDate:"2020-01-01",lapses:1,lastQuality:"again",status:"learning"}}));');
 await click('button.lang-catalog-card','Немецкий');
 const target=pack[1].lessons[0];
 await click('button','Продолжить: '+target.title);await exists('.lang-session');
 check((await ev('document.querySelector(".lang-question-title").textContent'))===target.prompt,'Continue honors chosen/placement level despite unfinished earlier lessons');
 check((await ev('JSON.parse(localStorage.getItem("spriq_last_learning_spot_v2_guest")).language.lessonId'))===target.id,'World lesson stores exact resume pointer');
 await ev('location.hash="#/";');await click('button.overview-continue','Продолжить обучение');
 await exists('.lang-question-title');check((await ev('document.querySelector(".lang-question-title").textContent'))===target.prompt,'Overview resumes exact non-English lesson');
 await click('button[aria-label="Закрыть"]');await click('button','Все языки');
 await click('button.lang-catalog-card','Английский');await click('.lang-today button','Повторить');
 await wait(()=>blocked,'dynamic SRS fetch pending');
 await click('button','Все языки');await click('button.lang-catalog-card','Немецкий');
 await wait(()=>ev('document.querySelector(".lang-display")?.textContent?.includes("Немецкий")'),'German after cancel');release();await sleep(1200);
 await click('button','Все языки');await click('button.lang-catalog-card','Английский');
 await exists('.lang-today');
 check(!(await ev('!!document.querySelector(".lang-session")')),'Late English SRS completion does not unexpectedly enter abandoned session');
 await click('button','Параметры');await click('button','Пройти тест уровня');
 await wait(()=>ev('document.activeElement?.tagName==="H2"'),'placement initial keyboard focus');
 const first=await ev('document.activeElement.textContent');
 await ev('document.activeElement.parentElement.querySelector("button.btn-secondary").click()');
 await wait(()=>ev('document.activeElement?.tagName==="H2"&&document.activeElement.textContent!=='+JSON.stringify(first)),'placement next question focus');
 check(true,'English placement keyboard focus advances to next question');
 await ev('location.hash="#/study_assistant"');
 await click('button.assistant-choice','Конспекты');
 const today=Date.now()-1;
 const fixture=['card-one','card-two','card-three'].map(id=>({id,noteId:null,subject:'Synthetic',front:'Question '+id,back:'Answer '+id,reps:0,intervalDays:1,ease:2.5,dueAt:today}));
 await ev('localStorage.setItem("spriq_note_flashcards_v1",'+JSON.stringify(JSON.stringify(fixture))+');window.dispatchEvent(new StorageEvent("storage",{key:"spriq_note_flashcards_v1"}));');
 await click('button.segmented-btn','Карточки');await click('button','Повторить (3)');
 await exists('.tools-flashcard-face');await click('.tools-flashcard-face');
 check(await ev('document.querySelector(".tools-flashcard-face").textContent.includes("Answer card-one")'),'Explicit flip reveals first card');
 await ev('localStorage.setItem("spriq_note_flashcards_v1",'+JSON.stringify(JSON.stringify(fixture.slice(1)))+');window.dispatchEvent(new StorageEvent("storage",{key:"spriq_note_flashcards_v1"}));');
 await wait(()=>ev('document.querySelector(".tools-flashcard-face")?.textContent.includes("Question card-two")'),'advance past remotely deleted card');
 check(!(await ev('document.querySelector(".tools-flashcard-face").textContent.includes("Answer card-two")')),'Replacement card never inherits revealed answer');
 await click('.tools-flashcard-face');await click('button','3 · Хорошо');
 await wait(()=>ev('document.querySelector(".tools-flashcard-face")?.textContent.includes("Question card-three")'),'grade and advance');
 check((await ev('JSON.parse(localStorage.getItem("spriq_note_flashcards_v1")).find(c=>c.id==="card-two").reps'))===1,'Only explicitly reviewed card rescheduled');
 console.log(JSON.stringify({checks:checks.length,details:checks},null,2));
}finally{
 ws?.close();if(p&&p.exitCode===null)p.kill();await server?.close();
 const base=await fs.realpath(os.tmpdir()),target=await fs.realpath(dir);
 if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-lang-notes-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});
}
