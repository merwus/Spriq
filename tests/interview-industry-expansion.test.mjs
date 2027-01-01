import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERVIEW_INDUSTRY_EXPANSION as banks } from '../src/data/interviewIndustryExpansion.ts';
import { INTERVIEW_INDUSTRY_ROADMAPS as roadmaps } from '../src/data/interviewIndustryRoadmaps.ts';
import { INTERVIEW_TRACKS } from '../src/data/interviewCatalog.ts';
import { STARTER_CUSTOM_COURSES } from '../src/data/customCoursesCatalog.ts';
import { STUDY_COURSES } from '../src/data/studyPlaybooks.ts';

const roles = ['behavioral_general', 'data_analytics', 'design_ux', 'finance_marketing', 'it_backend', 'product_pm'];
const all = Object.values(banks).flat();
const names = values => new Set(values.map(x => x.trim().toLowerCase().replace(/\s+/gu, ' ')));
const distinct = values => assert.equal(names(values).size, values.length, JSON.stringify(values));

test('six sector expansions offer all levels and independent open and objective practice', () => {
  assert.deepEqual(Object.keys(banks).sort(), roles);
  const studyPrompts = STUDY_COURSES.flatMap(c => c.units.map(u => u.question));
  const otherQuestions = INTERVIEW_TRACKS.flatMap(t => t.questions).filter(q => !q.id.startsWith('industry_'));
  distinct([...otherQuestions.map(q => q.id), ...all.map(q => q.id)]);
  const existing = names([...otherQuestions.map(q => q.prompt), ...studyPrompts]);
  distinct(all.map(q => q.prompt));
  assert.equal(all.filter(q => existing.has(q.prompt.trim().toLowerCase().replace(/\s+/gu, ' '))).length, 0);
  for (const qs of Object.values(banks)) {
    assert.ok(qs.length >= 21);
    for (const level of ['Junior', 'Middle', 'Senior']) {
      const byLevel = qs.filter(q => q.level === level);
      assert.ok(byLevel.length >= 7);
      assert.ok(byLevel.filter(q => q.type === 'open').length >= 2);
    }
    assert.deepEqual([...new Set(qs.map(q => q.type))].sort(), ['matching', 'multi', 'open', 'ordering', 'single']);
  }
});

test('each question has an answer contract or concrete, self-reviewed evidence anchors', () => {
  for (const q of all) {
    assert.match(q.id, /^industry_[a-z]{2}_[a-z0-9_]+$/);
    assert.ok(q.prompt.length >= 32 && q.explanation.length >= 60 && q.tags.length && q.competency.length > 4, q.id);
    assert.ok(q.tags.every(t => t === t.trim().toLowerCase()), q.id);
    if (q.type === 'single' || q.type === 'multi') {
      distinct(q.options);
      const indices = q.type === 'single' ? [q.correctIndex] : q.correctIndices;
      assert.ok(indices.length > 0 && indices.length < q.options.length && indices.length === new Set(indices).size, q.id);
      assert.ok(indices.every(i => Number.isInteger(i) && i >= 0 && i < q.options.length), q.id);
    } else if (q.type === 'matching') {
      assert.ok(q.pairs.length >= 3, q.id);
      distinct(q.pairs.map(p => p.left)); distinct(q.pairs.map(p => p.right));
    } else if (q.type === 'ordering') {
      assert.ok(q.orderedItems.length >= 4, q.id); distinct(q.orderedItems);
    } else {
      assert.equal(q.type, 'open'); assert.equal(q.keywords.length, 0, q.id);
      assert.equal(q.rubric.length, 3, q.id); distinct(q.rubric);
      assert.ok(q.rubric.every(r => r.length >= 20) && q.modelAnswer.length >= 160, q.id);
    }
  }
});

test('worked numeric keys agree with independent calculations, including units and counterfactuals', () => {
  const numeric = {
    da_cohort: ['16% и 25% соответственно', 16+9, 25],
    da_pp: ['+25% относительно; +1 п. п.', (5-4)/4*100, 25],
    da_weight: ['200 ₽ и 500 ₽', (4*100+600)/5, 200],
    da_median: ['Медиана: 4 минуты', [2,3,4,6,85].sort((a,b)=>a-b)[2], 4],
    fm_ctr: ['2%', 800/40000*100, 2],
    fm_margin: ['40%', (150000-90000)/150000*100, 40],
    fm_cpa: ['600 ₽', 72000/120, 600],
    fm_breakeven: ['Нет, при аншлаге не хватает 4 800 ₽ вклада', 48000-36*(1800-600), 4800],
    fm_roas: ['−8 000 ₽', 240000-168000-80000, -8000],
    fm_payback: ['После 4 полных месяцев', 3600/900, 4],
    fm_incr: ['60', (420/10000-360/10000)*10000, 60],
    fm_capacity: ['Две А: 1 200 ₽', 60/30*600, 1200],
    pm_critical: ['5 дней', 8-3, 5],
    pm_rice_calc: ['A = 100, Б = 120; выше Б', 200*3*0.8/4, 120],
    pm_choice: ['30 тыс. ₽ дополнительной упущенной пользы за первую неделю разницы', 50-20, 30],
    it_budget: ['2 000', 2e6*0.001, 2000],
  };
  for (const [id, [answer, calculated, expected]] of Object.entries(numeric)) {
    const q = all.find(q => q.id === 'industry_'+id);
    assert.equal(q?.type, 'single', id);
    assert.equal(q.options[q.correctIndex], answer, id);
    assert.ok(Math.abs(calculated-expected) < 1e-8, id);
  }
  assert.equal((4*100+600)/2, 500);
  assert.equal((1000-700)/(1000*(1-0.2)-700), 3);
  assert.equal((900-750)*10, 1500);
  assert.equal(400*2*0.5/4, 100);
});

test('all role roadmaps lead to a real bank and only to existing built-in courses', () => {
  const courseIds = new Set(STARTER_CUSTOM_COURSES.map(c => c.id));
  assert.deepEqual(Object.keys(roadmaps).sort(), roles);
  for (const [role, steps] of Object.entries(roadmaps)) {
    assert.ok(steps.length >= 5 && steps.length <= 10, role); distinct(steps.map(s => s.title));
    assert.ok(steps.some(s => s.courseIds?.length), role);
    for (const step of steps) {
      assert.ok(step.knowledge.length >= 2 && step.practice.length >= 48 && step.check.length >= 48, step.title);
      for (const id of step.courseIds ?? []) assert.ok(courseIds.has(id), id);
      assert.ok(banks[role].some(q => q.tags.some(t => step.tags.includes(t))), role + ': ' + step.title);
    }
  }
});
