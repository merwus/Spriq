import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTION_PREFERENCE_KEY,initializeMotionPreference,disposeMotionPreference,
  getMotionPreference,getMotionPreferenceState,isReducedMotion,setMotionPreference,subscribeMotionPreference,
} from '../src/services/motionPreference.ts';

function fixture(t,{systemReduced=false,stored=null,blocked=false,legacy=false}={}){
  disposeMotionPreference();
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  const root={dataset:{}},values=new Map(stored===null?[]:[[MOTION_PREFERENCE_KEY,stored]]);
  const localStorage={
    getItem:key=>{if(blocked)throw Error('storage blocked');return values.get(key)??null;},
    setItem:(key,value)=>{if(blocked)throw Error('storage blocked');values.set(key,value);},
  };
  const events=new EventTarget();
  const mql=new EventTarget();
  mql.matches=systemReduced;
  let mediaAdds=0,mediaRemoves=0,storageAdds=0,storageRemoves=0;
  const addMedia=mql.addEventListener.bind(mql),removeMedia=mql.removeEventListener.bind(mql);
  mql.addEventListener=(...args)=>{mediaAdds++;addMedia(...args);};
  mql.removeEventListener=(...args)=>{mediaRemoves++;removeMedia(...args);};
  if(legacy){
    mql.addListener=listener=>{mediaAdds++;addMedia('change',listener);};
    mql.removeListener=listener=>{mediaRemoves++;removeMedia('change',listener);};
    mql.addEventListener=undefined;mql.removeEventListener=undefined;
  }
  const fakeWindow={
    matchMedia:query=>{assert.equal(query,'(prefers-reduced-motion: reduce)');return mql;},localStorage,
    addEventListener:(...args)=>{storageAdds++;events.addEventListener(...args);},
    removeEventListener:(...args)=>{storageRemoves++;events.removeEventListener(...args);},
  };
  globalThis.window=fakeWindow;globalThis.document={documentElement:root};
  t.after(()=>{disposeMotionPreference();if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;});
  function system(matches){mql.matches=matches;const event=new Event('change');Object.defineProperty(event,'matches',{value:matches});mql.dispatchEvent(event);}
  function storage(value,key=MOTION_PREFERENCE_KEY,area=localStorage){
    if(key===MOTION_PREFERENCE_KEY){if(value===null)values.delete(key);else values.set(key,value);}
    if(key===null)values.clear();
    const event=new Event('storage');Object.defineProperties(event,{key:{value:key},newValue:{value},storageArea:{value:area}});events.dispatchEvent(event);
  }
  return {root,values,system,storage,counts:()=>({mediaAdds,mediaRemoves,storageAdds,storageRemoves})};
}
test('default follows current OS reduced setting before render; explicit full only affects SPRIQ',t=>{
  const f=fixture(t,{systemReduced:true});const release=initializeMotionPreference();
  assert.equal(getMotionPreference(),'system');assert.equal(isReducedMotion(),true);
  assert.deepEqual(f.root.dataset,{motion:'reduced',motionPreference:'system'});
  assert.equal(setMotionPreference('full'),true);
  assert.deepEqual(f.root.dataset,{motion:'full',motionPreference:'full'});
  assert.equal(getMotionPreferenceState().systemReduced,true);assert.equal(isReducedMotion(),false);
  assert.equal(f.values.get(MOTION_PREFERENCE_KEY),'full');
  setMotionPreference('system');assert.equal(isReducedMotion(),true);
  release();assert.deepEqual(f.counts(),{mediaAdds:1,mediaRemoves:1,storageAdds:1,storageRemoves:1});
});
test('system reacts to OS media changes, explicit preferences do not change effective motion',t=>{
  const f=fixture(t);const states=[];const off=subscribeMotionPreference(()=>states.push(getMotionPreferenceState()));
  initializeMotionPreference();assert.equal(f.counts().mediaAdds,1);assert.equal(isReducedMotion(),false);
  f.system(true);assert.equal(isReducedMotion(),true);
  setMotionPreference('full');assert.equal(isReducedMotion(),false);
  f.system(false);assert.equal(isReducedMotion(),false);assert.equal(getMotionPreferenceState().systemReduced,false);
  setMotionPreference('reduced');f.system(true);f.system(false);assert.equal(isReducedMotion(),true);
  setMotionPreference('system');assert.equal(isReducedMotion(),false);
  assert.ok(states.some(state=>state.preference==='full'&&state.effective==='full'));
  off();const count=states.length;setMotionPreference('full');assert.equal(states.length,count);
});
test('device preference restored across reload, storage sync and unrelated storage ignored',t=>{
  const f=fixture(t,{systemReduced:true,stored:'full'});
  initializeMotionPreference();assert.equal(isReducedMotion(),false);
  const original=getMotionPreferenceState();f.storage('reduced','something_else');assert.equal(getMotionPreferenceState(),original);
  f.storage('reduced',MOTION_PREFERENCE_KEY,{});assert.equal(getMotionPreferenceState(),original);
  f.storage('reduced');assert.equal(getMotionPreference(),'reduced');
  f.storage('unknown');assert.equal(getMotionPreference(),'system');assert.equal(isReducedMotion(),true);
  f.storage('full');assert.equal(isReducedMotion(),false);
  disposeMotionPreference();initializeMotionPreference();assert.equal(getMotionPreference(),'full');
  f.storage(null);assert.equal(getMotionPreference(),'system');
  f.storage('full');f.storage(null,null);assert.equal(getMotionPreference(),'system');
});
test('storage blocked still permits immediate explicit setting and malformed input is refused',t=>{
  const f=fixture(t,{systemReduced:true,blocked:true});
  assert.equal(isReducedMotion(),true);assert.equal(setMotionPreference('full'),true);
  assert.equal(isReducedMotion(),false);assert.equal(f.root.dataset.motion,'full');
  assert.equal(setMotionPreference('invalid'),false);assert.equal(getMotionPreference(),'full');
});
test('legacy matchMedia listeners clean up exactly once; stale media event cannot update disposed root',t=>{
  const f=fixture(t,{legacy:true});const release=initializeMotionPreference();
  initializeMotionPreference();assert.equal(f.counts().mediaAdds,1);
  f.system(true);assert.equal(f.root.dataset.motion,'reduced');
  release();release();assert.equal(f.counts().mediaRemoves,1);
  f.system(false);assert.equal(f.root.dataset.motion,'reduced');
  initializeMotionPreference();assert.equal(f.root.dataset.motion,'full');assert.equal(f.counts().mediaAdds,2);
});
