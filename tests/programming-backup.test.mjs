import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFullBackup, restoreFullBackup, clearAllSpriqStorage } from '../src/services/backup.ts';
class MemoryStorage{
  items=new Map();
  get length(){return this.items.size;}
  key(i){return [...this.items.keys()][i]??null;}
  setItem(k,v){this.items.set(k,String(v));}
  getItem(k){return this.items.get(k)??null;}
  removeItem(k){this.items.delete(k);}
}
function fixture(t) {
  const prior=globalThis.window;
  const localStorage=new MemoryStorage(); globalThis.window={localStorage};
  t.after(()=>prior===undefined?delete globalThis.window:globalThis.window=prior);
  const own='account%3A7', other='account%3A70', guest='guest';
  const map=(prefix,scope)=>prefix+':'+scope;
  const prefixes=['spriq_saved_project_files_v2','spriq_custom_pet_projects_v2','spriq_selected_pet_project_v2','spriq_code_nav_v2','spriq_lang_addons_v2','spriq_code_srs_v2'];
  const ownKeys=prefixes.map(p=>map(p,own)), otherKeys=prefixes.map(p=>map(p,other)), guestKeys=prefixes.map(p=>map(p,guest));
  const draft=(scope)=>'spriq_code_draft_v2:'+scope+':project:python:py_vars:build';
  const mode=(scope)=>'spriq_code_mode_v2:'+scope+':project:python:py_vars';
  const cache=(scope)=>'spriq_last_compile_v3:'+JSON.stringify([scope,'python','project']);
  const legacy=['spriq_saved_project_files_v1','spriq_custom_pet_projects_v1','spriq_selected_pet_project_v1','spriq_code_nav_v1','spriq_lang_addons_v1','spriq_code_srs_v1'];
  const value=code=>JSON.stringify({code,hintStep:0,hintTotal:null,hintNote:'',revealedSolution:false});
  for(const key of [...ownKeys,...otherKeys,...guestKeys,...legacy])localStorage.setItem(key,JSON.stringify({fixture:key}));
  for(const s of [own,other,guest]){ localStorage.setItem(draft(s),value(s));localStorage.setItem(mode(s),'build'); }
  localStorage.setItem(cache('account:7'),JSON.stringify({stdout:'private'}));
  localStorage.setItem(cache('account:70'),JSON.stringify({stdout:'other'}));
  localStorage.setItem(cache('guest'),JSON.stringify({stdout:'guest'}));
  localStorage.setItem('spriq_last_compile_v2',JSON.stringify({executableSrcDoc:'obsolete'}));
  return {localStorage,own,other,guest,ownKeys,otherKeys,guestKeys,legacy,draft,mode,cache,value};
}
test('programming backup isolates active learner, guest and account prefix collisions; no derived script',t=>{
  const f=fixture(t);
  const own=buildFullBackup(7).entries;
  assert.deepEqual(new Set(Object.keys(own)),new Set([...f.ownKeys,f.draft(f.own),f.mode(f.own)]));
  const guest=buildFullBackup().entries;
  assert.deepEqual(new Set(Object.keys(guest)),new Set([...f.guestKeys,...f.legacy,f.draft(f.guest),f.mode(f.guest)]));
  assert.equal(own[f.cache('account:7')],undefined);
  assert.equal(guest.spriq_last_compile_v2,undefined);
  assert.equal(clearAllSpriqStorage(7),f.ownKeys.length+3);
  assert.ok(f.localStorage.getItem(f.draft(f.other)));
  assert.ok(f.localStorage.getItem(f.draft(f.guest)));
  assert.ok(f.localStorage.getItem(f.cache('account:70')));
  assert.equal(f.localStorage.getItem(f.cache('account:7')),null);
  assert.ok(f.localStorage.getItem(f.legacy[0]));
});
test('restore only current programming scope and validate all entries before committing',t=>{
  const f=fixture(t);
  const body=entries=>JSON.stringify({app:'Spriq',version:2,entries});
  const result=restoreFullBackup(body({
    [f.draft(f.own)]:f.value('updated'),[f.draft(f.other)]:f.value('leak'),
    [f.ownKeys[0]]:JSON.stringify({}),[f.mode(f.own)]:'debug',
    [f.cache('account:7')]:JSON.stringify({executableSrcDoc:'must not restore'}),
    [f.legacy[0]]:JSON.stringify({legacy:'must not merge'}),
  }),7);
  assert.equal(result,3);
  assert.equal(JSON.parse(f.localStorage.getItem(f.draft(f.own))).code,'updated');
  assert.equal(JSON.parse(f.localStorage.getItem(f.draft(f.other))).code,f.other);
  assert.equal(f.localStorage.getItem(f.mode(f.own)),'debug');
  assert.equal(JSON.parse(f.localStorage.getItem(f.cache('account:7'))).stdout,'private');
  assert.throws(()=>restoreFullBackup(body({[f.draft(f.own)]:f.value('rollback'),[f.ownKeys[0]]:'invalid JSON'}),7));
  assert.equal(JSON.parse(f.localStorage.getItem(f.draft(f.own))).code,'updated');
  assert.throws(()=>restoreFullBackup(body({[f.ownKeys[0]]:JSON.stringify({fake:'bad'})}),7));
  assert.deepEqual(JSON.parse(f.localStorage.getItem(f.ownKeys[0])),{});
  assert.throws(()=>restoreFullBackup(body({[f.mode(f.own)]:'invalid'}),7));
  assert.throws(()=>restoreFullBackup(body({[f.draft(f.own)]:JSON.stringify({code:'x',hintStep:-7})}),7));
});

test('actual authored web workspace files survive scoped backup and restore, without crossing accounts',async t=>{
  const f=fixture(t);
  const {saveWorkspaceFile,getWorkspaceFiles,removeWorkspaceFile}=await import('../src/services/projectFilesStore.ts');
  f.localStorage.setItem(f.ownKeys[0],'{}');f.localStorage.setItem(f.otherKeys[0],'{}');
  const scope={learnerScope:'account:7',projectId:'custom_pet_fixture'};
  const otherScope={learnerScope:'account:70',projectId:'custom_pet_fixture'};
  const source='<h1>My actual app</h1><p>42</p>';
  const html=saveWorkspaceFile('typescript',scope,'index.html',source);
  const css=saveWorkspaceFile('typescript',scope,'styles.css','h1 {color: teal;}');
  const other=saveWorkspaceFile('typescript',otherScope,'index.html','Other account');
  const backup=buildFullBackup(7);
  assert.ok(backup.entries[f.ownKeys[0]]);
  assert.equal(backup.entries[f.otherKeys[0]],undefined);
  assert.throws(()=>saveWorkspaceFile('typescript',scope,'../escape.html','not allowed'));
  removeWorkspaceFile('typescript',scope,html.topicId);
  assert.equal(getWorkspaceFiles('typescript',scope).length,1);
  // A full fixture includes other intentionally invalid maps, so restore just the real
  // project-file section and prove both user-authored files are recovered exactly.
  restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{[f.ownKeys[0]]:backup.entries[f.ownKeys[0]]}}),7);
  const restored=getWorkspaceFiles('typescript',scope);
  assert.deepEqual(restored.map(x=>[x.workspacePath,x.code,x.topicId]),[['index.html',source,html.topicId],['styles.css','h1 {color: teal;}',css.topicId]]);
  assert.equal(getWorkspaceFiles('typescript',otherScope)[0].topicId,other.topicId);
});
