// Real browser test of the exam curriculum with isolated profile and loopback origin.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
let resolveResult;
const result=new Promise(r=>{resolveResult=r;});
const html="<!doctype html><meta charset=\"utf-8\"><title>Exam lessons smoke</title><iframe id=\"app\" style=\"width:390px;height:780px\"></iframe><script type=\"module\">\nconst checks=[]; const app=document.querySelector('#app');\nconst sleep=ms=>new Promise(r=>setTimeout(r,ms));\nasync function wait(f,label){const end=Date.now()+15000;while(Date.now()<end){const v=f();if(v)return v;await sleep(70);}throw Error('Timeout: '+label);}\nconst doc=()=>app.contentDocument;\nconst txt=()=>doc()?.body?.innerText??'';\nconst click=async (condition,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>el.getClientRects().length&&condition(el)),label);b.click();};\nconst check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};\nconst key='spriq_authored_exam_attempts_v2';\ntry{\n  const old='ege_math_prof_practice2_v1_t1';\n  localStorage.setItem(key,JSON.stringify({[old]:{input:'7',correct:true}}));\n  app.src='/#/learning';\n  await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('ЕГЭ')&&b.textContent.includes('12 предметов'),'EGE section');\n  await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Русский')&&b.textContent.includes('Тем:'),'Russian subject');\n  await click(b=>b.textContent.trim()==='Учебные темы','Choose lessons');await click(b=>b.textContent.includes('Начать обучение'),'Start');\n  await wait(()=>txt().includes('Текст: смысл, тема, связь')&&txt().includes('Самостоятельная практика'),'Theory');\n  check(doc().querySelector('[aria-label=\"Урок\"]')!==null,'Author curriculum opens from Learning');\n  const example=doc().querySelector('[aria-label=\"Урок\"] details');\n  example.querySelector('summary').click();\n  check(example.open,'Worked example can be opened');\n  await click(b=>b.textContent.trim()==='Тема','Wrong choice');\n  await wait(()=>txt().includes('Пока неверно'),'Wrong feedback');\n  await click(b=>b.textContent.trim()==='Повторить задание','Retry');\n  await click(b=>b.textContent.trim()==='Тезис','Correct choice');\n  await click(b=>b.textContent.trim()==='следствие','Apply choice');\n  const area=await wait(()=>doc().querySelector('[aria-label=\"Урок\"] textarea'),'Open response');\n  Object.getOwnPropertyDescriptor(app.contentWindow.HTMLTextAreaElement.prototype,'value').set.call(area,'Союз но и местоимение он.');\n  area.dispatchEvent(new app.contentWindow.Event('input',{bubbles:true}));\n  await click(b=>b.textContent.trim()==='Сверить с образцом'&&!b.disabled,'Review');\n  await wait(()=>txt().includes('Все задания урока пройдены'),'Completion');\n  check(JSON.parse(localStorage.getItem(key))[old].correct===true,'Legacy practice attempt preserved');\n  check(JSON.parse(localStorage.getItem('spriq_exam_v3:'+JSON.stringify(['guest','ege','topics'])))['topic:ege:russian:text:3'].reviewed===true,'Topic attempt persisted');\n  check(doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,'No horizontal overflow at 390px');\n  app.contentWindow.location.reload();\n  await wait(()=>txt().includes('Текст: смысл, тема, связь')&&txt().includes('Все задания урока пройдены'),'Topic restored after reload');\n  check(true,'Lesson progress restored on reload');\n  await click(b=>b.textContent.trim()==='Все темы','All lessons');\n  await wait(()=>txt().includes('1 из 11 тем пройдено'),'Progress count');\n  await click(b=>b.textContent.trim()==='Пробные варианты','Mock mode');\n  await wait(()=>txt().includes('Начать полный вариант'),'Full mock entry');\n  check(true,'Full mock and curriculum are both reachable');\n  await click(b=>b.textContent.includes('Все разделы обучения'),'Learning');\n  await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('ОГЭ')&&b.textContent.includes('10 предметов'),'OGE section');\n  await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Математика')&&b.textContent.includes('Тем:'),'OGE maths');\n  await click(b=>b.textContent.trim()==='Учебные темы','Choose OGE lessons');await click(b=>b.textContent.includes('Начать обучение'),'OGE start');\n  await wait(()=>txt().includes('Числа, дроби и проценты'),'OGE lesson');\n  app.style.width='1280px';\n  await sleep(250);\n  check(doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,'No horizontal overflow at 1280px');\n  check(true,'OGE and EGE curricula separate');\n  await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});\n}catch(error){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),text:txt().slice(0,2000)})});}\n</script>";
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-exam-test-'));
let edge,server,timeout;
try{
  server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),optimizeDeps:{noDiscovery:true,include:['react','react-dom','react-dom/client','react/jsx-runtime','react/jsx-dev-runtime','lucide-react','chess.js']},logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'exam-test-api',configureServer(v){v.middlewares.use(async(req,res,next)=>{
    const url=req.url?.split('?')[0];const json=(value,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(value));};
    if(url==='/__exam-smoke'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
    if(url==='/__result'){let body='';for await(const part of req)body+=part;json({ok:true});resolveResult(JSON.parse(body));return;}
    if(url==='/api/auth/me'){json({authenticated:false});return;}
    if(url?.startsWith('/api/')){json({},503);return;}
    next();
  });}}]});
  await server.listen(0);
  edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__exam-smoke'],{windowsHide:true,stdio:'ignore'});
  edge.on('error',e=>resolveResult({ok:false,error:String(e)}));
  timeout=setTimeout(()=>resolveResult({ok:false,error:'Browser timeout'}),90000);
  const outcome=await result;
  console.log(JSON.stringify(outcome,null,2));
  assert.equal(outcome.ok,true);
}finally{
  clearTimeout(timeout);
  if(edge&&edge.exitCode===null)edge.kill();
  if(server)await server.close();
  const real=await fs.realpath(dir),temp=await fs.realpath(tmpdir());
  if(path.dirname(real)===temp&&path.basename(real).startsWith('spriq-exam-test-'))await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
