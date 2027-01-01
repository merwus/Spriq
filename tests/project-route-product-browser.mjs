/** Real Edge tests for cumulative routes: current file graph, actual integration, stdin, stale revisions, ZIP, isolation. */
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture=path.join(root,'__route_product_fixture.js').replaceAll('\\','/');
const step=(id,title,path,criteria={})=>({id,title,path,topicIds:['topic_'+id],prompt:'QA task '+id,starter:'TODO_STAGE_'+id,reference:'REFERENCE_DO_NOT_EXPORT_'+id,hints:['QA hint'],acceptance:['QA acceptance'],...criteria});
const tsPlan={projectId:'qa_route_product',langId:'typescript',title:'QA · накопленный проект',summary:'Два настоящих модуля; результат зависит от ввода.',features:['Сумма','Проверка'],outcome:'Структурированный результат',mode:'workspace',entryPath:'main.ts',supportFiles:[{path:'infra.txt',code:'INFRA ONLY'}],runCommands:['npx tsx main.ts'],extensions:[],milestones:[
 step('core','Модуль расчёта','core.ts',{testCode:'function test_double(){ assert(double(5)===10); }'}),
 step('main','Интеграция','main.ts',{inputCases:[{name:'Три',input:'3',expectedOutput:'{"total":6}'},{name:'Семь',input:'7',expectedOutput:'{"total":14}'}]})
]};
const sqlPlan={projectId:'qa_route_sql',langId:'sql',title:'QA SQL · отчёт',summary:'Три упорядоченных файла одной базы.',features:['Схема','Данные','Отчёт'],outcome:'Таблица фактических продаж',mode:'sql-script',entryPath:'03_report.sql',supportFiles:[],runCommands:['sqlite3 demo.db < 01_schema.sql','sqlite3 demo.db < 02_data.sql','sqlite3 demo.db < 03_report.sql'],extensions:[],milestones:[
 step('schema','Схема','01_schema.sql',{sqlCheck:"SELECT count(*) AS present FROM sqlite_master WHERE name='qa_sales'",sqlExpected:'SELECT 1 AS present'}),
 step('data','Продажи','02_data.sql',{sqlCheck:'SELECT sum(total) AS total FROM qa_sales',sqlExpected:'SELECT 15 AS total'}),
 step('report','Отчёт','03_report.sql',{sqlCheck:'SELECT sum(total) AS total FROM qa_sales',sqlExpected:'SELECT 15 AS total'})
]};
const goPlan={projectId:'qa_route_native',langId:'go',title:'QA native project',summary:'Модуль и конфигурация',features:['Запуск'],outcome:'CLI',mode:'workspace',entryPath:'main.go',supportFiles:[{path:'go.mod',code:'module qa.local/test\n\ngo 1.22\n'}],runCommands:['go run .'],extensions:[],milestones:[step('main','CLI','main.go',{inputCases:[{name:'Ввод QA',input:'42\n',expectedOutput:'42'}]})]};
const fixtureJs=[
"import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';",
"import {ProjectProductView} from './src/components/ProjectProductView.tsx';import {ProjectSchemaView} from './src/components/ProjectSchemaView.tsx';import {ProjectTreeView} from './src/components/ProjectTreeView.tsx';",
"import {PROGRAMMING_LANGUAGES} from './src/data/programmingCurriculum.ts';import {saveProjectFile} from './src/services/projectFilesStore.ts';",
"import {getRouteState,saveRouteMilestone,assembleRouteWorkspace} from './src/services/projectRouteStore.ts';import {checkProjectRouteMilestone} from './src/services/projectRouteChecker.ts';",
"import {TYPESCRIPT_PROJECT_ROUTES} from './src/data/projectRoutes/typescript.ts';import './src/index.css';",
"const root=createRoot(document.getElementById('root')),lang=id=>PROGRAMMING_LANGUAGES.find(l=>l.id===id);",
"const plans={ts:"+JSON.stringify(tsPlan)+",sql:"+JSON.stringify(sqlPlan)+",go:"+JSON.stringify(goPlan)+"};plans.other={...plans.ts,projectId:'qa_route_other'};plans.realTs=TYPESCRIPT_PROJECT_ROUTES[0];",
"const scope=(key,owner='guest')=>({projectId:plans[key].projectId,learnerScope:owner});window.plans=plans;window.state=(key='ts',owner='guest')=>getRouteState(plans[key],scope(key,owner));",
"window.mount=(key='ts',owner='guest',view='product')=>flushSync(()=>root.render(React.createElement(view==='schema'?ProjectSchemaView:view==='tree'?ProjectTreeView:ProjectProductView,{language:lang(plans[key].langId),route:plans[key],scope:scope(key,owner),solvedIds:[],addons:[],selectedAddonIds:[],addonByTopicId:{},onToggleAddon(){},onOpenLearning(){},onOpenTopicPractice(){},onOpenRouteCheckpoint:id=>window.opened=id})));",
"window.legacySources=()=>{const l=lang('typescript'),sc={projectId:'legacy_qa_sources',learnerScope:'guest'};saveProjectFile(l,l.topics[0],0,'console.log(11)',sc,{verification:'manual'});saveProjectFile(l,l.topics[1],1,'console.log(22)',sc,{verification:'manual'});flushSync(()=>root.render(React.createElement(ProjectProductView,{language:l,scope:sc,solvedIds:[],onOpenLearning(){}})));};",
"window.seedLegacy=(key='ts')=>{const l=lang(plans[key].langId);saveProjectFile(l,l.topics[0],0,'LEGACY_EXERCISE_DO_NOT_RUN',scope(key),{verification:'manual'});};",
"window.saveManual=(key,index,code,owner='guest')=>saveRouteMilestone(plans[key],scope(key,owner),index,code,'manual');",
"window.checkAndSave=async(key,index,code,owner='guest')=>{const plan=plans[key],sc=scope(key,owner),before=getRouteState(plan,sc),m=plan.milestones[index];const files=assembleRouteWorkspace(plan,sc,index-1).filter(f=>f.path!==m.path).map(f=>({path:f.path,code:f.code}));files.push({path:m.path,code});const result=await checkProjectRouteMilestone(plan,index,files);if(result.status==='pass')saveRouteMilestone(plan,sc,index,code,'executed',{expectedRevision:before.revision});return result;};",
"const create=URL.createObjectURL.bind(URL);URL.createObjectURL=function(b){if(b.type==='application/zip')window.archive=b.arrayBuffer().then(a=>Array.from(new Uint8Array(a)));return create(b);};const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download?.endsWith('.zip')){window.archiveName=this.download;return;}click.call(this);};",
"window.seedLegacy();window.mount();"
].join('\n');

