// Real SPRIQ entry point, isolated Edge/Chromium profile. The page sees controlled
// delayed responses (including a response delivered AFTER the request was cancelled).
// Default: no learner account, database, external API or real model.
// Opt in to one synthetic end-to-end local model check with SPRIQ_QA_LIVE_QWEN=1.
// Example: set SPRIQ_URL=http://localhost:5173, then node tests/interview-skill-path-browser.mjs.
import {spawn} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const base = new URL(process.env.SPRIQ_URL || 'http://localhost:5173');
if (!['localhost','127.0.0.1','[::1]'].includes(base.hostname)) throw Error('Use a disposable local SPRIQ server.');
const browser=process.env.SPRIQ_BROWSER || (process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-roadmap-qa-'));
const waitMs=ms=>new Promise(r=>setTimeout(r,ms));
const checks=[];function check(cond,name){assert.ok(cond,name);checks.push(name);}
async function until(fn,name,ms=20000){const t=Date.now()+ms;let err;while(Date.now()<t){try{const v=await fn();if(v)return v;}catch(e){err=e;}await waitMs(80);}throw Error('Timeout: '+name+(err?' ('+err+')':''));}
let child,ws;
try {
 child=spawn(browser,['--headless','--disable-gpu','--disable-extensions','--no-first-run','--disable-background-networking','--disable-dev-shm-usage','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,...(process.env.SPRIQ_CHROMIUM_NO_SANDBOX==='1'?['--no-sandbox']:[]),'about:blank'],{stdio:'ignore',windowsHide:true});
 const port=await until(async()=>(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');
 const page=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'browser page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let seq=0;const inflight=new Map(),errors=[];ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.method==='Runtime.exceptionThrown') errors.push(x.params.exceptionDetails.exception?.description??x.params.exceptionDetails.text);const c=inflight.get(x.id);if(c){inflight.delete(x.id);x.error?c.fail(Error(JSON.stringify(x.error))):c.ok(x.result);}});
 const cmd=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;inflight.set(id,{ok,fail});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const sel=id=>'[data-testid='+JSON.stringify(id)+']';const q=s=>`document.querySelector(${JSON.stringify(s)})`;
 const visible=s=>`Boolean(${q(s)}?.getClientRects().length)`;
 const present=s=>until(()=>ev(visible(s)),s);
 const click=async(s,txt='')=>until(()=>ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(e=>e.getClientRects().length&&!e.disabled&&e.textContent.includes(${JSON.stringify(txt)}));if(!e)return false;e.scrollIntoView({block:'center'});e.click();return true;})()`),s+' '+txt);
 const choose=async(id,value)=>{await present(sel(id));await ev(`(()=>{const e=${q(sel(id))};e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));})()`);};
 const setInput=async(id,text)=>{await present(sel(id));await ev(`(()=>{const e=${q(sel(id))};Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(text)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`);};
 const count=s=>ev(`document.querySelectorAll(${JSON.stringify(s)}).length`);
 const conf=(mode,index=-1)=>ev(`window.__room.reply(${JSON.stringify(mode)},${index})`);
 const next=async index=>until(()=>ev(`window.__room.requests.length===${index+1}`),'API request '+index);
 const width=width=>cmd('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
 const noMap=async()=>!await count(sel('interview-roadmap'))&&!await count(sel('interview-setup'));
 await cmd('Page.enable');await cmd('Runtime.enable');await width(1280);
 await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
  const real=window.fetch.bind(window);const requests=[];
  window.__room={requests,reply(mode,i=-1){const req=requests.at(i);if(!req)throw Error('No request');const {body,ok,fail}=req;
    if(mode==='network'){fail(new TypeError('Fixture offline'));return true;}
    if(mode==='refusal'){ok(Response.json({detail:{code:'ai_refused',reason:'unclear',message:'Переформулируйте запрос: нужны обязанности и навыки вакансии.'}},{status:422}));return true;}
    if(mode==='fallback'){ok(Response.json({engine:'local-rules',aiReason:'Модель в тестовом окружении недоступна.'}));return true;}
    const source=body.description, first=source.split('.')[0];const stage=body.roadmapCandidates[0];
    const priority={stageId:stage.id,courseIndex:0,questionIndex:0,excerpt:first,start:0,end:Array.from(first).length};
    if(mode==='forged'){priority.excerpt='Нет в исходном тексте';}
    ok(Response.json({engine:'local-rules',aiEngine:'local-ai',aiModel:'qa-qwen',aiRoadmapMethod:'evidence-linked',aiRoadmapCoverage:'full',aiRoadmap:[priority]}));return true;}};
  window.fetch=(input,init)=>{const url=new URL(typeof input==='string'?input:input.url??input,location.href);if(url.pathname==='/api/interview/analyze'&&window.__room.live===true)return real(input,init);if(url.pathname==='/api/interview/analyze')return new Promise((ok,fail)=>requests.push({ok,fail,body:JSON.parse(init.body),signal:init.signal}));
    if(url.pathname.startsWith('/api/'))return Promise.resolve(Response.json({},{status:503}));return real(input,init);};
 })()`});
 await cmd('Page.navigate',{url:base.origin+'/#/study_assistant'});await click('button.assistant-choice','Тренажёр собеседований');await present(sel('interview-roadmap'));
 const roles=await ev(`Array.from(${q(sel('interview-role'))}.options,x=>x.value)`);const specs=await ev(`Array.from(${q(sel('interview-specialization'))}.options,x=>x.value).filter(x=>x!=='it_backend')`);
 check(roles.length===6&&specs.length===8,'six sectors and eight distinct language specializations');
 for(const [id,picker] of [...roles.map(x=>[x,'interview-role']),...specs.map(x=>[x,'interview-specialization'])]){
  if(picker==='interview-specialization'&&await ev(`${q(sel('interview-role'))}.value`)!=='it_backend')await choose('interview-role','it_backend');
  await choose(picker,id);await until(()=>ev(`${q(sel('interview-setup'))}?.dataset.specialization===${JSON.stringify(id)}`),'role '+id);
  const inspection=await ev(`(()=>{const m=${q(sel('interview-roadmap'))},round=${q(sel('interview-setup'))};return {before:!!(m.compareDocumentPosition(round)&Node.DOCUMENT_POSITION_FOLLOWING),count:m.querySelectorAll('[data-roadmap-stage]').length,detail:m.querySelectorAll('.interview-roadmap-stage-body').length,summary:[...m.querySelectorAll('.interview-roadmap-step-name strong')].every(x=>x.textContent.trim().length>4),noTest:!document.querySelector('.tools-interview-question')};})()`);
  check(inspection.before&&inspection.count>=5&&inspection.detail===1&&inspection.summary&&inspection.noTest,'prepared skill path opens before round: '+id);
 }
 await choose('interview-role','data_analytics');await until(()=>ev(`${q(sel('interview-setup'))}?.dataset.specialization==='data_analytics'`),'analyst');
 const stages=await ev(`Array.from(document.querySelectorAll('[data-roadmap-stage]'),s=>({id:s.dataset.roadmapStage,title:s.querySelector('.interview-roadmap-step-name strong').textContent,tier:s.className}))`);
 const ml=stages.find(s=>/\bML\b|машинн.*обуч/i.test(s.title)),sql=stages.find(s=>/SQL/i.test(s.title)),python=stages.find(s=>/Python/i.test(s.title)),stats=stages.find(s=>/статист/i.test(s.title));
 check(ml&&sql&&python&&stats&&/tier-(role-specific|advanced)/.test(ml.tier),'analyst has SQL, Python, statistics, and explicitly conditional ML');
 const stageSelector=s=>'[data-roadmap-stage='+JSON.stringify(s.id)+']';
 const before=await ev(`${q('progress.interview-roadmap-progress')}.value`);await click(stageSelector(ml)+' .interview-roadmap-expand');await click(stageSelector(ml)+' input[type=checkbox]');
 check(await ev(`${q('progress.interview-roadmap-progress')}.value`)===before,'optional ML does not inflate completion of fundamentals');

 check(await ev(`Array.from(${q(stageSelector(ml))}.querySelectorAll('a[href]')).some(x=>x.hostname==='scikit-learn.org'&&x.protocol==='https:')`),'ML links to actual official material, not a fictional SPRIQ ML course');
 await present('.interview-roadmap-resume');
 await click('.interview-roadmap-resume');
 check(await ev(`Boolean(document.querySelector('[data-roadmap-stage].is-active')===document.querySelector('[data-roadmap-stage]'))&&!document.querySelector('.interview-roadmap-resume')`),'Resume returns from optional review to first unfinished foundation stage');

 await click(stageSelector(sql)+' .interview-roadmap-expand');check(await ev(`Boolean(${q(stageSelector(sql)+' [data-course-id="cc_sql_dwh"]')})`),'analytics SQL stage retains full SPRIQ practice program beside topics');
 await click(stageSelector(sql)+' [data-course-id="sql_select"]');await present('.code-lesson');check(await ev('location.hash')==='#/learning','SQL recommendation opens actual programming lesson');
 await present(sel('code-standalone-lesson'));check(!await count(sel('code-goal-picker')),'fresh learner can study without choosing any pet project');
 await click(sel('code-open-practice'));await present('[aria-label="Редактор кода"]');const standaloneSQL='SELECT user_id, score FROM attempts;';
 await ev(`${q('[aria-label="Редактор кода"]')}.focus()`);await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});await cmd('Input.insertText',{text:standaloneSQL});

 await click(sel('code-check'));await until(()=>ev(`${q(sel('code-check-result'))}?.dataset.status==='pass'`),'real SQLite standalone grading',35000);
 check(await ev(`!Object.keys(localStorage).some(k=>k.startsWith('spriq_selected_pet_project_')||k.startsWith('spriq_saved_project_files_'))`),'verified SQL exercise does not enroll learner or write into a project');
 await cmd('Page.reload',{ignoreCache:true});await present('[aria-label="Редактор кода"]');check(await ev(`${q('[aria-label="Редактор кода"]')}.innerText.trim()`)===standaloneSQL&&!await count(sel('code-goal-picker')),'reload restores standalone lesson and separate draft');
 await ev('history.back()');await present(sel('interview-roadmap'));check(await ev(`${q(sel('interview-role'))}.value`)==='data_analytics','return from course restores analyst route');
 for(const w of [320,390,1280]){await width(w);for(const theme of ['light','dark']){await ev(`document.documentElement.dataset.theme=${JSON.stringify(theme)}`);check(await ev('document.documentElement.scrollWidth <= innerWidth+1'),'no overflow '+w+'px '+theme);}}
 await width(390);await ev(`document.documentElement.dataset.motion='reduced'`);await click(stageSelector(python)+' .interview-roadmap-expand');check(await ev(`getComputedStyle(${q('.interview-roadmap-stage-body')}).animationName==='none'`),'reduced-motion stage selection is instant');
 await until(()=>ev(`document.activeElement?.matches('.interview-roadmap-detail-heading h3')`),'mobile focus on selected material');
 check(await ev(`(()=>{const box=document.activeElement.getBoundingClientRect();return box.top>=60&&box.bottom<innerHeight;})()`),'mobile tap takes the selected lesson into the viewport below the header');
 await click('.interview-roadmap-back-map');check(await ev(`document.activeElement?.closest('[data-roadmap-stage]')?.dataset.roadmapStage===${JSON.stringify(python.id)}&&document.activeElement.matches('.interview-roadmap-expand')`),'mobile return focuses the exact stage on the map');
 await ev(`${q(sel('roadmap-go-to-round'))}.focus()`);await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',text:'\r',unmodifiedText:'\r',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await until(()=>ev(`document.activeElement?.id==='interview-practice-title'`),'keyboard Enter activation');check(!await count('.tools-interview-question'),'keyboard jump focuses round configuration without launching a test');
 console.log('Prepared paths:',checks.length,'checks passed');
 if(process.env.SPRIQ_QA_PREPARED_ONLY!=='1'){
 await click('button.segmented-btn','Своя вакансия');const title='Junior аналитик учебных данных',desc='SQL и Python для анализа вымышленных учебных данных. Проверяем отчёт по метрикам занятий. Английский B2 будет плюсом.';
 await setInput('interview-title',title);await setInput('interview-description',desc);check(await ev('window.__room.requests.length')===0&&await noMap(),'typing neither sends data nor reveals a premature plan');
 const submit=async(i)=>{await click(sel('interview-analyze'));await next(i);await present(sel('interview-analysis-pending'));check(await noMap(),'no plan or round while real request pending #'+i);};
 await submit(0);await waitMs(650);check(await noMap(),'delayed response cannot expose a template as final');await click(sel('interview-analyze-cancel'));await present(sel('interview-analyze'));await conf('success',0);await waitMs(300);
 check(await ev('window.__room.requests[0].signal.aborted')&&await noMap()&&await ev(`${q(sel('interview-description'))}.value`)===desc,'cancel aborts; stale success ignored and draft retained');
 await submit(1);await conf('refusal');await present(sel('interview-ai-refused'));check(await noMap()&&!await count(sel('interview-rule-fallback'))&&!await count(sel('interview-retry')),'422 refusal never falls back to generative roadmap');
 await setInput('interview-description',desc+' Power BI для визуализации.');await submit(2);await conf('network');await present(sel('interview-analysis-error'));check(await noMap()&&!await count(sel('interview-rule-fallback')),'unchecked network error does not unlock unreviewed route');
 await click(sel('interview-retry'));await next(3);await conf('fallback');await present(sel('interview-rule-fallback'));check(await noMap(),'server-confirmed unavailability requires explicit non-AI opt-in');await click(sel('interview-rule-fallback'));await present(sel('interview-analysis'));await present(sel('interview-setup'));
 check(!await count(sel('interview-roadmap-ai')),'rules fallback reaches round without model attribution');
 await click('button','Изменить описание');await setInput('interview-description',desc);await submit(4);await conf('success');await present(sel('interview-roadmap-ai'));await present(sel('interview-setup'));check(await ev(`${q(sel('interview-setup'))}.dataset.specialization.startsWith('custom_')`),'verified model analysis unlocks actual custom round');
 check(await ev(`Array.from(document.querySelectorAll('[data-roadmap-stage]')).some(x=>x.classList.contains('tier-core'))`),'confirmed plan contains concrete foundation steps');
 check(await ev(`(()=>{const s=document.querySelector('[data-roadmap-stage="custom:business-english"]');return s?.classList.contains('tier-role-specific')&&s.textContent.includes('Необязательно по вакансии');})()`),'optional business English is not counted as a vacancy requirement');
 await click('button','Изменить описание');await setInput('interview-description',desc+' Только SQL.');await submit(5);await click('button.segmented-btn','По направлению');await conf('success');await click('button.segmented-btn','Своя вакансия');await present(sel('interview-analyze'));
 check(await noMap()&&await ev('window.__room.requests[5].signal.aborted'),'changing tabs during analysis aborts and cannot restore a stale plan');
 await submit(6);await conf('forged',6);await present(sel('interview-analysis-error'));check(await noMap()&&!await count(sel('interview-roadmap-ai')),'unverifiable excerpt does not become an AI plan');
 check(await ev(`!JSON.stringify(localStorage).includes(${JSON.stringify(desc)})&&!JSON.stringify(sessionStorage).includes(${JSON.stringify(desc)})&&!JSON.stringify(history.state??{}).includes(${JSON.stringify(desc)})`),'vacancy source remains outside browser storage and history');
 if(process.env.SPRIQ_QA_LIVE_QWEN==='1'){
   await ev('window.__room.live=true');await setInput('interview-title','Аналитик данных');await setInput('interview-description','Аналитик готовит SQL-отчёты и проверяет качество данных в Python. Нужны статистика и дашборды Power BI. Требуются прогнозирование и основы машинного обучения. Английский B2 будет плюсом.');
   const start=Date.now();await click(sel('interview-analyze'));await present(sel('interview-analysis-pending'));check(await noMap(),'live Qwen: waiting appears before any plan');
   const status=await until(()=>ev(`document.querySelector('[data-testid="interview-roadmap-ai"]')?'verified':document.querySelector('[data-testid="interview-analysis-error"], [data-testid="interview-ai-refused"]')?.innerText || false`),'live local inference',140000);
   check(status==='verified','live Qwen verified a grounded roadmap ('+((Date.now()-start)/1000).toFixed(1)+'s): '+status);
   const liveStages=await ev(`Array.from(document.querySelectorAll('[data-roadmap-stage] .interview-roadmap-step-name strong'),s=>s.textContent)`);check(liveStages.length>=10&&liveStages.some(s=>s.includes('BI'))&&liveStages.some(s=>s.includes('ML')),'live user path preserves '+liveStages.length+' ordered stages with required BI and ML');
 }
 }
 check(errors.length===0,'no uncaught page exceptions: '+errors.join('; '));console.log(JSON.stringify({passed:checks.length,checks},null,2));
}finally{
 ws?.close();if(child&&child.exitCode===null)child.kill();const temp=await fs.realpath(os.tmpdir());const target=await fs.realpath(dir);if(path.dirname(target)===temp&&path.basename(target).startsWith('spriq-roadmap-qa-'))await fs.rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:200}).catch(()=>{});
}
