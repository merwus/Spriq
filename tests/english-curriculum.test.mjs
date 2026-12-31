import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ENGLISH_UNITS, CEFR_ORDER, TOTAL_ENGLISH_LESSONS, PLACEMENT_TEST_QUESTIONS } from '../src/data/englishCourseData.ts';
import { ENGLISH_UNITS_A } from '../src/data/englishUnitsA.ts';
import { ENGLISH_UNITS_BC } from '../src/data/englishUnitsBC.ts';
import { ENGLISH_SCENARIOS } from '../src/data/englishScenarios.ts';
import { ENGLISH_DIALOGUES } from '../src/data/englishDialogues.ts';
import { ENGLISH_WRITINGS, ENGLISH_READINGS, ENGLISH_SPEAKING_LESSONS } from '../src/data/languages/englishExtraContent.ts';
import { englishLevelInventory, ENGLISH_MANIFEST_FALLBACK } from '../src/services/englishVocabLoader.ts';
import { getEnglishSrsSummary, nextEnglishReview } from '../src/services/englishSrs.ts';
import { buildDynamicVocabSession } from '../src/services/englishSessionGenerator.ts';
import { evaluateTypedEnglish } from '../src/data/englishTypes.ts';
import { englishLexicalContext } from '../src/data/englishLexicalQuality.ts';

test('English curriculum keeps legacy IDs, order and saved exercise references at seven levels', () => {
  const bases = [...ENGLISH_UNITS_A,...ENGLISH_UNITS_BC];
  assert.deepEqual(ENGLISH_UNITS.map(u=>u.cefr), CEFR_ORDER);
  assert.equal(TOTAL_ENGLISH_LESSONS,50);
  const ids=new Set();
  for (const [i,u] of ENGLISH_UNITS.entries()) {
    const base=bases[i], speaking=ENGLISH_SPEAKING_LESSONS.find(x=>x.cefr===u.cefr).lesson;
    assert.equal(base.id,u.id);
    const prior=[...base.lessons,speaking];
    assert.deepEqual(u.lessons.slice(0,prior.length).map(x=>x.id),prior.map(x=>x.id));
    for (const [j,l] of u.lessons.entries()) {
      if(prior[j]) assert.deepEqual(l.exercises.slice(0,prior[j].exercises.length).map(x=>x.id),prior[j].exercises.map(x=>x.id));
      for(const ex of l.exercises){
        assert.ok(!ids.has(ex.id), ex.id);ids.add(ex.id);
        assert.ok(ex.prompt?.trim() && ex.explanation?.trim(), ex.id);
        if ('correctIndex' in ex) {
          assert.ok(ex.correctIndex>=0 && ex.correctIndex<ex.options.length,ex.id);
          assert.equal(new Set(ex.options).size,ex.options.length,ex.id);
        }
      }
      if(j<base.lessons.length) assert.ok(l.exercises.some(e=>e.id===l.id+'_transfer'), l.id);
    }
    const cap=u.lessons.at(-2);assert.match(cap.id,/_case$/);
    const source=u.lessons.at(-1);assert.match(source.id,/^en_sources_/);assert.equal(source.exercises.length,4);
    assert.ok(cap.exercises.some(e=>e.type==='listen' && e.audioText));
    assert.ok(u.grammarGuide.every(r=>r.examples.length && r.explanation));
    assert.ok(u.vocab.every(w=>w.translation && w.exampleRu && w.example));
  }
});
test('all levels have distinct written genres, bilingual dialogue, reading keys and writable model answers',()=>{
 for (const level of CEFR_ORDER) {
   const read=ENGLISH_READINGS.filter(x=>x.level===level), write=ENGLISH_WRITINGS.filter(x=>x.level===level), talk=ENGLISH_DIALOGUES.filter(x=>x.cefr===level);
   assert.ok(read.length>=3 && write.length>=3 && talk.length>=2,level);
   assert.ok(new Set(read.map(x=>x.genre)).size>=2,level);
   for(const r of read) {
      assert.ok(r.glossary.length>=2 && r.translationRu && r.questions.length>=1);
      for(const q of r.questions){assert.ok(q.explanation && q.options[q.correctIndex]);assert.equal(q.options.length,new Set(q.options).size);}
   }
   for(const w of write){
     assert.ok(w.rubricChecklist.length>=3, w.id);
     assert.ok(w.modelAnswer.trim().split(/\s+/).length>=w.minWords, w.id+' sample is too short');
     assert.ok(w.modelTranslationRu && w.targetKeywords.every(k=>w.modelAnswer.toLowerCase().includes(k.toLowerCase())),w.id);
   }
   const scenario = ENGLISH_SCENARIOS.find(s=>s.level===level);
   assert.ok(scenario.lines.length>=6 && scenario.questions.length>=3 && scenario.review);
   assert.ok(talk.every(t=>t.lines.every(l=>l.en.trim() && l.ru.trim())),level);
 }
 for(const pack of [ENGLISH_READINGS,ENGLISH_WRITINGS,ENGLISH_DIALOGUES]) assert.equal(new Set(pack.map(x=>x.id)).size,pack.length);
});
test('dictionary retains all indexed entries, never supplies known slot filler to learners, and corrects examples in context',()=>{
 const ids=new Set();let suppressed=0;const actualManifest=JSON.parse(fs.readFileSync(new URL('../public/data/vocab/en_manifest.json',import.meta.url)));assert.deepEqual(actualManifest,ENGLISH_MANIFEST_FALLBACK);
 for(const level of CEFR_ORDER){
  const rows=JSON.parse(fs.readFileSync(new URL('../public/data/vocab/en_'+level.toLowerCase()+'.json',import.meta.url),'utf8'));
  const catalog=englishLevelInventory(rows,level), meta=actualManifest.levels[level];
  assert.equal(catalog.length, meta.count,level);assert.equal(catalog.filter(x=>x.example).length,meta.withExamples,level);
  assert.deepEqual(catalog.slice(0,rows.length).map(x=>x.id),rows.map(x=>x.id));
  for(const row of rows){assert.ok(!ids.has(row.id),row.id);ids.add(row.id);const c=englishLexicalContext(row);
   assert.ok(c.translation,row.id);if(row.e && !c.example)suppressed++;
   if(row.id==='b2_1431'){assert.equal(c.translation,'охапка');assert.match(c.example,/towels/);}
   if(row.id==='a1_1100') assert.match(c.example,/skirt/);
   if(row.id==='c1_0022') assert.equal(c.translation,'тяжёлый, изматывающий');
   assert.doesNotMatch(c.example,/The mentor used a concrete .+ example to clarify the rule/);
  }
 }
 assert.equal(ids.size,8501);assert.equal(suppressed,3722);
});

