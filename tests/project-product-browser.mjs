/** Actual product UI, scoped storage, isolated execution, export, and preview in disposable Edge. */
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture=path.join(root,'__product_fixture.js').replaceAll('\\','/');
const pyDir=process.env.SPRIQ_PYODIDE_FIXTURE||path.join(tmpdir(),'spriq-pyodide-0.27.3-fixture');
const pyNames=new Set(['pyodide.js','pyodide.asm.js','pyodide.asm.wasm','python_stdlib.zip','pyodide-lock.json']);
const hasPyFixture=(await Promise.all([...pyNames].map(n=>fs.stat(path.join(pyDir,n)).then(s=>s.isFile()).catch(()=>false)))).every(Boolean);
const fixtureJs=[
"import React from 'react';",
"import {createRoot} from 'react-dom/client';",
"import {flushSync} from 'react-dom';",
"import {ProjectProductView} from './src/components/ProjectProductView.tsx';",
"import {ProjectSchemaView} from './src/components/ProjectSchemaView.tsx';",
"import {PROGRAMMING_LANGUAGES} from './src/data/programmingCurriculum.ts';",
"import {saveProjectFile,assembleProjectFiles} from './src/services/projectFilesStore.ts';",
"import {runSandboxCode} from './src/services/codeSandbox.ts';",
"import {productCacheKey} from './src/services/projectProduct.ts';",
"import './src/index.css';",
"const root=createRoot(document.getElementById('root')); const lang=id=>PROGRAMMING_LANGUAGES.find(l=>l.id===id);",
"const scope=(projectId='product_a',learnerScope='guest')=>({projectId,learnerScope});",
"window.mount=(id='typescript',project='product_a',owner='guest',schema=false)=>flushSync(()=>root.render(React.createElement(schema?ProjectSchemaView:ProjectProductView,{language:lang(id),scope:scope(project,owner),solvedIds:lang(id).topics.slice(0,4).map(t=>t.id),addons:[],selectedAddonIds:[],addonByTopicId:{},onToggleAddon(){},onOpenLearning(){},onOpenTopicPractice(){}})));",
"window.save=(id,idx,code,project='product_a',owner='guest')=>saveProjectFile(lang(id),lang(id).topics[idx],idx,code,scope(project,owner),{verification:'manual'});",
"window.files=(id='typescript',project='product_a',owner='guest')=>assembleProjectFiles(lang(id),[],scope(project,owner)).files;",
"window.cache=(id='typescript',project='product_a',owner='guest')=>productCacheKey(id,scope(project,owner));",
"window.runSandboxCode=runSandboxCode; window.lang=lang;",
"const create=URL.createObjectURL.bind(URL); URL.createObjectURL=function(blob){if(blob.type==='application/zip'){window.archive=blob.arrayBuffer().then(a=>Array.from(new Uint8Array(a)));}return create(blob);};",
"const click=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){if(this.download?.endsWith('.zip')){window.archiveName=this.download;return;}click.call(this);};",
hasPyFixture?"const originalFetch=window.fetch.bind(window);window.fetch=(url,options)=>typeof url==='string'&&url.startsWith('https://cdn.jsdelivr.net/pyodide/v0.27.3/full/')?originalFetch('/__pyodide_fixture/'+url.split('/').at(-1),options):originalFetch(url,options);":"",
"window.mount();"
].join('\n');

