// Real Edge regression: actual OS preference, local SPRIQ override, Overview hover,
// accessible activity, water-map finite geometry, touch/hidden and route motion.
// Every API and learner datum is synthetic; separate disposable profile/cache.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const profile=await fs.mkdtemp(path.join(tmpdir(),'spriq-motion-preference-'));
const preferenceKey='spriq_motion_preference_v1';
const mapSel='[data-testid="cloud-map-geometry"]';
let edge,server,ws,diagnostic,actualOsReduced;
const checks=[],runtimeErrors=[],samples=[];
const check=(condition,label,detail)=>{assert.ok(condition,label+(detail?' '+JSON.stringify(detail):''));checks.push(label);};
const equal=(value,expected,label)=>{assert.deepEqual(value,expected,label);checks.push(label);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(read,label,ms=20000){const t=Date.now()+ms;while(Date.now()<t){try{const value=await read();if(value)return value;}catch{}await sleep(40);}throw Error('Timeout: '+label);}
try{
 server=await createServer({root,cacheDir:path.join(profile,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'motion-preference-fixture',configureServer(v){v.middlewares.use((req,res,next)=>{
   const u=new URL(req.url,'http://fixture.invalid'),p=u.pathname;
   if(p==='/__motion_fixture'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><title>SPRIQ motion fixture</title>');return;}
   if(p==='/__motion_storage'){
     const mode=u.searchParams.get('mode');if(!['system','full','reduced'].includes(mode)){res.statusCode=400;res.end();return;}
     res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><script>localStorage.setItem('+JSON.stringify(preferenceKey)+','+JSON.stringify(mode)+');</script>');return;
   }
   if(p.startsWith('/api/')){
     const data=p==='/api/auth/me'?{authenticated:false,user:null}:p==='/api/courses'?{courses:[]}:p.includes('health')?{ok:true}:p.includes('demand')?{demandByCategory:{}}:{};
     res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(data));return;
   }
   next();
 });}}]});
 await server.listen(0);
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+path.join(profile,'browser'),origin+'/__motion_fixture'],{windowsHide:true,stdio:'ignore'});
 const port=await wait(async()=> (await fs.readFile(path.join(profile,'browser','DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await wait(async()=> (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page'&&p.url.startsWith(origin)),'debug page');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let serial=0;const commands=new Map();
 function send(method,params={}){return new Promise((resolve,reject)=>{const id=++serial;commands.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
 ws.addEventListener('message',e=>{
   const value=JSON.parse(e.data);
   if(commands.has(value.id)){const c=commands.get(value.id);commands.delete(value.id);value.error?c.reject(Error(JSON.stringify(value.error))):c.resolve(value.result);}
   if(value.method==='Runtime.exceptionThrown'){const d=value.params.exceptionDetails;runtimeErrors.push(d.exception?.description??d.text);}
 });
 async function ev(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;}
 const j=JSON.stringify,q=s=>'document.querySelector('+j(s)+')';
 diagnostic=()=>ev('({url:location.href,motion:document.documentElement.dataset.motion,preference:document.documentElement.dataset.motionPreference,os:matchMedia("(prefers-reduced-motion: reduce)").matches,screen:document.body?.innerText?.slice(0,2000),events:window.motionFixtureEvents?.slice(-10)})');
 const viewport=async(width,height,touch=false)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch});await send('Emulation.setTouchEmulationEnabled',touch?{enabled:true,maxTouchPoints:1}:{enabled:false});await sleep(120);};
 const os=async(mode)=>{await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:mode}]});await sleep(100);};
 const state=()=>ev('({raw:document.documentElement.dataset.motionPreference,effective:document.documentElement.dataset.motion,os:matchMedia("(prefers-reduced-motion: reduce)").matches,stored:localStorage.getItem('+j(preferenceKey)+')})');
 const assertState=async(raw,effective,label)=>{await wait(async()=>{const s=await state();return s.raw===raw&&s.effective===effective;},label);const s=await state();equal([s.raw,s.effective],[raw,effective],label);return s;};
 const exists=selector=>wait(()=>ev('!!'+q(selector)),selector);
 const eventInstall=()=>ev('(()=>{if(window.motionFixtureEvents)return true;window.motionFixtureEvents=[];for(const type of ["transitionrun","animationstart"])document.addEventListener(type,e=>{const el=e.target;window.motionFixtureEvents.push({type,name:e.animationName??e.propertyName,route:location.hash,element:el.tagName,cls:typeof el.className==="string"?el.className:el.className?.baseVal??"",overview:!!el.closest(".overview-workspace"),at:performance.now()})});return true})()');
 const clearEvents=()=>ev('window.motionFixtureEvents=[];true');
 async function route(name,selector){await ev('location.hash='+j('#/'+name)+';true');await wait(()=>ev('location.hash==='+j('#/'+name)+'&&!!'+q(selector)+'&&!document.querySelector(".page-loader")'),name);await eventInstall();}
 async function rect(selector){await exists(selector);return ev('(()=>{const e='+q(selector)+';e.scrollIntoView({block:"center",inline:"center",behavior:"instant"});const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()');}
 async function move(x,y){await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});}
 async function moveTo(selector){const r=await rect(selector);await move(r.x+r.w/2,r.y+r.h/2);return r;}
 async function click(selector){const r=await moveTo(selector);await send('Input.dispatchMouseEvent',{type:'mousePressed',x:r.x+r.w/2,y:r.y+r.h/2,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:r.x+r.w/2,y:r.y+r.h/2,button:'left',clickCount:1});await sleep(80);}
 async function key(key,code=key){const vk={Enter:13,Escape:27,Tab:9,' ':32,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40}[key]??0,entry={key,code,windowsVirtualKeyCode:vk};await send('Input.dispatchKeyEvent',{type:'keyDown',...entry,...(key==='Enter'?{text:'\r',unmodifiedText:'\r'}:key===' '?{text:' ',unmodifiedText:' '}: {})});await send('Input.dispatchKeyEvent',{type:'keyUp',...entry});}
 async function touchAt(selector){const r=await rect(selector),x=r.x+r.w/2,y=r.y+r.h/2;await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 async function fit(width,label){check(await ev('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),label+' '+width+' no overflow');}
 async function choose(mode){
   await route('profile','[data-testid="motion-preference-'+mode+'"]');
   await click('[data-testid="motion-preference-'+mode+'"]');
   await wait(()=>ev(q('[data-testid="motion-preference-'+mode+'"]')+'.getAttribute("aria-pressed")==="true"'),'selected '+mode);
   equal(await ev('localStorage.getItem('+j(preferenceKey)+')'),mode,'Explicit UI choice persists '+mode);
   check(await ev('Array.from(document.querySelectorAll("[data-testid^=motion-preference-]")).filter(b=>b.getAttribute("aria-pressed")==="true").length===1'),'One accessible selected preference');
   check(await ev('document.querySelector("[data-testid=motion-preference-status]")?.getAttribute("aria-live")==="polite"&&document.querySelector("[data-testid=motion-preference-status]").innerText.length>20'),'Preference announces current state accessibly');
 }
 const routeMotion=()=>ev('(()=>{const s=getComputedStyle(document.querySelector(".route-scene"));return {name:s.animationName,duration:s.animationDuration,transition:s.transitionDuration}})()');
 const visual=selector=>ev('(()=>{const e='+q(selector)+';const nodes=[e,...e.querySelectorAll("svg,.overview-link-icon")];return nodes.map(n=>{const s=getComputedStyle(n);return {transform:s.transform,translate:s.translate,scale:s.scale,duration:s.transitionDuration}})})()');
 const movement=value=>value.map(x=>[x.transform,x.translate,x.scale]);
 async function hoverCheck(selector,full,label){
   await rect(selector);await move(1268,8);await sleep(300);
   const before=await visual(selector);await clearEvents();await moveTo(selector);await sleep(55);
   const during=await visual(selector);await sleep(260);const after=await visual(selector);
   const events=await ev('window.motionFixtureEvents.filter(e=>e.overview)');
   samples.push({label,full,before,during,after,events});
   if(full){
     check(JSON.stringify(movement(before))!==JSON.stringify(movement(after)),label+' actual hover movement',after);
     check(events.some(e=>e.type==='transitionrun'&&/scale|translate|transform/.test(e.name)),label+' actual CSS transitionrun',events);
   }else{
     equal(movement(after),movement(before),label+' no hover movement in reduced mode');
     check(!events.some(e=>e.type==='transitionrun'||e.type==='animationstart'),label+' no animation/transition event in reduced mode',events);
   }
   await move(1268,8);await sleep(300);
   equal(movement(await visual(selector)),movement(before),label+' pointer leave returns to baseline');
 }
 const map=()=>ev('(()=>{const svg='+q(mapSel)+';return {active:svg.dataset.waterActive,paths:[...svg.querySelectorAll("[data-water-path]")].map(e=>e.getAttribute("d")),labels:[...svg.querySelectorAll("[data-water-label]")].map(e=>e.getAttribute("transform")),sheen:svg.querySelector("[data-water-sheen]")?.getAttribute("opacity"),rings:[...svg.querySelectorAll("[data-water-ripple]")].map(e=>e.getAttribute("opacity"))}})()');
 const inactive=async()=>wait(async()=> (await map()).active==='false','water settled',3000);
 async function enterMap(){await route('custom_courses',mapSel);await rect(mapSel);await move(1268,8);await sleep(350);await inactive();}
 async function sweepMap(){const r=await rect(mapSel);await move(r.x+r.w*.44,r.y+r.h*.35);await sleep(65);await move(r.x+r.w*.58,r.y+r.h*.52);await sleep(70);return r;}
 async function waitWater(){return wait(async()=>{const data=await map();return data.active==='true'&&data.sheen==='1'?data:null;},'active water',2500);}
 async function assertIdle(base,label){
   if(base)await wait(async()=>{const current=await map();return current.active==='false'&&JSON.stringify(current.paths)===JSON.stringify(base.paths);},label+' exact geometry settle',3200);
   else await inactive();
   const now=await map();
   if(base)equal(now.paths,base.paths,label+' exact geometry restored');
   check(now.rings.every(x=>x==='0'),label+' no residual travelling rings',now);
   await ev('(()=>{window.waterFixtureMutations=0;const svg='+q(mapSel)+';window.waterFixtureObserver?.disconnect();window.waterFixtureObserver=new MutationObserver(records=>window.waterFixtureMutations+=records.length);window.waterFixtureObserver.observe(svg,{attributes:true,subtree:true,attributeFilter:["d","opacity","transform","data-water-active"]});return true})()');
   await sleep(350);equal(await ev('window.waterFixtureMutations'),0,label+' zero water DOM writes while idle');
   await ev('window.waterFixtureObserver.disconnect();true');
 }
 async function crossTab(mode){
   await ev('(()=>{const f=document.createElement("iframe");f.hidden=true;f.id="motion-storage-fixture";f.src="/__motion_storage?mode='+mode+'";document.body.appendChild(f);return true})()');
   await wait(async()=> (await state()).raw===mode,'actual same-origin storage event '+mode);
   await ev('document.getElementById("motion-storage-fixture")?.remove();true');
 }
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['https://fonts.googleapis.com/*','https://fonts.gstatic.com/*','https://cdn.jsdelivr.net/pyodide/*']});
 await viewport(1280,900);
 // No emulated OS override yet: capture the machine's actual native state.
 actualOsReduced=await ev('matchMedia("(prefers-reduced-motion: reduce)").matches');
 if(process.env.SPRIQ_EXPECT_HOST_REDUCED==='1')check(actualOsReduced,'Actual native Windows environment reports reduced=true');
 const fixture=await ev('(()=>{const counts={},details={},key=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");let today="";for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);const k=key(d),count=[8,0,3,1,6,0,2][i];if(i===0)today=k;counts[k]=count;details[k]={lang:count};}localStorage.setItem("spriq_app_state_v1",JSON.stringify({theme:"light",activityByDay:counts,activityDetailsByDay:details}));localStorage.removeItem('+j(preferenceKey)+');return {today,counts};})()');
 await send('Page.navigate',{url:origin+'/#/overview'});await exists('.overview-workspace');await eventInstall();
 await assertState('system',actualOsReduced?'reduced':'full','Actual default follows native OS preference');
 await os('reduce');await assertState('system','reduced','Automatic mode follows live OS reduce');
 check((await state()).os===true,'OS genuinely reduced');
 check((await routeMotion()).name==='none','Reduced route has no entrance animation');
 await hoverCheck('.overview-link',false,'System reduced overview quick link');
 await hoverCheck('.overview-continue',false,'System reduced hero CTA');
 // The first user override is through the real Profile UI.
 await choose('full');await assertState('full','full','Explicit full overrides OS reduce');check((await state()).os,'OS preference unchanged by override');
 await os('no-preference');await assertState('full','full','Explicit full unaffected by live OS no-preference');
 await os('reduce');await assertState('full','full','Explicit full unaffected by live OS reduce');
 await send('Page.reload');await exists('[data-testid="motion-preference-full"]');await eventInstall();
 await assertState('full','full','Full override survives page reload');
 check(await ev(q('[data-testid="motion-preference-full"]')+'.getAttribute("aria-pressed")==="true"'),'Profile reflects persisted override');
 await clearEvents();await route('overview','.overview-workspace');
 await wait(()=>ev('window.motionFixtureEvents.some(e=>e.type==="animationstart"&&e.name==="spriqEnter"&&e.route==="#/overview")'),'actual route animation');
 const rm=await routeMotion();
 check(rm.name==='spriqEnter'&&parseFloat(rm.duration)>0&&parseFloat(rm.duration)<=.4,'Effective full route entrance duration',rm);
 await fit(1280,'Overview');
 await hoverCheck('.overview-link',true,'Explicit full Overview quick link');
 await hoverCheck('.overview-continue',true,'Explicit full hero CTA');
 // The effective preference can change during an already closing overlay.
 const search='.desktop-topbar .search-trigger';await click(search);await exists('.search-drawer[role="dialog"]');
 await key('Escape');check(await ev('!!document.querySelector(".search-drawer.is-closing")||!!document.querySelector(".search-drawer[inert]")'),'Full motion overlay has inert closing afterimage');await crossTab('reduced');await assertState('reduced','reduced','Active preference changed during overlay dismissal');
 await wait(()=>ev('!document.querySelector(".search-drawer")'),'closing overlay cleanup');
 check(await ev('document.activeElement===document.querySelector('+j(search)+')'),'Changing preference mid-close preserves search trigger focus');
 await crossTab('full');await assertState('full','full','Full override restored via real storage event');
 // Real synthetic study data: chart hover/focus and calendar keyboard/selection.
 equal(await ev('document.querySelectorAll(".overview-weekbar[data-day-key]").length'),7,'Seven actual day bars');
 const todayBar='.overview-weekbar[data-day-key="'+fixture.today+'"]';
 await moveTo(todayBar);await exists('.overview-week-readout');await sleep(110);
 check(await ev('document.querySelector(".overview-week-readout").innerText.includes("8")'),'Weekly hover readout uses stored real count');
 const todayCell='.overview-day[data-day-key="'+fixture.today+'"]';
 await moveTo(todayCell);await exists('.overview-day-preview');await sleep(100);
 check(await ev('document.querySelector(".overview-day-preview").innerText.includes("8")'),'Calendar hover previews actual count');
 await ev(q(todayCell)+'.focus();true');check(await ev('document.activeElement==='+q(todayCell)),'Calendar day receives keyboard focus');await key(' ','Space');
 await exists('.overview-day-detail');check(await ev(q(todayCell)+'.getAttribute("aria-pressed")==="true"'),'Keyboard selects real calendar day');
 check(await ev('document.querySelector(".overview-day-detail").innerText.includes("8")'),'Calendar selected detail actual count');
 await click('.overview-day-detail button');check(await ev('!document.querySelector(".overview-day-detail")&&document.activeElement?.dataset.dayKey==='+j(fixture.today)),'Calendar dismiss restores keyboard focus');
 // Water motion from actual pointer movement, not a timer or mocked geometry.
 await enterMap();const base=await map();
 check(base.paths.length>3,'Real course-water map geometry');
 check(await ev('matchMedia("(any-hover: hover) and (any-pointer: fine)").matches'),'Desktop fine pointer enabled');
 await sweepMap();const live=await waitWater();check(JSON.stringify(live.paths)!==JSON.stringify(base.paths),'Pointer physically deforms SVG path geometry');
 check(live.labels.some(x=>x!==null)||Number(live.sheen)>0,'Visible water pressure/ripple');
 await assertIdle(null,'Stationary pointer finite settle');
 await sweepMap();await waitWater();await move(1268,8);await assertIdle(base,'Pointer leave finite settle');
 await sweepMap();await waitWater();await ev('window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"});true');
 await wait(()=>ev('document.querySelector('+j(mapSel)+').getBoundingClientRect().bottom<0'),'map offscreen');
 await assertIdle(base,'Offscreen map stops');await rect(mapSel);
 // Hidden lifecycle is fired on the real owning document; no OS settings changed.
 await sweepMap();await waitWater();
 await ev('Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>"hidden"});document.dispatchEvent(new Event("visibilitychange"));true');
 await assertIdle(base,'Hidden lifecycle stops active map');
 check(await ev('document.documentElement.hasAttribute("data-motion-hidden")'),'Hidden document freezes CSS compositor');
 await ev('delete document.hidden;delete document.visibilityState;document.dispatchEvent(new Event("visibilitychange"));true');
 await assertIdle(base,'Visible again without new pointer input');
 check(await ev('!document.documentElement.hasAttribute("data-motion-hidden")'),'Visible document releases CSS freeze');
 await sweepMap();await waitWater();await crossTab('reduced');
 await assertState('reduced','reduced','Real storage event applies reduced immediately');
 await assertIdle(base,'Preference change stops currently active map');
 await sweepMap();await sleep(160);equal((await map()).active,'false','Reduced map ignores pointer movement');
 // Explicit reduced overrides system no-preference; Profile still accurately selected.
 await os('no-preference');await choose('reduced');await assertState('reduced','reduced','Explicit reduced overrides OS no-preference');
 check(!(await state()).os,'OS no-preference remains unchanged');
 await send('Page.reload');await exists('[data-testid="motion-preference-reduced"]');await eventInstall();
 await assertState('reduced','reduced','Reduced override survives reload under OS no-preference');
 await route('overview','.overview-workspace');
 check((await routeMotion()).name==='none','Explicit reduced route does not animate');
 await hoverCheck('.overview-link',false,'Explicit reduced Overview hover');
 await choose('system');await assertState('system','full','System resumes OS no-preference');
 await os('reduce');await assertState('system','reduced','System reacts live to OS reduce again');
 // Explicit full touch viewports: no persistent hover or water scheduler on touch.
 await choose('full');await assertState('full','full','Explicit full for responsive tests');
 for(const width of [320,390]){
   await viewport(width,844,true);await route('overview','.overview-workspace');await fit(width,'Touch Overview');
   await touchAt('.overview-day[data-day-key="'+fixture.today+'"]');
   check(await ev('!document.querySelector(".overview-link:hover")'),'Touch does not retain unrelated hover');
   await enterMap();await fit(width,'Touch water map');
   const touchBase=await map();
   check(await ev('!matchMedia("(any-hover: hover) and (any-pointer: fine)").matches'),'Touch pointer is not fine');
   await touchAt('[data-water-label][data-water-category="Программирование"]');
   await wait(()=>ev('document.querySelector('+j(mapSel)+').querySelectorAll("[data-water-sub]").length>0'),'real touch drilldown '+width);await inactive();
   check(await ev('document.querySelector('+j(mapSel)+').querySelectorAll("[data-water-sub]").length>0'),'Original touch tap expands inline subcells '+width);
   await assertIdle(null,'Touch '+width+' zero idle map activity');
   await click('section.cloud-map button[aria-label="Сброс фильтров"]');await assertIdle(touchBase,'Touch '+width+' exact reset');
 }
 await viewport(1280,900);await enterMap();
 const keyboardBase=await map();
 const categoryIndex=await ev('Array.from(document.querySelectorAll("g[data-water-category]")).findIndex(e=>e.getAttribute("aria-pressed")!=="true")');
 check(categoryIndex>=0,'A different unselected water category is available');
 const category='.original-water-map > g > g[data-water-category]:nth-child('+(categoryIndex+1)+')';
 await ev(q(category)+'.focus();true');check(await ev('document.activeElement==='+q(category)),'Map category receives keyboard focus');await key(' ','Space');
 await inactive();
 if(!await ev(q(category)+'.getAttribute("aria-pressed")==="true"'))await key(' ','Space');
 await wait(()=>ev(q(category)+'.getAttribute("aria-pressed")==="true"'),'Map category keyboard state');
 await assertIdle(null,'Keyboard interaction no water loop');
 await key('Escape');await assertIdle(keyboardBase,'Keyboard Escape restores geometry');
 // Corrupt local preference must not force motion. Default system follows current OS.
 await ev('localStorage.setItem('+j(preferenceKey)+',"invalid-fixture");true');
 await send('Page.reload');await exists(mapSel);
 await assertState('system','reduced','Malformed stored preference safely falls back to system');
 check(runtimeErrors.length===0,'No runtime exceptions',runtimeErrors);
 console.log(JSON.stringify({ok:true,actualOsReduced,checks,samples,runtimeErrors},null,2));
}catch(error){
 console.error(JSON.stringify({ok:false,actualOsReduced,checks,samples,error:String(error),diagnostic:await diagnostic?.().catch(()=>null),runtimeErrors},null,2));
 process.exitCode=1;
}finally{
 ws?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(profile),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-motion-preference-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
