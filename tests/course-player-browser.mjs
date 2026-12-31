// Real browser/component test in a disposable origin and profile; no real user data.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture=path.join(root,'__course_player_fixture.js').replaceAll('\\','/');
const a='/api/course-assets/'+'1234567890abcdef'.repeat(2);
const b='/api/course-assets/'+'abcdef1234567890'.repeat(2);
const questions=[
  {id:'q1',kind:'single',prompt:'Сколько будет 2+3?',options:['4','5','6'],correctIndices:[1],explanation:'Два плюс три равно пяти.'},
  {id:'q2',kind:'multi',prompt:'Отметьте чётные числа.',options:['2','3','4'],correctIndices:[0,2],explanation:'Чётные числа делятся на два.'},
  {id:'q3',kind:'short',prompt:'Назовите столицу Франции.',options:[],correctIndices:[],acceptedAnswers:['Париж'],explanation:'Столица Франции — Париж.'}
];
const steps={
  image:{id:'img',type:'media',title:'Изображение',body:'Изучите материал',mediaKind:'image',mediaAlt:'Учебный пример',mediaUrl:a,transcript:'Текстовое описание изображения'},
  audio:{id:'aud',type:'media',title:'Аудио',body:'Прослушайте подготовленный отрывок',mediaKind:'audio',mediaUrl:b,transcript:'Расшифровка аудио'},
  video:{id:'vid',type:'media',title:'Видео',body:'Просмотрите работу',mediaKind:'video',mediaUrl:b,transcript:'Расшифровка видео'},
  unsafe:{id:'bad',type:'resource',title:'Недопустимый ресурс',body:'Некорректная ссылка',resourceUrl:'javascript:alert(1)'},
  resource:{id:'resource',type:'resource',title:'Документ',body:'Проверьте материал',resourceLabel:'Учебный документ',resourceUrl:a},
  assignment:{id:'assignment',type:'assignment',title:'Практическая работа',body:'Объясните ход решения.',sampleAnswer:'Образец: найдите исходные данные.',rubric:['Записаны исходные данные','Объяснён выбор решения']},
  badAssessment:{id:'badq',type:'assessment',title:'Неверный тест',body:'Вариант с отсутствующим ключом',questions:[{...questions[0],correctIndices:[]}]},
  assessment:{id:'assessment',type:'assessment',title:'Проверка',body:'Ответьте на все вопросы.',questions,passPercent:70}
};
const fixtureJs=`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {RichCourseStep} from './src/components/course-player/RichCourseStep.tsx';
import {assignmentDraftKey,assessmentDraftKey} from './src/services/coursePlayer.ts';
import './src/index.css';
const root=createRoot(document.getElementById('root'));const steps=${JSON.stringify(steps)};
window.calls=[];window.previewCalls=[];
window.keys={assignmentDraftKey,assessmentDraftKey};
window.mount=(name,preview=false,scope='account:7',completed=false)=>flushSync(()=>root.render(React.createElement(RichCourseStep,{courseId:'testcourse',learnerScope:scope,step:steps[name],preview,completed,onComplete:()=>window.calls.push(name),onPreviewComplete:()=>window.previewCalls.push(name)})));
window.changeAssessmentKey=()=>{steps.assessment.questions[0].correctIndices=[2];window.mount('assessment',true,'account:7');};
window.mount('unsafe');
`;
const outer=`<!doctype html><meta charset="utf-8"><iframe id="site" src="/__course_test_iframe" style="border:0;width:320px;height:780px"></iframe><script type=module>
const frame=document.getElementById('site'),w=()=>frame.contentWindow,d=()=>frame.contentDocument,sleep=ms=>new Promise(r=>setTimeout(r,ms));
let checks=[];
async function wait(f,label){const end=Date.now()+14000;while(Date.now()<end){let v;try{v=f()}catch{}if(v)return v;await sleep(40)}throw Error('Timeout: '+label);}
function check(c,label){if(!c)throw Error(label);checks.push(label)}
const text=()=>d().body.innerText;
const button=s=>[...d().querySelectorAll('button')].find(x=>x.textContent.trim()===s);
const click=async s=>{const el=await wait(()=>button(s),s);check(!el.disabled,'enabled '+s);el.click();await sleep(60);};
const width=label=>check(d().documentElement.scrollWidth<=d().documentElement.clientWidth+1,label+' mobile at 320px');
async function mount(name,preview=false,scope='account:7',completed=false){w().mount(name,preview,scope,completed);await sleep(65);width(name);}
async function enter(el,value){
 const ctor=el.tagName==='TEXTAREA'?w().HTMLTextAreaElement:w().HTMLInputElement;
 Object.getOwnPropertyDescriptor(ctor.prototype,'value').set.call(el,value);
 el.dispatchEvent(new (w().Event)('input',{bubbles:true}));await sleep(60);
}
async function choices(i,indices){const set=d().querySelectorAll('fieldset')[i];for(const n of indices){set.querySelectorAll('input')[n].click();await sleep(50);}}
try{
 await wait(()=>typeof w().mount==='function','fixture init');
 check(!d().querySelector('a')&&text().includes('небезопасна'),'invalid URL blocked');
 await mount('image');
 check(!d().querySelector('img')&&button('Отметить материал изученным').disabled,'remote media not requested before user action');
 const before=(await(await fetch('/__course_stats')).json()).requests;
 await click('Показать изображение');
 await wait(()=>d().querySelector('img')?.complete&&d().querySelector('img')?.naturalWidth>0,'asset image loaded');
 check(d().querySelector('img').alt==='Учебный пример','image alternative text');
 check((await(await fetch('/__course_stats')).json()).requests===before+1,'only explicit media request');
 check(w().calls.length===0,'media load not counted as complete');
 await click('Отметить материал изученным');
 check(w().calls.join(',')==='image','explicit media complete');
 await mount('audio');
 check(!d().querySelector('audio'),'audio not prefetched');
 await click('Загрузить аудио');
 check(d().querySelector('audio').controls&&d().querySelector('audio').preload==='none','native audio controls without prefetch');
 check(button('Отметить материал изученным').disabled,'audio loading alone not credited');
 d().querySelector('details').open=true;await sleep(120);
 await wait(()=>!button('Отметить материал изученным').disabled,'transcript fallback');
 await mount('video');
 await click('Загрузить видео');
 check(d().querySelector('video').controls&&d().querySelector('video').playsInline,'native inline video controls');
 await mount('resource');
 const anchor=d().querySelector('a');
 check(anchor.target==='_blank'&&anchor.rel.includes('noreferrer')&&anchor.getAttribute('href').startsWith('/api/course-assets/'),'resource uses verified target and no referrer');
 check(button('Отметить ресурс изученным').disabled,'resource not credited on render');
 anchor.addEventListener('click',e=>e.preventDefault(),{once:true});anchor.click();await sleep(80);
 check(w().calls.length===1,'opening resource alone not credited');
 await click('Отметить ресурс изученным');
 check(w().calls.join(',')==='image,resource','resource completed explicitly');
 const key=w().keys.assignmentDraftKey('testcourse','assignment','account:7'), other=w().keys.assignmentDraftKey('testcourse','assignment','account:9');
 localStorage.setItem(other,'Другой ученик');
 await mount('assignment');
 check(button('Завершить самостоятельную работу').disabled&&button('Свериться с образцом после попытки').disabled,'sample hidden and completion blocked until attempt');
 await enter(d().querySelector('textarea'),'Самостоятельное решение');
 check(localStorage.getItem(key)==='Самостоятельное решение','assignment draft saved');
 await mount('resource');await mount('assignment');
 check(d().querySelector('textarea').value==='Самостоятельное решение','assignment draft restores after navigation');
 await click('Свериться с образцом после попытки');
 check(text().includes('Образец: найдите исходные данные.'),'model appears only after attempt and action');
 await choices(0,[0,1]);
 await enter(d().querySelector('textarea'),'Исправленное решение');
 check(button('Завершить самостоятельную работу').disabled,'editing resets self-evaluation');
 await choices(0,[0,1]);await click('Завершить самостоятельную работу');
 check(w().calls.join(',')==='image,resource,assignment','manual assignment credit');
 await mount('assignment',false,'account:9');
 check(d().querySelector('textarea').value==='Другой ученик','separate account assignment draft');
 await mount('assignment',true,'account:7');
 check(d().querySelector('textarea').value==='','preview ignores real assignment draft');
 await enter(d().querySelector('textarea'),'Пробный ответ');await choices(0,[0,1]);await click('Завершить самостоятельную работу');
 check(w().calls.length===3&&localStorage.getItem(key)==='Исправленное решение','preview never credits or modifies assignment draft');
 check(w().previewCalls.join(',')==='assignment','only transient preview completion is notified');
 await mount('badAssessment');
 check(text().includes('пока не настроена')&&!button('Проверить ответы'),'invalid question set blocked');
 await mount('assessment');
 check(!text().includes('Два плюс три равно пяти.')&&!text().includes('Ожидаемый ответ')&&button('Проверить ответы').disabled,'assessment solution hidden before submission');
 await choices(0,[1]);await choices(1,[0]);await enter(d().querySelector('input[type=text],input.cp-input'),'ПАРИЖ');
 const akey=w().keys.assessmentDraftKey('testcourse','assessment','account:7');
 check(JSON.parse(localStorage.getItem(akey)).answers.q3==='ПАРИЖ','assessment draft persists');
 await mount('resource');await mount('assessment');
 check(d().querySelector('input.cp-input').value==='ПАРИЖ'&&d().querySelectorAll('fieldset')[0].querySelectorAll('input')[1].checked,'assessment draft restores');
 await click('Проверить ответы');
 check(text().includes('Проходной порог пока не достигнут')&&text().includes('2 из 3')&&w().calls.length===3,'below threshold not credited');
 check(text().includes('Ожидаемый ответ')&&text().includes('Столица Франции — Париж.'),'post-submission review shows solutions');
 await click('Новая попытка');
 check(!text().includes('Ожидаемый ответ')&&localStorage.getItem(akey)===null,'retake clears previous attempt and review');
 await choices(0,[1]);await choices(1,[0,2]);await enter(d().querySelector('input.cp-input'),' париж ');
 await click('Проверить ответы');
 check(text().includes('Проходной порог достигнут')&&w().calls.join(',')==='image,resource,assignment,assessment','passing grade credits once');
 const saved=localStorage.getItem(akey);
 await mount('assessment',true,'account:7');
 check(button('Проверить ответы').disabled&&d().querySelector('input.cp-input').value==='','preview ignores assessment draft');
 await choices(0,[1]);await choices(1,[0,2]);await enter(d().querySelector('input.cp-input'),'Париж');await click('Проверить ответы');
 check(text().includes('Пробный результат')&&w().calls.length===4&&localStorage.getItem(akey)===saved,'preview does not save score or responses');
 check(w().previewCalls.join(',')==='assignment,assessment','both preview types report temporary completion');
 d().documentElement.dataset.theme='dark';
 check(getComputedStyle(d().querySelector('.cp-choice')).backgroundColor!==getComputedStyle(d().querySelector('.cp-model')).backgroundColor,'dark theme maintains choice/model distinction');
 check([...d().querySelectorAll('fieldset')].every(e=>!!e.querySelector('legend')),'native accessible question groups');
 await mount('assessment',true,'account:7');
 check(d().querySelectorAll('input[type=radio]')[0].name===d().querySelectorAll('input[type=radio]')[1].name,'native keyboard radio group');
 w().changeAssessmentKey();await sleep(100);
 check(button('Проверить ответы').disabled&&!text().includes('Ожидаемый ответ'),'changed answer key resets live preview without rendering prior feedback');
 width('assessment review');
 await fetch('/__course_result',{method:'POST',body:JSON.stringify({ok:true,checks:checks.length})});
}catch(e){await fetch('/__course_result',{method:'POST',body:JSON.stringify({ok:false,checks:checks.length,last:checks.at(-1),error:String(e),text:text()?.slice(0,600)})});}
</script>`;
let resolve,server,edge,timer,requests=0;
const result=new Promise(r=>resolve=r);
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-course-player-'));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
try{
 server=await createServer({root,cacheDir:path.join(dir,'vite'),logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{
   name:'rich-course-fixture',resolveId(id){if(id==='/__course_player_fixture.js')return fixture;},load(id){if(id===fixture)return fixtureJs;},configureServer(v){v.middlewares.use(async(req,res,next)=>{
     if(req.url==='/__course_test'){res.setHeader('content-type','text/html; charset=utf-8');res.end(outer);return;}
     if(req.url==='/__course_test_iframe'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><div id="root" style="padding:8px"></div><script type=module src="/__course_player_fixture.js"></script>');return;}
     if(req.url===a){requests++;res.setHeader('content-type','image/png');res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRVoAAAAASUVORK5CYII=','base64'));return;}
     if(req.url===b){requests++;res.statusCode=404;res.end();return;}
     if(req.url==='/__course_stats'){res.end(JSON.stringify({requests}));return;}
     if(req.url==='/__course_result'){let raw='';for await(const chunk of req)raw+=chunk;res.end('ok');resolve(JSON.parse(raw));return;}next();
   });}
 }]});
 await server.listen(0);
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+dir,'http://127.0.0.1:'+server.httpServer.address().port+'/__course_test'],{windowsHide:true,stdio:'ignore'});edge.on('error',e=>resolve({ok:false,error:String(e)}));
 timer=setTimeout(()=>resolve({ok:false,error:'Browser timeout'}),90000);
 const outcome=await result;console.log(JSON.stringify(outcome));assert.equal(outcome.ok,true);
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();if(server)await server.close();
 const target=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(target)===base&&path.basename(target).startsWith('spriq-course-player-'))await fs.rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
