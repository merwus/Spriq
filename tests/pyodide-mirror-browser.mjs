// Real browser, untouched official release assets; isolated loopback fixture/profile.
// All transport paths are synthetic: no actual CDN request or account data.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const manifest=JSON.parse(await fs.readFile(path.join(root,'src/services/pyodideAssets.json'),'utf8'));
const pyDir=process.env.SPRIQ_PYODIDE_DIR||path.join(root,'public',manifest.localPath);
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const bytes=new Map();
for(const asset of manifest.assets){
 const content=await fs.readFile(path.join(pyDir,asset.name));
 assert.equal(content.length,asset.size,asset.name+' byte count');
 assert.equal(createHash('sha256').update(content).digest('hex'),asset.sha256,asset.name+' SHA-256');
 bytes.set(asset.name,content);
}
const page='<!doctype html><meta charset="utf-8"><title>SPRIQ lazy verified Pyodide mirror</title><script type="module">'+
 'const release='+JSON.stringify(manifest)+';'+String.raw`
import * as initial from '/src/services/pyodideRunner.ts';
const nativeFetch=window.fetch.bind(window);
const warm=new URLSearchParams(location.search).has('warm');
let phase=warm?'offline':'local',trace=[];
let checks=warm?JSON.parse(sessionStorage.getItem('fixture-checks')||'[]'):[];
const check=(condition,label,detail)=>{if(!condition)throw Error(label+' '+JSON.stringify(detail??{}));checks.push(label);document.title='Passed: '+checks.length+' '+label};
const checkFetch=(l,c,label)=>{check(trace.filter(t=>t.source==='local').length===l&&trace.filter(t=>t.source==='cdn').length===c,label,trace);};
window.fetch=(url,options)=>{
 const value=typeof url==='string'?url:url instanceof URL?url.href:url.url;
 const name=value.startsWith(release.localPath)?value.slice(release.localPath.length):value.startsWith(release.cdn)?value.slice(release.cdn.length):null;
 if(name!==null){
   const source=value.startsWith(release.cdn)?'cdn':'local';
   trace.push({source,name,method:options?.method??'GET',credentials:options?.credentials,mode:options?.mode,redirect:options?.redirect,referrerPolicy:options?.referrerPolicy,integrity:options?.integrity,body:options?.body??null});
   if(source==='cdn'){
     if(['offline','local','repair','quota'].includes(phase))return Promise.reject(Error('Fixture CDN disconnected'));
     return nativeFetch('/__cdn-fixture/'+name,options);
   }
 }
 return nativeFetch(url,options);
};
const setPhase=async next=>{phase=next;trace=[];await nativeFetch('/__phase',{method:'POST',body:next});};
const fresh=label=>import('/src/services/pyodideRunner.ts?mirror-'+label);
const run=async(mod,label,code='print(6 * 7)',stdout='42')=>{
 const r=await mod.runPythonInPyodide(code);check(r.available&&r.ok&&r.stdout.trim()===stdout,label,r);return r;};
const denied=async(mod,label)=>{const r=await mod.runPythonInPyodide('print("must not execute")');check(!r.available&&!r.ok&&r.exitCode===1,label,r);};
const post=value=>nativeFetch('/__result',{method:'POST',body:JSON.stringify(value)});
const clear=()=>caches.delete(initial.PYODIDE_CACHE_NAME);
const transportPolicy=()=>trace.every(t=>release.assets.some(a=>a.name===t.name)&&t.method==='GET'&&t.body===null&&t.credentials==='omit'&&t.redirect==='error'&&t.referrerPolicy==='no-referrer'&&t.mode===(t.source==='local'?'same-origin':'cors')&&/^sha256-[A-Za-z0-9+/]{43}=$/.test(t.integrity));
try{
 if(!warm){
   check(initial.getPyodideStatus()==='idle','Import stays idle');
   checkFetch(0,0,'No release fetch on import');
   check(!(await caches.keys()).includes(initial.PYODIDE_CACHE_NAME),'No cache created before run');
   await setPhase('local');
   await run(initial,'Actual CPython from same-origin mirror');
   checkFetch(5,0,'All five local assets, no CDN');
   check(transportPolicy(),'Exact static GET policy, SRI & no credentials/referrer/body');
   check(initial.getPyodideStatus()==='ready','Runtime only ready after worker boot');
   const cache=await caches.open(initial.PYODIDE_CACHE_NAME);
   check((await cache.keys()).length===5,'Five verified immutable assets cached lazily');
   await run(initial,'Repeated run in fresh worker');
   checkFetch(5,0,'No repeated asset fetch in same module');
   sessionStorage.setItem('fixture-checks',JSON.stringify(checks));
   location.replace('/__mirror?warm=1');
 }else{
   await setPhase('offline');
   await run(initial,'Actual Python works after page reload with both asset sources unavailable');
   checkFetch(0,0,'Warm offline reload reads verified persistent cache without fetch');
   const cache=await caches.open(initial.PYODIDE_CACHE_NAME);
   // A malicious same-size cached response cannot be trusted solely by key.
   const bad=release.assets[0];
   await cache.put(release.localPath+bad.name,new Response(new Uint8Array(bad.size)));
   await setPhase('repair');
   await run(await fresh('repair'),'Corrupt cached bytes rejected and repaired');
   checkFetch(1,0,'Only corrupted cached asset fetched from local mirror');
   check(trace[0].name===bad.name&&transportPolicy(),'Corrupt cache repair uses exact pinned request');
   await clear();
   await setPhase('mixed');
   await run(await fresh('mixed'),'Bad digest, missing file and redirect use verified CDN fallback');
   checkFetch(5,3,'Only three unavailable local files fall back');
   check(transportPolicy(),'All fallback requests fixed GET, no redirect, credentials, referrer, body');
   await clear();
   await setPhase('offline');
   const retry=await fresh('retry');
   await denied(retry,'Cold offline without verified assets is honestly unavailable');
   check(retry.getPyodideStatus()==='failed','Failed status, no simulated Python');
   check(trace.some(t=>t.source==='local')&&trace.some(t=>t.source==='cdn'),'Both sources tried on cold offline');
   await setPhase('local');
   await run(retry,'Same module retries after failed loading');
   checkFetch(5,0,'Retry succeeds locally without CDN');
   const target=JSON.stringify(location.origin+'/__probe');
   await run(retry,'Learner code still cannot use the network','import js\ntry:\n    await js.fetch('+target+')\n    print("leaked")\nexcept Exception:\n    print("blocked")','blocked');
   checkFetch(5,0,'Learner code caused no new asset fetch');
   await clear();
   await setPhase('quota');
   const put=Cache.prototype.put;
   Cache.prototype.put=async()=>{throw Error('fixture quota exceeded')};
   try{await run(await fresh('quota'),'Cache quota failure does not break actual runtime');}
   finally{Cache.prototype.put=put;}
   checkFetch(5,0,'Quota failure still uses local assets');
   await clear();
   await setPhase('broken');
   await denied(await fresh('broken'),'Corrupt local and CDN bytes are never executed');
   check(transportPolicy(),'Broken-source accesses remain pinned');
   check(document.querySelectorAll('iframe[sandbox="allow-scripts"]').length===0,'All sandbox frames cleaned');
   await post({ok:true,checks});
 }
}catch(error){await post({ok:false,checks,error:String(error),trace});}
`+'</script>';
let complete,edge,server,timer,phase='local',probeRequests=0,localRequests=0,cdnRequests=0;
const result=new Promise(resolve=>complete=resolve);
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-pyodide-mirror-browser-'));
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
  name:'pyodide-mirror-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://127.0.0.1').pathname;
   if(u==='/__mirror'){res.setHeader('content-type','text/html; charset=utf-8');res.end(page);return;}
   if(u==='/__phase'){let body='';for await(const chunk of req)body+=chunk;phase=body;res.end('ok');return;}
   if(u==='/__result'){let body='';for await(const chunk of req)body+=chunk;res.end('ok');complete(JSON.parse(body));return;}
   if(u==='/__probe'){probeRequests++;res.end('synthetic only');return;}
   const local=u.startsWith(manifest.localPath),cdn=u.startsWith('/__cdn-fixture/');
   if(local||cdn){
    const name=u.slice(local?manifest.localPath.length:'/__cdn-fixture/'.length),content=bytes.get(name);
    if(local)localRequests++;else cdnRequests++;
    if(!content){res.statusCode=404;res.end();return;}
    if(local&&phase==='offline'||local&&phase==='mixed'&&name===manifest.assets[1].name||local&&phase==='broken'){
      res.statusCode=404;res.end();return;
    }
    if(local&&phase==='mixed'&&name===manifest.assets[2].name){res.statusCode=302;res.setHeader('location','/__probe');res.end();return;}
    res.setHeader('content-type',name.endsWith('.wasm')?'application/wasm':name.endsWith('.js')?'application/javascript':name.endsWith('.json')?'application/json':'application/octet-stream');
    if(local&&phase==='mixed'&&name===manifest.assets[0].name||cdn&&phase==='broken'){
      const bad=Buffer.from(content);bad[0]^=255;res.end(bad);return;
    }
    res.end(content);return;
   }
   next();
  });}
 }]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+path.join(dir,'profile'),'http://127.0.0.1:'+server.httpServer.address().port+'/__mirror'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',error=>complete({ok:false,error:String(error)}));
 timer=setTimeout(()=>complete({ok:false,error:'Browser timeout'}),210000);
 const output=await result;
 console.log(JSON.stringify({...output,localRequests,cdnRequests,probeRequests},null,2));
 assert.equal(output.ok,true);
 assert.equal(probeRequests,0,'Neither redirect nor learner network reached synthetic endpoint');
}finally{
 clearTimeout(timer);
 if(edge&&edge.exitCode===null)edge.kill();
 if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-pyodide-mirror-browser-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