const outer=[
'<!doctype html><meta charset="utf-8"><iframe id="site" src="/__product_iframe" style="border:0;width:320px;height:900px"></iframe><script type=module>',
"const frame=document.getElementById('site'),w=()=>frame.contentWindow,d=()=>frame.contentDocument,sleep=ms=>new Promise(r=>setTimeout(r,ms));",
"let checks=[],mode='';const $=sel=>d().querySelector(sel),text=()=>d().body.innerText;",
"function check(ok,label){if(!ok)throw Error(label);checks.push(label)}",
"async function wait(fn,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){let v;try{v=fn()}catch{}if(v)return v;await sleep(50)}throw Error('Timeout: '+label)}",
"async function mount(...args){w().mount(...args);await sleep(160)}",
"async function click(sel){let el=await wait(()=>$(sel),sel);check(!el.disabled,'enabled '+sel);el.click();await sleep(80)}",
"async function result(status,ms=30000){return wait(()=> $('[data-testid=project-build-result]')?.dataset.buildStatus===status && !$('[data-testid=project-run]')?.disabled, status,ms)}",
"async function run(status,ms=30000){await click('[data-testid=project-run]');await result(status,ms)}",
"const noOverflow=label=>check(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,label+' no document overflow');",
"function unzip(bytes){const v=new DataView(Uint8Array.from(bytes).buffer),decoder=new TextDecoder(),out={};let o=0;while(v.getUint32(o,true)===0x04034b50){const size=v.getUint32(o+18,true),nameLen=v.getUint16(o+26,true),extra=v.getUint16(o+28,true),name=decoder.decode(new Uint8Array(v.buffer,o+30,nameLen));o+=30+nameLen+extra;if(name in out)throw Error('Duplicate ZIP entry');out[name]=decoder.decode(new Uint8Array(v.buffer,o,size));o+=size;}return out}",
"try{",
"await wait(()=>typeof w().mount==='function','fixture init');",
"localStorage.setItem('spriq_last_compile_v2', JSON.stringify({'typescript::old':{status:'ok',executableSrcDoc:'<script>parent.BAD=1<\\/script>'}}));",
"check(! $('[data-testid=project-run]')&&text().includes('Пока нечего запускать')&&!$('iframe'),'course progress without saved files is not an implemented product; legacy iframe ignored');",
"noOverflow('empty 320');",
"w().save('typescript',2,'const score: number = 6; console.log(score * 7); // QA-SAVED');await wait(()=>$('[data-testid=project-run]'),'actual save event');",
"check(text().includes('1 сохранённых файлов')&&text().includes('2 каркасов'),'one real file, two scaffold gaps');",
"await run('ok');check($('[data-testid=project-stdout]').innerText==='42','actual TypeScript runtime result 42');",
"check(!document.querySelector('[data-testid=project-static-html]')&&!$('iframe'),'no persisted executable iframe');",
"await wait(()=>localStorage.getItem(w().cache()),'cache stored');const saved=JSON.parse(localStorage.getItem(w().cache()));",
"check(/^[a-f0-9]{64}$/.test(saved.fingerprint)&&!('executableSrcDoc' in saved)&&!JSON.stringify(saved).includes('QA-SAVED'),'cache stores SHA-256 and text result, no source markup/code');",
"await mount('typescript','product_b');check(! $('[data-testid=project-build-result]')&&! $('[data-testid=project-run]'),'same title different project not inherited');",
"await mount('typescript','product_a','account:77');check(! $('[data-testid=project-build-result]')&&! $('[data-testid=project-run]'),'other learner cannot inherit build or saved files');",
"await mount('typescript','product_a');await result('ok');check($('[data-testid=project-stdout]').innerText==='42','same revision reload restores actual output');",
"w().save('typescript',2,'const score: number = ;');await wait(()=>text().includes('результат устарел'),'stale cache warning');",
"check(! $('[data-testid=project-build-result]'),'old success hidden after code modification');await run('error');check(Boolean($('[data-testid=project-stderr]').innerText),'actual TypeScript syntax error not success');",
"w().save('typescript',2,'throw Error(\"QA runtime failure\")');await wait(()=>text().includes('результат устарел'),'revision stale on runtime failure');await run('error');",
"check($('[data-testid=project-stderr]').innerText.includes('QA runtime failure'),'actual runtime exception reported');",
"const payload='<main><h1>Actual HTML</h1><a href=\"/__product_leak\">Link</a><script>parent.BAD=1<\\/script><meta http-equiv=\"refresh\" content=\"0;url=/__product_leak\"><img src=\"/__product_leak\" onerror=\"parent.BAD=2\"><style>@import \"/__product_leak\";</style><form action=\"/__product_leak\"><button>Submit</button></form></main>';",
"w().save('typescript',2,'console.log('+JSON.stringify(payload)+');');await wait(()=>text().includes('результат устарел'),'HTML revision stale');await run('ok');",
"check($('[data-testid=project-stdout]').innerText===payload&&!w().BAD,'HTML runtime result rendered as plain text, no autoexecution');",
"check(Boolean($('[data-testid=project-visual-workspace]')),'always visible visual workspace');",
"const safe=await wait(()=>$('[data-testid=project-static-html]'),'static iframe');check(safe.getAttribute('sandbox')===''&&safe.srcdoc.includes('Actual HTML')&&safe.srcdoc.includes(\"default-src 'none'\")&&!/href=|<script|<meta http-equiv=\"refresh\"|onerror=|<img|@import|<form|\\/__product_leak/.test(safe.srcdoc),'static HTML sanitizer + restrictive CSP, no active URL/script/form');",
"await sleep(200);check(!w().BAD,'preview never executes script');",
"check((await(await fetch('/__product_stats')).json()).leaks===0,'no preview network requests');",
"w().save('typescript',2,'console.log('+JSON.stringify(payload)+'); throw Error(\"QA failed after output\");');await wait(()=>!$('iframe')&&text().includes('результат устарел'),'unsafe old preview cleared');await run('error');",
"check(! $('[data-testid=project-static-html]')&&text().includes('Продукт не сформирован'),'HTML printed before runtime exception is not presented as successful product');",
"w().save('typescript',2,'console.log(JSON.stringify([{name:\"Alpha\",score:42},{name:\"Beta\",score:18}]));');await wait(()=>text().includes('результат устарел'),'JSON new revision');await run('ok');",
"check($('[data-testid=project-json-table]')?.innerText.includes('Alpha')&&$('[data-testid=project-json-table]').innerText.includes('42'),'real JSON structured runtime data rendered as table');",
"w().save('typescript',2,'const score: number=9; console.log(score); // QA-SAVED');await wait(()=>!$('iframe')&&text().includes('результат устарел'),'editing invalidates active preview');",
"await click('[data-testid=project-export]');const bytes=await w().archive;const zip=unzip(bytes),entries=Object.entries(zip);",
"check(entries.length===4&&entries.some(([p,c])=>p.endsWith('.ts')&&c.includes('QA-SAVED'))&&entries.filter(([p,c])=>c.includes('TODO:')).length===2,'real ZIP contains saved bytes + two explicit TODO scaffolds + README');",
"check(entries.some(([p,c])=>p.endsWith('README.md')&&c.includes('Каркасы/заготовки: 2')&&c.includes('не подтверждает компиляцию')),'README accurate provenance and limitations');",
"check(w().archiveName.endsWith('.zip'),'ZIP download filename');",
"await mount('typescript','visual_author');check(Boolean($('[data-testid=project-preview-empty]')),'new project has truthful empty visual workspace');",
"await click('[data-testid=project-editor-toggle]');await click('[data-testid=project-load-web-example]');",
"await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('Мои задачи'),'example rendered from editable HTML draft');",
"check(w().files('typescript','visual_author').length===0&&text().includes('Черновик'),'example not silently saved or credited');",
"const enter=async(sel,value)=>{const el=$(sel);Object.getOwnPropertyDescriptor(w().HTMLTextAreaElement.prototype,'value').set.call(el,value);el.dispatchEvent(new (w().Event)('input',{bubbles:true}));await sleep(250)};",
"const authorHtml='<main class=\"panel\">\\n  <h1>Панель задач QA</h1>\\n  <p>Мой собственный интерфейс</p>\\n  <ul>\\n    <li>Проверить HTML</li>\\n    <li>Проверить CSS</li>\\n  </ul>\\n  <button>Добавить</button>\\n</main>\\n<link rel=\"stylesheet\" href=\"styles.css\">';",
"await enter('[data-testid=project-editor-html]',authorHtml);await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('Панель задач QA'),'live text preview');",
"check(!w().files('typescript','visual_author').length,'typing HTML updates preview without saving');",
"const cssTab=[...d().querySelectorAll('button')].find(b=>b.textContent.trim()==='styles.css');cssTab.click();await sleep(80);",
"const authorCss='body{background:#dcefe9;color:#214b47}.panel{margin:24px auto;max-width:480px;background:white;padding:28px;border-radius:20px;box-shadow:0 12px 24px #cdded9}h1{font-size:30px;margin:0}li{padding:10px;border-bottom:1px solid #dfece7}button{background:#075b59;color:white;padding:12px 20px;border:0;border-radius:8px}';",
"await enter('[data-testid=project-editor-css]',authorCss);await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('#dcefe9'),'live CSS in actual iframe');",
"check($('[data-testid=project-static-html]').srcdoc.includes(authorCss)&&!w().files('typescript','visual_author').length,'local stylesheet resolved as authored draft, no network');",
"await click('[data-testid=project-save-web]');await wait(()=>w().files('typescript','visual_author').length===2,'two actual workspace files saved');",
"let authored=w().files('typescript','visual_author');check(authored.every(f=>f.origin==='user'&&f.workspaceId)&&authored.some(f=>f.code===authorHtml)&&authored.some(f=>f.code===authorCss),'HTML/CSS saved exactly as authored; separate workspace IDs');",
"const cssId=authored.find(f=>f.path.endsWith('styles.css')).workspaceId;const nextCss=authorCss.replace('#dcefe9','#e0e8ff');",
"await enter('[data-testid=project-editor-css]',nextCss);await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('#e0e8ff'),'second draft CSS preview');",
"await click('[data-testid=project-save-web]');await wait(()=>w().files('typescript','visual_author').find(f=>f.workspaceId===cssId)?.code===nextCss,'updated CSS persisted same ID');",
"check(w().files('typescript','visual_author').length===2,'editing existing workspace file never creates duplicate');",
"await mount('typescript','visual_other');check(! $('iframe')&&w().files('typescript','visual_other').length===0,'authored interface isolated per project');",
"await mount('typescript','visual_author','account:other');check(! $('iframe')&&w().files('typescript','visual_author','account:other').length===0,'authored interface isolated per learner');",
"await mount('typescript','visual_author');await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('#e0e8ff'),'saved HTML and local CSS instantly preview on return');",
"await click('[data-testid=project-editor-toggle]');await enter('[data-testid=project-editor-html]',authorHtml.replace('Панель задач QA','Несохранённый черновик'));await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('Несохранённый черновик'),'draft visible');",
"await mount('typescript','visual_other');await mount('typescript','visual_author');await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('Несохранённый черновик'),'session draft restores after navigation');",
"check(w().files('typescript','visual_author').some(f=>f.code===authorHtml),'session draft never overwrites saved source');",
"const revert=[...d().querySelectorAll('button')].find(b=>b.textContent==='Вернуть сохранённое');revert.click();await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('Панель задач QA'),'revert draft restores actual saved source');",
"frame.style.width='1280px';await sleep(150);const mobile=[...d().querySelectorAll('button')].find(b=>b.getAttribute('aria-label')?.includes('Мобильный экран'));mobile.click();await sleep(100);",
"check($('[data-testid=project-static-html]').getBoundingClientRect().width<=391&&mobile.getAttribute('aria-pressed')==='true','mobile viewport is actual 390px or smaller');",
"const expand=[...d().querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Увеличить предпросмотр');expand.click();await wait(()=>$('dialog[open] [data-testid=project-static-html-expanded]'),'native expanded preview dialog');",
"check($('dialog[open] iframe').getAttribute('sandbox')==='','expanded product retains sandbox');const close=$('dialog[open] button[aria-label^=\"Закрыть\"]');close.click();await wait(()=>!$('dialog[open]'),'expanded preview closes');",
"await click('[data-testid=project-export]');const webZip=unzip(await w().archive);check(Object.entries(webZip).some(([p,c])=>p.endsWith('/workspace/index.html')&&c===authorHtml)&&Object.entries(webZip).some(([p,c])=>p.endsWith('/workspace/styles.css')&&c===nextCss),'ZIP contains current real HTML and CSS source exact');",
"const capture=async (name)=>{const rect=frame.getBoundingClientRect();const response=await fetch('/__product_capture',{method:'POST',body:JSON.stringify({name,x:rect.x,y:rect.y,width:rect.width,height:Math.min(rect.height,900)})});check(response.ok,'captured actual browser '+name);};",
"if((await(await fetch('/__product_stats')).json()).capture){const desktop=[...d().querySelectorAll('button')].find(b=>b.getAttribute('aria-label')?.startsWith('Широкий экран'));desktop.click();await sleep(200);await capture('product-workspace-desktop');frame.style.width='390px';mobile.click();await sleep(250);d().querySelector('[data-testid=project-visual-workspace]').scrollIntoView({block:'start'});await sleep(150);await capture('product-workspace-mobile');}",
"frame.style.width='320px';await sleep(100);noOverflow('visual author 320');",
"await mount('typescript','product_a','guest',true);check(text().includes('Сохранено вами: 1')&&text().includes('Каркасы: 2'),'schema reports exact same saved/scaffold counts');",
"await mount('typescript','product_b','guest',true);check(text().includes('Сохранено вами: 0'),'schema no cross-project progress-as-code');",
"w().save('typescript',0,'export const base: number = 11;', 'graph');w().save('typescript',1,'console.log(1);','graph');",
"const graphFiles=w().files('typescript','graph'),aParts=graphFiles[0].path.split('/'),bParts=graphFiles[1].path.split('/').slice(0,-1);while(aParts[0]===bParts[0]&&bParts.length){aParts.shift();bParts.shift()}const importPath=(bParts.length?'../'.repeat(bParts.length):'./')+aParts.join('/').replace(/\\.ts$/,'');",
"w().save('typescript',1,'import { base } from '+JSON.stringify(importPath)+'; console.log(base * 3);','graph');await mount('typescript','graph');await run('error');",
"check($('[data-testid=project-use-graph]').checked===false,'independent stage is default, no fabricated imports');await click('[data-testid=project-use-graph]');await run('ok');",
"check($('[data-testid=project-stdout]').innerText==='33'&&text().includes('связанные исходники'),'connected graph imports actual saved TypeScript module');",
"w().save('typescript',0,'while(true){}','cancel');await mount('typescript','cancel');await click('[data-testid=project-run]');const cancel=[...d().querySelectorAll('button')].find(x=>x.textContent==='Отменить');check(Boolean(cancel),'cancel available during actual code execution');cancel.click();",
"await wait(()=>text().includes('Проверка отменена'),'cancel state');await sleep(3000);check(!$('[data-testid=project-build-result]')&&!$('iframe')&&!$('[data-testid=project-run]').disabled,'cancelled execution never creates a late build or leaked frame');",
"w().save('sql',0,'SELECT 3 * 7 AS answer, NULL AS missing;');await mount('sql');await run('ok');",
"check($('[data-testid=project-sql-table]').innerText.includes('21')&&$('[data-testid=project-sql-table]').innerText.includes('NULL'),'actual SQLite result table');",
"w().save('sql',0,'SELECT nonexistent_column FROM attempts;');await wait(()=>text().includes('результат устарел'),'SQL stale');await run('error');check($('[data-testid=project-stderr]').innerText.includes('no such column'),'genuine SQLite error');",
"let js=await w().runSandboxCode('javascript','console.log(5*9)');check(js.verification==='executed'&&js.ok&&js.stdout.trim()==='45','real JS runtime in worker');",
"w().save('python',0,'print(6 * 9)');await mount('python');await click('[data-testid=project-run]');",
"let py=await wait(()=>{let r=$('[data-testid=project-build-result]');return r&&!$('[data-testid=project-run]')?.disabled?r.dataset.buildStatus:''},'Python result',75000);",
"if(py==='ok'){check($('[data-testid=project-stdout]').innerText.trim()==='54','real CPython runtime output');w().save('python',0,'print(1 / 0)');await wait(()=>text().includes('результат устарел'),'Python stale');await run('error',75000);check($('[data-testid=project-stderr]').innerText.includes('ZeroDivisionError'),'actual Python exception');}else{check(py==='unavailable'&&text().includes('Успешное выполнение не подтверждено'),'Python engine offline honestly unavailable');}",
"for(const [id,status] of [['go','unavailable'],['rust','error'],['cpp','compiled'],['java','ok']]){w().save(id,0,'// QA only fixture native '+id);await mount(id);if(status==='compiled'){await click('[data-testid=project-compile]');await result(status)}else await run(status);check($('[data-testid=project-build-result]').dataset.buildStatus===status,'native endpoint response '+id+' '+status);}",
"check(await (await fetch('/__product_stats')).json().then(x=>x.native.every(n=>n.files.length===1&&n.entryPath===n.files[0].path&&n.files[0].code.includes('QA only fixture'))),'native endpoint receives one real saved stage, not scaffold');",
"noOverflow('native 320');frame.style.width='390px';await mount('typescript');noOverflow('TypeScript 390');frame.style.width='1280px';await sleep(160);noOverflow('TypeScript 1280');",
"check([...d().querySelectorAll('button')].filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().height>=40),'visible product buttons at least 40px');",
"await fetch('/__product_result',{method:'POST',body:JSON.stringify({ok:true,checks,python:py})});",
"}catch(error){await fetch('/__product_result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),text:text()?.slice(0,1800)})});}",
"<\/script>"
].join('\n');

