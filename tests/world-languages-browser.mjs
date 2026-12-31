// Fresh loopback origin and disposable headless browser profile. No personal data or production API.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser = process.env.SPRIQ_BROWSER || (process.platform === 'win32' ? path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe') : 'chromium');
const html = `<!doctype html><meta charset="utf-8"><title>SPRIQ world language curriculum smoke</title><iframe id="app" style="width:390px;height:780px"></iframe><script type="module">
const frame=document.querySelector('iframe'), doc=()=>frame.contentDocument, t=()=>doc()?.body?.innerText??'';
const checks=[], pause=()=>new Promise(r=>setTimeout(r,70));
async function wait(f,label){const end=Date.now()+18000;while(Date.now()<end){const v=f();if(v)return v;await pause();}throw Error('Timeout: '+label);}
const btn=async (match,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>!el.disabled&&el.getClientRects().length&&match(el)),label);b.click();await pause();};
const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
const post=v=>fetch('/__world_langs_result',{method:'POST',body:JSON.stringify(v)});
try{
// Smoke the real learner routes in a 390px viewport, on an unauthenticated local fixture.
  frame.src='/#/learning';
  await btn(b=>b.dataset.track==='languages'||(b.classList.contains('card-interactive')&&b.textContent.includes('Английский, немецкий')),'Language category');
  for(const [id,moduleName,exportName] of [['de','german','GERMAN_PACK'],['fr','french','FRENCH_PACK'],['es','spanish','SPANISH_PACK'],['zh','chinese','CHINESE_PACK']]){
    const p=(await import('/src/data/languages/'+moduleName+'Pack.ts'))[exportName];
    const first=p.units[0], last=p.units.at(-1), legacy=first.lessons[0];
    const oldKey='spriq_lang_prog_'+id+'_v1', srsKey='spriq_lang_srs_'+id+'_v1',word=p.themeVocab[0];
    localStorage.setItem(oldKey,JSON.stringify({completedLessons:{[legacy.id]:84},unlockedUnitIndex:1}));
    localStorage.setItem(srsKey,JSON.stringify({[word.id]:{reps:0,intervalDays:1,ease:2.5,dueAt:Date.now()-1e5,lapses:0}}));
    const bText=(v)=>btn(b=>b.textContent.trim()===v,id+' '+v);
    await btn(b=>b.classList.contains('card-interactive')&&b.textContent.includes(p.meta.name),id+' curriculum');
    const l=first.lessons.find(x=>x.id.endsWith('_respond'));
    await btn(b=>b.textContent.includes(l.title),id+' lesson');
    const [order,choice,speak]=l.exercises;
    for(const tok of order.tokens) await btn(b=>b.classList.contains('btn-secondary')&&b.textContent.trim()===tok,id+' '+tok);
    await bText('Проверить');await wait(()=>t().includes('Верно!'),id+' order feedback'); await bText('Далее');
    await bText(choice.options[choice.correctIndex]);await bText('Проверить');await wait(()=>t().includes('Верно!'),id+' choice feedback');await bText('Далее');
    await wait(()=>t().includes(speak.phrase),id+' phrase');await bText('Ответить текстом вместо микрофона');
    const typed=await wait(()=>doc().querySelector('[data-testid=world-typed-answer]'),id+' accessible text alternative');
    Object.getOwnPropertyDescriptor(frame.contentWindow.HTMLTextAreaElement.prototype,'value').set.call(typed,speak.phrase);
    typed.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));await pause();
    await bText('Проверить написание');await wait(()=>t().includes('Текстовый ответ принят'),id+' text answer distinct from speech');await bText('Далее');
    await wait(()=>t().includes('Урок завершён'),id+' finish');await bText('К курсу');
    const rec=()=>JSON.parse(localStorage.getItem(oldKey));check(rec().completedLessons[legacy.id]===84&&rec().completedLessons[l.id]===100&&rec().unlockedUnitIndex>=1,id+' existing progress survives new lesson');
    await bText('Практика');await btn(b=>b.textContent.trim().startsWith('Чтение ('),id+' readings');
    const sel=await wait(()=>doc().querySelector('label select'),id+' filter');sel.value=last.level;sel.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));await pause();
    const r=p.readings.find(x=>x.level===last.level&&x.id.includes('_field_'));
    for(const q of r.questions)await bText(q.options[q.correctIndex]);
    check(rec().completedReadings.includes(r.id),id+' advanced reading saved');
    await btn(b=>b.textContent.trim().startsWith('Диалоги ('),id+' dialogue');const dia=p.dialogues.find(x=>x.level===last.level&&x.id.includes('_field_'));check(t().includes(dia.lines[0].text),id+' advanced dialogue');
    await btn(b=>b.textContent.trim().startsWith('Письмо ('),id+' writings');await bText('Образец');
    const w=p.writings.find(x=>x.level===last.level&&x.id.includes('_field_'));check(t().includes(w.modelTranslationRu),id+' translated writing model');
    const f=doc().querySelector('textarea');Object.getOwnPropertyDescriptor(frame.contentWindow.HTMLTextAreaElement.prototype,'value').set.call(f,w.modelAnswer);f.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));await pause();await btn(b=>b.textContent.includes('Проверить по рубрике'),id+' check writing');
    check(rec().completedWritings.includes(w.id),id+' model passes writing form');
    const width=doc().documentElement.clientWidth;
    if(doc().documentElement.scrollWidth>width+1)throw Error('Overflow '+width+': '+JSON.stringify([...doc().querySelectorAll('body *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>width+1).map(e=>[e.tagName,e.className,e.textContent.slice(0,35),Math.round(e.getBoundingClientRect().right)]).slice(0,10)));
    check(true,id+' mobile reading/writing width');
    await btn(b=>b.textContent.trim().startsWith('Словарь ('),id+' vocabulary');await btn(b=>b.textContent.includes('Повторить по сроку (1)'),id+' review');
    await bText('Показать перевод');await bText('Хорошо');await wait(()=>t().includes('Повторение завершено'),id+' due queue');check(JSON.parse(localStorage.getItem(srsKey))[word.id].dueAt>Date.now(),id+' graded card rescheduled without unrelated cards');
    await bText('Все языки');
  }
  await post({ok:true,checks});
}catch(e){await post({ok:false,checks,error:String(e),screen:t().slice(0,2000)})}
</script>`;
let done;const result=new Promise(r=>done=r);let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-world-langs-'));
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'world-langs-browser-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__world_langs'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
 if(u==='/__world_langs_result'){let b='';for await(const part of req)b+=part;res.end('ok');done(JSON.parse(b));return;}
 if(u?.startsWith('/api/')){res.setHeader('content-type','application/json');res.end('{"authenticated":false}');return;}next();
 });}}]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__world_langs'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));timeout=setTimeout(()=>done({ok:false,error:'Browser timeout'}),70000);
 const out=await result;console.log(JSON.stringify(out,null,2));assert.equal(out.ok,true);
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-world-langs-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
