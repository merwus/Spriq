import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONVERSATION_LIMITS,parseConversationStatus,getConversationStatus,warmupConversation,
  requestConversationTurn,readConversationStream,trimConversationHistory,resolveConversationLocale,resolveConversationLevel,
} from '../src/services/conversationApi.ts';
import {VoiceTurnDetector,extractConversationSentences} from '../src/services/voiceConversationSession.ts';

const status=()=>({available:true,engine:'llama.cpp',profiles:{quality:{available:true,model:'Qwen quality',loaded:true},fast:{available:false,model:'Qwen fast',loaded:false,reason:'not installed'}},
  supportedLocales:['en-US','en-GB','de-DE','fr-FR','es-ES','zh-CN'],scenarios:['daily','cafe','travel'],levels:['A0','A1','A2','B1','B2','C1','C2'],limits:{...CONVERSATION_LIMITS}});
const frame=(event,data)=>`event: ${event}\r\ndata: ${JSON.stringify(data)}\r\n\r\n`;
const complete=(text,profile='quality',locale='zh-CN')=>frame('delta',{reviewed:true,text})+frame('done',{reviewed:true,text,locale,profile})+frame('end',{ok:true});
function fragmented(text,size=3){
  const bytes=new TextEncoder().encode(text);let offset=0;
  return new ReadableStream({pull(controller){if(offset===bytes.length)controller.close();else{controller.enqueue(bytes.slice(offset,offset+size));offset=Math.min(bytes.length,offset+size);}}});
}
const read=(text,options={})=>readConversationStream(fragmented(text),{locale:'zh-CN',profile:'quality',...options});

