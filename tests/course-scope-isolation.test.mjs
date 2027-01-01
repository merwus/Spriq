import test from 'node:test';
import assert from 'node:assert/strict';
import {getEnrolledCourseIds,toggleEnrollCourse,getFavoriteCourseIds,toggleFavoriteCourse,
  courseCompletionKey,isBuiltInCourseId,STARTER_CUSTOM_COURSES} from '../src/data/customCoursesCatalog.ts';
import {buildFullBackup,clearAllSpriqStorage,restoreFullBackup} from '../src/services/backup.ts';
class Store{
  m=new Map();get length(){return this.m.size;}key(i){return [...this.m.keys()][i]??null;}
  setItem(k,v){this.m.set(k,String(v));}getItem(k){return this.m.get(k)??null;}removeItem(k){this.m.delete(k);}
}
function fixture(t){const old=globalThis.window,localStorage=new Store();globalThis.window={localStorage};
  t.after(()=>old?globalThis.window=old:delete globalThis.window);return localStorage;
}
test('new learners are not enrolled automatically and favorites/enrollment cannot cross accounts or guest',t=>{
  const local=fixture(t);
  assert.deepEqual(getEnrolledCourseIds('account:7'),[]);
  assert.deepEqual(getEnrolledCourseIds('guest'),[]);
  toggleEnrollCourse('qa-guest','guest');toggleFavoriteCourse('favorite-guest','guest');
  toggleEnrollCourse('qa-7','account:7');toggleFavoriteCourse('favorite-7','account:7');
  toggleEnrollCourse('qa-8','account:8');toggleFavoriteCourse('favorite-8','account:8');
  assert.deepEqual(getEnrolledCourseIds('account:7'),['qa-7']);
  assert.deepEqual(getFavoriteCourseIds('account:7'),['favorite-7']);
  assert.deepEqual(getEnrolledCourseIds('account:8'),['qa-8']);
  assert.deepEqual(getFavoriteCourseIds('guest'),['favorite-guest']);
  const keys=Object.keys(buildFullBackup(7).entries);
  assert.deepEqual(keys,['spriq_custom_enrolled_v2:account%3A7','spriq_custom_favorites_v2:account%3A7']);
  assert.throws(()=>restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{'spriq_custom_favorites_v1':'["cannot-import"]','spriq_custom_favorites_v2:account%3A8':'["cannot-import"]'}}),7), /Нет подходящих записей/);
  assert.equal(clearAllSpriqStorage(7),2);
  assert.deepEqual(getFavoriteCourseIds('account:8'),['favorite-8']);
  assert.deepEqual(getEnrolledCourseIds('guest'),['qa-guest']);
});
test('authored completion is scoped by program and publication; private draft and builtin evidence stay separate',()=>{
  const a={id:'a',isUserCreated:true,publishedRevision:2}, b={...a,id:'b'};
  assert.notEqual(courseCompletionKey(a,'same'),courseCompletionKey(b,'same'));
  assert.notEqual(courseCompletionKey(a,'same'),courseCompletionKey({...a,publishedRevision:3},'same'));
  assert.notEqual(courseCompletionKey(a,'same'),courseCompletionKey(a,'same',true));
  assert.notEqual(courseCompletionKey(a,'same'),'same');
  const builtin=STARTER_CUSTOM_COURSES[0],step=builtin.modules[0].steps[0];
  assert.equal(courseCompletionKey(builtin,step.id),step.id);
  assert.ok(STARTER_CUSTOM_COURSES.every(c=>isBuiltInCourseId(c.id)));
});
test('legacy mixed-author list and other account state never enter an account backup/reset',t=>{
  const store=fixture(t);
  const keys={
    spriq_custom_courses_v1:'[{"private":"unscoped old course archive"}]',
    spriq_spriki_learning_v1:'{}',
    'spriq_spriki_section_v2:account%3A7':'qa',
    'spriq_spriki_section_v2:account%3A8':'private',
    spriq_chess_state_v1:'guest-board',
    'spriq_chess_state_v1:account%3A7':'own-board',
    'spriq_chess_state_v1:account%3A8':'private-board',
  };
  Object.entries(keys).forEach(([k,v])=>store.setItem(k,v));
  assert.deepEqual(Object.keys(buildFullBackup(7).entries),['spriq_spriki_section_v2:account%3A7']);
  assert.deepEqual(Object.keys(buildFullBackup().entries),['spriq_spriki_learning_v1']);
  assert.equal(clearAllSpriqStorage(7),2);
  for(const k of ['spriq_custom_courses_v1','spriq_spriki_learning_v1','spriq_chess_state_v1','spriq_spriki_section_v2:account%3A8','spriq_chess_state_v1:account%3A8'])assert.notEqual(store.getItem(k),null,k);
});