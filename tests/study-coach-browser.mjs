/** Real Edge tests of optional local AI advice, real programming/goal entry components and ungraded study recommendations.
 * All server responses and documents are synthetic fixtures; no real user data. */
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture=path.join(root,'__study_coach_fixture.js').replaceAll('\\','/');
const fields={problem:'Каталог книг QA',targetUsers:'Для себя',interfaceType:'CLI',dataStorage:'JSON',architecture:'Сервис отдельно',constraints:'Без сети'};
let mode={coach:'success',interview:'success',defense:'success'},calls=[];
let resolve;const result=new Promise(r=>resolve=r);
const fixtureJs=[
"import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';",
"import {CodeMentorPanel,GoalAdvisorPanel} from './src/components/code/StudyCoachPanel.tsx';import {PetProjectChatModal} from './src/components/PetProjectChatModal.tsx';",
"import {CodePage} from './src/pages/CodePage.tsx';import {InterviewPage} from './src/pages/InterviewPage.tsx';import {DefensePage} from './src/pages/DefensePage.tsx';",
"import {PROGRAMMING_LANGUAGES} from './src/data/programmingCurriculum.ts';import {getProjectRoute} from './src/data/projectRoutes/index.ts';",
"import {saveSelectedPetProjectId} from './src/data/petProjectsCatalog.ts';import {createNewCustomPresetDraft} from './src/services/customPetProjectsStore.ts';import {getRouteState} from './src/services/projectRouteStore.ts';",
"import {analyzeCustomVacancy} from './src/services/interviewAnalyzer.ts';import './src/index.css';",
"const root=createRoot(document.getElementById('root')),python=PROGRAMMING_LANGUAGES.find(l=>l.id==='python'),plan=getProjectRoute('python','py_dag_orchestrator');",
"let identity='initial',code='const QA_PRIVATE_DRAFT = 123;',spec={..."+JSON.stringify(fields)+",theoryFocus:['private theory'],fileBlueprints:[{code:'private blueprint'}],codeGuidelines:'private guidelines'};",
"window.fixtureSpec=spec;window.solved=[];window.savedGoals=[];window.defenseResults=[];window.plan=plan;window.analyze=analyzeCustomVacancy;",
"window.mentor=(next=code,key=identity)=>{code=next;identity=key;flushSync(()=>root.render(React.createElement(CodeMentorPanel,{identity:key,lang:'typescript',topicTitle:'QA actual task',taskPrompt:'Разберите вход и обработайте пустое значение.',userCode:code})));};",
"window.code=()=>code;window.goal=(next=spec)=>{spec=next;flushSync(()=>root.render(React.createElement(GoalAdvisorPanel,{identity:'goal-fixture',lang:'python',currentTitle:'QA goal',spec})));};",
"window.modal=()=>{const draft=createNewCustomPresetDraft(python,0);flushSync(()=>root.render(React.createElement(PetProjectChatModal,{open:true,language:python,initialPreset:draft,isEditingExisting:false,onClose:()=>root.render(null),onSave:p=>window.savedGoals.push(p)})));};",
"window.programming=(kind)=>{flushSync(()=>root.render(null));saveSelectedPetProjectId('python',plan.projectId,'guest');localStorage.setItem('spriq_code_nav_v2:guest',JSON.stringify({hubTab:'languages',selectedCsLessonId:null,langId:'python',langSubTab:'learn',selectedTopicId:plan.milestones[0].topicIds[0],viewingPetProject:false,topicTab:'practice',practiceKind:kind}));flushSync(()=>root.render(React.createElement(CodePage,{key:kind,solvedIds:[],onSolve:id=>window.solved.push(id),learnerScope:'guest'})));};",
"window.routeCount=()=>getRouteState(plan,{learnerScope:'guest',projectId:plan.projectId}).reviewedCount;",
"window.interview=()=>flushSync(()=>root.render(React.createElement(InterviewPage,{onComplete(){},onToast(){}})));",
"window.defense=()=>flushSync(()=>root.render(React.createElement(DefensePage,{data:{isPro:true,weeklyDefenseUsed:0,weeklyDefenseLimit:2,hardQuestions:[]},onCompleteDefense:r=>window.defenseResults.push(r),onToggleHard(){},onToast(){},onOpenPro(){}})));",
"window.unmount=()=>flushSync(()=>root.render(null));window.mentor();",
].join('\n');

