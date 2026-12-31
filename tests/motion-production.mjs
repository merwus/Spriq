// Run after npm run build. Verify the manifest and actual runtime imports of the built site.
import http from 'node:http';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),dist=path.join(root,'dist');
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const manifest=JSON.parse(await fs.readFile(path.join(dist,'manifest.webmanifest'),'utf8'));
assert.equal(manifest.theme_color,'#075b59');assert.equal(manifest.background_color,'#f7f8f4');
assert.ok(manifest.icons.some(i=>i.purpose==='maskable'&&i.sizes==='512x512'));
for(const [file,size] of [['icon-192.png',192],['icon-512.png',512],['icon-maskable-512.png',512],['apple-touch-icon.png',180]]){
 const buf=await fs.readFile(path.join(dist,file));assert.equal(buf.readUInt32BE(16),size,file);assert.equal(buf.readUInt32BE(20),size,file);
}
const sw=await fs.readFile(path.join(dist,'sw.js'),'utf8');for(const file of ['icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','woff2','spriq-vocab-v2'])assert.ok(sw.includes(file),file);
const entries=await fs.readdir(path.join(dist,'assets'));
const wanted=['ForeignLanguagesPage','english-curriculum','OtherLanguageRoute','germanPack','frenchPack','spanishPack','chinesePack','fieldwork'];
const chunkBytes=Object.fromEntries(await Promise.all(wanted.map(async prefix=>{
 const f=entries.find(x=>x.startsWith(prefix+'-')&&x.endsWith('.js'));assert.ok(f,prefix);
 return [prefix,(await fs.stat(path.join(dist,'assets',f))).size];
})));
assert.ok(chunkBytes.ForeignLanguagesPage<160_000);
const html=`<!doctype html><meta charset="utf-8"><title>Built SPRIQ import check</title><iframe style="width:390px;height:780px"></iframe><script type="module">
const frame=document.querySelector('iframe'),doc=()=>frame.contentDocument, t=()=>doc()?.body?.innerText??'';
const checks=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label){const end=Date.now()+15000;while(Date.now()<end){const v=f();if(v)return v;await sleep(70);}throw Error('Timeout: '+label);}
const btn=async(match,label)=>{const b=await wait(()=>[...(doc()?.querySelectorAll('button')??[])].find(el=>!el.disabled&&el.getClientRects().length&&match(el)),label);b.click();await sleep(100);};
const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
const post=v=>fetch('/__prod_result',{method:'POST',body:JSON.stringify(v)});
const loaded=()=>frame.contentWindow.performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname);
const hasPack=p=>loaded().some(name=>name.includes('/'+p+'Pack-'));
try{
 frame.src='/#/learning';
 await btn(b=>b.dataset.track==='languages'||b.classList.contains('card-interactive')&&b.textContent.includes('Английский, немецкий'),'Language category');
 await wait(()=>t().includes('Немецкий')&&t().includes('Французский'),'Language chooser');
 check(['german','french','spanish','chinese'].every(p=>!hasPack(p)),'Opening language chooser requests no world language pack');
 await btn(b=>b.textContent.includes('Немецкий')&&b.classList.contains('card-interactive'),'German');
 await wait(()=>hasPack('german')&&t().includes('Все языки'),'German lazy import');
 check(['french','spanish','chinese'].every(p=>!hasPack(p)),'Selecting German requests only German pack');
 await btn(b=>b.textContent.trim()==='Все языки','All languages');
 await btn(b=>b.textContent.includes('Французский')&&b.classList.contains('card-interactive'),'French');
 await wait(()=>hasPack('french')&&t().includes('Все языки'),'French lazy import');
 check(!hasPack('spanish')&&!hasPack('chinese'),'French loads on demand; other packs still deferred');
 check(loaded().some(p=>p.endsWith('.woff2')),'Self-hosted fonts load from built app');
 await post({ok:true,checks,requests:loaded().filter(p=>/Pack-|ForeignLanguagesPage|english-curriculum|woff2/.test(p))});
}catch(e){await post({ok:false,checks,error:String(e),screen:t().slice(0,2000),requests:loaded()})}
</script>`;
let done;const outcome=new Promise(r=>done=r);let edge,timeout;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-production-motion-'));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1'),pathname=url.pathname;
 const send=(status,ct,body)=>{res.statusCode=status;res.setHeader('content-type',ct);res.end(body);};
 if(pathname==='/__prod'){send(200,mime['.html'],html);return;}
 if(pathname==='/__prod_result'){let b='';for await(const part of req)b+=part;send(200,'text/plain','ok');done(JSON.parse(b));return;}
 // Isolate actual module requests from service-worker install precaching; the
 // generated SW and assets are checked above without changing the installed app.
 if(pathname==='/registerSW.js'){send(200,mime['.js'],'');return;}
 if(pathname.startsWith('/api/')){send(pathname==='/api/auth/me'?200:503,mime['.json'],pathname==='/api/auth/me'?'{"authenticated":false}':'{}');return;}
 try{const file=path.resolve(dist,'.'+(pathname==='/'?'/index.html':decodeURIComponent(pathname)));if(!file.startsWith(dist+path.sep))throw Error('invalid path');const data=await fs.readFile(file);send(200,mime[path.extname(file)]||'application/octet-stream',data);}
 catch{send(404,'text/plain','Not found');}
});
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port+'/__prod'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));timeout=setTimeout(()=>done({ok:false,error:'Browser timeout'}),65000);
 const out=await outcome;console.log(JSON.stringify({...out,chunkBytes},null,2));assert.equal(out.ok,true);
}finally{clearTimeout(timeout);if(edge&&edge.exitCode===null)edge.kill();await new Promise(r=>server.close(r));
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-production-motion-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
