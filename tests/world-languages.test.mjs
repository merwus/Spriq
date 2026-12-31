import { WORLD_OTHER_LESSON_TOTALS } from '../src/components/languages/worldCourseTotals.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GERMAN_PACK } from '../src/data/languages/germanPack.ts';
import { FRENCH_PACK } from '../src/data/languages/frenchPack.ts';
import { SPANISH_PACK } from '../src/data/languages/spanishPack.ts';
import { CHINESE_PACK } from '../src/data/languages/chinesePack.ts';

const packs = [GERMAN_PACK, FRENCH_PACK, SPANISH_PACK, CHINESE_PACK];
function checkQuestion(q){
  assert.ok(q.prompt && q.explanation, q.id);
  assert.ok(q.options.length >= 2 && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length,q.prompt);
  assert.equal(new Set(q.options).size,q.options.length,q.prompt);
}
for (const p of packs) test(p.meta.name + ': заявленные уровни, входы, ключи и образцы', async () => {
  const claimed = new Set(p.meta.levels);
  assert.equal(p.units.reduce((n,u)=>n+u.lessons.length,0),WORLD_OTHER_LESSON_TOTALS[p.meta.id],'Lightweight catalog count');
  assert.deepEqual(new Set(p.units.map(u=>u.level)),claimed);
  for (const list of [p.dialogues,p.readings,p.writings,p.placement,p.themeVocab])
    assert.deepEqual(new Set(list.map(x=>x.level)),claimed);
  const legacy = JSON.parse(await readFile(new URL('../public'+p.vocabUrl,import.meta.url),'utf8'));
  const allIds = [...legacy,...p.themeVocab,...p.readings,...p.writings,...p.dialogues,...p.placement,...p.specialDrill,...p.units,...p.units.flatMap(u=>u.lessons),...p.units.flatMap(u=>u.lessons.flatMap(l=>l.exercises))].map(x=>x.id);
  assert.equal(new Set(allIds).size, allIds.length,'Collision in local progress or content IDs');
  for(const u of p.units){
    assert.ok(u.grammarGuide.length>=3,u.id);
    assert.ok(u.lessons.some(l=>l.id===u.id.replace('zh_hsk','zh_')+'_l1'),'Old lesson missing: '+u.id);
    assert.ok(u.lessons.length>=3);
    const formats=new Set();
    for(const l of u.lessons) {
      assert.ok(l.exercises.length>=3 && l.xp>0,l.id);
      for(const e of l.exercises){
        formats.add(e.type);assert.ok(e.explanation.trim() && e.prompt.trim(),e.id);
        if(['listen','choice'].includes(e.type)) checkQuestion(e);
        if(e.type==='listen')assert.ok(e.targetText,e.id);
        if(e.type==='speak')assert.ok(e.phrase && e.translationRu,e.id);
        if(e.type==='fill')assert.ok(e.answer && e.translationRu && e.sentence.includes('___'),e.id);
        if(e.type==='order')assert.ok(e.translationRu && e.tokens.length>=2 && e.tokens.every(Boolean),e.id);
        if(e.type==='match')for(const k of ['target','ru'])assert.equal(new Set(e.pairs.map(v=>v[k])).size,e.pairs.length,e.id);
      }
    }
    assert.equal(formats.size,6,u.id);
    const d=p.dialogues.find(x=>x.level===u.level && x.id.includes('_field_'));
    assert.equal(d.lines.length,4);assert.deepEqual(d.lines.map(x=>x.speaker),['A','B','A','B']);
    for(const l of d.lines)assert.ok(l.text && l.ru && (p.meta.id!=='zh'||l.reading));
    const reading=p.readings.find(x=>x.level===u.level && x.id.includes('_field_'));
    assert.ok(reading.text && reading.translationRu && reading.questions.length>=2 && reading.glossary.length>=2);
    if(p.meta.id==='zh' && ['HSK 1','HSK 2','HSK 3'].includes(u.level))assert.ok(reading.reading,reading.id);
  }
  for(const w of p.writings){
    const words=p.meta.id==='zh'?(w.modelAnswer.match(/\p{Script=Han}/gu)??[]).length:w.modelAnswer.trim().split(/\s+/).length;
    assert.ok(words>=w.minWords, w.id);
    assert.ok(w.targetKeywords.every(k=>w.modelAnswer.toLowerCase().includes(k.toLowerCase())), w.id);
    assert.ok(w.rubricChecklist.length>=2 && w.modelTranslationRu.trim(),w.id);
  }
  for(const r of p.readings)r.questions.forEach(checkQuestion);
  p.placement.forEach(checkQuestion);
  for(const w of p.themeVocab)assert.ok(w.topic && w.word && w.ru && w.example && w.exampleRu && (p.meta.id!=='zh'||w.reading), w.id);
});
