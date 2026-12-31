import test from 'node:test';
import assert from 'node:assert/strict';
import { SPRIKI_LESSONS } from '../src/data/sprikiLessons.ts';

test('five Spriki courses contain original scaffolded lesson content', () => {
  const counts = {math:27,logic:10,finance:8,blitz:6,games:6};
  assert.equal(SPRIKI_LESSONS.length,57);
  assert.equal(new Set(SPRIKI_LESSONS.map(l=>l.id)).size,57);
  for (const [area,count] of Object.entries(counts)) assert.equal(SPRIKI_LESSONS.filter(l=>l.area===area).length,count);
  for (const lesson of SPRIKI_LESSONS) {
    assert.ok(lesson.goals.length >= 2 && lesson.theory.length >= 3,lesson.id);
    assert.ok(lesson.theory.every(t=>t.length>=30),lesson.id);
    assert.ok(lesson.example && lesson.solution && lesson.transfer.prompt && lesson.transfer.solution,lesson.id);
    assert.equal(lesson.questions.length,2,lesson.id);
    for(const q of lesson.questions){
      assert.equal(q.options.length,4,lesson.id);
      assert.equal(new Set(q.options).size,4,lesson.id);
      assert.ok(q.correctIndex>=0&&q.correctIndex<q.options.length,lesson.id);
      assert.ok(q.explanation.length>=10,lesson.id);
    }
  }
});
test('four mathematics levels are represented and drills cover all topics',()=>{
  const counts = new Map();
  for(const l of SPRIKI_LESSONS.filter(l=>l.area==='math')) counts.set(l.group,(counts.get(l.group)??0)+1);
  assert.deepEqual([...counts.values()],[6,6,7,8]);
  const answers=Object.fromEntries(SPRIKI_LESSONS.map(l=>[l.id,l.questions.map(q=>q.options[q.correctIndex])]));
  assert.deepEqual(answers.m02,['645','344']);
  assert.deepEqual(answers.m15,['−31','(3,1)']);
  assert.deepEqual(answers.m23,['2×4','0']);
  assert.deepEqual(answers.f05,['1 600','все обязательные выплаты и условия']);
});

test('Spriki review extends only successful delayed recall and resets after mistakes', async () => {
  const { scheduleSprikiReview: schedule, SPRIKI_REVIEW_DAY: DAY } = await import('../src/services/sprikiReview.ts');
  const first = schedule(undefined, 2, 2, 1000);
  assert.equal(first.dueAt, 1000 + 2 * DAY);
  const early = schedule(first, 2, 2, 2000);
  assert.equal(early.dueAt, first.dueAt);
  assert.equal(early.reviews, 1);
  const due = schedule(early, 2, 2, first.dueAt);
  assert.equal(due.dueAt, first.dueAt + 4 * DAY);
  const failed = schedule(due, 1, 2, due.dueAt);
  assert.equal(failed.reviews, 0);
  assert.equal(failed.dueAt, due.dueAt + DAY);
  const recovered = schedule(failed, 2, 2, failed.dueAt);
  assert.equal(recovered.reviews, 1);
});
