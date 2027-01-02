import test from 'node:test';
import assert from 'node:assert/strict';
import {getLanguageExamFormat,languageExamLocale} from '../src/data/languageExamFormat.ts';
import {archive} from '../src/services/adaptiveExam.ts';
import {closeWrittenPhase,completeExamRun,newPhasedRun,newRun,openOralPhase,readRun} from '../src/components/exams/examAttempt.ts';

test('official written and oral durations differ for Chinese; OGE Chinese is not provided',()=>{
  const zh=getLanguageExamFormat('ege','chinese');
  assert.deepEqual([zh.writtenTasks,zh.oralTasks,zh.writtenMinutes,zh.oralMinutes,zh.writtenMax,zh.oralMax],[29,3,180,14,60,20]);
  assert.equal(getLanguageExamFormat('oge','chinese'),undefined);
  for(const key of ['english','german','french','spanish']) {
    const e=getLanguageExamFormat('ege',key),o=getLanguageExamFormat('oge',key);
    assert.deepEqual([e.writtenTasks,e.oralTasks,e.writtenMinutes,e.oralMinutes,e.writtenMax,e.oralMax],[38,4,190,17,62,20]);
    assert.deepEqual([o.writtenTasks,o.oralTasks,o.writtenMinutes,o.oralMinutes,o.writtenMax,o.oralMax],[35,3,120,15,53,15]);
  }
  assert.equal(languageExamLocale('chinese'),'zh-CN');
  assert.equal(languageExamLocale('constructor'),undefined);
});

test('written expiry locks into waiting phase with no deadline until oral start; old combined runs remain unchanged',()=>{
  const now=1000;
  let r=newPhasedRun(now,190);
  r={...r,answers:{1:'123456'},cursor:8};
  assert.equal(r.deadline,11401000);
  assert.equal(completeExamRun(r,now+1),r);
  const closed=closeWrittenPhase(r,r.deadline+991827,39);
  assert.deepEqual(closed.languagePhase,{stage:'awaiting-oral',writtenEndedAt:r.deadline,writtenExpired:true});
  assert.equal(closed.deadline,null);
  assert.equal(closed.cursor,39);
  assert.deepEqual(closed.answers,{1:'123456'});
  assert.equal(closed.ended,null);
  assert.deepEqual(readRun(JSON.stringify(closed)),closed);
  assert.equal(closeWrittenPhase(closed,r.deadline+1,39),closed);
  assert.equal(completeExamRun(closed,r.deadline+1),closed);
  const start=r.deadline+8_000_000;
  const oral=openOralPhase(closed,start,17);
  assert.equal(oral.deadline,start+17*60000);
  assert.equal(oral.languagePhase.stage,'oral');
  assert.equal(oral.ended,null);
  const finished=completeExamRun(oral,oral.deadline+1);
  assert.equal(finished.ended,oral.deadline);
  assert.equal(finished.expired,true);
  assert.deepEqual(readRun(JSON.stringify(finished)),finished);
  const legacy=newRun(now,207);
  assert.deepEqual(readRun(JSON.stringify(legacy)),legacy);
  assert.equal(completeExamRun(legacy,legacy.deadline+1).expired,true);
});
test('early written completion and illegal phase transitions never manufacture an exam result',()=>{
  const r=newPhasedRun(1000,120),closed=closeWrittenPhase(r,2000,36);
  assert.equal(closed.languagePhase.writtenExpired,false);
  assert.equal(closed.languagePhase.writtenEndedAt,2000);
  assert.equal(openOralPhase(closed,1999,15),closed);
  assert.equal(openOralPhase(r,3000,15),r);
  assert.equal(readRun(JSON.stringify({...closed,deadline:500})),null);
  assert.equal(readRun(JSON.stringify({...r,languagePhase:{...r.languagePhase,stage:'nonsense'}})),null);
  assert.equal(readRun(JSON.stringify({...r,expired:true})),null);
  const speaking=openOralPhase(closed,3000,15);
  assert.equal(readRun(JSON.stringify({...speaking,ended:speaking.deadline+1})),null);
  assert.equal(readRun(JSON.stringify({...speaking,ended:speaking.deadline-1,expired:true})),null);
  assert.equal(readRun(JSON.stringify({...closed,ended:3000})),null);
});

 test('invalid phased work cannot create a final immutable history row',()=>{
  let value=null;const store={getItem(){return value},setItem(_,raw){value=raw}};
  const variant={id:'ege_german_mock2027_v1',exam:'ege',subjectId:'german',number:1,maxPrimary:3};
  const tasks=[{id:'a',taskNumber:1,part:1,topic:'Example',correctAnswer:'1',maxPoints:1},{id:'b',taskNumber:2,part:2,topic:'Speaking',correctAnswer:null,maxPoints:2}];
  const written={...newPhasedRun(1000,190),answers:{1:'1'}},waiting=closeWrittenPhase(written,2000,2),oral=openOralPhase(waiting,3000,17),done=completeExamRun(oral,4000);
  for(const bad of [{...waiting,ended:3000},{...done,cursor:3},{...done,cursor:1},{...done,answers:{3:'not part of paper'}},{...done,ended:done.deadline+1}])assert.equal(archive('guest',variant,tasks,bad,store),false);
  assert.equal(value,null);assert.equal(archive('guest',variant,tasks,done,store),true);
 });
