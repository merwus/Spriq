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
const away=()=>fetch('/__pointer',{method:'POST',body:JSON.stringify({type:'mouseMoved',x:2,y:4})});
function coordinates(map,u,v){const a=frame.getBoundingClientRect(),b=map.getBoundingClientRect();return {x:a.left+b.left+b.width*u,y:a.top+b.top+b.height*v};}
async function mouse(map,type,u,v){
  const p=coordinates(map,u,v),r=await fetch('/__pointer',{method:'POST',body:JSON.stringify({type,x:p.x,y:p.y})});
  if(!r.ok)throw Error('CDP pointer input failed');
}
async function capture(map,label,target=map.closest('section.cloud-map')){const a=frame.getBoundingClientRect(),b=target.getBoundingClientRect();return (await (await fetch('/__capture',{method:'POST',body:JSON.stringify({label,clip:{x:a.left+b.left,y:a.top+b.top,width:b.width,height:b.height,scale:1}})})).json()).file??null;}
function countMapRaf(win){
 const raf=win.requestAnimationFrame.bind(win),cancel=win.cancelAnimationFrame.bind(win),pending=new Set();
 const counts={scheduled:0,callbacks:0,canceled:0};
 win.requestAnimationFrame=function(callback){
   const map=(new Error().stack??'').includes('CourseCloudMap');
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
 const categoryName='Программирование';
 const domain=()=>[...map.querySelectorAll('g[data-water-category]')].find(e=>e.dataset.waterCategory===categoryName);
 const pos=el=>{const vb=map.viewBox.baseVal,r=el.getBBox();return [(r.x+r.width*.5)/vb.width,(r.y+r.height*.5)/vb.height];};
 const focus=()=>map.dataset.waterFocus;
 const area=el=>{
   const n=el.getTotalLength(),pts=Array.from({length:160},(_,i)=>el.getPointAtLength(n*i/160));
   return Math.abs(pts.reduce((a,p,i)=>{const q=pts[(i+1)%pts.length];return a+p.x*q.y-q.x*p.y},0)/2);
 };
 for(const width of [320,390,1280]){
  await away();map=await resize(width);
  const base=paths(map),ids=categories(map);
  check(map.querySelectorAll('[data-water-path]').length===9,'Nine original direction cells '+width);
  check(!domain().querySelector('[data-water-path]').getAttribute('fill').includes('url('),'Original flat category colors '+width);
  check(map.getBoundingClientRect().width<=width&&doc().documentElement.scrollWidth<=doc().documentElement.clientWidth+1,'No horizontal overflow '+width);
  await idleMeasure(map,'idle before '+width,raf);
  const before=area(domain().querySelector('[data-water-path]'));
  if(width===1280){
   const card=map.closest('section.cloud-map');
   check(card.querySelector('h2').textContent==='Карта направлений'&&card.querySelector('.atlas-caption').textContent.includes('оценочный спрос'),'Atlas explains the sizing metric');
   const toggle=card.querySelector('.atlas-index-toggle');
   toggle.click();
   await wait(()=>toggle.getAttribute('aria-expanded')==='true','open directory');
   const rows=[...card.querySelectorAll('.atlas-row')];
   check(rows.length===9&&rows.every(r=>r.getBoundingClientRect().height>=32&&r.querySelector('small').textContent.endsWith('%')),'Full-size list for all nine directions');
   rows[0].click(); await wait(()=>card.querySelector('.atlas-themes .atlas-tag'),'topics for directory category');
   check(rows[0].getAttribute('aria-pressed')==='true','Directory applies real category filter');
   const topics=[...card.querySelectorAll('.atlas-themes .atlas-tags:first-of-type .atlas-tag')];
   check(topics.length===8 && topics.some(t=>t.textContent.includes('TypeScript')),'List includes every real program and keyword cell');
   const topic=topics[0];topic.click();
   await wait(()=>topic.getAttribute('aria-pressed')==='true','select directory topic');
   check(domain().getAttribute('aria-pressed')==='true','Topic stays in its mapped direction');
   card.scrollIntoView({block:'center',behavior:'instant'});await sleep(100);
   measurements.desktopIndex=await capture(map,'desktopindex',card.querySelector('.atlas-index'));
   const tag=[...card.querySelectorAll('.atlas-keyword')].find(t=>t.getAttribute('aria-pressed')!=='true'); tag.click();
   await wait(()=>[...card.querySelectorAll('.atlas-keyword')].some(t=>t.getAttribute('aria-pressed')==='true') || card.querySelector('.atlas-detail').textContent.includes(tag.textContent.slice(1)), 'directory keyword selection');
   const reset=card.querySelector('[aria-label="Сброс фильтров"]');reset.click();toggle.click();
   await wait(()=>toggle.getAttribute('aria-expanded')==='false'&&!card.querySelector('[aria-label="Сброс фильтров"]'),'directory closes and resets');
   map.scrollIntoView({block:'center',behavior:'instant'});await sleep(180);
   measurements.desktopRest=await capture(map,'desktoprest');
   doc().documentElement.dataset.theme='dark';
   await wait(()=>domain().querySelector('[data-water-path]').getAttribute('fill')==='#285745','dark atlas palette');
   measurements.desktopDark=await capture(map,'desktopdark');
   doc().documentElement.dataset.theme='light';
   await wait(()=>domain().querySelector('[data-water-path]').getAttribute('fill')==='#acd4bf','light atlas palette');
   const [u,v]=pos(domain().querySelector('[data-water-path]'));
   await mouse(map,'mouseMoved',u,v);
   await wait(()=>focus()===categoryName&&map.dataset.waterActive==='true'&&paths(map)!==base,'real pointer starts original dynamics');
   await wait(()=>domain().querySelectorAll('[data-water-sub]').length>=3,'hover reveals original subcells');
   const start=performance.now();let writes=0,batches=0;
   const observer=new win.MutationObserver(records=>{batches++;writes+=records.filter(r=>r.attributeName==='d').length});
   observer.observe(map,{subtree:true,attributes:true,attributeFilter:['d','transform','opacity','data-water-active']});
   await sleep(220);
   check([...map.querySelectorAll('[data-water-ripple]')].some(e=>parseFloat(win.getComputedStyle(e).opacity)>.02),'Original expanding water ring visible');
   measurements.desktopHover=await capture(map,'desktophover');
   await wait(()=>map.dataset.waterActive==='false','stationary hover settles',3200);
   observer.disconnect();
   const expanded=area(domain().querySelector('[data-water-path]'));
   check(expanded>before*1.25,'Original true Voronoi enlargement '+(expanded/before).toFixed(2)+'x');
   check(writes>0&&batches>0,'Actual finite geometry updates');
   measurements.desktop={areaMultiplier:+(expanded/before).toFixed(3),writes,batches,settleMs:Math.round(performance.now()-start)};
   await idleMeasure(map,'stationary hover',raf);
   const sub=domain().querySelector('[data-water-sub]');const label=sub.querySelector('text');
   const vb=map.viewBox.baseVal,x=Number(label.getAttribute('x'))/vb.width,y=Number(label.getAttribute('y'))/vb.height;
   await mouse(map,'mouseMoved',x,y);await mouse(map,'mousePressed',x,y);await mouse(map,'mouseReleased',x,y);
   await wait(()=>domain().getAttribute('aria-pressed')==='true','click in real subdivided map filters category');
   await away();
   await wait(()=>settled(map,base),'exact original rest after hover',3200);
   check(categories(map)===ids,'All original categories preserved');
   check(card.querySelector('.atlas-detail').textContent.includes(categoryName)&&card.querySelector('.atlas-filter'),'Inspector remains usable outside SVG');
  }else{
   measurements['rest'+width]=await capture(map,'rest'+width);
   // On a touch-size screen the original interaction is tap to expand.
   const [u,v]=pos(domain().querySelector('[data-water-path]'));
   await mouse(map,'mouseMoved',u,v);await mouse(map,'mousePressed',u,v);await mouse(map,'mouseReleased',u,v);
   await wait(()=>focus()===categoryName&&domain().querySelectorAll('[data-water-sub]').length>=3,'Tap opens original inline subcells '+width);
   await wait(()=>map.dataset.waterActive==='false','mobile settled',3200);
   check(area(domain().querySelector('[data-water-path]'))>before*1.20,'Tap expands actual area '+width);
   measurements['mobile'+width]=await capture(map,'mobile'+width);
   const card=map.closest('section'),toggle=card.querySelector('.atlas-index-toggle');
   toggle.click(); await wait(()=>toggle.getAttribute('aria-expanded')==='true','mobile directory open');
   const other=[...card.querySelectorAll('.atlas-row')].find(row=>row.textContent.includes('Иностранные языки'));other.click();
   await wait(()=>!focus()&&card.querySelector('.atlas-detail').textContent.includes('Иностранные языки'),'mobile list synchronises preview');
   check(other.getAttribute('aria-pressed')==='true','Directory can switch direction after a tap '+width);
   toggle.click();
   const reset=[...map.closest('section').querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Сброс фильтров');
   check(!!reset,'Mobile reset visible');reset.click();
   await wait(()=>settled(map,base),'mobile returns to original rest '+width,3200);
  }
  await idleMeasure(map,'idle after '+width,raf);
 }
 map=await resize(1280);let base=paths(map);
 const [u,v]=pos(domain().querySelector('[data-water-path]'));
 await mouse(map,'mouseMoved',u,v);await wait(()=>map.dataset.waterActive==='true','before hidden');
 Object.defineProperty(doc(),'hidden',{configurable:true,value:true});doc().dispatchEvent(new win.Event('visibilitychange'));
 await wait(()=>settled(map,base),'hidden stops immediately');
 delete doc().hidden;doc().dispatchEvent(new win.Event('visibilitychange'));
 await away();await mouse(map,'mouseMoved',u,v);await wait(()=>map.dataset.waterActive==='true','before reduced');
 await fetch('/__reduced?on=1');
 await wait(()=>win.matchMedia('(prefers-reduced-motion: reduce)').matches&&doc().documentElement.dataset.motion==='reduced'&&settled(map,base),'system reduced stops geometry');
 await away();await mouse(map,'mouseMoved',u,v);await sleep(250);
 check(settled(map,base),'System reduced pointer still static');
 const enable=[...map.closest('section').querySelectorAll('button')].find(b=>b.textContent.includes('Включить плавное движение'));
 check(!!enable,'Direct motion control when system reduced');enable.click();
 await wait(()=>doc().documentElement.dataset.motion==='full','explicit full override from map');
 await away();await mouse(map,'mouseMoved',u,v);await wait(()=>map.dataset.waterActive==='true'&&paths(map)!==base,'real motion despite reduced OS');
 await away();await wait(()=>settled(map,base),'full override settles',3200);
 motion.setMotionPreference('reduced');await wait(()=>doc().documentElement.dataset.motion==='reduced','explicit minimal');
 await idleMeasure(map,'explicit reduced idle',raf);
 const group=domain();group.focus();await wait(()=>doc().activeElement===group,'SVG domain keyboard focus');
 await fetch('/__key',{method:'POST'});
 await wait(()=>group.getAttribute('aria-pressed')==='true'||map.dataset.waterFocus===categoryName,'Keyboard activation');
 check(map.dataset.waterActive==='false','Reduced mode keyboard uses immediate accessible drill-down');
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
         file=path.join(tmpdir(),'spriq-cloud-water-'+process.pid+'-'+v.label.replace(/[^a-z0-9]/g,'')+'.png');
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
