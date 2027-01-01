/** Interactive study-tool layout QA in disposable Edge profile. No real API or user records. */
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
const html=`<!doctype html><meta charset="utf-8"><iframe id="app" style="border:0;height:820px"></iframe><script type=module>
const frame=document.getElementById('app'),d=()=>frame.contentDocument,sleep=ms=>new Promise(r=>setTimeout(r,ms)),body=()=>d().body?.innerText??'';
const checks=[],violations=[];let serial=0;
function visible(e){const hidden=e.closest('details:not([open])');return e.getClientRects().length&&(!hidden||e.closest('summary'))&&getComputedStyle(e).visibility!=='hidden'}
async function wait(f,l){const end=Date.now()+14000;while(Date.now()<end){let v;try{v=f()}catch{}if(v)return v;await sleep(50)}throw Error('Timeout '+l)}
async function click(p,l,selector='button'){const b=await wait(()=>[...d().querySelectorAll(selector)].find(e=>visible(e)&&p(e)),l);b.click();await sleep(100)}
const button=s=>click(e=>e.textContent.trim()===s,s);
function measure(label){
 const doc=d(),main=doc.querySelector('main'),width=doc.documentElement.clientWidth;
 const over=doc.documentElement.scrollWidth>width+1||main&&main.scrollWidth>main.clientWidth+1;
 const controls=[...doc.querySelectorAll('.tools-page .btn,.tools-page .segmented-btn,.tools-interview-session .btn,.tools-dialog .btn,.tools-dialog .segmented-btn')].filter(e=>visible(e)&&!e.disabled&&e.getBoundingClientRect().height>0);
 const tiny=controls.filter(e=>e.getBoundingClientRect().height<39).map(e=>[e.textContent.trim().slice(0,40),Math.round(e.getBoundingClientRect().height)]);
 if(over||tiny.length)violations.push({label,width,overflow:over,tiny:tiny.slice(0,8)});
 checks.push(label);
}
async function route(r,seed={}){for(const key of ['spriq_study_assistant_section_v1','spriq_spriki_section_v1','spriq_games_active_v1'])localStorage.removeItem(key);for(const [k,v]of Object.entries(seed))localStorage.setItem(k,v);frame.src='/?fixture='+serial+++'#/'+r;await wait(()=>d().querySelector('main')&&body().length>80&&!d().querySelector('main .spin'),'route '+r);await sleep(160)}
try{
 for(const [width,theme] of [[320,'light'],[390,'dark'],[1280,'light']]){
  frame.style.width=width+'px';
  localStorage.setItem('spriq_app_state_v1',JSON.stringify({theme}));
  localStorage.setItem('spriq_note_flashcards_v1',JSON.stringify([{id:'qa-card',noteId:null,subject:'Тест',front:'Вопрос для проверки',back:'Ответ',reps:0,intervalDays:1,ease:2.5,dueAt:Date.now()-1}]));
  await route('profile');await wait(()=>d().querySelector('.profile-page .profile-identity input'),'profile');
  measure('profile '+width);
  const input=d().querySelector('.profile-identity input');
  if(input.getBoundingClientRect().width<145)violations.push({label:'profile identity input',width,actual:input.getBoundingClientRect().width});
  await route('study_assistant',{spriq_study_assistant_section_v1:'notes'});await wait(()=>body().includes('Конспекты'),'notes');
  measure('notes '+width);
  await click(b=>b.textContent.includes('Из материала'),'generator');
  await wait(()=>d().querySelector('[role=dialog].tools-notes-dialog'),'generator dialog');measure('note generator '+width);
  await click(b=>b.getAttribute('aria-label')==='Закрыть','close generator');
  await click(b=>b.classList.contains('segmented-btn')&&b.textContent.includes('Карточки'),'flashcards');
  await click(b=>b.textContent.includes('Повторить (1)'),'review');
  await button('Показать ответ');await wait(()=>body().includes('1 · Снова'),'grade buttons');measure('flashcards '+width);
  await button('3 · Хорошо');await button('Вернуться к колоде');
  await click(b=>b.classList.contains('segmented-btn')&&b.textContent.includes('Печать'),'print');measure('cheatsheet '+width);
  await route('study_assistant',{spriq_study_assistant_section_v1:'interview'});await wait(()=>body().includes('Тренажёр собеседований'),'interview');
  measure('interview list '+width);
  const role=await wait(()=>d().querySelector('[data-testid=interview-role]'),'role picker');role.value='product_pm';role.dispatchEvent(new Event('change',{bubbles:true}));await sleep(100);
  await wait(()=>d().querySelector('[data-testid=interview-roadmap]')&&body().includes('Продукт- и проект-менеджмент'),'product roadmap');
  measure('interview roadmap '+width);
  await click(e=>e.textContent.includes('Разобранный пример'),'worked case','summary');await wait(()=>d().querySelector('.study-reader-layout'),'guide');
  measure('interview lesson '+width);
  await click(e=>e.getAttribute('data-testid')==='interview-start','explicit start');
  if(d().querySelector('[data-testid=interview-replace]'))await button('Заменить и начать');
  await wait(()=>d().querySelector('.tools-interview-question'),'runner');measure('interview question '+width);
  await route('study_assistant',{spriq_study_assistant_section_v1:'defense'});await wait(()=>body().includes('Спринт-защита'),'defense');
  measure('defense '+width);
  await click(e=>e.textContent.includes('Учебный маршрут'),'defense route','summary');await wait(()=>d().querySelector('.study-disclosure[open]'),'disclosure');measure('defense lesson '+width);
  await route('spriki',{spriq_spriki_section_v1:'math'});await wait(()=>body().includes('Учебный курс · теория и практика'),'math');
  await click(b=>b.textContent.includes('Учебный курс · теория и практика'),'math course');await wait(()=>d().querySelector('.spriki-course'),'math learning list');measure('spriki lessons '+width);
  await button('Начать курс');await wait(()=>d().querySelector('.spriki-lesson-view'),'lesson');measure('spriki lesson '+width);
  await route('spriki',{spriq_spriki_section_v1:'games'});await wait(()=>body().includes('Интеллектуальные мини-игры'),'games');
  await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Шахматы'),'chess');
  await wait(()=>d().querySelector('.chess-game'),'chess board');measure('chess '+width);
  const square=d().querySelector('button[aria-label^="Клетка"]')?.getBoundingClientRect();if(!square||Math.abs(square.width-square.height)>1.5)violations.push({label:'chess board proportions',width});
  await click(b=>b.classList.contains('segmented-btn')&&b.textContent.includes('Морской бой'),'battleship');
  await wait(()=>d().querySelector('.battleship-game'),'fleet board');measure('battleship '+width);
  if(width===320){
   await route('learning',{spriq_learning_section_v1:'code',spriq_code_nav_v1:JSON.stringify({hubTab:'languages',langId:null,langSubTab:null,topicTab:'theory'})});
   await click(b=>b.classList.contains('code-language-card')&&b.textContent.includes('Python'),'python projects');
   await click(b=>b.getAttribute('aria-label')==='Открыть мастер создания новой цели'||b.textContent.trim()==='Описать свою идею','pet project dialog');
   const modal=await wait(()=>d().querySelector('.tools-pet-dialog'),'modal visible');measure('project dialog '+width);
   const area=modal.querySelector('textarea');if(!area||area.getBoundingClientRect().width<120||!area.getAttribute('aria-label'))violations.push({label:'project dialog input',width});
   if(!modal.contains(d().activeElement))violations.push({label:'project dialog keyboard focus',width});
   d().activeElement.dispatchEvent(new (frame.contentWindow.KeyboardEvent)('keydown',{key:'Escape',bubbles:true}));
   await wait(()=>!d().querySelector('.tools-pet-dialog'),'keyboard closes modal');checks.push('project dialog Escape');
  }
 }
 await fetch('/__res',{method:'POST',body:JSON.stringify({ok:violations.length===0,checks:checks.length,violations})});
}catch(e){await fetch('/__res',{method:'POST',body:JSON.stringify({ok:false,checks:checks.length,violations,error:String(e),text:body().slice(0,500)})});}
</script>`;
let edge,server,timer;const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-tools-design-'));
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'tools-design-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__qa'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
 if(u==='/__res'){let raw='';for await(const c of req)raw+=c;res.end('ok');resolve(JSON.parse(raw));return;}
 if(u==='/api/auth/me'){res.setHeader('content-type','application/json');res.end('{"authenticated":false}');return;}
 if(u?.startsWith('/api/')){res.statusCode=503;res.setHeader('content-type','application/json');res.end('{}');return;}
 next();
 });}}]});await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__qa'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),120000);
 const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-tools-design-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
