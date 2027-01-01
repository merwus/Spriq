import test from 'node:test';
import assert from 'node:assert/strict';
import { abortable } from '../src/services/runtimeDeadline.ts';

test('a permanently pending operation releases all callers at the deadline',async()=>{
  const c=new AbortController(),pending=new Promise(()=>{});
  const a=abortable(pending,c.signal),b=abortable(pending,c.signal);
  c.abort(new Error('deadline'));
  await Promise.all([assert.rejects(a,/deadline/),assert.rejects(b,/deadline/)]);
  assert.equal(await abortable(Promise.resolve('retry'),new AbortController().signal),'retry');
});

test('an aborted wait ignores a late value or rejection, without cancelling another caller',async()=>{
  let settle;
  const work=new Promise(resolve=>{settle=resolve;});
  const a=new AbortController(),b=new AbortController();
  const cancelled=abortable(work,a.signal),unaffected=abortable(work,b.signal);
  a.abort();await assert.rejects(cancelled,/abort/i);
  settle('verified');assert.equal(await unaffected,'verified');
  let reject;
  const late=new Promise((_,fail)=>{reject=fail;});
  const stopped=abortable(late,a.signal);await assert.rejects(stopped,/abort/i);
  reject(new Error('late failure still consumed'));
  await new Promise(resolve=>setImmediate(resolve));
});
