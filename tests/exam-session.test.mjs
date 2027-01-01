import test from 'node:test';
import assert from 'node:assert/strict';
import {answerMatches,examKey,nextVariation,newRun,readRun,saveRun,scoreAnswer,summarizeRun} from '../src/components/exams/examAttempt.ts';
test('exam drafts isolate identity, variant and practice/checking mode',()=>{
 const keys=['guest','account:1','account:2'].flatMap(s=>['ege','oge'].flatMap(e=>['mock:v1','mock:v2','practice:v1','nav','topics'].map(slot=>examKey(s,e,slot))));assert.equal(new Set(keys).size,keys.length);
});
test('absolute time and drafts survive reload, invalid schemas not treated as fresh answers',()=>{
 const a=newRun(100000,90);a.answers[5]='two';a.cursor=5;assert.equal(a.deadline,5500000);assert.deepEqual(readRun(JSON.stringify(a)),a);
 for(const bad of [{...a,v:7},{...a,answers:{1:99}},{...a,answers:{1:'x'.repeat(30001)}},{...a,answers:{constructor:'bad'}},{...a,deadline:100},{...a,cursor:0}])assert.equal(readRun(JSON.stringify(bad)),null);
});
test('optimistic write does not clobber another tab and failed storage is explicit',()=>{
 let val=null;const mem={getItem:()=>val,setItem:(_,s)=>val=s};
 const a=newRun(1000,null),first=saveRun(mem,'doc',null,a);assert.equal(first.state,'saved');
 assert.equal(saveRun(mem,'doc',null,{...a,cursor:2}).state,'conflict');assert.equal(readRun(val).cursor,1);
 const update=saveRun(mem,'doc',val,{...a,cursor:3});assert.equal(update.state,'saved');assert.equal(readRun(val).cursor,3);
 assert.equal(saveRun({getItem:()=>val,setItem(){throw Error('quota')}},'doc',val,a).state,'unavailable');
});
test('known, missing, manual, and not fully assessed responses are distinct',()=>{
 const q=(n,ans,points=1,more={})=>({taskNumber:n,correctAnswer:ans,maxPoints:points,...more});
 const tasks=[q(1,'12'),q(2,null,4),q(3,'01',3),q(4,'да'),q(5,'1,5'),q(6,'январь',1,{answerAliases:['января']})];
 const inputs={1:'12',2:'Ответ ученика',3:'10',5:'1.50',6:'ЯНВАРЯ'};
 const s=summarizeRun(tasks,inputs);assert.equal(s.answered,5);assert.equal(s.points,3);assert.equal(s.auto,7);assert.equal(s.manual,1);assert.equal(s.pending,7);assert.equal(s.skipped,1);
 assert.equal(answerMatches('1','01'),false);assert.equal(answerMatches('123456789012345679','123456789012345678'),false);
});
test('case-sensitive output and genotypes are not ordinary case-insensitive Russian answers',()=>{
 const t={taskNumber:1,correctAnswer:'Aa',maxPoints:1};assert.equal(scoreAnswer(t,'aa').points,0);assert.equal(scoreAnswer({...t,correctAnswer:'AA'},'aa').points,0);assert.equal(scoreAnswer({...t,correctAnswer:'Атлас',caseSensitive:true},'атлас').points,0);assert.equal(scoreAnswer({...t,correctAnswer:'Атлас'},'атлас').points,1);
});
test('two-integer scoring accepts a swapped correct pair for one point, not reordered digits',()=>{
 const t={taskNumber:26,correctAnswer:'102 305',maxPoints:2,scoring:'pair'};
 for(const [a,n] of [['102 305',2],['305 102',1],['102 0',1],['0 305',1],['0 0',0],['0 305 1',0],['102305',0]])assert.equal(scoreAnswer(t,a).points,n,a);
});
test('position-based partial credit counts mismatches from maximum, not matching digits',()=>{
 const t={taskNumber:1,correctAnswer:'1234567',scoring:'positional',maxPoints:3};
 for(const [input,points] of [['1 2 3 4 5 6 7',3],['123456',2],['1234555',1],['1230000',0],['12345670',0],['12345.7',0]])assert.equal(scoreAnswer(t,input).points,points,input);
});

test('number drill keeps unfinished drafts eligible, skips checked variations and cycles when all checked',()=>{
 assert.equal(nextVariation(1,[false,true,false,true]),3);
 assert.equal(nextVariation(4,[true,false,true,true]),2);
 assert.equal(nextVariation(1,[false,true,true]),2);
 assert.equal(nextVariation(3,[true,true,true]),1);
 assert.equal(nextVariation(1,[false]),1);
});