let resolve,server,edge,timer,leaks=0;const native=[];const capture=process.env.SPRIQ_PRODUCT_CAPTURE==='1';
const result=new Promise(r=>resolve=r);
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-product-'));
async function captureBrowser(rect) {
 if(!capture || !['product-workspace-desktop','product-workspace-mobile'].includes(rect.name)) throw Error('Capture not enabled');
 const clip={x:Number(rect.x),y:Number(rect.y),width:Number(rect.width),height:Number(rect.height),scale:1};
 if(!Object.values(clip).every(Number.isFinite)||clip.x<0||clip.y<0||clip.width<100||clip.width>1440||clip.height<100||clip.height>1000)throw Error('Invalid capture region');
 const port=Number((await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json(),target=pages.find(p=>p.url.endsWith('/__product'));
 if(!target?.webSocketDebuggerUrl)throw Error('Fixture tab missing');
 const ws=new WebSocket(target.webSocketDebuggerUrl);
 try{
  await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail});
  const data=await new Promise((ok,fail)=>{const timeout=setTimeout(()=>fail(Error('CDP capture timeout')),10000);ws.onmessage=event=>{const message=JSON.parse(event.data);if(message.id===1){clearTimeout(timeout);if(message.error)fail(Error(JSON.stringify(message.error)));else ok(message.result.data);}};ws.send(JSON.stringify({id:1,method:'Page.captureScreenshot',params:{format:'png',clip,captureBeyondViewport:true,fromSurface:true}}));});
  const dest=path.join(root,'docs','design-previews');await fs.mkdir(dest,{recursive:true});await fs.writeFile(path.join(dest,rect.name+'.png'),Buffer.from(data,'base64'));
 }finally{ws.close();}
}
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
try {
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
   name:'product-fixture',resolveId(id){if(id==='/__product_fixture.js')return fixture;},load(id){if(id===fixture)return fixtureJs;},configureServer(v){v.middlewares.use(async(req,res,next)=>{
     const u=req.url?.split('?')[0];if(u==='/__product'){res.setHeader('content-type','text/html; charset=utf-8');res.end(outer);return;}
     if(u==='/__product_iframe'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><div id="root" style="padding:8px"></div><script type=module src="/__product_fixture.js"></script>');return;}
     if(hasPyFixture && u?.startsWith('/__pyodide_fixture/')){
       const name=u.slice('/__pyodide_fixture/'.length);if(!pyNames.has(name)){res.statusCode=404;res.end();return;}
       res.setHeader('content-type',name.endsWith('.js')?'application/javascript':name.endsWith('.wasm')?'application/wasm':name.endsWith('.json')?'application/json':'application/zip');
       res.end(await fs.readFile(path.join(pyDir,name)));return;
     }
     if(u==='/__product_stats'){res.end(JSON.stringify({leaks,native,capture}));return;}
     if(u==='/__product_capture'){let raw='';for await(const chunk of req)raw+=chunk;try{await captureBrowser(JSON.parse(raw));res.end('ok');}catch(e){res.statusCode=500;res.end(String(e));}return;}
     if(u==='/__product_leak'){leaks++;res.end('bad');return;}
     if(u==='/__product_result'){let raw='';for await(const chunk of req)raw+=chunk;res.end('ok');resolve(JSON.parse(raw));return;}
     if(u==='/api/project/compile'){let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);native.push(body);
       const common={engine:'QA native API fixture (not actual compiler)',stdout:'',stderr:'',durationMs:3,available:true,ok:true,verified:true,exitCode:0,status:'ok'};
       const specific=body.lang==='go'?{available:false,ok:false,verified:false,status:'warn',exitCode:null,stderr:'Isolated compiler unavailable'}:body.lang==='rust'?{status:'error',ok:false,verified:false,exitCode:1,stderr:'Fixture compiler error'}:body.lang==='cpp'?{stdout:'Fixture compile output'}:{stdout:'Fixture run output'};
       res.setHeader('content-type','application/json');res.end(JSON.stringify({...common,...specific}));return;}
     if(u?.startsWith('/api/')){res.statusCode=503;res.setHeader('content-type','application/json');res.end('{}');return;}
     next();
   });}
 }]});await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--window-size=1440,1080','--remote-debugging-port=0','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__product'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),210000);
 const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);if(hasPyFixture)assert.equal(outcome.python,'ok','Pinned real Pyodide assets provided: CPython execution must succeed');
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-product-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
