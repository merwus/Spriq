import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChineseExam,chineseExamSpecs} from '../src/data/examFullChinese.ts';

const banks=Array.from({length:25},(_,i)=>buildChineseExam('ege','chinese',i+1));
const points=[6,...Array(8).fill(1),6,4,...Array(16).fill(1),8,12,5,7,8];
const words=s=>s.split('\n').flatMap(line=>{const m=line.match(/^(\d+)\) (.+)$/u);return m?[m[2]]:[];});
const chosen=t=>t.options[Number(t.correctAnswer)-1];
const signs=s=>[...s.replace(/\s/gu,'')].length;
const phrases=s=>s.split(/[。！？]/u).map(x=>x.trim()).filter(Boolean).length;
const sample=(task)=>task.solutionText.split('\n\n')[0].split('\n').slice(1).join('\n');

test('2027 Chinese EGE official structure: 25 × 32, 194 minutes, 80 primary points, no OGE Chinese',()=>{
 const s=chineseExamSpecs['ege:chinese'];
 assert.equal(s.sourceUrl,'https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/kya_11_2027.zip');
 assert.deepEqual([s.totalTasks,s.durationMinutes,s.maxPrimary,s.part1Count,s.part2Start],[32,194,80,29,30]);
 assert.deepEqual(Object.keys(chineseExamSpecs),['ege:chinese']);
 assert.deepEqual(buildChineseExam('oge','chinese',1),[]);
 assert.deepEqual(buildChineseExam('ege','chinese',0),[]);
 assert.deepEqual(buildChineseExam('ege','chinese',26),[]);
 assert.deepEqual(buildChineseExam('ege','english',1),[]);
 assert.equal(points.length,32);
 for(const [i,tasks] of banks.entries()){
  assert.deepEqual(tasks.map(t=>t.taskNumber),Array.from({length:32},(_,i)=>i+1),'variant '+(i+1));
  assert.deepEqual(tasks.map(t=>t.maxPoints),points);
  assert.equal(tasks.reduce((s,t)=>s+t.maxPoints,0),80);
  assert.equal(tasks.slice(0,29).every(t=>t.part===1),true);
  assert.equal(tasks.slice(29).every(t=>t.part===2),true);
  assert.equal(tasks.slice(27).every(t=>t.correctAnswer===null&&t.options===null&&t.manualReason?.length>20),true);
  assert.equal(tasks.slice(0,27).every(t=>typeof t.correctAnswer==='string'),true);
  assert.equal(tasks.every(t=>t.prompt.length>10&&t.solutionText.length>12&&!/\bTODO\b|NaN|undefined/u.test(t.prompt)),true);
 }
});

test('each numbered position has 25 genuinely distinct stimuli, not a cosmetic variant identifier',()=>{
 for(let slot=0;slot<32;slot++){
  const stimuli=banks.map(t=>[t[slot].prompt,t[slot].audioText??'',t[slot].illustrationSvg??''].join('\u0000'));
  assert.equal(new Set(stimuli).size,25,'slot '+(slot+1));
 }
 assert.equal(new Set(banks.map(t=>t[25].prompt)).size,25,'different meaningful word-order contexts');
});

