import test from 'node:test';
import assert from 'node:assert/strict';
import { getSubjectsForExam, getVariantSummaries, buildFullVariantTasks } from '../src/data/examCatalog.ts';
import {getLanguageExamFormat} from '../src/data/languageExamFormat.ts';
import { EXAM_STUDY_SOURCES, getExamTopics, topicAnswerMatches } from '../src/data/examTopics.ts';

test('23 original theory tracks and seven foreign-language section routes remain substantive and distinctly labeled',()=>{
  let tracks=0,positions=0,languageSectionTracks=0;
  const unique=new Set();
  for(const exam of ['ege','oge'])for(const subject of getSubjectsForExam(exam)){
    const lessons=getExamTopics(exam,subject.id),format=getLanguageExamFormat(exam,subject.id);
    if(format&&!lessons.length){languageSectionTracks++;assert.equal(format.sections.length,5);assert.deepEqual(format.sections.flatMap(s=>Array.from({length:s.to-s.from+1},(_,i)=>s.from+i)),Array.from({length:subject.totalTasks},(_,i)=>i+1));assert.ok(format.sections.every(s=>s.goal.length>20));continue;}
    tracks++;
    assert.ok(lessons.length>=7,exam+':'+subject.id);
    assert.equal(new Set(lessons.map(t=>t.id)).size,lessons.length);
    assert.deepEqual(lessons,getExamTopics(exam,subject.id));
    for(const t of lessons){
      positions++; unique.add(t);
      const label=exam+':'+subject.id+':'+t.id;
      assert.match(t.id,/^[a-z][a-z-]+$/,label);
      assert.ok(t.title.length>7&&t.theory.length>120,label);
      assert.ok(t.example.prompt.length>10&&t.example.solution.length>=7,label);
      assert.deepEqual(t.exercises.map(q=>q.level),['Базовый','Применение','Углубление'],label);
      for(const [i,q] of t.exercises.entries()){
        assert.ok(q.prompt.length>5&&q.explanation.length>=5,label);
        assert.equal(q.answer===null,i===2,label);
        if(q.alternatives){
          assert.equal(new Set(q.alternatives).size,q.alternatives.length,label);
          assert.equal(q.alternatives.filter(o=>topicAnswerMatches(o,q.answer,true)).length,1,label);
        }else if(q.answer!==null){
          assert.ok(topicAnswerMatches(q.answer,q.answer),label);
        }
      }
    }
  }
  assert.equal(tracks,23);assert.equal(languageSectionTracks,7);
  assert.ok(unique.size>=129&&positions>=221);
  assert.ok(getExamTopics('ege','math_prof').some(t=>t.id==='derivative'));
  assert.ok(!getExamTopics('oge','math').some(t=>t.id==='derivative'));
  assert.ok(getExamTopics('oge','russian').some(t=>t.id==='summary'));
});
test('answer checking preserves stress, genotypes and accepted decimal notation',()=>{
  assert.equal(topicAnswerMatches('звОнит','звонИт',true),false);
  assert.equal(topicAnswerMatches('Aa','AA',true),false);
  assert.equal(topicAnswerMatches('aa','AA',true),false);
  assert.equal(topicAnswerMatches('AA','AA',true),true);
  assert.equal(topicAnswerMatches(' 0,250 ','0.25'),true);
  assert.equal(topicAnswerMatches('−250','-250'),true);
  assert.equal(topicAnswerMatches('', '0'),false);
});
test('independent selected numeric checks on math, physics, chemistry, biology and geography lessons',()=>{
  const question=(exam,subject,id,index)=>getExamTopics(exam,subject).find(t=>t.id===id).exercises[index];
  const checks=[
    [question('ege','math_base','numbers',0),3/4+1/8],
    [question('ege','math_prof','derivative',1),Math.min(...[2,3,4].map(x=>x*x-2*x))],
    [question('ege','physics','electric',1),1/(1/10+1/10)],
    [question('ege','physics','motion',1),2*4*4/2],
    [question('ege','chemistry','moles',1),250*0.08],
    [question('oge','biology','genetics',1),100/4],
    [question('oge','geography','climate',0),24-(-8)],
    [question('ege','geography','regional-data',1),350-100],
  ];
  for(const [q,expected] of checks)assert.ok(topicAnswerMatches(String(expected),q.answer),q.prompt);
});
test('original practice variants remain distinct from authored theory and links are official references',()=>{
  for(const exam of ['ege','oge']){
    assert.ok(EXAM_STUDY_SOURCES[exam].documents.startsWith('https://fipi.ru/'));
    assert.ok(EXAM_STUDY_SOURCES[exam].navigator.startsWith('https://fipi.ru/'));
    for(const subject of getSubjectsForExam(exam)){
      for(const variant of getVariantSummaries(exam,subject.id)){
        assert.ok(variant.id.startsWith(exam+'_'+subject.id+'_mock2027_'));
        assert.equal(buildFullVariantTasks(exam,subject.id,variant).length,subject.totalTasks);
      }
    }
  }
});
