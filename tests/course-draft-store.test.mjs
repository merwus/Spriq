import test from 'node:test';
import assert from 'node:assert/strict';
import { asPrivateDraft,listLocalDrafts,readLocalDraft,writeLocalDraft,removeLocalDraft,LocalDraftConflict } from '../src/services/courseDraftStore.ts';
import { courseLink,linkedCourseId } from '../src/services/courseLinks.ts';
class MemoryStorage {
  map=new Map();
  get length(){return this.map.size;}
  key(i){return [...this.map.keys()][i]??null;}
  setItem(k,v){this.map.set(k,String(v));}
  getItem(k){return this.map.get(k)??null;}
  removeItem(k){this.map.delete(k);}
}
function sample(id='course_A',title='Исходная'){
  return {id,title,author:'fixture',description:'Исходный материал',category:'Другое',level:'Базовый',accent:'#0891b2',learnersCount:0,updatedAt:'2026',isUserCreated:true,status:'published',visibility:'public',revision:4,modules:[{id:'m1',title:'Модуль',steps:[{id:'step_1',title:'Лекция',type:'theory',body:'Материал'}]}]};
}

test('draft journal scopes author accounts and guest and never records public visibility',()=>{
  const storage=new MemoryStorage();const base=sample();
  const a=writeLocalDraft('1',base,4,0,storage);
  const b=writeLocalDraft('2',{...base,title:'Другое'},0,0,storage);
  const g=writeLocalDraft('guest',{...base,title:'Гость'},0,0,storage);
  assert.equal(base.visibility,'public');
  assert.equal(a.course.visibility,'private');assert.equal(a.course.status,'draft');
  assert.equal(readLocalDraft('1',base.id,storage).course.title,base.title);
  assert.equal(listLocalDrafts('2',storage)[0].course.title,b.course.title);
  assert.equal(listLocalDrafts('guest',storage)[0].course.title,g.course.title);
  assert.equal(a.course.modules[0].steps[0].id,'step_1');
});
test('local editing cannot overwrite or delete another tab’s newer revision',()=>{
  const storage=new MemoryStorage();const first=writeLocalDraft('1',sample(),4,0,storage);
  const second=writeLocalDraft('1',{...first.course,title:'Новая'},4,first.localRevision,storage);
  assert.throws(()=>writeLocalDraft('1',first.course,4,first.localRevision,storage),LocalDraftConflict);
  assert.throws(()=>removeLocalDraft('1',first.course.id,first.localRevision,storage),LocalDraftConflict);
  assert.equal(readLocalDraft('1',first.course.id,storage).course.title,'Новая');
  removeLocalDraft('1',first.course.id,second.localRevision,storage);
  assert.equal(readLocalDraft('1',first.course.id,storage),null);
});
test('another course and corrupted legacy record are not silently replaced',()=>{
  const storage=new MemoryStorage();
  writeLocalDraft('guest',sample('course_A'),0,0,storage);
  writeLocalDraft('guest',sample('course_B'),0,0,storage);
  assert.equal(listLocalDrafts('guest',storage).length,2);
  storage.setItem('spriq_course_draft_v2_guest_bad','{legacy broken');
  assert.throws(()=>writeLocalDraft('guest',sample('bad'),0,0,storage));
  assert.equal(storage.getItem('spriq_course_draft_v2_guest_bad'),'{legacy broken');
  const draft=asPrivateDraft(sample());
  assert.equal(draft.status,'draft');
});
test('shared links use known public course IDs and never carry query tokens',()=>{
  const url=courseLink('https://example.test/learn?token=secret#/profile','course_123');
  assert.equal(url,'https://example.test/learn#/custom_courses?course=course_123');
  assert.equal(linkedCourseId(new URL(url).hash),'course_123');
  assert.equal(linkedCourseId('#/profile?course=course_123'),null);
  assert.equal(linkedCourseId('#/custom_courses?course=bad%2Fvalue'),null);
  assert.throws(()=>courseLink('https://example.test/','bad/value'));
});
