/** Real SPRIQ entry, fresh private Edge profile, controlled same-origin responses. No user account, microphone or model calls. */
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import assert from 'node:assert/strict';import {createServer} from 'vite';
const edge=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-guard-ui-'));
let p,ws,server;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await f();if(v)return v;}catch{}await sleep(100)}throw Error('Timeout: '+label);}
try{
 let counts={defense:0,notes:0};const draft='QA draft for the training screen.';
 const refusal=(res,why)=>{res.statusCode=422;res.setHeader('content-type','application/json');res.end(JSON.stringify({detail:{code:'ai_refused',reason:why,message:'UNTRUSTED_OUTPUT'}}));};
 server=await createServer({root:process.cwd(),cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'synthetic-guard-replies',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=req.url?.split('?')[0];if(!u?.startsWith('/api/'))return next();
   if(u==='/api/notes/generate'||u==='/api/defense/generate'){let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
     if(u.endsWith('/defense/generate')){counts.defense++;assert.equal(body.customPrompt,draft);refusal(res,'off_topic');return;}
     counts.notes++;if(counts.notes===1){assert.equal(body.rawText,draft);refusal(res,'unclear');return;}
     assert.equal(body.rawText,'Учебный пример: таблицы содержат строки и столбцы.');
     res.setHeader('content-type','application/json');res.end(JSON.stringify({engine:'local-rules',markdown:'# Работа с таблицей\nИсправленный учебный материал.',cards:[]}));return;
   }
   if(u==='/api/code/generate'){refusal(res,'unsafe');return;}
   res.statusCode=503;res.setHeader('content-type','application/json');res.end(JSON.stringify({detail:'Fixture: service offline'}));
 });}}]});await server.listen(0);
 p=spawn(edge,['--headless','--disable-gpu','--disable-extensions','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--window-size=1280,950','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/#/study_assistant'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'Edge page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let serial=0;const pending=new Map();ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(pending.has(r.id)){const cb=pending.get(r.id);pending.delete(r.id);r.error?cb.reject(Error(JSON.stringify(r.error))):cb.resolve(r.result)}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const exists=sel=>wait(()=>ev('!!document.querySelector('+JSON.stringify(sel)+')'),sel);
 const click=async(sel,txt='')=>wait(()=>ev('(()=>{const e=[...document.querySelectorAll('+JSON.stringify(sel)+')].find(e=>e.getClientRects().length&&!e.disabled&&e.textContent.includes('+JSON.stringify(txt)+'));if(!e)return false;e.scrollIntoView({block:"center"});e.click();return true;})()'),sel+' '+txt);
 const type=async(sel,val)=>{await exists(sel);await ev('(()=>{const e=document.querySelector('+JSON.stringify(sel)+');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(e,'+JSON.stringify(val)+');e.dispatchEvent(new Event("input",{bubbles:true}));})()');};
 await click('button.assistant-choice','Спринт-защита');await click('button','Свой вариант');await type('#defense-custom-prompt',draft);
 await click('[data-testid=defense-generate]');await exists('[data-testid=defense-request-issue]');
 assert.match(await ev('document.querySelector("[data-testid=defense-request-issue]").innerText'),/не относится/);
 assert.equal(await ev('document.querySelector("#defense-custom-prompt").value'),draft);assert.equal(counts.defense,1);
 assert.equal(await ev('document.body.innerText.includes("UNTRUSTED_OUTPUT")||document.body.innerText.includes("Новый разбор")'),false);
 await click('button.btn-secondary','Помощник в учёбе');await click('button.assistant-choice','Конспекты');
 await click('button','Из материала');await type('[data-testid=notes-source-input]',draft);await click('[data-testid=notes-generate]');
 await exists('[data-testid=notes-generator-error]');assert.match(await ev('document.querySelector("[data-testid=notes-generator-error]").innerText'),/Не удалось понять/);
 assert.equal(await ev('document.querySelector("[data-testid=notes-source-input]").value'),draft);assert.equal(counts.notes,1);
 await type('[data-testid=notes-source-input]','Учебный пример: таблицы содержат строки и столбцы.');await click('[data-testid=notes-generate]');
 await wait(()=>ev('!document.querySelector("[data-testid=notes-generator]")'),'corrected note accepted');assert.equal(counts.notes,2);
 const codeReason=await ev('(async()=>{const {requestGeneratedTask}=await import("/src/services/codeApi.ts");try{await requestGeneratedTask("python",{title:"Урок",level:"Начальный",taskPrompt:"SHOULD NOT FALL BACK"});return "missing";}catch(e){return e.code+":"+e.reason;}})()');
 assert.equal(codeReason,'ai_refused:unsafe');
 console.log('PASS actual SPRIQ navigation, custom defense prompt refusal/draft/no result, note refusal/draft/edit/resubmit, code generator refusal. No model or user data used.');
}finally{
 ws?.close();if(p&&p.exitCode===null)p.kill();await server?.close();
 const base=await fs.realpath(os.tmpdir()),target=await fs.realpath(dir);
 if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-guard-ui-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});
}
