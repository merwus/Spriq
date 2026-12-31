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
 frame.style.width='1280px';frame.style.height='900px';
 const map=await wait(()=>doc()?.querySelector('[data-testid="cloud-map-geometry"]'),'Course map');
 map.scrollIntoView({block:'center'});await sleep(350);
 const paths=()=>[...map.querySelectorAll('[data-water-path]')].map(e=>e.getAttribute('d')).join('|');
 const initial=paths();
 const coords=(u,v)=>{const a=frame.getBoundingClientRect(),b=map.getBoundingClientRect();return {x:a.left+b.left+b.width*u,y:a.top+b.top+b.height*v};};
 const mouse=async(type,u,v)=>{
   const p=coords(u,v),r=await fetch('/__pointer',{method:'POST',body:JSON.stringify({type,x:p.x,y:p.y})});
   if(!r.ok)throw Error('CDP pointer input failed');
 };
 const away=()=>fetch('/__pointer',{method:'POST',body:JSON.stringify({type:'mouseMoved',x:2,y:4})});
 const capture=async label=>{const a=frame.getBoundingClientRect(),b=map.getBoundingClientRect();const r=await fetch('/__capture',{method:'POST',body:JSON.stringify({label,clip:{x:a.left+b.left,y:a.top+b.top,width:b.width,height:b.height,scale:1}})});return (await r.json()).file??null};
 const settled=()=>map.dataset.waterActive==='false'&&paths()===initial;
 check(frame.contentWindow.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches,'Desktop pointer supports interactive water surface');
 await idleMeasure(map,'Course map before interaction');
 const restPicture=await capture('rest');
 let records=0,dWrites=0,batches=0;
 const observer=new frame.contentWindow.MutationObserver(changes=>{records+=changes.length;batches++;dWrites+=changes.filter(x=>x.attributeName==='d').length;});
 const beforeMouse=await metric(),start=performance.now();
 observer.observe(map,{subtree:true,attributes:true,attributeFilter:['d','transform','opacity','data-water-active']});
 await mouse('mouseMoved',.29,.49);
 await wait(()=>map.dataset.waterActive==='true'&&paths()!==initial,'Water deformation from real pointer');
 for(let i=1;i<=16;i++){await mouse('mouseMoved',.29+i*.028,.49+Math.sin(i*.39)*.09);await sleep(23);}
 check(paths()!==initial,'CDP mouse movement bends actual SVG boundary paths');
 check([...map.querySelectorAll('[data-water-ripple]')].some(e=>Number(e.getAttribute('opacity'))>.02),'Visible travelling water ripples on hover');
 const hoverPicture=await capture('hover');
 await away();await wait(settled,'Return to byte-exact resting geometry',2500);
 observer.disconnect();const afterMouse=await metric();
 measurements['Course map water interaction']={
   durationMs:Math.round(performance.now()-start),pointerEvents:17,mutationRecords:records,dAttributeWrites:dWrites,
   svgMutationBatches:batches,layouts:afterMouse.LayoutCount-beforeMouse.LayoutCount,
   styleRecalculations:afterMouse.RecalcStyleCount-beforeMouse.RecalcStyleCount,
   scriptSeconds:+(afterMouse.ScriptDuration-beforeMouse.ScriptDuration).toFixed(4),
   screenshots:{rest:restPicture,hover:hoverPicture},
 };
 check(dWrites>0&&batches>0,'Water interaction has bounded, finite SVG write batches');
 check(paths()===initial,'Leaving surface restores exact geometry after settling');
 await idleMeasure(map,'Course map after settling');
 // Start a real click wave using a visible label anchor, and retain filtering.
 const pLabel=map.querySelector('[data-water-label][data-water-category="Программирование"]');
 const vb=map.viewBox.baseVal;
 const u=Number(pLabel.getAttribute('x'))/vb.width,v=Number(pLabel.getAttribute('y'))/vb.height;
 await mouse('mouseMoved',u,v);await mouse('mousePressed',u,v);await mouse('mouseReleased',u,v);
 await wait(()=>map.dataset.waterActive==='true','Click water wave');
 const section=map.closest('section');
 await wait(()=>[...section.querySelectorAll('button[aria-pressed=true]')].some(b=>b.textContent.includes('Программирование')),'Click filters category');
 const clickPicture=await capture('click');measurements['Course map water interaction'].screenshots.click=clickPicture;
 await away();await wait(settled,'Click ripple returns to rest',2500);
 check(!!section.querySelector('[aria-label="Подразделы"]')?.querySelectorAll('button').length,'Map click preserves nested category selection');
 await btn(b=>section.contains(b)&&b.textContent.includes('Сброс фильтров'),'Reset after map click');
 // Hidden/offscreen and preference changes cancel in-progress deformation.
 await mouse('mouseMoved',.46,.46);await wait(()=>map.dataset.waterActive==='true','Motion before hidden');
 const hiddenMapDoc=doc();Object.defineProperty(hiddenMapDoc,'hidden',{configurable:true,value:true});
 hiddenMapDoc.dispatchEvent(new frame.contentWindow.Event('visibilitychange'));await wait(settled,'Hidden cancels surface');
 await sleep(180);check(settled(),'Hidden document immediately resets water surface');
 delete hiddenMapDoc.hidden;hiddenMapDoc.dispatchEvent(new frame.contentWindow.Event('visibilitychange'));
 await mouse('mouseMoved',.39,.51);await wait(()=>map.dataset.waterActive==='true','Motion before offscreen');
 frame.style.height='80px';for(let n=map.parentElement;n;n=n.parentElement)n.scrollTop=0;frame.contentWindow.scrollTo(0,0);
 await wait(settled,'Offscreen cancels surface',3500);check(settled(),'Leaving viewport cancels animation driver');
 frame.style.height='900px';map.scrollIntoView({block:'center'});await sleep(250);
 await mouse('mouseMoved',.52,.47);await wait(()=>map.dataset.waterActive==='true','Motion before reduced preference');
 await fetch('/__reduced?on=1');
 await wait(()=>frame.contentWindow.matchMedia('(prefers-reduced-motion: reduce)').matches&&settled(),'Reactive reduced-motion reset water');
 await mouse('mouseMoved',.42,.51);await mouse('mouseMoved',.65,.43);await sleep(200);
 check(settled(),'Reduced motion stays static even with real pointer movement');
 await fetch('/__reduced?on=0');await wait(()=>!frame.contentWindow.matchMedia('(prefers-reduced-motion: reduce)').matches,'Restore normal preference');
 await away();
 // Touch is independently inert even when ordinary motion is enabled.
 const touchRect=map.getBoundingClientRect();
 map.dispatchEvent(new frame.contentWindow.PointerEvent('pointermove',{pointerType:'touch',clientX:touchRect.left+touchRect.width*.4,clientY:touchRect.top+touchRect.height*.5,bubbles:true}));
 await sleep(160);check(settled(),'Touch input remains static');
 const domain=await btn(b=>section.contains(b)&&b.textContent.includes('Программирование'),'Choose category by native button');
 check(domain.tagName==='BUTTON'&&domain.tabIndex===0&&!domain.disabled&&domain.getAttribute('aria-pressed')==='true'&&section.querySelector('[aria-label="Подразделы"]')?.querySelectorAll('button').length>0,'Category exposes keyboard-accessible native nested filters');
 check(paths()===initial,'Selecting a category by button retains exact top-level geometry');
 const sub=section.querySelector('[aria-label="Подразделы"] button');sub.click();await sleep(120);
 check(paths()===initial,'Subcategory click does not recalculate resting polygons');
 await btn(b=>section.contains(b)&&b.textContent.includes('Сброс фильтров'),'Reset filters');
 frame.style.width='390px';frame.style.height='780px';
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
