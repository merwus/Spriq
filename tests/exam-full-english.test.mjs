import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEnglishExam as build, englishExamSpecs as specs } from '../src/data/examFullEnglish.ts';

const bank=kind=>Array.from({length:25},(_,i)=>build(kind,'english',i+1));
const at=(paper,i)=>paper[i-1];
function words(s){return s.trim().split(/\s+/).length;}
function options(t){return [...t.prompt.matchAll(/^([1-9])\) (.+)$/gm)].map(m=>m[2]);}
const actualChoice=t=>options(t)[Number(t.correctAnswer)-1];
function solutionForEmail(t){return t.solutionText.split('Пример одного подхода:\n')[1].split('\n\nПроверьте')[0];}
function parseMatching(t){return [...t.prompt.matchAll(/^([1-9])\. (.+)$/gm)].map(m=>m[2]);}
const percent=/^(.+?) — (\d+)%$/gm;
for(const kind of ['ege','oge'])test(kind+': 25 self-contained full-length English papers; contiguous slots, correct score, deterministic generation',()=>{
  const papers=bank(kind),s=specs[kind+':english'],is=kind==='ege';
  assert.equal(papers.length,25);
  assert.equal(new Set(papers.map(p=>JSON.stringify(p))).size,25);
  for(const [j,p] of papers.entries()){
    assert.deepEqual(p,build(kind,'english',j+1));assert.equal(p.length,is?42:38);
    assert.deepEqual(p.map(x=>x.taskNumber),Array.from({length:p.length},(_,i)=>i+1));
    assert.equal(p.reduce((a,x)=>a+x.maxPoints,0),s.maxPrimary);assert.equal(s.maxPrimary,is?82:68);
    assert.equal(p.filter(x=>x.part===1).length,is?38:35);
    assert.equal(p.slice(is?38:35).reduce((a,x)=>a+x.maxPoints,0),is?20:15);
    assert.deepEqual(p.filter(t=>t.scoring==='positional').map(t=>[t.taskNumber,t.maxPoints]),is?[[1,2],[2,3],[10,3],[11,2]]:[[5,5],[12,6]]);
    for(const t of p){
      assert.ok(t.prompt.length>=20&&t.solutionText.trim().length>=20);
      assert.ok(!t.prompt.includes('undefined')&&!t.solutionText.includes('undefined'));
      if(t.correctAnswer===null){assert.ok(t.manualReason);continue;}
      assert.ok(String(t.correctAnswer).length>0);
      if(t.options)assert.ok(t.options.includes(t.correctAnswer));
      if(t.scoring==='positional'){assert.match(t.correctAnswer,/^[1-8]{5,7}$/);}
    }
    const model=solutionForEmail(at(p,is?37:35));assert.ok(words(model)>=100);assert.ok(words(model)<=(is?140:120),words(model)+' words in e-mail');
    assert.equal(at(p,is?41:37).audioText.match(/Question \d\./g).length,is?5:6);
    assert.ok(at(p,is?39:36).prompt.includes('вслух'));
  }
  for(const pos of (is?[1,2,3,7,9,10,11,15,19,25,30,37,38,39,40,41,42]:[1,2,3,4,5,6,9,11,12,15,20,29,35,36,37,38])){
    const unique=new Set(papers.map(p=>{const t=at(p,pos);return t.prompt+'\n'+(t.audioText??'');}));assert.equal(unique.size,25,`${kind} slot ${pos} changed less than 25 times`);
  }
});

test('OGE listening forms: recover all six keys from the printed audio, require spelled numbers and reject district/time distractors',()=>{
  for(const p of bank('oge')){
    const text=at(p,6).audioText;const pickup=(regex)=>{const m=text.match(regex);assert.ok(m,regex.toString());return m[1];};
    const keys=[pickup(/It is (\w+)\. Let me spell/),pickup(/but I am (\w+)\./),pickup(/book me for (\w+)\./),pickup(/One (\w+)\. My friend/),pickup(/Please use (\w+)\./),pickup(/will be (\w+) of us/)];
    for(let i=0;i<6;i++){assert.equal(at(p,6+i).correctAnswer,keys[i]);assert.equal(at(p,6+i).audioText,text);assert.match(at(p,6+i).correctAnswer,/^[A-Za-z]+$/);}
    const date=at(p,1).audioText.match(/join us on (\w+) instead/)[1];assert.equal(actualChoice(at(p,1)),date);
    const object=at(p,2).audioText.match(/forgotten is my (\w+)\./)[1];assert.equal(actualChoice(at(p,2)),object);
    const sign=at(p,3).audioText.match(/we need the (\w+) sign/)[1];assert.equal(actualChoice(at(p,3)),sign);
    const cause=at(p,4).audioText.match(/surprised us\. (.+?) We are going/)[1];assert.equal(actualChoice(at(p,4)),cause);
  }
});
test('multi-item matching keys address existing numbered options, contain unique indices except T/F/NS, and agree with explanations',()=>{
  for(const [e,nums] of [['ege',[1,10,11]],['oge',[5,12]]]){
    for(const p of bank(e))for(const num of nums){
      const t=at(p,num),choices=parseMatching(t),key=[...t.correctAnswer].map(Number);assert.equal(new Set(key).size,key.length);
      assert.equal(choices.length,key.length+1);for(const [i,d] of key.entries()){assert.ok(choices[d-1]);assert.ok(t.solutionText.split('\n')[i].includes(choices[d-1]));}
      if(e==='ege'&&num===11){for(const [i,d] of key.entries()){assert.ok(t.prompt.includes('['+String.fromCharCode(65+i)+']'));assert.ok(choices[d-1].split(' ').length>=2);}}
    }
  }
});
test('EGE 38.1 and 38.2 have different fictional data sets, exact totals, word-count-compliant models and accessible chart',()=>{
  for(const p of bank('ege')){
    const t=at(p,38),values=[...t.prompt.matchAll(percent)].map(q=>Number(q[2]));
    assert.equal(values.length,10);assert.equal(values.slice(0,5).reduce((a,b)=>a+b),100);assert.equal(values.slice(5).reduce((a,b)=>a+b),100);
    assert.equal((t.illustrationSvg.match(/<path /g)??[]).length,5);
    assert.doesNotMatch(t.illustrationSvg,/<script|<foreignObject|href\s*=/i);
    for(const [i,para] of t.solutionText.split(/Возможный ответ 38\.[12]:\n/).slice(1).entries()){
      const sample=para.split('\n\nКритерии')[0].trim();
      assert.ok(words(sample)>=200&&words(sample)<=250,'Essay model length: '+words(sample));
      assert.ok(sample.includes((values[i*5]-values[i*5+1])+' percentage points'));
    }
  }
});
test('rejects unknown subjects and non-existent paper numbers',()=>{for(const n of [0,26,1.3,NaN])assert.throws(()=>build('ege','english',n));assert.throws(()=>build('oge','biology',1));});
