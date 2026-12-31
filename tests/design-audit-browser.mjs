/** Cross-route design audit, disposable loopback Edge profile and fixture API.
 * Run: node tests/design-audit-browser.mjs
 * Optional: SPRIQ_DESIGN_SCREENSHOTS=1 saves fixture screenshots under a temporary directory.
 */
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER || (process.platform==='win32' ? path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function wait(fn,label,ms=15000){const end=Date.now()+ms;while(Date.now()<end){try {const result=await fn();if(result)return result;}catch{}await sleep(100);}throw Error('Timeout: '+label);}
const profiles=await fs.mkdtemp(path.join(tmpdir(),'spriq-design-browser-'));
const screenshots=process.env.SPRIQ_DESIGN_SCREENSHOTS==='1'?await fs.mkdtemp(path.join(tmpdir(),'spriq-design-screens-')):null;
const scenarios=[
  ['overview','overview'],
  ['learning','learning'],
  ['exam-ege','learning',{spriq_learning_section_v1:'ege'}],
  ['exam-oge','learning',{spriq_learning_section_v1:'oge'}],
  ['programming','learning',{spriq_learning_section_v1:'code'}],
  ['python-lesson','learning',{spriq_learning_section_v1:'code',spriq_code_nav_v1:JSON.stringify({hubTab:'languages',langId:'python',langSubTab:'learn',selectedTopicId:'py_vars',topicTab:'theory',viewingPetProject:false})}],
  ['languages','learning',{spriq_learning_section_v1:'languages'}],
  ...['en','de','fr','es','zh'].map(lang=>['language-'+lang,'learning',{spriq_learning_section_v1:'languages',spriq_lang_selected_v1:lang}]),
  ['assistant','study_assistant'],
  ...['notes','interview','defense'].map(section=>[section,'study_assistant',{spriq_study_assistant_section_v1:section}]),
  ['spriki','spriki'],
  ...['math','logic','finance','blitz','games'].map(section=>[section,'spriki',{spriq_spriki_section_v1:section}]),
  ['custom-courses','custom_courses'],
  ['profile','profile']
];
let edge, server, socket;
try{
  server=await createServer({root,cacheDir:path.join(profiles,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'design-fixtures',configureServer(v){v.middlewares.use((req,res,next)=>{
    const url=req.url?.split('?')[0];if(url==='/__design'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><title>Fixture</title>');return;}
    if(url?.startsWith('/api/')){res.setHeader('content-type','application/json'); res.end(JSON.stringify(url==='/api/auth/me'?{authenticated:false}:url==='/api/courses'?{courses:[]}:{}));return;} next();
  });}}]});
  await server.listen(0);const origin='http://127.0.0.1:'+server.httpServer.address().port;
  edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profiles,origin+'/__design'],{windowsHide:true,stdio:'ignore'});
  const port=await wait(async()=> (await fs.readFile(path.join(profiles,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
  const target=await wait(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'page');
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let id=0;const commands=new Map();
  socket.addEventListener('message',e=>{const value=JSON.parse(e.data);if(commands.has(value.id)){const {resolve,reject}=commands.get(value.id);commands.delete(value.id);if(value.error)reject(Error(JSON.stringify(value.error)));else resolve(value.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{let key=++id;commands.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  await send('Page.enable');await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:['https://fonts.googleapis.com/*','https://fonts.gstatic.com/*']});
  const results=[]; const diagnostics=[]; const only=process.env.SPRIQ_DESIGN_ONLY?.split(',');
  // Every surface in both representative layouts and themes; select additional 390px mobile route checks.
  for(const [width,height,theme] of [[320,760,'light'],[1280,900,'dark'],[390,844,'dark'],[1280,900,'light']]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    for(const [name,route,seed={}] of scenarios){
      if(only&&!only.includes(name))continue;
      if(width===390&&!['overview','learning','python-lesson','language-en','assistant','spriki','custom-courses','profile'].includes(name))continue;
      if(width===1280&&theme==='light'&&!['overview','learning','language-en','custom-courses','profile'].includes(name))continue;
      await send('Page.navigate',{url:origin+'/__design'});
      await wait(()=>evaluate("location.pathname==='/__design' && document.readyState==='complete'"),'fixture '+name);
      await evaluate(`localStorage.clear();localStorage.setItem('spriq_app_state_v1',JSON.stringify({theme:${JSON.stringify(theme)}}));for(const [k,v] of Object.entries(${JSON.stringify(seed)}))localStorage.setItem(k,v);true`);
      await send('Page.navigate',{url:origin+'/?design='+encodeURIComponent(name)+'#/'+route});
      await wait(()=>evaluate(`location.hash==='#/${route}' && document.querySelector('main') && document.querySelector('main').innerText.trim().length>30 && !document.querySelector('main .spin') && document.documentElement.dataset.theme==='${theme}'`),name+' loaded');
      await evaluate('document.fonts.ready.then(()=>true)');await sleep(175);
      const measured=await evaluate(`(()=>{
        const doc=document.documentElement, main=document.querySelector('main'), style=getComputedStyle(doc);
        const rgb=x=>{if(x.startsWith('#')){let h=x.slice(1);return h.length===3?h.split('').map(c=>parseInt(c+c,16)):[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]}let a=x.match(/\\d+(?:\\.\\d+)?/g)?.map(Number);return a?.length>=3?a.slice(0,3):null};
        const l=x=>x.map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
        const contrast=(a,b)=>{a=rgb(style.getPropertyValue(a).trim());b=rgb(style.getPropertyValue(b).trim());if(!a||!b)return null;return +((Math.max(l(a),l(b))+.05)/(Math.min(l(a),l(b))+.05)).toFixed(2)};
        const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'&&(!e.checkVisibility||e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true}))&&(!e.closest('details:not([open])')||!!e.closest('summary'));
        const controls=[...main.querySelectorAll('button,a[href],input,select,textarea,[role=button]')].filter(visible);
        const nameless=controls.filter(e=>!(e.innerText?.trim()||e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.title||e.labels?.length||e.placeholder||e.getAttribute('alt')||e.value?.trim())).slice(0,8).map(e=>e.outerHTML.slice(0,180));
        const tiny=controls.filter(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height)<24;}).length; const tinyExamples=controls.filter(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height)<24;}).slice(0,4).map(e=>({label:e.textContent?.trim().slice(0,80)||e.getAttribute('aria-label')||e.title||e.tagName,size:[Math.round(e.getBoundingClientRect().width),Math.round(e.getBoundingClientRect().height)]}));
        const h=[...main.querySelectorAll('h1,h2')].filter(visible).map(x=>x.textContent.trim()).slice(0,2);
        const lowContrast=[];
        {
          const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;
          const ctx=canvas.getContext('2d',{willReadFrequently:true}),colorCache=new Map();
          const parseColor=x=>{
            if(colorCache.has(x))return colorCache.get(x);
            ctx.clearRect(0,0,1,1);ctx.fillStyle=x;ctx.fillRect(0,0,1,1);
            const [r,g,b,a]=ctx.getImageData(0,0,1,1).data,value=[r,g,b,a/255];colorCache.set(x,value);return value;
          };
          const composite=(fg,bg)=>fg.slice(0,3).map((v,i)=>v*fg[3]+bg[i]*(1-fg[3]));
          const bgCache=new WeakMap();
          function background(e){
            if(!e)return [255,255,255]; if(bgCache.has(e))return bgCache.get(e);
            const st=getComputedStyle(e), c=parseColor(st.backgroundColor); let bg;
            if(st.backgroundImage!=='none')bg=null;
            else if(c&&c[3]>=.999)bg=c.slice(0,3);
            else {const parent=background(e.parentElement);bg=parent&&c?composite(c,parent):parent;}
            bgCache.set(e,bg);return bg;
          }
          for(const el of main.querySelectorAll('p,span,strong,small,div,h1,h2,h3,h4,label,button,a,li,td,summary')){
            if(!visible(el)||el.closest('[disabled],[aria-disabled=true],svg')||!Array.from(el.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue;
            const st=getComputedStyle(el),fg=parseColor(st.color),bg=background(el);
            if(!fg||!bg||st.opacity!=='1')continue;
            const col=composite(fg,bg), ratio=(Math.max(l(col),l(bg))+.05)/(Math.min(l(col),l(bg))+.05),min=parseFloat(st.fontSize)>=24||parseFloat(st.fontSize)>=18.66&&parseInt(st.fontWeight)>=700?3:4.5;
            if(ratio+0.02<min)lowContrast.push({text:el.textContent.trim().slice(0,70),class:typeof el.className==='string'?el.className:'',ratio:+ratio.toFixed(2),color:st.color,bg:bg.map(Math.round)});
          }
          lowContrast.splice(15);
        }
        return {width:doc.clientWidth,scrollWidth:doc.scrollWidth,mainScroll:main.scrollWidth,mainClient:main.clientWidth,headings:h,controls:controls.length,nameless,tiny,tinyExamples,lowContrast,contrast:{textOnSurface:contrast('--text','--surface'),secondaryOnSurface:contrast('--text-secondary','--surface'),mutedOnSurface:contrast('--text-muted','--surface'),accentOnSurface:contrast('--accent','--surface'),textOnBackground:contrast('--text','--bg'),mutedOnBackground:contrast('--text-muted','--bg'),onAccent:contrast('--on-accent','--accent'),activeNavigation:contrast('--nav-active-text','--nav-active-bg'),success:contrast('--success','--success-soft'),warning:contrast('--warning','--warning-soft'),danger:contrast('--danger','--danger-soft'),info:contrast('--info','--info-soft')}};
      })()`);
      const check={name,width,theme,...measured};results.push(check);
      if(measured.scrollWidth>measured.width+2||measured.mainScroll>measured.mainClient+2||Object.values(measured.contrast).some(x=>x!==null&&x<4.5)||measured.nameless.length||measured.tiny||measured.lowContrast.length)diagnostics.push(check);
      if(screenshots&&['overview','learning','python-lesson','language-en','assistant','spriki','custom-courses','profile'].includes(name)){
        const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(screenshots,`${name}-${width}-${theme}.png`),Buffer.from(shot.data,'base64'));
      }
    }
  }
  console.log(JSON.stringify({routes:results.length,diagnostics,tokenContrast:results[0]?.contrast,darkTokenContrast:results.find(r=>r.theme==='dark')?.contrast,screenshots},null,2));
  assert.equal(results.filter(r=>r.scrollWidth>r.width+2||r.mainScroll>r.mainClient+2).length,0,'Horizontal overflow');
  assert.equal(results.filter(r=>Object.values(r.contrast).some(c=>c!==null&&c<4.5)).length,0,'Design token contrast below 4.5:1');
}finally{
  socket?.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
  const actual=await fs.realpath(profiles), temp=await fs.realpath(tmpdir());
  if(path.dirname(actual)===temp&&path.basename(actual).startsWith('spriq-design-browser-'))await fs.rm(actual,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
