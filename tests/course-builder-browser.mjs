// Real headless Edge/Chrome UI test, temporary loopback origin, disposable profile.
// No production credentials, API, database or downloads. All /api requests are intercepted.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER || (process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const user={id:71,username:'Тестовый автор SPRIQ',email:'studio-fixture@example.invalid',avatarColor:'#0f766e',isPro:false,role:'user'};
const legacy={id:'fixture_existing_personal',title:'Прежний авторский курс',author:user.username,authorUserId:user.id,description:'Существующий курс до обновления конструктора',category:'Другое',keywords:['архив'],level:'Базовый',accent:'#0d9488',isUserCreated:true,learnersCount:1,updatedAt:'2026-03-01',modules:[{id:'fixture_existing_module',title:'Сохранённый модуль',goal:'Проверить совместимость',steps:[{id:'fixture_existing_step',title:'Сохранённый шаг',type:'theory',body:'Не изменять прежнее содержание курса.'}]}]};
const foreign={...structuredClone(legacy),id:'fixture_public_foreign',title:'Другой опубликованный курс',author:'Другой автор',authorUserId:72,status:'published',visibility:'public',revision:4,publishedRevision:4,publishedAt:'2026-03-01T10:00:00Z',hasPublishedVersion:true,publishedVisibility:'public',isServerBacked:true,createdAt:'2026-03-01T10:00:00Z',ratingAvg:null,ratingCount:0,commentsCount:0};
foreign.modules[0].id='fixture_foreign_module';foreign.modules[0].steps[0].id='fixture_foreign_step';
const working=new Map(),published=new Map([[foreign.id,foreign]]),progressWrites=[],calls=[],assets=[];
let progress={customStepSolvedIds:[legacy.modules[0].steps[0].id],mathSolved:12},progressRevision='p1',rejectPublish=false,guestAuth=false,done;
const result=new Promise(r=>done=r);