test('matching, gap completion and short answers are deterministic, legal and internally reconstructable',()=>{
 for(const [i,tasks] of banks.entries()){
  for(const slot of [1,10,11]){
   const t=tasks[slot-1],items=words(t.prompt),digits=[...t.correctAnswer].map(Number),count=slot===11?4:6;
   assert.equal(t.scoring,'positional');assert.equal(t.options,null);
   assert.equal(items.length,count+1);assert.equal(new Set(items).size,count+1);
   assert.equal(digits.length,count);assert.equal(new Set(digits).size,count);
   assert.ok(digits.every(d=>Number.isInteger(d)&&d>=1&&d<=items.length));
   if(slot!==11)for(let k=0;k<count;k++){
    const expected=String.fromCharCode(65+k)+' → '+digits[k]+'. '+items[digits[k]-1];
    assert.ok(t.solutionText.includes(expected));
   }else{
    let k=0,expanded=t.prompt.split('\n\n')[1].replace(/\[[A-D]\]/gu,()=>items[digits[k++]-1]);
    assert.equal(k,4);
    assert.ok(t.solutionText.endsWith(expanded),'gap reconstruction for variant '+(i+1));
   }
  }
  for(const t of tasks.slice(0,27).filter(t=>t.options)){
   const size=t.taskNumber>=15?4:3;
   assert.equal(t.options.length,size);
   assert.equal(new Set(t.options).size,size,'duplicate choice '+t.taskNumber+' / '+(i+1));
   assert.match(t.correctAnswer,/^[1-4]$/);
   assert.ok(chosen(t)?.length);
   if(t.taskNumber<=5||t.taskNumber>=15)assert.ok(t.solutionText.startsWith('Верный вариант: '+chosen(t)+'.'));
  }
  assert.deepEqual(buildChineseExam('ege','chinese',i+1),tasks);
 }
 for(let slot=15;slot<=27;slot++){
  assert.equal(new Set(banks.map(items=>items[slot-1].correctAnswer)).size,4,'non-fixed correct choice position in slot '+slot);
 }
});

test('listening groups share one bounded Mandarin transcript and no transcript is shown within the stimulus',()=>{
 for(const tasks of banks){
  assert.equal(tasks[0].audioLocale,'zh-CN');
  assert.match(tasks[0].audioText,/第一段。[\s\S]+第六段。/u);
  const a=tasks.slice(1,5),b=tasks.slice(5,9),r=tasks.slice(11,14);
  assert.equal(new Set(a.map(t=>t.audioText)).size,1);assert.equal(new Set(b.map(t=>t.audioText)).size,1);
  assert.match(a[0].audioText,/男：/u);assert.match(a[0].audioText,/女：/u);
  assert.equal((b[0].audioText.match(/主持人：/gu)??[]).length,2);
  assert.equal((b[0].audioText.match(/受访者：/gu)??[]).length,2);
  for(const t of tasks.slice(0,9)){
   assert.equal(t.audioLocale,'zh-CN');assert.equal(t.audioUrl,undefined);
   assert.ok(t.audioText.length>=60&&t.audioText.length<=2600);
   assert.ok(!t.prompt.includes(t.audioText),'transcript leakage');
  }
  assert.equal(tasks.slice(9).every(t=>!t.audioText),true);
  assert.equal(new Set(r.map(t=>t.prompt.split('\n\n').slice(0,2).join('\n\n'))).size,1,'coherent reading shared stimulus');
  for(const t of [...b,...r])assert.ok(t.solutionText.startsWith(t.correctAnswer+' —'));
 }
});

