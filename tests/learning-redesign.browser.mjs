// Real Learning route at 320/390/1280 with isolated profile and no real backend.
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
const result=new Promise(r=>resolveResult=r);
const html="<!doctype html><meta charset=\"utf-8\"><title>SPRIQ Learning Design</title><style>body{margin:0}iframe{display:block;border:0}</style><iframe id=\"app\" style=\"width:320px;height:930px\"></iframe><script type=\"module\">\nconst checks=[];const app=document.querySelector('#app');\nconst sleep=ms=>new Promise(r=>setTimeout(r,ms));\nasync function wait(f,label){const end=Date.now()+15000;while(Date.now()<end){const v=f();if(v)return v;await sleep(65);}throw Error('Timeout: '+label);}\nconst doc=()=>app.contentDocument;\nconst txt=()=>doc()?.body?.innerText??'';\nconst qs=s=>doc()?.querySelector(s);\nconst button=(f)=>[...(doc()?.querySelectorAll('button')??[])].find(el=>el.getClientRects().length&&f(el));\nconst click=async(f,label)=>{const b=await wait(()=>button(f),label);b.click();await sleep(120);};\nconst check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};\nconst label=(s)=>b=>b.textContent.trim()===s;\nasync function resize(w){app.style.width=w+'px';await sleep(180);}\nfunction fit(name){const el=doc().documentElement,w=el.clientWidth;if(el.scrollWidth>w+1)throw Error(name+' overflow '+el.scrollWidth+' > '+w+': '+[...doc().querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>w+1&&getComputedStyle(e).position!=='fixed').slice(-14).map(e=>e.tagName+'.'+e.className+':'+e.textContent.slice(0,20)).join(' / '));checks.push(name+' fits '+w+'px');}\nfunction layout(selector){const e=qs(selector);return e?app.contentWindow.getComputedStyle(e).gridTemplateColumns.split(' ').filter(Boolean).length:0;}\nasync function capture(name){await sleep(200);await fetch('/__capture',{method:'POST',body:JSON.stringify({name,width:parseInt(app.style.width),height:930})});}\ntry{\n  app.src='/#/learning';\n  await wait(()=>qs('.learning-track-grid'),'Learning hub');fit('Learning hub');check(qs('.learning-track-grid').children.length===5&&!!qs('.learning-track[data-track=digital]'),'Complete learning catalog');\n  check(qs('.learning-track').getBoundingClientRect().height>44,'Learning interaction touch-sized');await capture('learning-320');\n  await resize(1280);fit('Desktop learning hub');await capture('learning-1280');\n  await click(b=>b.dataset.track==='ege','EGE course');\n  await click(b=>b.classList.contains('exam-subject-card')&&b.textContent.includes('Русский'),'Russian subject');\n  await click(label('Учебные темы'),'Choose thematic learning');\n  await click(b=>b.textContent.includes('Начать обучение'),'Start EGE');\n  await wait(()=>qs('.exam-lesson-grid'),'Lesson split');\n  check(layout('.exam-lesson-grid')===2,'Desktop exam theory and practice columns');fit('Desktop exam lesson');await capture('exam-1280');\n  await resize(320);check(layout('.exam-lesson-grid')===1,'Mobile exam lesson stacks');fit('Mobile exam lesson');\n  await click(label('Тема'),'wrong answer');await wait(()=>qs('.exam-feedback.is-incorrect'),'Wrong feedback');check(qs('.exam-choice[data-answer-state=\"correct\"]')!==null,'Feedback highlights answer with explicit label');\n  await click(label('Повторить задание'),'retry');await click(label('Тезис'),'correct answer');\n  await wait(()=>qs('.exam-feedback.is-correct'),'Correct feedback');fit('Mobile feedback');\n  await click(b=>b.textContent.includes('Все разделы обучения'),'Learning');\n  await click(b=>b.dataset.track==='code','Programming');\n  await wait(()=>qs('.code-hub-feature'),'Programming hub');fit('Programming hub');\n  const {CS_HUB_SECTIONS}=await import('/src/data/cs/csHubCatalog.ts');\n  const algorithms=CS_HUB_SECTIONS.find(s=>s.id==='algorithms');\n  await click(b=>b.classList.contains('code-hub-card')&&b.textContent.includes(algorithms.title),'Algorithms');\n  await wait(()=>qs('.algo-visualizer'),'Visualizer');fit('Algorithm catalog');\n  await click(label('Сортировка'),'Sort');await click(b=>b.textContent.includes('Следующий шаг'),'Step');check(qs('.algo-step-note').textContent.includes('Шаг 2/'),'Visualization steps unchanged');\n  await click(label('BFS'),'Graph');check(qs('.algo-graph').getAttribute('viewBox')==='0 0 510 220','Graph scales rather than clipping');fit('Responsive graph');await capture('algorithm-320');\n  await click(b=>b.classList.contains('cs-lesson-row'),'CS chapter');await wait(()=>qs('#cs-drill'),'CS lesson');fit('CS chapter');\n  await click(b=>b.textContent.includes('К списку ('),'Return lessons');await click(b=>b.textContent.includes('К разделам программирования'),'Programming menu');\n  await click(b=>b.classList.contains('code-hub-feature'),'Language catalog');await wait(()=>qs('.code-language-card'),'Languages');fit('Language catalog');\n  await click(b=>b.classList.contains('code-language-card')&&b.textContent.includes('TypeScript'),'TypeScript');\n  await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Выбрать этот проект'),'Select project');fit('Language workspace');\n  await click(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Полный курс')&&b.textContent.includes('Обучение'),'Curriculum');\n  await wait(()=>qs('.code-curriculum'),'Curriculum list');fit('Programming curriculum');\n  await click(b=>b.classList.contains('code-topic-row')&&!b.classList.contains('code-project-row'),'First programming chapter');\n  await wait(()=>qs('.code-theory-sheet'),'Programming theory');fit('Programming theory');\n  await click(label('Практика'),'Practice');await wait(()=>qs('.route-practice .cm-editor'),'Practice editor');check(layout('.route-practice-grid')===1,'Mobile code editor stacks');fit('Mobile code practice');await capture('code-320');\n  const editor=qs('.route-practice .cm-content');check(editor.getAttribute('aria-label')==='Редактор кода','Editor accessible name');editor.focus();await sleep(50);check(qs('.cm-editor.cm-focused')!==null,'Editor receives keyboard focus');\n  await resize(390);fit('390px code practice');await resize(1280);check(layout('.route-practice-grid')===2,'Desktop assignment/editor split');fit('Desktop code practice');await capture('code-1280');\n  doc().documentElement.dataset.theme='dark';await sleep(200);fit('Dark code practice');await capture('code-dark-1280');\n  const stageId=qs('[data-testid=route-practice]').dataset.milestoneId;const plan=await app.contentWindow.eval(\"import('/src/data/projectRoutes/index.ts').then(m=>m.getProjectRoutesForLanguage('typescript').find(p=>p.milestones.some(s=>s.id===\"+JSON.stringify(stageId)+\")))\");const milestone=plan.milestones.find(s=>s.id===stageId);const view=editor.cmTile.root.view;view.dispatch({changes:{from:0,to:view.state.doc.length,insert:milestone.reference}});await click(b=>b.dataset.testid==='route-check','Verify real project stage');await wait(()=>qs('[data-testid=route-check-result]')?.dataset.status==='pass','Actual source verified');check(qs('[data-testid=route-check-result]').dataset.status==='pass','Real chosen project stage saved');\n  await click(b=>b.textContent.includes('К списку тем'),'Back to programming topics');await click(b=>b.classList.contains('segmented-btn')&&b.textContent.includes('Прогресс'),'Project progress');\n  await wait(()=>qs('[data-testid=route-schema]'),'Route schema');const addons=[...doc().querySelectorAll('details')].find(el=>el.querySelector('summary')?.textContent.includes('Дополнительные технологии курса'));check(!!addons,'Optional skill-tree access');addons.open=true;await wait(()=>qs('.skill-tree-node')?.getClientRects().length,'Skill tree');fit('Desktop skill tree');\n  await resize(320);check(app.contentWindow.getComputedStyle(qs('.skill-tree-edges')).display==='none','Mobile skill tree is a vertical accessible list');fit('Mobile skill tree');await capture('tree-320');\n  const file=[...doc().querySelectorAll('[data-file-origin=user] button.route-file-row')].find(b=>b.innerText.includes(milestone.path));check(!!file,'Project file selector available');const alternative=qs('[data-file-origin=missing] button.route-file-row');alternative.click();await sleep(100);check(!qs('[data-testid=route-source-code]'),'Missing source never masquerades as saved');file.focus();await fetch('/__route-key',{method:'POST'});await wait(()=>qs('[data-testid=route-source-code]')?.innerText===milestone.reference,'Keyboard selected actual source');check(txt().includes('Копировать код')&&file.getAttribute('aria-current')==='true','Space opens selected project file');fit('Mobile project file preview');\n  await click(b=>b.classList.contains('segmented-btn')&&b.textContent.includes('Продукт'),'Project product');await wait(()=>qs('.project-product'),'Product view');fit('Mobile product');\n  await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});\n}catch(error){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),text:txt().slice(0,1600)})});}\n</script>";
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-learn-redesign-'));
const captureDir=process.env.SPRIQ_CAPTURE_DIR;
if(captureDir)await fs.mkdir(captureDir,{recursive:true});
async function capture({name,width,height}){
  if(!captureDir)return;
  const [port]=String(await fs.readFile(path.join(dir,'DevToolsActivePort'))).split(/\r?\n/);
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const tab=tabs.find(t=>t.url.includes('/__learning-design')&&t.type==='page');
  const socket=new WebSocket(tab.webSocketDebuggerUrl);
  try{
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
    const response=new Promise((resolve,reject)=>socket.addEventListener('message',e=>{const message=JSON.parse(e.data);if(message.id===1){if(message.error)reject(Error(JSON.stringify(message.error)));else resolve(message.result.data);}},{once:true}));
    socket.send(JSON.stringify({id:1,method:'Page.captureScreenshot',params:{format:'png',clip:{x:0,y:0,width,height,scale:1},captureBeyondViewport:true}}));
    const data=await response;
    const filename=path.join(captureDir,name+'.png');
    await fs.writeFile(filename,Buffer.from(data,'base64'));console.log('Captured '+filename);
  }finally{socket.close();}
}
async function pressSpace(){
  const [port]=String(await fs.readFile(path.join(dir,'DevToolsActivePort'))).split(/\r?\n/);
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const tab=tabs.find(t=>t.url.includes('/__learning-design')&&t.type==='page');
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  try{
    await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
    let id=0;
    for(const type of ['rawKeyDown','char','keyUp']){
      const n=++id;
      await new Promise((ok,fail)=>{
        const listener=event=>{const message=JSON.parse(event.data);if(message.id!==n)return;ws.removeEventListener('message',listener);message.error?fail(Error(JSON.stringify(message.error))):ok();};
        ws.addEventListener('message',listener);
        ws.send(JSON.stringify({id:n,method:'Input.dispatchKeyEvent',params:{type,key:' ',code:'Space',windowsVirtualKeyCode:32,...(type==='char'?{text:' '}: {})}}));
      });
    }
  }finally{ws.close();}
}
let edge,server,timeout;
try{
  server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'learning-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
    const url=req.url?.split('?')[0];const json=(value,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(value));};
    if(url==='/__route-key'&&req.method==='POST'){await pressSpace();json({ok:true});return;}
    if(url==='/__learning-design'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
    if(url==='/__result'||url==='/__capture'){let body='';for await(const part of req)body+=part;const data=JSON.parse(body);
      if(url==='/__capture'){try{await capture(data);}catch(e){console.log('Capture skipped: '+e.message)}json({ok:true});return;}
      json({ok:true});resolveResult(data);return;}
    if(url==='/api/auth/me'){json({authenticated:false});return;}
    if(url?.startsWith('/api/')){json({},503);return;}
    next();
  });}}]});
  await server.listen(0);
  edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--window-size=1360,1020','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__learning-design'],{windowsHide:true,stdio:'ignore'});
  edge.on('error',e=>resolveResult({ok:false,error:String(e)}));
  timeout=setTimeout(()=>resolveResult({ok:false,error:'Browser timeout'}),120000);
  const outcome=await result;
  console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{
  clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
  const real=await fs.realpath(dir),temp=await fs.realpath(tmpdir());
  if(path.dirname(real)===temp&&path.basename(real).startsWith('spriq-learn-redesign-'))await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
