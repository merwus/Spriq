import test from 'node:test';
import assert from 'node:assert/strict';
import { completeExamRun,newRun,scoreAnswer } from '../src/components/exams/examAttempt.ts';
import { topicAnswerMatches } from '../src/data/examTopics.ts';
import { getSubjectsForExam,getVariantSummaries,buildFullVariantTasks } from '../src/data/examCatalog.ts';
import { mergeDigitalDraft,freshWork,series,makeArtifact,parseWork } from '../src/data/digitalSkills.ts';
import { readLearning,recordPractice,validPlan,dayKey } from '../src/services/adaptiveExam.ts';
import { sprikiReviewKey,readSprikiResults,scheduleSprikiReview } from '../src/services/sprikiReview.ts';
import { FINANCE_BANK } from '../src/data/sprikiBanks.ts';
import { submitFeedback } from '../src/services/api.ts';

test('submission after the exact deadline is expired even between interval ticks; a completed attempt is immutable',()=>{
  const r={...newRun(100000,1),answers:{1:'12'}};
  assert.equal(completeExamRun(r,159999).expired,false);
  for(const now of [160000,160001,500000]){
    const done=completeExamRun(r,now);
    assert.equal(done.ended,160000);assert.equal(done.expired,true);assert.equal(done.revision,1);
    assert.equal(done.answers[1],'12');assert.deepEqual(completeExamRun(done,600000),done);
  }
  assert.equal(completeExamRun(newRun(100000,null),250000).ended,250000);
});

test('thematic numerical answers never coerce large integers or strip leading code zeroes',()=>{
  assert.equal(topicAnswerMatches('123456789012345679','123456789012345678'),false);
  assert.equal(topicAnswerMatches('1','001'),false);
  assert.equal(topicAnswerMatches('1,50','1.5'),true);
  assert.equal(topicAnswerMatches(' +2,000 ','2'),true);
  assert.equal(topicAnswerMatches('',''),false);
});

test('all displayed mock choices have a reachable keyed answer; correct key earns exact max',()=>{
  let checked=0,languageChoices=0;
  for(const exam of ['ege','oge'])for(const subject of getSubjectsForExam(exam))for(const variant of getVariantSummaries(exam,subject.id))for(const task of buildFullVariantTasks(exam,subject.id,variant)){
    if(task.correctAnswer!==null)assert.equal(scoreAnswer(task,task.correctAnswer).points,task.maxPoints,task.id);
    if(task.options?.length){
      const indexed=!task.options.includes(task.correctAnswer??'')&&/^\d+$/.test(task.correctAnswer??'')&&Number(task.correctAnswer)<=task.options.length;
      assert.ok(task.options.some((option,i)=>scoreAnswer(task,indexed?String(i+1):option).status==='correct'),task.id);
      if(['german','french','spanish','chinese'].includes(subject.id))languageChoices++;else checked++;
    }
  }
  assert.equal(checked,800);assert.ok(languageChoices>=7*25);
});

test('multiple unsaved workshop fields survive another edit and independent concurrent updates; same-field conflict is explicit',()=>{
  const base=freshWork(),draft={...base,finding:'Первое несохранённое поле',limit:'Второе несохранённое поле'};
  const dirty=new Set(['finding','limit']);
  const merged=mergeDigitalDraft(base,draft,{...base,chartTitle:'Изменено в другой вкладке'},dirty);
  assert.deepEqual(merged.conflicts,[]);assert.equal(merged.work.finding,draft.finding);assert.equal(merged.work.limit,draft.limit);
  assert.equal(merged.work.chartTitle,'Изменено в другой вкладке');
  const conflict=mergeDigitalDraft(base,draft,{...base,finding:'Конкурирующий текст'},dirty);
  assert.deepEqual(conflict.conflicts,['finding']);assert.equal(conflict.work.finding,draft.finding);
  assert.equal(parseWork(JSON.stringify({...base,verdicts:[['yes'],'no','unknown']})),null);
});