const outer=[
'<!doctype html><meta charset="utf-8"><iframe id="site" src="/__route_iframe" style="border:0;width:390px;height:930px"></iframe><script type=module>',
"const f=document.querySelector('iframe'),w=()=>f.contentWindow,d=()=>f.contentDocument,$=s=>d().querySelector(s),text=()=>d().body.innerText,sleep=ms=>new Promise(r=>setTimeout(r,ms));let checks=[];",
"function check(ok,label){if(!ok)throw Error(label);checks.push(label)}",
"async function wait(fn,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){let v;try{v=fn()}catch{}if(v)return v;await sleep(40)}throw Error('Timeout: '+label)}",
"async function mount(...a){w().mount(...a);await sleep(100)}",
"async function click(sel){let el=await wait(()=>$(sel)&&!$(sel).disabled?$(sel):null,sel);check(!el.disabled,'enabled '+sel);el.click();await sleep(80)}",
"async function run(status){await click('[data-testid=route-run]');await wait(()=>$('[data-testid=route-build-result]')?.dataset.buildStatus===status&&!$('[data-testid=route-run]').disabled,'route run '+status,45000)}",
"async function finalCheck(status){await click('[data-testid=route-integrated-check]');await wait(()=>$('[data-testid=route-integration-result]')?.dataset.checkStatus===status||status==='pass'&&$('[data-testid=route-final-status]')?.dataset.finalStatus==='verified','final '+status,60000)}",
"function unzip(bytes){const v=new DataView(Uint8Array.from(bytes).buffer),decoder=new TextDecoder(),out={};let o=0;while(v.getUint32(o,true)===0x04034b50){const size=v.getUint32(o+18,true),len=v.getUint16(o+26,true),extra=v.getUint16(o+28,true),name=decoder.decode(new Uint8Array(v.buffer,o+30,len));o+=30+len+extra;if(name in out)throw Error('Duplicate ZIP entry');out[name]=decoder.decode(new Uint8Array(v.buffer,o,size));o+=size}return out}",
"const overflow=label=>check(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,label+' no document overflow');",
"try{",
"await wait(()=>typeof w().mount==='function'&&Boolean($('[data-testid=route-product]')),'fixture init');",
"check($('[data-testid=route-product]')&&$('[data-testid=route-run]').disabled&&$('[data-testid=route-final-status]').dataset.finalStatus==='incomplete'&&!$('[data-testid=route-build-result]'),'empty route cannot run generic old lesson file or support-only project');",
"check(w().state().files.every(x=>x.origin==='support')&&text().includes('Самостоятельные старые упражнения: 1'),'legacy actual work preserved separately');",
"check($('[data-testid=route-product-draft]').innerText.includes('Начните с первого файла')&&!$('[data-testid=project-preview-source]')&&!$('[aria-label^=Мобильный]')&&!$('[aria-label^=Увеличить]'),'empty product gives one useful next step, not sizing controls for nothing');",
"await click('[data-testid=route-product-next]');check(w().opened==='core','first action opens the actual first stage');",
"overflow('initial 390');",
"const core='export function double(n:number):number { return n*2; } // AUTHOR_REVISION_ONE';",
"let first=await w().checkAndSave('ts',0,core);check(first.status==='pass','actual first TypeScript milestone independently tested: '+first.status+' '+first.feedback);",
"await wait(()=>$('[data-testid=route-reviewed-count]').innerText==='1/2','first verified stage');",
"check($('[data-testid=route-run]').disabled&&$('[data-testid=route-final-status]').dataset.finalStatus==='incomplete','still incomplete without actual entry');",
"check($('[data-testid=route-product-draft] pre').textContent===core&&$('[data-testid=route-product-draft]').innerText.includes('core.ts')&&!$('[data-testid=route-product-draft]').innerText.includes('REFERENCE_DO_NOT_EXPORT'),'partial product immediately shows the actual saved learner module before the final entry exists');",
"await click('[data-testid=route-product-next]');check(w().opened==='main','partial-result action opens next dependent stage');",
"check(d().querySelectorAll('[data-stage-status=verified]').length===1&&d().querySelectorAll('[data-stage-status=next]').length===1,'milestone graph checked and next');",
"const next=[...d().querySelectorAll('[data-testid=route-stage] button')].find(x=>x.textContent.includes('Начать'));next.click();check(w().opened==='main','continue route checkpoint correct ID');",
"w().saveManual('ts',1,'console.log(JSON.stringify({total:999})); // WRONG_MANUAL_STAGE');await wait(()=>$('[data-testid=route-reviewed-count]').innerText==='2/2','manual final saved');",
"check($('[data-testid=route-final-status]').dataset.finalStatus==='needs-check'&&$('[data-testid=route-verified-count]').innerText==='1','manual stage does not claim completion');",
"await finalCheck('fail');check($('[data-testid=route-final-status]').dataset.finalStatus==='needs-check'&&w().state().activeSnapshots[1].verification==='manual','real failed integration never upgrades manual');",
"const main='import {double} from \"./core\"; const n=Number(input()); console.log(JSON.stringify({total:double(n)})); // AUTHOR_MAIN';",
"w().saveManual('ts',1,main);await wait(()=>!$('[data-testid=route-integration-result]'),'revision removes stale integration failure');",
"await finalCheck('pass');await wait(()=>w().state().activeSnapshots[1].verification==='executed','real integration persisted');",
"check($('[data-testid=route-final-status]').dataset.finalStatus==='verified'&&$('[data-testid=route-verified-count]').innerText==='2','integrated test upgrades same actual final code and all verified counts');",
"check($('[data-testid=route-stdin]').value==='3','named input case default true user input');",
"await run('ok');check($('[data-testid=route-stdout]').innerText==='{\"total\":6}'&&$('[data-testid=project-json-table]').innerText.includes('6'),'actual integrated TS output visible in visual workspace');",
"check(!$('[aria-label^=Мобильный]')&&!!$('[aria-label^=Увеличить]'),'table can expand without inert HTML viewport controls');",
"check(!$('.route-runtime-settings').open,'run options default closed');$('.route-runtime-settings>summary').click();",
"const input=$('[data-testid=route-stdin]');Object.getOwnPropertyDescriptor(w().HTMLTextAreaElement.prototype,'value').set.call(input,'11');input.dispatchEvent(new (w().Event)('input',{bubbles:true}));",
"await wait(()=>$('[data-testid=route-build-stale]')&&!$('[data-testid=route-build-result]'),'changed stdin invalidates old output');await run('ok');check($('[data-testid=route-stdout]').innerText==='{\"total\":22}','actual custom input changes product output');",
"await click('[data-testid=route-export-current]');const zip=unzip(await w().archive),members=Object.entries(zip);",
"check(members.some(([p,c])=>p.endsWith('/core.ts')&&c===core)&&members.some(([p,c])=>p.endsWith('/main.ts')&&c===main)&&members.some(([p,c])=>p.endsWith('/infra.txt')&&c==='INFRA ONLY'),'ZIP exact actual route root modules and infrastructure');",
"check(!members.some(([p,c])=>c.includes('REFERENCE_DO_NOT_EXPORT')||c.includes('LEGACY_EXERCISE_DO_NOT_RUN')||c.includes('TODO_STAGE_'))&&members.some(([p,c])=>p.endsWith('/README.md')&&c.includes('подтверждён реальным выполнением')),'current ZIP no reference, no generic exercise, truthful integration status');",
"await click('[data-testid=route-export-history]');const archive=unzip(await w().archive);check(Object.entries(archive).some(([p,c])=>p.includes('/old-exercises/')&&c.includes('LEGACY_EXERCISE_DO_NOT_RUN'))&&Object.keys(archive).some(p=>p.includes('/route-revisions/')),'explicit history ZIP preserves old exercise and actual revisions separately');",
"await mount('ts','guest','schema');check($('[data-testid=route-schema]')&&$('[data-testid=route-source-code]').innerText===main,'schema shows real current entry source');",
"const coreRow=[...d().querySelectorAll('.route-file-row')].find(x=>x.innerText.includes('core.ts'));coreRow.click();await sleep(80);check($('[data-testid=route-source-code]').innerText===core,'schema graph selection shows actual saved module');",
"await mount('ts','guest','tree');check($('[data-testid=route-project-tree]')&&$('[data-testid=route-file-graph]').innerText.includes('core.ts')&&!text().includes('LEGACY_EXERCISE_DO_NOT_RUN'),'tree uses route graph not generic curriculum files');",
"await mount('ts','account:other');check($('[data-testid=route-reviewed-count]').innerText==='0/2'&&$('[data-testid=route-run]').disabled&&!$('[data-testid=route-build-result]'),'different learner isolated');",
"await mount('other');check($('[data-testid=route-reviewed-count]').innerText==='0/2'&&$('[data-testid=route-run]').disabled,'different project ID with same title isolated');",
"await mount('ts');check($('[data-testid=route-final-status]').dataset.finalStatus==='verified','persisted actual final proof restored');",
"const revised='export function double(n:number):number { return n+n; } // AUTHOR_REVISION_TWO';let changed=await w().checkAndSave('ts',0,revised);check(changed.status==='pass','edited prerequisite still passes its actual local test');",
"await wait(()=>$('[data-testid=route-reviewed-count]').innerText==='1/2'&&$('[data-stage-status=stale]'),'dependent stage stale');",
"check($('[data-testid=route-final-status]').dataset.finalStatus==='incomplete'&&$('[data-testid=route-run]').disabled&&w().state().history.some(s=>s.code===main),'changed prerequisite invalidates final integrated proof, preserves historical code');",
"await click('[data-testid=route-export-current]');const incomplete=unzip(await w().archive);check(Object.entries(incomplete).some(([p,c])=>p.endsWith('/core.ts')&&c===revised)&&!Object.keys(incomplete).some(p=>p.endsWith('/main.ts'))&&Object.values(incomplete).some(c=>c.includes('не подтверждён')),'incomplete ZIP latest actual prerequisite only, never stale later code');",
"await mount('ts','guest','schema');const missing=[...d().querySelectorAll('.route-file-row')].find(x=>x.innerText.includes('main.ts'));missing.click();await sleep(80);check(!$('[data-testid=route-source-code]')&&text().includes('Эталон не подставляется'),'missing file view never materializes reference');",
"await mount('sql');let sql1=await w().checkAndSave('sql',0,'CREATE TABLE qa_sales(id INTEGER PRIMARY KEY,total INTEGER);');check(sql1.status==='pass','SQL schema genuinely checked');",
"let sql2=await w().checkAndSave('sql',1,'INSERT INTO qa_sales VALUES(1,6),(2,9);');check(sql2.status==='pass','SQL data checks on prior actual schema');",
"w().saveManual('sql',2,'SELECT SUM(total) AS sum_total FROM qa_sales;');await finalCheck('pass');await run('ok');",
"check($('[data-testid=project-sql-table]').innerText.includes('15')&&$('[data-testid=project-sql-table]').innerText.includes('sum_total'),'actual SQL product ordered scripts share same database');",
"await click('[data-testid=route-export-current]');const sqlZip=unzip(await w().archive);check(['01_schema.sql','02_data.sql','03_report.sql'].every(n=>Object.keys(sqlZip).some(p=>p.endsWith('/'+n))),'SQL archive retains runnable ordered scripts');",
"await mount('go');w().saveManual('go',0,'package main\\nimport \"fmt\"\\nfunc main(){fmt.Println(42)}');await run('unavailable');",
"check($('[data-testid=route-final-status]').dataset.finalStatus==='needs-check','unavailable native runtime not verified');",
"const requests=await(await fetch('/__route_stats')).json();check(requests.native.some(n=>n.files?.length===2&&n.files.some(f=>f.path==='go.mod')&&n.files.some(f=>f.path==='main.go')&&n.stdin==='42\\n'),'native actual route sends coherent manifest and source with selected input');",
"await mount('realTs');const actualPlan=w().plans.realTs;check(actualPlan.projectId==='ts_kanban_workspace'&&text().includes(actualPlan.title),'actual authored Kanban preset uses cumulative Product');",
"for(let i=0;i<actualPlan.milestones.length;i++){const stage=actualPlan.milestones[i],verified=await w().checkAndSave('realTs',i,stage.reference);check(verified.status==='pass','actual authored Kanban stage '+(i+1)+' : '+verified.status+' '+verified.feedback);}",
"await wait(()=>$('[data-testid=route-final-status]')?.dataset.finalStatus==='verified','real Kanban integration evidence');await run('ok');",
"const realPreview=await wait(()=>$('[data-testid=project-static-html]'),'real Kanban HTML output');check(realPreview.srcdoc.includes('Kanban')&&realPreview.srcdoc.includes('Проверить')&&realPreview.getAttribute('sandbox')===''&&!realPreview.srcdoc.includes('<script>'),'actual authored route renders genuine HTML in inert preview');",
"$('.route-runtime-settings:not([open])>summary')?.click();",
"const sourceData=$('[data-testid=route-data-input]');check(sourceData.value.includes('tasks')&&sourceData.value.includes('commands'),'real bundled data.json exposed for experiment');",
"const editData=value=>{Object.getOwnPropertyDescriptor(w().HTMLTextAreaElement.prototype,'value').set.call(sourceData,value);sourceData.dispatchEvent(new (w().Event)('input',{bubbles:true}));};",
"editData('{invalid');await wait(()=>$('[data-testid=route-run]').disabled&&text().includes('Исправьте JSON'),'invalid JSON blocked safely');",
"const userData=JSON.stringify({tasks:[{id:'qa',title:'QA Новая карточка',status:'todo',estimate:7}],commands:[]},null,2);editData(userData);",
"await wait(()=>$('[data-testid=route-build-stale]')&&!$('[data-testid=route-run]').disabled,'data modification invalidates actual preview');await run('ok');",
"check($('[data-testid=project-static-html]').srcdoc.includes('QA Новая карточка')&&$('[data-testid=project-static-html]').srcdoc.includes('7 баллов'),'actual user JSON alters real generated Kanban HTML');",
"await click('[data-testid=route-export-current]');const actualZip=unzip(await w().archive);const exportedData=Object.entries(actualZip).find(([p,c])=>p.endsWith('/data.json'));check(exportedData&&exportedData[1]===actualPlan.supportFiles.find(f=>f.path==='data.json').code&&!exportedData[1].includes('QA Новая карточка'),'experiment data does not silently overwrite exported fixture');",
"if((await(await fetch('/__route_stats')).json()).capture){frameWidth(1280);await sleep(180);d().querySelector('.route-readiness').scrollIntoView({block:'start'});await sleep(250);const box=f.getBoundingClientRect();const shot=await fetch('/__route_capture',{method:'POST',body:JSON.stringify({x:box.x,y:box.y,width:box.width,height:Math.min(box.height,900)})});check(shot.ok,'real completed Kanban screenshot captured');}",
"w().legacySources();await wait(()=>$('[data-testid=project-entrypoint]')?.options.length===2,'two genuine individually runnable files');await click('[data-testid=project-run]');await wait(()=>$('[data-testid=project-stdout]')?.innerText==='22','actual chosen legacy program');",
"const sel=$('[data-testid=project-entrypoint]');sel.value=sel.options[0].value;sel.dispatchEvent(new (w().Event)('change',{bubbles:true}));await wait(()=>!$('[data-testid=project-build-result]')&&text().includes('другой точке входа'),'switching program hides other program’s successful terminal');",
"await click('[data-testid=project-run]');await wait(()=>$('[data-testid=project-stdout]')?.innerText==='11','alternate actual program runs and replaces output');",
"const graph=$('[data-testid=project-use-graph]');graph.click();await wait(()=>!$('[data-testid=project-build-result]'),'changing run composition hides mismatched terminal');",
"await click('[data-testid=project-editor-toggle]');const html=$('[data-testid=project-editor-html]');Object.getOwnPropertyDescriptor(w().HTMLTextAreaElement.prototype,'value').set.call(html,'<h1>Мой черновик</h1>');html.dispatchEvent(new (w().Event)('input',{bubbles:true}));await wait(()=>$('[data-testid=project-static-html]')?.srcdoc.includes('Мой черновик'),'draft renders');",
"const buttonByText=str=>[...d().querySelectorAll('button')].find(e=>e.textContent===str);buttonByText('Вернуть сохранённое').click();await wait(()=>html.value==='','reset draft');buttonByText('Отменить сброс').click();await wait(()=>html.value==='<h1>Мой черновик</h1>','undo restores both draft and preview');check($('[data-testid=project-save-web]')&&!$('[data-testid=project-save-web]').disabled,'restored draft can still be saved');",
"frameWidth(320);await mount('ts');overflow('route 320');frameWidth(1280);await sleep(100);overflow('route 1280');",
"function frameWidth(n){f.style.width=n+'px'}",
"await fetch('/__route_result',{method:'POST',body:JSON.stringify({ok:true,checkCount:checks.length,checks})});",
"}catch(error){await fetch('/__route_result',{method:'POST',body:JSON.stringify({ok:false,checkCount:checks.length,checks,error:String(error),text:text()?.slice(0,2000)})});}",
"<\/script>"
].join('\n');
let resolve,server,edge,timer;const native=[];const capture=process.env.SPRIQ_ROUTE_CAPTURE==='1';
const result=new Promise(r=>resolve=r),dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-route-product-'));
async function captureRouteProduct(rect){
 if(!capture)throw Error('Screenshot disabled');
 const clip={x:Number(rect.x),y:Number(rect.y),width:Number(rect.width),height:Number(rect.height),scale:1};
 if(!Object.values(clip).every(Number.isFinite)||clip.x<0||clip.y<0||clip.width<100||clip.width>1440||clip.height<100||clip.height>1000)throw Error('Invalid screenshot region');
 const port=Number((await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json(),target=pages.find(page=>page.url.endsWith('/__route'));
 if(!target?.webSocketDebuggerUrl)throw Error('Fixture tab missing');
 const ws=new WebSocket(target.webSocketDebuggerUrl);
 try{
  await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail});
  const data=await new Promise((ok,fail)=>{const timeout=setTimeout(()=>fail(Error('Capture timeout')),10000);ws.onmessage=event=>{const message=JSON.parse(event.data);if(message.id===1){clearTimeout(timeout);if(message.error)fail(Error(JSON.stringify(message.error)));else ok(message.result.data);}};ws.send(JSON.stringify({id:1,method:'Page.captureScreenshot',params:{format:'png',clip,captureBeyondViewport:true,fromSurface:true}}));});
  const dest=path.join(root,'docs','design-previews');await fs.mkdir(dest,{recursive:true});await fs.writeFile(path.join(dest,'route-product-kanban.png'),Buffer.from(data,'base64'));
 }finally{ws.close();}
}
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',optimizeDeps:{noDiscovery:true,include:['react','react-dom','react-dom/client','react/jsx-runtime','lucide-react','sql.js','typescript-browser']},server:{host:'127.0.0.1',hmr:false},plugins:[{
 name:'route-product-fixture',resolveId(id){if(id==='/__route_product_fixture.js')return fixture;},load(id){if(id===fixture)return fixtureJs;},configureServer(v){v.middlewares.use(async(req,res,next)=>{
 const u=req.url?.split('?')[0];if(u==='/__route'){res.setHeader('content-type','text/html; charset=utf-8');res.end(outer);return;}
 if(u==='/__route_iframe'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><div id="root" style="padding:8px"></div><script type=module src="/__route_product_fixture.js"></script>');return;}
 if(u==='/__route_result'){let raw='';for await(const chunk of req)raw+=chunk;res.end('ok');resolve(JSON.parse(raw));return;}
 if(u==='/__route_capture'){let raw='';for await(const chunk of req)raw+=chunk;try{await captureRouteProduct(JSON.parse(raw));res.end('ok');}catch(e){res.statusCode=500;res.end(String(e));}return;}
 if(u==='/__route_stats'){res.end(JSON.stringify({native,capture}));return;}
 if(u==='/api/project/compile'||u==='/api/code/run'){let raw='';for await(const chunk of req)raw+=chunk;native.push(JSON.parse(raw));res.setHeader('content-type','application/json');res.end(JSON.stringify({status:'warn',available:false,verified:false,ok:false,action:'run',exitCode:null,stderr:'Isolated native runtime unavailable (fixture)',stdout:''}));return;}
 if(u?.startsWith('/api/')){res.statusCode=503;res.setHeader('content-type','application/json');res.end('{}');return;}
 next();
 });}}
 ]});await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--window-size=1440,1080','--remote-debugging-port=0','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__route'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),210000);
 const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-route-product-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