test('translation recall, exact grammar and spaced review do not award unrelated work',()=>{
 const keys=['are','an','Does he work here?','at / on','see','shorter','since','had',"can't have",'на самом деле','Never have I witnessed such calm.','be','Much','негласный / молчаливый'];
 assert.deepEqual(PLACEMENT_TEST_QUESTIONS.map(q=>q.options[q.correctIndex]),keys);
 assert.equal(new Set(PLACEMENT_TEST_QUESTIONS.map(q=>q.correctIndex)).size,4);
 assert.equal(evaluateTypedEnglish('work','works',[],false).ok,false);
 assert.equal(evaluateTypedEnglish('WORKS!','works',[],false).ok,true);
 const pool=ENGLISH_UNITS[0].vocab;
 const mk=(dueDate)=>({status:'review',dueDate,lapses:1,reps:2,ease:2,interval:4,lastQuality:4});
 const records={[pool[0].id]:mk('2000-01-01'),[pool[1].id]:mk('2099-01-01'),v_c2_1:mk('2000-01-01')};
 assert.equal(getEnglishSrsSummary(records,'A0').due,1);
 assert.equal(getEnglishSrsSummary(records,'C2').due,1);
 assert.deepEqual(nextEnglishReview(records,'C2'),{level:'C2',due:1});
 assert.deepEqual(nextEnglishReview(records,'B1'),{level:'A0',due:1});
 const due=buildDynamicVocabSession('srs_review','A0',pool,records,new Set()).exercises;
 assert.equal(due.length,1);assert.equal(due[0].vocabId,pool[0].id);
 assert.equal(buildDynamicVocabSession('srs_review','A0',pool,{},new Set()).exercises.length,0);
 assert.equal(buildDynamicVocabSession('new_words','A0',pool,{},new Set(pool.map(x=>x.id))).exercises.length,0);
});
