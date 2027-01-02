import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpanishExam as build, spanishExamSpecs as specs } from '../src/data/examFullSpanish.ts';

const bank=kind=>Array.from({length:25},(_,i)=>build(kind,'spanish',i+1));
const at=(p,number)=>p[number-1];
const words=s=>s.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)?.length??0;
const choices=t=>[...t.prompt.matchAll(/^([1-8])\. (.+)$/gm)].map(m=>m[2]);
const picked=t=>choices(t)[Number(t.correctAnswer)-1];
const count=(s,r)=>[...s.matchAll(r)].length;
const ege=bank('ege'),oge=bank('oge');

test('approved 2027 FIPI European Spanish specification: all 2000 positions, exact maxima, written vs oral',()=>{
 for(const [kind,papers,total,minutes,points,written] of [['ege',ege,42,207,82,38],['oge',oge,38,135,68,35]]){
  const spec=specs[kind+':spanish'];assert.equal(spec.totalTasks,total);assert.equal(spec.durationMinutes,minutes);assert.equal(spec.maxPrimary,points);assert.equal(spec.part1Count,written);assert.equal(spec.part2Start,written+1);assert.match(spec.sourceUrl,/doc\.fipi\.ru\/.*\/2027\/iya_\d+_2027\.zip$/);
  for(const p of papers){
   assert.equal(p.length,total);assert.deepEqual(p.map(t=>t.taskNumber),Array.from({length:total},(_,k)=>k+1));
   assert.equal(p.reduce((a,t)=>a+t.maxPoints,0),points);
   const max=kind==='ege'?{1:2,2:3,10:3,11:2,37:6,38:14,39:1,40:4,41:5,42:10}:{5:5,12:6,35:10,36:2,37:6,38:7};
   for(const t of p){
    assert.ok(t.prompt.length>15&&t.solutionText.length>9);assert.equal(t.part,t.taskNumber>written?2:1);assert.equal(t.maxPoints,max[t.taskNumber]??1);
    assert.equal(t.correctAnswer===null,t.taskNumber>=(kind==='ege'?37:35));assert.equal(Boolean(t.manualReason),t.correctAnswer===null);
    if(t.options){assert.equal(new Set(t.options).size,t.options.length);assert.ok(t.options.includes(t.correctAnswer));}
    if(t.audioText) assert.equal(t.audioLocale,'es-ES');
    assert.doesNotMatch(t.prompt,/\[\[/);
    assert.doesNotMatch(t.prompt,/\bundefined\b|\bNaN\b/);
   }
  }
  for(let k=0;k<total;k++){
   const keys=new Set(papers.map(p=>p[k].prompt+'\n'+(p[k].audioText??'')+'\n'+(p[k].illustrationSvg??'')));
   assert.equal(keys.size,25,`${kind} slot ${k+1} must have 25 distinct actual stimuli`);
  }
 }
});

test('coherent shared materials: the whole interview, reading passage and morphology/lexical text are reused across their own block',()=>{
 for(const p of ege){
  assert.ok(p.slice(0,9).every(t=>t.audioText));
  assert.equal(new Set(p.slice(2,9).map(t=>t.audioText)).size,1);
  assert.ok(words(at(p,3).audioText)>=230);
  const passage=p.slice(11,18).map(t=>t.prompt.split('\n\n').slice(0,-2).join('\n\n'));
  assert.equal(new Set(passage).size,1);assert.ok(words(passage[0])>=250);
  assert.equal(new Set(p.slice(18,24).map(t=>t.prompt.split('\n\n')[1])).size,1);
  assert.equal(new Set(p.slice(24,29).map(t=>t.prompt.split('\n\n')[1])).size,1);
  assert.equal(new Set(p.slice(29,36).map(t=>t.prompt.split('\n\n')[1])).size,1);
 }
 for(const p of oge){
  assert.ok(p.slice(0,11).every(t=>t.audioText));
  assert.equal(new Set(p.slice(5,11).map(t=>t.audioText)).size,1);
  assert.equal(new Set(p.slice(12,19).map(t=>t.prompt.split('\n\nAfirmación: ')[0])).size,1);
  assert.equal(new Set(p.slice(19,28).map(t=>t.prompt.split('\n\n')[1])).size,1);
  assert.equal(new Set(p.slice(28,34).map(t=>t.prompt.split('\n\n')[1])).size,1);
 }
});

test('positional matching keys use each selected index once; evidence is printed or narrated, extra not keyed',()=>{
 for(const [papers,numbers] of [[ege,[1,10,11]],[oge,[5,12]]])for(const paper of papers)for(const number of numbers){
  const t=at(paper,number),opts=choices(t),digits=[...t.correctAnswer].map(Number);
  assert.equal(t.scoring,'positional');assert.equal(opts.length,digits.length+1);assert.equal(new Set(opts).size,opts.length);
  assert.equal(new Set(digits).size,digits.length);assert.ok(digits.every(i=>i>=1&&i<=opts.length));
  for(let j=0;j<digits.length;j++){
    const letter=String.fromCharCode(65+j),line=t.solutionText.split('\n').find(x=>x.startsWith(letter+' — '));
    assert.equal(line,letter+' — '+opts[digits[j]-1]);
    if(number===11){
      const completed=t.solutionText.split('Texto completo:\n')[1];assert.ok(completed.includes(opts[digits[j]-1]));assert.ok(t.prompt.includes('['+letter+']'));
    }else{
      const body=t.solutionText.split('\n').find((x,i,lines)=>lines[i-1]===line);
      assert.ok(body&&body.length>35);
      assert.ok((t.audioText??t.prompt).includes(body.trim()),'evidence present in stimulus');
    }
  }
 }
 for(const p of ege){const t=at(p,2);assert.equal(t.scoring,'positional');assert.match(t.correctAnswer,/^[123]{7}$/);assert.equal(new Set(t.correctAnswer).size,3);}
 for(const p of oge)assert.equal(new Set(p.slice(12,19).map(t=>t.correctAnswer)).size,3);
});

test('independent information extraction from every OGE short listening dialogue and the six-field form',()=>{
 for(const p of oge){
  const a=at(p,1).audioText.match(/La actividad será el (\p{L}+),/u)[1];assert.equal(picked(at(p,1)),a);
  const b=at(p,2).audioText.match(/he dejado en casa (.+?)\./u)[1];assert.equal(picked(at(p,2)),b);
  const c=at(p,3).audioText.match(/Nos vemos en (.+?);/u)[1];assert.equal(picked(at(p,3)),c);
  const d=at(p,4).audioText.match(/dificultad inesperada\. (.+?) Después decidieron/u)[1];assert.equal(picked(at(p,4)),d);
  const form=at(p,6).audioText,read=r=>{const m=form.match(r);assert.ok(m,r.toString());return m[1]};
  const keys=[read(/Me apellido (\p{L}+)\./u),read(/vivo actualmente en (\p{L}+)\./u),read(/yo tengo (\p{L}+) años/u),read(/Apúntame para el (\p{L}+),/u),read(/Me gusta mucho (\p{L}+);/u),read(/Seremos (\p{L}+) en total/u)];
  for(let j=0;j<6;j++){const t=at(p,6+j);assert.equal(t.correctAnswer,keys[j]);assert.match(t.correctAnswer,/^\p{L}+$/u);}
 }
});

test('all EGE comprehension answers and listening/reading distractors are recoverable from the evidence',()=>{
 for(const p of ege)for(const number of [3,4,5,6,7,8,9,12,13,14,15,16,17,18]){
  const t=at(p,number),opts=choices(t);
  assert.equal(opts.length,number<10?3:4);assert.equal(new Set(opts).size,opts.length);assert.equal(t.solutionText.split('\n')[0],'Respuesta: '+picked(t));
  // Evidence must quote a corresponding content detail OR explain the concluding inference.
  const source=t.audioText??t.prompt.split('\n\n').slice(0,-2).join('\n\n');
  const explanation=t.solutionText.split('Justificación: ')[1];
  assert.ok(explanation.length>25);
  assert.ok(source.includes(picked(t))||source.includes(explanation.split(': ').at(-1)),`${number}: ${explanation}`);
 }
});

test('morphological context and affixation: exact numbered gap, forms, same notebook, no duplicate keys exposed',()=>{
 for(const [papers,kind] of [[ege,'ege'],[oge,'oge']])for(const p of papers){
  for(const [first,last] of kind==='ege'?[[19,24],[25,29]]:[[20,28],[29,34]]){
   const text=at(p,first).prompt.split('\n\n')[1], gaps=[...text.matchAll(/\[(\d+)\] _____ \(([^)]+)\)/g)];
   assert.deepEqual(gaps.map(q=>Number(q[1])),Array.from({length:last-first+1},(_,k)=>first+k));
   for(const [_,number,cue] of gaps){
    const t=at(p,Number(number));assert.equal(t.options,null);assert.ok(t.solutionText.startsWith(cue+' → '+t.correctAnswer));
    const key=t.correctAnswer;assert.match(key,/^[\p{L} ]+$/u);assert.ok(t.solutionText.includes('. '));
    if(t.answerAliases)assert.ok(t.answerAliases.every(x=>x!==key&&t.solutionText.includes(x)));
    if(cue==='CUYO')assert.ok(['cuyo','cuya','cuyos','cuyas'].includes(key));
   }
  }
 }
 // Independently hand-resolved printed examples (first papers use different rotations).
 assert.equal(at(oge[0],20).correctAnswer,'bolsas');
 assert.equal(at(oge[0],22).correctAnswer,'viajaba');
 assert.equal(at(oge[0],24).correctAnswer,'cuya');
 assert.equal(at(oge[9],25).correctAnswer,'te sientes');
 assert.equal(at(ege[0],19).correctAnswer,'íbamos');
 assert.equal(at(ege[0],20).correctAnswer,'hecho');
 assert.equal(at(ege[3],25).correctAnswer,'exhibición');
 assert.ok(oge.some(p=>p.some(t=>t.answerAliases?.includes('imprimido'))));
 assert.ok(oge.some(p=>p.some(t=>t.answerAliases?.includes('freído'))));
});

test('lexical contexts: selected strings exact across all 25 completed articles independently reviewed',()=>{
 const keys=[
 'poner cuenta sentado cargo falta cabo pena',
 'prestó pasar acuerdo cargo dio cuenta vista',
 'tomar especial pena recordó ritmo para entre',
 'luz entregar diera cuenta hincapié escrito hilo',
 'hacer lugar contacto antelación por medida conclusiones',
 'batir cita sobra ver aliento de constancia',
 'llevar extraer plazo a en fiel alcance',
 'participar falta del nota obra plazo confianza',
 'atención a puesto fe cerca de mano',
 'arreglárselas al textura con orden de de',
 'común palabra omiso a por cola tranquilo',
 'poner de cuidado vista acuerdo de gracias',
 'lugar escrito de a remedio del manifiesto',
 'favor respecto breve paso común a separado',
 'con ejemplo en nuevo a punto problemas',
 'conocer marcha ciegas por antes poco resueltas',
 'resolver procedían a blanco a su pleno',
 'adaptarse a abrigo mente a modos flote',
 'de atención de repente dejara cuenta introducidos',
 'objetivo partido en azar vista sencillez con',
 'a turnos lloviera tiempo tanto de bien',
 'nada atención aclaración boca sobre experiencia gracias',
 'a nota ligera prueba con cual que',
 'acaso razonable acuerdo vistazo calor salva recuerdo',
 'lío escrito en tiempo truco de cometido',
 ];
 for(let i=0;i<ege.length;i++){
  const p=ege[i], actual=p.slice(29,36).map(picked);
  assert.deepEqual(actual,keys[i].split(' '),'Variant '+(i+1));
  assert.ok(p.slice(29,36).every(t=>choices(t).length===4&&new Set(choices(t)).size===4));
  const ctxt=at(p,30).prompt.split('\n\n')[1].replace(/\[(\d+)\] _____/g,(_,n)=>picked(at(p,Number(n))));
  assert.doesNotMatch(ctxt,/\b(con con|de de|a a|por por)\b/i);
 }
});

test('writing and speaking manual examples satisfy requested volumes, statistics and depicted alternatives',()=>{
 for(const [papers,kind] of [[ege,'ege'],[oge,'oge']])for(const p of papers){
  const email=at(p,kind==='ege'?37:35),model=email.solutionText.split('\n').slice(1).join('\n').split('\n\nКритерии:')[0];
  const w=words(model);assert.ok(w>=100&&w<=(kind==='ege'?140:120),kind+' email words '+w);
  assert.equal(count(model,/¿/g),kind==='ege'?3:0);
  assert.equal(count(at(p,kind==='ege'?41:37).audioText,/Pregunta \d\./g),kind==='ege'?5:6);
  assert.ok(at(p,kind==='ege'?39:36).solutionText.includes('Критерии'));
  if(kind==='ege'){
   const t=at(p,38),values=[...t.prompt.matchAll(/— (\d+)%/g)].map(m=>Number(m[1]));
   assert.equal(values.length,10);assert.equal(values.slice(0,5).reduce((a,b)=>a+b),100);assert.equal(values.slice(5).reduce((a,b)=>a+b),100);
   const models=t.solutionText.split(/Ejemplo 38\.[12]:\n/).slice(1).map(s=>s.split('\n\nКритерии')[0].trim());
   assert.equal(models.length,2);
   for(let j=0;j<2;j++){assert.ok(words(models[j])>=200&&words(models[j])<=250,'Essay model length '+words(models[j]));assert.ok(models[j].includes((values[j*5]-values[j*5+1])+' puntos porcentuales'));}
   assert.equal(count(t.illustrationSvg,/<path /g),5);
   const last=at(p,42);assert.match(last.illustrationSvg,/<title>.+<\/title>/);
   for(const svg of [t.illustrationSvg,last.illustrationSvg])assert.doesNotMatch(svg,/<script|<foreignObject|\bhref\s*=|<image\b/i);
   assert.equal(count(at(p,40).solutionText.split('Критерии')[0],/¿/g),4);
  }
 }
});
test('invalid variant and subject are rejected',()=>{for(const n of [0,26,3.5,NaN])assert.throws(()=>build('ege','spanish',n));assert.throws(()=>build('ege','english',1));assert.throws(()=>build('bad','spanish',1));});
