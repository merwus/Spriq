
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildRussianExam as build,russianExamSpecs as specs} from '../src/data/examFullRussian.ts';
const tags=[['ege','russian',27,210,50,[27]],['oge','russian',13,235,38,[1,13]],['ege','literature',11,235,48,[4,5,9,10,11]],['oge','literature',5,235,40,[1,2,3,4,5]]];
const rows=p=>[...p.matchAll(/^\s*(\d+)\) (.+)$/gm)].map(x=>[Number(x[1]),x[2]]);
const nums=t=>String(t.correctAnswer).split('').map(Number);
const norm=s=>s.toLocaleLowerCase('ru').replaceAll('ё','е');
test('100 full papers: FIPI 2027 structure and every item has distinct stimulus on each of 25 papers',()=>{
 for(const [e,id,len,mins,points,manual] of tags){const sp=specs[`${e}:${id}`],perLine=Array.from({length:len},()=>new Set());
 assert.equal(sp.durationMinutes,mins);assert.equal(sp.maxPrimary,points);assert.equal(sp.totalTasks,len);
 for(let v=1;v<=25;v++){const a=build(e,id,v);assert.deepEqual(a,build(e,id,v));assert.equal(a.length,len);
 assert.deepEqual(a.map(x=>x.taskNumber),Array.from({length:len},(_,j)=>j+1));
 assert.equal(a.reduce((n,x)=>n+x.maxPoints,sp.sharedManualPoints||0),points);
 assert.deepEqual(a.filter(x=>x.correctAnswer===null).map(x=>x.taskNumber),manual);
 a.forEach((x,j)=>{assert.ok(x.prompt.length>32&&x.solutionText.length>14,x.topic);assert.doesNotMatch(x.prompt,/undefined|NaN|\{\d+\}/);assert.ok(x.correctAnswer===null||x.correctAnswer.length>0);
 perLine[j].add(JSON.stringify([x.prompt,x.audioText,x.attachments,x.illustrationSvg]));});
 }
 for(const [j,g] of perLine.entries())assert.equal(g.size,25,`${e}:${id} №${j+1}`);
 }
 for(const val of [0,26,1.5,NaN])assert.throws(()=>build('ege','russian',val)); assert.throws(()=>build('oge','unsupported-subject',1));
});
const dictionary=[
 'з[а]ря|к[а]саться|отр[а]стить|пол[а]гать|р[а]внина|сн[е]га|л[е]сной|зв[е]зда|обл[е]гчить|св[е]тить|л[и]са (зверь)|объед[и]нить|м[и]рить друзей|уд[и]вить|прим[и]рять спорящих|г[о]ристый|в[о]да|скл[о]ниться|выг[о]реть|пл[о]ды',
 'пр[и]бежать|пр[и]шить|пр[и]морский|пр[и]открыть|пр[и]клеить|пр[е]мудрый|пр[е]градить|пр[е]одолеть|пр[е]вратить|пр[е]увеличить|ра[з]будить|бе[з]домный|и[з]брать|во[з]гордиться|ни[з]вергнуть|бе[с]печный|ра[с]писать|и[с]печь|во[с]петь|бе[с]крайний',
 'замоч[е]к|ореш[е]к|горош[е]к|платоч[е]к|овраж[е]к|ключ[и]к|кирпич[и]к|мяч[и]к|нож[и]к|дожд[и]к|гор[е]вать|ноч[е]вать|танц[е]вать|заботл[и]вый|приветл[и]вый|находч[и]вый',
 'стро[и]шь|дыш[и]шь|держ[и]шь|вид[и]шь|слыш[и]шь|пиш[е]шь|се[е]шь|чита[е]шь|дума[е]шь|стел[е]шь|стро[я]щий|кле[я]щий|вид[я]щий|завис[я]щий|люб[я]щий|чита[ю]щий|зна[ю]щий|се[ю]щий|бре[ю]щий|игра[ю]щий'
].flatMap(s=>s.split('|'));
const fill=new Map(dictionary.map(w=>[w.replace(/\[.\]/,'..'),w.match(/\[(.)\]/)[1]]));
const accents=new Set('аэропОрты бАнты бОроду бухгАлтеров вероисповЕдание водопровОд газопровОд диспансЕр договорЁнность докумЕнт жалюзИ знАчимость каталОг квартАл киломЕтр кОнусы крАны кремЕнь'.split(' '));
const parKeys='цветочный болотистый абонента эффективный длинная одеть предоставить бракованные глиняный памятный гуманитарной доверчивым практичный обидную дипломатический дождливый годовой подпись заплатить дипломат каменистому нетерпимый экономичный лесной безответной'.split(' ');
test('re-solve Russian accent, paronym and spelling items from the printed rows rather than stored answers',()=>{
 for(let n=1;n<=25;n++){const a=build('ege','russian',n),o=build('oge','russian',n);
 assert.equal(a[0].correctAnswer,['однако','это','словами','который','то'][(n-1)%5]);
 assert.equal(rows(a[3].prompt).filter(([,w])=>accents.has(w)).map(([i])=>i).join(''),a[3].correctAnswer);
 assert.equal(a[4].correctAnswer,parKeys[n-1]);
 for(const t of a.slice(8,12)){const expected=rows(t.prompt).filter(([,r])=>{const letters=r.split(', ').map(w=>{assert.ok(fill.has(w),w);return fill.get(w)}); return new Set(letters).size===1;}).map(([i])=>i).join('');assert.equal(t.correctAnswer,expected);}
 const target=o[6].prompt.match(/буква (.)\?/u)[1].toLowerCase();assert.equal(rows(o[6].prompt).filter(([,w])=>fill.get(w)===target).map(([i])=>i).join(''),o[6].correctAnswer);
 }
});
test('all marked punctuation positions rebuild both solved sentences; no repeated positions or answers outside range',()=>{
 for(let n=1;n<=25;n++){const a=build('ege','russian',n);for(const t of [...a.slice(16,20),build('oge','russian',n)[4]]){
 const key=nums(t),lines=t.prompt.split('\n').slice(-2),solved=t.solutionText.split('\n').slice(-2),seen=[];
 for(const [j,line] of lines.entries())assert.equal(line.replace(/ \((\d+)\)/g,(_,m)=>{seen.push(+m);return key.includes(+m)?',':''}),solved[j]);
 assert.ok(key.every(m=>seen.includes(m)));assert.deepEqual(seen,Array.from({length:seen.length},(_,i)=>i+1));assert.deepEqual([...new Set(key)],key);
 }for(const j of [7,21]){assert.equal(a[j].scoring,'positional');assert.equal(a[j].maxPoints,2);assert.equal(nums(a[j]).length,5);assert.equal(new Set(nums(a[j])).size,5);}
 }
});
test('OGE listening: 25 distinct original three-paragraph texts, transcript only on review; literary choices & joint literacy are explicit',()=>{
 const aud=new Set();for(let n=1;n<=25;n++){const og=build('oge','russian',n),e=build('ege','russian',n),li=build('ege','literature',n);
 assert.equal(og[0].audioLocale,'ru-RU');assert.ok(og[0].audioText.split(/\s+/).length>=125);assert.equal(og[0].audioText.split('\n\n').length,3);assert.ok(!og[0].prompt.includes(og[0].audioText));assert.ok(og[0].solutionText.includes(og[0].audioText));aud.add(og[0].audioText);
 assert.match(og[12].prompt,/13\.1\./);assert.match(og[12].prompt,/13\.2\./);assert.match(og[12].prompt,/13\.3\./);assert.equal(og[0].maxPoints,6);assert.equal(og[12].maxPoints,8);
 assert.match(e[26].prompt,/150 слов/);assert.match(li[3].prompt,/4\.2\./);assert.match(li[8].prompt,/9\.2\./);for(let k=1;k<=5;k++)assert.ok(li[10].prompt.includes(`11.${k}.`));
 assert.match(li[5].prompt,/\n.+\n.+\n/);assert.doesNotMatch(li[5].prompt,/\\n/);assert.doesNotMatch(li[1].prompt,/\\n/);
 assert.equal(li[10].maxPoints,20);assert.equal(og[8].correctAnswer.split(' ')[0],og[8].prompt.match(/«([^»]+)»/)[1].split(' ')[1]);
 assert.ok(norm(og[11].solutionText).includes(norm(og[11].correctAnswer)));
 }assert.equal(aud.size,25);assert.equal(specs['oge:russian'].sharedManualPoints,13);
});
