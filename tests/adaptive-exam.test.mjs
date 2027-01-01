import test from 'node:test';
import assert from 'node:assert/strict';
import {getVariantSummaries,buildFullVariantTasks} from '../src/data/examCatalog.ts';
import {skillTag,archive,evidence,recordPractice,readLearning,observations,skillRows,savePlan,validPlan,upcomingWeek,nextStep,dayKey,dayAfter} from '../src/services/adaptiveExam.ts';
import {choosePractice} from '../src/services/adaptivePractice.ts';
import {newRun} from '../src/components/exams/examAttempt.ts';
const mem=()=>{const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const exam='ege',subject='informatics',sets=getVariantSummaries(exam,subject),make=i=>buildFullVariantTasks(exam,subject,sets[i]),t1=make(0),t2=make(1);
const base=new Date(2027,0,1,12).getTime(),day=86400000,today=dayKey(new Date(base));
const plan={v:1,exam,subject,name:'Информатика',target:'85 баллов',deadline:dayAfter(today,31),minutes:30,days:[1,3,5],intervals:[1,3,7],snooze:null};
test('same paper number ≠ same objective; exam number selector stays broad',()=>{
 const count=skillTag(exam,subject,t1[22]),path=skillTag(exam,subject,t2[22]);
 assert.notEqual(count.id,path.id);assert.equal(count.curated,true);assert.equal(t1[22].taskNumber,t2[22].taskNumber);
 const err={...evidence(exam,subject,t1[22],'999999'),at:base,paper:1};
 const row=skillRows([err])[0],choices=choosePractice(exam,subject,[err],row,new Set(),base);
 assert.equal(choices.length,3);assert.ok(choices.every(q=>q.tag.id===count.id&&q.variant.number%2===1&&q.task.id!==t1[22].id));
 assert.equal(choosePractice(exam,subject,[],null)[0].task.id,t1[22].id);
});
test('new data from the same template is practice, not verified transfer; delayed checked answer from new form is stronger evidence',()=>{
 const first={...evidence(exam,subject,t1[22],'-99'),at:base,paper:1},err=skillRows([first])[0];
 const [same]=choosePractice(exam,subject,[first],err,new Set(),base);
 const sameRight={...evidence(exam,subject,same.task,same.task.correctAnswer,same.tag),at:base,paper:same.variant.number};
 const r=skillRows([first,sameRight])[0];assert.equal(r.stage,1);assert.equal(r.due,dayAfter(today,1));assert.equal(r.transfer,false);
 const [transfer]=choosePractice(exam,subject,[first,sameRight],r,new Set(),base+day);
 assert.notEqual(transfer.tag.family,r.sample.skill.family);assert.equal(transfer.tag.id,err.tag.id);
 const delayed={...evidence(exam,subject,transfer.task,transfer.task.correctAnswer,transfer.tag),at:base+day,paper:transfer.variant.number};
 const rr=skillRows([first,sameRight,delayed])[0];assert.equal(rr.transfer,true);assert.equal(rr.due,dayAfter(today,4));
 const repeated=skillRows([first,sameRight,{...sameRight,at:base+day}])[0];assert.equal(repeated.transfer,false);assert.equal(repeated.stage,1);
});
test('independent counting and shortest path transfer answers check against exhaustive small board routes and leg combinations',()=>{
 for(const t of [t1[22],t2[22]]){
  const first={...evidence(exam,subject,t,'-99'),at:base,paper:1},r=skillRows([first])[0],seen=new Set();
  for(let n=1;n<=12;n++){
   const [q]=choosePractice(exam,subject,[first],r,seen,base+day);assert.notEqual(q.tag.family,r.tag.family);seen.add(q.task.id);
   let exact=0;
   if(t===t1[22]){const finish=4+n+3+n%3,via=4+n;function walk(i,hit){if(i>finish||i===finish-1)return;if(i===finish){if(hit)exact++;return}walk(i+1,hit||i===via);walk(i+2,hit||i===via)}walk(0,false);}
   else{const [a,b,c,d,f,g]=[3+n%7,2+n,5+n%3,4+n%5,2+n%4,3+n%2];exact=Math.min(a+b+d,a+b+f+g,c+d,c+f+g);}
   assert.equal(Number(q.task.correctAnswer),exact);
  }
  assert.equal(choosePractice(exam,subject,[first],r,seen,base+day)[0].tag.family,r.tag.family);
 }
});
test('archive is append-only, idempotent and scoped; pending manual and skipped items are not inferred mistakes',()=>{
 const s=mem(),v=getVariantSummaries('oge','math')[0],ts=buildFullVariantTasks('oge','math',v),m=ts.find(t=>!t.correctAnswer),a=ts.find(t=>t.correctAnswer),run={...newRun(base,null),ended:base+100,answers:{[a.taskNumber]:a.correctAnswer,[m.taskNumber]:'Мой разбор'}};
 assert.equal(archive('account:2',v,ts,run,s),true);assert.equal(archive('account:2',v,ts,run,s),true);assert.equal(s.length,1);
 assert.ok(archive('account:2',v,ts,{...run,answers:{}},s));assert.equal(readLearning('account:2',s).attempts[0].items.find(e=>e.number===m.taskNumber).input,'Мой разбор');
 assert.ok(archive('account:2',v,ts,{...newRun(base,null),ended:base+300,answers:{}},s));assert.equal(s.length,2);
 const state=readLearning('account:2',s),obs=observations(state,'oge','math'),rows=skillRows(obs);
 assert.equal(obs.filter(o=>o.status==='manual')[0].pending,m.maxPoints);assert.equal(rows.length,1);assert.equal(rows[0].errors,0);
 assert.equal(readLearning('account:1',s).attempts.length,0);assert.equal(readLearning('guest',s).attempts.length,0);
});
test('keyed drills and plan use isolated scopes, interval editing, week overrides, postponed day and deadline',()=>{
 const s=mem();assert.ok(validPlan(plan));assert.ok(!validPlan({...plan,deadline:'2027-02-31'}));assert.ok(!validPlan({...plan,intervals:[0,1,5]}));
 assert.ok(savePlan('guest',plan,s));assert.equal(readLearning('account:1',s).plan,null);
 assert.equal(nextStep(readLearning('guest',s),plan,today).kind,'diagnosis');
 recordPractice('guest',sets[0],t1[22],'-99','drill',undefined,base,s);const state=readLearning('guest',s);
 assert.equal(nextStep(state,plan,today).kind,'review');assert.equal(nextStep(state,{...plan,sessions:{[today]:'mock'}},today).kind,'mock');
 const w=upcomingWeek({...plan,days:[0,1,2,3,4,5,6],sessions:{[dayAfter(today,2)]:'rest'},snooze:dayAfter(today,1),deadline:dayAfter(today,3)},today);
 assert.deepEqual(w.map(x=>x.active),[false,true,false,true,false,false,false]);assert.equal(readLearning('account:1',s).practices.length,0);
});
test('corrupt journal and non-evidence are isolated without false mastery',()=>{
 const s=mem();s.setItem('spriq_private_v1:'+JSON.stringify(['guest','attempt','damaged']),'{bad');
 s.setItem('spriq_private_v1:'+JSON.stringify(['guest','practice-event','damaged']),'{"v":1}');assert.deepEqual(readLearning('guest',s),{attempts:[],practices:[],plan:null});
 for(const st of ['empty','manual'])assert.deepEqual(skillRows([{...evidence(exam,subject,t1[0],''),status:st,at:base,paper:1}]),[]);
});
