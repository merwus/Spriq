// Real browser smoke test on a fresh loopback origin and disposable browser profile.
// Requires Edge/Chrome (or SPRIQ_BROWSER) and the project dependencies. No real API or user DB.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser = process.env.SPRIQ_BROWSER || (process.platform === 'win32' ? path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe') : 'chromium');
let resolveResult;
const result = new Promise(r => { resolveResult = r; });
const privateDocs=new Map();let privateClock=0;
const puts = [];
let revision = 'v1', state = { mathSolved: 23, mathCorrect: 20 };
const user = { id: 7, username: 'Учебный профиль', avatarColor:'#0f766e', email:'fixture@example.invalid', isPro:false, role:'user' };
const html = `<!doctype html><meta charset="utf-8"><title>Spriq regression fixture</title><iframe id="app" style="width:390px;height:780px"></iframe><script type="module">
const checks=[]; const app=document.querySelector('#app');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label){const end=Date.now()+30000;while(Date.now()<end){const v=f();if(v)return v;await sleep(75);}throw Error('Timeout: '+label);}
const doc=()=>app.contentDocument;
const txt=()=>doc()?.body?.innerText??'';
const click=async (condition,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>el.getClientRects().length&&condition(el)),label);b.click();};
const check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);void fetch('/__smoke-progress',{method:'POST',body:JSON.stringify({label})}).catch(()=>{});};
try {
  const due=Date.now()-10000;
  const guestCard={id:'g',noteId:null,subject:'Гость',front:'Только гостевой вопрос',back:'Ответ',reps:0,intervalDays:1,ease:2.5,dueAt:due};
  localStorage.setItem('spriq_note_flashcards_v1',JSON.stringify([guestCard]));
  localStorage.setItem('spriq_private_v1:'+JSON.stringify(['account:7','flashcards','all']),JSON.stringify(['Первый','Второй','Третий'].map((front,i)=>({id:'smoke'+i,noteId:null,subject:'Тест',front,back:'Ответ',reps:0,intervalDays:1,ease:2.5,dueAt:i===2?due+86400000:due}))));
  app.src='/#/profile';
  await wait(()=>txt().includes('(23 задач)') && txt().includes('Серверная версия проверена.'),'account hydration');
  check((await (await fetch('/__stats')).json()).puts===0,'Startup does not write progress');
  const settings=await wait(()=>doc().querySelector('.study-sync-controls summary'),'material sync controls');settings.click();
  check(!(await (await fetch('/__stats')).json()).privateKeys.length,'No private document uploads without opt-in');
  await click(b=>b.textContent.includes('Включить синхронизацию материалов'),'opt-in');
  await wait(()=>txt().includes('Последняя сверка завершена'),'confirm private sync');
  const remote=(await (await fetch('/__stats')).json()).privateKeys;
  check(remote.length===1&&remote[0].includes('account:7'),'Only account flashcards uploaded, not guest records');
  await click(b=>b.textContent.includes('Приостановить на устройстве'),'disable private sync');
  await wait(()=>txt().includes('Только на этом устройстве'),'pause acknowledged');
  await click(b=>b.textContent.trim()==='Тёмная','Theme');
  await wait(()=>doc().documentElement.dataset.theme==='dark','Theme state');
  await sleep(900);
  check((await (await fetch('/__stats')).json()).puts===1,'Theme edit synced once');
  await click(b=>b.classList.contains('mobile-nav-btn')&&b.textContent.trim()==='Помощник','Assistant');
  await click(b=>b.textContent.includes('Конспекты')&&b.classList.contains('card-interactive'),'Notes');
  await click(b=>b.classList.contains('segmented-btn')&&b.textContent.includes('Карточки'),'Flashcards');
  check(!txt().includes('Только гостевой вопрос'),'Guest flashcards not visible in authenticated account');
  await click(b=>b.textContent.includes('Повторить (2)'),'Due session');
  for(const [i,title] of ['Первый','Второй'].entries()){
    await wait(()=>txt().includes('Проверено: '+i+' · Осталось: '+(2-i))&&txt().includes(title),'Card '+title);
    await click(b=>b.textContent.trim()==='Показать ответ','Show');
    await click(b=>b.textContent.includes('3 · Хорошо'),'Grade');
  }
  await wait(()=>txt().includes('Проверено карточек: 2 из 2'),'Completion');
  check(!txt().includes('Третий'),'Due queue ends without unrelated cards');
  check(doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,'No horizontal overflow at 390px');
  app.contentWindow.history.back();
  await wait(()=>app.contentWindow.location.hash==='#/profile'&&txt().includes('Профиль и настройки'),'Back');
  check(true,'Browser Back restores profile');
  const sb=await import('/src/services/codeSandbox.ts');
  const ref='SELECT module, ROUND(AVG(score), 1) FROM attempts GROUP BY module ORDER BY 2 DESC, module ASC';
  const sql=(q)=>sb.runSandboxCode('sql',q,'',{sqlSolution:ref});
  check((await sql(ref)).passedTest===true,'Correct SQL result accepted');
  check((await sql("SELECT 'sql'")).passedTest===false,'Substring-only SQL rejected');
  check((await sql(ref.replace('2 DESC','2 ASC'))).passedTest===false,'Wrong row order rejected');
  // Open saved real curriculum routes on the public Learning entry point.
  const seed = id => {
    localStorage.setItem('spriq_learning_section_v1','code');
    localStorage.setItem('spriq_selected_pet_project_v2:account%3A7',JSON.stringify({python:'py_celery_hub'}));
    localStorage.setItem('spriq_lang_addons_v2:account%3A7',JSON.stringify({python:['py_celery']}));
    localStorage.setItem('spriq_code_nav_v2:account%3A7',JSON.stringify({hubTab:'languages',langId:'python',langSubTab:'learn',selectedTopicId:id,topicTab:'theory',viewingPetProject:false}));
    app.src='/?fixture='+id+'#/learning';
  };
  seed('py_vars');
  await wait(()=>txt().includes('Как это работает')&&doc().querySelector('pre[aria-label="Учебный пример кода"]'),'authored core lesson');
  const prediction=[...doc().querySelectorAll('summary')].find(x=>x.textContent.includes('ожидаемый результат'));
  check(prediction&&!prediction.parentElement.open,'Worked example answer initially hidden');
  prediction.click();
  await wait(()=>txt().includes('Итого: 375 руб.'),'worked example reveal');
  check(true,'Authored example and expected result reachable');
  seed('py_closures_scope');
  await wait(()=>txt().includes('Инженерный сценарий: проверьте себя'),'mastery scenario');
  check(txt().includes('Два вызова фабрики счетчика'),'Mastery case attached');
  seed('py_celery_ex_err');
  await wait(()=>txt().includes('Повторы и идемпотентность')&&txt().includes('Задача интеграции'),'addon workshop');
  await click(b=>b.textContent.includes('Перейти к практике этапа'),'manual lab practice');
  const area=await wait(()=>doc().querySelector('#lab-answer-input'),'manual lab');
  const setter=Object.getOwnPropertyDescriptor(app.contentWindow.HTMLTextAreaElement.prototype,'value').set;
  setter.call(area,'Уникальный event_id; проверяю повтор задачи.');
  area.dispatchEvent(new app.contentWindow.Event('input',{bubbles:true}));
  await click(b=>b.textContent.includes('Сверить с разбором')&&!b.disabled,'reveal after attempt');
  await wait(()=>txt().includes('Я сверил решение'),'self assessment enabled');
  check(!txt().includes('Принято (SQLite WASM)'),'External integration not auto-graded');
  // Explicit approval from the disposable fixture learner, not a bypass in the app.
  app.contentWindow.confirm = () => true;
  await click(b=>b.textContent.includes('Я сверил решение'),'manual completion');
  await wait(()=>txt().includes('Автоматический запуск не выполнялся.'),'manual completion state');
  check(true,'Explicit lab self-assessment persisted');
  await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(error){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),text:txt().slice(0,1200)})});}
</script>`;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-browser-test-'));
let edge, server, timeout;
try {
  server=await createServer({root, cacheDir:path.join(dir,'vite-cache'), optimizeDeps:{noDiscovery:true,include:['react','react-dom','react-dom/client','react/jsx-runtime','react/jsx-dev-runtime']}, logLevel:'error', server:{host:'127.0.0.1',hmr:false}, plugins:[{name:'fixture-api',configureServer(v){
    v.middlewares.use(async(req,res,next)=>{
      const url=req.url?.split('?')[0];const json=(v,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(v));};
      if(url==='/__smoke'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
      if(url==='/__smoke-progress'){let body='';for await(const part of req)body+=part;console.log('Smoke:',JSON.parse(body).label);json({ok:true});return;}
      if(url==='/__stats'){json({puts:puts.length,privateKeys:[...privateDocs.keys()]});return;}
      if(url==='/__result'){let body=''; for await(const part of req)body+=part;json({ok:true});resolveResult(JSON.parse(body));return;}
      if(url==='/api/auth/me'){json({authenticated:true,user});return;}
      if(url==='/api/user/study'){
        if(req.method==='GET'){const after=Number(new URL(req.url,'http://fixture.invalid').searchParams.get('after'));json({userId:user.id,rows:[...privateDocs.values()].filter(r=>r.revision>after).sort((a,b)=>a.revision-b.revision),more:false});return;}
        let text='';for await(const part of req)text+=part;const v=JSON.parse(text);
        if(v.userId!==user.id||v.expected!==(privateDocs.get(v.key)?.revision??0)){json({},409);return;}
        privateDocs.set(v.key,{key:v.key,value:v.value,revision:++privateClock});json({userId:user.id,revision:privateClock});return;
      }
      if(url==='/api/user/progress'){
        if(req.method==='GET'){json({userId:user.id,progress:{state,updatedAt:revision}});return;}
        let body='';for await(const part of req)body+=part;const value=JSON.parse(body);
        if(value.userId!==user.id||value.expectedUpdatedAt!==revision){json({},409);return;}
        puts.push(value);state=value.state;revision='v'+(puts.length+1);json({updatedAt:revision});return;
      }
      if(url?.startsWith('/api/')){json({},503);return;}
      next();
    });
  }}]});
  await server.listen(0);
  const url='http://127.0.0.1:'+server.httpServer.address().port+'/__smoke';
  edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,url],{windowsHide:true,stdio:'ignore'});
  edge.on('error',e=>resolveResult({ok:false,error:String(e)}));
  timeout=setTimeout(()=>resolveResult({ok:false,error:'Browser timeout'}),180000);
  const outcome=await result;
  console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
} finally {
  clearTimeout(timeout);
  if(edge && edge.exitCode===null)edge.kill();
  if(server)await server.close();
  // Only remove the directory returned by mkdtemp in this run.
  const real=await fs.realpath(dir), temp=await fs.realpath(tmpdir());
  if(path.dirname(real)===temp && path.basename(real).startsWith('spriq-browser-test-'))
    await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
