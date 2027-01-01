import test from 'node:test';
import assert from 'node:assert/strict';
import {freshWork,digitalKey,parseWork,series,activeRows,rowFormula,formulaWorks,checkStep,makeCsv,makeArtifact,claims} from '../src/data/digitalSkills.ts';
import {buildOgeLiterature} from '../src/data/ogeLiterature.ts';
import {getPilot,answerPilot,pilotLanguages,fipiPacket} from '../src/data/examLanguagePilots.ts';
test('formula workbench evaluates a bounded language and checks transfer, not constants',()=>{
 for(const s of ['=100*C2/B2','=C2/B2 * 100','=(C2*100)/(B2)'])assert.ok(formulaWorks(s));
 for(const s of ['=80','=B2/C2*100','=C2/B2','C2/B2*100','=Math.floor(C2)','=C2 / 0','=C2+B2junk','=(B2','='+'('.repeat(200)])assert.ok(!formulaWorks(s),s);
 assert.equal(rowFormula('=1-2+4/2',20,10),1);
});
test('reproducible visits, filter, denominator and artifact from actual input',()=>{
 const w=freshWork();assert.equal(checkStep(w,'data',0).ok,false);w.included[6]=w.included[9]=false;w.formula='=C2/B2*100';w.week='2';w.total='59';w.metric='rate';w.chartTitle='<script>alert(19)</script>';w.finding='Разница 20 п. п.';w.limit='Один отчёт не передан.';w.action='Сравнить похожие сеансы.';w.defense='Удалён дубликат, а пропуск не ноль.';
 assert.deepEqual(activeRows(w).map(r=>r.id),['L05','L06','L07','L08']);
 assert.deepEqual(series(w).map(x=>[x.name,x.booked,x.visits,x.rate]),[['Мастерская',40,32,80],['Клуб',45,27,60]]);
 for(let i=0;i<6;i++)assert.ok(checkStep(w,'data',i).ok);
 assert.ok(checkStep(w,'data',4).manual);
 const csv=makeCsv(w);assert.match(csv,/L05;30;24;80,00;2;Мастерская/);assert.equal(csv.split('\r\n').length,5);
 const html=makeArtifact(w,'data');assert.match(html,/Разница 20 п. п./);assert.match(html,/meter/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script[ >]/i);
});
test('evidence checking distinguishes false claims, missing evidence and qualitative answers',()=>{
 const w=freshWork();w.verdicts=claims.map(c=>c.verdict);w.sourceVisits='A';w.sourceMail='B';w.growth='25';w.rewrite='Количество визитов выросло. Причина неизвестна.';w.followup='Сравнить сопоставимые сеансы.';
 for(let i=0;i<5;i++)assert.ok(checkStep(w,'ai',i).ok);w.verdicts[2]='no';assert.ok(!checkStep(w,'ai',0).ok);w.rewrite=' ';assert.ok(!checkStep(w,'ai',3).ok);
 assert.ok(checkStep(w,'ai',3).manual);assert.match(makeArtifact(w,'ai'),/Журнал отправки/);
});
test('draft schema is bounded, versioned and separated per learner',()=>{
 const w=freshWork();assert.deepEqual(parseWork(JSON.stringify(w)),w);assert.equal(parseWork('[]'),null);assert.equal(parseWork(JSON.stringify({...w,stepAi:5})),null);assert.equal(parseWork(JSON.stringify({...w,finding:'a'.repeat(3100)})),null);assert.equal(parseWork(JSON.stringify({...w,included:[false]})),null);
 assert.notEqual(digitalKey('account:2'),digitalKey('account:3'));assert.notEqual(digitalKey('account:2'),digitalKey('guest'));
});
test('25 literature variants require supplied comparison texts, alternatives and human judgment',()=>{
 const distinct=Array.from({length:5},()=>new Set());
 for(let n=1;n<=25;n++){const q=buildOgeLiterature(n);assert.deepEqual(q.map(x=>x.maxPoints),[5,5,5,8,17]);assert.deepEqual(q.map(x=>x.part),[1,1,1,1,2]);
 q.forEach((v,i)=>{assert.equal(v.correctAnswer,null);assert.ok(v.manualReason);distinct[i].add(v.prompt);});
 for(let i=0;i<3;i++){assert.ok(q[i].prompt.includes((i+1)+'.1.'));assert.ok(q[i].prompt.includes((i+1)+'.2.'));}
 assert.match(q[1].prompt,/другом эпизоде/);assert.equal((q[3].prompt.match(/\(\d{4}\)\./g)??[]).length,2);
 for(let i=1;i<=5;i++)assert.ok(q[4].prompt.includes('5.'+i+'.'));
 }assert.ok(distinct.every(s=>s.size===25));assert.throws(()=>buildOgeLiterature(26));
});
test('language pilots and official packets do not pretend to be full exams',()=>{
 for(const exam of ['ege','oge'])for(const l of pilotLanguages(exam)){const p=getPilot(exam,l);assert.ok(p.passage.length>(l==='zh'?40:80));assert.equal(p.checks.length,3);for(const [,ans,alts] of p.checks){assert.ok(answerPilot(ans,ans,alts));assert.ok(!answerPilot('???',ans,alts));}assert.ok(p.model);assert.match(fipiPacket(exam,l),/^https:\/\/doc\.fipi\.ru\//);}
 assert.equal(getPilot('oge','zh'),null);assert.equal(fipiPacket('oge','zh'),null);
});
