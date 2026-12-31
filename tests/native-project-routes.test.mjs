import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {NATIVE_PROJECT_ROUTES:plans}=await import('../src/data/projectRoutes/native.ts');
const {PROGRAMMING_LANGUAGES}=await import('../src/data/programmingCurriculum.ts');
const languages=['go','rust','cpp','java'];
test('20 native projects, 140 progressive stages, 280 independent stdin/output contracts',()=>{
 assert.equal(plans.length,20);assert.equal(new Set(plans.map(p=>p.projectId)).size,20);
 for(const lang of languages)assert.equal(plans.filter(p=>p.langId===lang).length,5);
 const refs=new Set();let stages=0,cases=0;
 for(const p of plans){assert.equal(p.milestones.length,7);assert.equal(p.milestones.at(-1).path,p.entryPath);assert.ok(p.features.length>=4&&p.extensions.length>=1&&p.runCommands.length>=2);
  for(const [i,m] of p.milestones.entries()){stages++;assert.ok(m.path===p.entryPath&&m.topicIds.length>0&&m.acceptance.length>=2&&m.hints.length>=2);assert.ok(m.starter.includes('TODO')&&m.starter!==m.reference&&!m.reference.includes('TODO'),m.id);assert.ok(!refs.has(m.reference),m.id);refs.add(m.reference);assert.equal(m.inputCases.length,2);assert.notEqual(m.inputCases[0].input,m.inputCases[1].input);assert.equal(m.expectedOutput,m.inputCases[0].expectedOutput);cases+=m.inputCases.length;
   if(i>0){assert.ok(m.inputCases[0].expectedOutput.startsWith(p.milestones[i-1].expectedOutput+'\n'),m.id);assert.ok(m.reference.length>p.milestones[i-1].reference.length,m.id);}
  }
  assert.ok(p.milestones.at(-1).inputCases.every(c=>c.expectedOutput.endsWith('AUDIT ok')));
 }
 assert.equal(stages,140);assert.equal(cases,280);
});
test('all real native curriculum topics explicitly mapped or optional, no duplicates or unknown IDs',()=>{
 let mapped=0,extensions=0;
 for(const p of plans){const core=new Set(PROGRAMMING_LANGUAGES.find(l=>l.id===p.langId).topics.map(t=>t.id));const topics=p.milestones.flatMap(m=>m.topicIds);let extra=Object.keys(p.topicExtensions);assert.equal(new Set(topics).size,topics.length,p.projectId);assert.ok(extra.every(t=>!topics.includes(t)&&p.topicExtensions[t].trim().length>20),p.projectId);assert.deepEqual(new Set([...topics,...extra]),core,p.projectId);mapped+=topics.length;extensions+=extra.length;}
 console.log('native mapped',mapped,'explicit optional extensions',extensions);
});