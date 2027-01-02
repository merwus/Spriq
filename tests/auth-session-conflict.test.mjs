import test from 'node:test';import assert from 'node:assert/strict';
const records=new Map();const events=[];
globalThis.window={sessionStorage:{getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)},dispatchEvent:event=>events.push(event.type)};
const api=await import('../src/services/authApi.ts');const tokenKey='spriq_auth_token_hint_v1';
const message='Сессия аккаунта изменилась в другой вкладке. Войдите в аккаунт снова.';
const json=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json'}});
test('conflicting cookie and bearer lock this tab, not a regular 409 revision or name conflict',async()=>{records.set(tokenKey,'test-account-a');assert.equal(api.getAuthHeaders().Authorization,'Bearer test-account-a');await api.observeAuthSessionResponse(json({detail:'Username taken'},409));assert.equal(records.get(tokenKey),'test-account-a');await assert.rejects(api.observeAuthSessionResponse(json({detail:message},409)),{name:'AuthSessionConflictError'});assert.equal(records.has(tokenKey),false);assert.equal(api.isAuthSessionLocked(),true);assert.equal(api.getAuthHeaders().Authorization,'Bearer spriq-tab-reauth-required');assert.deepEqual(events,[api.AUTH_SESSION_CONFLICT_EVENT]);});
test('a locked reload never silently requests current shared Cookie profile; explicit successful login unlocks',async()=>{let calls=0;globalThis.fetch=async()=>{calls++;return json({user:{id:99,username:'fixture'},token:'new-fixture-token'});};assert.equal(await api.fetchCurrentUser(),null);assert.equal(calls,0);assert.equal((await api.loginUser('fixture','synthetic-password')).id,99);assert.equal(calls,1);assert.equal(api.isAuthSessionLocked(),false);assert.equal(api.getAuthHeaders().Authorization,'Bearer new-fixture-token');assert.equal(api.getAuthHeaders()['X-SPRIQ-Account'],'99');records.delete(tokenKey);assert.equal(api.getAuthHeaders()['X-SPRIQ-Account'],'99');assert.equal(api.getAuthHeaders().Authorization,undefined);});
test('unexpected account identity in progress GET locks instead of accepting another learner data',async()=>{globalThis.fetch=async()=>json({userId:8,progress:{state:{mathSolved:999},updatedAt:'1'}});await assert.rejects(api.fetchServerProgress(99,new AbortController().signal),{name:'AuthSessionConflictError'});assert.ok(api.isAuthSessionLocked());});

test('hosted cookie-only login discards an old bearer; expected account remains protected after a reload', async () => {
  records.set(tokenKey, 'stale-fixture-token');
  globalThis.fetch=async()=>json({user:{id:42,username:'cookie-only-fixture'}});
  await api.loginUser('fixture','synthetic-password');
  assert.equal(records.has(tokenKey),false);
  assert.deepEqual(api.getAuthHeaders(),{'X-SPRIQ-Account':'42'});
  const reloaded=await import('../src/services/authApi.ts?cookieonly-reload');
  assert.deepEqual(reloaded.getAuthHeaders(),{'X-SPRIQ-Account':'42'});
  globalThis.fetch=async()=>json({detail:message},409);
  assert.equal(await reloaded.fetchCurrentUser(),null);
  assert.equal(reloaded.isAuthSessionLocked(),true);
});
