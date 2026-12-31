// All built-in Computer Science chapters, including project/manual rubric and automatic feedback.
// Real app route on a fresh loopback origin and a disposable browser profile.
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
const puts = [];
let revision = 'v1', state = { mathSolved: 23, mathCorrect: 20 };
const user = { id: 7, username: 'Учебный профиль', avatarColor:'#0f766e', email:'fixture@example.invalid', isPro:false, role:'user' };
const html = `<!doctype html><meta charset="utf-8"><title>SPRIQ CS course regression</title><iframe id="app" style="width:390px;height:780px"></iframe><script type="module">
const checks=[]; const app=document.querySelector('#app');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label){const end=Date.now()+15000;while(Date.now()<end){const v=f();if(v)return v;await sleep(75);}throw Error('Timeout: '+label);}
const doc=()=>app.contentDocument;
const txt=()=>doc()?.body?.innerText??'';
const click=async (condition,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>el.getClientRects().length&&condition(el)),label);b.click();};
const check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};
try {
  app.src='/#/learning';
  await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Программирование'),'Open actual programming hub');
  const {CS_HUB_SECTIONS,getLessonsForSection}=await import('/src/data/cs/csHubCatalog.ts');
  const input=(el,val)=>{Object.getOwnPropertyDescriptor(app.contentWindow.HTMLInputElement.prototype,'value').set.call(el,val);el.dispatchEvent(new app.contentWindow.Event('input',{bubbles:true}));};
  const getCheck=()=>[...doc().querySelectorAll('button')].find(el=>el.textContent.trim()==='Проверить ответы');
  for(const section of CS_HUB_SECTIONS){
    await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes(section.title),section.title);
    const list=getLessonsForSection(section.id);
    for(const lesson of list){
      await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes(lesson.title),lesson.id);
      await wait(()=>doc().querySelector('#cs-drill')&&txt().includes(lesson.workshop.goal)&&txt().includes(lesson.workshop.walkthrough)&&txt().includes(lesson.extension.prompt),lesson.id+' contents');
      if(lesson.id==='cs_algo_bigo'||lesson.project){
        check(getCheck().disabled,lesson.id+' incomplete attempt stays pending');
        for(const [i,q] of lesson.quiz.entries()) await click(b=>b.closest('[role=group]')?.getAttribute('aria-labelledby')===lesson.id+'_'+i&&b.textContent===q.options[q.correctIndex],q.prompt);
        input(doc().querySelector('#cs-drill'),'999999');
        if(lesson.project){
          check(getCheck().disabled,lesson.id+' requires project review');
          const boxes=[...doc().querySelectorAll('section input[type=checkbox]')];
          if(boxes.length!==lesson.project.rubric.length) throw Error('Missing rubric');
          for(const box of boxes){box.click();await sleep(12);}
        }
        await wait(()=>!getCheck().disabled,'ready for checking');
        getCheck().click();
        await wait(()=>txt().includes('Короткий ответ пока неверен.'),'incorrect feedback');
        check(!txt().includes('Глава засчитана как освоенная!'),lesson.id+' wrong drill not mastered');
        input(doc().querySelector('#cs-drill'),lesson.workshop.drill.accepted[0]);
        await wait(()=>!getCheck().disabled&&!txt().includes('Короткий ответ пока неверен.'),'retry ready');
        getCheck().click();
        await wait(()=>txt().includes('Глава засчитана как освоенная!'),'mastered');
        check(txt().includes('Короткий ответ верен.'),lesson.id+' feedback and completion');
        const max=doc().documentElement.clientWidth;
        if(doc().documentElement.scrollWidth>max+1) throw Error(lesson.id+' overflows: '+[...doc().querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>max+1).slice(-12).map(el=>el.tagName+'.'+el.className+':'+el.textContent.slice(0,40)).join(' / '));
        check(true,lesson.id+' fits narrow viewport');
      }
      await click(b=>b.textContent.includes('К списку ('),'return to lessons');
    }
    check(true,section.id+': all '+list.length+' chapters accessible via curriculum');
    await click(b=>b.textContent.includes('К разделам программирования'),'return to hub');
  }
  await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(error){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),text:txt().slice(-1600)})});}
</script>`;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-cs-ui-test-'));
let edge, server, timeout;
try {
  server=await createServer({root, cacheDir:path.join(dir,'vite-cache'),logLevel:'error', server:{host:'127.0.0.1',hmr:false}, plugins:[{name:'fixture-api',configureServer(v){
    v.middlewares.use(async(req,res,next)=>{
      const url=req.url?.split('?')[0];const json=(v,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(v));};
      if(url==='/__smoke'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
      if(url==='/__stats'){json({puts:puts.length});return;}
      if(url==='/__result'){let body=''; for await(const part of req)body+=part;json({ok:true});resolveResult(JSON.parse(body));return;}
      if(url==='/api/auth/me'){json({authenticated:true,user});return;}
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
  timeout=setTimeout(()=>resolveResult({ok:false,error:'Browser timeout'}),120000);
  const outcome=await result;
  console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
} finally {
  clearTimeout(timeout);
  if(edge && edge.exitCode===null)edge.kill();
  if(server)await server.close();
  // Only remove the directory returned by mkdtemp in this run.
  const real=await fs.realpath(dir), temp=await fs.realpath(tmpdir());
  if(path.dirname(real)===temp && path.basename(real).startsWith('spriq-cs-ui-test-'))
    await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
