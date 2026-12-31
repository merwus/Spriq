// Language studio responsive and accessible surfaces; actual app routes in an isolated Edge profile.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');

async function client(){
 const frame=document.querySelector('iframe'),d=()=>frame.contentDocument,w=()=>frame.contentWindow,txt=()=>d()?.body?.innerText??'';
 const checks=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const visible=e=>e&&e.getClientRects().length;
 const wait=async(f,label)=>{const end=Date.now()+18000;while(Date.now()<end){const v=f();if(v)return v;await sleep(50);}throw Error('Timeout: '+label)};
 const btn=async(match,label)=>{const b=await wait(()=>[...(d()?.querySelectorAll('button')??[])].find(x=>!x.disabled&&visible(x)&&(typeof match==='string'?x.textContent.trim()===match:match(x))),label??String(match));b.click();await sleep(80)};
 const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
 const set=async(el,value)=>{const ctor=el.tagName==='SELECT'?w().HTMLSelectElement:el.tagName==='TEXTAREA'?w().HTMLTextAreaElement:w().HTMLInputElement;Object.getOwnPropertyDescriptor(ctor.prototype,'value').set.call(el,value);el.dispatchEvent(new (w().Event)(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await sleep(120)};
 function contrast(el){
   const ctx=d().createElement('canvas').getContext('2d',{willReadFrequently:true});
   const chain=[];let node=el;while(node){chain.unshift(node);node=node.parentElement;}
   ctx.fillStyle=d().documentElement.dataset.theme==='dark'?'#101719':'#f7f8f4';ctx.fillRect(0,0,1,1);
   for(const node of chain){ctx.fillStyle=w().getComputedStyle(node).backgroundColor;ctx.fillRect(0,0,1,1);}
   const bg=ctx.getImageData(0,0,1,1).data;ctx.fillStyle=w().getComputedStyle(el).color;ctx.fillRect(0,0,1,1);const fg=ctx.getImageData(0,0,1,1).data;
   function lum(v){const c=[...v].slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];}
   return (Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05);
 }
 async function matrix(label,all=true){
   const themes=all?['light','dark']:['dark'];
   const widths=all?[320,390,1280]:[320];
   for(const theme of themes)for(const width of widths){
     frame.style.width=width+'px';d().documentElement.setAttribute('data-theme',theme);await sleep(90);
     const area=await wait(()=>d().querySelector('.language-workspace'),'language workspace');
     const cw=d().documentElement.clientWidth,sw=d().documentElement.scrollWidth;
     const overflow=[...area.querySelectorAll('*')].filter(e=>visible(e)&&e.getBoundingClientRect().right>cw+1&&w().getComputedStyle(e).position!=='fixed').map(e=>[e.tagName,e.className,Math.round(e.getBoundingClientRect().right),String(e.textContent).slice(0,40)]).slice(0,8);
     check(sw<=cw+1,label+' '+width+' '+theme+' no horizontal overflow'+(sw>cw+1?' '+JSON.stringify(overflow):''));
     const controls=[...area.querySelectorAll('button:not(:disabled)')].filter(visible);
     const short=controls.find(b=>b.getBoundingClientRect().height<38.8||b.getBoundingClientRect().width<32);
     check(!short,label+' '+width+' '+theme+' touch targets'+(short?' '+short.textContent+' '+short.getBoundingClientRect().width+'x'+short.getBoundingClientRect().height:''));
     const text=[...area.querySelectorAll('.btn-primary:not(:disabled), .lang-level, .lang-choice:not(:disabled), .lang-word-title, .lang-native, .lang-reply')].filter(e=>visible(e)&&e.textContent.trim());
     const low=text.find(e=>{const font=w().getComputedStyle(e),size=parseFloat(font.fontSize),bold=parseInt(font.fontWeight,10)>=700;return contrast(e)<(size>=24||bold&&size>=18.67?3:4.5)-.04});
     check(!low,label+' '+width+' '+theme+' key text contrast'+(low?' '+low.textContent.trim().slice(0,50)+' '+contrast(low).toFixed(2):''));
   }
   frame.style.width='390px';d().documentElement.setAttribute('data-theme','light');await sleep(70);
 }
 const route=()=>d().querySelector('.lang-course');
 const tab=async label=>btn(b=>b.classList.contains('segmented-btn')&&b.textContent.trim().startsWith(label),label);
 try{
   // Seed a separate learner with completed path entries so every step is accessible.
   const en=(await import('/src/data/englishCourseData.ts')).ENGLISH_UNITS;
   const englishLessons=en.flatMap(u=>u.lessons),allLanguages=[['en','Английский',englishLessons]];
   localStorage.setItem('spriq_english_progress_v1',JSON.stringify({completedLessons:Object.fromEntries(englishLessons.map(l=>[l.id,80])),unlockedUnitIndex:en.length-1}));
   for(const [id,n,name] of [['de','german','Немецкий'],['fr','french','Французский'],['es','spanish','Испанский'],['zh','chinese','Китайский']]){
     const p=Object.values(await import('/src/data/languages/'+n+'Pack.ts')).find(x=>x.meta?.id===id);
     const ls=p.units.flatMap(u=>u.lessons);allLanguages.push([id,name,ls]);localStorage.setItem('spriq_lang_prog_'+id+'_v1',JSON.stringify({completedLessons:Object.fromEntries(ls.map(l=>[l.id,80])),unlockedUnitIndex:p.units.length-1}));
   }
   frame.src='/#/learning';
   await btn(b=>b.dataset.track==='languages','Language category');
   await wait(()=>d().querySelectorAll('.lang-catalog-card').length===5,'Five language cards');await matrix('Catalog');
   for(const [id,name,lessons] of allLanguages){
     await btn(b=>b.classList.contains('lang-catalog-card')&&b.textContent.includes(name),name);
     await wait(route,id+' course');await matrix(id+' path');
     const firstRule=[...d().querySelectorAll('button')].find(b=>b.textContent.trim()==='Правила');
     firstRule.focus();firstRule.click();await wait(()=>d().querySelector('[role=dialog][aria-modal=true]'),id+' grammar modal');
     check(d().querySelector('[role=dialog]').contains(d().activeElement),id+' keyboard focus moves into modal');
     await matrix(id+' grammar modal',false);
     d().activeElement.dispatchEvent(new (w().KeyboardEvent)('keydown',{key:'Escape',bubbles:true,cancelable:true}));
     await wait(()=>!d().querySelector('[role=dialog]'),id+' Escape');check(d().activeElement===firstRule,id+' modal closes with Escape and restores focus');
     // Actual lesson screen. Select accessible authored first exercise.
     const first=lessons[0];await btn(b=>b.classList.contains('lang-lesson-card')&&b.textContent.includes(first.title),id+' first lesson');
     await wait(()=>d().querySelector('.lang-exercise'),id+' exercise');await matrix(id+' exercise');
     check(d().querySelector('.lang-exercise').contains(d().activeElement),id+' exercise has keyboard focus');
     await btn(b=>b.getAttribute('aria-label')==='Выйти из урока'||b.getAttribute('aria-label')==='Закрыть',id+' close');
     await wait(route,id+' restored path');
     for(const kind of ['listen','speak']){
       const l=lessons.find(x=>x.exercises[0]?.type===kind);
       if(l){
         await btn(b=>b.classList.contains('lang-lesson-card')&&b.textContent.includes(l.title),id+' '+kind);
         await wait(()=>d().querySelector('.lang-exercise'),id+' '+kind+' player');
         await matrix(id+' '+kind+' exercise',false);
         check(txt().includes(kind==='listen'?'Слушать':'Образец'),id+' '+kind+' action visible');
         await btn(b=>b.getAttribute('aria-label')==='Выйти из урока'||b.getAttribute('aria-label')==='Закрыть',id+' close '+kind);
       }
     }
     await tab('Словарь');await wait(()=>d().querySelector('.lang-word-card'),id+' vocabulary');
     await matrix(id+' vocabulary');
     await btn('Карточки SM-2',id+' flashcards');
     await wait(()=>d().querySelector('.lang-vocab-face'),id+' face');
     if(id==='en')d().querySelector('.lang-vocab-face').click();else await btn('Показать перевод');
     await wait(()=>d().querySelector('.lang-review-grid'),id+' rating controls');
     await matrix(id+' flashcard');
     await tab('Практика');await wait(()=>d().querySelector('.lang-practice-controls'),id+' practice');
     await btn(b=>b.textContent.trim().startsWith('Диалоги'),id+' dialogues');await wait(()=>d().querySelector('.lang-dialogue-turn'),id+' turns');
     await matrix(id+' dialogue');
     await btn(b=>b.textContent.trim().startsWith('Чтение ('),id+' reading');await wait(()=>d().querySelector('.lang-reading-copy'),id+' text');
     await matrix(id+' reading');
     await btn('Перевод');check(Boolean(d().querySelector('.lang-translation')),id+' reading translation toggles');
     await btn(b=>b.textContent.trim().startsWith('Письмо ('),id+' writing');
     await wait(()=>d().querySelector('.lang-write-body'),id+' textarea');
     const index=[...d().querySelectorAll('.lang-index button')];const initial=index[0].textContent;
     await set(d().querySelector('.lang-write-body'),'Temporary draft for UI test');
     if(index.length>1){index[1].click();await sleep(100);[...d().querySelectorAll('.lang-index button')].find(b=>b.textContent===initial).click();await sleep(100);check(d().querySelector('.lang-write-body').value==='Temporary draft for UI test',id+' writing draft retained when switching prompts');}
     await btn('Образец');await matrix(id+' writing');
     await tab('Грамматика');await wait(()=>d().querySelector('.lang-grammar-card'),id+' grammar');
     await matrix(id+' grammar');
     const q=d().querySelector('.lang-grammar input[type=search],.lang-grammar input[aria-label]');
     await set(q,'zzq-нет-такого-правила');await wait(()=>d().querySelector('.lang-empty'),id+' empty grammar result');await btn('Сбросить фильтры');check(Boolean(d().querySelector('.lang-grammar-card')),id+' grammar search resets');
     await btn('Все языки',id+' back to catalog');
     await wait(()=>d().querySelectorAll('.lang-catalog-card').length===5,id+' catalog restored');
   }
   await fetch('/__lang_ui_result',{method:'POST',body:JSON.stringify({ok:true,checks})});
 }catch(e){await fetch('/__lang_ui_result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(e),screen:txt().slice(0,1800)})});}
}
const html='<!doctype html><meta charset="utf-8"><title>SPRIQ language studio UI</title><iframe style="width:390px;height:780px;border:0"></iframe><script type="module">('+client.toString()+')()</script>';
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-lang-ui-'));let edge,server,timeout,finish;
const result=new Promise(r=>finish=r);
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'language-studio-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__lang_ui'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
 if(u==='/__lang_ui_result'){let raw='';for await(const chunk of req)raw+=chunk;res.end('ok');finish(JSON.parse(raw));return;}
 if(u?.startsWith('/api/')){res.setHeader('content-type','application/json');res.end('{"authenticated":false}');return;}next();
 });}}]});
 await server.listen(0);edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__lang_ui'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>finish({ok:false,error:String(e)}));
 timeout=setTimeout(()=>finish({ok:false,error:'Browser timeout'}),210000);
 const out=await result;console.log(JSON.stringify({ok:out.ok,count:out.checks?.length??0,recent:out.checks?.slice(-8),error:out.error,screen:out.screen},null,2));assert.equal(out.ok,true);
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-lang-ui-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
