import test from 'node:test';
import assert from 'node:assert/strict';
import {buildHumanitiesExam as build,humanitiesExamSpecs as specs} from '../src/data/examFullHumanities.ts';

const matrix={
 'ege:history':[22,43,210,[13,14,15,16,17,18,19,20,21,22]],
 'oge:history':[23,35,180,[18,19,20,21,22,23]],
 'ege:social':[25,58,210,[17,18,19,20,21,22,23,24,25]],
 'oge:social':[20,32,180,[1,7,8,12,17,18,19,20]],
 'ege:geography':[29,38,180,[22,23,24,25,26,27,28,29]],
 'oge:geography':[30,31,150,[12,29,30]],
};
for(const [key,[count,score,mins,open]] of Object.entries(matrix)){
 const [exam,subject]=key.split(':');
 test(key+' — все 25 полноразмерных работ; номера, баллы, материалы, тип ответа и отличие каждого номера',()=>{
  const statements=Array.from({length:count},()=>new Set());
  const spec=specs[key];assert.equal(spec.totalTasks,count);assert.equal(spec.maxPrimary,score);assert.equal(spec.durationMinutes,mins);
  assert.match(spec.sourceUrl,/doc\.fipi\.ru\/.*\/2027\/.*2027\.zip$/);
  for(let n=1;n<=25;n++){
   const tasks=build(exam,subject,n);assert.deepEqual(tasks,build(exam,subject,n));assert.equal(tasks.length,count);
   assert.equal(tasks.reduce((s,t)=>s+t.maxPoints,0),score);assert.deepEqual(tasks.filter(t=>t.correctAnswer===null).map(t=>t.taskNumber),open);
   tasks.forEach((t,i)=>{
    assert.equal(t.taskNumber,i+1);assert.ok(t.prompt.length>=20);assert.ok(t.solutionText.length>9);assert.ok(Number.isInteger(t.maxPoints)&&t.maxPoints>0);
    if(t.correctAnswer!==null)assert.ok(t.correctAnswer.trim());else assert.ok(t.manualReason);
    assert.ok(!/(undefined|NaN|TODO|Lorem ipsum)/i.test(JSON.stringify(t)));
    if(t.illustrationSvg){assert.match(t.illustrationSvg,/^<svg/);assert.doesNotMatch(t.illustrationSvg,/<script|onload=|href=/i);}
    statements[i].add(JSON.stringify([t.prompt,t.illustrationSvg]));
   });
  }
  statements.forEach((s,i)=>assert.equal(s.size,25,key+' №'+(i+1)+' повторяет набор стимулов'));
 });
}
test('Ключи по картам и демографической статистике пересчитаны независимо во всех 25 вариантах',()=>{
 for(let n=1;n<=25;n++){
  const o=build('oge','geography',n);
  const step=Number(o[8].illustrationSvg.match(/Сторона клетки: (\d+)/)[1]);assert.equal(+o[8].correctAnswer,Math.hypot(4,3)*step);
  const [arr,dep]=o[23].prompt.match(/прибыли (\d+), выбыли (\d+)/).slice(1).map(Number);assert.equal(+o[23].correctAnswer,arr-dep);
  const pres=Array.from(o[4].illustrationSvg.matchAll(/<text[^>]+>(\d+[,.]?\d*)<\/text><text[^>]+>(Лесная|Озерки|Каменка)<\/text>/g),m=>[Number(m[1].replace(',','.')),m[2]]).sort((a,b)=>b[0]-a[0]);assert.equal(pres.length,3);assert.equal(o[4].correctAnswer,pres[0][1]);
  const e=build('ege','geography',n); const [pA,qA,pB,qB]=[...e[23].prompt.matchAll(/— ([\d,]+) и ([\d,]+)/g)].flatMap(m=>m.slice(1).map(x=>Number(x.replace(',','.'))));
  assert.ok(pA>0&&pB>0&&qA>0&&qB>0);const toRu=x=>String(Math.round(x*1000)/1000).replace('.',',');assert.ok(e[23].solutionText.includes(toRu(pA/qA)));assert.ok(e[23].solutionText.includes(toRu(pB/qB)));
  const [h,m]=e[27].prompt.match(/наблюдения (\d\d):(\d\d)/).slice(1).map(Number);assert.ok(e[27].solutionText.includes(String(Math.abs((h*60+m-720)/4))+'°'));
 }
});
test('Обществознание: учебный опрос содержит настоящее различие, расчёты семейного бюджета воспроизводимы',()=>{
 for(let n=1;n<=25;n++){const q=build('oge','social',n);const [a,b]=q[11].prompt.match(/расписание» — (\d+)% в А и (\d+)% в Б/).slice(1).map(Number);assert.notEqual(a,b);assert.ok(q[11].solutionText.includes(Math.abs(a-b)+' п. п.'));
 const [inc,interest,spend]=Array.from(q[7].prompt.matchAll(/(\d+) ₽/g),x=>+x[1]);assert.ok(q[7].solutionText.includes(String(inc+interest-spend)+' ₽'));}
});
test('Неподдерживаемые варианты не подменяются существующей работой',()=>{ for(const v of [0,26,1.2,NaN])assert.throws(()=>build('ege','history',v));assert.throws(()=>build('oge','unknown',1));});