const outer=[
'<!doctype html><meta charset="utf-8"><iframe id="site" src="/__coach_iframe" style="border:0;width:320px;height:930px"></iframe><script type=module>',
"const f=document.querySelector('iframe'),w=()=>f.contentWindow,d=()=>f.contentDocument,text=()=>d().body.innerText,sleep=ms=>new Promise(r=>setTimeout(r,ms));const el=id=>d().querySelector('[data-testid='+id+']');let checks=[];",
"function check(ok,label){if(!ok)throw Error(label);checks.push(label)}",
"async function wait(fn,label,ms=18000){const end=Date.now()+ms;while(Date.now()<end){let v;try{v=await fn()}catch{}if(v)return v;await sleep(35)}throw Error('Timeout: '+label)}",
"async function click(id){const b=await wait(()=>el(id)&&!el(id).disabled&&el(id).getClientRects().length&&el(id),id);b.click();await sleep(70)}",
"async function button(label){const b=await wait(()=>[...d().querySelectorAll('button')].find(x=>x.innerText.trim()===label&&!x.disabled&&x.getClientRects().length),label);b.click();await sleep(70)}",
"async function open(id){const e=await wait(()=>el(id),id);if(!e.open){e.querySelector('summary').click();await sleep(80)}}",
"async function type(id,value){const e=await wait(()=>el(id),id),proto=e.tagName==='TEXTAREA'?w().HTMLTextAreaElement.prototype:e.tagName==='SELECT'?w().HTMLSelectElement.prototype:w().HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,value);e.dispatchEvent(new (w().Event)(e.tagName==='SELECT'?'change':'input',{bubbles:true}));await sleep(70)}",
"async function setMode(part,value){await fetch('/__coach_control',{method:'POST',body:JSON.stringify({[part]:value})})}",
"const stats=async()=>await(await fetch('/__coach_stats')).json();",
"async function advice(kind,status){await wait(()=>el(kind+'-result')?.dataset.coachStatus===status,kind+' '+status)}",
"const keys=o=>Object.keys(o).sort().join(',');const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);",
"const overflow=label=>check(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,label+' no document overflow');",
"const editor=()=>[...d().querySelectorAll('.cm-content .cm-line')].map(e=>e.textContent).join('\\n');",
"try{",
"await wait(()=>typeof w().mentor==='function'&&el('code-mentor'),'fixture ready');check((await stats()).length===0,'no automatic mentor request');",
"await open('code-mentor');overflow('mentor mobile 320');check(el('mentor-context').value==='none'&&text().includes('код, который вы явно выберете'),'code private by default and clear disclosure');",
"await type('mentor-question','Как проверить пустую строку?');await click('mentor-ask');await advice('mentor','generated');let last=(await stats()).at(-1);",
"check(last.path==='/api/code/mentor'&&last.body.userCode===''&&last.body.question==='Как проверить пустую строку?'&&keys(last.body)==='lang,question,taskPrompt,topicTitle,userCode','only authorized current task/question sent, code omitted');",
"check(el('mentor-model').innerText==='qa-local-model'&&el('mentor-reply').innerText.includes('Проверьте границы')&&w().code()==='const QA_PRIVATE_DRAFT = 123;','real model response labeled, source unchanged');",
"await type('mentor-context','current');await click('mentor-ask');await advice('mentor','generated');check((await stats()).at(-1).body.userCode===w().code(),'explicit current draft attached exactly');",
"w().mentor('const changed = 9;','initial');await wait(()=>text().includes('Данные изменились после запроса'),'stale advice after edit');check(w().code()==='const changed = 9;','advice never overwrites edited code');",
"w().mentor('L'.repeat(2000),'initial');await wait(()=>el('mentor-ask').disabled,'oversized source blocked');check(text().includes('не обрезается автоматически'),'large code not silently truncated');",
"await type('mentor-context','excerpt');await type('mentor-excerpt','const fragment = 4;');await click('mentor-ask');await advice('mentor','generated');check((await stats()).at(-1).body.userCode==='const fragment = 4;','manual selected excerpt only sent');",
"await setMode('coach','fallback');await click('mentor-ask');await advice('mentor','unavailable');check(!el('mentor-reply')&&text().includes('не зависят от ИИ')&&!text().includes('FAKE FALLBACK'),'unavailable fallback not presented as generated text');",
"await setMode('coach','http');await click('mentor-ask');await advice('mentor','unavailable');check(text().includes('Fixture model unavailable'),'actual HTTP reason shown');",
"await setMode('coach','slow');await click('mentor-ask');await wait(()=>el('mentor-cancel'),'active request');await click('mentor-cancel');await wait(async()=>((await stats()).at(-1).aborted),'cancel transport');check(!el('mentor-result')&&text().includes('Запрос отменён'),'cancel never fabricates advice');",
"await click('mentor-ask');await wait(()=>el('mentor-cancel'),'active second request');el('code-mentor').querySelector('summary').click();await wait(async()=>((await stats()).at(-1).aborted),'closed details aborted');",
"w().mentor('x=1','different-project');await open('code-mentor');check(!el('mentor-result')&&el('mentor-question').value===''&&el('mentor-context').value==='none','identity switch resets advice and private context');",
"await setMode('coach','success');w().goal();await open('goal-advisor');await type('goal-advisor-question','Уточните критерий MVP');await click('goal-ask');await advice('goal','generated');last=(await stats()).at(-1);",
"check(keys(last.body)==='currentTitle,lang,spec,userMessage'&&keys(last.body.spec)==='architecture,constraints,dataStorage,interfaceType,problem,targetUsers','goal advisor sends exactly current six fields no history or blueprint');",
"check(last.body.spec.problem==='Каталог книг QA'&&last.body.userMessage==='Уточните критерий MVP'&&el('goal-model').innerText==='qa-local-model','goal result actual model and question');",
"w().modal();await wait(()=>el('goal-chat-input'),'actual custom goal modal');const before=(await stats()).length;await type('goal-chat-input','Планировщик книг QA');await click('goal-chat-send');await wait(()=>el('goal-problem').value.includes('Планировщик книг QA'),'deterministic passport updated');check((await stats()).length===before,'ordinary directed passport chat makes no model request');",
"await open('goal-advisor');const snapshot=el('goal-problem').value;await click('goal-ask');await advice('goal','generated');check(el('goal-problem').value===snapshot&&w().savedGoals.length===0&&(await stats()).at(-1).body.spec.problem===snapshot,'actual goal advisory does not mutate or save passport');",
"await setMode('coach','slow');await click('goal-ask');await wait(()=>el('goal-cancel'),'goal in flight');w().unmount();await wait(async()=>((await stats()).at(-1).aborted),'goal close aborted');",
"await setMode('coach','success');w().programming('project');await wait(()=>el('route-practice')&&el('code-mentor'),'real cumulative practice');const routeCode=editor(),routeBefore=w().routeCount();await open('code-mentor');await click('mentor-ask');await advice('mentor','generated');",
"check(editor()===routeCode&&w().routeCount()===routeBefore&&w().solved.length===0&&(await stats()).at(-1).body.taskPrompt===w().plan.milestones[0].prompt,'real route mentor uses actual milestone and never changes editor, XP or progress');",
"w().programming('standalone');await wait(()=>el('code-check')&&el('code-mentor'),'real standalone practice');const genericCode=editor();await open('code-mentor');await click('mentor-ask');await advice('mentor','generated');",
"check(editor()===genericCode&&w().solved.length===0&&w().routeCount()===routeBefore&&(await stats()).at(-1).body.userCode==='','generic actual mentor does not substitute exercise or grading');",
"f.style.width='390px';await sleep(100);overflow('actual practice 390');",
"w().interview();await button('Своя вакансия');const desc='Python и SQL. Нужен разработчик для каталога.';await type('interview-title','Junior Python QA');await type('interview-description',desc);await click('interview-analyze');await wait(()=>el('interview-ai-advice'),'actual grounded interview advice');d().querySelector('.ih-vacancy-insights>summary').click();",
"check(el('interview-ai-engine').innerText==='qa-local-model'&&d().querySelectorAll('[data-testid=interview-ai-question]').length===1&&text().includes('набор вопросов и оценка: локальные правила'),'actual AI advisory separate from rule-based scored interview, forged evidence hidden');",
"const resultAI=await w().analyze('Junior Python QA',desc);const custom=resultAI.assembledTrack.questions.find(q=>q.id.startsWith('custom_open_'));check(custom.modelAnswer.includes('только своими фактами')&&!custom.modelAnswer.includes('В прошлых проектах я уже')&&!resultAI.assembledTrack.questions.some(q=>q.prompt==='Как проверить SQL?'),'honest model answer template, AI question never part of scored track');",
"await setMode('interview','fallback');await button('Изменить описание');await click('interview-analyze');await wait(()=>el('interview-ai-unavailable'),'interview local fallback');const resultLocal=await w().analyze('Junior Python QA',desc);",
"check(resultAI.assembledTrack.questions.map(q=>q.id.replace(/^custom_open_\\d+$/,'custom')).join('|')===resultLocal.assembledTrack.questions.map(q=>q.id.replace(/^custom_open_\\d+$/,'custom')).join('|')&&!el('interview-ai-advice'),'AI does not change scored question selection');",
"w().defense();await wait(()=>el('defense-generate'),'actual defense entry');await click('defense-generate');await wait(()=>el('defense-ai-questions'),'actual open AI defense questions');",
"const resAI=w().defenseResults.at(-1);check(resAI.engine==='local-nlp'&&resAI.aiEngine==='local-ai'&&resAI.aiQuestions.length===1&&el('defense-ai-model').innerText==='qa-local-model'&&text().includes('Объяснения и тесты: правила'),'defense deterministic explanation retained and AI source labeled');",
"check(d().querySelectorAll('[data-testid=defense-ai-question]').length===1&&text().includes('не входят в оцениваемый тест'),'real grounded AI question shown separately from graded quiz, forged citation hidden');",
"await setMode('defense','fallback');await button('Новый разбор');await click('defense-generate');await wait(()=>el('defense-ai-unavailable'),'defense fallback');const resLocal=w().defenseResults.at(-1);",
"const shape=result=>result.quizSections.map(s=>s.questions.map(q=>[q.question,q.options[q.correctIndex],[...q.options].sort()]));check(same(shape(resAI),shape(resLocal))&&!el('defense-ai-questions'),'AI extras do not change deterministic defense MCQ or scoring');",
"await setMode('defense','slow');await button('Новый разбор');await click('defense-generate');await wait(()=>el('defense-cancel'),'pending defense');const done=w().defenseResults.length;await click('defense-cancel');await wait(async()=>((await stats()).at(-1).aborted),'defense cancellation');check(w().defenseResults.length===done,'cancelled defense does not complete or affect progress');",
"await fetch('/__coach_result',{method:'POST',body:JSON.stringify({ok:true,checkCount:checks.length,checks})});",
"}catch(error){await fetch('/__coach_result',{method:'POST',body:JSON.stringify({ok:false,checkCount:checks.length,checks,error:String(error),text:text()?.slice(0,2000)})});}",
"<\/script>"
].join('\n');

