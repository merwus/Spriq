// Isolated real-browser UI, no live accounts or server data. Test delayed account switch and focus.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-teacher-desk-'));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const html=`<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="/__teacher-fixture.mjs"></script>`;
const test=String.raw`
import {createElement as h,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {TeacherDesk} from '/src/components/teacher/TeacherDesk.tsx';
import '/src/index.css';
import '/src/motion.css';
const root=document.querySelector('#root');
let setAccount;
function Fixture(){const [a,set]=useState(7);setAccount=set;return h(TeacherDesk,{accountId:a,expanded:true});}
createRoot(root).render(h(Fixture));
const pause=ms=>new Promise(r=>setTimeout(r,ms)),q=s=>root.querySelector(s),text=()=>root.innerText;
const checks=[],check=(v,label)=>{if(!v)throw Error(label);checks.push(label)};
const wait=async(f,label)=>{const end=Date.now()+7000;while(Date.now()<end){const v=f();if(v)return v;await pause(30);}throw Error('Timeout '+label)};
try{
 const row=await wait(()=>q('[data-desk-entry="private-a"]'),'first account');
 check(row.getAttribute('aria-label')==='Личная работа А · v1'&&row.textContent.includes('Ожидает принятия'),'Review summary identifies version and invitation status without a misleading grade');
 row.click();await wait(()=>q('.lf-reader-back'),'private review');
 check(document.activeElement===q('.lf-reader-back'),'Entering review moves focus to the contextual back control');
 await wait(()=>text().includes('Закрытый тестовый ответ А'),'private fixture answer');
 q('.lf-reader-back').click();await wait(()=>q('[data-desk-entry="private-a"]'),'return list');
 check(document.activeElement===q('[data-desk-entry="private-a"]'),'Returning restores the exact selected review focus');
 for(const theme of ['light','dark']){
   document.documentElement.dataset.theme=theme;
   for(const width of [320,390,1280]){
      root.style.width=width+'px';await pause(100);
      check(q('.lf-desk').scrollWidth<=q('.lf-desk').clientWidth+1,theme+' private desk at '+width+'px');
   }
 }
 setAccount(8);await wait(()=>!text().includes('Личная работа А'),'old account removed');
 check(!q('[data-desk-entry="private-a"]')&&!text().includes('Закрытый тестовый ответ А'),'Previous account data removed before delayed new response');
 await wait(()=>q('[data-desk-entry="private-b"]'),'second account');
 check(!text().includes('Личная работа А')&&text().includes('Личная работа Б'),'Second account only has its own entries');
 await fetch('/__teacher-result',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(error){await fetch('/__teacher-result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error)})});}
`;
const meta=(a)=>({id:a===7?'private-a':'private-b',title:'Личная работа '+(a===7?'А':'Б'),revision:1,active:true,claimed:false,expiresAt:'2099-01-01'});
let server,child,timer,finish;const received=new Promise(r=>finish=r);
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'teacher-fixture',enforce:'pre',resolveId(id){if(id==='/__teacher-fixture.mjs')return '\0teacher-fixture'},load(id){if(id==='\0teacher-fixture')return test},configureServer(s){s.middlewares.use(async(req,res,next)=>{
  const u=new URL(req.url,'http://127.0.0.1'),json=x=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(x));};
  if(u.pathname==='/__teacher'){res.setHeader('content-type','text/html; charset=utf-8');res.end(await s.transformIndexHtml('/__teacher',html));return;}
  if(u.pathname==='/__teacher-result'){let body='';for await(const chunk of req)body+=chunk;res.end('ok');finish(JSON.parse(body));return;}
  if(u.pathname==='/api/learning-feedback/desk'){const a=Number(u.searchParams.get('account'));if(a===8)await new Promise(r=>setTimeout(r,450));json({mine:[meta(a)],incoming:[],groups:[]});return;}
  if(u.pathname==='/api/learning-feedback/reviews/private-a'){json({...meta(7),prompt:'Синтетическое задание',rubric:['Проверка'],versions:[{revision:1,createdAt:'2027-01-01',answer:'Закрытый тестовый ответ А',comment:null,notes:[],checkedAt:null}]});return;}
  if(u.pathname.startsWith('/api/')){res.statusCode=404;json({detail:'test fixture'});return;}
  next();
 });}}]});
 await server.listen(0);
 child=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--window-size=1440,1000','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__teacher'],{stdio:'ignore',windowsHide:true});
 child.on('error',e=>finish({ok:false,error:String(e)}));
 timer=setTimeout(()=>finish({ok:false,error:'Browser timeout'}),45000);
 const out=await received;console.log(JSON.stringify(out,null,2));assert.equal(out.ok,true,out.error);
}finally{
 clearTimeout(timer);child?.kill();await server?.close();
 const actual=await fs.realpath(dir),base=await fs.realpath(os.tmpdir());if(path.dirname(actual)===base&&path.basename(actual).startsWith('spriq-teacher-desk-'))await fs.rm(actual,{recursive:true,force:true,maxRetries:4}).catch(()=>{});
}
