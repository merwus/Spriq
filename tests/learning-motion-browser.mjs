// Real Learning route motion: isolated Edge, fixture API, no persistent user data.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,label,ms=16000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await fn();if(v)return v;}catch{}await sleep(45);}throw Error('Timeout: '+label);}
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-learning-motion-'));
let edge,server,ws;
try{
  server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'learning-motion-fixture',configureServer(v){v.middlewares.use((req,res,next)=>{
    const url=req.url?.split('?')[0];if(url==='/__learning_motion'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><title>Learning Motion</title>');return;}
    if(url?.startsWith('/api/')){res.statusCode=url==='/api/auth/me'?200:503;res.setHeader('content-type','application/json');res.end(JSON.stringify(url==='/api/auth/me'?{authenticated:false}:{}));return;}next();
  });}}]});
  await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
  edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,origin+'/__learning_motion'],{windowsHide:true,stdio:'ignore'});
  const port=await wait(async()=> (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
  const page=await wait(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'Edge page');
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let id=0;const commands=new Map();
  ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(commands.has(r.id)){const {resolve,reject}=commands.get(r.id);commands.delete(r.id);r.error?reject(Error(JSON.stringify(r.error))):resolve(r.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;commands.set(key,{resolve,reject});ws.send(JSON.stringify({id:key,method,params}));});
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const exists=selector=>wait(()=>ev(`!!document.querySelector(${JSON.stringify(selector)})`),selector);
  const click=async(selector,text='')=>{await wait(()=>ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(x=>x.getClientRects().length&&!x.disabled&&x.textContent.includes(${JSON.stringify(text)}));if(!e)return false;e.scrollIntoView({block:'nearest'});e.click();return true;})()`),selector+' '+text);};
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.learningMotionEvents=[];for(const type of ['animationstart','transitionrun'])document.addEventListener(type,e=>{if(window.learningMotionEvents.length<1200){window.learningMotionEvents.push({type,name:e.animationName||e.propertyName,cls:typeof e.target.className==='string'?e.target.className:'',time:performance.now()})}},true);`});
  let checks=0;const reports=[];
  for(const [width,height,theme,reduced] of [[1280,900,'light',false],[390,844,'dark',false],[320,760,'light',true]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduced?'reduce':'no-preference'}]});
    await send('Page.navigate',{url:origin+'/__learning_motion'});await wait(()=>ev("location.pathname==='/__learning_motion'&&document.readyState==='complete'"),'fixture');
    await ev(`localStorage.clear();localStorage.setItem('spriq_app_state_v1',JSON.stringify({theme:${JSON.stringify(theme)}}));true`);
    await send('Page.navigate',{url:origin+'/?learningMotion='+width+'#/learning'});
    await exists('.learning-track-grid');
    const fit=async(label)=>{const result=await ev(`(()=>{const e=document.documentElement;return {scroll:e.scrollWidth,width:e.clientWidth}})()`);assert.ok(result.scroll<=result.width+1,label+' horizontal overflow');checks++;};
    const style=async(selector)=>{await exists(selector);return ev(`(()=>{const s=getComputedStyle(document.querySelector(${JSON.stringify(selector)}));return {animation:s.animationName,duration:Math.round(parseFloat(s.animationDuration)*1000),properties:s.transitionProperty,transitionDuration:s.transitionDuration}})()`);};
    const animated=async(selector,name,duration)=>{const got=await style(selector);if(reduced){assert.equal(got.animation,'none',selector+' reduced animation');}else{assert.equal(got.animation,name,selector+' animation');assert.equal(got.duration,duration,selector+' duration');await sleep(65);}checks++;};
    await animated('.learning-track-grid .learning-track','spriqEnter',300);
    await animated('.learning-track-grid .learning-track-art','learningArtArrive',660);await fit('hub');
    assert.equal(await ev("(()=>{const card=document.querySelector('button[data-track=ege]');card.focus();return document.activeElement===card&&[...document.querySelectorAll('.learning-track-grid>button')].length===5})()"),true);checks++;
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    await exists('.exam-subject-card');await click('.exam-subject-card','\u0420\u0443\u0441\u0441\u043a\u0438\u0439');
    await click('button','Учебные темы');await exists('.learning-course-summary');
    const progress=await ev(`(()=>{const p=document.querySelector('.learning-course-summary progress'),fill=document.querySelector('.learning-course-summary .learning-progress-fill'),s=getComputedStyle(fill);return {ratio:p.value/p.max,visible:new DOMMatrixReadOnly(s.transform).a,transition:s.transitionProperty,seconds:s.transitionDuration,accessible:!!p.getAttribute('aria-label')}})()`);
    assert.ok(progress.accessible&&Math.abs(progress.visible-progress.ratio)<.001);if(!reduced)assert.equal(progress.transition,'transform');else assert.equal(progress.seconds,'0s');checks++;
    await click('.learning-course-summary button.btn-primary');await animated('.exam-theory','spriqEnter',300);await fit('exam lesson');
    await click('.exam-example summary');await animated('.exam-example details[open] > p','spriqReveal',240);
    await click('.exam-choice','\u0422\u0435\u043c\u0430');await animated('.exam-feedback.is-incorrect','spriqReveal',150);
    await click('.exam-feedback button');await click('.exam-choice','\u0422\u0435\u0437\u0438\u0441');await animated('.exam-feedback.is-correct','spriqReveal',150);await fit('exam feedback');
    await click('.learning-back button');await click('button[data-track=code]');await animated('.code-hub-feature','spriqEnter',300);
    // Real algorithm state transition with stable chart geometry.
    const algoTitle=await ev("import('/src/data/cs/csHubCatalog.ts').then(m=>m.CS_HUB_SECTIONS.find(s=>s.id==='algorithms').title)");
    await click('.code-hub-card',algoTitle);await exists('.algo-visualizer');await click('.algo-visualizer button','\u0421\u043e\u0440\u0442\u0438\u0440\u043e\u0432\u043a\u0430');
    await animated('.algo-visualizer .learning-state-enter','spriqReveal',240);
    const before=await ev("[...document.querySelectorAll('.algo-sort-bar')].map(e=>({h:e.offsetHeight,scale:e.style.transform}))");
    for(let i=0;i<5;i++){await click('.algo-visualizer button','\u0421\u043b\u0435\u0434\u0443\u044e\u0449\u0438\u0439 \u0448\u0430\u0433');await sleep(55);}
    const after=await ev("[...document.querySelectorAll('.algo-sort-bar')].map(e=>({h:e.offsetHeight,scale:e.style.transform}))");
    assert.ok(before.every((bar,i)=>bar.h===after[i].h)&&before.some((bar,i)=>bar.scale!==after[i].scale),'stable sort geometry with changing scale');
    const sortStyle=await style('.algo-sort-bar');if(!reduced){assert.ok(sortStyle.properties.includes('transform')&&!sortStyle.properties.includes('height'));}else assert.equal(sortStyle.transitionDuration,'0s');checks++;
    await click('.algo-visualizer button','BFS');await exists('.algo-graph');await fit('algorithm graph');
    await click('.cs-lesson-row');await animated('.cs-lesson-sheet','spriqReveal',240);await click('button.cs-quiz-option');
    assert.equal(await ev("document.querySelector('button.cs-quiz-option').getAttribute('aria-pressed')"),'true');checks++;
    // Existing editor must not be remounted by typing or selection feedback.
    await click('button','\u041a \u0441\u043f\u0438\u0441\u043a\u0443 (');await click('button','\u041a \u0440\u0430\u0437\u0434\u0435\u043b\u0430\u043c \u043f\u0440\u043e\u0433\u0440\u0430\u043c\u043c\u0438\u0440\u043e\u0432\u0430\u043d\u0438\u044f');
    const designTitle=await ev("import('/src/data/cs/csHubCatalog.ts').then(m=>m.CS_HUB_SECTIONS.find(s=>s.id==='system_design').title)");
    await click('.code-hub-card',designTitle);await exists('.load-calculator');
    const previousLoad=await ev("document.querySelector('.load-calculator-results strong').textContent");
    await ev("(()=>{const e=document.querySelector('.load-calculator-inputs input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'6');e.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
    await wait(()=>ev(`document.querySelector('.load-calculator-results strong').textContent!==${JSON.stringify(previousLoad)}`),'calculator result changed');
    await animated('.load-calculator-results strong','spriqReveal',150);await fit('load calculator');
    await click('button','\u041a \u0440\u0430\u0437\u0434\u0435\u043b\u0430\u043c \u043f\u0440\u043e\u0433\u0440\u0430\u043c\u043c\u0438\u0440\u043e\u0432\u0430\u043d\u0438\u044f');await click('.code-hub-feature');await click('.code-language-card','TypeScript');
    await click('[data-testid="code-goal-default:typescript"]');await click('.card-interactive','\u041f\u043e\u043b\u043d\u044b\u0439 \u043a\u0443\u0440\u0441');await exists('.code-curriculum');
    await click('button.code-topic-row:not(.code-project-row)');await animated('.code-theory-sheet','spriqReveal',240);await click('button.segmented-btn','\u041f\u0440\u0430\u043a\u0442\u0438\u043a\u0430');
    await animated('.code-practice-shell','spriqReveal',240);await exists('.cm-content');
    await ev("window.originalEditor=document.querySelector('.cm-editor');document.querySelector('.cm-content').focus();true");await send('Input.insertText',{text:'// motion fixture'});await sleep(70);
    assert.equal(await ev("window.originalEditor===document.querySelector('.cm-editor')&&document.querySelector('.cm-content').textContent.includes('// motion fixture')"),true);checks++;await fit('code practice');
    await ev("document.querySelector('.code-mode-picker:not([open])>summary')?.click()");await click('.code-mode-segment button:not([aria-pressed=true])');await animated('.code-practice-instructions','spriqReveal',240);assert.equal(await ev("window.originalEditor===document.querySelector('.cm-editor')"),true);checks++;
    await click('button','\u041a \u0441\u043f\u0438\u0441\u043a\u0443 \u0442\u0435\u043c');await click('button.segmented-btn','\u041f\u0440\u043e\u0433\u0440\u0435\u0441\u0441');await animated('.project-schema','spriqReveal',240);
    await click('.project-file-row[role=button]:not([aria-current=true])');await animated('.project-file-preview','spriqReveal',240);
    assert.ok(await ev("!!document.querySelector('.project-file-row[aria-current=true]')"));checks++;await fit('project preview');
    await click('button.segmented-btn','\u041f\u0440\u043e\u0434\u0443\u043a\u0442');await animated('.project-product','spriqReveal',240);await fit('project product');

    await sleep(350);
    const eventState=await ev(`(()=>{const root=document.querySelector('.learning-workspace');const events=window.learningMotionEvents.filter(e=>e.type==='animationstart'&&/spriq/.test(e.name));return {events:events.map(e=>({name:e.name,cls:e.cls})),persistent:root.getAnimations({subtree:true}).filter(a=>a.playState==='running'&&a.effect?.getTiming().iterations===Infinity).length}})()`);
    assert.equal(eventState.persistent,0,'no persistent learning animations');if(reduced)assert.equal(eventState.events.length,0);else {assert.ok(eventState.events.some(e=>e.cls.includes('exam-feedback')),'actual response animation event');assert.ok(eventState.events.some(e=>e.cls.includes('learning-track')),'actual course tile entrance animation event');assert.ok(eventState.events.some(e=>e.cls.includes('code-practice-shell')),'actual practice state animation event');assert.ok(eventState.events.some(e=>e.cls.includes('project-file-preview')),'actual project file animation event');}checks++;
    reports.push({width,theme,reduced,events:eventState.events.length,persistent:eventState.persistent});console.log('Learning motion verified at '+width+'px ('+(reduced?'reduced':'normal')+')');
  }
  console.log(JSON.stringify({checks,reports},null,2));
}finally{
  ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
  const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-learning-motion-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
