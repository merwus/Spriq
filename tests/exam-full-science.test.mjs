import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScienceExam,scienceExamSpecs} from '../src/data/examFullScience.ts';

const expected={
 'ege:physics':[26,20,45,235], 'oge:physics':[22,16,39,180], 'ege:chemistry':[34,28,56,210],
 'oge:chemistry':[23,19,38,180], 'ege:biology':[28,21,57,235], 'oge:biology':[26,21,47,150],
};
const parseNum=x=>Number(x.replace(',','.'));
test('science 2027: 150 deterministic papers match six verified specifications; every numbered item has 25 distinct stimuli',()=>{
 let count=0, items=0;
 for(const [id,[length,short,maximum,duration]] of Object.entries(expected)){
  const [exam,subject]=id.split(':'),s=scienceExamSpecs[id],papers=new Set(),slots=Array.from({length},()=>new Set());
  assert.equal(s.totalTasks,length);assert.equal(s.part1Count,short);assert.equal(s.durationMinutes,duration);assert.equal(s.maxPrimary,maximum);
  assert.match(s.sourceUrl,/https:\/\/doc\.fipi\.ru\/(ege|oge)\/.*\/2027\/(fi|hi|bi)_(9|11)_2027\.zip$/);
  for(let n=1;n<=25;n++){
   const paper=buildScienceExam(exam,subject,n);const ctx=id+' '+n;
   assert.deepEqual(paper,buildScienceExam(exam,subject,n),ctx);assert.equal(paper.length,length,ctx);
   assert.equal(new Set(paper.map(x=>x.prompt)).size,length,ctx);
   assert.equal(paper.reduce((x,t)=>x+t.maxPoints,0),maximum,ctx);
   for(const [i,t] of paper.entries()){
    assert.equal(t.taskNumber,i+1,ctx);assert.equal(t.part,i<short?1:2,ctx);
    assert.ok(t.prompt.length>=22&&t.solutionText.length>=20&&t.topic.length>1,ctx);
    assert.doesNotMatch(t.prompt+' '+t.solutionText,/undefined|\bNaN\b|Infinity|TODO|¤|§/);
    if(i<short)assert.ok(typeof t.correctAnswer==='string'&&t.correctAnswer.trim(),ctx);else assert.equal(t.correctAnswer,null,ctx);
    if(t.illustrationSvg){assert.match(t.illustrationSvg,/^<svg[^>]*xmlns=/);assert.doesNotMatch(t.illustrationSvg,/<script|foreignObject|onload=|href=/i);assert.match(t.illustrationSvg,/<\/svg>$/);}
    slots[i].add(JSON.stringify([t.prompt,t.audioText,t.illustrationSvg,t.attachments]));
   }
   if(exam==='oge'&&(subject==='physics'||subject==='chemistry'))assert.match(paper[subject==='physics'?16:22].manualReason,/очн|модел|опыт|оборудован/i);
   papers.add(JSON.stringify(paper.map(x=>x.prompt)));items+=paper.length;count++;
  }
  assert.equal(papers.size,25,id);slots.forEach((v,i)=>assert.equal(v.size,25,id+' №'+(i+1)));
 }
 assert.equal(count,150);assert.equal(items,3975);
 assert.throws(()=>buildScienceExam('ege','physics',0));assert.throws(()=>buildScienceExam('oge','biology',26));assert.throws(()=>buildScienceExam('oge','xxx',1));
});
test('science: independently recalculate printed values in physics, chemistry, and biology items for every paper',()=>{
 for(let n=1;n<=25;n++){
  const ep=buildScienceExam('ege','physics',n),op=buildScienceExam('oge','physics',n);
  for(const [t,i] of [[ep,12],[op,9]]){
   const angle=Number(t[i].prompt.match(/углом (\d+)°/)[1]);assert.equal(parseNum(t[i].correctAnswer),90-angle);
  }
  const p=ep[6].prompt.match(/при (\d+) кПа занимало (\d+) л.*до (\d+) л/);assert.equal(parseNum(ep[6].correctAnswer),Number(p[1])*Number(p[2])/Number(p[3]));
  const c=buildScienceExam('ege','chemistry',n),o=buildScienceExam('oge','chemistry',n);
  const a=c[26].prompt.match(/при превращении (\d+) г/);assert.equal(parseNum(c[26].correctAnswer),Number(a[1])/12*394);
  const mass=o[17].prompt.match(/равна (\d+) г\/моль, атомная масса металла (\d+).*на (\d+) г/);assert.equal(parseNum(o[17].correctAnswer),Number(mass[3])*Number(mass[2])/Number(mass[1]));
  const be=buildScienceExam('ege','biology',n),bo=buildScienceExam('oge','biology',n);
  const seeds=be[20].prompt.match(/проросли (\d+), (\d+) и (\d+) семян/);assert.equal(parseNum(be[20].correctAnswer),Number(seeds[3])-Number(seeds[1]));
  const heart=bo[14].prompt.match(/выбрасывал (\d+) мл.*частоте (\d+) в минуту/);assert.equal(parseNum(bo[14].correctAnswer),Number(heart[1])*Number(heart[2]));
  const phys=op[4].prompt.match(/массой (\d+) кг.*равно (\d+) Н/);assert.equal(parseNum(op[4].correctAnswer),Number(phys[2])/Number(phys[1])-10);
  const atom=c[0].prompt.match(/Z=(\d+) и массовое число A=(\d+)/);assert.equal(parseNum(c[0].correctAnswer),Number(atom[2])-Number(atom[1]));
 }
});
test('science: independently re-derive displayed multiple-choice/ordering keys after shuffling and check the supplied specimen labels',()=>{
 let checked=0;
 for(const id of Object.keys(expected)){
  const [exam,subject]=id.split(':');
  for(let n=1;n<=25;n++)for(const t of buildScienceExam(exam,subject,n)){
   if(t.solutionText.includes(' Верно: ')){
    const yes='; '+t.solutionText.split(' Верно: ').at(-1).slice(0,-1)+'; ';
    const choices=[...t.prompt.matchAll(/^(\d+)\) (.+)$/gm)];
    assert.equal(choices.filter(x=>yes.includes('; '+x[2]+'; ')).map(x=>x[1]).join(''),t.correctAnswer,t.topic);checked++;
   }
   if(t.solutionText.includes(' Порядок: ')){
    const order=t.solutionText.split(' Порядок: ').at(-1).slice(0,-1).split(' → ');
    const choices=[...t.prompt.matchAll(/^(\d+)\) (.+)$/gm)];
    assert.equal(order.map(name=>choices.find(x=>x[2]===name)?.[1]).join(''),t.correctAnswer,t.topic);checked++;
   }
   if(t.prompt.includes('в порядке букв без разделителей.')){
    const [,cats]=t.prompt.match(/Категории: (.+)\.\n/);
    const cat=[...cats.matchAll(/(?:^|; )(\d+)\) (.*?)(?=; \d+\)|$)/g)].map(m=>[m[1],m[2]]);
    const pairs=[...t.prompt.matchAll(/^[А-Я]\) (.+)$/gm)];
    assert.ok(pairs.length>=2);
    assert.equal(pairs.map(([,text])=>cat.find(([,value])=>t.solutionText.includes(text+' — '+value+';')||t.solutionText.endsWith(text+' — '+value+'.'))?.[0]).join(''),t.correctAnswer,t.topic);checked++;
   }
   if(t.illustrationSvg&&['Рисунок: структуры растительной клетки','Строение цветкового растения','Схема сердца и малого круга'].includes(t.topic)&&t.correctAnswer!==null)assert.ok(t.illustrationSvg.includes('>'+t.correctAnswer+'</text>'));
  }
 }
 assert.ok(checked>950);
});
