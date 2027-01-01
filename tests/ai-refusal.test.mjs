import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readAiRefusal,isAiRefusalError,throwIfAiRefusal} from '../src/services/aiRefusal.ts';
import {readConversationStream,requestConversationTurn} from '../src/services/conversationApi.ts';
import {selectTutorExcerpt} from '../src/services/lessonTutor.ts';
import {requestCodeMentor,requestGoalAdvice} from '../src/services/studyCoachApi.ts';
import {generateDefenseQuestions} from '../src/services/api.ts';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {generateNoteFromText,generateNoteFromMediaFile}=await import('../src/services/notesAiService.ts');
const {checkExtendedAnswer}=await import('../src/services/egeApi.ts');
const refused=reason=>Response.json({detail:{code:'ai_refused',reason,message:'MODEL_OUTPUT_MUST_NOT_BE_ECHOED'}},{status:422});
const isReason=reason=>e=>isAiRefusalError(e)&&e.reason===reason&&!e.message.includes('MODEL_OUTPUT');
const notes={title:'Урок',subject:'Биология',rawText:'Источник для проверки.',customPrompt:'',style:'concise',sourceKind:'text'};
const signal=new AbortController().signal;
test('exact machine code distinguishes refusals, validation and model outages; copy never echoes untrusted text',async()=>{
  for(const reason of ['unsafe','unclear','off_topic'])await assert.rejects(throwIfAiRefusal(refused(reason)),isReason(reason));
  await assert.doesNotReject(throwIfAiRefusal(Response.json({detail:[{type:'missing'}]},{status:422})));
  await assert.doesNotReject(throwIfAiRefusal(Response.json({detail:'unavailable'},{status:503})));
  assert.equal(readAiRefusal({code:'ai_refused',reason:'unrecognised'}).reason,'other');
  assert.match(readAiRefusal({code:'ai_refused',reason:'unsafe',support:'self_harm',message:'Do not echo'}).message,/человека рядом/);
  assert.equal(readAiRefusal({code:'general_error',reason:'unsafe'}),null);
});
test('refusal is terminal before both text and media note fallback, even when a readable local file is available',async t=>{
  t.mock.method(globalThis,'fetch',async()=>refused('unsafe'));
  await assert.rejects(generateNoteFromText(notes),isReason('unsafe'));
  await assert.rejects(generateNoteFromMediaFile({...notes,sourceKind:'document',file:new File(['Readable source for offline formatting.'],'lesson.txt'),transcript:'Readable transcript'}),isReason('unsafe'));
});
test('guided coach, selected goal, contextual lesson, exam and oral defense neither grade nor return templates after refusal',async t=>{
  const calls=[];t.mock.method(globalThis,'fetch',async(url,init)=>{calls.push([url,JSON.parse(init.body)]);return refused('off_topic');});
  // browser timer API only; no project or account state.
  const orig=globalThis.window;globalThis.window={setTimeout,clearTimeout};
  try{
    await assert.rejects(requestCodeMentor({lang:'python',topicTitle:'Тема',taskPrompt:'Границы функции',userCode:'',question:'Вопрос'},signal),isReason('off_topic'));
    await assert.rejects(requestGoalAdvice({lang:'python',currentTitle:'Учёба',spec:{problem:'проекты',targetUsers:'',interfaceType:'',dataStorage:'',architecture:'',constraints:''},userMessage:'Есть вопрос'},signal),isReason('off_topic'));
    await assert.rejects(selectTutorExcerpt('Урок','Вопрос','Ответ',['Первый пример'],signal),isReason('off_topic'));
    await assert.rejects(checkExtendedAnswer({id:'fixture'},'Пробный ответ',''),isReason('off_topic'));
    await assert.rejects(generateDefenseQuestions('Тема','Достаточный материал для тренировки.','custom','Цель подготовки',signal),isReason('off_topic'));
    assert.equal(calls.find(([p])=>p==='/api/defense/generate')[1].customPrompt,'Цель подготовки');
  }finally{if(orig===undefined)delete globalThis.window;else globalThis.window=orig;}
});
test('conversation refuses HTTP and SSE decisions; unchecked text never reaches live preview or TTS',async t=>{
  t.mock.method(globalThis,'fetch',async()=>refused('unclear'));
  await assert.rejects(requestConversationTurn({locale:'en-US',level:'A1',scenario:'daily',profile:'fast',rate:1,messages:[{role:'user',content:'Fixture'}]}),isReason('unclear'));
  const frame=(event,data)=>'event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n';
  const record=val=>new Response(val).body;const shown=[];const opts={locale:'en-US',profile:'fast',onDelta:chunk=>shown.push(chunk)};
  const unchecked=frame('delta',{text:'Unreviewed fixture'});
  await assert.rejects(readConversationStream(record(unchecked+frame('error',{code:'ai_refused',reason:'unsafe',message:'test'})+frame('end',{ok:false})),opts),isReason('unsafe'));
  await assert.rejects(readConversationStream(record(unchecked+frame('done',{locale:'en-US',profile:'fast',text:'Unreviewed fixture'})+frame('end',{ok:true})),opts),/не подтвердил проверку/);
  assert.deepEqual(shown,[]);
  const approved='Привет!';
  await readConversationStream(record(frame('delta',{text:approved})+frame('done',{reviewed:true,locale:'en-US',profile:'fast',text:approved})+frame('end',{ok:true})),opts);
  assert.deepEqual(shown,[approved]);
});
test('honest non-AI offline study stays available without executing unchecked custom instructions',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('offline');});
  const local=await generateNoteFromText(notes);assert.equal(local.engine,'local-rules');
  await assert.rejects(generateNoteFromText({...notes,customPrompt:'Свободная инструкция'}),/не подтвердил/);
  await assert.rejects(generateDefenseQuestions('Тест','Пример материала по теме защиты.','custom','Свой запрос'),/не подтвердил/);
});
