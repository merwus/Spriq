/** Actual study interaction animation/reduced-motion QA in isolated Edge + CDP. */
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let resolve;const result=new Promise(r=>resolve=r);
const html=`<!doctype html><meta charset="utf-8"><iframe id=app style="width:390px;height:840px;border:0"></iframe><script type=module>
const iframe=document.querySelector('iframe'),d=()=>iframe.contentDocument,w=()=>iframe.contentWindow,t=()=>d().body?.innerText??'',sleep=ms=>new Promise(r=>setTimeout(r,ms));
let checks=[],serial=0;
async function wait(fn,label,ms=25000){const end=Date.now()+ms;while(Date.now()<end){let v;try{v=fn()}catch{}if(v)return v;await sleep(35)}throw Error('Timeout: '+label)}
function check(condition,label){if(!condition)throw Error(label);checks.push(label)}
const visible=e=>e&&e.getClientRects().length&&(!e.closest('details:not([open])')||e.closest('summary'));
async function click(fn,label,sel='button'){const b=await wait(()=>[...d().querySelectorAll(sel)].find(e=>visible(e)&&!e.disabled&&fn(e)),label);b.click();await new Promise(r=>w().requestAnimationFrame(r));return b;}
const button=s=>click(e=>e.textContent.trim()===s,s);
const css=e=>w().getComputedStyle(e);
const animated=(e,name)=>e&&css(e).animationName.includes(name)&&!css(e).animationIterationCount.includes('infinite');
const running=e=>e.getAnimations({subtree:true}).filter(a=>a.playState==='running'||a.pending);
async function route(r,seed={}){for(const key of ['spriq_study_assistant_section_v1','spriq_spriki_section_v1','spriq_games_active_v1'])localStorage.removeItem(key);for(const [k,v]of Object.entries(seed))localStorage.setItem(k,v);const id=serial++;iframe.src='/?motion='+id+'#/'+r;await wait(()=>w().location.search==='?motion='+id&&w().location.hash==='#/'+r&&d().querySelector('main')&&t().length>80&&!d().querySelector('main .spin'),'route '+r);}
async function preference(reduced){const res=await fetch('/__reduce?on='+(reduced?1:0));check(res.ok,'set motion preference '+reduced);await wait(()=>w().matchMedia('(prefers-reduced-motion: reduce)').matches===reduced,'preference applied')}
async function sortSwap(reduced){
 const preview=d().querySelector('[data-testid=defense-sort-preview]');preview.scrollIntoView({block:'center'});await sleep(120);
 const order=()=>[...preview.querySelectorAll('[data-sort-value]')].map(e=>e.dataset.sortValue).join(',');
 for(let i=0;i<8;i++){
   const before=order();
   await click(b=>b.getAttribute('aria-label')==='Следующий шаг сортировки','advance sorting');
   if(order()!==before){
     const columns=[...preview.querySelectorAll('[data-sort-value]')];
     const animations=columns.flatMap(c=>c.getAnimations());
     check(reduced?animations.length===0:animations.length>0&&animations.every(a=>a.effect.getTiming().iterations===1),'actual swap '+(reduced?'without motion':'moves its real value columns'));
     await sleep(400);
     check(running(preview).length===0,'sorting returns to idle after actual swap');return;
   }
 }
 throw Error('No sorting swap found');
}
try{
 await route('study_assistant');await wait(()=>d().querySelector('.assistant-home'),'assistant hub');await preference(false);
 await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Конспекты'),'notes');
 await wait(()=>d().querySelector('.notes-page'),'notes visible');
 await click(b=>b.textContent.includes('Из материала'),'note modal');
 const modal=await wait(()=>d().querySelector('.tools-dialog-panel'),'modal panel');
 check(animated(modal,'toolsDialogEnter'),'dialog enters with finite panel animation');
 await click(b=>b.getAttribute('aria-label')==='Закрыть','close modal');
 await click(e=>e.textContent.includes('Учебный маршрут'),'notes route','summary');
 await wait(()=>d().querySelector('.study-disclosure[open]'),'disclosure opened');
 await click(b=>b.textContent.includes('Сделать вопросы-подсказки'),'second step');
 const lesson=d().querySelector('.study-lesson');
 check(animated(lesson,'studyStepIn'),'new lesson step enters');
 const question=d().querySelectorAll('.study-options button');
 await click(b=>b===question[0],'answer one');await wait(()=>d().querySelector('.study-feedback'),'self check feedback');
 check(animated(d().querySelector('.study-feedback'),'study'),'answer feedback finite');
 const progress=d().querySelector('.study-progress span');
 check(css(progress).transitionProperty.includes('transform')&&progress.style.transform.startsWith('scaleX'),'study progress transforms only');
 await sleep(420);check(running(d().querySelector('.study-reader')).length===0,'study content rests after transition');
 await route('study_assistant',{spriq_study_assistant_section_v1:'defense'});await click(e=>e.closest('.defense-preview'),'open preview','summary');await wait(()=>d().querySelector('[data-testid=defense-sort-preview]'),'defense');await sortSwap(false);
 await route('study_assistant',{spriq_study_assistant_section_v1:'interview'});await wait(()=>d().querySelector('.interview-page'),'interview');
 await click(b=>b.dataset.testid==='interview-start','interview start');
 await wait(()=>d().querySelector('.tools-interview-question'),'session question');
 const q=d().querySelector('.tools-interview-question');
 check(animated(q,'toolsPanelEnter'),'question entrance finite');
 await click(b=>b.classList.contains('tools-answer'),'select answer');
 await button('Проверить');
 const feed=await wait(()=>d().querySelector('.tools-interview-session .tools-feedback'),'feedback');
 check(animated(feed,'toolsReveal'),'interview grading feedback enters');
 await button('Следующий вопрос');
 check(d().querySelector('.tools-interview-question')!==q,'next question is a distinct animated panel');
 await route('spriki',{spriq_spriki_section_v1:'math'});await click(b=>b.textContent.includes('Учебный курс · теория и практика'),'Spriki course');
 await button('Начать курс');await wait(()=>d().querySelector('.spriki-lesson-view'),'spriki lesson');
 check(animated(d().querySelector('.spriki-lesson-view'),'toolsPanelEnter'),'Spriki lesson entrance');
 await click(b=>b.closest('.spriki-question')&&b.dataset.answerState==='idle','quiz choice');
 const sf=await wait(()=>d().querySelector('.spriki-answer-feedback,.spriki-question .tools-feedback'),'quiz feedback');
 check(animated(sf,'toolsReveal'),'Spriki answer feedback enters only on response');
 localStorage.removeItem('spriq_chess_state_v1');
 await route('spriki',{spriq_spriki_section_v1:'games'});await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Шахматы'),'chess');
 await wait(()=>d().querySelector('.chess-game'),'board');
 await click(b=>b.getAttribute('aria-label')==='Клетка e2','select pawn');
 check(animated(d().querySelector('.chess-legal-dot'),'toolsAim'),'legal target appears once');
 await click(b=>b.getAttribute('aria-label')==='Клетка e4','move pawn');
 const moving=await wait(()=>d().querySelector('button[data-moving=true] .chess-piece-anim'),'moving piece');
 check(animated(moving,'toolsChessGlide')&&css(moving.parentElement).overflow==='visible','chess piece truly travels beyond destination tile');
 await wait(()=>t().includes('Ваш ход'),'bot move completed');await sleep(450);
 check(running(d().querySelector('.chess-game')).length===0,'chess has no idle motion');
 await route('spriki',{spriq_spriki_section_v1:'games',spriq_games_active_v1:'chess'});await wait(()=>d().querySelector('.chess-game'),'reopen chess');
 check(!d().querySelector('.chess-piece-anim'),'saved chess move is not replayed');
 await click(b=>b.classList.contains('segmented-btn')&&b.textContent.includes('Морской бой'),'battleship');
 await wait(()=>d().querySelector('.battleship-game'),'fleet');
 check(css(d().querySelector('.bs-board-ocean')).animationName==='none','ocean has no idle loop');
 await click(b=>b.textContent.includes('Случайная расстановка'),'random setup');
 const hull=await wait(()=>d().querySelector('.bs-ship-pop'),'placed ship');
 check(animated(hull,'toolsShipSettle'),'actual placement has finite settle');
 await click(b=>b.textContent.includes('В бой!'),'start battle');
 const radar=await wait(()=>d().querySelector('.bs-radar-beam'),'new radar');
 check(animated(radar,'toolsRadar'),'actual battle transition has finite radar');
 await click(b=>b.getAttribute('aria-label')==='Соперник А1','shot');
 const shot=await wait(()=>d().querySelector('.bs-hit-burst,.bs-splash-ring'),'actual shot');
 check(animated(shot,shot.classList.contains('bs-hit-burst')?'toolsHitReveal':'toolsWaterShot'),'actual hit or miss has meaningful finite feedback');
 await sleep(1800);
 check([...d().querySelectorAll('.bs-board-ocean')].every(e=>css(e).animationName==='none'),'ocean settles after shots');
 await preference(true);
 // Reduced-motion remains fully interactive; the state and actual progress value stay visible.
 await route('study_assistant',{spriq_study_assistant_section_v1:'notes'});await wait(()=>d().querySelector('.notes-page'),'notes reduced');
 await click(e=>e.textContent.includes('Учебный маршрут'),'reduced notes route','summary');
 await click(b=>b.textContent.includes('Сделать вопросы-подсказки'),'reduced lesson step');
 const reducedLesson=d().querySelector('.study-lesson');
 check(css(reducedLesson).animationName==='none','reduced lesson remains static');
 await click(b=>b.closest('.study-options'),'reduced practice');
 await wait(()=>d().querySelector('.study-feedback'),'reduced feedback');
 check(css(d().querySelector('.study-feedback')).animationName==='none','reduced feedback static, still visible');
 const reducedBar=d().querySelector('.study-progress span');
 check(css(reducedBar).transitionDuration==='0s'&&reducedBar.style.transform.includes('scaleX'),'reduced motion retains actual progress scale');
 await route('study_assistant',{spriq_study_assistant_section_v1:'defense'});await click(e=>e.closest('.defense-preview'),'open reduced preview','summary');await wait(()=>d().querySelector('[data-testid=defense-sort-preview]'),'reduced defense');await sortSwap(true);
 localStorage.removeItem('spriq_chess_state_v1');
 await route('spriki',{spriq_spriki_section_v1:'games',spriq_games_active_v1:'chess'});await wait(()=>d().querySelector('.chess-game'),'reduced chess');
 await click(b=>b.getAttribute('aria-label')==='Клетка e2','reduced select');
 await click(b=>b.getAttribute('aria-label')==='Клетка e4','reduced move');
 const staticMove=await wait(()=>d().querySelector('.chess-piece-anim'),'reduced moving piece');
 check(css(staticMove).animationName==='none'&&css(staticMove).transform==='none','reduced chess updates immediately without visual movement');
 await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(error){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),text:t().slice(0,700)})});}
</script>`;
let edge,server,cdp,port,serial=0,timer;const pending=new Map();
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-tools-motion-'));
function cdpCommand(method,params={}){return new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});cdp.send(JSON.stringify({id,method,params}));});}
async function ensureCdp(){
 if(cdp&&cdp.readyState===1)return;
 for(let i=0;i<100;i++){try{
   port=Number((await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
   const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json(),page=targets.find(t=>t.url.includes('/__qa'));
   if(page?.webSocketDebuggerUrl){cdp=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{cdp.onopen=ok;cdp.onerror=fail});cdp.onmessage=e=>{const parsed=JSON.parse(e.data),item=pending.get(parsed.id);if(item){pending.delete(parsed.id);if(parsed.error)item.reject(parsed.error);else item.resolve(parsed.result);}};return;}
 }catch{}await new Promise(r=>setTimeout(r,100))}
 throw Error('Could not connect DevTools');
}
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'warn',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'tools-motion-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__qa'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
 if(u==='/__result'){let raw='';for await(const c of req)raw+=c;res.end('ok');resolve(JSON.parse(raw));return;}
 if(u==='/__reduce'){try{await ensureCdp();await cdpCommand('Emulation.setEmulatedMedia',{media:'screen',features:[{name:'prefers-reduced-motion',value:req.url.includes('on=1')?'reduce':'no-preference'}]});res.end('ok');}catch(e){res.statusCode=500;res.end(String(e))}return;}
 if(u==='/api/auth/me'){res.setHeader('content-type','application/json');res.end('{"authenticated":false}');return;}
 if(u?.startsWith('/api/')){res.statusCode=503;res.setHeader('content-type','application/json');res.end('{}');return;}
 next();
 });}}]});await server.listen(0);
 edge=spawn(browser,['--headless','--window-size=1280,920','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__qa'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),120000);
 const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timer);cdp?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-tools-motion-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