test('no known visitors is not a measured zero-percent attendance',()=>{
  const w={...freshWork(),metric:'rate',included:freshWork().included.map(()=>false)};
  assert.deepEqual(series(w).map(x=>x.rate),[null,null]);
  const html=makeArtifact(w,'data');
  assert.match(html,/Нет данных/);assert.doesNotMatch(html,/<meter /);assert.doesNotMatch(html,/0\.0%/);
});

const mem=()=>{const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
test('journal duplicate IDs, impossible partial credit and mismatched storage IDs cannot inflate evidence',()=>{
  const s=mem(),exam='oge',subject='math',v=getVariantSummaries(exam,subject)[0],task=buildFullVariantTasks(exam,subject,v).find(t=>t.correctAnswer);
  assert.ok(recordPractice('guest',v,task,task.correctAnswer,'drill',undefined,100000,s));
  const k=s.key(0),v0=JSON.parse(s.getItem(k));
  s.setItem(k,JSON.stringify({...v0,item:{...v0.item,points:task.maxPoints+1}}));
  assert.equal(readLearning('guest',s).practices.length,0);
  s.setItem(k,JSON.stringify(v0));s.setItem('spriq_private_v1:'+JSON.stringify(['guest','practice-event','different-key']),JSON.stringify(v0));
  assert.equal(readLearning('guest',s).practices.length,1);
  const plan={v:1,exam,subject,name:'Математика',target:'',deadline:dayKey(new Date(2027,1,1)),minutes:15,days:[1],intervals:[1,3,7],snooze:null};
  assert.ok(validPlan(plan));assert.ok(!validPlan({...plan,days:[1,1]}));assert.ok(!validPlan({...plan,sessions:[]}));
});

test('Spriki lessons: guest history is not inherited by a signed-in learner and malformed scores are ignored',()=>{
  const s=mem(),sizes=new Map([['lesson',3]]),valid=scheduleSprikiReview(undefined,3,3,100000);
  s.setItem(sprikiReviewKey('guest'),JSON.stringify({lesson:valid}));
  assert.deepEqual(readSprikiResults('guest',sizes,s),{lesson:valid});
  for(const scope of ['account:1','account:2'])assert.deepEqual(readSprikiResults(scope,sizes,s),{});
  s.setItem(sprikiReviewKey('account:1'),JSON.stringify({lesson:{...valid,score:4}}));
  assert.deepEqual(readSprikiResults('account:1',sizes,s),{});
  s.setItem(sprikiReviewKey('account:1'),JSON.stringify({lesson:valid}));
  assert.deepEqual(readSprikiResults('account:1',sizes,s),{lesson:valid});assert.deepEqual(readSprikiResults('account:2',sizes,s),{});
});

test('finance ROI no longer subtracts expenses twice; conditional tax example and net debt have exact answers',()=>{
  const get=id=>FINANCE_BANK.find(q=>q.id===id);
  const roi=get('fn_30');assert.match(roi.question,/до вычета рекламных расходов/);
  assert.equal(roi.options[roi.correctIndex],(60000-40000)/40000*100+'%');
  const deduction=get('fn_36');assert.equal(deduction.options[deduction.correctIndex],'2 600 руб.');
  assert.match(get('fn_50').question,/финансовый долг/);
});
test('feedback is confirmed only by successful response with backend ok=true',async()=>{
 const original=globalThis.fetch;
 try{
  for(const [status,body,expected] of [[503,{ok:true},false],[200,{ok:false},false],[200,{},false],[200,{ok:true},true]]){
    globalThis.fetch=async (url,options)=>{assert.equal(url,'/api/feedback');assert.deepEqual(JSON.parse(options.body),{module:'spriki_math',itemId:'synthetic',message:'test'});return Response.json(body,{status});};
    assert.equal(await submitFeedback('spriki_math','synthetic','test'),expected);
  }
  globalThis.fetch=async()=>{throw Error('offline');};
  assert.equal(await submitFeedback('spriki_math','synthetic','test'),false);
 }finally{globalThis.fetch=original;}
});
