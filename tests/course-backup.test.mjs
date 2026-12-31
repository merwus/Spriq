import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFullBackup, restoreFullBackup, clearAllSpriqStorage } from '../src/services/backup.ts';
class MemoryStorage {
  items=new Map();
  get length(){return this.items.size;}
  key(i){return [...this.items.keys()][i]??null;}
  setItem(k,v){this.items.set(k,String(v));}
  getItem(k){return this.items.get(k)??null;}
  removeItem(k){this.items.delete(k);}
}
function fixture(t) {
  const prior=globalThis.window;
  const localStorage=new MemoryStorage();
  globalThis.window={localStorage};
  t.after(()=>prior===undefined?delete globalThis.window:globalThis.window=prior);
  const a='spriq_course_draft_v2_7_alpha', b='spriq_course_draft_v2_8_beta', g='spriq_course_draft_v2_guest_gamma';
  const assignment='spriq_course_assignment_draft_v1:'+JSON.stringify(['account:7','alpha','step1']);
  const other='spriq_course_assignment_draft_v1:'+JSON.stringify(['account:8','beta','step2']);
  const asses='spriq_course_assessment_draft_v1:'+JSON.stringify(['account:7','alpha','step3']);
  const guest='spriq_course_assessment_draft_v1:'+JSON.stringify(['guest','gamma','step4']);
  const draft=id=>JSON.stringify({course:{id,title:'Demo',modules:[],status:'published',visibility:'public'},baseRevision:0,localRevision:2,savedAt:'2026-01-01'});
  localStorage.setItem(a,draft('alpha'));localStorage.setItem(b,draft('beta'));localStorage.setItem(g,draft('gamma'));
  localStorage.setItem(assignment,'My draft');localStorage.setItem(other,'Other private draft');
  localStorage.setItem(asses,JSON.stringify({revision:'1',answers:{q:[0]}}));localStorage.setItem(guest,JSON.stringify({revision:'2',answers:{r:'a'}}));
  return {localStorage,a,b,g,assignment,other,asses,guest,draft};
}
test('course author and learner backups are isolated per account, including guest',t=>{
  const f=fixture(t);
  assert.deepEqual(Object.keys(buildFullBackup(7).entries),[f.a,f.assignment,f.asses]);
  assert.deepEqual(Object.keys(buildFullBackup().entries),[f.g,f.guest]);
  assert.equal(clearAllSpriqStorage(7),3);
  assert.ok(f.localStorage.getItem(f.b));assert.ok(f.localStorage.getItem(f.g));assert.ok(f.localStorage.getItem(f.other));assert.ok(f.localStorage.getItem(f.guest));
});
test('restore applies only current account and restores courses as private draft with monotonic revision',t=>{
  const f=fixture(t);
  assert.equal(restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{[f.a]:f.draft('alpha'),[f.b]:f.draft('wrong'),[f.assignment]:'Updated'}}),7),2);
  const d=JSON.parse(f.localStorage.getItem(f.a));
  assert.equal(d.course.status,'draft');assert.equal(d.course.visibility,'private');assert.equal(d.localRevision,3);
  assert.equal(JSON.parse(f.localStorage.getItem(f.b)).course.id,'beta');
  const before=f.localStorage.getItem(f.assignment);
  assert.throws(()=>restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{[f.assignment]:'New',[f.a]:'invalid'}}),7));
  assert.equal(f.localStorage.getItem(f.assignment),before);
});
