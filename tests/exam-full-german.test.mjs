import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGermanExam as build,germanExamSpecs as specs} from '../src/data/examFullGerman.ts';
const bank=e=>Array.from({length:25},(_,i)=>build(e,'german',i+1));
const at=(p,n)=>p[n-1];
const words=s=>s.trim().split(/\s+/).length;
const ordered=t=>[...t.prompt.matchAll(/^([1-9])\. (.+)$/gm)].map(m=>m[2]);
const choices=t=>[...t.prompt.matchAll(/^([1-4])\) (.+)$/gm)].map(m=>m[2]);
const answer=t=>choices(t)[Number(t.correctAnswer)-1];
const email=t=>t.solutionText.split('Возможный ответ:\n')[1].split('\n\nКритерии:')[0];
for(const e of ['ege','oge'])test(e+': 25 full contiguous papers, each numbered slot differs materially, deterministic scoring',()=>{
 const s=specs[e+':german'],is=e==='ege',papers=bank(e);
 assert.deepEqual([s.totalTasks,s.durationMinutes,s.maxPrimary,s.part1Count,s.part2Start],is?[42,207,82,38,39]:[38,135,68,35,36]);
 assert.match(s.sourceUrl,new RegExp('2027/nya_'+(is?'11':'9')+'_2027\\.zip$'));
 for(const [j,p]of papers.entries()){
  assert.deepEqual(p,build(e,'german',j+1));
  assert.deepEqual(p.map(x=>x.taskNumber),Array.from({length:s.totalTasks},(_,i)=>i+1));
  assert.deepEqual(p.map(x=>x.part),Array.from({length:s.totalTasks},(_,i)=>i<s.part1Count?1:2));
  assert.equal(p.reduce((a,t)=>a+t.maxPoints,0),s.maxPrimary);
  assert.equal(p.slice(s.part1Count).reduce((a,t)=>a+t.maxPoints,0),is?20:15);
  assert.deepEqual(p.filter(t=>t.scoring==='positional').map(t=>[t.taskNumber,t.maxPoints]),is?[[1,2],[2,3],[10,3],[11,2]]:[[5,5],[12,6]]);
  const extended=is?[37,38,39,40,41,42]:[35,36,37,38];
  assert.deepEqual(p.filter(t=>t.correctAnswer===null).map(t=>t.taskNumber),extended);
  assert.deepEqual(p.filter(t=>t.correctAnswer===null).map(t=>t.maxPoints),is?[6,14,1,4,5,10]:[10,2,6,7]);
  for(const t of p){
   assert.ok(t.prompt.length>=20&&t.solutionText.trim().length>=20);
   assert.doesNotMatch(t.prompt+' '+t.solutionText,/undefined|NaN|\[object Object\]/);
   if(t.correctAnswer===null)assert.ok(t.manualReason);
   else{assert.ok(t.correctAnswer.length>0);if(t.options){assert.ok(t.options.includes(t.correctAnswer));assert.equal(new Set(choices(t)).size,t.options.length);}}
   if(t.audioText)assert.equal(t.audioLocale,'de-DE');
   if(t.illustrationSvg)assert.doesNotMatch(t.illustrationSvg,/<script|<foreignObject|href\s*=|https?:[^/]/i);
  }
  const m=email(at(p,is?37:35));assert.ok(words(m)>=100&&words(m)<=(is?140:120),'email length '+words(m));
  assert.equal((m.match(/\?/g)??[]).length,is?3:0);
  assert.equal((at(p,is?41:37).audioText.match(/Frage \d\./g)??[]).length,is?5:6);
  assert.equal((at(p,is?41:37).solutionText.match(/^\d\. /gm)??[]).length,is?5:6);
  assert.match(at(p,is?39:36).prompt,new RegExp('Lesezeit: bis zu '+(is?'1,5':'2')+' Minuten'));
 }
 for(let i=1;i<=s.totalTasks;i++)assert.equal(new Set(papers.map(p=>{const t=at(p,i);return t.prompt+'\n'+(t.audioText??'')+'\n'+(t.illustrationSvg??'');})).size,25,e+' #'+i);
 // Slot-specific grammar/lexis sentences, not a change to an unrelated gap.
 for(let i=is?19:20;i<=(is?36:34);i++){
  const line=t=>t.prompt.split('\n').find(x=>new RegExp('\\['+i+'(?:[:\\]])').test(x));
  assert.equal(new Set(papers.map(p=>line(at(p,i)))).size,25,'unique actual gap context '+e+' #'+i);
 }
});
test('read and listen group cohesion, EGE consecutive seven questions share one text/audio',()=>{
 for(const p of bank('ege')){
  const audio=at(p,3).audioText;
  assert.ok(words(audio)>180);
  for(let i=3;i<=9;i++){const t=at(p,i);assert.equal(t.audioText,audio);assert.equal(choices(t).length,3);assert.ok(t.solutionText.includes(answer(t)));}
  const reading=at(p,12).prompt.split('\n\n').slice(1,-1).join('\n\n');
  // Questions follow the final paragraph after the common stimulus.
  const text=t=>t.prompt.slice(t.prompt.indexOf('\n\n')+2,t.prompt.lastIndexOf('\n\n'));
  assert.ok(words(reading)>180);
  for(let i=12;i<=18;i++){const t=at(p,i);assert.equal(text(t),text(at(p,12)));assert.equal(choices(t).length,4);assert.ok(t.solutionText.includes(answer(t)));}
  assert.equal(at(p,2).correctAnswer.length,7);
  assert.match(at(p,2).correctAnswer,/^[1-3]{7}$/);
  assert.equal((at(p,1).audioText.match(/^Person [A-F]\./gm)??[]).length,6);
 }
 for(const p of bank('oge')){
  const audio=at(p,6).audioText;
  const text=t=>t.prompt.slice(t.prompt.indexOf('\n')+1,t.prompt.lastIndexOf('\n\n'));
  for(let i=6;i<=11;i++)assert.equal(at(p,i).audioText,audio);
  for(let i=13;i<=19;i++){assert.equal(text(at(p,i)),text(at(p,13)));assert.match(String(at(p,i).correctAnswer),/^[123]$/);}
  assert.equal((at(p,5).audioText.match(/^Person [A-E]\./gm)??[]).length,5);
 }
});
test('matching and gap restoration recover explicit source line by line, not merely a valid digit string',()=>{
 for(const e of ['ege','oge'])for(const p of bank(e)){
  for(const i of e==='ege'?[1,10]:[5,12]){
   const t=at(p,i),opts=ordered(t),key=[...t.correctAnswer].map(Number);
   assert.equal(opts.length,key.length+1);assert.equal(new Set(opts).size,opts.length);
   for(const [j,d]of key.entries())assert.equal(t.solutionText.split('\n')[j],String.fromCharCode(65+j)+' → '+d+': '+opts[d-1]);
   assert.equal(new Set(key).size,key.length);
  }
  if(e==='ege'){
   const t=at(p,11),opts=ordered(t),key=[...t.correctAnswer].map(Number);
   assert.equal(opts.length,7);assert.equal(new Set(opts).size,7);assert.equal(new Set(key).size,6);
   let recovered=t.prompt.split('\n\n')[1];for(const [j,k]of key.entries())recovered=recovered.replace('['+String.fromCharCode(65+j)+']',opts[k-1]);
   for(const line of t.solutionText.split('\n'))assert.ok(recovered.includes(line),'reconstructed original sentence '+line);
  }
 }
});
test('OGE listening key recovered independently from the heard words; distractors rejected, table one word',()=>{
 for(const p of bank('oge')){
  const d=at(p,1).audioText.match(/Am (\w+)\. Ich/)[1];
  assert.equal(answer(at(p,1)),d);
  const object=at(p,2).audioText.match(/Aber (.+?) habe ich zu Hause vergessen/)[1];
  assert.equal(answer(at(p,2)),object);
  const place=at(p,3).audioText.match(/heute warten wir (.+?)\./)[1];
  assert.equal(answer(at(p,3)),place);
  const cause=at(p,4).audioText.match(/B: (.+?)\nA:/)[1];
  assert.equal(answer(at(p,4)),cause);
  const a=at(p,6).audioText;
  const recover=[
   a.match(/Gast: In ([^\.]+)\./)[1],a.match(/Wie alt bist du\?\nGast: ([^\.]+)\./)[1],
   a.match(/Mein Hobby ist ([^\.]+)\./)[1],a.match(/Gast: ([^\.]+) ist mein Lieblingsfach/)[1],
   a.match(/Was für ein Haustier hast du\?\nGast: ([^\.]+)\./)[1],a.match(/Mein Wunschberuf ist ([^\.]+)\./)[1],
  ];
  for(const [j,k]of recover.entries()){assert.equal(at(p,6+j).correctAnswer,k);assert.match(k,/^\p{L}+$/u);}
 }
});
test('all EGE data models use actual original chart values, sorted totals, appropriate word ranges and correct differences',()=>{
 const pictures=new Set();
 for(const p of bank('ege')){
  const t=at(p,38),values=[...t.prompt.matchAll(/^(.+?) — (\d+)%$/gm)].map(m=>Number(m[2]));
  assert.equal(values.length,10);
  for(let i=0;i<2;i++){const row=values.slice(i*5,i*5+5);assert.equal(row.reduce((a,v)=>a+v,0),100);assert.ok(row.every((v,j)=>v>0&&(!j||row[j-1]>v)));}
  const essays=t.solutionText.split(/Возможный ответ 38\.[12]:\n/).slice(1).map(s=>s.split('\n\nКритерии:')[0]);
  assert.equal(essays.length,2);
  essays.forEach((s,j)=>{assert.ok(words(s)>=200&&words(s)<=250);assert.ok(s.includes((values[5*j]-values[5*j+1])+' Prozentpunkten'));for(const i of [0,1,2,4])assert.ok(s.includes(values[5*j+i]+' Prozent'));});
  assert.equal((t.illustrationSvg.match(/<path /g)??[]).length,5);
  pictures.add(at(p,42).illustrationSvg.replace(/<title>.*?<\/title>/,'').replace(/<text[^>]*>.*?<\/text>/g,''));
 }
 assert.equal(pictures.size,25,'Illustrations have genuinely different graphical props even after dropping labels');
});
test('peer-reviewed German contexts exclude unrelated noun/tense readings; valid synonymous formation retained',()=>{
 const tasks=[...bank('ege').flat(),...bank('oge').flat()];
 for(const [key,fragment] of [['gehst','derzeit normalerweise'],['Vertretung','aus fünf gewählten Mitgliedern']]){
  const rows=tasks.filter(t=>t.correctAnswer===key);assert.ok(rows.length>0);
  assert.ok(rows.every(t=>t.prompt.includes(fragment)));
 }
 const forms=tasks.filter(t=>t.correctAnswer==='verständlich');assert.ok(forms.length>0);
 assert.ok(forms.every(t=>t.answerAliases?.includes('verstehbar')));
});
test('rejects invalid numbers and subjects',()=>{
 for(const n of [0,26,1.3,NaN])assert.throws(()=>build('ege','german',n));
 assert.throws(()=>build('oge','biology',1));assert.throws(()=>build('other','german',1));
});
