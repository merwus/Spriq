import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createContext, runInContext } from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import ts from 'typescript-browser';
import { IT_DYNAMIC_SPECIALIZATIONS as tracks } from '../src/data/interviewSpecializationsDynamic.ts';
import { INTERVIEW_DYNAMIC_ROADMAPS as maps } from '../src/data/interviewDynamicRoadmaps.ts';
import { solutions, counterexamples } from './interview-dynamic-solutions.mjs';
const seed=readFileSync(new URL('../src/services/sqlRunner.ts',import.meta.url),'utf8').match(/(?:const|let) SEED_SQL\s*=\s*`([\s\S]*?)`/)[1];
const all=tracks.flatMap(t=>t.questions);
test('Dynamic interview: unique, balanced, checkable original catalog',()=>{
 assert.equal(new Set(all.map(q=>q.id)).size,all.length);
 assert.equal(new Set(all.map(q=>q.prompt)).size,all.length);
 for(const t of tracks){
  for(const l of ['Junior','Middle','Senior'])assert.equal(t.questions.filter(q=>q.level===l).length,9);
  for(const q of t.questions){
   assert.ok(q.id.startsWith(t.id+'_')&&q.explanation.length>=45&&q.prompt.length>=37,q.id);
   if(q.type==='single'||q.type==='multi'){assert.equal(new Set(q.options).size,q.options.length);const idx=q.type==='single'?[q.correctIndex]:q.correctIndices;assert.ok(idx.length>0&&idx.length<q.options.length);assert.equal(new Set(idx).size,idx.length);assert.ok(idx.every(i=>Number.isInteger(i)&&i>=0&&i<q.options.length));}
   if(q.type==='matching'){assert.equal(new Set(q.pairs.map(x=>x.left)).size,q.pairs.length);assert.equal(new Set(q.pairs.map(x=>x.right)).size,q.pairs.length);}
   if(q.type==='open'){assert.equal(q.rubric.length,3);assert.ok(q.modelAnswer.length>120,q.id);}
  }
 }
 assert.deepEqual(Object.keys(solutions).sort(),all.filter(q=>q.type==='code').map(q=>q.id).sort());
});
test('Each roadmap link names a real topic in its corresponding course, including JS → TS',()=>{
 for(const t of tracks){
  const steps=maps[t.id];assert.equal(steps.length,5);
  const course=t.id==='it_javascript'?'typescript':t.id.slice(3);
  const curriculum=readFileSync(new URL('../src/data/programmingCurriculum.ts',import.meta.url),'utf8');
  const fundamentals=curriculum.split("    id: '"+course+"',")[1].split(/\n    id: '/)[0];
  const mastery=readFileSync(new URL('../src/data/mastery/'+course+'Mastery.ts',import.meta.url),'utf8');
  const names=new Set([...((fundamentals+'\n'+mastery).matchAll(/(?:mTopic|makeTopic)\(\s*'([^']+)'/g))].map(x=>x[1]));
  for(const s of steps){assert.ok(s.knowledge.length>=2&&s.practice.length>40&&s.check.length>40);assert.ok(s.topicIds.every(id=>names.has(id)),s.title);assert.ok(s.tags.every(tag=>t.questions.some(q=>q.tags.includes(tag))),s.title);}
 }
});
const py=process.env.SPRIQ_PYTHON||(process.platform==='win32'?'python':'python3');
for(const q of all.filter(q=>q.type==='code'))test(q.id+' — correct implementation succeeds, incorrect fails',()=>{
 const source=solutions[q.id];
 if(q.lang==='sql'){
  const results=[]; let detected=false;
  assert.ok(q.sqlCases.length>=2);
  for(const dataset of [{seed:""},...q.sqlCases]){
   const db=new DatabaseSync(':memory:');try{
    db.exec(seed); if(dataset.seed) db.exec(dataset.seed);
    const rows=s=>{ const st=db.prepare(s); st.setReturnArrays(true); return st.all(); };
    assert.deepEqual(rows(q.sqlSolution),rows(source));
    if(JSON.stringify(rows(counterexamples[q.id]))!==JSON.stringify(rows(source))) detected=true;
    results.push(JSON.stringify(rows(source)));
   }finally{db.close();}
  }
  assert.ok(detected,'plausible wrong query differs on at least one fixture');
  assert.ok(new Set(results).size>=2,'constant output cannot match all fixtures');
 }else if(q.lang==='python'){
  const fn=Array.from(q.testCode.matchAll(/^def (test_\w+)\(/gm),m=>m[1]);assert.ok(fn.length>=3);
  const run=body=>spawnSync(py,['-c',body+'\n'+q.testCode+'\n'+fn.map(n=>n+'()').join('\n')],{encoding:'utf8',timeout:15000});
  const good=run(source);assert.equal(good.status,0,good.stderr||good.error?.message);
  assert.notEqual(run(q.starterCode).status,0);assert.notEqual(run(counterexamples[q.id]).status,0);
 }else{
  const fn=Array.from(q.testCode.matchAll(/function (test_\w+)\(/g),m=>m[1]);assert.ok(fn.length>=3);
  const run=body=>{
   const js=q.lang==='typescript'?ts.transpileModule(body,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText:body;
   return runInContext(js+'\n'+q.testCode+'\n'+fn.map(n=>n+'();').join('\n'),createContext({assert:assert.ok}),{timeout:3000});
  };
  run(source);assert.throws(()=>run(q.starterCode));assert.throws(()=>run(counterexamples[q.id]));
 }
});
