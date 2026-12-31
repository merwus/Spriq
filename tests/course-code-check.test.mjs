import test from 'node:test';
import assert from 'node:assert/strict';
import { enforceCourseStdout } from '../src/services/courseCodeCheck.ts';

const runtime=(stdout,extra={})=>({ok:true,stdout,stderr:'',exitCode:0,durationMs:2,engine:'fixture runtime',passedTest:true,...extra});
test('explicit blank stdout rejects printed output for JS TS Python',()=>{
  for(const lang of ['javascript','typescript','python']){
    const failed=enforceCourseStdout(lang,'',runtime('unexpected'));
    assert.equal(failed.passedTest,false,lang);
    assert.ok(failed.testNote.includes('Ожидался пустой вывод'));
    assert.equal(enforceCourseStdout(lang,' ',runtime('')).passedTest,true);
  }
});
test('no requirement, nonempty expected or SQL retain existing grading; offline never passes',()=>{
  const noisy=runtime('hi');
  assert.equal(enforceCourseStdout('javascript',undefined,noisy),noisy);
  assert.equal(enforceCourseStdout('javascript','hi',noisy),noisy);
  assert.equal(enforceCourseStdout('sql','',noisy),noisy);
  const offline=runtime('',{passedTest:undefined});
  assert.equal(enforceCourseStdout('python','',offline).passedTest,undefined);
  assert.equal(enforceCourseStdout('javascript','',runtime('',{ok:false,exitCode:1,passedTest:false})).passedTest,false);
});
