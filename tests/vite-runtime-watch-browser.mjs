// Real Edge screen and Vite HMR using production watcher configuration.
// Only synthetic temporary files; no backend runtime/user files modified.
import {createServer,resolveConfig} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-vite-watch-'));
const project=path.join(dir,'project');
const backend=path.join(project,'backend','speech_models','asr','fixture.bin');
const mirror=path.join(project,'public','runtime','pyodide','0.27.3','fixture.bin');
const source=path.join(project,'src','probe.js');
const reports=[],events=[],checks=[];
let edge,server;
const check=(condition,label)=>{assert.ok(condition,label);checks.push(label);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(predicate,label,ms=20000){const t=Date.now()+ms;while(Date.now()<t){const value=predicate();if(value)return value;await sleep(50);}throw Error('Timeout: '+label);}
const moduleText=value=>'const value='+JSON.stringify(value)+';fetch("/__state",{method:"POST",body:JSON.stringify({value,id:window.fixtureId})});if(import.meta.hot)import.meta.hot.accept();export default value;';
const normalize=value=>value.replaceAll('\\','/');
try{
 const config=await resolveConfig({root,configFile:path.join(root,'vite.config.ts')},'serve');
 for(const file of [source,backend,mirror])await fs.mkdir(path.dirname(file),{recursive:true});
 await fs.writeFile(backend,'backend-old');
 await fs.writeFile(mirror,'mirror-old');
 await fs.writeFile(source,moduleText('initial'));
 await fs.writeFile(path.join(project,'index.html'),'<!doctype html><meta charset="utf-8"><script>window.fixtureId=crypto.randomUUID()</script><script type="module" src="/src/probe.js"></script>');
 server=await createServer({root:project,configFile:false,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',watch:config.server.watch},plugins:[{
   name:'watch-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
     if(req.url!=='/__state'){next();return;}
     let body='';for await(const chunk of req)body+=chunk;
     reports.push(JSON.parse(body));res.end('ok');
   });}
 }]});
 server.watcher.on('all',(event,file)=>events.push({event,file:normalize(file)}));
 await server.listen(0);
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+path.join(dir,'profile'),origin],{windowsHide:true,stdio:'ignore'});
 await wait(()=>reports.some(r=>r.value==='initial'),'real browser initial module');
 const first=reports.find(r=>r.value==='initial');
 check(Boolean(first.id),'Initial frontend rendered in real Edge');
 const watched=Object.keys(server.watcher.getWatched()).map(normalize);
 check(watched.some(p=>p.endsWith('/src')),'Frontend src is watched');
 check(!watched.some(p=>/(?:^|\/)backend(?:\/|$)/.test(p)),'Backend directory is not traversed by watcher');
 check(!watched.some(p=>/(?:^|\/)public\/runtime\/pyodide(?:\/|$)/.test(p)),'Pyodide mirror directory is not traversed by watcher');
 check(await(await fetch(origin+'/runtime/pyodide/0.27.3/fixture.bin')).text()==='mirror-old','Ignored static mirror is still served');
 await fs.writeFile(backend,'backend-new');
 await fs.writeFile(mirror,'mirror-new');
 await sleep(900);
 check(!events.some(e=>/(?:^|\/)(?:backend|public\/runtime\/pyodide)(?:\/|$)/.test(e.file)),'No model/mirror watcher events');
 check(reports.length===1,'No frontend reload caused by model/mirror writes');
 check(await(await fetch(origin+'/runtime/pyodide/0.27.3/fixture.bin',{cache:'no-store'})).text()==='mirror-new','Changed static mirror remains available without watcher');
 await fs.writeFile(source,moduleText('updated'));
 await wait(()=>reports.some(r=>r.value==='updated'),'frontend HMR update');
 const updated=reports.find(r=>r.value==='updated');
 check(events.some(e=>e.event==='change'&&e.file.endsWith('/src/probe.js')),'Frontend source change event observed');
 check(updated.id===first.id,'Frontend source HMR updates existing page, not full reload');
 console.log(JSON.stringify({ok:true,checks,events,reports},null,2));
}finally{
 if(edge&&edge.exitCode===null)edge.kill();
 if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());
 if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-vite-watch-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