test('status is strict, unknown engine unavailable; locale and level resolve without invented status',()=>{
  const parsed=parseConversationStatus(status());
  assert.equal(parsed.profiles.quality.ready,true);
  assert.equal(parsed.profiles.fast.available,false);
  assert.equal(parsed.profiles.fast.reason,'not installed');
  assert.equal(resolveConversationLocale('de-AT',parsed.supportedLocales),'de-DE');
  assert.equal(resolveConversationLocale('en-GB',parsed.supportedLocales),'en-GB');
  assert.equal(resolveConversationLocale('ja-JP',parsed.supportedLocales),null);
  assert.equal(resolveConversationLevel('A0',parsed.levels),'A0');
  assert.equal(resolveConversationLevel('HSK 3',parsed.levels),'B1');
  assert.throws(()=>parseConversationStatus({...status(),engine:'fake'}),/состояние модели/);
  assert.throws(()=>parseConversationStatus({...status(),limits:{}}),/лимиты/);
  assert.throws(()=>parseConversationStatus({...status(),supportedLocales:[]}),/параметры/);
  assert.equal(parseConversationStatus({...status(),available:false}).available,false);
});
test('UTF-8 byte splitting, CRLF and keepalive stream actual delta before terminal reply',async()=>{
  const deltas=[];
  const raw=': ping\r\n\r\n'+frame('delta',{reviewed:true,text:'你好！'})+frame('delta',{reviewed:true,text:'喝茶吗？'})+frame('done',{reviewed:true,text:'你好！喝茶吗？',locale:'zh-CN',profile:'quality'})+frame('end',{ok:true});
  const result=await read(raw,{onDelta:x=>deltas.push(x)});
  assert.deepEqual(deltas,['你好！','喝茶吗？']);
  assert.deepEqual(result,{text:'你好！喝茶吗？',locale:'zh-CN',profile:'quality'});
});
test('terminal errors and malformed/truncated/duplicate/mismatched events never create a reply',async()=>{
  await assert.rejects(read(frame('delta',{reviewed:true,text:'你好'})),/подтверждения/);
  await assert.rejects(read(frame('delta',{reviewed:true,text:'你好'})+frame('done',{reviewed:true,text:'别的',locale:'zh-CN',profile:'quality'})+frame('end',{ok:true})),/не соответствует/);
  await assert.rejects(read(complete('你好','fast')),/не соответствует/);
  await assert.rejects(read(complete('你好','quality','en-US')),/не соответствует/);
  await assert.rejects(read(frame('end',{ok:true})),/не подтвердила/);
  await assert.rejects(read(frame('error',{code:'busy',message:'Модель занята'})+frame('end',{ok:false})),e=>e.code==='busy');
  await assert.rejects(read(complete('x'.repeat(701))),/превысила лимит/);
  await assert.rejects(read(frame('done',{reviewed:true,text:'a',locale:'zh-CN',profile:'quality'})+frame('end',{ok:true})),/не соответствует/);
  await assert.rejects(readConversationStream(fragmented(complete('你好')+frame('delta',{reviewed:true,text:'extra'}),10000),{locale:'zh-CN',profile:'quality'}),/последовательность/);
});
test('abort closes blocked reader, does not deliver late delta',async()=>{
  let cancelled=false;
  const controller=new AbortController();
  const stream=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(frame('delta',{reviewed:true,text:'你好'})));},cancel(){cancelled=true;}});
  const deltas=[];
  const promise=readConversationStream(stream,{locale:'zh-CN',profile:'quality',signal:controller.signal,onDelta:delta=>{deltas.push(delta);controller.abort();}});
  await assert.rejects(promise,e=>e.name==='AbortError');
  assert.deepEqual(deltas,['你好']);assert.equal(cancelled,true);
});
test('history trim keeps newest complete pairs plus final user and never truncates content',()=>{
  const messages=[{role:'assistant',content:'opening'}];
  for(let i=0;i<10;i++)messages.push({role:'user',content:'user'+i+'x'.repeat(350)},{role:'assistant',content:'model'+i+'y'.repeat(620)});
  messages.push({role:'user',content:'current'});
  const trimmed=trimConversationHistory(messages);
  assert.equal(trimmed.at(-1).content,'current');assert.ok(trimmed.length<=13);
  assert.equal(trimmed[0].role,'user');
  assert.ok(trimmed.reduce((sum,m)=>sum+Array.from(m.content).length,0)<=3500);
  assert.ok(trimmed.some(m=>m.role==='assistant'&&m.content.length>500));
  assert.deepEqual(trimConversationHistory([]),[]);
  assert.throws(()=>trimConversationHistory([{role:'user',content:'x'.repeat(501)}]),/длину/);
  assert.throws(()=>trimConversationHistory([{role:'assistant',content:'a'}]),/Последнее/);
  assert.throws(()=>trimConversationHistory([{role:'user',content:'a'},{role:'user',content:'b'}]),/порядок/);
});
test('real transport validates content type and sends exact API contract; no response fallback',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,request)=>{
    calls.push({url,request});
    if(String(url).endsWith('/status')||String(url).endsWith('/warmup'))return Response.json(status());
    if(String(url).endsWith('/turn'))return new Response(fragmented(complete('你好')), {headers:{'Content-Type':'text/event-stream; charset=utf-8'}});
    throw Error('unexpected path');
  });
  assert.equal((await getConversationStatus()).profiles.quality.available,true);
  await warmupConversation('quality');
  const reply=await requestConversationTurn({locale:'zh-CN',profile:'quality',scenario:'daily',level:'A0',rate:9,messages:[]});
  assert.equal(reply.text,'你好');
  assert.deepEqual(JSON.parse(calls.at(-1).request.body),{locale:'zh-CN',profile:'quality',scenario:'daily',level:'A0',rate:1.3,messages:[]});
  assert.equal(calls.at(-1).request.credentials,'same-origin');
  t.mock.method(globalThis,'fetch',async()=>new Response('<html>proxy</html>',{headers:{'Content-Type':'text/html'}}));
  await assert.rejects(requestConversationTurn({locale:'zh-CN',profile:'quality',scenario:'daily',level:'A0',rate:1,messages:[]}),/не вернул поток/);
});
test('streamed VAD does not send silence; ends after speech plus 0.8 seconds and never on loud continuous input',()=>{
  const detector=new VoiceTurnDetector();
  for(let i=0;i<40;i++)assert.equal(detector.feed(.003,i*.05),false);
  for(let i=40;i<60;i++)assert.equal(detector.feed(.06,i*.05),false);
  assert.equal(detector.feed(.002,3.7),false);
  assert.equal(detector.feed(.002,3.8),true);
  const silence=new VoiceTurnDetector();for(let i=0;i<300;i++)assert.equal(silence.feed(.002,i*.05),false);
});
test('sentence splitting handles streaming tails, decimal and Chinese punctuation',()=>{
  assert.deepEqual(extractConversationSentences('Hello. Next'),{sentences:['Hello.'],tail:' Next'});
  assert.deepEqual(extractConversationSentences('Price 3.14 is fine. '),{sentences:['Price 3.14 is fine.'],tail:' '});
  assert.deepEqual(extractConversationSentences('你好！今'),{sentences:['你好！'],tail:'今'});
  assert.deepEqual(extractConversationSentences(' unfinished',true),{sentences:['unfinished'],tail:''});
});

test('cold shared verification retries only its status GET; abort releases the wait',async t=>{
  let count=0;
  t.mock.method(globalThis,'fetch',async(url,request)=>{
    assert.match(url,/\/status$/);assert.equal(request.method,'GET');count++;
    return count===1?Response.json({detail:{code:'ai_verifying',message:'Проверяем модель'}},{status:503}):Response.json(status());
  });
  assert.equal((await getConversationStatus()).available,true);assert.equal(count,2);
  count=0;const controller=new AbortController();const pending=getConversationStatus(controller.signal);
  const timer=setTimeout(()=>controller.abort(),25);
  try{await assert.rejects(pending,e=>e?.name==='AbortError');assert.equal(count,1);}
  finally{clearTimeout(timer);}
});
