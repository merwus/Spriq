import test from 'node:test';
import assert from 'node:assert/strict';
import {saveLastLearningSpot,getLastLearningSpot,loadExamNav,EXAM_NAV_KEY} from '../src/services/resumeTracker.ts';
function fixture(t){
  const values=new Map();
  const old=globalThis.window;
  globalThis.window={localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}};
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old;});
  return values;
}
test('exact course, step and private visibility never cross learner identities',t=>{
  fixture(t);
  const target={route:'custom_courses',course:{id:'local_example',stepId:'second',private:true},label:'Мой курс',subtitle:'Шаг 2'};
  saveLastLearningSpot(target,'account:11');
  assert.deepEqual(getLastLearningSpot('account:11').course,target.course);
  assert.equal(getLastLearningSpot('guest'),null);assert.equal(getLastLearningSpot('account:12'),null);
});
test('unscoped legacy user course titles are not disclosed to a different guest or account',t=>{
  const values=fixture(t);
  values.set('spriq_last_learning_spot_v1',JSON.stringify({route:'custom_courses',label:'Private',subtitle:'Secret',updatedAt:'2026-01-01'}));
  assert.equal(getLastLearningSpot(),null);assert.equal(getLastLearningSpot('account:1'),null);
});
test('corrupt local bookmarks and invalid exam modes do not break rendering',t=>{
  const values=fixture(t);
  for(const payload of ['{', 'null', '[]',JSON.stringify({route:'learning',learningSection:'invalid',label:'a',subtitle:'b',updatedAt:'x'}),JSON.stringify({route:'custom_courses',label:{},subtitle:'b',updatedAt:'x'})]){
    values.set('spriq_last_learning_spot_v2_guest',payload);assert.equal(getLastLearningSpot(),null);
  }
  values.set(EXAM_NAV_KEY,JSON.stringify({ege:{exam:'ege',mode:'invalid',selectedNumber:1}}));
  assert.equal(loadExamNav('ege'),null);
});
test('static English practice bookmarks keep the lesson ID',t=>{
  fixture(t); saveLastLearningSpot({route:'learning',learningSection:'languages',language:{id:'en',lessonId:'a0-test'},label:'Английский язык',subtitle:'Знакомство'});
  assert.deepEqual(getLastLearningSpot().language,{id:'en',lessonId:'a0-test'});
});
