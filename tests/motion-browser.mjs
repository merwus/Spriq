// Isolated Edge + DevTools verifies real viewport/UA preference changes and idle DOM work.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const html=`<!doctype html><meta charset="utf-8"><title>SPRIQ Motion Fixture</title><style>body{margin:0}iframe{width:390px;height:780px;border:0}</style><iframe></iframe><script type="module">
const frame=document.querySelector('iframe'),doc=()=>frame.contentDocument, t=()=>doc()?.body?.innerText??'';
const checks=[], measurements={}, sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=12000){const end=Date.now()+ms;while(Date.now()<end){const v=f();if(v)return v;await sleep(60);}throw Error('Timeout: '+label);}
const btn=async(match,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>!el.disabled&&el.getClientRects().length&&match(el)),label);b.click();await sleep(100);return b;};
const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
const post=v=>fetch('/__motion_result',{method:'POST',body:JSON.stringify(v)});
const preview=()=>doc()?.querySelector('[data-testid="learning-preview"]');
const metric=async()=>await (await fetch('/__metrics')).json();
async function idleMeasure(el,label){
  let count=0;const obs=new frame.contentWindow.MutationObserver(records=>count+=records.length);
  const before=await metric();obs.observe(el,{subtree:true,attributes:true,childList:true,characterData:true});
  await sleep(1200);obs.disconnect();const after=await metric();
  measurements[label]={intervalMs:1200,domMutationRecords:count,layouts:after.LayoutCount-before.LayoutCount,styleRecalculations:after.RecalcStyleCount-before.RecalcStyleCount,scriptSeconds:+(after.ScriptDuration-before.ScriptDuration).toFixed(4)};
  check(count===0,label+' has zero idle subtree mutations');
}
try{
 await fetch('/__reduced?on=0');
 frame.src='/#/learning';
 const p=await wait(preview,'Learning preview');p.scrollIntoView({block:'center'});
 if(!p.getClientRects().length)throw Error('Preview hidden');
 check(p.dataset.playing==='false'&&p.querySelectorAll('svg[role="img"]').length===1,'One rendered learning scene; decorative playback off by default');
 await sleep(300);
 await idleMeasure(p,'Learning preview');
 await btn(b=>p.contains(b)&&b.textContent.trim()==='Воспроизвести','Play');
 await wait(()=>p.dataset.playing==='true','Playback visible');
 const first=p.dataset.scene;
 frame.style.height='80px';await wait(()=>p.dataset.playing==='false','Pause outside viewport');
 await sleep(5200);
 check(p.dataset.scene===first,'Offscreen preview does not advance across its playback interval');
 frame.style.height='780px';p.scrollIntoView({block:'center'});
 await wait(()=>p.dataset.playing==='true','Playback visible again');
 const hiddenDocument=doc();
 // Exercise Page Visibility's handler independently of window-manager occlusion.
 Object.defineProperty(hiddenDocument,'hidden',{configurable:true,value:true});
 hiddenDocument.dispatchEvent(new frame.contentWindow.Event('visibilitychange'));
 await wait(()=>p.dataset.playing==='false'&&hiddenDocument.documentElement.hasAttribute('data-motion-hidden'),'Document visibility pause');
 await sleep(5200);
 check(p.dataset.scene===first,'Visibility event stops the active timer and pauses global CSS');
 delete hiddenDocument.hidden;hiddenDocument.dispatchEvent(new frame.contentWindow.Event('visibilitychange'));
 await wait(()=>p.dataset.playing==='true','Restore visibility');
 await fetch('/__reduced?on=1');
 await wait(()=>frame.contentWindow.matchMedia('(prefers-reduced-motion: reduce)').matches&&p.dataset.playing==='false','Reactive OS preference');
 check(![...p.querySelectorAll('button')].some(b=>b.textContent.trim()==='Воспроизвести'||b.textContent.trim()==='Пауза'),'Live reduced-motion setting removes decorative playback');
 await btn(b=>b.getAttribute('aria-label')==='Предпросмотр: Языки','Manual scene');
 check(p.dataset.scene==='languages','Manual scene selection remains available with reduced motion');
 await fetch('/__reduced?on=0');
 await wait(()=>!frame.contentWindow.matchMedia('(prefers-reduced-motion: reduce)').matches,'Disable motion override');
 check(p.dataset.playing==='false','Changing preference back does not restart playback automatically');
 await btn(b=>b.getAttribute('aria-label')==='Предпросмотр: ОГЭ','Initial scene');
 p.scrollIntoView({block:'center'});await btn(b=>p.contains(b)&&b.textContent.trim()==='Воспроизвести','Explicit playback');
 await wait(()=>p.dataset.scene==='ege','Visible playback advances',6500);
 await btn(b=>p.contains(b)&&b.textContent.trim()==='Пауза','User pause');
 check(p.dataset.playing==='false','Visible walkthrough can play and pause');
 frame.src='/#/custom_courses';
 const map=await wait(()=>doc()?.querySelector('[data-testid="cloud-map-geometry"]'),'Course map');
 const paths=()=>[...map.querySelectorAll('path')].map(e=>e.getAttribute('d')).join('|');
 const initial=paths();await sleep(250);await idleMeasure(map,'Course map');
 for(let i=0;i<80;i++)map.dispatchEvent(new frame.contentWindow.MouseEvent('mousemove',{bubbles:true,clientX:20+i,clientY:100}));
 await sleep(170);
 check(paths()===initial&&map.querySelectorAll('circle').length===0,'Pointer movement does not mutate geometry or generate water ripples');
 const section=map.closest('section');const domain=await btn(b=>section.contains(b)&&b.textContent.includes('Программирование'),'Choose category by native button');
 check(domain.getAttribute('aria-pressed')==='true'&&section.querySelector('[aria-label="Подразделы"]')?.querySelectorAll('button').length>0,'Category exposes keyboard-accessible nested filters');
 check(paths()===initial,'Selecting a category retains exact top-level geometry');
 const sub=section.querySelector('[aria-label="Подразделы"] button');sub.click();await sleep(120);
 check(paths()===initial,'Subcategory click does not reflow polygons');
 await btn(b=>section.contains(b)&&b.textContent.includes('Сброс фильтров'),'Reset filters');
 frame.src='/#/study_assistant';
 await btn(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Спринт-защита'),'Open Defense');
 const defence=await wait(()=>doc()?.querySelector('[data-testid="defense-sort-preview"]'),'Sorting demo');
 await idleMeasure(defence,'Defense sorting demo');
 const previous=defence.dataset.step;await btn(b=>b.getAttribute('aria-label')==='Следующий шаг сортировки','Sorting step');
 check(defence.dataset.step!==previous,'Sorting learning steps remain interactive');
 await btn(b=>b.textContent.trim()==='Показать разбор','Question explanation');
 check(t().includes('Скрыть разбор'),'Question explanation revealed without typewriter loop');
 const classes=['bs-board-ocean','chess-check-cell','thinking-dot','ambient-dot-halo'];
 for(const cl of classes){const x=doc().createElement('i');x.className=cl;doc().body.append(x);check(frame.contentWindow.getComputedStyle(x).animationName==='none','No perpetual animation on '+cl);x.remove();}
 await post({ok:true,checks,measurements});
}catch(e){await post({ok:false,checks,measurements,error:String(e),screen:t().slice(0,2000),trace:preview()?.outerHTML.slice(0,200)})}
</script>`;
let done;const result=new Promise(r=>done=r);let edge,server,timeout,cdp,port;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-motion-test-'));
let serial=0;const pending=new Map();
async function ensureCdp(){
 if(cdp&&cdp.readyState===1)return;
 for(let i=0;i<100;i++){
   try{
     port=Number((await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
     const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
     const page=targets.find(t=>t.url.includes('/__motion'))??targets.find(t=>t.type==='page');
     if(page?.webSocketDebuggerUrl){
       cdp=new WebSocket(page.webSocketDebuggerUrl);
       await new Promise((ok,fail)=>{cdp.onopen=ok;cdp.onerror=fail;});
       cdp.onmessage=event=>{const parsed=JSON.parse(event.data),cb=pending.get(parsed.id);if(cb){pending.delete(parsed.id);if(parsed.error)cb.reject(parsed.error);else cb.resolve(parsed.result);}};
       await cdpCommand('Performance.enable',{});return;
     }
   }catch{}
   await new Promise(r=>setTimeout(r,100));
 }
 throw Error('Could not connect DevTools');
}
function cdpCommand(method,params={}){return new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});cdp.send(JSON.stringify({id,method,params}));});}
try{
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'motion-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__motion'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
 if(u==='/__motion_result'){let b='';for await(const part of req)b+=part;res.end('ok');done(JSON.parse(b));return;}
 if(u==='/__metrics'||u==='/__reduced'){try{await ensureCdp();let data;if(u==='/__metrics'){const x=await cdpCommand('Performance.getMetrics');data=Object.fromEntries(x.metrics.map(m=>[m.name,m.value]));}else{await cdpCommand('Emulation.setEmulatedMedia',{media:'screen',features:[{name:'prefers-reduced-motion',value:req.url.includes('on=1')?'reduce':'no-preference'}]});data={ok:true};}res.setHeader('content-type','application/json');res.end(JSON.stringify(data));}catch(e){res.statusCode=500;res.end(JSON.stringify({error:String(e)}));}return;}
 if(u?.startsWith('/api/')){res.setHeader('content-type','application/json');if(u==='/api/auth/me'){res.end('{"authenticated":false}');return;}res.statusCode=503;res.end('{}');return;}next();
 });}}]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__motion'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));timeout=setTimeout(()=>done({ok:false,error:'Browser timeout'}),115000);
 const out=await result;console.log(JSON.stringify(out,null,2));assert.equal(out.ok,true);
}finally{clearTimeout(timeout);cdp?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-motion-test-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
