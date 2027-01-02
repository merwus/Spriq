// Test the shipped app and service worker (not the Vite dev server).
// Synthetic loopback API and throwaway browser profile; no existing data is used.
import http from 'node:http';import fs from 'node:fs/promises';import {spawn} from 'node:child_process';
import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),dist=path.join(root,'dist');
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'):'chromium');
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-release-pwa-')),delay=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,label,ms=20000){const end=Date.now()+ms;let err;while(Date.now()<end){try{const v=await fn();if(v)return v;}catch(e){err=e;}await delay(60);}throw Error('Timeout: '+label+(err?' '+err:''));}
const paths=[],checks=[];function check(v,m){assert.ok(v,m);checks.push(m);console.log('PASS',m);}
let online=true,edition=1,bp,ws,lastPage;
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.wasm':'application/wasm'};
const server=http.createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;if(!online){req.socket.destroy();return;} paths.push(pathname);
 const send=(status,ct,body,cache='no-cache')=>{res.writeHead(status,{'Content-Type':ct,'Cache-Control':cache,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"object-src 'none'; base-uri 'self'; frame-ancestors 'self'"});res.end(body);};
 if(/^\/api(?:\/|$)/.test(pathname)){
  const obj=pathname==='/api/auth/me'?{authenticated:false}:pathname==='/api/health'?{ok:true}:pathname==='/api/pwa-probe'?{privateProbe:true}:null;
  return send(obj?200:404,mime['.json'],JSON.stringify(obj),'no-store');
 }
 try{const file=path.resolve(dist,'.'+(pathname==='/'?'/index.html':decodeURIComponent(pathname)));if(!file.startsWith(dist+path.sep))throw Error();
  let data=await fs.readFile(file);if(pathname==='/sw.js' && req.headers.host.startsWith('localhost:'))await delay(800);if(pathname==='/sw.js')data=Buffer.concat([data,Buffer.from("\nself.addEventListener('message',e=>{if(e.data==='edition'&&e.ports[0])e.ports[0].postMessage("+edition+")});")]);
  send(200,mime[path.extname(file)]||'application/octet-stream',data,pathname.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache');
 }catch{send(404,'text/plain','Missing','no-store');}
});
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 bp=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--disable-extensions','--no-first-run','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
 const port=await wait(async()=>(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'browser port');
 const page=await wait(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'tab');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true});});const pending=new Map();let seq=0;
 ws.addEventListener('message',e=>{const x=JSON.parse(e.data),p=pending.get(x.id);if(p){pending.delete(x.id);x.error?p.no(Error(JSON.stringify(x.error))):p.ok(x.result);}});
 const send=(method,params={})=>new Promise((ok,no)=>{const id=++seq;pending.set(id,{ok,no});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 lastPage=()=>ev("document.body.innerText.slice(-2500)");await send('Page.enable');await send('Runtime.enable');
 const nav=url=>send('Page.navigate',{url}),heading=s=>ev('document.body?.innerText.includes('+JSON.stringify(s)+')');
 const files=()=>ev("(async()=>{const out={};for(const k of await caches.keys())out[k]=(await(await caches.open(k)).keys()).map(x=>new URL(x.url).pathname);return out})()");
 const version=()=>ev("new Promise((r,j)=>{const p=new MessageChannel(),t=setTimeout(()=>j(Error('No active worker')),2000);p.port1.onmessage=e=>{clearTimeout(t);r(e.data)};navigator.serviceWorker.controller.postMessage('edition',[p.port2]);})");
 await nav(origin+'/#/overview');await wait(()=>heading('Ваш учебный день'),'built overview');await wait(()=>ev('!!navigator.serviceWorker.controller'),'first SW activation');
 check(await version()===1,'first installation controls the built overview');
 const precached=Object.entries(await files()).filter(([k])=>k.includes('precache')).flatMap(([,v])=>v);
 const bytes=(await Promise.all(precached.map(f=>fs.stat(path.join(dist,f.slice(1))).then(x=>x.size)))).reduce((a,b)=>a+b,0);
 check(bytes<1_300_000,'startup cache is under 1.3 MB uncompressed');
 const modules=await ev("performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname).filter(n=>n.endsWith('.js')&&n.includes('/assets/'))");
 check(![...paths,...precached,...modules].some(n=>/english-curriculum|exam-full-|interview-bank|codemirror|tsCompiler|\.wasm$|Pack-/.test(n)),'overview render and SW install exclude optional educational content and engines');
 const iframe=url=>ev("new Promise(r=>{const f=document.createElement('iframe');f.hidden=true;f.onload=()=>{const v=f.contentDocument.body.innerText;f.remove();r(v)};f.src="+JSON.stringify(url)+";document.body.appendChild(f)})");
 check(JSON.parse(await iframe('/api/pwa-probe')).privateProbe===true,'direct API navigation is JSON and not SPA HTML');
 check((await iframe('/assets/missing-file.js')).includes('Missing'),'missing static document is not a successful app-shell navigation');
 await nav(origin+'/#/learning');await wait(()=>ev("!!document.querySelector('[data-track=ege]')"),'learning cards');await ev("document.querySelector('[data-track=ege]').click()");
 await wait(()=>ev("!!document.querySelector('.exam-subject-card')"),'exam list');await wait(async()=>Object.values(await files()).flat().filter(x=>x.includes('/exam-full-')).length===5,'exam cache');
 check(true,'visiting EGE caches all five shipped exam banks at their hashed URLs');
 await ev("fetch('/api/pwa-probe',{cache:'no-store'}).then(x=>x.json())");check(!Object.values(await files()).flat().some(n=>n.startsWith('/api/')),'private API data is never written to PWA caches');
 await ev("localStorage.setItem('spriq_learning_section_v1','code');localStorage.setItem('spriq_code_nav_v2:guest',JSON.stringify({hubTab:'languages',langId:'sql',langSubTab:'learn',selectedTopicId:'sql_select',topicTab:'practice',practiceKind:'standalone',viewingPetProject:false}));");
 const reload=()=>send('Page.reload',{ignoreCache:false}),editor=()=>ev("!!document.querySelector('[data-testid=code-check]') && !!document.querySelector('.cm-content')");
 await reload();await wait(editor,'online SQL practice');
 await ev("document.querySelector('.cm-content').focus()");await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});await send('Input.insertText',{text:'SELECT 7 AS answer;'});
 const run=async()=>{await ev("document.querySelector('[data-testid=code-check]').click()");await wait(()=>ev("[...document.querySelectorAll('td')].some(td=>td.textContent==='7') && !document.querySelector('[data-testid=code-check]').disabled"),'SQL run');return ev("[...document.querySelectorAll('table')].find(t=>t.innerText.includes('answer'))?.innerText");};
 const a=await run();check(/answer\s+7/i.test(a),'actual isolated SQLite worker executes a learner query through the built app');
 await wait(async()=>Object.values(await files()).flat().some(n=>/sql-wasm-.+\.wasm$/.test(n)),'paired SQLite WASM cached');
 online=false;await send('Network.enable');await send('Network.clearBrowserCache');await reload();await wait(editor,'offline practice after clearing HTTP cache');
 const b=await run();check(/answer\s+7/i.test(b),'reopened offline lesson retains the query and runs SQLite with an unreachable origin');
 check(await ev("fetch('/api/pwa-probe',{cache:'no-store'}).then(()=>false,()=>true)"),'offline API cannot replay an earlier account response');
 online=true;edition=2;await ev('navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)');
 await wait(()=>ev('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)'),'new worker waiting');check(await version()===1,'second release does not take over a learner editing code');
 await nav('about:blank');await delay(1200);await nav(origin+'/#/overview');await wait(()=>heading('Ваш учебный день'),'reopened overview');await wait(async()=>await version()===2,'second release activation');
 check(true,'new version activates after the old app has closed');
 await nav(origin.replace('127.0.0.1','localhost')+'/#/learning');await wait(()=>ev("!!document.querySelector('[data-track=ege]')"),'first visit straight into learning');await wait(()=>ev('!!navigator.serviceWorker.controller'),'delayed first installation');
 await wait(async()=>Object.values(await files()).flat().some(n=>/\/LearningPage-.+\.js$/.test(n)),'visited pre-control learning chunk copied to offline cache');online=false;await send('Network.clearBrowserCache');await reload();await wait(()=>ev("!!document.querySelector('[data-track=ege]')"),'first-visit lesson catalogue available offline');
 check(true,'first deep link stays available offline even if its route loaded before initial worker installation');
 console.log(JSON.stringify({checks:checks.length,precacheEntries:precached.length,precacheBytes:bytes,overviewEntryScripts:modules}));
}catch(e){console.error('Synthetic page at failure:',await lastPage?.().catch(()=>''));throw e;}
finally{online=true;if(ws?.readyState===WebSocket.OPEN)ws.close();if(bp&&bp.exitCode===null)bp.kill();server.closeAllConnections();await new Promise(r=>server.close(r));
 const real=await fs.realpath(profile),temp=await fs.realpath(os.tmpdir());if(path.dirname(real)===temp&&path.basename(real).startsWith('spriq-release-pwa-'))await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
