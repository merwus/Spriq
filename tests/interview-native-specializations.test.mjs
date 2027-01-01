import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { IT_NATIVE_SPECIALIZATIONS as tracks } from '../src/data/interviewSpecializationsNative.ts';
import { INTERVIEW_NATIVE_ROADMAPS as roadmaps } from '../src/data/interviewNativeRoadmaps.ts';

// Resolve curriculum modules the same way as Vite in this isolated test process.
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const { PROGRAMMING_LANGUAGES } = await import('../src/data/programmingCurriculum.ts');
const levels = ['Junior','Middle','Senior'];

test('four native specializations: unique route-scoped IDs, unique prompts, no fake browser-code execution', () => {
  assert.deepEqual(tracks.map(t=>t.id), ['it_go','it_rust','it_cpp','it_java']);
  assert.deepEqual(new Set(Object.keys(roadmaps)), new Set(tracks.map(t=>t.id)));
  const qs=tracks.flatMap(t=>t.questions);
  assert.equal(qs.length,108);
  assert.equal(new Set(qs.map(q=>q.id)).size,qs.length);
  assert.equal(new Set(qs.map(q=>q.prompt)).size,qs.length);
  for(const t of tracks) for(const q of t.questions) {
    assert.ok(q.id.startsWith(t.id+'_'),q.id);
    assert.ok(q.prompt.trim().length>34&&q.explanation.trim().length>35,q.id);
    assert.ok(q.tags.includes(t.title)&&q.tags.includes(q.competency),q.id);
    assert.notEqual(q.type,'code',q.id);
  }
});
for(const t of tracks){
  test(t.title+' | balanced levels; valid closed keys and case-specific open assessment',()=>{
    for(const level of levels) {
      const qs=t.questions.filter(q=>q.level===level);
      assert.equal(qs.length,9,level);
      assert.ok(qs.some(q=>q.type==='open'),level);
      assert.ok(qs.some(q=>q.type!=='open'),level);
    }
    const singles=t.questions.filter(q=>q.type==='single');
    assert.equal(new Set(singles.map(q=>q.correctIndex)).size,3);
    const rubrics=new Set();
    for(const q of t.questions){
      if(q.type==='single'||q.type==='multi'){
        assert.equal(new Set(q.options).size,q.options.length,q.id);
        const keys=q.type==='single'?[q.correctIndex]:q.correctIndices;
        assert.ok(keys.length>0&&keys.length<q.options.length,q.id);
        assert.equal(new Set(keys).size,keys.length,q.id);
        assert.ok(keys.every(i=>Number.isInteger(i)&&i>=0&&i<q.options.length),q.id);
      }else if(q.type==='matching'){
        assert.ok(q.pairs.length>=3,q.id);
        for(const key of ['left','right']) assert.equal(new Set(q.pairs.map(row=>row[key])).size,q.pairs.length,q.id);
      }else{
        assert.equal(q.type,'open',q.id);
        assert.ok(q.modelAnswer.length>140,q.id);
        assert.equal(new Set(q.rubric).size,3,q.id);
        assert.ok(!rubrics.has(q.rubric.join(' ')),q.id);
        rubrics.add(q.rubric.join(' '));
      }
    }
    const manual=t.questions.filter(q=>q.type==='open'&&q.manualCode);
    assert.equal(manual.length,2);
    for(const q of manual){
      assert.equal(q.manualCode.lang,t.id.slice(3),q.id);
      assert.ok(q.manualCode.starterCode.includes('TODO'),q.id);
      assert.ok(!q.modelAnswer.includes(q.manualCode.starterCode),q.id);
      assert.match(q.prompt,/сверя|ручная|вручную/i,q.id);
    }
  });
  test(t.title+' | ordered preparation, actual language curriculum links and question tags',()=>{
    const curriculum=PROGRAMMING_LANGUAGES.find(l=>l.id===t.id.slice(3));
    const validTopics=new Set(curriculum.topics.map(x=>x.id));
    const validTags=new Set(t.questions.flatMap(q=>q.tags));
    const stages=roadmaps[t.id];
    assert.equal(stages.length,6);
    assert.equal(new Set(stages.map(s=>s.title)).size,stages.length);
    for(const s of stages){
      assert.ok(s.knowledge.length>=2&&s.practice.length>=70&&s.check.length>=50,s.title);
      assert.ok(s.topicIds.length>=2,s.title);
      for(const id of s.topicIds) assert.ok(validTopics.has(id),t.id+' → '+id);
      for(const tag of s.tags) assert.ok(validTags.has(tag),t.id+' → '+tag);
    }
  });
}
