import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COACH_CODE_MAX,COACH_TASK_MAX,COACH_QUESTION_MAX,goalAdviceSpec,normalizeCoachReply,
  requestCodeMentor,requestGoalAdvice,
} from '../src/services/studyCoachApi.ts';

const fields={problem:'Каталог книг',targetUsers:'Для себя',interfaceType:'CLI',dataStorage:'JSON',architecture:'Сервис отдельно',constraints:'Без сети'};
const signal=()=>new AbortController().signal;

test('only an actual known local model engine and nonempty response are displayed as generated',()=>{
  assert.deepEqual(normalizeCoachReply({engine:'local-ai',model:'qa-model',reply:'Проверьте пустой ввод.'},'local-curriculum'),
    {status:'generated',engine:'local-ai',model:'qa-model',reply:'Проверьте пустой ввод.',reason:null});
  const old=normalizeCoachReply({engine:'llama.cpp',reply:'В каком модуле хранится состояние?'},'local-architect');
  assert.equal(old.status,'generated');
  assert.equal(old.model,null);
  for(const body of [{engine:'local-curriculum',reply:'fabricated AI text'},{engine:'other',reply:'fake'},{engine:'local-ai',reply:'  '},null]){
    const result=normalizeCoachReply(body,'local-curriculum');
    assert.equal(result.status,'unavailable');
    assert.equal(result.reply,'');
  }
});
test('goal request includes exactly six visible passport fields, not source/history/derived data',async()=>{
  const original=globalThis.fetch;
  let call;
  globalThis.fetch=async(url,options)=>{call={url,body:JSON.parse(options.body),options};return new Response(JSON.stringify({reply:'Какой поиск нужен каталогу?',engine:'local-ai',model:'qa-model'}));};
  try{
    const spec={...fields,fileBlueprints:[{code:'private file'}],messages:['private conversation'],codeGuidelines:'not requested'};
    assert.deepEqual(goalAdviceSpec(spec),fields);
    const answer=await requestGoalAdvice({lang:'python',currentTitle:'Книги',spec,userMessage:'Что уточнить?',history:'ignored'},signal());
    assert.equal(answer.status,'generated');
    assert.equal(call.url,'/api/code/pet-chat');
    assert.deepEqual(call.body,{lang:'python',currentTitle:'Книги',spec:fields,userMessage:'Что уточнить?'});
    assert.equal(call.options.credentials,'same-origin');
    assert.ok(call.options.signal instanceof AbortSignal);
  }finally{globalThis.fetch=original;}
});
test('mentor request sends only chosen source excerpt and actual task, never reference/metadata',async()=>{
  const original=globalThis.fetch;
  const calls=[];
  globalThis.fetch=async(url,options)=>{calls.push(JSON.parse(options.body));return new Response(JSON.stringify({reply:'Подумайте об обработке ошибок.',engine:'local-ai',model:'local'}));};
  try{
    const base={lang:'typescript',topicTitle:'Валидация',taskPrompt:'Разберите ввод.',userCode:'',question:'Как проверить пустую строку?'};
    assert.equal((await requestCodeMentor({...base,reference:'SECRET REFERENCE',projectId:'SECRET ID'},signal())).status,'generated');
    assert.deepEqual(calls[0],base);
    const fragment='const value = String(input);';
    assert.equal((await requestCodeMentor({...base,userCode:fragment},signal())).status,'generated');
    assert.equal(calls[1].userCode,fragment);
    assert.equal((await requestCodeMentor({...base,userCode:'x'.repeat(COACH_CODE_MAX+1)},signal())).status,'unavailable');
    assert.equal((await requestCodeMentor({...base,taskPrompt:'x'.repeat(COACH_TASK_MAX+1)},signal())).status,'unavailable');
    assert.equal((await requestCodeMentor({...base,question:'x'.repeat(COACH_QUESTION_MAX+1)},signal())).status,'unavailable');
    assert.equal(calls.length,2,'over-limit data was not sent or silently truncated');
  }finally{globalThis.fetch=original;}
});
test('HTTP error, unavailable fallback, malformed response and cancellation do not masquerade as advice',async()=>{
  const original=globalThis.fetch;
  const body={lang:'python',topicTitle:'Циклы',taskPrompt:'Посчитайте сумму.',userCode:''};
  try{
    globalThis.fetch=async()=>new Response(JSON.stringify({detail:{message:'Локальная модель занята'}}),{status:503});
    const failed=await requestCodeMentor(body,signal());
    assert.equal(failed.status,'unavailable');assert.equal(failed.reason,'Локальная модель занята');
    globalThis.fetch=async()=>new Response(JSON.stringify({engine:'local-curriculum',reply:'not AI',reason:'Модель отсутствует'}));
    assert.deepEqual(await requestCodeMentor(body,signal()),{status:'unavailable',engine:'local-curriculum',model:null,reply:'',reason:'Модель отсутствует'});
    globalThis.fetch=async()=>new Response('<html>proxy</html>');
    assert.equal((await requestCodeMentor(body,signal())).status,'unavailable');
    globalThis.fetch=async(_url,options)=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true}));
    const abort=new AbortController(),pending=requestCodeMentor(body,abort.signal);
    abort.abort(new DOMException('Cancel QA','AbortError'));
    await assert.rejects(pending,{name:'AbortError'});
  }finally{globalThis.fetch=original;}
});
