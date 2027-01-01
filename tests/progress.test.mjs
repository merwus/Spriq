import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressSession, accountCacheKey } from '../src/services/progressSync.ts';
import { todayKey } from '../src/services/store.ts';
import { buildFullBackup, restoreFullBackup } from '../src/services/backup.ts';
import { loadNotes } from '../src/services/notesStore.ts';

class MemoryStore {
  entries = new Map();
  get length() { return this.entries.size; }
  key(i) { return [...this.entries.keys()][i] ?? null; }
  getItem(k) { return this.entries.get(k) ?? null; }
  setItem(k, v) { this.entries.set(k, String(v)); }
  removeItem(k) { this.entries.delete(k); }
}
const user = { id: 7, username: 'test', avatarColor: '#0f766e' };
const ok = obj => Response.json(obj);
function fixture(t, handler) {
  const localStorage = new MemoryStore();
  const original = globalThis.window;
  globalThis.window = { localStorage, sessionStorage: new MemoryStore() };
  t.after(() => { if (original === undefined) delete globalThis.window; else globalThis.window = original; });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    calls.push({ method: opts.method ?? 'GET', body });
    return handler?.(opts.method ?? 'GET', body, opts.signal);
  });
  const statuses = [];
  const session = new ProgressSession(user, s => statuses.push(s));
  t.after(() => session.close());
  return { localStorage, calls, statuses, session };
}

test('reads remote on reload and writes only real edits against acknowledged revision', async t => {
  const f = fixture(t, method => method === 'GET' ? ok({ userId: 7, progress: { updatedAt: 'v1', state: { mathSolved: 41 } } }) : ok({ updatedAt: 'v2' }));
  const state = await f.session.read();
  assert.equal(state.mathSolved, 41);
  f.session.update({ ...state }); await f.session.flush();
  assert.deepEqual(f.calls.map(c=>c.method), ['GET']);
  f.session.update({ ...state, mathSolved: 42 }); await f.session.flush();
  assert.equal(f.calls[1].body.expectedUpdatedAt, 'v1');
  assert.equal(f.calls[1].body.userId, 7);
  assert.equal(JSON.parse(f.localStorage.getItem(accountCacheKey(7))).dirty, false);
});

test('failed GET is not treated as an empty account; local draft is retained', async t => {
  const f = fixture(t, () => { throw Error('offline'); });
  const state = await f.session.read();
  f.session.update({ ...state, gamesWon: 1 }); await f.session.flush();
  assert.deepEqual(f.calls.map(c=>c.method), ['GET']);
  assert.equal(JSON.parse(f.localStorage.getItem(accountCacheKey(7))).state.gamesWon, 1);
  assert.equal(f.statuses.at(-1), 'offline');
});

test('changed session/user blocks all writes', async t => {
  const f = fixture(t, () => ok({ userId: 99, progress: null }));
  const state = await f.session.read(); f.session.update({ ...state, mathCorrect: 3 }); await f.session.flush();
  assert.equal(f.statuses.at(-1), 'offline'); assert.equal(f.calls.length, 1);
});

test('stale base is held for an explicit choice; cancel and server choice do not PUT', async t => {
  let revision = 'v1';
  const f = fixture(t, () => ok({ userId: 7, progress: { updatedAt: revision, state: { mathSolved: 5 } } }));
  const state = await f.session.read(); f.session.update({ ...state, mathSolved: 20 });
  revision = 'v2'; assert.equal((await f.session.read()).mathSolved, 20);
  assert.equal(f.statuses.at(-1), 'conflict'); await f.session.flush();
  assert.equal(f.session.resolve(true).mathSolved, 5);
  assert.deepEqual(f.calls.map(c=>c.method), ['GET','GET']);
});

test('first write checks account is still empty; queued edits retain newest value', async t => {
  let finish; let n = 0;
  const f = fixture(t, method => {
    if (method === 'GET') return ok({ userId: 7, progress: null });
    if (++n === 1) return new Promise(r=> {finish = () => r(ok({updatedAt:'v1'}));});
    return ok({updatedAt:'v2'});
  });
  const state = await f.session.read(); f.session.update({...state, mathSolved:1});
  const first = f.session.flush(); f.session.update({...state, mathSolved:2}); await f.session.flush();
  finish(); await first; await f.session.flush();
  assert.deepEqual(f.calls.slice(1).map(c=>[c.body.expectedUpdatedAt,c.body.state.mathSolved]), [[null,1],['v1',2]]);
});

test('backup isolation; invalid entries cannot partially replace other keys', t => {
  const { localStorage: s }=fixture(t);
  s.setItem('spriq_key','old'); s.setItem(accountCacheKey(7),'mine'); s.setItem(accountCacheKey(2),'private');
  assert.deepEqual(Object.keys(buildFullBackup().entries), ['spriq_key']);
  assert.equal(buildFullBackup(7).entries[accountCacheKey(2)], undefined);
  assert.throws(()=>restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{spriq_key:'changed',spriq_bad:1}}),7));
  assert.equal(s.getItem('spriq_key'),'old');
  assert.equal(restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{spriq_key:'new',[accountCacheKey(2)]:'not mine'}}),7),1);
  assert.equal(s.getItem(accountCacheKey(2)),'private');
});
test('empty notes remain empty and day key uses calendar fields', t => {
  const {localStorage:s}=fixture(t); s.setItem('spriq_study_notes_v1','[]'); assert.deepEqual(loadNotes(),[]);
  assert.equal(todayKey(new Date(2026,0,2,0,1)), '2026-01-02');
});

test('confirmed identity survives progress reloads and unrelated user updates are rejected',async t=>{
  const {session}=fixture(t,()=>ok({userId:user.id,progress:{state:{username:'stale',avatarColor:'#000000'},updatedAt:'v1'}}));
  await session.read();
  assert.equal(session.applyConfirmedIdentity({...user,id:66,username:'wrong user'}),false);
  assert.equal(session.applyConfirmedIdentity({...user,username:'confirmed',avatarColor:'#0284c7'}),true);
  const state=await session.read();
  assert.equal(state.username,'confirmed');assert.equal(state.avatarColor,'#0284c7');
});
test('backups and imports do not move bookmarks and private notes across learners',t=>{
  const {localStorage:s}=fixture(t);
  for(const scope of ['guest','account:7','account:8'])for(const prefix of ['spriq_last_learning_spot_v2_','spriq_course_notes_v2_'])s.setItem(prefix+scope,'{}');
  s.setItem('spriq_course_comments_v1','old');
  assert.deepEqual(Object.keys(buildFullBackup(7).entries).sort(),['spriq_course_notes_v2_account:7','spriq_last_learning_spot_v2_account:7']);
  assert.deepEqual(Object.keys(buildFullBackup().entries).sort(),['spriq_course_notes_v2_guest','spriq_last_learning_spot_v2_guest']);
  assert.throws(()=>restoreFullBackup(JSON.stringify({app:'Spriq',version:2,entries:{'spriq_course_notes_v2_account:8':'wrong'}}),7),/Нет подходящих записей/);
  assert.equal(s.getItem('spriq_course_notes_v2_account:8'),'{}');
});
