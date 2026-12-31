// Integration check through the real authoring route on isolated local Vite + Headless Edge.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser = process.env.SPRIQ_BROWSER || (process.platform === 'win32' ? path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe') : 'chromium');
const html = `<!doctype html><meta charset="utf-8"><title>SPRIQ template wizard</title><iframe style="width:390px;height:780px"></iframe><script type="module">
const frame=document.querySelector('iframe'), doc=()=>frame.contentDocument, t=()=>doc()?.body?.innerText??'';
const checks=[], pause=()=>new Promise(r=>setTimeout(r,80));
async function wait(f,label){const end=Date.now()+20000;while(Date.now()<end){const v=f();if(v)return v;await pause();}throw Error('Timeout: '+label);}
const btn=async(match,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>!el.disabled&&el.getClientRects().length&&match(el)),label);b.click();await pause();};
const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
const post=v=>fetch('/__wizard_result',{method:'POST',body:JSON.stringify(v)});
const drafts=()=>Object.keys(localStorage).filter(key=>key.startsWith('spriq_course_draft_v2_guest_')).map(key=>JSON.parse(localStorage.getItem(key)));
const field=label=>[...(doc().querySelectorAll('section[aria-label="Шаблоны программ"] label'))].find(x=>x.textContent.includes(label))?.querySelector('input,textarea');
const fill=(node,text)=>{Object.getOwnPropertyDescriptor(node.tagName==='TEXTAREA'?frame.contentWindow.HTMLTextAreaElement.prototype:frame.contentWindow.HTMLInputElement.prototype,'value').set.call(node,text);node.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));};
const noOverflow=()=>{
 const width=doc().documentElement.clientWidth;
 const wide=[...doc().querySelectorAll('body *')].filter(el=>el.getClientRects().length&&el.getBoundingClientRect().right>width+1).map(el=>[el.tagName,el.className,Math.round(el.getBoundingClientRect().right),String(el.textContent).slice(0,40)]).slice(0,12);
 if(doc().documentElement.scrollWidth>width+1)throw Error('Overflow '+width+': '+JSON.stringify(wide));
};
try {
 frame.src='/#/custom_courses';
 await btn(b=>b.dataset.testid==='studio-open','Author studio');
 await btn(b=>b.textContent.includes('Создать по шаблону'),'Template wizard');
 check(doc().querySelectorAll('section[aria-label="Шаблоны программ"] button[aria-pressed]').length===8,'All eight choices rendered in the actual studio');
 check(drafts().length===0,'Opening the wizard does not create records');
 await btn(b=>b.textContent.trim()==='Назад','Cancel wizard');
 check(drafts().length===0&&!doc().querySelector('section[aria-label="Шаблоны программ"]'),'Cancel does not create drafts');
 await btn(b=>b.textContent.includes('Создать по шаблону'),'Reopen template wizard');
 await btn(b=>b.textContent.includes('Языковой практикум')&&b.hasAttribute('aria-pressed'),'Language choice');
 const title=await wait(()=>field('Название новой программы'),'Template fields');
 check(doc().activeElement?.tagName==='H3','After choosing, keyboard focus reaches the template form heading');
 check(drafts().length===0,'Selecting a template does not save it');
 fill(title,'Мой языковой маршрут');
 fill(field('Результаты обучения'),'Спросить дорогу\\nУточнить время');await pause();
 const moduleDetails=doc().querySelector('section[aria-label="Шаблоны программ"] details');
 moduleDetails.querySelector('summary').click();await pause();
 fill(field('Цель модуля 1'),'Сформулировать вопрос о нужной двери.');await pause();
 await btn(b=>b.textContent.includes('Микрокурс')&&b.hasAttribute('aria-pressed'),'Micro choice');
 await btn(b=>b.textContent.includes('Языковой практикум')&&b.hasAttribute('aria-pressed'),'Back to Language');
 check(field('Название новой программы').value==='Мой языковой маршрут','Switching templates retains unsaved form changes');
 noOverflow();check(true,'Template picker fits the 390px mobile route');
 await btn(b=>b.textContent.trim()==='Создать черновик','Confirm draft creation');
 await wait(()=>doc().querySelector('[data-testid="studio-editor"]'),'Real editor opens');
 const first=await wait(()=>drafts().find(d=>d.course.title==='Мой языковой маршрут'),'Saved draft');
 check(first.course.status==='draft'&&first.course.visibility==='private'&&!first.course.hasPublishedVersion,'Explicit creation yields only a private draft');
 check(first.course.objectives.length===2&&first.course.modules[0].goal==='Сформулировать вопрос о нужной двери.','Customized goals reach the real studio draft');
 check(first.course.modules.length===3&&first.course.modules.every(m=>m.steps.length>=3),'Complete editable route from template reaches studio');
 await btn(b=>b.dataset.testid==='studio-back','Return to studio list');
 await btn(b=>b.textContent.includes('Создать по шаблону'),'Open second time');
 await btn(b=>b.textContent.includes('Курс программирования')&&b.hasAttribute('aria-pressed'),'Coding choice');
 await btn(b=>b.textContent.trim()==='Создать черновик','Create second course');
 const second=await wait(()=>drafts().find(d=>d.course.id!==first.course.id),'Second draft persisted');
 check(drafts().length===2&&drafts().find(d=>d.course.id===first.course.id).course.title==='Мой языковой маршрут','Creating second program preserves the first');
 const ids=c=>[c.id,...c.modules.flatMap(m=>[m.id,...m.steps.flatMap(s=>[s.id,...(s.questions??[]).map(q=>q.id)])])];
 check(ids(first.course).every(id=>!ids(second.course).includes(id)),'Fresh IDs throughout courses, modules, steps and assessment questions');
 const sandbox=await import('/src/services/codeSandbox.ts');
 const codeSteps=second.course.modules.flatMap(m=>m.steps).filter(s=>s.type==='code');
 const solutions=[codeSteps[0].starterCode+'\\nconsole.log(orders.filter(o=>o.paid).map(o=>o.name).join(","));',codeSteps[1].starterCode.replace('// верните сумму price оплаченных заказов','return orders.filter(o=>o.paid).reduce((s,o)=>s+o.price,0);')];
 for(let i=0;i<codeSteps.length;i++){
   const result=await sandbox.runSandboxCode('javascript',solutions[i],codeSteps[i].expectedOutput);
   check(result.ok&&result.passedTest===true,'Real sandbox accepts correct coding-template step '+(i+1));
 }
 await post({ok:true,checks});
}catch(e){await post({ok:false,checks,error:String(e),screen:t().slice(0,3000)})}
</script>`;
let done;const result=new Promise(r=>done=r);let edge,server,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-template-test-'));
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'template-browser-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__wizard'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
 if(u==='/__wizard_result'){let b='';for await(const part of req)b+=part;res.end('ok');done(JSON.parse(b));return;}
 if(u?.startsWith('/api/')){res.setHeader('content-type','application/json');if(u==='/api/auth/me'){res.end('{"authenticated":false}');return;}res.statusCode=503;res.end('{}');return;}next();
 });}}]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__wizard'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));timeout=setTimeout(()=>done({ok:false,error:'Browser timeout'}),80000);
 const out=await result;console.log(JSON.stringify(out,null,2));assert.equal(out.ok,true);
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-template-test-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
