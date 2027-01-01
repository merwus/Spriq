import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERVIEW_WORKSPACE_QUESTIONS as banks } from '../src/data/interviewWorkspaceQuestions.ts';
import { extraFiles, bugs, buildFiles } from './interview-workspace-solutions.mjs';
test('All workspace tasks require real missing modules and test behavior at multiple levels',()=>{
 const questions=Object.values(banks).flat();
 assert.equal(questions.length,9);assert.equal(new Set(questions.map(q=>q.id)).size,questions.length);
 for(const [id,bank] of Object.entries(banks)){
  assert.deepEqual(bank.map(q=>q.level),['Junior','Middle','Senior']);
  for(const q of bank){
   assert.equal(q.lang,id.slice(3));assert.equal(q.type,'code');
   const {entryPath,starterFiles,requiredPaths}=q.workspace;
   assert.ok(starterFiles.some(x=>x.path===entryPath && x.code===q.starterCode));
   assert.ok(requiredPaths.length>=2&&requiredPaths.includes(entryPath));
   const checkedPaths=buildFiles(q).map(f=>f.path);
   assert.deepEqual([...requiredPaths].sort(),checkedPaths.sort());
   assert.equal(new Set(requiredPaths).size,requiredPaths.length);
   for(const p of requiredPaths)assert.match(p,/^(?:[a-z][a-z0-9_-]*\/)*[a-z][a-z0-9_-]*\.(?:py|js|ts)$/);
   const missing=requiredPaths.filter(p=>!starterFiles.some(f=>f.path===p));
   assert.ok(missing.length>0&&missing.every(p=>p.includes('/')));
   assert.ok(Object.hasOwn(extraFiles,q.id)&&Object.hasOwn(bugs,q.id));
   assert.ok(q.expectedOutput.length>0&&q.testCode.match(/(?:def|function) test_/g).length>=3);
   for(const p of missing)assert.ok(q.prompt.includes(p),q.id+': missing path not mentioned');
  }
 }
});
