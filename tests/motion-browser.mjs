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
const preview=()=>doc()?.querySelector('.learning-track-grid');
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
 const p=await wait(preview,'Learning tracks');
 const tracks=[...p.querySelectorAll('button[data-track]')];
 check(tracks.length===5&&tracks.every(b=>b.querySelector('svg.learning-track-art[aria-hidden="true"]')),'Five actual course buttons with decorative inline artwork');
 check(!doc().querySelector('[data-testid="learning-preview"],.learning-showcase')&&!t().includes('Предпросмотр учебных разделов'),'Old bottom preview and its redundant controls removed');
 const detail=tracks[0].querySelector('.track-art-detail'), artwork=tracks[0].querySelector('.learning-track-art');
 const style=el=>frame.contentWindow.getComputedStyle(el);
 check(style(artwork).animationName==='learningArtArrive'&&style(artwork).animationIterationCount==='1','Finite entrance animation');
 await sleep(1000);
 const running=()=>p.getAnimations({subtree:true}).filter(a=>a.playState==='running'||a.playState==='pending');
 check(running().length===0,'All card animations settle to rest');
 await idleMeasure(p,'Learning artwork');
 const pointOn=async el=>{
   el.scrollIntoView({block:'center',behavior:'instant'});
   const f=frame.getBoundingClientRect(),r=el.getBoundingClientRect();
   await fetch('/__pointer',{method:'POST',body:JSON.stringify({type:'mouseMoved',x:f.left+r.left+r.width/2,y:f.top+r.top+r.height/2})});
 };
 await pointOn(tracks[0]);
 await wait(()=>running().some(a=>a.transitionProperty==='transform'),'Hover triggers smooth artwork transition');
 await wait(()=>style(detail).transform!=='none'&&style(detail).transform!=='matrix(1, 0, 0, 1, 0, 0)','Visible hover movement',2000);
 const hiddenDocument=doc();
 Object.defineProperty(hiddenDocument,'hidden',{configurable:true,value:true});
 hiddenDocument.dispatchEvent(new frame.contentWindow.Event('visibilitychange'));
 await wait(()=>hiddenDocument.documentElement.hasAttribute('data-motion-hidden')&&style(detail).transitionDuration==='0s','Document visibility disables transitions');
 delete hiddenDocument.hidden;hiddenDocument.dispatchEvent(new frame.contentWindow.Event('visibilitychange'));
 await sleep(850);
 check(running().length===0,'Stationary hover settles instead of repeating');
 await idleMeasure(p,'Learning artwork stationary hover');
 await fetch('/__pointer',{method:'POST',body:JSON.stringify({type:'mouseMoved',x:2,y:4})});
 await wait(()=>style(detail).transform==='none'&&running().length===0,'Smooth return after pointer exits');
 await fetch('/__reduced?on=1');
 await wait(()=>frame.contentWindow.matchMedia('(prefers-reduced-motion: reduce)').matches&&style(artwork).animationName==='none','Live reduced motion');
 await pointOn(tracks[0]);
 check(style(detail).transitionDuration==='0s'&&style(detail).transform==='none','Reduced preference retains static art even on hover');
 await fetch('/__reduced?on=0');
 await wait(()=>!frame.contentWindow.matchMedia('(prefers-reduced-motion: reduce)').matches,'Disable motion override');
 await fetch('/__pointer',{method:'POST',body:JSON.stringify({type:'mouseMoved',x:2,y:4})});
 for(const width of [320,390,1280]){
   frame.style.width=width+'px';await sleep(130);
   check(doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,'Learning artwork fits '+width+'px');
 }
 // Keyboard can use the native button, without needing a separate preview control.
 tracks[0].focus();
 check(doc().activeElement===tracks[0],'Course card is keyboard-focusable');
 tracks[0].click();
 await wait(()=>doc()?.querySelector('.exam-subject-card'),'Actual course opens from art card');
 await btn(b=>b.closest('.learning-back'),'All learning sections');
 await wait(preview,'Learning grid on return');
 frame.src='/#/custom_courses';
 frame.style.width='1280px';frame.style.height='900px';
 const map=await wait(()=>doc()?.querySelector('[data-testid="cloud-map-geometry"]'),'Course map');
 map.scrollIntoView({block:'center',behavior:'instant'});await sleep(350);
 const paths=()=>[...map.querySelectorAll('[data-water-path]')].map(e=>e.getAttribute('d')).join('|');
 const initial=paths();
 await idleMeasure(map,'Course map before interaction');
 const mapLabel=map.querySelector('[data-water-label]');
 const a=frame.getBoundingClientRect(),b=map.getBoundingClientRect(),vb=map.viewBox.baseVal;
 const x=a.left+b.left+b.width*Number(mapLabel.getAttribute('x'))/vb.width,y=a.top+b.top+b.height*Number(mapLabel.getAttribute('y'))/vb.height;
 await fetch('/__pointer',{method:'POST',body:JSON.stringify({type:'mouseMoved',x,y})});
 await wait(()=>map.dataset.waterActive==='true'&&paths()!==initial,'Original Power-Voronoi surface moves');
 await wait(()=>map.querySelectorAll('[data-water-sub]').length>1,'Hover expands direction into subcells');
 await wait(()=>map.dataset.waterActive==='false','Stationary hover settles',3200);
 await idleMeasure(map,'Course map stationary hover');
 await fetch('/__pointer',{method:'POST',body:JSON.stringify({type:'mouseMoved',x:2,y:4})});
 await wait(()=>map.dataset.waterActive==='false'&&paths()===initial,'Return to original geometry',3200);
 await idleMeasure(map,'Course map after settling');
 check(true,'Original map expands on real pointer input and fully returns to rest');
 frame.style.width='390px';frame.style.height='780px';
 frame.src='/#/study_assistant';
 await btn(b=>b.classList.contains('card-interactive')&&b.textContent.includes('Спринт-защита'),'Open Defense');
 const disclosure=await wait(()=>doc()?.querySelector('.defense-preview summary'),'Preview disclosure');
 check(!doc().querySelector('[data-testid="defense-sort-preview"]'),'Defense demo not mounted before explicit action');
 disclosure.click();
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
 if(u==='/__pointer'||u==='/__capture'){
   try{
     await ensureCdp();let body='';for await(const part of req)body+=part;const v=JSON.parse(body);
     if(u==='/__pointer'){
       const pressed=v.type==='mousePressed',released=v.type==='mouseReleased';
       await cdpCommand('Input.dispatchMouseEvent',{type:v.type,x:v.x,y:v.y,pointerType:'mouse',button:pressed||released?'left':'none',buttons:pressed?1:0,clickCount:pressed||released?1:0});
       res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true}));
     }else{
       let file=null;
       if(process.env.SPRIQ_WATER_SCREENSHOTS==='1'){
         const image=await cdpCommand('Page.captureScreenshot',{format:'png',clip:v.clip,captureBeyondViewport:true,fromSurface:true});
         file=path.join(tmpdir(),'spriq-cloud-water-'+process.pid+'-'+v.label.replace(/[^a-z]/g,'')+'.png');
         await fs.writeFile(file,Buffer.from(image.data,'base64'));
       }
       res.setHeader('content-type','application/json');res.end(JSON.stringify({file}));
     }
   }catch(error){res.statusCode=500;res.end(JSON.stringify({error:String(error)}));}return;
 }
 if(u==='/__metrics'||u==='/__reduced'){try{await ensureCdp();let data;if(u==='/__metrics'){const x=await cdpCommand('Performance.getMetrics');data=Object.fromEntries(x.metrics.map(m=>[m.name,m.value]));}else{await cdpCommand('Emulation.setEmulatedMedia',{media:'screen',features:[{name:'prefers-reduced-motion',value:req.url.includes('on=1')?'reduce':'no-preference'}]});data={ok:true};}res.setHeader('content-type','application/json');res.end(JSON.stringify(data));}catch(e){res.statusCode=500;res.end(JSON.stringify({error:String(e)}));}return;}
 if(u?.startsWith('/api/')){res.setHeader('content-type','application/json');if(u==='/api/auth/me'){res.end('{"authenticated":false}');return;}res.statusCode=503;res.end('{}');return;}next();
 });}}]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--window-size=1440,1000','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__motion'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));timeout=setTimeout(()=>done({ok:false,error:'Browser timeout'}),115000);
 const out=await result;console.log(JSON.stringify(out,null,2));assert.equal(out.ok,true);
}finally{clearTimeout(timeout);cdp?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-motion-test-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
