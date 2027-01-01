/** Isolated real Edge smoke for shell motion, focus and reduced-motion behavior.
 * Run: node tests/shell-motion-browser.mjs
 * SPRIQ_SHELL_SCREENSHOTS=1 retains fixture screenshots in a new temporary directory.
 */
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser = process.env.SPRIQ_BROWSER || (process.platform === 'win32' ? path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe') : 'chromium');
const sleep = n => new Promise(resolve => setTimeout(resolve, n));
async function wait(read, label, timeout=25000) {
  const end=Date.now()+timeout;
  while(Date.now()<end) { try { const result=await read(); if(result)return result; } catch {} await sleep(30); }
  throw Error('Timeout: '+label);
}
const profile=await fs.mkdtemp(path.join(tmpdir(),'spriq-shell-motion-'));
const screenshots=process.env.SPRIQ_SHELL_SCREENSHOTS==='1' ? await fs.mkdtemp(path.join(tmpdir(),'spriq-shell-motion-shots-')) : null;
const checks=[];
let server, edge, socket, diagnose;
const errors=[];
function check(value,label) { assert.ok(value,label);checks.push(label); }
try {
  server=await createServer({root,cacheDir:path.join(profile,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'shell-motion-fixtures',configureServer(v){v.middlewares.use((req,res,next)=>{
    const url=req.url?.split('?')[0];if(url==='/__shell_fixture'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><title>Fixture</title>');return;}
    if(url?.startsWith('/api/')) { res.setHeader('content-type','application/json'); res.end(JSON.stringify(url==='/api/auth/me'?{authenticated:false}:url==='/api/courses'?{courses:[]}:{}));return; }
    next();
  });}}]});
  await server.listen(0);
  const origin='http://127.0.0.1:'+server.httpServer.address().port;
  edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,origin+'/__shell_fixture'],{windowsHide:true,stdio:'ignore'});
  const port=await wait(async()=> (await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
  const target=await wait(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'page');
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let id=0;const commands=new Map();
  socket.addEventListener('message',e=>{const value=JSON.parse(e.data);if(commands.has(value.id)){const {resolve,reject}=commands.get(value.id);commands.delete(value.id);if(value.error)reject(Error(JSON.stringify(value.error)));else resolve(value.result);}if(value.method==='Runtime.exceptionThrown')errors.push(value.params.exceptionDetails?.exception?.description||value.params.exceptionDetails?.text);if(value.method==='Network.responseReceived'&&value.params.response.status>=400&&value.params.response.url.startsWith(origin))errors.push(value.params.response.status+' '+value.params.response.url);});
  const send=(method,params={})=>new Promise((resolve,reject)=>{let key=++id;commands.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  diagnose=()=>evaluate("({url:location.href,ready:document.readyState,theme:document.documentElement.dataset.theme,active:document.activeElement?.outerHTML?.slice(0,200),screen:document.body?.innerText?.slice(0,1200)})");
  await send('Page.enable');await send('Network.enable');await send('Runtime.enable');
  await send('Network.setBlockedURLs',{urls:['https://fonts.googleapis.com/*','https://fonts.gstatic.com/*']});
  const click=selector=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing '+${JSON.stringify(selector)});e.focus({preventScroll:true});e.click();return true;})()`);
  const escape=()=>send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27}).then(()=>send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27}));
  const raf=`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`;
  const frame=()=>evaluate(raf);
  const snapshot=async name=>{if(!screenshots)return;const {data}=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(screenshots,name+'.png'),Buffer.from(data,'base64'));};
  const media=reduce=>send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduce?'reduce':'no-preference'}]});
  async function load(width,height,theme,reduce=false,motionPreference='system') {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await media(reduce);
    await send('Page.navigate',{url:origin+'/__shell_fixture'});
    await wait(()=>evaluate("location.pathname==='/__shell_fixture'&&document.readyState==='complete'"),'fixture');
    await evaluate(`localStorage.clear();localStorage.setItem('spriq_app_state_v1',JSON.stringify({theme:${JSON.stringify(theme)}}));localStorage.setItem('spriq_sidebar_pinned_v1','0');if(${JSON.stringify(motionPreference)}!=='system')localStorage.setItem('spriq_motion_preference_v1',${JSON.stringify(motionPreference)});true`);
    await send('Page.navigate',{url:origin+'/#/overview'});
    await wait(()=>evaluate(`document.querySelector('.overview-dashboard')&&document.documentElement.dataset.theme===${JSON.stringify(theme)}`),'overview');
    await evaluate('document.fonts.ready.then(()=>true)');
    await evaluate(`window.motionEvents=[];document.addEventListener('animationstart',e=>window.motionEvents.push({name:e.animationName,cls:typeof e.target.className==='string'?e.target.className:'svg',route:location.hash}));document.addEventListener('transitionrun',e=>window.motionEvents.push({name:e.propertyName,cls:typeof e.target.className==='string'?e.target.className:'svg',route:location.hash}));true`);
    await sleep(300);
  }
  for(const [width,height,theme] of process.env.SPRIQ_SHELL_REDUCED_ONLY==='1'?[]:[[320,760,'light'],[390,844,'dark'],[1280,900,'light'],[1280,900,'dark']]) {
    const name=width+' '+theme;
    await load(width,height,theme);
    check(await evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"),name+' no horizontal overflow');
    check(await evaluate("getComputedStyle(document.querySelector('.route-scene')).animationName==='spriqEnter'"),name+' route entrance');
    await snapshot('overview-'+width+'-'+theme);
    await click('.overview-history-toggle');await frame();
    await click('.overview-day[aria-current="date"]');
    await frame();
    check(await evaluate("document.querySelector('.overview-day[aria-pressed=true]')?.getAnimations().some(a=>a.animationName==='spriqConfirm') || window.motionEvents.some(e=>e.name==='spriqConfirm'&&e.cls.includes('overview-day'))"),name+' calendar selection pulse');
    check(await evaluate("document.querySelector('.overview-day-detail')?.getAnimations().some(a=>a.animationName==='spriqEnter')||window.motionEvents.some(e=>e.name==='spriqEnter'&&e.cls.includes('overview-day-detail'))"),name+' calendar detail entrance');
    await click('.overview-day-detail button');
    check(await evaluate("!document.querySelector('.overview-day-detail')&&document.activeElement?.classList.contains('overview-day')"),name+' detail close restores selected day');
    const trigger=width<=960?'.mobile-header button[aria-label="Поиск"]':'.desktop-topbar .search-trigger';
    await click(trigger);
    await wait(()=>evaluate("document.querySelector('.search-drawer[role=dialog]')&&document.activeElement?.role==='combobox'"),'search focus');
    check(await evaluate("getComputedStyle(document.querySelector('.search-drawer')).animationName==='spriqPanelIn'"),name+' palette entrance');
    await sleep(270);await snapshot('palette-'+width+'-'+theme);
    await escape();await frame();
    check(await evaluate(`!document.querySelector('.search-drawer[role=dialog]')&&document.activeElement===document.querySelector(${JSON.stringify(trigger)})`),name+' Escape releases palette focus and role immediately');
    check(await evaluate("!document.querySelector('.search-drawer')||document.querySelector('.search-drawer').inert"),name+' exiting palette inert');
    // Reopen while closing; the abandoned exit timer must not remove the new dialog.
    await click(trigger);await sleep(280);
    check(await evaluate("document.querySelectorAll('.search-drawer[role=dialog]').length===1&&document.activeElement?.role==='combobox'"),name+' rapid palette reopen safe');
    await escape();await sleep(230);
    check(await evaluate("!document.querySelector('.search-drawer')"),name+' completed palette exit removes DOM');
    const nav=width<=960?'.mobile-nav .mobile-nav-btn:nth-child(2)':'.sidebar-nav .nav-item:nth-child(2)';
    await click(nav);
    await wait(()=>evaluate("location.hash==='#/learning'&&document.querySelector('.route-scene')&&!document.querySelector('.page-loader')&&document.querySelector('main').innerText.length>60"),'learning loaded');
    await wait(()=>evaluate("window.motionEvents.some(e=>e.name==='spriqEnter'&&e.cls==='route-scene'&&e.route==='#/learning')"),'route animation');
    check(await evaluate("document.querySelector('[aria-current=page].active')!==null&&document.documentElement.scrollWidth<=document.documentElement.clientWidth"),name+' lazy navigation and active indicator without overflow');
    if(width>960) {
      await sleep(280);
      await evaluate("document.activeElement?.blur()");
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1100,y:500});
      await sleep(300);
      check(await evaluate("Math.round(document.querySelector('.sidebar').getBoundingClientRect().width)===72&&parseFloat(getComputedStyle(document.querySelector('.main-area')).marginLeft)===72"),name+' collapsed rail baseline');
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:22,y:120});await sleep(65);
      const during=await evaluate("({width:document.querySelector('.sidebar').getBoundingClientRect().width,margin:parseFloat(getComputedStyle(document.querySelector('.main-area')).marginLeft)})");
      check(during.width>72&&during.width<246&&during.margin===72,name+' hover animates fixed rail only');
      await sleep(300);
      check(await evaluate("Math.round(document.querySelector('.sidebar').getBoundingClientRect().width)===246"),name+' hover expansion settles');
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1100,y:500});await sleep(300);
      await click('.sidebar button[aria-label="Закрепить панель"]');await sleep(320);
      check(await evaluate("Math.round(parseFloat(getComputedStyle(document.querySelector('.main-area')).marginLeft))===246"),name+' explicit pin repositions content');
      await click('.sidebar button[aria-label="Свернуть панель"]');await sleep(320);
      check(await evaluate("Math.round(parseFloat(getComputedStyle(document.querySelector('.main-area')).marginLeft))===72"),name+' explicit unpin settles');
      const login=await evaluate("Array.from(document.querySelectorAll('.desktop-actions button')).find(e=>e.textContent.trim()==='Войти')?.outerHTML");
      assert.ok(login);
      await evaluate("(()=>{const b=Array.from(document.querySelectorAll('.desktop-actions button')).find(e=>e.textContent.trim()==='Войти');b.id='fixture-login';b.focus();b.click()})()");
    } else {
      await click('.mobile-header .profile-chip');
      await wait(()=>evaluate("location.hash==='#/profile'&&Array.from(document.querySelectorAll('main button')).some(e=>e.textContent.trim().includes('Войти'))"),'profile login');
      await evaluate("(()=>{const b=Array.from(document.querySelectorAll('main button')).find(e=>e.textContent.trim().includes('Войти'));b.id='fixture-login';b.focus();b.click()})()");
    }
    await wait(()=>evaluate("document.querySelector('.auth-panel[role=dialog]')&&document.activeElement?.id==='spriq-identifier'"),'auth focus');
    check(await evaluate("getComputedStyle(document.querySelector('.auth-panel')).animationName==='spriqPanelIn'"),name+' auth entrance');
    await sleep(270);await snapshot('auth-'+width+'-'+theme);
    await click('.auth-panel .segmented-btn:nth-child(2)');await frame();
    check(await evaluate("document.activeElement?.id==='spriq-username'&&document.querySelector('.auth-form').classList.contains('motion-enter')"),name+' auth mode changes and focuses new field');
    const setPassword=value=>evaluate(`(()=>{const input=document.getElementById('spriq-password');input.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new Event('input',{bubbles:true}));return input.value})()`);
    assert.equal(await setPassword('a'),'a');
    await wait(()=>evaluate("!!document.querySelector('.auth-strength .progress-fill')"),'strength indicator');
    await frame();
    assert.equal(await setPassword('aB123456!'),'aB123456!');await frame();
    await wait(()=>evaluate("window.motionEvents.some(e=>e.name==='width'&&e.cls==='progress-fill')"),'strength width transition');
    check(await evaluate("getComputedStyle(document.querySelector('.auth-strength .progress-fill')).transitionProperty.includes('width')"),name+' strength bar changes smoothly');
    await escape();await frame();
    check(await evaluate("!document.querySelector('.auth-panel[role=dialog]')&&document.activeElement?.id==='fixture-login'"),name+' auth Escape restores trigger immediately');
    check(await evaluate("!document.querySelector('.auth-overlay')||document.querySelector('.auth-overlay').inert"),name+' exiting auth inert');
    await sleep(220);
  }
  await load(390,844,'dark',true);
  check(await evaluate("getComputedStyle(document.querySelector('.route-scene')).animationName==='none'&&getComputedStyle(document.querySelector('.overview-continue')).transitionProperty==='none'"),'reduced motion disables transitions and animation');
  await click('.overview-history-toggle');await frame();
    await click('.overview-day[aria-current="date"]');await frame();
  check(await evaluate("document.querySelector('.overview-day[aria-pressed=true]')&&getComputedStyle(document.querySelector('.overview-day[aria-pressed=true]')).animationName==='none'&&!!document.querySelector('.overview-day-detail')"),'reduced motion retains calendar action');
  await click('.mobile-header button[aria-label="Поиск"]');await wait(()=>evaluate("!!document.querySelector('.search-drawer')"),'lazy search ready');await frame();
  check(await evaluate("getComputedStyle(document.querySelector('.search-drawer')).animationName==='none'&&document.activeElement?.role==='combobox'"),'reduced motion dialog still focuses');
  await escape();await frame();
  check(await evaluate("!document.querySelector('.search-drawer')"),'reduced motion closes without exit timer');
  // The explicit per-site choice overrides the OS, while a preference change
  // during a closing overlay releases the inert afterimage immediately.
  await load(390,844,'dark',true,'full');
  check(await evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches&&document.documentElement.dataset.motionPreference==='full'&&document.documentElement.dataset.motion==='full'&&getComputedStyle(document.querySelector('.route-scene')).animationName==='spriqEnter'"),'explicit full overrides OS reduce before route render');
  await click('.mobile-header button[aria-label="Поиск"]');await wait(()=>evaluate("!!document.querySelector('.search-drawer')"),'lazy search ready');await frame();
  check(await evaluate("getComputedStyle(document.querySelector('.search-drawer')).animationName==='spriqPanelIn'&&document.activeElement?.role==='combobox'"),'explicit full enables palette entrance and focus');
  await escape();
  check(await evaluate("!!document.querySelector('.search-drawer')&&document.querySelector('.search-drawer').inert"),'full override keeps short inert closing afterimage');
  await evaluate("import('/src/services/motionPreference.ts').then(m=>m.setMotionPreference('reduced'))");await frame();
  check(await evaluate("!document.querySelector('.search-drawer')&&document.documentElement.dataset.motion==='reduced'"),'switching reduced removes pending closing afterimage');
  await media(false);await frame();
  check(await evaluate("!matchMedia('(prefers-reduced-motion: reduce)').matches&&document.documentElement.dataset.motion==='reduced'&&getComputedStyle(document.querySelector('.route-scene')).animationName==='none'"),'explicit reduced remains reduced when OS changes');
  await evaluate("import('/src/services/motionPreference.ts').then(m=>m.setMotionPreference('system'))");await frame();
  check(await evaluate("document.documentElement.dataset.motionPreference==='system'&&document.documentElement.dataset.motion==='full'"),'system choice resumes live OS preference');
  await evaluate("import('/src/services/motionPreference.ts').then(m=>m.setMotionPreference('full'))");await media(true);
  const previousDocument=await evaluate('performance.timeOrigin');
  await send('Page.reload');await wait(()=>evaluate(`performance.timeOrigin!==${previousDocument}&&!!document.querySelector('.overview-dashboard')&&document.documentElement.dataset.motionPreference==='full'`),'persisted full reload');
  check(await evaluate("document.documentElement.dataset.motion==='full'&&matchMedia('(prefers-reduced-motion: reduce)').matches"),'explicit full preserved across reload');
  await click('.mobile-header button[aria-label="Поиск"]');await wait(()=>evaluate("!!document.querySelector('.search-drawer')"),'lazy search ready');await frame();
  await evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));true");
  check(await evaluate("document.documentElement.hasAttribute('data-motion-hidden')&&getComputedStyle(document.querySelector('.search-drawer')).animationPlayState==='paused'&&getComputedStyle(document.querySelector('.overview-continue')).transitionProperty==='none'"),'hidden document pauses CSS and disables transitions');
  await escape();await frame();
  check(await evaluate("!document.querySelector('.search-drawer')"),'hidden dialog closes without timer');
  console.log(JSON.stringify({ok:true,checks:checks.length,labels:checks,screenshots},null,2));
} catch(error) {
  console.error(JSON.stringify({ok:false,checks:checks.length,labels:checks,error:String(error),errors:errors.slice(-10),state:await diagnose?.().catch(()=>null),screenshots},null,2));
  process.exitCode=1;
} finally {
  socket?.close();edge?.kill();await server?.close();
  // Only our freshly-created disposable browser profile.
  const resolved=path.resolve(profile),base=path.resolve(tmpdir());
  if(path.dirname(resolved)===base&&path.basename(resolved).startsWith('spriq-shell-motion-')) {
    for(let i=0;i<5;i++){try{await fs.rm(resolved,{recursive:true,force:true});break;}catch{await sleep(150);}}
  }
}
