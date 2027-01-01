import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeNoteEdits} from '../src/services/notesStore.ts';
test('created notes and cards stay in intended order after saving, concurrent distinct notes survive',()=>{
 const old={id:'old',title:'old'},created={id:'created',title:'new'},parallel={id:'parallel',title:'elsewhere'};
 assert.deepEqual(mergeNoteEdits([old],[created,old],[old]),[created,old]);
 assert.deepEqual(mergeNoteEdits([old],[created,old],[old,parallel]),[created,old,parallel]);
 const conflict=mergeNoteEdits([old],[{...old,title:'my edit'}],[{...old,title:'other edit'}]);
 assert.equal(conflict.length,2);
 assert.ok(conflict.some(n=>n.title==='other edit'));
 assert.ok(conflict.some(n=>n.title.startsWith('my edit (')));
});
