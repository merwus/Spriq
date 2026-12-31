import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFullBackup,restoreFullBackup,clearAllSpriqStorage} from '../src/services/backup.ts';
class Mem {items=new Map();get length(){return this.items.size;}key(i){return [...this.items.keys()][i]??null;}getItem(k){return this.items.get(k)??null;}setItem(k,v){this.items.set(k,String(v));}removeItem(k){this.items.delete(k);}}
const pref='spriq_motion_preference_v1';
const routeCache=scope=>'spriq_route_product_build_v1:'+JSON.stringify([scope,'python','project']);
test('motion preference is device-only; route build cache is derived and scoped', t=>{
  const old=globalThis.window;const storage=new Mem();globalThis.window={localStorage:storage};t.after(()=>old===undefined?delete globalThis.window:globalThis.window=old);
  storage.setItem(pref,'full');storage.setItem('spriq_fixture','1');
  for(const scope of ['account:7','account:70','guest'])storage.setItem(routeCache(scope),`fixture-${scope}`);
  const backup=buildFullBackup(7);assert.equal(backup.entries.spriq_fixture,'1');assert.ok(!(pref in backup.entries));
  for(const scope of ['account:7','account:70','guest'])assert.ok(!(routeCache(scope) in backup.entries));
  restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{spriq_fixture:'2',[pref]:'reduced',[routeCache('account:7')]:'tampered'}}),7);
  assert.equal(storage.getItem(pref),'full');assert.equal(storage.getItem(routeCache('account:7')),'fixture-account:7');
  clearAllSpriqStorage(7);assert.equal(storage.getItem(pref),'full');assert.equal(storage.getItem(routeCache('account:7')),null);
  assert.equal(storage.getItem(routeCache('account:70')),'fixture-account:70');assert.equal(storage.getItem(routeCache('guest')),'fixture-guest');
});
