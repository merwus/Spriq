import {buildFullVariantTasks,getVariantSummaries,type ExamKind,type VariantSummary} from '../data/examCatalog.ts';
import type {EgeFullTask} from '../data/egeCatalog.ts';
import {examKey,readRun} from '../components/exams/examAttempt.ts';
import {skillTag,type Obs,type SkillRow,type SkillTag} from './adaptiveExam.ts';

export interface PracticeItem{task:EgeFullTask;variant:VariantSummary;tag:SkillTag}
function transfer(base:PracticeItem,n:number):PracticeItem|null{
 const {task,variant,tag}=base;
 if(variant.exam!=='ege'||variant.subjectId!=='informatics')return null;
 const template=tag.id.endsWith(':program-count-checkpoint')?'board-routes':tag.id.endsWith(':shortest-path-checkpoint')?'journey-legs':null;
 if(!template)return null;
 let prompt:string,key:number,solution:string;
 if(template==='board-routes'){
   // Transfer: materialise two different state spaces, rather than repeat the paper's +1/×2 story.
   const via=4+n,end=via+3+n%3,blocked=end-1;
   const paths=(start:number,finish:number)=>{const a:number[]=Array(finish+1).fill(0);a[start]=1;for(let i=start+1;i<=finish;i++)if(i!==blocked)a[i]=(a[i-1]??0)+(a[i-2]??0);return a[finish];};
   const left=paths(0,via),right=paths(via,end);key=left*right;
   prompt='На дорожке от 0 до '+end+' робот ходит вперёд на 1 или 2 клетки. В клетке '+via+' нужно взять ключ, а в клетку '+blocked+' заходить нельзя. Сколько разных последовательностей команд доведут робота от старта до конца с ключом?';
   solution='Считайте пути до каждой клетки из двух предшествующих, для закрытой клетки запишите 0. До ключа получается '+left+' путей, от ключа до финиша '+right+'. Любой первый отрезок сочетается с любым вторым: '+left+' × '+right+' = '+key+'.';
 }else{
   const a=3+n%7,b=2+n,c=5+n%3,d=4+n%5,f=2+n%4,g=3+n%2;
   key=Math.min(a+b,c)+Math.min(d,f+g);
   prompt='Автобус должен забрать посылку на почте. До почты можно доехать напрямую за '+c+' мин или через рынок ('+a+' и '+b+' мин). От почты до вокзала есть прямой путь за '+d+' мин и путь через парк ('+f+' и '+g+' мин). Прямой автобус от старта до вокзала едет 2 мин, но не проходит через почту. Каково минимальное время пути с получением посылки? Остановки времени не добавляют.';
   solution='Путь через почту разбивается на две независимые части. Складываем минимум до почты ('+Math.min(a+b,c)+') и минимум от неё до вокзала ('+Math.min(d,f+g)+'). Прямой автобус не подходит. Итого '+key+' мин.';
 }
 return {variant,tag:{...tag,family:'transfer.1:'+template},task:{...task,id:'adaptive_transfer1_'+template+'_'+n,prompt,correctAnswer:String(key),numericAnswer:String(key),solutionText:solution,options:null,attachments:undefined,illustrationSvg:undefined,scoring:'exact',maxPoints:1}};
}
export function legacyExposure(scope:string,exam:ExamKind,sets:VariantSummary[]):Set<string>{
 const seen=new Set<string>();try{for(const v of sets){
 const r=readRun(localStorage.getItem(examKey(scope,exam,'mock:'+v.id)));
 if(r?.ended){for(let i=1;i<=v.totalTasks;i++)seen.add(v.id+'_t'+i);}
 const d=JSON.parse(localStorage.getItem(examKey(scope,exam,'practice:'+v.id))??'{}');if(d&&typeof d==='object')for(const [n,row] of Object.entries(d)){if(row&&typeof row==='object'&&'checked'in row&&row.checked===true)seen.add(v.id+'_t'+n);}
 }}catch{/* optional backward-compatible exclusion */}return seen;
}
export function choosePractice(exam:ExamKind,subject:string,obs:Obs[],skill:SkillRow|null,extraSeen=new Set<string>(),now=Date.now(),manual=false):PracticeItem[]{
 const sets=getVariantSummaries(exam,subject),seen=new Set([...extraSeen,...obs.map(x=>x.task)]);
 if(!sets.length)return [];
 const observed=new Set(obs.filter(o=>o.status!=='empty'&&o.status!=='manual').map(o=>o.skill.id));
 const out:PracticeItem[]=[],same:PracticeItem[]=[],different:PracticeItem[]=[];
 for(const variant of sets){
 const tasks=buildFullVariantTasks(exam,subject,variant),items=tasks.filter(t=>manual?!t.correctAnswer:!!t.correctAnswer).map(task=>({task,variant,tag:skillTag(exam,subject,task)}));
 if(skill){
 for(const i of items){if(i.tag.id!==skill.tag.id)continue;
 if(!seen.has(i.task.id))(skill.families.has(i.tag.family)?same:different).push(i);
 // Candidates are generated only for the explicitly verified pair of transferable objectives.
 if(skill.tag.curated&&now-skill.sample.at>=86400000&&out.length===0){
 for(let n=1;n<=12;n++){const q=transfer(i,n);if(!q)break;if(!seen.has(q.task.id)&&!skill.families.has(q.tag.family)){out.push(q);break;}}
 }
 }
 }else{
 const eligible=items.filter(i=>!seen.has(i.task.id)&&!out.some(q=>q.tag.id===i.tag.id));
 const pilot=exam==='ege'&&subject==='informatics'?[23,12,2]:[1,Math.ceil(tasks.length/2),Math.floor(tasks.length*2/3)];
 eligible.sort((a,b)=>{const rank=(i:PracticeItem)=>{const n=pilot.indexOf(i.task.taskNumber);return (observed.has(i.tag.id)?1000:0)+(n<0?100+i.task.taskNumber:n);};return rank(a)-rank(b);});
 for(const item of eligible){if(out.length<3&&!out.some(q=>q.tag.id===item.tag.id))out.push(item);}if(out.length>=3)break;
 }
 }
 return skill?[...out,...different,...same].slice(0,3):out;
}
