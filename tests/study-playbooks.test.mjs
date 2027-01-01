import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDY_COURSES, STUDY_SOURCES } from '../src/data/studyPlaybooks.ts';
import { INTERVIEW_TRACKS } from '../src/data/interviewCatalog.ts';
import { INTERVIEW_TRANSFER } from '../src/data/interviewTransfer.ts';

test('every built-in interview sector and both study tools have a complete practice route', () => {
  const expected = [...INTERVIEW_TRACKS.map(t=>t.id),'notes','defense'].sort();
  assert.deepEqual(STUDY_COURSES.map(c=>c.id).sort(),expected);
  const prompts = new Set(), examples = new Set();
  for(const c of STUDY_COURSES){
    assert.ok(c.goal.length>45 && c.pre.length>30 && c.cap.length>100,c.id);
    assert.equal(c.units.length,4); assert.equal(new Set(c.units.map(u=>u.id)).size,4);
    assert.equal(c.rubric.length,3); assert.ok(c.rubric.every(r=>r.length>40),c.id);
    assert.ok(c.sources.length>=2 && c.sources.every(s=>STUDY_SOURCES[s]?.[1].startsWith('https://')),c.id);
    for(const u of c.units){
      assert.ok(u.principle.length>80 && u.example.length>80 && u.challenge.length>48 && u.review.length>80,u.id);
      assert.equal(new Set(u.options).size,3);
      assert.ok(u.key>=0 && u.key<3 && u.why.length>=30,u.id);
      assert.ok(!prompts.has(u.question) && !examples.has(u.example),u.id);
      prompts.add(u.question);examples.add(u.example);
    }
  }
  assert.equal(prompts.size,32);
});
test('independent calculations and branch-specific answer keys',()=>{
  const answers=[
    ['it_backend','contract','3'],['it_backend','invariant','3'],['it_backend','join','0'],
    ['data_analytics','metric','30%'],['data_analytics','decision','+10%'],
    ['finance_marketing','margin','420 ₽'],['finance_marketing','threshold','19'],
    ['product_pm','bet','Готовность использовать решение в деле'],['design_ux','access','Текст у конкретного поля с объяснением'],
    ['behavioral_general','star','Действие'],['notes','selection','Условие об отсутствии очереди'],
    ['defense','method','Успешное завершение маршрута без подсказки']
  ];
  for(const [course,id,correct] of answers){const u=STUDY_COURSES.find(c=>c.id===course).units.find(q=>q.id===id);assert.equal(u.options[u.key],correct,id);}
});
test('interview transfer questions extend the original bank and do not duplicate lesson quizzes',()=>{
  const quiz=new Set(STUDY_COURSES.flatMap(c=>c.units.map(u=>u.question)));
  const ids=new Set();
  for(const t of INTERVIEW_TRACKS){
    assert.ok(t.questions.length>=30);
    assert.equal(t.questions.slice(0,8).filter(q=>!q.id.includes('_case_')).length,8);
    assert.deepEqual(t.questions.slice(8,10),INTERVIEW_TRANSFER[t.id]);
    for(const q of INTERVIEW_TRANSFER[t.id]){
      assert.ok(!ids.has(q.id)&&!quiz.has(q.prompt));ids.add(q.id);
      assert.ok(q.explanation.length>70);
    }
  }
  assert.equal(ids.size,12);
});
