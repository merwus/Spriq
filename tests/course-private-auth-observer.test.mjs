import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},load(url,c,n){
  const file=new URL(url);if(file.protocol==='file:'&&(file.search==='?raw'||file.pathname.endsWith('.json'))){
    const raw=file.search==='?raw';file.search='';const source=readFileSync(file,'utf8');return {format:'module',shortCircuit:true,source:'export default '+(raw?JSON.stringify(source):source)};
  }return n(url,c);
}});
const auth=await import('../src/services/authApi.ts');
const courses=await import('../src/services/customCoursesApi.ts');
const assets=await import('../src/services/courseAssetsApi.ts');
const reviews=await import('../src/services/learningFeedback.ts');
const portfolio=await import('../src/features/portfolio/model.ts');
const {PrivateStudySession,PRIVATE_OPT}=await import('../src/services/privateStudySync.ts');
class Store{
  m=new Map();get length(){return this.m.size;}key(i){return [...this.m.keys()][i]??null;}
  setItem(k,v){this.m.set(k,String(v));}getItem(k){return this.m.get(k)??null;}removeItem(k){this.m.delete(k);}
}
function json(detail,status=409){return Response.json({detail},{status});}
test('all private workspaces observe an account conflict, but an ordinary revision conflict never relocks the tab',async t=>{
  const previous=globalThis.window,previousDocument=globalThis.document;globalThis.document=new EventTarget();
  const w=Object.assign(new EventTarget(),{localStorage:new Store(),sessionStorage:new Store()});
  globalThis.window=w;t.after(()=>{globalThis.window=previous;globalThis.document=previousDocument;});
  let events=0;
  w.addEventListener(auth.AUTH_SESSION_CONFLICT_EVENT,()=>events++);
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    assert.equal(init?.credentials,'include');
    return json({currentRevision:2});
  });
  await assert.rejects(courses.fetchCourse('fixture'),{name:'CourseApiError'});
  assert.equal(auth.isAuthSessionLocked(),false);
  assert.equal(events,0);
  fetch.mock.mockImplementation(async()=>json({code:'auth_session_conflict'}));
  await assert.rejects(courses.fetchCourses('mine'),{name:'AuthSessionConflictError'});
  assert.equal(auth.isAuthSessionLocked(),true);assert.equal(events,1);
  assert.equal(auth.getAuthHeaders().Authorization,'Bearer spriq-tab-reauth-required');
  await assert.rejects(assets.listCourseAssets('fixture'),{name:'AuthSessionConflictError'});
  await assert.rejects(reviews.learningFeedback('/desk','GET',undefined,7),{name:'AuthSessionConflictError'});
  await assert.rejects(portfolio.api('owners/7'),{name:'AuthSessionConflictError'});
  w.localStorage.setItem(PRIVATE_OPT+'account:7','yes');
  const sync=new PrivateStudySession(7,w.localStorage);
  await sync.sync();
  assert.notEqual(sync.snapshot().status,'saved');
  sync.close();
  assert.equal(events,1,'already blocked tab should not dispatch duplicate auth events');
});