test('all 25 original personal letters and essays include plausible reviewed examples within FIPI volumes; oral tasks are never auto-scored',()=>{
 for(const [i,tasks] of banks.entries()){
  const [letter,essay,ad,picture,compare]=tasks.slice(27);
  const l=sample(letter),e=sample(essay),p=sample(picture),c=sample(compare);
  assert.ok(signs(l)>=150&&signs(l)<=190,'letter length '+(i+1)+': '+signs(l));
  assert.ok(signs(e)>=160&&signs(e)<=200,'essay length '+(i+1)+': '+signs(e));
  assert.equal((l.match(/？/gu)??[]).length,3,'letter asks three questions '+(i+1));
  assert.ok(e.includes('首先')&&e.includes('其次')&&e.includes('最后'),'three arguments');
  assert.equal((sample(ad).match(/？/gu)??[]).length,5,'five questions');
  assert.ok(phrases(p)>=10&&phrases(p)<=12,'picture phrases '+(i+1)+': '+phrases(p));
  assert.ok(phrases(c)>=12&&phrases(c)<=15,'project phrases '+(i+1)+': '+phrases(c));
  assert.ok(p.includes('留')&&p.includes('为什么')===false&&p.includes('因为'),'photo rationale');
  assert.ok(c.includes('不同的是，')&&c.includes('而')&&c.includes('优点')&&c.includes('但是')&&c.includes('不过'),'explicit comparison with advantages and drawbacks');
  if(i===16)assert.match(c,/不同的是，第一张图里的人使用展开的纸质地图，而第二张图里的人借助手机屏幕上的导航路线。/u,'V17 distinguishes means of navigation, not locations');
  for(const [task,count] of [[picture,3],[compare,2]]){
   const svg=task.illustrationSvg;
   assert.match(svg,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
   assert.ok(svg.length>1800&&!/<(?:script|foreignObject)|\s(?:href|on[a-z]+)=/iu.test(svg));
   assert.equal((svg.match(/<g transform="translate\(\d+ 10\)">/gu)??[]).length,count,'panel count');
   assert.equal((svg.match(/text-anchor="middle">\d<\/text>/gu)??[]).length,count);
  }
 }
});

test('independent key review: 25 x four dialogue answers, pinyin, classifiers, numerals and particles',()=>{
 // These expected semantic answers were read against the authored dialogue
 // printout; they are independent of option order or the PRNG implementation.
 const expectedDialogue=[
 ['星期三','四点','老师','妹妹'],['学校','十一点','车灯','八点'],['最后一章','男同学家里','火车上','下星期一'],
 ['利用自然光','人进出太吵','柜子旁边','拿颜料'],['摄影','相机包','星期日上午','一百元以内'],['七点','票卖完了','电影院入口','女同学'],
 ['番茄鸡蛋','排队的人多','教室','三点半'],['科技馆','可能下雨','免费','十点半'],['昨天就完成了','蓝色文件夹','拿错书包','四点前发照片'],
 ['一公斤苹果','两个','社区市场','购物袋'],['断了一根线','昨天训练时','换了一把球拍','二号馆'],['早晨','下午','两周','做图表'],
 ['白衬衫','半个小时','新小礼堂','比较靠前'],['坐七路车','原来的路封了','约二十五分钟','继续步行'],['星期三','开会','运动会','周四早上'],
 ['太小','换一把大的','包里','六点'],['老建筑','星期五以前','五张','老邮局'],['小的','方便带到学校','例句','三个'],
 ['扔掉','备份资料','电池','下午两点'],['欢迎参观者','学校历史','实际参观时','两分钟'],['看花','西门','五点半','两站'],
 ['游泳馆清洗水池','走路半小时','上课','三点半'],['两张图','时间太早','发送最新报告链接','一起检查'],['元宵节','外婆','自己画的画','星期一'],
 ['练习小提琴','今天早上','图书整理','陪弟弟']
 ];
 const expectedPinyin='xuéxí túshū bǐsài zhǔnbèi jīchǎng shuǐguǒ fùjìn fāxiàn zhàoxiàng bāngzhù chéngshì gōngyuán jiànkāng xuéxiào shíjiān kùnnán yīshēng diànyǐng yǔyán lìshǐ lǚxíng tǐyù yùndòng huánjìng jiérì'.split(' ');
 const expectedClass='本 双 辆 束 张 条 封 支 棵 座 杯 把 篇 匹 架 顶 头 面 张 串 道 只 栋 个 碗'.split(' ');
 const expectedNumber='第十七 二十八 第三十四 四十九 第五十六 六十三 第七十五 八十二 第九十六 一百零三 第一百一十六 一百二十四 第一百三十八 一百四十五 第一百五十九 一百六十七 第一百七十二 一百八十四 第一百九十九 二百零七 第二百一十九 二百三十六 第二百四十八 三百一十五 第四百零二'.split(' ');
 const particle='的 地 得 的 地 得 的 地 得 的 地 得 的 地 得 的 地 得 的 地 得 的 地 得 的'.split(' ');
 const possibility='不 不 不 得 不 得 得 不 不 得 不 不 得 不 得 不 得 不 得 不 不 不 得 得 不'.split(' ');
 for(const [i,tasks] of banks.entries()){
  assert.deepEqual(tasks.slice(1,5).map(chosen),expectedDialogue[i]);
  assert.equal(chosen(tasks[14]),expectedPinyin[i]);
  assert.equal(chosen(tasks[15]),expectedClass[i]);
  assert.equal(chosen(tasks[18]),expectedNumber[i]);
  assert.equal(chosen(tasks[20]),particle[i]);
  assert.equal(chosen(tasks[23]),possibility[i]);
 }
});
