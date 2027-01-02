import test from 'node:test';
import assert from 'node:assert/strict';
import {getExamSpecification,getSubjectsForExam,getVariantSummaries,buildFullVariantTasks} from '../src/data/examCatalog.ts';
import {getLanguageExamFormat} from '../src/data/languageExamFormat.ts';
import {scoreAnswer,examKey,newRun,saveRun,readRun} from '../src/components/exams/examAttempt.ts';
import {archive,readLearning,recordPractice} from '../src/services/adaptiveExam.ts';

const tracks=[['ege','german','de-DE','nya'],['oge','german','de-DE','nya'],['ege','french','fr-FR','fya'],['oge','french','fr-FR','fya'],['ege','spanish','es-ES','iya'],['oge','spanish','es-ES','iya'],['ege','chinese','zh-CN','kya']];
function points(exam,subject,n){
  if(subject==='chinese')return ({1:6,10:6,11:4,28:8,29:12,30:5,31:7,32:8})[n]??1;
  return (exam==='ege'?({1:2,2:3,10:3,11:2,37:6,38:14,39:1,40:4,41:5,42:10}):({5:5,12:6,35:10,36:2,37:6,38:7}))[n]??1;
}
const positional=(exam,subject,n)=>subject==='chinese'?[1,10,11].includes(n):exam==='ege'?[1,2,10,11].includes(n):[5,12].includes(n);
const memory=()=>{const m=new Map();return {get length(){return m.size},key(i){return [...m.keys()][i]??null},getItem(k){return m.get(k)??null},setItem(k,v){m.set(k,v)}};};

test('seven foreign-language profiles follow independently confirmed 2027 FIPI per-slot maxima and separate section durations',()=>{
 let total=0,automatic=0,manual=0,partial=0,audio=0;
 for(const [exam,subject,locale,file] of tracks){
  const format=getLanguageExamFormat(exam,subject),spec=getExamSpecification(exam,subject),entry=getSubjectsForExam(exam).find(s=>s.id===subject);
  const lastWritten=subject==='chinese'?29:exam==='ege'?38:35,firstManual=subject==='chinese'?28:exam==='ege'?37:35;
  const listening=exam==='oge'?11:9;
  assert.ok(entry);
  assert.equal(spec.part1Count,lastWritten);
  assert.equal(spec.part2Start,lastWritten+1);
  assert.equal(spec.durationMinutes,format.writtenMinutes+format.oralMinutes);
  assert.equal(spec.maxPrimary,format.writtenMax+format.oralMax);
  assert.equal(spec.sourceUrl,'https://doc.fipi.ru/'+exam+'/demoversii-specifikacii-kodifikatory/2027/'+file+'_'+(exam==='ege'?'11':'9')+'_2027.zip');
  const variants=getVariantSummaries(exam,subject),stimuli=Array.from({length:spec.totalTasks},()=>new Set());
  assert.equal(variants.length,25);
  for(const v of variants){
    const tasks=buildFullVariantTasks(exam,subject,v);
    assert.equal(tasks.length,spec.totalTasks);
    assert.equal(tasks.filter(t=>t.part===1).length,lastWritten);
    assert.equal(tasks.filter(t=>t.part===2).length,format.oralTasks);
    assert.equal(tasks.filter(t=>t.part===1).reduce((s,t)=>s+t.maxPoints,0),format.writtenMax);
    assert.equal(tasks.filter(t=>t.part===2).reduce((s,t)=>s+t.maxPoints,0),format.oralMax);
    for(const t of tasks){
      const label=t.id,n=t.taskNumber;total++;
      assert.equal(t.maxPoints,points(exam,subject,n),label);
      assert.equal(t.part,n<=lastWritten?1:2,label);
      assert.equal(t.correctAnswer===null,n>=firstManual,label);
      stimuli[n-1].add(JSON.stringify([t.prompt,t.audioText??null,t.illustrationSvg??null,t.attachments??null]));
      if(n<=listening){assert.ok(t.audioText?.trim(),label+' listening recording');assert.ok(!t.prompt.includes(t.audioText),label+' complete recording text must not be visible in question');}
      if(t.audioText){audio++;assert.equal(t.audioLocale,locale,label)}
      if(t.correctAnswer===null){
        manual++;assert.ok(t.manualReason?.trim(),label);
        assert.deepEqual(scoreAnswer(t,'Synthetic answer for manual scoring'),{status:'manual',points:0,pending:t.maxPoints},label);
      }else{
        automatic++;assert.equal(scoreAnswer(t,t.correctAnswer).points,t.maxPoints,label);
        assert.equal(scoreAnswer(t,'').status,'empty',label);
        if(t.options){const options=t.options,key=t.correctAnswer;assert.ok(options.includes(key)||/^[1-9]$/.test(key)&&Number(key)<=options.length,label);}
      }
      if(positional(exam,subject,n)){
        partial++;assert.equal(t.scoring,'positional',label);
        const key=t.correctAnswer,changed=(key[0]==='9'?'8':'9')+key.slice(1);
        assert.match(key,/^\d+$/,label);
        assert.equal(scoreAnswer(t,changed).points,t.maxPoints-1,label);
        assert.equal(scoreAnswer(t,key+'1').points,0,label);
      } else assert.notEqual(t.scoring,'positional',label);
    }
  }
  assert.ok(stimuli.every(s=>s.size===25),exam+':'+subject+' repeated stimuli');
 }
 assert.equal(total,6800);assert.equal(manual,875);assert.equal(automatic,total-manual);assert.equal(partial,525);assert.ok(audio>=1725);
 assert.equal(getExamSpecification('oge','chinese'),undefined);
 assert.ok(!getSubjectsForExam('oge').some(s=>s.id==='chinese'));
 console.log({newTaskPositions:total,automatic,manual,partial,audio});
});

test('each new subject journals and stores separate learner/variant/number practice without altering old IDs',()=>{
 const store=memory();
 for(const [exam,subject] of tracks){
   const variant=getVariantSummaries(exam,subject)[24],tasks=buildFullVariantTasks(exam,subject,variant),manual=tasks.at(-1),first=tasks[0];
   const start=newRun(10000,null),run={...start,ended:11000,answers:{[first.taskNumber]:first.correctAnswer,[manual.taskNumber]:'Self-review evidence'}};
   const key=examKey('account:99',exam,'mock:'+variant.id);
   assert.equal(saveRun(store,key,null,run).state,'saved');
   assert.equal(readRun(store.getItem(key)).answers[manual.taskNumber],'Self-review evidence');
   assert.equal(store.getItem(examKey('guest',exam,'mock:'+variant.id)),null);
   assert.ok(archive('account:99',variant,tasks,run,store));
   assert.ok(recordPractice('account:99',variant,first,first.correctAnswer,'drill',undefined,10000,store));
 }
 const state=readLearning('account:99',store);
 assert.equal(state.attempts.length,7);assert.equal(state.practices.length,7);
 assert.equal(readLearning('guest',store).attempts.length,0);
 assert.equal(getVariantSummaries('ege','english')[0].id,'ege_english_mock2027_v1');
});
