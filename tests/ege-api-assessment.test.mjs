import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {evaluateExtendedOffline}=await import('../src/services/egeApi.ts');
const {LOCAL_EGE_TASKS}=await import('../src/data/egeCatalog.ts');
const math=LOCAL_EGE_TASKS.find(t=>t.criteriaKey==='math_part2'&&t.numericAnswer);
const essay=LOCAL_EGE_TASKS.find(t=>t.criteriaKey==='russian_essay_27');
test('verbose or formula-like incorrect solution never receives invented intermediate points',()=>{
  assert.ok(math);
  const solution='Формула sin cos = 123. Следовательно, ответ неверен. '.repeat(30);
  const response=evaluateExtendedOffline(math,solution,'WRONG');
  assert.equal(response.totalScore,0);assert.equal(response.requiresReview,true);assert.equal(response.estimated,true);
  assert.ok(response.criteria.filter(c=>c.code!=='К3').every(c=>c.assessment==='manual'&&c.score===0));
  assert.ok(response.criteria.some(c=>c.code==='К3'&&c.assessment==='exact'&&c.score===0));
});
test('correct numeric key gets only its exact criterion; full proof still manual',()=>{
  const response=evaluateExtendedOffline(math,'Я получил число.',math.numericAnswer);
  assert.equal(response.numericMatch,true);assert.equal(response.totalScore,1);assert.equal(response.assessedMaxScore,1);assert.equal(response.requiresReview,true);
  assert.ok(response.maxScore>response.assessedMaxScore);
});
test('long keyword-stuffed essay gets no unsupported factual, grammar or content points',()=>{
  assert.ok(essay);
  const response=evaluateExtendedOffline(essay,'Позиция автора. Во-первых. Во-вторых. Я согласен. '.repeat(40),'');
  assert.equal(response.requiresReview,true);assert.equal(response.totalScore,0);assert.equal(response.assessedMaxScore,0);
  assert.ok(response.criteria.every(c=>c.assessment==='manual'));
});
test('short essay threshold is labeled structural training rule, not official grade',()=>{
  const response=evaluateExtendedOffline(essay,'Коротко.','');
  assert.equal(response.totalScore,0);assert.ok(response.criteria.every(c=>c.assessment==='rule'));assert.equal(response.estimated,true);
  assert.match(response.summary,/не является экзаменационной оценкой/);
});
