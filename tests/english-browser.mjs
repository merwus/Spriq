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
const html = `<!doctype html><meta charset="utf-8"><title>SPRIQ English curriculum smoke</title><iframe id="app" style="width:390px;height:780px"></iframe><script type="module">
const frame=document.querySelector('iframe'), doc=()=>frame.contentDocument, t=()=>doc()?.body?.innerText??'';
const checks=[], pause=()=>new Promise(r=>setTimeout(r,70));
async function wait(f,label){const end=Date.now()+18000;while(Date.now()<end){const v=f();if(v)return v;await pause();}throw Error('Timeout: '+label);}
const btn=async (match,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>!el.disabled&&el.getClientRects().length&&match(el)),label);b.click();await pause();};
const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
const post=v=>fetch('/__english_result',{method:'POST',body:JSON.stringify(v)});
try{
  // Simulate an existing learner; old results must still allow entry into the appended A0 case.
  const legacy={a0_l1:90,a0_l2:100,a0_l3:85,a0_l4:95,en_spk_a0:100};
  localStorage.setItem('spriq_english_progress_v1',JSON.stringify({completedLessons:legacy,unlockedUnitIndex:1}));
  frame.src='/#/learning';
  await btn(b=>b.dataset.track==='languages'||(b.classList.contains('card-interactive')&&b.textContent.includes('Английский, немецкий')),'Language category');
  await btn(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Английский'),'English');
  await wait(()=>t().includes('Практикум: Бейдж и нужная дверь'),'Integrated lesson');
  check(t().includes('Продолжить: Present Simple: мой день'),'Returning learner stays on their unlocked level');
  check(t().includes('Практикум: Как передать подтекст'), 'Path contains capstones from A0 through C2');
  await btn(b=>b.textContent.trim()==='Практика','Practice');
  const sel=await wait(()=>doc().querySelector('label select'),'Level filter');
  sel.value='C2';sel.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));await pause();
  await btn(b=>b.textContent.includes('Как передать подтекст'),'C2 dialogue');
  check(t().includes('That is a narrower claim.'),'C2 dialogue opens with original lines');
  await btn(b=>b.textContent.trim().startsWith('Чтение ('),'Reading lab');
  await btn(b=>b.textContent==='The context supports irony, though the written phrase admits literal praise.','Tone');
  await btn(b=>b.textContent==='A fully aired discussion would have changed the vote.','Evidence');
  await btn(b=>b.textContent==='Minutes record unanimous vote; some comments followed later','Headline');
  await wait(()=>JSON.parse(localStorage.getItem('spriq_en_readings_v1')||'[]').includes('en_studio_c2_read'),'Reading saved');
  check(true,'All three reading answers explained and completion saved');
  await btn(b=>b.textContent.includes('Улица, которая сменила не только имя'),'Two-source workshop');
  check(t().includes('Factory Approach') && t().includes('Orchard Lane'),'Two-source C2 workshop is available');
  await btn(b=>b.textContent.startsWith('Письмо ('),'Writing lab');
  await btn(b=>b.textContent.trim()==='Образец','Model answer');
  check(t().includes('News brief: No first prize'),'English writing model is visible');
  check(t().includes('Новость: на весенней выставке'),'Russian model translation is available');
  const field=doc().querySelector('textarea');const sample=(await import('/src/data/languages/englishExtraContent.ts')).ENGLISH_WRITINGS.find(x=>x.id==='en_studio_c2_write').modelAnswer;
  Object.getOwnPropertyDescriptor(frame.contentWindow.HTMLTextAreaElement.prototype,'value').set.call(field,sample);
  field.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));await pause();
  await btn(b=>b.textContent.includes('Проверить'),'Writing check');
  await wait(()=>JSON.parse(localStorage.getItem('spriq_en_writings_v1')||'[]').includes('en_studio_c2_write'),'Writing saved');
  check(true,'Model satisfies the real writing form');
  const width=doc().documentElement.clientWidth;
  const wide=[...doc().querySelectorAll('body *')].filter(el=>el.getClientRects().length&&el.getBoundingClientRect().right>width+1).map(el=>[el.tagName,el.className,Math.round(el.getBoundingClientRect().width),Math.round(el.getBoundingClientRect().right),String(el.textContent).slice(0,40)]).slice(0,15);
  if(doc().documentElement.scrollWidth>width+1)throw Error('Overflow '+width+': '+JSON.stringify(wide));
  check(true,'No horizontal overflow in practice at 390px');
  await btn(b=>b.textContent.trim()==='Путь','Course path');
  await btn(b=>b.textContent.includes('Практикум: Бейдж и нужная дверь'),'Open appended case');
  for(const a of ['В кабинет 6','Tom’s','Ким','10']){
    if(a==='10') await btn(b=>b.textContent.includes('Не могу слушать')||b.textContent.includes('Скрыть текст'),'Audio transcript');
    await btn(b=>[...b.querySelectorAll('span')].some(s=>s.textContent===a),'Answer '+a);
    await btn(b=>b.textContent.trim()==='Проверить','Check');
    await wait(()=>t().includes('Верно!'),'Answer feedback');
    await btn(b=>b.textContent.trim()==='Далее','Next');
  }
  for(const [en,ru] of [['badge','бейдж'],['room','комната; кабинет'],['green','зелёный']]){
    await btn(b=>b.textContent.trim()===en,'Match English');await btn(b=>b.textContent.trim()===ru,'Match Russian');
  }
  await wait(()=>t().includes('Верно!'),'Automatic pairs feedback');await btn(b=>b.textContent.trim()==='Далее','Finish');
  await wait(()=>t().includes('Сессия завершена'),'Completed case');
  const saved=JSON.parse(localStorage.getItem('spriq_english_progress_v1'));check(saved.completedLessons.en_studio_a0_case===100 && saved.completedLessons.a0_l1===90 && saved.unlockedUnitIndex>=1,'New capstone finished without resetting a legacy score or unlocked level');
  await btn(b=>b.textContent.trim()==='Вернуться к курсу','Exit completed case');
  await btn(b=>b.textContent.startsWith('Словарь ('),'Vocabulary');
  await btn(b=>b.textContent.trim().startsWith('B2')&&b.classList.contains('mono'),'B2 word bank');
  const search=await wait(()=>doc().querySelector('input[placeholder^="Поиск среди"]'),'Search bank');
  Object.getOwnPropertyDescriptor(frame.contentWindow.HTMLInputElement.prototype,'value').set.call(search,'armful');
  search.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));
  await wait(()=>t().includes('She carried an armful of folded towels upstairs.'),'Corrected entry');
  check(t().includes('охапка') && !t().includes('нагрудник'),'Real dictionary search returns corrected sense and authentic example');
  await post({ok:true,checks});
}catch(e){await post({ok:false,checks,error:String(e),screen:t().slice(0,2000)})}
</script>`;
let done;const result=new Promise(r=>done=r);let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-en-test-'));
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'en-browser-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__english'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
 if(u==='/__english_result'){let b='';for await(const part of req)b+=part;res.end('ok');done(JSON.parse(b));return;}
 if(u?.startsWith('/api/')){res.setHeader('content-type','application/json');res.end('{"authenticated":false}');return;}next();
 });}}]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__english'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));timeout=setTimeout(()=>done({ok:false,error:'Browser timeout'}),70000);
 const out=await result;console.log(JSON.stringify(out,null,2));assert.equal(out.ok,true);
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-en-test-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
