import test from 'node:test';
import assert from 'node:assert/strict';
import { assessAnswer,assessCode,clearInterviewDraft,hasInterviewDraft,makeInterviewDraft,readInterviewDraft,
  readyToSubmit,saveInterviewDraft,shuffledIndices,summarizeInterview } from '../src/services/interviewSession.ts';
const open={id:'open',type:'open',competency:'Аргументация',rubric:['своё решение'],keywords:['продажи'],minWords:10};
const single={id:'single',type:'single',competency:'API',options:['A','B'],correctIndex:1};
const multi={id:'multi',type:'multi',competency:'API',options:['1','2','3'],correctIndices:[2,0]};
const order={id:'order',type:'ordering',competency:'API',orderedItems:['a','b','c']};
const matching={id:'matching',type:'matching',competency:'API',pairs:[{left:'a',right:'b'},{left:'c',right:'d'}]};
const code={id:'code',type:'code',competency:'Код',starterCode:'console.log(42)'};
const track={id:'test',title:'Проверка',questions:[open,single,multi,order,matching,code]};
test('open answer never earns a correctness verdict from length, keywords, or checked rubric',()=>{
  assert.equal(assessAnswer(open,{text:'продажи '.repeat(60),rubric:[0]}),'manual');
  assert.equal(assessAnswer(open,{text:'Краткий аргумент.'}),'manual');assert.equal(assessAnswer(open,{text:'  '}),undefined);
});
test('objective choices, ordering, and bijections require the full expected answer',()=>{
  assert.equal(assessAnswer(single,{selected:[0]}),'incorrect');assert.equal(assessAnswer(single,{selected:[1]}),'correct');
  assert.equal(assessAnswer(multi,{selected:[2]}),'incorrect');assert.equal(assessAnswer(multi,{selected:[0,2]}),'correct');
  for(let n=2;n<10;n++) { const a=shuffledIndices(n,'abc');assert.deepEqual(a,shuffledIndices(n,'abc'));assert.notDeepEqual(a,Array.from({length:n},(_,i)=>i));}
  assert.equal(assessAnswer(order,{}),'incorrect');assert.equal(assessAnswer(order,{order:[0,1,2]}),'correct');
  assert.ok(!readyToSubmit(matching,{pairs:{0:1}}));assert.equal(assessAnswer(matching,{pairs:{0:1,1:0}}),'incorrect');
  assert.equal(assessAnswer(matching,{pairs:{0:0,1:1}}),'correct');
});
test('only an executed checker with a defined result can produce a mark for code',()=>{
 const base={ok:true,exitCode:0,engine:'Fixture',stderr:'',stdout:'42',passedTest:true};
 assert.equal(assessAnswer(code,{text:'42'}),undefined);
 for(const verification of ['unavailable',undefined])assert.equal(assessCode({...base,verification}).verdict,'unavailable');
 assert.equal(assessCode({...base,verification:'executed',passedTest:undefined}).verdict,'unavailable');
 assert.equal(assessCode({...base,verification:'executed'}).verdict,'correct');
 assert.equal(assessCode({...base,verification:'executed',exitCode:1}).verdict,'incorrect');
 assert.equal(assessCode({...base,verification:'executed',passedTest:false}).verdict,'incorrect');
});
test('summary is a competency breakdown of objective evidence only, not a hire score',()=>{
 const d=makeInterviewDraft(track,'mock',1,100000);assert.equal(d.deadline,160000);
 assert.equal(summarizeInterview(track,d,'sid').scorePct,null);
 d.answers={single:{verdict:'correct'},multi:{verdict:'incorrect'},open:{verdict:'manual',rubric:[0]},order:{order:[2,1,0]},code:{verdict:'unavailable'}};
 const s=summarizeInterview(track,d,'sid',170000);
 assert.deepEqual([s.total,s.checked,s.correct,s.scorePct,s.manual,s.skipped,s.unavailable,s.durationSeconds],[6,2,1,50,1,2,1,60]);
 assert.deepEqual(s.missedQuestionIds,['multi']);assert.equal(s.competencies.find(x=>x.name==='API').checked,2);
});
test('drafts isolate learner+session, survive reload, and reject changed question queues or damaged data',()=>{
 const map=new Map();globalThis.localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const d=makeInterviewDraft(track,'practice',undefined,1000);d.index=2;d.answers={open:{text:'личный черновик',verdict:'correct',rubric:[0]},single:{selected:[18],verdict:'correct'},order:{order:[0,0]}};
 assert.ok(saveInterviewDraft('guest','s:a',d));assert.ok(hasInterviewDraft('guest','s:a'));assert.equal(readInterviewDraft('acct','s:a',track,'practice'),null);
 const r=readInterviewDraft('guest','s:a',track,'practice');assert.equal(r.answers.open.text,'личный черновик');assert.equal(r.answers.open.verdict,'manual');assert.equal(r.answers.single.verdict,undefined);assert.equal(r.answers.order.order,undefined);assert.equal(r.index,2);
 assert.equal(readInterviewDraft('guest','s:a',track,'mock'),null);assert.equal(readInterviewDraft('guest','s:a',{...track,questions:[...track.questions].reverse()},'practice'),null);
 map.set([...map.keys()][0],'{');assert.equal(readInterviewDraft('guest','s:a',track,'practice'),null);
 clearInterviewDraft('guest','s:a');assert.ok(!hasInterviewDraft('guest','s:a'));delete globalThis.localStorage;
});
