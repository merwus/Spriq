import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMathExam,mathExamSpecs } from '../src/data/examFullMath.ts';
const all=Array.from({length:25},(_,i)=>i+1);
const csvRows=x=>x.content.trim().split(/\r?\n/).map(x=>x.split(';'));
const answer=t=>Number(t.correctAnswer.replace(',','.'));
const ranges=[['ege','math_base',21,21],['ege','math_prof',19,32],['oge','math',25,31],['ege','informatics',27,29],['oge','informatics',16,21]];
test('125 full profiles, 2700 distinct numbered tasks; every slot has 25 substantive inputs',()=>{
 let total=0;
 for(const [exam,subject,len,points] of ranges){
  const ds=Array.from({length:len},()=>new Set());
  for(const n of all){
   const paper=buildMathExam(exam,subject,n);total+=paper.length;
   assert.equal(paper.length,len);assert.equal(paper.reduce((n,t)=>n+t.maxPoints,0),points);
   assert.deepEqual(paper,buildMathExam(exam,subject,n));assert.equal(mathExamSpecs[exam+':'+subject].maxPrimary,points);
   paper.forEach((t,i)=>{assert.equal(t.taskNumber,i+1);assert.ok(t.prompt.length>=20&&t.solutionText.length>=20);assert.ok(t.correctAnswer?.length||t.manualReason);assert.doesNotMatch(JSON.stringify(t),/\b(NaN|Infinity|undefined)\b/);ds[i].add(JSON.stringify([t.prompt,t.options,t.illustrationSvg,t.attachments]));});
  }
  ds.forEach((s,i)=>assert.equal(s.size,25,`${exam}:${subject} #${i+1}`));
 }
 assert.equal(total,2700);for(const n of [0,26,1.2,NaN])assert.throws(()=>buildMathExam('ege','math_base',n));assert.throws(()=>buildMathExam('oge','math_base',1));
});
test('mathematics: independent numerical, extremum, root, budget and geometry checks across all seeds',()=>{
 for(const n of all){
  const p=buildMathExam('ege','math_prof',n),k=n+2,b=n%5+2,q=n%4+3;
  const pct=(9+n)/100, p2=q/10;
  const cases=[[true,true,pct*p2],[true,false,pct*(1-p2)],[false,true,(1-pct)*p2],[false,false,(1-pct)*(1-p2)]];
  const prob=cases.filter(([x,y])=>n%2?x!==y:x||y).reduce((sum,c)=>sum+c[2],0);
  assert.ok(Math.abs(answer(p[4])-prob)<1e-8);
  const x=answer(p[5]);assert.ok(Math.abs(n%2?Math.log2(x-k)-b:Math.sqrt(b*x+k*k)-b-k)<1e-9);
  assert.equal(answer(p[10]),k*b**3);
  assert.equal(answer(p[11]),Math.min(...Array.from({length:2*k+1},(_,x)=>x**3-3*k*k*x+q)));
  const base=buildMathExam('ege','math_base',n), w=n+4, factor=3+n%5;
  assert.equal(answer(base[0]),n%2?Math.ceil((w*factor+2)/factor):(1440+100-(22*60+n+3)));
  assert.equal(answer(base[4]),(100-w)/100);
  if(n%2===0){assert.equal(answer(base[11]),2*w);assert.equal(answer(base[12]),w*factor);assert.equal(answer(base[19]),w*5)}
  assert.equal(answer(base[18]),Array.from({length:10},(_,i)=>100+7*n+i).find(i=>i%9===0));
  const oge=buildMathExam('oge','math',n), ogk=n+4,ogb=3+n%5;
  if(n%3===0){const area=(ogk-1)*(ogb-1)*(2+n%3)**2;assert.equal(answer(oge[2]),area);assert.equal(answer(oge[4]),Math.min(area*(7+n%7)+2*(ogk-1)*(ogb-1),area*(8+n%7)))}
  if(n%3===1){const distance=100+5*n,cost=n+53;assert.equal(answer(oge[3]),Number((distance*.02*cost).toFixed(7)));let trips=0;while(trips*distance*cost<n*10000)trips++;assert.equal(answer(oge[4]),trips)}
  if(n%3===2){const use=140+2*n+3*ogk,free=140+2*n,f=98+3*n;assert.equal(answer(oge[4]),Math.min(f+ogb*(use-free),f+25+(ogb+2)*(use-free-10)))}
  assert.equal(answer(oge[7]),((ogk+ogb)**2-ogb*ogb)/ogk);assert.equal(answer(oge[9]),(ogk+ogb)/50);
  assert.equal(answer(oge[14]),Math.hypot(3*ogk,4*ogk)/2);
 }
});
test('EGE informatics: re-solve downloadable relational, tabular, text, dependency, interval and cluster datasets',()=>{
 for(const n of all){
  const t=buildMathExam('ege','informatics',n);
  const [sh,gd,sl]=t[2].attachments.map(x=>csvRows(x).slice(1)),[cat,reg]=[...t[2].prompt.matchAll(/«([^»]+)»/g)].map(v=>v[1]);
  const [,low,high]=t[2].prompt.match(/с (\d+)-го по (\d+)-е/);
  const good=new Map(gd.filter(x=>x[1]===cat).map(x=>[x[0],Number(x[2])])),shops=new Set(sh.filter(x=>x[1]===reg).map(x=>x[0]));
  const units=sl.filter(x=>+x[0]>=+low&&+x[0]<=+high&&shops.has(x[1])&&good.has(x[2])&&x[4]==='продажа').reduce((s,x)=>s+Number(x[3])*good.get(x[2]),0);
  assert.equal(answer(t[2]),units);
  const sheet=csvRows(t[8].attachments[0]).map(x=>x.map(Number));assert.equal(answer(t[8]),sheet.filter(row=>{if(new Set(row).size!==row.length)return false;const s=row.toSorted((x,y)=>x-y);return Math.max(...row)+Math.min(...row)>s[1]+s[2]}).length);
  assert.equal(answer(t[9]),(t[9].attachments[0].content.toLowerCase().match(/[\p{L}]+/gu)||[]).filter(s=>s==='берег').length);
  const seq=t[16].attachments[0].content.split('\n').map(Number),m=3+n%4, sums=seq.slice(0,-1).flatMap((a,i)=>((a%m===0)!==(seq[i+1]%m===0))?[a+seq[i+1]]:[]);assert.equal(t[16].correctAnswer,`${sums.length} ${Math.max(...sums)}`);
  const board=csvRows(t[17].attachments[0]).map(row=>row.map(Number));const memo=new Map();function dp(i,j){const id=i+','+j;if(memo.has(id))return memo.get(id);const next=[];if(i+1<board.length)next.push(dp(i+1,j));if(j+1<board[0].length)next.push(dp(i,j+1));const res=[board[i][j]+(next.length?Math.max(...next.map(z=>z[0])):0),board[i][j]+(next.length?Math.min(...next.map(z=>z[1])):0)];memo.set(id,res);return res}assert.equal(t[17].correctAnswer,dp(0,0).join(' '));
  const rows=csvRows(t[21].attachments[0]).slice(1), done={};while(Object.keys(done).length<rows.length){let progress=0;for(const [id,d,ps] of rows.toReversed()){if(id in done)continue;const pred=ps==='0'?[]:ps.split(',');if(pred.every(x=>x in done)){done[id]=+d+Math.max(0,...pred.map(x=>done[x]));progress++}}assert.ok(progress)}assert.equal(answer(t[21]),Math.max(...Object.values(done)));
  const letters=t[23].attachments[0].content;let best=1;for(let i=0;i<letters.length;i++){let j=i+1;while(j<letters.length&&letters[j]!==letters[j-1])j++;best=Math.max(best,j-i)}assert.equal(answer(t[23]),best);
  const [,prefix,suffix]=t[24].prompt.match(/маске (\d)\?\?(\d)/), div=Number(t[24].prompt.match(/кратные (\d+)/)[1]);const found=[];for(let a=0;a<100&&found.length<3;a++){const val=Number(prefix+String(a).padStart(2,'0')+suffix);if(val%div===0)found.push(val)}assert.equal(found.length,3);assert.equal(t[24].correctAnswer,found.join(' '));
  const events=csvRows(t[25].attachments[0]).slice(1).map(z=>z.map(Number));const time=Array.from({length:Math.max(...events.map(z=>z[2]))+1},()=>0);
  for(let i=1;i<time.length;i++)time[i]=Math.max(time[i-1],...events.filter(z=>z[2]===i).map(z=>time[z[1]]+1));const optimal=Math.max(...time);assert.equal(t[25].correctAnswer,`${optimal} ${time.indexOf(optimal)}`);
  const point=csvRows(t[26].attachments[0]).map(row=>row.map(Number)).toSorted((a,b)=>a[0]-b[0]),clusters=[];let group=[];for(const z of point){if(group.length&&z[0]-group.at(-1)[0]>15){clusters.push(group);group=[]}group.push(z)}clusters.push(group);assert.equal(clusters.length,3);
  const centers=clusters.map(a=>a.map(z=>[z,a.reduce((s,[x,y])=>s+Math.abs(x-z[0])+Math.abs(y-z[1]),0)]).toSorted((p,q)=>p[1]-q[1])[0][0]);
  assert.equal(t[26].correctAnswer,[0,1].map(i=>centers.reduce((s,p)=>s+p[i],0)/3).join(' '));
  assert.equal(t[25].scoring,'pair');assert.equal(t[26].scoring,'pair');
 }
});
test('OGE real practice material and genuine open-ended grading',()=>{
 for(const n of all){
  const p=buildMathExam('oge','informatics',n);const word=p[10].prompt.match(/записей «([^»]+)»/)[1];
  assert.equal(answer(p[10]),p[10].attachments.flatMap(f=>f.content.split('\n')).filter(s=>s.endsWith(': '+word)).length);
  const [,ext,threshold]=p[11].prompt.match(/расширением (\.\w+), размер которых не меньше (\d+)/);assert.equal(answer(p[11]),p[11].attachments.filter(f=>f.name.endsWith(ext)&&Buffer.byteLength(f.content,'utf8')>=Number(threshold)).reduce((sum,f)=>sum+Buffer.byteLength(f.content,'utf8'),0));
  assert.match(p[12].prompt,/13\.1/);assert.match(p[12].prompt,/13\.2/);assert.ok(p[12].attachments.length>=2);
  assert.ok(csvRows(p[13].attachments[0]).length>100);for(const t of p.slice(12))assert.equal(t.correctAnswer,null);
  assert.deepEqual(p.slice(12).map(t=>t.maxPoints),[2,3,2,2]);
 }
});
test('EGE informatics: logic columns are uniquely inferable, bounded game matches exact two-turn search',()=>{
 const permutations=(v)=>v.length?v.flatMap((x,i)=>permutations(v.filter((_,j)=>j!==i)).map(rest=>x+rest)):[''];
 for(const n of all){
  const t=buildMathExam('ege','informatics',n);
  const rows=t[1].prompt.split('\n').slice(-4).map(s=>s.split('|').map(v=>Number(v.trim())));const flip=t[1].prompt.includes('¬x');
  const sol=permutations([...'xyzw']).filter(s=>rows.every(row=>{
   const a=[...'xyzw'].map(ch=>row[s.indexOf(ch)]^Number(flip));return a[0]<=a[1]&&a[1]<=a[2]&&a[2]<=a[3];
  }));assert.deepEqual(sol,[t[1].correctAnswer]);
  const limit=Number(t[18].prompt.match(/не менее (\d+)/)[1]),starts=Array.from({length:limit-1},(_,i)=>i+1),moves=s=>[2*s,s+1];
  const w1=s=>moves(s).some(v=>v>=limit);
  const l1=s=>moves(s).every(v=>v<limit&&w1(v));
  const w2=s=>!w1(s)&&moves(s).some(v=>v<limit&&l1(v));
  const l2=s=>!l1(s)&&moves(s).every(v=>v<limit&&(w1(v)||w2(v)));
  assert.equal(answer(t[18]),starts.find(s=>moves(s).some(v=>v<limit&&w1(v))));
  assert.equal(answer(t[19]),starts.find(w2));assert.equal(answer(t[20]),starts.find(l2));
 }
});
test('EGE informatics: re-evaluate graph, codes, automata, address arithmetic and route algorithms from printed inputs',()=>{
 for(const n of all){
  const t=buildMathExam('ege','informatics',n);
  const grid=t[0].prompt.split('\n').slice(2,7).map(row=>row.split('|').slice(1).map(z=>z.trim()==='—'?0:Number(z))),deg=grid.map(row=>row.filter(Boolean).length),a=deg.indexOf(4),c=deg.indexOf(3),e=deg.indexOf(1);assert.equal(answer(t[0]),grid[a][c]+grid[a][e]);
  const each=2+n,one=2;assert.equal(answer(t[3]),'111'.repeat(each).length+one);
  const threshold=+t[4].prompt.match(/строго больше (\d+)/)[1];let val=1;while(parseInt(val.toString(2)+(val%2?'10':'01'),2)<=threshold)val++;assert.equal(answer(t[4]),val);
  const [,height,width]=t[5].prompt.match(/вперёд (\d+), направо 90°, вперёд (\d+)/),[,dx,dy]=t[5].prompt.match(/перемещается в \((\d+);(\d+)\)/);
  let lattice=0;for(let i=0;i<=Number(width);i++)for(let j=0;j<=Number(height);j++)if(i>=+dx&&j>=+dy)lattice++;assert.equal(answer(t[5]),lattice);
  const [lines,colours]=[+t[6].prompt.match(/и (\d+) строк/)[1],+t[6].prompt.match(/содержит (\d+) цветов/)[1]];let depth=0;while(2**depth<colours)depth++;assert.equal(answer(t[6]),128*lines*depth/8);
  const word=t[7].prompt.match(/слова ([АКМРТ]{5})/)[1],abc='АКМРТ';let num=0;for(let i=0;i<5;i++)num+=abc.indexOf(word[i])*5**(4-i);assert.equal(answer(t[7]),num+1);
  const [,s,l]=t[10].prompt.match(/содержит (\d+) символов, длина кода (\d+)/), count=+t[10].prompt.match(/для (\d+) кодов/)[1];assert.equal(answer(t[10]),Math.ceil(Math.ceil(Math.log2(+s))*Number(l)/8)*count);
  const y=t[11].prompt.match(/[01]{8,}/)[0];if(n%2===0&&t[11].prompt.includes('состояние A')){const parity=[...y].map((_,i)=>[...y.slice(0,i+1)].filter(c=>c==='1').length%2);assert.equal(answer(t[11]),parity.reduce((a,b)=>a+b,0))}else assert.equal(answer(t[11]),[...y].filter(c=>c==='0').length);
  const ip=t[12].prompt.match(/адрес (\d+\.\d+\.\d+\.\d+)/)[1].split('.').map(Number),mask=t[12].prompt.match(/маска (\d+\.\d+\.\d+\.\d+)/)[1].split('.').map(Number);assert.equal(answer(t[12]),ip.reduce((sum,z,i)=>sum+(mask[i]&z),0));
  const [,dig,base,exp,sub]=t[13].prompt.match(/цифр (\d+) в записи \((\d+)\^(\d+) − (\d+)\)/);assert.equal(answer(t[13]),[...(BigInt(base)**BigInt(exp)-BigInt(sub)).toString(+base)].filter(x=>parseInt(x,36)===Number(dig)).length);
  const [,lo,hi]=t[14].prompt.match(/x∈\[(\d+);(\d+)\]/);assert.equal(answer(t[14]),Array.from({length:200},(_,i)=>i).filter(x=>x>=+lo&&x<=+hi).length);
  const [hiF,loF]=[...t[15].prompt.match(/Найдите F\((\d+)\)−F\((\d+)\)/)].slice(1).map(Number);const m=new Map();const F=j=>{if(j<3)return j;if(!m.has(j))m.set(j,F(j-1)+F(j-2)+(1-j%2));return m.get(j)};assert.equal(answer(t[15]),F(hiF)-F(loF));
  if(t[22].prompt.startsWith('В ориентированном графе')){
   const edges=[...t[22].prompt.matchAll(/([A-F])→([A-F]):(\d+)/g)],via=t[22].prompt.match(/посещающего ([A-F])/)[1],routes=[];function dfs(x,dist,seen){if(x==='F'&&seen){routes.push(dist);return}for(const [,u,v,w] of edges)if(u===x)dfs(v,dist+ Number(w),seen||v===via)}dfs('A',0,false);assert.equal(answer(t[22]),Math.min(...routes));
  }else{
   const [,st]=t[22].prompt.match(/начинает с (\d+)/),[,en,mid]=t[22].prompt.match(/к (\d+), проходя через (\d+)/);
   const count=(i,seen)=>{if(i>Number(en))return 0;if(i===Number(en))return Number(seen);return count(i+1,seen||i+1===+mid)+count(i*2,seen||i*2===+mid)};assert.equal(answer(t[22]),count(+st,false));
  }
 }
});
