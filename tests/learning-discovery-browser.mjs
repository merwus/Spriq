// Real learning/catalog entry flows, not a component fixture.
// A fresh Edge/Chromium profile and loopback mock prevent touching real accounts.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const captureDir=process.env.SPRIQ_CAPTURE_DIR;
const html=`<!doctype html><meta charset="utf-8"><style>body{margin:0}iframe{display:block;border:0;width:1280px;height:930px}</style><iframe></iframe><script type="module">
const frame=document.querySelector('iframe'),doc=()=>frame.contentDocument,win=()=>frame.contentWindow;
const sleep=ms=>new Promise(r=>setTimeout(r,ms)), qs=s=>doc()?.querySelector(s), qa=s=>[...doc().querySelectorAll(s)], checks=[],metrics=[];
async function wait(f,label){const end=Date.now()+18000;while(Date.now()<end){const v=f();if(v)return v;await sleep(50);}throw Error('Timeout: '+label);}
function check(v,label){if(!v)throw Error(label);checks.push(label);}
function fit(label){const w=doc().documentElement;check(w.scrollWidth<=w.clientWidth+1,label+' fits '+w.clientWidth+'px');}
async function resize(w,h=930){frame.style.width=w+'px';frame.style.height=h+'px';await sleep(350);}
async function capture(name){await sleep(110);await fetch('/__capture',{method:'POST',body:JSON.stringify({name,width:parseInt(frame.style.width)||1280,height:parseInt(frame.style.height)||930})});}
function theme(t){doc().documentElement.dataset.theme=t;}
async function route(hash,selector){frame.src='/#/'+hash;await wait(()=>qs(selector),hash);await sleep(500);}
function input(e,v){const setter=Object.getOwnPropertyDescriptor(win().HTMLInputElement.prototype,'value').set;setter.call(e,v);e.dispatchEvent(new (win().Event)('input',{bubbles:true}));}
try {
  await route('learning','.learning-track-grid');
  await win().eval('import("/src/services/motionPreference.ts").then(m=>m.setMotionPreference("full"))');
  for(const w of [320,390,1280]){
    await resize(w);theme('light');await sleep(110);
    fit('Learning light');const cards=qa('.learning-track');
    check(cards.length===5&&cards.every(e=>e.getBoundingClientRect().height>=44&&e.querySelector('.learning-track-art')),'Five reachable course destinations '+w);
    check(!qs('.learning-hub-resume'),'No fake recent lesson for new learner '+w);
    const cardHeight=cards.map(e=>Math.round(e.getBoundingClientRect().height));metrics.push({width:w,learningHeights:cardHeight,total:Math.round(qs('.learning-track-grid').getBoundingClientRect().height)});
    check(w===1280||cardHeight.every(h=>h<180),'Compact mobile navigation '+w);
    await capture('after-learning-'+w+'-light');
    theme('dark');await sleep(140);fit('Learning dark');await capture('after-learning-'+w+'-dark');
  }
  theme('light');const label='Английский',lesson='Местоимения и глагол to be';
  win().localStorage.setItem('spriq_last_learning_spot_v2_guest',JSON.stringify({route:'learning',learningSection:'languages',language:{id:'en',lessonId:'a0_l2'},label,subtitle:lesson,updatedAt:new Date().toISOString()}));
  win().localStorage.removeItem('spriq_learning_section_v1');win().location.reload();
  const resume=await wait(()=>qs('.learning-hub-resume'),'actual recent lesson');check(resume.textContent.includes(lesson),'Resume displays saved lesson title');
  resume.click();await wait(()=>!qs('.learning-hub')&&doc().body.innerText.includes(lesson),'real resumed language lesson');
  check(JSON.parse(win().localStorage.getItem('spriq_last_learning_spot_v2_guest')).language.lessonId==='a0_l2','Resume retains exact lesson id');
  await route('custom_courses','.course-results-heading');
  await wait(()=>qs('.course-catalog-card'),'built-in catalog');
  for(const w of [320,390,1280]){
    await resize(w);theme('light');fit('Catalog light');check(qs('[data-testid=cloud-map-geometry]'),'Water map preserved '+w);
    await capture('after-catalog-'+w+'-light');theme('dark');await sleep(140);fit('Catalog dark');await capture('after-catalog-'+w+'-dark');
  }
  theme('light');
  const count=qa('.course-catalog-card').length,first=qs('.course-catalog-card');
  check(count>0,'Local catalog has real programs');check(Number(qs('.course-result-total').textContent)===count,'Results count is actual visible courses');
  first.querySelector('.course-save-favorite').click();await wait(()=>first.querySelector('.course-save-favorite').getAttribute('aria-pressed')==='true','save favorite');
  const all=qa('[role=tab]')[0];all.focus();all.dispatchEvent(new (win().KeyboardEvent)('keydown',{key:'ArrowRight',bubbles:true}));
  await wait(()=>qa('[role=tab]')[1].getAttribute('aria-selected')==='true','keyboard favorites');
  check(doc().activeElement===qa('[role=tab]')[1]&&qa('[role=tab]').filter(e=>e.tabIndex===0).length===1,'Roving tab focus follows ArrowRight');
  check(qa('.course-catalog-card').length===1,'Saved course is present in Favorites');
  qa('[role=tab]')[0].click();await wait(()=>qs('.atlas-index-toggle'),'return to catalog');
  input(qs('.course-catalog-tools input'),'нет_такой_программы_12345');
  await wait(()=>qs('.course-empty-results')&&qs('.course-result-total').textContent.startsWith('0 из '),'no search results');
  check(qs('.course-empty-results').textContent.includes('Сбросить фильтры'),'No-result state offers a real reset');
  qs('.course-empty-results button').click();await wait(()=>qa('.course-catalog-card').length===count,'reset search');
  qs('.atlas-index-toggle').click();await wait(()=>qa('.atlas-row').length===9,'accessible map list');
  const category=qs('.course-card-byline').textContent.split(' · ').at(-1).trim();
  const row=qa('.atlas-row').find(r=>r.querySelector('span:nth-child(2)').textContent===category);
  if(!row)throw Error('Missing map row for '+category);
  row.click();await wait(()=>qs('.atlas-results')&&qs('.course-result-total').textContent.includes(' из '),'filtered results count');
  check(qs('.atlas-result-count').textContent===String(qa('.course-catalog-card').length),'Map result count matches actual filter');
  qs('.atlas-results').click();await sleep(400);
  check(doc().activeElement===qs('.course-results-heading h2'),'Map CTA focuses results heading');
  await wait(()=>{const h=qs('.course-results-heading').getBoundingClientRect(),card=qs('.course-catalog-card');return h.bottom<win().innerHeight-60&&h.top>=0&&(!card||card.getBoundingClientRect().top<win().innerHeight-60);},'scroll reaches visible results');check(true,'Map CTA scrolls to relevant courses');
  const filter=qs('.course-filter-summary');check(filter&&filter.textContent.includes(category),'Active category remains visible with filters collapsed');
  qa('[role=tab]')[1].click();await wait(()=>qs('.course-result-total').textContent==='1','favorites independent of all-catalog filter');
  check(!qs('.course-filter-summary'),'Catalog filter not leaked into Favorites');
  qa('[role=tab]')[0].click();await wait(()=>qa('.course-catalog-card').length===count,'all catalog restored');
  const toggle=qs('.course-map-toggle');toggle.click();await wait(()=>!qs('[data-testid=cloud-map-geometry]'),'hide map');
  check(toggle.getAttribute('aria-expanded')==='false','Map disclosure describes its state');
  toggle.click();await wait(()=>qs('[data-testid=cloud-map-geometry]'),'reopen map');
  qs('.course-title-open').click();await wait(()=>qs('.cp-workspace'),'start program');
  check(doc().body.innerText.length>100,'Course player opens from catalog');
  await fetch('/__done',{method:'POST',body:JSON.stringify({ok:true,checks,metrics})});
}catch(error){await fetch('/__done',{method:'POST',body:JSON.stringify({ok:false,checks,metrics,error:String(error)})});}
</script>`;
let browserProcess,server,timeout,finish;
const outcome=new Promise(r=>finish=r);
const profile=await fs.mkdtemp(path.join(tmpdir(),'spriq-discovery-browser-'));
try{
 if(captureDir)await fs.mkdir(captureDir,{recursive:true});
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'discovery-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  const u=req.url?.split('?')[0];if(u==='/__discovery'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
  if(u==='/__done'){let b='';for await(const chunk of req)b+=chunk;res.end('ok');finish(JSON.parse(b));return;}
  if(u==='/__capture'){
   let body='';for await(const chunk of req)body+=chunk;
   if(captureDir){
    const {name,width,height}=JSON.parse(body),[port]=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/);
    const page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'&&x.url.includes('/__discovery'));
    const ws=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
    const result=new Promise((ok,fail)=>ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.id===1)x.error?fail(x.error):ok(x.result.data);}));
    ws.send(JSON.stringify({id:1,method:'Page.captureScreenshot',params:{format:'png',clip:{x:0,y:0,width,height,scale:1},captureBeyondViewport:true}}));
    await fs.writeFile(path.join(captureDir,name+'.png'),Buffer.from(await result,'base64'));ws.close();
   }
   res.end('ok');return;
  }
  if(u?.startsWith('/api/')){res.setHeader('content-type','application/json');if(u==='/api/auth/me'){res.end('{"authenticated":false}');return;}res.statusCode=503;res.end('{}');return;}
  next();
 });}}]});
 await server.listen(0);
 browserProcess=spawn(browser,['--headless','--window-size=1440,1000','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'http://127.0.0.1:'+server.httpServer.address().port+'/__discovery'],{windowsHide:true,stdio:'ignore'});
 browserProcess.on('error',e=>finish({ok:false,error:String(e)}));
 timeout=setTimeout(()=>finish({ok:false,error:'Browser timeout'}),115000);
 const result=await outcome;console.log(JSON.stringify(result,null,2));assert.equal(result.ok,true);
}finally{
 clearTimeout(timeout);if(browserProcess&&browserProcess.exitCode===null)browserProcess.kill();
 if(server)await server.close();
 const p=await fs.realpath(profile),base=await fs.realpath(tmpdir());if(path.dirname(p)===base&&path.basename(p).startsWith('spriq-discovery-browser-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
