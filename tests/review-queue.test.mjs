import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildReviewQueue} from '../src/services/reviewQueue.ts';
const now=Date.parse('2027-01-01T10:00:00Z');
const build=(schedules={})=>buildReviewQueue({code:[],english:[],world:{},notes:[],...schedules},now,'2027-01-01');
test('no review is invented for new or future schedules',()=>{
  assert.deepEqual(build(),[]);
  assert.deepEqual(build({english:[{dueDate:'2027-01-02'}],world:{fr:[{dueAt:now+1}]},notes:[{dueAt:Infinity}]}),[]);
});
test('existing due schedules are projected without duplicate code topics; oldest code item is first',()=>{
  const input={code:[{langId:'js',topicId:'a',dueAt:now},{langId:'python',topicId:'b',dueAt:now-5},{langId:'js',topicId:'a',dueAt:now},{langId:'js',topicId:'c',dueAt:now+1}],english:[{dueDate:'2027-01-01'},{dueDate:'bad'}],world:{de:[{dueAt:now},{dueAt:now+1}],zh:[{dueAt:now-1}]},notes:[{dueAt:now},{dueAt:now+1}]};
  const before=JSON.stringify(input);const result=build(input);
  assert.deepEqual(result.map(x=>[x.id,x.count]),[['code',2],['en',1],['de',1],['zh',1],['notes',1]]);
  assert.deepEqual(result[0].target,{kind:'code',langId:'python',topicId:'b'});
  assert.equal(JSON.stringify(input),before);
});

test('voice corrections contribute to the existing language queue, not a separate competing list',()=>{
 const result=build({english:[{dueDate:'2027-01-01'}],phrases:{en:[{dueAt:now}],fr:[{dueAt:now-1}],zh:[{dueAt:now+1}]}});
 assert.deepEqual(result.map(x=>[x.title,x.count]),[['Английский · слова и фразы',2],['Французский · фразы',1]]);
});
