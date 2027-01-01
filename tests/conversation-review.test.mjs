import test from 'node:test';
import assert from 'node:assert/strict';
import {TALK_CARDS} from '../src/data/conversationCards.ts';
import {reviewExamples,phraseKey,phraseQueue,checkPhrase,savePhrase,answerMatches,DAY} from '../src/services/conversationReview.ts';
import {selectTutorExcerpt,tutorExcerpts,localExcerpt} from '../src/services/lessonTutor.ts';
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),dump:()=>[...m]};}
test('quotes only matched learner language and the exact confirmed sentence; no fuzzy grades',()=>{
  const results=reviewExamples('en-GB',['Hello. I am agree with you!','I would like a coffee.','My name is Alex.','What does "I have 13 years" mean?', 'She go to school.']);
  assert.equal(results.length,3);assert.equal(results[0].quote,'I am agree with you');assert.equal(results[0].better,'I agree with you');
  assert.equal(results[1].better,'She goes to school');assert.equal(results[2].card.error,false);
  assert.deepEqual(reviewExamples('en-US',['Could you translate “I am agree”?','I agree.','No such example.']),[]);
  assert.equal(reviewExamples('de-DE',['I am agree!']).length,0);
});
test('authored, context-specific word checks exist in each language and return exact sourced correction',()=>{
  for(const [lang,origin,expected] of [['fr','Je suis 22 ans','J’ai 22 ans'],['es','Me gusta las películas','Me gustan las películas'],['de','Ich habe 20 Jahre','Ich bin 20 Jahre alt'],['zh','我是十八岁','我十八岁'],['en','I have 1 years old','I am 1 year old']]){
    assert.equal(reviewExamples(lang,[origin])[0]?.better,expected);
  }
  for(const card of TALK_CARDS){assert.equal(card.practice.length,3);assert.equal(new Set(card.practice.map(p=>p[0])).size,3);
    for(const [prompt,keys] of card.practice){assert.ok(prompt.includes('___'));assert.equal(answerMatches(keys.split('|')[0],keys),true);assert.equal(answerMatches(' ',keys),false);}}
});
test('opt-in deduplicated metadata contains no quotes, recordings or names; isolates accounts, schedules and retry',()=>{
  const m=memory(),now=50000;
  const r=savePhrase('account:2','en:intro',m,now);
  assert.deepEqual(savePhrase('account:2','en:intro',m,now+1),r);
  assert.equal(phraseQueue('account:1','en',m).length,0);assert.equal(phraseQueue('guest','en',m).length,0);
  assert.deepEqual(Object.keys(r).sort(),['attempts','cardId','dueAt','lastAt','round','v']);
  const a=checkPhrase('account:2',r,'name',m,now);assert.equal(a.correct,true);assert.equal(a.dueAt,now+DAY);
  assert.throws(()=>checkPhrase('account:2',r,'name',m,now));
  const next=()=>phraseQueue('account:2','en',m)[0];assert.equal(next().round,1);
  checkPhrase('account:2',next(),'is',m,now+1);assert.equal(next().round,1);
  checkPhrase('account:2',next(),'is',m,now+DAY);assert.equal(next().round,2);assert.equal(next().dueAt,now+4*DAY);
  const c=checkPhrase('account:2',next(),'bad',m,now+4*DAY);assert.equal(c.key,'name');assert.equal(c.correct,false);
  assert.throws(()=>savePhrase('account:2','made-up',m));m.setItem(phraseKey('account:2','en:intro'),'{');
  assert.throws(()=>savePhrase('account:2','en:intro',m)); // do not replace damaged records
});
test('tutor only accepts an index into authored excerpts, falls back offline/malformed with no fabricated output',async()=>{
  const original=globalThis.fetch,parts=tutorExcerpts(['Проверьте размер. Посмотрите направление.','Проверьте размер.']);
  assert.equal(parts.length,2);assert.equal(localExcerpt(parts,'направление'),1);
  const run=()=>selectTutorExcerpt('Граф','Найдите путь','направление',parts,new AbortController().signal);
  try{
    globalThis.fetch=async()=>Response.json({engine:'local-ai',index:0,text:'invented grade'});
    assert.deepEqual(await run(),{engine:'local-ai',index:0});
    for(const result of [{engine:'local-ai',index:22},{engine:'external',index:1},{engine:'local-ai',index:-1}]){
      globalThis.fetch=async()=>Response.json(result);assert.deepEqual(await run(),{engine:'course',index:1});}
    globalThis.fetch=async()=>{throw Error('offline')};assert.deepEqual(await run(),{engine:'course',index:1});
  }finally{globalThis.fetch=original;}
});
