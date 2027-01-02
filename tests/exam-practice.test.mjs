import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { getSubjectsForExam, getVariantSummaries, buildFullVariantTasks, getExamSpecification, getLegacyVariantSummaries, FULL_VARIANT_COUNT } from '../src/data/examCatalog.ts';
import { ALL_INTERVIEW_QUESTIONS } from '../src/data/interviewCatalog.ts';

const expectedCounts = {
  ege: {russian:27,math_prof:19,math_base:21,informatics:27,physics:26,chemistry:34,biology:28,history:22,social:25,geography:29,literature:11,english:42,german:42,french:42,spanish:42,chinese:32},
  oge: {russian:13,math:25,informatics:16,physics:22,chemistry:23,biology:26,history:23,social:20,geography:30,english:38,literature:5,german:38,french:38,spanish:38},
};
const expectedMaxDuration = {
  ege: {russian:[50,210],math_prof:[32,235],math_base:[21,180],informatics:[29,235],physics:[45,235],chemistry:[56,210],biology:[57,235],history:[43,210],social:[58,210],geography:[38,180],literature:[48,235],english:[82,207],german:[82,207],french:[82,207],spanish:[82,207],chinese:[80,194]},
  oge: {russian:[38,235],math:[31,235],informatics:[21,150],physics:[39,180],chemistry:[38,180],biology:[47,150],history:[35,180],social:[32,180],geography:[31,150],english:[68,135],literature:[40,235],german:[68,135],french:[68,135],spanish:[68,135]},
};
test('each of the 30 complete tracks has 25 full authored mock exams, official 2027 numbering, unique stable tests and honest marks', () => {
  const ids = new Set();
  let tracks=0,variants=0,items=0,manual=0,short=0;
  for (const exam of ['ege', 'oge']) {
    const subjects=getSubjectsForExam(exam);
    assert.equal(subjects.length,Object.keys(expectedCounts[exam]).length);
    for(const subject of subjects){
      const label=exam+':'+subject.id;
      const spec=getExamSpecification(exam,subject.id);
      assert.ok(spec,label);
      assert.equal(spec.totalTasks,expectedCounts[exam][subject.id],label);
      assert.equal(subject.totalTasks,spec.totalTasks,label);
      assert.deepEqual([spec.maxPrimary,spec.durationMinutes],expectedMaxDuration[exam][subject.id],label);
      assert.match(spec.sourceUrl,/^https:\/\/(?:doc\.)?fipi\.ru\//,label);
      const sets=getVariantSummaries(exam,subject.id);
      assert.equal(sets.length,FULL_VARIANT_COUNT,label);
      assert.equal(sets.length,25,label);
      assert.equal(getVariantSummaries(exam,subject.id,100).length,25,label);
      assert.equal(getVariantSummaries(exam,subject.id,0).length,0,label);
      const distinctPapers=new Set();
      const distinctPerNumber=Array.from({length:spec.totalTasks},()=>new Set());
      tracks++;
      for(const set of sets){
        variants++;
        assert.equal(set.year,2027,label);
        assert.equal(set.totalTasks,spec.totalTasks,label);
        assert.equal(set.maxPrimary,spec.maxPrimary,label);
        assert.equal(set.durationMinutes,spec.durationMinutes,label);
        const tasks=buildFullVariantTasks(exam,subject.id,set);
        assert.equal(tasks.length,spec.totalTasks,set.id);
        assert.equal(tasks.reduce((acc,t)=>acc+t.maxPoints,0)+(set.sharedManualPoints??0),spec.maxPrimary,set.id);
        assert.deepEqual(tasks,buildFullVariantTasks(exam,subject.id,set),set.id);
        distinctPapers.add(JSON.stringify(tasks.map(t=>[t.prompt,t.audioText,t.illustrationSvg,t.attachments])));
        for(const [i,t] of tasks.entries()){
          items++;
          distinctPerNumber[i].add(JSON.stringify([t.prompt,t.audioText,t.illustrationSvg,t.attachments]));
          assert.equal(t.taskNumber,i+1,t.id);
          assert.equal(t.sourceName,'Авторские задания Spriq',t.id);
          assert.equal(t.sourceUrl,'',t.id);
          assert.ok(!ids.has(t.id),t.id); ids.add(t.id);
          assert.ok(t.prompt.trim().length>12&&t.solutionText.trim().length>12,t.id);
          assert.ok(t.part===1||t.part===2,t.id);
          assert.ok(Number.isInteger(t.maxPoints)&&t.maxPoints>0,t.id);
          if(t.correctAnswer!==null){
            short++;
            assert.ok(typeof t.correctAnswer==='string'&&t.correctAnswer.trim(),t.id);
            if(t.options){
              assert.ok(new Set(t.options).size===t.options.length,t.id);
              assert.ok(t.options.includes(t.correctAnswer)||/^[1-9]$/.test(t.correctAnswer)&&Number(t.correctAnswer)<=t.options.length,t.id);
            }
          }else{
            manual++;
            assert.equal(t.numericAnswer,null,t.id);
            assert.equal(t.options,null,t.id);
          }
          if(t.audioText) assert.ok(t.audioLocale&&t.audioText.trim().length>5,t.id);
          if(t.illustrationSvg) assert.match(t.illustrationSvg,/^\s*<svg[\s>]/,t.id);
          for(const a of t.attachments??[]){
            assert.ok(a.content.length>0,t.id);
            assert.ok(a.name&&!/[\\/<>:"|?*]/.test(a.name),t.id);
          }
        }
      }
      assert.equal(distinctPapers.size,25,`${label}: duplicate whole papers`);
      for(const [i,set] of distinctPerNumber.entries()) assert.equal(set.size,25,`${label}: №${i+1} has repeated stimuli`);
    }
  }
  assert.equal(tracks,30); assert.equal(variants,750);assert.equal(items,20600);assert.ok(short>0&&manual>0);
  console.log({tracks,variants,items,short,manual});
});
test('historical four-question exercise IDs remain stable and cannot collide with full 2027 mocks',()=>{
  const legacy=getLegacyVariantSummaries('ege','math_prof')[0];
  const tasks=buildFullVariantTasks('ege','math_prof',legacy);
  assert.equal(tasks.length,4);
  assert.ok(legacy.id.includes('_practice2_v'));
  const [derivative]=tasks;
  const parsed=derivative.prompt.match(/x² \+ (\d+)x в точке x = (\d+)/u);
  assert.ok(parsed);
  assert.equal(Number(derivative.correctAnswer),Number(parsed[1])+2*Number(parsed[2]));
  const variant=getVariantSummaries('ege','math_prof')[0];
  assert.ok(variant.id.includes('_mock2027_v'));
  assert.ok(buildFullVariantTasks('oge','math',variant).length===0);
});

test('the SQL interview reference produces the ordered module averages in the sandbox database', () => {
  const question = ALL_INTERVIEW_QUESTIONS.find(q => q.id === 'da_3');
  const source = readFileSync(new URL('../src/services/sqlRunner.ts', import.meta.url), 'utf8');
  const fixture = source.match(/(?:export )?const SEED_SQL = `([\s\S]+?)`;/);
  assert.ok(fixture, 'Expected the SQLite practice fixture');
  const database = new DatabaseSync(':memory:');
  try {
    database.exec(fixture[1]);
    const rows = database.prepare(question.sqlSolution).all().map(row => Object.values(row));
    assert.deepEqual(rows, [['math', 86.3], ['sql', 81.5], ['ege', 77.7]]);
    assert.equal(rows.map(row => row.join(' | ')).join('\n'), question.expectedOutput);
  } finally { database.close(); }
});
