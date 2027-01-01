/** Real learner UI, isolated local browser profile. Model results/refusals are
 * synthetic. No real accounts, microphone/audio, model or external APIs used.
 * Set SPRIQ_URL to a running loopback SPRIQ server; SPRIQ_BROWSER to Chromium. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const base=new URL(process.env.SPRIQ_URL||'http://localhost:5173');
if(!['localhost','127.0.0.1','[::1]'].includes(base.hostname))throw Error('Local test server required.');
const executable=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-refusal-qa-'));
const delay=n=>new Promise(r=>setTimeout(r,n));
const check=(condition,label)=>{assert.ok(condition,label);console.log('PASS:',label);};
const until=async(fn,label,ms=20000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await fn())return;await delay(60)}throw Error('Timeout: '+label);};
let edge,socket;
try{
  edge=spawn(executable,['--headless','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run','--disable-dev-shm-usage','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,...(process.env.SPRIQ_CHROMIUM_NO_SANDBOX==='1'?['--no-sandbox']:[]),'about:blank'],{stdio:'ignore',windowsHide:true});
  let port;await until(async()=>{try{port=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];return port}catch{return false}},'Edge ready');
  const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',fail,{once:true})});
  let sequence=0;const inflight=new Map(),errors=[];
  socket.addEventListener('message',evt=>{const x=JSON.parse(evt.data);if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.text);const r=inflight.get(x.id);if(r){inflight.delete(x.id);x.error?r.fail(Error(x.error.message)):r.ok(x.result)}});
  const cdp=(method,params={})=>new Promise((ok,fail)=>{const id=++sequence;inflight.set(id,{ok,fail});socket.send(JSON.stringify({id,method,params}))});
  const js=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Network.setBypassServiceWorker',{bypass:true});
  const bootstrap=()=>{
    window.qa={mentor:0,turns:0,spoken:0,mic:0};
    const original=window.fetch.bind(window);
    const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
    const frame=(event,data)=>'event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n';
    const refused=reason=>({code:'ai_refused',reason,message:'Fixture: localized by client.'});
    const status={available:true,engine:'llama.cpp',profiles:{quality:{available:true,ready:true,model:'fixture'},fast:{available:true,ready:true,model:'fixture-fast'}},supportedLocales:['en-US','en-GB'],scenarios:['daily','cafe','travel','free'],levels:['A0','A1','A2','B1','B2','C1','C2'],limits:{maxMessages:13,maxMessageChars:500,maxHistoryChars:3500,maxJsonBytes:24576,maxOutputChars:700}};
    if(navigator.mediaDevices)Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{window.qa.mic++;throw Error('No microphone for this test');}});
    window.fetch=async (input,opts)=>{
      const url=new URL(typeof input==='string'?input:input.url,location.href);
      if(!url.pathname.startsWith('/api/'))return original(input,opts);
      if(url.pathname==='/api/code/mentor'){
        window.qa.mentor++;
        return window.qa.mentor===1?json({detail:refused('unclear')},422):json({engine:'local-ai',reply:'Проверьте границу на пустом списке.',model:'QA'});
      }
      if(url.pathname==='/api/conversation/status')return json(status);
      if(url.pathname==='/api/conversation/warmup')return json({ok:true});
      if(url.pathname==='/api/conversation/turn'){
        window.qa.turns++;
        const body=JSON.parse(opts.body);
        const text=window.qa.turns===1?'Hello!':'Welcome back!';
        const content=window.qa.turns===2 ?
          frame('error',refused('unclear'))+frame('end',{ok:false}) :
          frame('delta',{text,reviewed:true})+frame('done',{text,locale:body.locale,profile:body.profile||'quality',reviewed:true})+frame('end',{ok:true});
        return new Response(content,{headers:{'Content-Type':'text/event-stream'}});
      }
      if(url.pathname==='/api/speech/synthesize')window.qa.spoken++;
      return json({},503);
    };
  };
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'('+bootstrap.toString()+')()'});
  await cdp('Page.navigate',{url:base.origin+'/#/learning'});
  const el=id=>'[data-testid='+JSON.stringify(id)+']';
  const query=s=>'document.querySelector('+JSON.stringify(s)+')';
  const wait=async(expression,label)=>until(()=>js(expression),label);
  const click=async(selector,contains='')=>until(()=>js('(()=>{const e=[...document.querySelectorAll('+JSON.stringify(selector)+')].find(x=>x.getClientRects().length&&!x.disabled&&x.textContent.includes('+JSON.stringify(contains)+'));if(!e)return false;e.scrollIntoView({block:"center"});e.click();return true;})()'),selector+' '+contains);
  const fill=async(id,value)=>js('(()=>{const e='+query(el(id))+';Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(e,'+JSON.stringify(value)+');e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await click('[data-track=code]');await click('button','Языки программирования');
  await click(el('code-language-python'));await click(el('code-goal-default:python'));await click(el('code-tab-learn'));
  await click('[data-testid^=code-topic-]');await click(el('code-open-practice'));
  if(await js(query(el('route-standalone-toggle'))+'!==null'))await click(el('route-standalone-toggle'));
  await click(el('code-mentor')+' > summary');
  await fill('mentor-question','щщщщщщщщщщ');await click(el('mentor-ask'));
  await wait(query(el('code-mentor'))+'.innerText.includes("Не удалось понять")','visible refusal');
  check(await js(query(el('mentor-question'))+'.value==="щщщщщщщщщщ"&&!'+query(el('mentor-result'))+'&&window.qa.mentor===1'),'real programming lesson: refusal retains editable question; no fabricated advice or fallback');
  await fill('mentor-question','Что проверить для пустого списка?');await click(el('mentor-ask'));
  await wait(query(el('mentor-reply'))+'?.textContent.includes("пустом списке")','mentor corrected reply');
  check(await js('window.qa.mentor===2'),'correction in place sends exactly one new request and shows a normal mentor answer');
  await js('location.reload()');await wait('document.readyState==="complete"','reload');
  // Return to the top-level catalog rather than the last open programming topic.
  await cdp('Page.navigate',{url:base.origin+'/#/overview'});
  await cdp('Page.navigate',{url:base.origin+'/#/learning'});
  if(!await js(query('[data-track=languages]')+'!==null')){
    await js('localStorage.clear();location.reload()');
  }
  await click('[data-track=languages]');await click('button.card-interactive','Английский');
  await click(el('english-voice-open-course'));await click(el('voice-start'));
  await wait('document.querySelectorAll("[data-message-role=assistant]").length===1','opening text');
  const spokenBefore=await js('window.qa.spoken');
  await fill('voice-text','Ляляляля');await click(el('voice-send'));
  await wait(query(el('voice-error'))+'?.innerText.includes("Не удалось понять")','voice refusal');
  check(await js('document.querySelectorAll("[data-message-role=assistant]").length===1&&!'+query(el('voice-partial'))+'&&'+query(el('voice-text'))+'.value==="Ляляляля"'),'real English course: refused turn retains draft, commits no assistant/partial message');
  check(await js('window.qa.spoken==='+spokenBefore+'&&window.qa.mic===0'),'no speech synthesis or microphone starts on refusal');
  await fill('voice-text','May I have some tea?');await click(el('voice-send'));
  await wait('document.querySelectorAll("[data-message-role=assistant]").length===2','corrected voice turn');
  check(await js('window.qa.turns===3'),'corrected English reply works in the same conversation');
  check(!errors.length,'no uncaught browser errors');
}finally{
  socket?.close();if(edge&&edge.exitCode===null)edge.kill();
  const temp=await fs.realpath(os.tmpdir()),target=await fs.realpath(profile);
  if(path.dirname(target)===temp&&path.basename(target).startsWith('spriq-refusal-qa-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});
}