let edge,server,timer;
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-study-coach-'));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const read=async(req)=>{let raw='';for await(const chunk of req)raw+=chunk;return JSON.parse(raw||'{}');};
function json(res,value,status=200){res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(value));}
function delayed(res,call,body){if(mode[call.kind]!=='slow'){json(res,body);return;}const timer=setTimeout(()=>{if(!res.destroyed){json(res,body);call.completed=true;}},7000);res.on('close',()=>{clearTimeout(timer);if(!call.completed)call.aborted=true;});}
function evidence(source){const excerpt=source.split(/\r?\n/)[0];return{excerpt,start:0,end:Array.from(excerpt).length,sourceLocation:'Fixture source'};}
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
 name:'study-coach-fixture',resolveId(id){if(id==='/__study_coach_fixture.js')return fixture;},load(id){if(id===fixture)return fixtureJs;},configureServer(v){v.middlewares.use(async(req,res,next)=>{
  const u=req.url?.split('?')[0];if(u==='/__coach'){res.setHeader('content-type','text/html; charset=utf-8');res.end(outer);return;}
  if(u==='/__coach_iframe'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><div id="root" style="padding:8px"></div><script type=module src="/__study_coach_fixture.js"></script>');return;}
  if(u==='/__coach_stats'){json(res,calls);return;}
  if(u==='/__coach_control'){mode={...mode,...await read(req)};json(res,{ok:true});return;}
  if(u==='/__coach_result'){let raw='';for await(const c of req)raw+=c;res.end('ok');resolve(JSON.parse(raw));return;}
  if(u==='/api/code/mentor'||u==='/api/code/pet-chat'){
    const body=await read(req),call={path:u,kind:'coach',body,aborted:false};calls.push(call);
    if(mode.coach==='http'){json(res,{detail:{message:'Fixture model unavailable'}},503);return;}
    if(mode.coach==='fallback'){json(res,{engine:u.endsWith('mentor')?'local-curriculum':'local-architect',reply:'FAKE FALLBACK',reason:'Fixture fallback'});return;}
    delayed(res,call,{reply:u.endsWith('mentor')?'Проверьте границы входного значения.':'Какой критерий MVP поможет проверить каталог?',engine:'local-ai',model:'qa-local-model'});return;
  }
  if(u==='/api/interview/analyze'){
    const body=await read(req),call={path:u,kind:'interview',body};calls.push(call);const base={engine:'local-rules',seniority:'Junior',skills:['Python','SQL'],checklist:['Проверьте базовые темы']};
    if(mode.interview==='fallback'){json(res,{...base,aiReason:'Fixture no model'});return;}
    const valid=evidence(body.description);
    delayed(res,call,{...base,aiEngine:'local-ai',aiModel:'qa-local-model',aiRecommendations:['Подготовьте честный ответ.'],aiQuestions:[{...valid,question:'Как проверить SQL?'},{...valid,excerpt:'FAKE SOURCE',question:'Выдуманный вопрос?'}],aiSkills:['Python'],aiSkillEvidence:[{...valid,skill:'Python'}]});return;
  }
  if(u==='/api/defense/generate'){
    const body=await read(req),call={path:u,kind:'defense',body};calls.push(call);const base={engine:'local-nlp',model:'rules',questions:[{id:'rule-qa',question:'Как работает сортировка?',referenceAnswer:'Алгоритм сравнивает элементы.',sourceLocation:'Раздел 1',category:'Стандарт'}]};
    if(mode.defense==='fallback'){json(res,{...base,aiReason:'Fixture no model'});return;}
    const valid=evidence(body.text);
    delayed(res,call,{...base,aiEngine:'local-ai',aiModel:'qa-local-model',aiQuestions:[{id:'ai-q1',question:'Что делает этот фрагмент?',referenceAnswer:valid.excerpt,sourceLocation:'fixture',category:'По материалу',evidence:valid},{id:'ai-fake',question:'Что выдумано?',referenceAnswer:'FAKE SOURCE',evidence:{...valid,excerpt:'FAKE SOURCE'}}]});return;
  }
  if(u?.startsWith('/api/')){json(res,{},503);return;}
  next();
 });}}
 ]});await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--window-size=1440,1080','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__coach'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),210000);
 const outcome=await result;console.log(JSON.stringify(outcome,null,2));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-study-coach-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
