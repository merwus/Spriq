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
const html=`<!doctype html><meta charset="utf-8"><title>SPRIQ Water Map Preference Fixture</title><style>body{margin:0}iframe{width:1280px;height:900px;border:0}</style><iframe></iframe><script type="module">
const frame=document.querySelector('iframe'),doc=()=>frame.contentDocument, sleep=ms=>new Promise(r=>setTimeout(r,ms));
const checks=[], measurements={};
async function wait(f,label,ms=12000){const end=Date.now()+ms;while(Date.now()<end){const v=f();if(v)return v;await sleep(35);}throw Error('Timeout: '+label);}
const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
const post=v=>fetch('/__water_result',{method:'POST',body:JSON.stringify(v)});
const node=()=>doc()?.querySelector('[data-testid="cloud-map-geometry"]');
const metric=async()=>await (await fetch('/__metrics')).json();
const paths=map=>[...map.querySelectorAll('[data-water-path]')].map(e=>e.getAttribute('d')).join('|');
const categories=map=>[...map.querySelectorAll('g[data-water-category]')].map(e=>e.getAttribute('data-water-category')).join('|');
const shares=map=>[...map.closest('section').querySelectorAll('[aria-label="Направления"] button')].map(e=>e.textContent).join('|');
const away=()=>fetch('/__pointer',{method:'POST',body:JSON.stringify({type:'mouseMoved',x:2,y:4})});
function coordinates(map,u,v){const a=frame.getBoundingClientRect(),b=map.getBoundingClientRect();return {x:a.left+b.left+b.width*u,y:a.top+b.top+b.height*v};}
async function mouse(map,type,u,v){
  const p=coordinates(map,u,v),r=await fetch('/__pointer',{method:'POST',body:JSON.stringify({type,x:p.x,y:p.y})});
  if(!r.ok)throw Error('CDP pointer input failed');
}
async function capture(map,label){const a=frame.getBoundingClientRect(),b=map.getBoundingClientRect();return (await (await fetch('/__capture',{method:'POST',body:JSON.stringify({label,clip:{x:a.left+b.left,y:a.top+b.top,width:b.width,height:b.height,scale:1}})})).json()).file??null;}
function samples(map){return [...map.querySelectorAll('[data-water-path]')].map(p=>{const len=p.getTotalLength();return Array.from({length:41},(_,i)=>{const a=p.getPointAtLength(len*i/40);return{x:a.x,y:a.y};});});}
function displacement(map,baseline){
 const current=samples(map),rect=map.getBoundingClientRect(),vb=map.viewBox.baseVal,scale=Math.min(rect.width/vb.width,rect.height/vb.height);
 let max=0;for(let i=0;i<current.length;i++)for(let j=0;j<current[i].length;j++){max=Math.max(max,Math.hypot(current[i][j].x-baseline[i][j].x,current[i][j].y-baseline[i][j].y)*scale);}
 return max;
}
function countMapRaf(win){
 const raf=win.requestAnimationFrame.bind(win),cancel=win.cancelAnimationFrame.bind(win),pending=new Set();
 const counts={scheduled:0,callbacks:0,canceled:0};
 win.requestAnimationFrame=function(callback){
   const map=(new Error().stack??'').includes('cloudWaterMotion');
   if(!map)return raf(callback);
   counts.scheduled++;
   let id=raf(t=>{pending.delete(id);counts.callbacks++;callback(t);});pending.add(id);return id;
 };
 win.cancelAnimationFrame=function(id){if(pending.delete(id))counts.canceled++;cancel(id);};
 return {counts,pending};
}
const diff=(a,b)=>Object.fromEntries(Object.keys(b).map(k=>[k,b[k]-a[k]]));
async function idleMeasure(map,label,raf){
 const before={...raf.counts},m0=await metric();let count=0;
 const observer=new frame.contentWindow.MutationObserver(records=>count+=records.length);
 observer.observe(map,{subtree:true,attributes:true,childList:true,characterData:true});
 await sleep(900);observer.disconnect();const after=await metric(),delta=diff(before,raf.counts);
 measurements[label]={intervalMs:900,mapRaf:delta,domMutationRecords:count,layouts:after.LayoutCount-m0.LayoutCount};
 check(delta.scheduled===0&&delta.callbacks===0&&count===0,label+' zero idle map RAF and DOM mutations');
}
function settled(map,base){return map.dataset.waterActive==='false'&&paths(map)===base;}
async function resize(width){frame.style.width=width+'px';frame.style.height=width===1280?'900px':'780px';const m=await wait(()=>{const el=node();return el&&frame.contentWindow.innerWidth===width&&el.closest('section').dataset.layoutOrientation===(width===1280?'landscape':'portrait')?el:null;},'responsive '+width);m.scrollIntoView({block:'center',behavior:'instant'});await sleep(420);return m;}
try{
 await fetch('/__reduced?on=0');
 frame.src='/#/custom_courses';
 let map=await wait(node,'course map');
 const win=frame.contentWindow;
 const motion=await win.eval('import("/src/services/motionPreference.ts")');
 motion.setMotionPreference('system');
 await wait(()=>doc().documentElement.dataset.motion==='full','system normal');
 const raf=countMapRaf(win);
 for(const width of [320,390,1280]){
  await away();
  map=await resize(width);
  const base=paths(map),ids=categories(map),shareList=shares(map);
  check(map.getBoundingClientRect().width<=width&&doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,'No horizontal overflow '+width);
  await idleMeasure(map,'idle before '+width,raf);
  const baseline=samples(map),start=performance.now(),before={...raf.counts},metricBefore=await metric();
  let writes=0,batches=0;
  const observer=new win.MutationObserver(records=>{batches++;writes+=records.filter(r=>r.attributeName==='d').length;});
  observer.observe(map,{subtree:true,attributes:true,attributeFilter:['d','transform','opacity','data-water-active']});
  let max=0;
  if(width===1280)measurements.desktopRest=await capture(map,'desktoprest');
  await mouse(map,'mouseMoved',.22,.43);
  await wait(()=>map.dataset.waterActive==='true'&&paths(map)!==base,'first wave '+width);
  for(let i=0;i<16;i++){
   await mouse(map,'mouseMoved',.22+i*.035,.48+Math.sin(i*.48)*.10);
   await sleep(35);
   max=Math.max(max,displacement(map,baseline));
  }
  check(max>(width===1280?5:3),'Visible cursor displacement '+width+' = '+max.toFixed(2)+' CSS px');
  check([...map.querySelectorAll('[data-water-ripple]')].some(el=>Number(el.getAttribute('opacity'))>.02),'Travelling annular crest visible '+width);
  if(width===390||width===1280)measurements['hover'+width]=await capture(map,width===390?'mobilehover':'desktophover');
  const endMotion=performance.now();await away();await wait(()=>settled(map,base),'exact settle '+width,2200);const settle=performance.now()-endMotion;
  observer.disconnect();const metricAfter=await metric(),delta=diff(before,raf.counts),elapsed=performance.now()-start;
  measurements['water '+width]={maxDisplacementPx:+max.toFixed(2),settleMs:Math.round(settle),elapsedMs:Math.round(elapsed),
    mapRaf:delta,svgMutationBatches:batches,dWrites:writes,layouts:metricAfter.LayoutCount-metricBefore.LayoutCount,
    styleRecalculations:metricAfter.RecalcStyleCount-metricBefore.RecalcStyleCount,scriptSeconds:+(metricAfter.ScriptDuration-metricBefore.ScriptDuration).toFixed(4)};
  check(delta.scheduled>0&&delta.scheduled<Math.ceil(elapsed*.09)+8&&writes>0&&batches>0&&batches<=Math.ceil(elapsed*.045)+3,'Finite coalesced RAF and SVG batches '+width);
  check(settle<1900&&paths(map)===base&&categories(map)===ids&&shares(map)===shareList,'Exact settle; unchanged categories/shares '+width);
  await idleMeasure(map,'idle after '+width,raf);
 }
 map=await resize(1280);const base=paths(map),section=map.closest('section');
 await mouse(map,'mouseMoved',.46,.45);await wait(()=>map.dataset.waterActive==='true','start before reduced');
 // Actual OS-pushed change while site preference follows system.
 await fetch('/__reduced?on=1');
 await wait(()=>win.matchMedia('(prefers-reduced-motion: reduce)').matches&&doc().documentElement.dataset.motion==='reduced'&&settled(map,base),'OS reduction stops wave');
 check(win.getComputedStyle(map.querySelector('.cloud-water-effects')).display==='none','OS/system reduction hides water overlay');
 const beforeReduced={...raf.counts};
 await mouse(map,'mouseMoved',.37,.46);await mouse(map,'mouseMoved',.62,.49);await sleep(180);
 check(settled(map,base)&&diff(beforeReduced,raf.counts).scheduled===0,'System reduced pointer does no map work');
 motion.setMotionPreference('full');
 await wait(()=>doc().documentElement.dataset.motion==='full','explicit full override');
 check(win.matchMedia('(prefers-reduced-motion: reduce)').matches&&win.getComputedStyle(map.querySelector('.cloud-water-effects')).display!=='none','Site full overrides OS reduction for SVG overlay');
 await mouse(map,'mouseMoved',.36,.51);await wait(()=>map.dataset.waterActive==='true'&&paths(map)!==base,'full override actual moving paths');
 check(true,'Site full overrides OS reduction for real path driver');await away();await wait(()=>settled(map,base),'full override settles');
 await fetch('/__reduced?on=0');motion.setMotionPreference('reduced');
 await wait(()=>doc().documentElement.dataset.motion==='reduced'&&!win.matchMedia('(prefers-reduced-motion: reduce)').matches,'site reduced opposite OS');
 await mouse(map,'mouseMoved',.32,.42);await sleep(200);
 check(settled(map,base)&&win.getComputedStyle(map.querySelector('.cloud-water-effects')).display==='none','Site reduced stops water even when OS normal');
 await idleMeasure(map,'explicit reduced idle',raf);
 motion.setMotionPreference('system');await wait(()=>doc().documentElement.dataset.motion==='full','restore system');await away();
 const rect=map.getBoundingClientRect(),beforeTouch={...raf.counts};
 for(const type of ['pointermove','pointerdown'])map.dispatchEvent(new win.PointerEvent(type,{bubbles:true,pointerType:'touch',clientX:rect.left+rect.width*.5,clientY:rect.top+rect.height*.5,button:0}));
 await sleep(180);
 check(settled(map,base)&&diff(beforeTouch,raf.counts).scheduled===0,'Touch remains static and does not hijack input');
 // Native keyboard filter remains accessible; pressing Enter must not alter geometry.
 const button=[...section.querySelectorAll('[aria-label="Направления"] button')].find(e=>e.textContent.includes('Программирование'));
 win.focus();button.focus({preventScroll:true});check(doc().activeElement===button,'Direction button is natively focusable');const keyResponse=await fetch('/__key',{method:'POST'});if(!keyResponse.ok)throw Error('CDP keyboard input: '+await keyResponse.text());
 await wait(()=>button.getAttribute('aria-pressed')==='true','keyboard category selection');
 check(doc().activeElement===button&&paths(map)===base&&section.querySelector('[aria-label="Подразделы"] button'),'Keyboard category toggles filters, focus retained, immutable map');
 section.querySelector('[aria-label="Подразделы"] button').click();await sleep(80);
 check(paths(map)===base,'Subcategory selection does not recalculate map geometry');
 [...section.querySelectorAll('button')].find(e=>e.textContent.includes('Сброс фильтров')).click();map.scrollIntoView({block:'center',behavior:'instant'});await sleep(300);
 // Actual click impulse plus category filtering preserved.
 const label=map.querySelector('[data-water-label][data-water-category="Программирование"]'),vb=map.viewBox.baseVal;
 const u=Number(label.getAttribute('x'))/vb.width,v=Number(label.getAttribute('y'))/vb.height;
 await mouse(map,'mouseMoved',u,v);await mouse(map,'mousePressed',u,v);await mouse(map,'mouseReleased',u,v);
 await wait(()=>map.dataset.waterActive==='true'&&button.getAttribute('aria-pressed')==='true','real click ripple and category');
 check(true,'Real click retains category filtering and creates a water ripple');
 measurements.click=await capture(map,'desktopclick');
 await away();await wait(()=>settled(map,base),'click settle');await idleMeasure(map,'click idle',raf);
 // Hidden and offscreen are also finite and static.
 await mouse(map,'mouseMoved',.55,.47);await wait(()=>map.dataset.waterActive==='true','before hidden');
 Object.defineProperty(doc(),'hidden',{configurable:true,value:true});doc().dispatchEvent(new win.Event('visibilitychange'));
 await wait(()=>settled(map,base),'hidden cancels');
 check(true,'Hidden document restores exact map without persistent waves');
 delete doc().hidden;doc().dispatchEvent(new win.Event('visibilitychange'));
 await mouse(map,'mouseMoved',.30,.38);await wait(()=>map.dataset.waterActive==='true','before offscreen');
 frame.style.height='80px';for(let n=map.parentElement;n;n=n.parentElement)n.scrollTop=0;win.scrollTo(0,0);
 await wait(()=>settled(map,base),'offscreen cancels',3000);
 check(true,'Offscreen map stops animation and restores geometry');
 motion.setMotionPreference('system');
 await post({ok:true,checks,measurements});
}catch(e){await post({ok:false,checks,measurements,error:String(e),screen:doc()?.body?.innerText?.slice(0,1200)})}
</script>`;
let done;const result=new Promise(r=>done=r);let edge,server,timeout,cdp,port;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-water-pref-test-'));
let serial=0;const pending=new Map();
async function ensureCdp(){
 if(cdp&&cdp.readyState===1)return;
 for(let i=0;i<100;i++){
   try{
     port=Number((await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
     const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
     const page=targets.find(t=>t.url.includes('/__water'))??targets.find(t=>t.type==='page');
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
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'water-preference-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__water'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
 if(u==='/__water_result'){let b='';for await(const part of req)b+=part;res.end('ok');done(JSON.parse(b));return;}
 if(u==='/__pointer'||u==='/__capture'||u==='/__key'){
   try{
     await ensureCdp();let body='';for await(const part of req)body+=part;const v=body?JSON.parse(body):{};
     if(u==='/__pointer'){
       const pressed=v.type==='mousePressed',released=v.type==='mouseReleased';
       await cdpCommand('Input.dispatchMouseEvent',{type:v.type,x:v.x,y:v.y,pointerType:'mouse',button:pressed||released?'left':'none',buttons:pressed?1:0,clickCount:pressed||released?1:0});
       res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true}));
     }else if(u==='/__key'){
       await cdpCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',text:'\r',unmodifiedText:'\r',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
       await cdpCommand('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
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
 edge=spawn(browser,['--headless','--window-size=1440,1000','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__water'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));timeout=setTimeout(()=>done({ok:false,error:'Browser timeout'}),115000);
 const out=await result;console.log(JSON.stringify(out,null,2));assert.equal(out.ok,true);
}finally{clearTimeout(timeout);cdp?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-water-pref-test-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