// Everything inside testClient runs in a real browser, not in Node or a synthetic component.
async function testClient(legacy,user,captureEnabled,reducedMotion,motionEnabled){
 const frame=document.querySelector('iframe');
 const doc=()=>frame.contentDocument, w=()=>frame.contentWindow, txt=()=>doc()?.body?.innerText??'';
 const checks=[],sleep=ms=>new Promise(r=>setTimeout(r,ms)),json=async (url,opts)=>(await fetch(url,opts)).json();
 const stats=()=>json('/__studio_stats');
 async function wait(f,label,ms=16000){const end=Date.now()+ms;while(Date.now()<end){const v=f();if(v)return v;await sleep(60);}throw Error('Timeout: '+label);}
 const visible=e=>e&&e.getClientRects().length, query=id=>doc()?.querySelector('[data-testid="'+id+'"]'), nodes=id=>[...(doc()?.querySelectorAll('[data-testid="'+id+'"]')??[])].filter(visible);
 const reveal=id=>{const target=query(id);if(!target)return;const drawer=target.closest('.studio-step-catalog,.studio-extras');if(drawer&&!drawer.open)drawer.querySelector('summary').click();};
 const need=async id=>{reveal(id);return wait(()=>{const e=query(id);return visible(e)&&e;},id);};
 const click=async (id,match)=>{reveal(id);const e=await wait(()=>nodes(id).find(x=>(!match||x.textContent.includes(match)||(x.getAttribute('aria-label')??'').includes(match))&&!x.disabled),id+(match?' '+match:''));e.click();await sleep(70);};
 const near=async (row,text,action)=>{
   const parent=await wait(()=>nodes(row).find(x=>x.textContent.includes(text))?.closest(row==='module-row'?'.studio-module-row':'.studio-step-row'),row+' '+text);
   const disclosure=parent.querySelector('.studio-row-extras');if(disclosure&&!disclosure.open)disclosure.querySelector('summary').click();
   const e=await wait(()=>{const x=parent.querySelector('[data-testid="'+action+'"]:not(:disabled)');return visible(x)&&x;},row+' '+text+' '+action);e.click();await sleep(70);
 };
 const btn=async (text,scope=doc())=>{const b=await wait(()=>[...(scope?.querySelectorAll('button')??[])].find(el=>visible(el)&&!el.disabled&&(el.textContent.trim()===text||el.getAttribute('aria-label')===text)),text);b.click();await sleep(70);};
 const check=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
 const durationMs=value=>Math.max(...value.split(',').map(d=>Number.parseFloat(d)*(d.trim().endsWith('ms')?1:1000)||0));
 function checkMotion(selector,kind,label){
   if(!motionEnabled)return;
   const node=doc().querySelector(selector);if(!node)throw Error('Missing motion target '+selector);
   const style=w().getComputedStyle(node),duration=durationMs(kind==='animation'?style.animationDuration:style.transitionDuration);
   if(reducedMotion)check(duration<=1||(kind==='animation'&&style.animationName==='none')||(kind==='transition'&&style.transitionProperty==='none'),label+' reduced motion (no movement)');
   else check(duration>=140&&duration<=305&&(kind==='animation'?style.animationName!=='none':style.transitionProperty!=='none'),label+' computed '+kind+' '+Math.round(duration)+'ms');
 }
 function treeAnimations(){
   return [...doc().querySelectorAll('[data-motion-row-id]')].flatMap(e=>e.getAnimations()).filter(a=>a.playState==='running'&&a.effect?.getKeyframes().some(k=>String(k.transform).includes('translate(')));
 }
 async function set(id,value){
   let e=await need(id);
   if(!e.matches('input,textarea,select')) e=e.querySelector('input,textarea,select');
   if(!e)throw Error('Missing input: '+id);
   let proto=e.tagName==='TEXTAREA'?w().HTMLTextAreaElement.prototype:e.tagName==='SELECT'?w().HTMLSelectElement.prototype:w().HTMLInputElement.prototype;
   Object.getOwnPropertyDescriptor(proto,'value').set.call(e,String(value));
   e.dispatchEvent(new (w().Event)(e.tagName==='SELECT'?'change':'input',{bubbles:true}));await sleep(30);
 }
 async function setIf(id,value){if(visible(query(id)))await set(id,value)}
 async function capture(name,size,height,theme,selector){
   if(!captureEnabled)return;
   const oldWidth=frame.style.width,oldHeight=frame.style.height,oldTheme=doc().documentElement.dataset.theme;
   frame.style.width=size+'px';frame.style.height=height+'px';
   doc().documentElement.dataset.theme=theme;await sleep(300);
   if(selector)doc().querySelector(selector)?.scrollIntoView({block:'start'});else w().scrollTo(0,0);
   await doc().fonts.ready;await sleep(220);
   const rect=frame.getBoundingClientRect();
   const response=await fetch('/__studio_capture',{method:'POST',body:JSON.stringify({name,x:rect.left+window.scrollX,y:rect.top+window.scrollY,width:size,height})});
   if(!response.ok)throw Error('Screenshot '+name+' was not captured');
   frame.style.width=oldWidth;frame.style.height=oldHeight;if(oldTheme)doc().documentElement.dataset.theme=oldTheme;else delete doc().documentElement.dataset.theme;
   await sleep(120);
 }
 async function width(size,label){
   frame.style.width=size+'px';await sleep(200);
   const max=doc().documentElement.clientWidth,actual=doc().documentElement.scrollWidth;
   if(actual>max+1){const off=[...doc().querySelectorAll('body *')].filter(e=>visible(e)&&e.getBoundingClientRect().right>max+1).slice(0,8).map(e=>[e.tagName,e.className,e.getAttribute('data-testid'),Math.round(e.getBoundingClientRect().right),String(e.textContent).slice(0,35)]);throw Error(label+' '+size+'px overflow ('+actual+'/'+max+'): '+JSON.stringify(off));}
   check(true,label+' usable at '+size+'px (no page overflow)');
 }
 const allSteps=c=>c.modules.flatMap(m=>m.steps);
 const allIds=c=>[c.id,...c.modules.flatMap(m=>[m.id,...m.steps.flatMap(s=>[s.id,...(s.questions??[]).map(q=>q.id)])])];
 const snapshot=()=>JSON.stringify([localStorage.getItem('spriq_custom_steps_done_v1'),localStorage.getItem('spriq_custom_enrolled_v1'),localStorage.getItem('spriq_custom_favorites_v1'),localStorage.getItem('spriq_last_learning_spot_v1'),localStorage.getItem('spriq_account_progress_v1_'+user.id)]);
 const localDrafts=()=>Object.keys(localStorage).filter(k=>k.startsWith('spriq_course_draft_v2_')).map(k=>JSON.parse(localStorage.getItem(k))).filter(Boolean);
 const currentCourse=(state,id)=>state.working.find(c=>c.id===id);
 const courseByTitle=(state,title)=>state.working.find(c=>c.title===title);
 async function navigate(hash='#/custom_courses'){const loaded=new Promise(r=>frame.addEventListener('load',r,{once:true}));frame.src='/fixture?navigation='+Date.now()+hash;await loaded;}
 async function reload(){await navigate();await wait(()=>visible(query('studio-open')),'reopened route');await wait(()=>txt().includes(user.username)||!doc().body.innerText.includes('Войти'),'fixture auth');w().confirm=()=>true;}
 async function showStudio(){await click('studio-open');await need('studio-draft-list');}
 const title='Практикум по проверке данных';
 const secondTitle='Практикум по проверке данных — редакция';
 const source='Проверьте исходные данные: массив [2, 4, 6].';
 const filled=[
   ['theory','Что проверяет тест','Проверка начинается с заранее известного результата.'],
   ['quiz','Два плюс два','Сколько будет 2 + 2?'],
   ['short_answer','Сумма','Введите число 12.'],
   ['flashcards','Термины','Переверните карточку, затем сравните определение.'],
   ['matching','Связь понятий','Сопоставьте имя и значение.'],
   ['ordering','Алгоритм проверки','Восстановите порядок проверки.'],
   ['fill_blank','Формула','Восстановите пропуск по вычислению.'],
   ['checklist','Самопроверка','Проверьте входные данные и ответ.'],
   ['code','Скрипт на JS','Выведите число 12 в консоль.'],
   ['media','Дополнительная иллюстрация','Посмотрите дополнительный материал.'],
   ['resource','Источники','Прочитайте материал и отметьте отличия.'],
   ['assignment','Работа самостоятельно','Объясните порядок проверки на другом примере.'],
   ['assessment','Итоговая проверка','Проверьте основные вычисления.']
 ];
 async function add(t,name,body){
   await click('add-step-'+t);await set('step-title',name);await set('step-body',body);await setIf('step-explanation','Сравните ответ с ожидаемым результатом.');
   if(t==='quiz'){await set('option-0','Ровно четыре');await set('option-1','Ровно пять');}
   if(t==='short_answer')await set('accepted-answers','12');
   if(t==='flashcards'||t==='matching')for(const [i,l,r] of [[0,'Сумма','Результат сложения'],[1,'Множитель','Компонент произведения']]){await set('pair-left-'+i,l);await set('pair-right-'+i,r);}
   if(t==='ordering')await set('ordered-items','Вычислить\nСравнить\nОбъяснить различие');
   if(t==='fill_blank')await set('blank-template','Сумма 4 и 8 равна {{12}}.');
   if(t==='checklist')await set('checklist-items','Проверить ввод\nПроверить ответ');
   if(t==='code'){await setIf('code-lang','javascript');await set('starter-code','console.log(12);');await set('expected-output','12');}
   if(t==='media'){await setIf('media-kind','link');await set('media-url','https://example.invalid/fixture-media');}
   if(t==='resource'){await set('resource-url','https://example.invalid/fixture-reference');await setIf('resource-label','Дополнительная памятка');}
   if(t==='assignment'){await set('rubric','Названо ожидаемое значение\nПриведена проверка');await set('sample-answer','Сумма 8 и 4 равна 12. Сначала вычисляю, затем сравниваю.');}
   if(t==='assessment'){await setIf('pass-percent',70);await set('assessment-prompt-0','Сколько будет 6 + 6?');await set('assessment-option-0-0','12');await set('assessment-option-0-1','18');await set('assessment-explanation-0','Шесть плюс шесть равно двенадцати.');
     await click('assessment-add-question');await set('assessment-prompt-1','Выберите чётные числа.');await set('assessment-kind-1','multi');await set('assessment-option-1-0','2');await set('assessment-option-1-1','4');await click('assessment-correct-1-1');await set('assessment-explanation-1','Оба числа делятся на два.');
     await click('assessment-add-question');await set('assessment-prompt-2','Введите сумму 7 и 5.');await set('assessment-kind-2','short');await set('assessment-answers-2','12');await set('assessment-explanation-2','Сумма равна двенадцати.');
   }
 }
 try{
   if(motionEnabled&&!reducedMotion){const response=await fetch('/__studio_motion_preference',{method:'POST'});if(!response.ok)throw Error('Could not set explicit no-preference media mode');}
   localStorage.setItem('spriq_custom_courses_v1',JSON.stringify([legacy]));
   localStorage.setItem('spriq_custom_steps_done_v1',JSON.stringify([legacy.modules[0].steps[0].id]));
   localStorage.setItem('spriq_custom_enrolled_v1',JSON.stringify([legacy.id,'cc_finance_life']));
   localStorage.setItem('spriq_custom_favorites_v1',JSON.stringify([legacy.id]));
   localStorage.setItem('spriq_last_learning_spot_v1',JSON.stringify({route:'custom_courses',label:legacy.title,subtitle:'Сохранённый шаг',updatedAt:'2026-03-01'}));
   await reload();
   await wait(()=>txt().includes('Другой опубликованный курс'),'public course fixture');
   check(txt().includes('Личные финансы и грамотное планирование'),'Built-in preexisting course still in catalog');
   if(reducedMotion)check(w().matchMedia('(prefers-reduced-motion: reduce)').matches,'Reduced motion media preference active in actual Edge UI');
   if(motionEnabled){
     check(w().matchMedia('(prefers-reduced-motion: reduce)').matches===reducedMotion,'Fixture media preference matches requested motion mode');
     checkMotion('.course-tab-panel','animation','Catalog tab arrival at 390px');
     checkMotion('.course-catalog-card','transition','Catalog card hover/press at 390px');
     checkMotion('.course-keywords button','transition','Keyword chip feedback at 390px');
     await width(1280,'Motion desktop catalog');
     checkMotion('.course-catalog-card','transition','Catalog card at 1280px');
     const card=doc().querySelector('.course-catalog-card');card.scrollIntoView({block:'center'});await sleep(300);
     const bounds=card.getBoundingClientRect(),outer=frame.getBoundingClientRect();
     const pointer=await fetch('/__studio_pointer',{method:'POST',body:JSON.stringify({x:outer.left+bounds.left+bounds.width/2,y:outer.top+bounds.top+Math.min(90,bounds.height/2)})});
     if(!pointer.ok)throw Error('Pointer fixture failed');
     await sleep(230);
     const matrix=w().getComputedStyle(card).transform;
     const lift=matrix==='none'?0:new (w().DOMMatrix)(matrix).m42;
     const fine=w().matchMedia('(hover:hover) and (pointer:fine)').matches;
     check(reducedMotion||!fine?Math.abs(lift)<.1:card.matches(':hover')&&lift<=-1&&lift>=-3,'Actual desktop pointer hover '+(reducedMotion||!fine?'does not move the card':'lifts the card by '+lift+'px'));
     await fetch('/__studio_pointer',{method:'POST',body:JSON.stringify({x:4,y:4})});
     const filter=await wait(()=>[...doc().querySelectorAll('button')].find(b=>b.getAttribute('aria-controls')==='course-filters'),'filter toggle');
     filter.click();await sleep(60);
     const panel=doc().querySelector('#course-filters');
     check(panel&&!panel.hidden&&!panel.inert,'Open filter panel interactive immediately');
     checkMotion('#course-filters','transition','Filter sheet reveal');
     filter.click();await sleep(40);
     const select=panel.querySelector('select');select.focus();
     check(panel.hidden&&panel.inert&&doc().activeElement!==select,'Closing filter removes it from keyboard interaction immediately');
     await sleep(280);check(w().getComputedStyle(panel).display==='none','Closed filter panel removed from layout');
     const previous=doc().querySelector('.course-tab-panel');
     (await wait(()=>[...doc().querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Избранное')&&visible(x)),'Favorites tab')).click();await sleep(70);await wait(()=>doc().querySelector('.course-tab-panel')!==previous,'tab content replaced');
     checkMotion('.course-tab-panel','animation','Switching catalog tab');
     await btn('Все курсы');await wait(()=>txt().includes('Другой опубликованный курс'),'returned catalog');
     await width(390,'Motion mobile catalog restored');
   }
   const topics=doc().querySelector('.course-keyword-disclosure summary');topics?.click();
   const tags=[...doc().querySelectorAll('.course-keywords button')].filter(visible);
   check(tags.length>0&&tags.every(t=>t.getBoundingClientRect().height>=39&&t.tabIndex===0),'Catalog keyword chips use 40px mobile hit targets and native keyboard tab order');
   if(captureEnabled){
     const key=tags[0];key.focus();check(doc().activeElement===key,'Catalog keyword chip receives keyboard focus');
     await fetch('/__studio_enter',{method:'POST'});
     await wait(()=>[...doc().querySelectorAll('button')].some(b=>b.textContent.trim()==='Сбросить'),'Keyboard Enter selects a catalog keyword');
     check(true,'Real keyboard Enter activates the focused keyword chip');await btn('Сбросить');
   }
   if(captureEnabled){await btn('Скрыть карту');await capture('catalog-desktop',1280,1000,'light','.course-page-header');await btn('Карта направлений');}
   await showStudio();await wait(()=>txt().includes(legacy.title),'legacy author studio row');check(true,'Existing local authored course visible to owner');await click('studio-new');await need('studio-editor');
   check((await need('studio-visibility')).value==='private','New course defaults to private publication');
   await width(320,'New editor');await width(390,'New editor');await width(1280,'New editor');
   await width(390,'Editor returned to mobile');
   const originalTheme=doc().documentElement.dataset.theme;
   for(const wsize of [320,390,1280]){doc().documentElement.dataset.theme='dark';await width(wsize,'Dark editor');}
   if(originalTheme)doc().documentElement.dataset.theme=originalTheme;else delete doc().documentElement.dataset.theme;
   await width(390,'Return from dark editor');

   const extras=doc().querySelector('.studio-author-actions .studio-extras');
   check(extras&&!extras.open&&visible(query('studio-save-draft'))&&visible(query('studio-preview'))&&!visible(query('studio-export')),'Only draft and preview actions shown; export is in a disclosure');
   extras.querySelector('summary').click();await sleep(80);
   check(extras.open&&visible(query('studio-export')),'Export revealed deliberately');
   query('studio-export').focus();query('studio-export').dispatchEvent(new (w().KeyboardEvent)('keydown',{key:'Escape',bubbles:true}));await sleep(60);
   check(!extras.open&&doc().activeElement===extras.querySelector('summary'),'Escape closes actions and restores focus');

   const startCalls=(await stats()).calls;
   if(visible(query('studio-publish'))&&!query('studio-publish').disabled)await click('studio-publish');
   await sleep(350);
   check((await stats()).calls.filter(c=>c.op==='publish').length===startCalls.filter(c=>c.op==='publish').length,'Incomplete course cannot send publish request');
   await set('course-title',title);await set('course-description',source);
   await setIf('course-audience','Начинающие преподаватели');
   await setIf('course-objectives','Вычислять ожидаемый результат\nПроверять решение по критериям');
   if(!visible(query('module-title')))await click('module-row');
   await set('module-title','Модуль A: Теория и задания');
   await setIf('module-goal','Восстановить порядок вычислений');
   check(!doc().querySelector('.studio-step-catalog').open&&!visible(query('add-step-theory')),'13 step-type controls are collapsed until requested');

   for(const [t,name,body] of filled.slice(0,7))await add(t,name,body);
   if(motionEnabled){
     checkMotion('.studio-selected-step','animation','Selected editor step entry');
     checkMotion('.studio-type','transition','Editor block palette feedback');
     checkMotion('.studio-module-row','transition','Editor tree state feedback');
     const activeTitle=await wait(()=>doc().activeElement?.getAttribute('data-testid')==='step-title'&&doc().activeElement,'selected title focus');
     check(!!activeTitle.labels?.length&&w().getComputedStyle(activeTitle).outlineStyle!=='none','Editor selection focuses the labeled title with visible outline');
   }
   await click('step-row','Два плюс два');await near('step-row','Два плюс два','duplicate-step');
   await set('step-title','Контрольный дубликат');
   await near('step-row','Контрольный дубликат','move-step-up');
   check(nodes('step-row').map(n=>n.textContent).join('|').includes('Контрольный дубликат'),'Duplicated step visible and movable');
   await click('add-module');if(!visible(query('module-title')))await click('module-row','Новый модуль');
   await set('module-title','Модуль B: Применение');await setIf('module-goal','Проверить готовый результат');
   for(const [t,name,body] of filled.slice(7))await add(t,name,body);
   const fields=[...(await need('studio-editor')).querySelectorAll('input:not([type=hidden]),textarea,select')].filter(visible);
   check(fields.length>10&&fields.every(f=>f.labels?.length||f.hasAttribute('aria-label')||f.hasAttribute('aria-labelledby')),'Dense assessment editor form controls have labels');
   await capture('studio-desktop',1280,1020,'light','.studio-selected-step');
   await width(320,'Populated multi-question editor');await width(390,'Populated multi-question editor');await width(1280,'Populated multi-question editor');await width(390,'Populated editor restored');
   await click('module-row','Модуль B');
   // Moving back and forth exercises both bounds and confirms the final structure.
   if(motionEnabled){
     await width(1280,'Motion studio desktop');
     doc().querySelector('.studio-outline-head').scrollIntoView({block:'nearest'});await sleep(200);
     const rows=[...doc().querySelectorAll('.studio-module-row')];
     const transfer=new (w().DataTransfer)();
     rows[0].querySelector('.studio-handle').dispatchEvent(new (w().DragEvent)('dragstart',{bubbles:true,dataTransfer:transfer}));
     rows[1].dispatchEvent(new (w().DragEvent)('dragover',{bubbles:true,cancelable:true,dataTransfer:transfer}));
     await wait(()=>rows[0].dataset.dragging==='true'&&rows[1].dataset.dropTarget==='true','drag indicators');
     check(true,'Dragging marks origin and valid drop target');
     rows[0].querySelector('.studio-handle').dispatchEvent(new (w().DragEvent)('dragend',{bubbles:true,dataTransfer:transfer}));
     await wait(()=>!rows[0].dataset.dragging&&!rows[1].dataset.dropTarget,'drag indicators cleared');
     check(true,'Drag cancel clears transient feedback');
   }
   await near('module-row','Модуль B','move-module-up');check(nodes('module-row')[0].textContent.includes('Модуль B'),'Move module changes visible order');
   if(motionEnabled){
     const n=treeAnimations().length;
     check(reducedMotion?n===0:n>0&&n<=12,'Structural reorder uses '+(reducedMotion?'no':'bounded visible-row')+' FLIP animations ('+n+')');
   }
   await near('module-row','Модуль B','move-module-down');check(nodes('module-row')[0].textContent.includes('Модуль A'),'Move module back restores visible order');
   if(motionEnabled)await width(390,'Motion studio mobile restored');
   await near('module-row','Модуль B','duplicate-module');
   check(nodes('module-row').length===3&&nodes('module-row').at(-1).textContent.includes('копия'),'Whole module duplicated via its own control');
   await near('module-row','Модуль B: Применение — копия','delete-module');
   check(nodes('module-row').length===2,'Removing the duplicate leaves both original modules intact');
   await click('module-row','Модуль B');
   await click('step-row','Источники');await set('resource-url','javascript:alert(1)');
   const priorInvalid=(await stats()).calls.filter(c=>c.op==='publish').length;
   if(visible(query('studio-publish'))&&!query('studio-publish').disabled)await click('studio-publish');
   await sleep(350);
   check((await stats()).calls.filter(c=>c.op==='publish').length===priorInvalid,'Unsafe link prevented publication');
   await set('resource-url','https://example.invalid/fixture-reference');
   await click('studio-save-draft');
   const saved=await waitAsync(async()=>courseByTitle(await stats(),title),'server draft');
   async function waitAsync(f,label,ms=16000){const end=Date.now()+ms;while(Date.now()<end){const r=await f();if(r)return r;await sleep(100)}throw Error('Timeout: '+label);}
   const id=saved.id;
   check(saved.status==='draft'&&saved.visibility==='private'&&!(await stats()).published.some(c=>c.id===id),'Saving draft never lists it in public API');
   check(saved.modules.map(m=>m.title).join('|')==='Модуль A: Теория и задания|Модуль B: Применение','Two authored modules and ordering preserved');
   check(allSteps(saved).length===14&&new Set(allSteps(saved).map(s=>s.type)).size===13,'13 content types plus duplicate persisted through real editor');
   check(new Set(allIds(saved)).size===allIds(saved).length,'Duplicate and original IDs distinct throughout course');
   check(saved.modules[0].steps[1].title==='Контрольный дубликат'&&saved.modules[0].steps[2].title==='Два плюс два','Step movement persisted in payload');
   check(allSteps(saved).find(s=>s.type==='code').starterCode==='console.log(12);'&&allSteps(saved).find(s=>s.type==='assessment').questions.map(q=>q.kind).join(',')==='single,multi,short','Code and assessment-specific fields retained');
   // Attach a generated text file only after the draft has been acknowledged by the mock server.
   if(!visible(query('resource-url'))){await click('module-row','Модуль B');await click('step-row','Источники');}
   const upload=await wait(()=>doc().querySelector('input[type=file][aria-label="Прикрепить файл"]'),'attachment enabled after save');
   const file=new (w().File)(['Памятка по проверке результата.'],'fixture-note.txt',{type:'text/plain'});
   const files=new (w().DataTransfer)();files.items.add(file);upload.files=files.files;upload.dispatchEvent(new (w().Event)('change',{bubbles:true}));
   await wait(()=>query('resource-url')?.value?.startsWith('/api/course-assets/'),'uploaded asset URL attached');
   await click('studio-save-draft');
   await waitAsync(async()=>allSteps(currentCourse(await stats(),id)).some(s=>s.title==='Источники'&&s.resourceUrl?.startsWith('/api/course-assets/')),'stored attachment reference');
   check((await stats()).assets.some(a=>a.courseId===id&&a.name==='fixture-note.txt'),'Generated test file attached to saved original course, not a live account');
   await reload();await showStudio();
   await click('studio-edit',title);await need('studio-editor');
   const titleField=await need('course-title');check(titleField.value===title||doc().querySelector('[data-testid=course-title] input')?.value===title,'Draft reopens after reload');
   await click('module-row','Модуль A');await click('step-row','Что проверяет тест');
   const before=snapshot(),puts=(await stats()).progressWrites;
   await click('studio-preview');await need('course-player-preview');
   await width(320,'Learner preview');await width(390,'Learner preview');await width(1280,'Learner preview');await width(390,'Learner preview after resize');
   const preview=await need('course-player-preview');
   const routePicker=preview.querySelector('.cp-route-picker select');
   check(routePicker?.options.length>10&&preview.querySelectorAll('.cp-route-step').length<=7&&routePicker.querySelectorAll('optgroup').length>=2,'Long course shows at most seven quick buttons and every lesson by module');
   const originalStep=routePicker.value,lastOption=routePicker.options[routePicker.options.length-1];
   routePicker.value=lastOption.value;routePicker.dispatchEvent(new (w().Event)('change',{bubbles:true}));await sleep(100);
   check(preview.querySelector('.cp-route-step[aria-current=step]')?.getAttribute('aria-label')?.includes(lastOption.textContent.split('. ').slice(1).join('. ')),'Select reaches a distant lesson by title');
   routePicker.value=originalStep;routePicker.dispatchEvent(new (w().Event)('change',{bubbles:true}));await sleep(100);
   check(routePicker.value===originalStep,'Learner can return to the original lesson');

   await capture('player-mobile-dark',390,900,'dark','.cp-workspace');
   const priorLesson=doc().querySelector('.cp-lesson-card');
   checkMotion('.cp-lesson-card','animation','Player initial step');
   await btn('Далее',preview);
   await wait(()=>txt().includes('Контрольный дубликат')||txt().includes('Два плюс два'),'Preview moved to next step');
   if(motionEnabled){
     check(doc().querySelector('.cp-lesson-card')!==priorLesson,'New player step mounts its own semantic transition');
     checkMotion('.cp-lesson-card','animation','Player step arrival');
     checkMotion('.cp-route-card .course-progress-fill','transition','Progress scale transition');
     const fill=doc().querySelector('.cp-route-card .course-progress-fill');
     check(fill.style.transform.startsWith('scaleX(')&&!fill.style.width,'Player progress changes transform rather than layout width');
     await btn('Ровно пять',preview);await btn('Проверить',preview);
     await wait(()=>doc().querySelector('.cp-answer-choice[data-answer-state=review]'),'Wrong answer review state');
     checkMotion('.cp-answer-choice[data-answer-state=review]','animation','Incorrect answer feedback');
   }
   await btn('Ровно четыре',preview);await btn('Проверить',preview);await wait(()=>txt().includes('Сравните ответ с ожидаемым результатом.'),'Preview quiz feedback');
   if(motionEnabled){await wait(()=>doc().querySelector('.cp-answer-choice[data-answer-state=correct]'),'Correct answer state');checkMotion('.cp-answer-choice[data-answer-state=correct]','animation','Correct answer confirmation');}
   await sleep(700);
   check(snapshot()===before&&(await stats()).progressWrites===puts,'Learner preview changes no XP, enrollment, step progress or resume state');
   await click('studio-exit-preview');await need('studio-editor');
   check(!query('course-player-preview'),'Preview returns to author studio');
   // A forced mock server failure must never masquerade as publication.
   await json('/__studio_control',{method:'POST',body:JSON.stringify({rejectPublish:true})});
   await set('studio-visibility','public');
   await click('studio-publish');await waitAsync(async()=> (await stats()).calls.some(c=>c.op==='publish'&&c.rejected),'forced publish rejection');
   check(!(await stats()).published.some(c=>c.id===id),'Failed publication leaves new course private');
   await json('/__studio_control',{method:'POST',body:JSON.stringify({rejectPublish:false})});
   await click('studio-publish');await waitAsync(async()=> (await stats()).published.find(c=>c.id===id),'successful published snapshot');
   check((await stats()).published.find(c=>c.id===id).title===title,'Public course appears only after successful publish ack');
   await need('studio-share');
   let copied='';
   Object.defineProperty(w().navigator,'clipboard',{configurable:true,value:{writeText:async value=>{copied=value;}}});
   w().prompt=(_label,value)=>{copied=value;return value;};
   await click('studio-share');
   await wait(()=>copied,'captured share URL without system clipboard');
   check(new URL(copied).hash==='#/custom_courses?course='+encodeURIComponent(id),'Share URL addresses the published course ID');

   if(!visible(query('studio-editor'))){if(!visible(query('studio-draft-list')))await showStudio();await click('studio-edit',title);}
   await set('course-title',secondTitle);await click('studio-save-draft');
   await waitAsync(async()=>courseByTitle(await stats(),secondTitle),'edited private version');
   let after=await stats();check(after.published.find(c=>c.id===id).title===title&&currentCourse(after,id).title===secondTitle,'Edited draft does not alter prior public snapshot');
   // Capture Blob from the actual export button; suppress real file download.
   let downloaded=null;
   const URLClass=w().URL,origCreate=URLClass.createObjectURL,origClick=w().HTMLAnchorElement.prototype.click;
   URLClass.createObjectURL=function(blob){if(blob instanceof w().Blob&&blob.type.includes('json'))downloaded=blob.text();return origCreate.call(this,blob)};
   w().HTMLAnchorElement.prototype.click=function(){if(this.download)return;return origClick.call(this)};
   await click('studio-export');const exported=JSON.parse(await wait(()=>downloaded,'export Blob'));
   URLClass.createObjectURL=origCreate;w().HTMLAnchorElement.prototype.click=origClick;
   const content=exported.course??exported;check(content.title===secondTitle&&allSteps(content).length===14,'Downloaded JSON contains current saved revision and all blocks');
   check(!allSteps(content).some(s=>s.resourceUrl?.startsWith('/api/course-assets/')||s.mediaUrl?.startsWith('/api/course-assets/')),'Export removes access-controlled private asset URLs');
   // Import through the same hidden native file input a human uses.
   if(visible(query('studio-back')))await click('studio-back');else if(!visible(query('studio-draft-list')))await showStudio();
   await need('studio-draft-list');
   async function importFile(value){
     const input=await wait(()=>query('studio-import'),'import input');
     const fileInput=input.matches('input[type=file]')?input:doc().querySelector('input[type=file][data-testid=studio-import]');
     if(!fileInput)throw Error('Import selector must identify its file input');
     const data=new (w().DataTransfer)();data.items.add(new (w().File)([value],'fixture.spriq-course.json',{type:'application/json'}));fileInput.files=data.files;fileInput.dispatchEvent(new (w().Event)('change',{bubbles:true}));await sleep(400);
   }
   const count=localDrafts().length, countWork=(await stats()).working.length;
   await importFile(JSON.stringify({title:'Invalid import',modules:[{title:'Bad',steps:['not a block']}]}));
   check(localDrafts().length===count&&(await stats()).working.length===countWork,'Malformed JSON shape is rejected rather than entering studio or catalog');
   await importFile(JSON.stringify(exported));
   const imported=await waitAsync(async()=>{
     const state=await stats();
     return [...localDrafts().map(d=>d.course),...state.working].find(c=>c.title===secondTitle&&c.id!==id);
   },'roundtrip import');
   check(imported.status==='draft'&&allSteps(imported).length===14&&!allIds(imported).some(x=>allIds(content).includes(x)),'Import creates independent private course/module/step/question identities');
   check(!(await stats()).published.some(c=>c.id===imported.id),'Imported work is not automatically public');
   await need('studio-editor');
   const privateTitle='Приватная тестовая копия';
   await set('course-title',privateTitle);
   await click('module-row','Модуль B');await click('step-row','Источники');await set('resource-url','https://example.invalid/replacement-resource');
   check((await need('studio-visibility')).value==='private','Imported course defaults to private, not public');
   await click('studio-publish');
   await waitAsync(async()=>{const c=currentCourse(await stats(),imported.id);return c?.status==='published'&&c.visibility==='private'&&c.title===privateTitle},'private publication');
   check(!(await stats()).published.some(c=>c.id===imported.id),'Successful private publication remains outside the public catalog');
   await reload();await showStudio();await click('studio-edit',privateTitle);await need('studio-editor');
   check((await need('studio-visibility')).value==='private','Reopening a private published course does not select public visibility');
   check(!query('studio-share'),'Private version has no public share action');
   await click('studio-back');await click('studio-new');await set('course-title','Непубличный тестовый черновик');await set('course-description','Этот черновик ещё не опубликован.');await click('studio-save-draft');
   const onlyDraft=await waitAsync(async()=>courseByTitle(await stats(),'Непубличный тестовый черновик'),'unpublished draft');
   check(!query('studio-share'),'Unpublished draft has no public share action');
   await json('/__studio_control',{method:'POST',body:JSON.stringify({rejectPublish:false,guestAuth:true})});
   await navigate(new URL(copied).hash);
   await wait(()=>txt().includes('Проверка начинается с заранее известного результата.'),'guest opens published deep link');
   check(txt().includes(title)&&!txt().includes(secondTitle),'Public deep link opens old published snapshot for guest, not edited draft');
   for(const [course,label] of [[imported,'Private published'],[onlyDraft,'Unpublished draft']]){
     await navigate('#/custom_courses?course='+encodeURIComponent(course.id));
     await wait(()=>txt().includes('По этой ссылке нет доступной опубликованной программы'),'guest cannot open '+label);
     check(!txt().includes(course.id===onlyDraft.id?'Непубличный тестовый черновик':privateTitle),label+' direct link does not disclose course content');
   }

   const old=JSON.parse(localStorage.getItem('spriq_custom_courses_v1')??'[]').find(c=>c.id===legacy.id);
   const migrated=localDrafts().find(d=>d.course.id===legacy.id)?.course;
   const preserved=old??migrated;
   check(preserved?.modules[0].steps[0].body===legacy.modules[0].steps[0].body,'Old authored course and its original contents survived migration');
   const stepProgress=localStorage.getItem('spriq_custom_steps_done_v1')??'';check(stepProgress.includes(legacy.modules[0].steps[0].id),'Old completion identity still preserved');
   check((await stats()).published.some(c=>c.id==='fixture_public_foreign'&&c.revision===4),'Another author’s published course unchanged');
   await fetch('/__studio_result',{method:'POST',body:JSON.stringify({ok:true,checks})});
 }catch(error){await fetch('/__studio_result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),screen:txt().slice(0,2600),controls:[...(doc()?.querySelectorAll('[data-testid]')??[])].filter(visible).map(x=>[x.getAttribute('data-testid'),x.tagName,x.textContent.slice(0,45)]).slice(0,75)})})}
}
const captureEnabled=process.env.SPRIQ_CAPTURE_DESIGN==='1';
const reducedMotion=process.env.SPRIQ_REDUCED_MOTION==='1';
const motionEnabled=process.env.SPRIQ_COURSE_MOTION==='1';
const html='<!doctype html><meta charset="utf-8"><title>SPRIQ studio acceptance</title><iframe style="width:390px;height:780px;border:0"></iframe><script type="module">('+testClient.toString()+')('+JSON.stringify(legacy)+','+JSON.stringify(user)+','+JSON.stringify(captureEnabled)+','+JSON.stringify(reducedMotion)+','+JSON.stringify(motionEnabled)+')</script>';
const body=async req=>{const data=[];for await(const chunk of req)data.push(chunk);return JSON.parse(Buffer.concat(data).toString('utf8')||'{}')};
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-studio-test-'));
let edge,server,timeout,debugSocket;
let msgId=0;const resolvers=new Map();
const captureNames=new Set(['catalog-desktop','studio-desktop','player-mobile-dark']);
async function cdp(){
 if(debugSocket)return debugSocket;
 const debugFile=path.join(dir,'DevToolsActivePort');let port;
 for(let i=0;i<100&&!port;i++){try{port=Number((await fs.readFile(debugFile,'utf8')).split(/\r?\n/)[0]);}catch{await new Promise(r=>setTimeout(r,50));}}
 assert.ok(port,'local DevTools port');
 const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();const target=targets.find(t=>t.type==='page'&&t.url.includes('/__studio'));assert.ok(target?.webSocketDebuggerUrl);
 debugSocket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{debugSocket.addEventListener('open',resolve,{once:true});debugSocket.addEventListener('error',reject,{once:true});});
 debugSocket.addEventListener('message',event=>{const message=JSON.parse(event.data),r=resolvers.get(message.id);if(r){resolvers.delete(message.id);if(message.error)r.reject(new Error(message.error.message));else r.resolve(message.result);}});
 return debugSocket;
}
async function cdpCall(method,params){const socket=await cdp(),id=++msgId;const result=new Promise((resolve,reject)=>{resolvers.set(id,{resolve,reject});setTimeout(()=>{if(resolvers.delete(id))reject(new Error('CDP timeout: '+method));},5000).unref();});socket.send(JSON.stringify({id,method,params}));return result;
}
async function captureImage({name,x,y,width,height}){
 assert.ok(captureNames.has(name)&&width<=1400&&height<=1100&&x>=0&&y>=0);
 const result=await cdpCall('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x,y,width,height,scale:1}});
 const out=path.join(root,'docs','design-previews');await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,name+'.png'),Buffer.from(result.data,'base64'));
}
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'studio-isolated-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
   const u=new URL(req.url,'http://fixture.invalid'),method=req.method??'GET';
   const send=(value,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(value));};
   if(u.pathname==='/__studio'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
   if(captureEnabled&&u.pathname==='/__studio_enter'&&method==='POST'){await cdpCall('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',text:'\r',unmodifiedText:'\r',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});await cdpCall('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});send({ok:true});return;}
   if(motionEnabled&&u.pathname==='/__studio_pointer'&&method==='POST'){const {x,y}=await body(req);if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>1440||y>1120){send({ok:false},400);return;}await cdpCall('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});send({ok:true});return;}
   if(motionEnabled&&u.pathname==='/__studio_motion_preference'&&method==='POST'){await cdpCall('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});send({ok:true});return;}
   if(captureEnabled&&u.pathname==='/__studio_capture'){try{await captureImage(await body(req));send({ok:true});}catch(e){console.error(e);send({error:String(e)},500);}return;}
   if(u.pathname==='/__studio_result'){const value=await body(req);send({ok:true});done(value);return;}
   if(u.pathname==='/__studio_stats'){send({working:[...working.values()],published:[...published.values()],calls,assets,progressWrites:progressWrites.length});return;}
   if(u.pathname==='/__studio_control'){const flags=await body(req);rejectPublish=Boolean(flags.rejectPublish);guestAuth=Boolean(flags.guestAuth);send({ok:true});return;}
   if(u.pathname==='/api/auth/me'){send(guestAuth?{authenticated:false}:{authenticated:true,user});return;}
   if(u.pathname==='/api/user/progress'){
     if(method==='GET'){send({userId:user.id,progress:{state:progress,updatedAt:progressRevision}});return;}
     const data=await body(req);if(data.userId!==user.id||data.expectedUpdatedAt!==progressRevision){send({},409);return;}
     progressWrites.push(data);progress=data.state;progressRevision='p'+(progressWrites.length+1);send({updatedAt:progressRevision});return;
   }
   if(u.pathname==='/api/course-assets'){
     if(method==='GET'){send({assets:assets.filter(a=>a.courseId===u.searchParams.get('course_id'))});return;}
     if(method==='POST'){
       const parts=[];for await(const chunk of req)parts.push(chunk);
       const raw=Buffer.concat(parts).toString('utf8');
       const cid=raw.match(/name="course_id"\r\n\r\n([^\r\n]+)/)?.[1];
       if(!working.has(cid)||!raw.includes('filename="fixture-note.txt"')||!raw.includes('Памятка по проверке результата.')){send({detail:'Fixture upload requires a saved owned draft and generated file'},422);return;}
       const aid='1ab23cd45e6f7890'.repeat(2);
       const asset={id:aid,courseId:cid,url:'/api/course-assets/'+aid,name:'fixture-note.txt',mimeType:'text/plain',size:Buffer.byteLength('Памятка по проверке результата.'),createdAt:'2026-12-31T12:00:00Z'};
       assets.push(asset);send(asset);return;
     }
   }
   if(u.pathname==='/api/courses/demand-map'){send({},503);return;}
   if(u.pathname==='/api/courses'){
     if(method==='GET'){let scope=u.searchParams.get('scope')??'public';if(guestAuth&&scope==='mine'){send({detail:'Unauthorized'},401);return;}send({courses:scope==='mine'?[...working.values()]:scope==='accessible'?[...published.values(),...working.values()]:[...published.values()]});return;}
     if(method==='POST'){
       const incoming=await body(req), old=working.get(incoming.id);calls.push({op:'save',id:incoming.id,title:incoming.title,expected:incoming.expectedRevision});
       if(published.has(incoming.id)&&published.get(incoming.id).authorUserId!==user.id){send({detail:'Forbidden'},403);return;}
       if(Number(incoming.expectedRevision??0)!==(old?.revision??0)){send({detail:{code:'revision_conflict',currentRevision:old?.revision??0}},409);return;}
       if(typeof incoming.title!=='string'||!Array.isArray(incoming.modules)){send({detail:'Invalid schema'},422);return;}
       const {expectedRevision:_expectedRevision,...content}=incoming;
       const next={...content,status:'draft',visibility:'private',author:user.username,authorUserId:user.id,revision:(old?.revision??0)+1,hasPublishedVersion:old?.hasPublishedVersion??published.has(incoming.id),publishedRevision:old?.publishedRevision??published.get(incoming.id)?.revision??null,publishedAt:old?.publishedAt??published.get(incoming.id)?.publishedAt??null,publishedVisibility:old?.publishedVisibility??published.get(incoming.id)?.visibility??null,isServerBacked:true,createdAt:old?.createdAt??'2026-12-31T12:00:00Z',ratingAvg:null,ratingCount:0,commentsCount:0};
       working.set(next.id,next);send({course:next});return;
     }
   }
   const match=/^\/api\/courses\/([^/]+)(?:\/([^/]+))?$/.exec(u.pathname);
   if(match){
     const id=decodeURIComponent(match[1]),op=match[2],course=working.get(id);
     if(op==='comments'){send({comments:[]});return;}
     if(op==='history'){send({versions:[]});return;}
     if(!op&&method==='GET'){const c=course??published.get(id);send(c?{course:c}:{detail:'Absent'},c?200:404);return;}
     if(op==='publish'&&method==='POST'){
       const data=await body(req);calls.push({op:'publish',id,expected:data.expectedRevision,rejected:rejectPublish});
       if(rejectPublish){send({detail:'Simulated publishing outage'},503);return;}
       if(!course||course.revision!==data.expectedRevision){send({detail:{code:'revision_conflict',currentRevision:course?.revision??0}},409);return;}
       if(!course.title.trim()||!course.description.trim()||!course.modules.length||course.modules.some(m=>!m.steps.length||m.steps.some(s=>!s.title.trim()||!s.body.trim()))){send({detail:'Incomplete course'},422);return;}
       const next={...course,status:'published',visibility:data.visibility,revision:course.revision+1,hasPublishedVersion:true,publishedVisibility:data.visibility,publishedRevision:course.revision+1,publishedAt:'2026-12-31T12:00:00Z'};
       working.set(id,next);if(next.visibility==='public')published.set(id,structuredClone(next));else published.delete(id);send({course:next});return;
     }
   }
   if(u.pathname.startsWith('/api/')){send({detail:'Fixture: API deliberately unavailable'},503);return;}
   next();
 });}}]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions',...(reducedMotion?['--force-prefers-reduced-motion']:[]),...((captureEnabled||motionEnabled)?['--remote-debugging-port=0','--window-size=1440,1120']:[]),'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__studio'],{windowsHide:true,stdio:'ignore'});
 edge.on('error',e=>done({ok:false,error:String(e)}));
 timeout=setTimeout(()=>done({ok:false,error:'Browser timeout',calls}),160000);
 const outcome=await result;console.log(JSON.stringify({...outcome,checkCount:outcome.checks?.length??0,reducedMotion},null,2));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timeout);if(debugSocket)debugSocket.close();if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const p=await fs.realpath(dir),t=await fs.realpath(tmpdir());if(path.dirname(p)===t&&path.basename(p).startsWith('spriq-studio-test-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}