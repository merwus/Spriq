import test from 'node:test';
import assert from 'node:assert/strict';
import {PrivateStudySession,PRIVATE_OPT} from '../src/services/privateStudySync.ts';
import {PRIVATE_META,privateStudyKey,privateStudyKeys,scopeForKey} from '../src/services/privateStudyKey.ts';
import {buildFullBackup,restoreFullBackup,clearAllSpriqStorage} from '../src/services/backup.ts';
import {loadNotes,saveNotes,loadFlashcards,mergeNoteEdits} from '../src/services/notesStore.ts';
import {loadEnglishSrsMap,saveEnglishSrsMap} from '../src/services/englishSrs.ts';
import {loadWorldSrs,saveWorldSrs} from '../src/services/multiLangSrs.ts';
class Store{
  map=new Map();get length(){return this.map.size;}key(i){return [...this.map.keys()][i]??null;}
  setItem(k,v){this.map.set(k,String(v));}getItem(k){return this.map.get(k)??null;}removeItem(k){this.map.delete(k);}
}
function world(t){
  const a=new Store,b=new Store;const w=Object.assign(new EventTarget(),{localStorage:a,sessionStorage:new Store});
  t.mock.method(globalThis,'fetch',async()=>{throw Error('not initialized');});
  const old=globalThis.window;globalThis.window=w;t.after(()=>{globalThis.window=old;});
  let online=true,uid=7,revision=0;const rows=new Map(),calls=[];
  fetch.mock.mockImplementation(async(url,init={})=>{if(!online)throw Error('offline');const u=new URL(url,'http://127.0.0.1'),method=init.method;
    calls.push(method);const json=(v,n=200)=>new Response(JSON.stringify(v),{status:n});
    if(method==='GET')return json({userId:uid,more:false,rows:[...rows.values()].filter(r=>r.revision>Number(u.searchParams.get('after'))).sort((a,b)=>a.revision-b.revision)});
    if(method==='DELETE'){if(Number(u.searchParams.get('expected'))!==revision)return json({},409);for(const [k,r] of rows)rows.set(k,{...r,value:null,revision:++revision});return json({userId:uid,revision,deleted:rows.size});}
    const {userId,key,expected,value}=JSON.parse(init.body);if(userId!==uid||expected!==(rows.get(key)?.revision??0))return json({},409);
    rows.set(key,{key,value,revision:++revision});return json({userId:uid,revision});});
  return {a,b,rows,calls,network:v=>{online=v;},setUser:v=>{uid=v;},one:new PrivateStudySession(7,a),two:new PrivateStudySession(7,b)};
}
const scope='account:7',key=privateStudyKey(scope,'plan','week');
test('sign-in alone never uploads, enabled device ignores guest and other accounts',async t=>{
  const w=world(t);w.a.setItem(key,'{"d":1}');w.a.setItem('spriq_study_notes_v1','["guest"]');w.a.setItem(privateStudyKey('account:8','plan','week'),'{}');w.a.setItem('spriq_auth_token_hint_v1','private');await w.one.sync();assert.equal(w.calls.length,0);
  await w.one.setEnabled(true);assert.deepEqual([...w.rows.keys()],[key]);assert.equal(w.one.snapshot().status,'saved');
  await w.two.setEnabled(true);assert.equal(w.b.getItem(key),'{"d":1}');assert.deepEqual(privateStudyKeys(w.b,scope,'plan'),[key]);
});
test('a different signed-in identity cannot receive or overwrite documents',async t=>{
  const w=world(t);w.a.setItem(key,'{"d":1}');w.setUser(8);await w.one.setEnabled(true);assert.deepEqual(w.calls,['GET']);assert.equal(w.one.snapshot().status,'offline');
});
test('offline edits persist; independent docs merge, same doc offers a choice across reload',async t=>{
  const w=world(t),note=privateStudyKey(scope,'notes','all');w.a.setItem(key,'{"day":1}');await w.one.setEnabled(true);await w.two.setEnabled(true);
  w.network(false);w.b.setItem(key,'{"day":3}');await w.two.sync();assert.equal(w.two.snapshot().status,'offline');
  w.network(true);w.a.setItem(key,'{"day":2}');w.a.setItem(note,'[]');await w.one.sync();
  const back=new PrivateStudySession(7,w.b);await back.sync();assert.equal(back.snapshot().status,'conflict');assert.equal(w.b.getItem(key),'{"day":3}');assert.equal(w.b.getItem(note),'[]');assert.equal(w.rows.get(key).value,'{"day":2}');
  const c=back.snapshot().conflicts[0];assert.equal(c.key,key);await back.resolve(c,false);assert.equal(w.rows.get(key).value,'{"day":3}');await w.one.sync();assert.equal(w.a.getItem(key),'{"day":3}');
  w.a.setItem(key,'{}');await w.one.sync();w.b.removeItem(key);await back.sync();await back.resolve(back.snapshot().conflicts[0],true);assert.equal(w.b.getItem(key),'{}');
});
test('tombstones do not silently erase offline changes; full wipe never clears guest or another account',async t=>{
  const w=world(t);w.a.setItem(key,'{}');await w.one.setEnabled(true);await w.two.setEnabled(true);
  w.b.setItem(key,'{"offline":"edit"}');const other=privateStudyKey('account:8','review','p');w.a.setItem(other,'{}');w.a.setItem('spriq_en_srs_v1','{}');
  await w.one.erase();assert.equal(w.a.getItem(key),null);assert.equal(w.a.getItem(other),'{}');assert.equal(w.a.getItem('spriq_en_srs_v1'),'{}');assert.equal(w.rows.get(key).value,null);assert.equal(w.one.snapshot().status,'off');
  await w.two.sync();assert.equal(w.two.snapshot().status,'conflict');assert.equal(w.b.getItem(key),'{"offline":"edit"}');
});
test('legacy learning materials stay guest-only in stores and export/import; metadata never imported',t=>{
  const w=world(t);w.a.setItem('spriq_study_notes_v1','[]');w.a.setItem('spriq_note_flashcards_v1','[]');
  w.a.setItem('spriq_en_srs_v1','{"guest":{}}');w.a.setItem('spriq_lang_srs_fr_v1','{"guest":{}}');
  assert.equal(loadNotes(scope).length>0,true);assert.equal(loadFlashcards(scope).length>0,true);assert.deepEqual(loadNotes(),[]);assert.deepEqual(loadEnglishSrsMap(scope),{});assert.deepEqual(loadWorldSrs('fr',scope),{});
  saveNotes([],scope);saveEnglishSrsMap({mine:{}},scope);saveWorldSrs('fr',{mine:{}},scope);w.a.setItem(PRIVATE_META+scope,'private-meta');w.a.setItem(PRIVATE_OPT+scope,'yes');
  const backup=buildFullBackup(7);assert.equal(Object.keys(backup.entries).length,3);assert.equal(Object.keys(buildFullBackup().entries).length,4);
  assert.throws(()=>restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{[privateStudyKey(scope,'notes','all')]:'[{"id":true}]'}}),7));
  assert.equal(Object.keys(buildFullBackup(8).entries).length,0);clearAllSpriqStorage(7);assert.equal(loadWorldSrs('fr').guest!==undefined,true);
});
test('parallel notes merge independent edits; competing versions keep both contents',()=>{
  const base=[{id:'p',title:'original'},{id:'q',title:'second'}],a=[{id:'p',title:'mine'},base[1]];
  const unrelated=[base[0],{id:'q',title:'their edit'}];assert.deepEqual(mergeNoteEdits(base,a,unrelated),[a[0],unrelated[1]]);
  const merged=mergeNoteEdits(base,a,[{id:'p',title:'different'},base[1]]);assert.equal(merged.length,3);assert.ok(merged.some(n=>n.title.startsWith('mine')));assert.ok(merged.some(n=>n.title==='different'));
});
test('non-document inputs and invalid scope never enter network set',()=>{
  assert.equal(scopeForKey('spriq_exam_v3:["account:7","ege","nav"]'),null);assert.equal(scopeForKey('spriq_auth_token_hint_v1'),null);
  assert.equal(scopeForKey('spriq_exam_v3:["account:7","ege","mock:inf"]'),scope);assert.throws(()=>privateStudyKey(scope,'token','x'));
});
