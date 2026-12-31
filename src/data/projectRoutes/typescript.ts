import type { ProjectRouteMilestone, ProjectRoutePlan } from './types';
const groups=[
 ['ts_primitives','ts_nullish_runtime_v2','ts_union','ts_const','ts_narrow'],
 ['ts_arrays','ts_tuples','ts_types','ts_readonly','ts_record'],
 ['ts_funcs','ts_generics','ts_partial','ts_pick'],
 ['ts_runtime_json_v2','ts_discriminated','ts_guard'],
 ['ts_async'],
 ['ts_modules_tsconfig'],
];
function step(id:string,n:number,title:string,path:string,prompt:string,starter:string,reference:string,testCode:string,hints:string[],acceptance:string[]):ProjectRouteMilestone{
 return {id,title,topicIds:groups[n-1],path,prompt,starter,reference,testCode,hints,acceptance};
}
function options(domain:string):Record<string,string>{
 return {
 ts_structural:'Добавьте брендированный тип идентификатора '+domain+' с фабрикой, запрещающей смешение двух ID.',
 ts_classes:'Выделите абстрактный репозиторий '+domain+' и два класса (память/файл) с контрактом.',
 ts_unknown_never:'Добавьте исчерпывающий switch по командам '+domain+' с assertNever; протестируйте незнакомый kind.',
 ts_overloads:'Реализуйте перегруженный поиск '+domain+' по id и по предикату с согласованным типом результата.',
 ts_generic_constraints:'Создайте update<T,K extends keyof T> с типобезопасным присваиванием поля '+domain+'.',
 ts_indexed_typeof:'Выведите тип записи '+domain+' из readonly-каталога через typeof и T[number].',
 ts_conditional_infer:'Создайте условный тип ResultOf<T> с infer для unwrap результата '+domain+'.',
 ts_mapped_types:'Создайте mapped type изменяемой формы '+domain+', исключив вычисляемые поля.',
 ts_template_literals:'Типизируйте каналы событий '+domain+' как template literal keys.',
 ts_utility_deep:'Выведите тип async результата '+domain+' через Awaited<ReturnType<...>>.',
 ts_ambient_dts:'Добавьте .d.ts для адаптера внешней библиотеки '+domain+' без any, проверьте tsc.',
 ts_event_loop:'Реализуйте отмену отложенного расчёта '+domain+' по AbortSignal и отдельный тест очереди microtasks.',
 ts_perf_errors:'Добавьте Result union ошибок '+domain+' и измерьте производительность на 10000 синтетических записей.',
 };
}
const cmds=['npx tsc --strict --target ES2022 --module commonjs --outDir dist src/main.ts',
 'node -e "const fs=require(\'node:fs\');console.log(require(\'./dist/main.js\').renderFromJson(fs.readFileSync(process.argv[1],\'utf8\')))" data.json > report.html',
 'Откройте report.html в браузере локально; поле поиска фильтрует строки.'];
const fixture=(obj:unknown)=>[{path:'data.json',code:JSON.stringify(obj,null,2)}];
/** Only user data is inserted from supportFiles. The final student source builds
 * the HTML itself, including escaped output and a local search control. */
const shell=`
function esc(value:unknown):string {
 return String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]!));
}
function html(title:string,body:string):string {
 return '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>body{font:16px system-ui;margin:2rem;color:#173b3b;background:#f7f8f4}h1{color:#075b59}main{display:grid;gap:12px}section,details,article{background:white;border:1px solid #d5e0dc;border-radius:12px;padding:12px}input{font:inherit;padding:8px;width:min(24rem,90%)}table{border-collapse:collapse;width:100%}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:left}[hidden]{display:none!important}</style><h1>'+esc(title)+'</h1><label>Поиск <input id="filter" type="search" placeholder="Поиск по отчёту"></label><main>'+body+'</main><script>const q=document.querySelector("#filter");q.addEventListener("input",()=>document.querySelectorAll("[data-row]").forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(q.value.toLowerCase())));</script></html>';
}
`;
const shellStarter=`
function esc(value:unknown):string {
 // TODO: HTML escaping
 throw new Error("TODO");
}
function html(title:string,body:string):string {
 // TODO: полноценный локальный HTML; добавьте поиск по data-row
 throw new Error("TODO");
}
`;
const browserEntry=(sample:unknown)=>`
declare const input: (()=>string)|undefined;
if(typeof input==="function"){
 let raw:string;
 try{raw=input()}catch{raw=JSON.stringify(`+JSON.stringify(sample)+`)}
 console.log(renderFromJson(raw));
}
`;
const kanbanData={tasks:[{id:'a',title:'План',status:'todo',estimate:2},{id:'b',title:'Проверить',status:'doing',estimate:1}],commands:[{type:'move',id:'a',status:'done'}]};
export const TYPESCRIPT_PROJECT_ROUTES:ProjectRoutePlan[]=[
{
 projectId:'ts_kanban_workspace',langId:'typescript',mode:'workspace',title:'Локальная Kanban-доска и история изменений',
 summary:'Типизированные карточки, колонки, оценки, команды перемещения/редактирования из JSON, HTML-доска с поиском. CLI-генератор статического локального отчёта, не командная SPA в реальном времени.',
 features:['Валидация карточек','Неизменяемые колонки и оценки','Команды move/edit','HTML-доска с локальным поиском'],outcome:'Измените data.json (tasks, commands), скомпилируйте и получите локальную доску.',
 entryPath:'src/main.ts',runCommands:cmds,supportFiles:fixture(kanbanData),extensions:['React-доска с drag/drop и локальной записью состояния'],topicExtensions:options('карточек Kanban'),milestones:[
 step('kanban-model',1,'Тип карточки и граничные значения','src/model.ts','Создайте STATUSES as const todo/doing/done, Status и Task. readTask(unknown) проверяет id/title/status и целую estimate>=0 (null/undefined→0). statusOf возвращает Status либо ошибку.',
 `export const STATUSES=["todo","doing","done"] as const;
export type Status=typeof STATUSES[number];
export interface Task {readonly id:string;title:string;status:Status;estimate:number}
export function statusOf(value:unknown):Status {
 // TODO: проверить union
 throw new Error("TODO");
}
export function readTask(value:unknown):Task {
 // TODO: проверить поля и ?? для estimate
 throw new Error("TODO");
}
`,`export const STATUSES=["todo","doing","done"] as const;
export type Status=typeof STATUSES[number];
export interface Task {readonly id:string;title:string;status:Status;estimate:number}
export function statusOf(value:unknown):Status {
 if(value==="todo"||value==="doing"||value==="done")return value;
 throw new Error("status");
}
export function readTask(value:unknown):Task {
 if(typeof value!=="object"||value===null)throw new Error("task");
 const v=value as Record<string,unknown>, estimate=v.estimate??0;
 if(typeof v.id!=="string"||!v.id.trim()||typeof v.title!=="string"||!v.title.trim()||typeof estimate!=="number"||!Number.isInteger(estimate)||estimate<0)throw new Error("task");
 return {id:v.id.trim(),title:v.title.trim(),status:statusOf(v.status),estimate};
}
`,`function test_card(){assert(readTask({id:"a",title:"X",status:"todo",estimate:0}).estimate===0);assert(readTask({id:"b",title:"Y",status:"done"}).estimate===0);}
function test_bad(){let failed=0;for(const x of [{id:"x",title:"T",status:"bad"},{id:"x",title:"T",status:"todo",estimate:-1},null])try{readTask(x)}catch{failed++}assert(failed===3);}
`,['Сужайте unknown до объекта.','?? сохраняет допустимый ноль.'],['Неверный status/estimate отклонён.']),
 step('kanban-board',2,'Колонки и объём работ','src/board.ts','board(values) → readonly Task[] без повторных id. columns(tasks) → Record<Status,Task[]>; totals(tasks) → Record<Status,readonly [count,estimateSum]>. Не изменяйте массив.',
 `import {Task,Status,readTask,STATUSES} from "./model";
export function board(values:readonly unknown[]):readonly Task[]{
 // TODO: валидация + уникальность
 throw new Error("TODO");
}
export function columns(tasks:readonly Task[]):Record<Status,Task[]>{
 // TODO: разложить по статусу
 throw new Error("TODO");
}
export function totals(tasks:readonly Task[]):Record<Status,readonly [number,number]>{
 // TODO: count/sum
 throw new Error("TODO");
}
`,`import {Task,Status,readTask} from "./model";
export function board(values:readonly unknown[]):readonly Task[]{
 const tasks=values.map(readTask);
 if(new Set(tasks.map(t=>t.id)).size!==tasks.length)throw new Error("duplicate");
 return tasks;
}
export function columns(tasks:readonly Task[]):Record<Status,Task[]>{
 return {todo:tasks.filter(t=>t.status==="todo"),doing:tasks.filter(t=>t.status==="doing"),done:tasks.filter(t=>t.status==="done")};
}
export function totals(tasks:readonly Task[]):Record<Status,readonly [number,number]>{
 const c=columns(tasks),pair=(xs:Task[]):readonly [number,number]=>[xs.length,xs.reduce((sum,t)=>sum+t.estimate,0)];
 return {todo:pair(c.todo),doing:pair(c.doing),done:pair(c.done)};
}
`,`function test_board(){const xs=board([{id:"a",title:"A",status:"todo",estimate:2},{id:"b",title:"B",status:"todo",estimate:3},{id:"c",title:"C",status:"done"}]);assert(columns(xs).doing.length===0);assert.deepEqual(totals(xs).todo,[2,5]);assert.deepEqual(totals(xs).done,[1,0]);}
function test_dup(){let bad=false;const row={id:"a",title:"A",status:"todo"};try{board([row,row])}catch{bad=true}assert(bad);}
`,['Сначала создайте список через readTask.','Record всегда содержит все три статуса.'],['Пустая колонка имеет [0,0].','Дубликаты не допускаются.']),
 step('kanban-edit',3,'Неизменяемые команды изменения','src/actions.ts','Patch=Partial<Pick<Task,"title"|"status"|"estimate">>. replace<T extends {id:string}> меняет только запись с id, неизвестный id вызывает ошибку. editTask применяет Patch через readTask, не мутируя исходник.',
 `import {Task,readTask} from "./model";
export type Patch=Partial<Pick<Task,"title"|"status"|"estimate">>;
export function replace<T extends {id:string}>(rows:readonly T[],id:string,fn:(row:T)=>T):T[]{
 // TODO: заменить одну запись
 throw new Error("TODO");
}
export function editTask(rows:readonly Task[],id:string,patch:Patch):Task[]{
 // TODO: валидация и неизменяемость
 throw new Error("TODO");
}
`,`import {Task,readTask} from "./model";
export type Patch=Partial<Pick<Task,"title"|"status"|"estimate">>;
export function replace<T extends {id:string}>(rows:readonly T[],id:string,fn:(row:T)=>T):T[]{
 if(!rows.some(r=>r.id===id))throw new Error("missing id");
 return rows.map(r=>r.id===id?fn(r):r);
}
export function editTask(rows:readonly Task[],id:string,patch:Patch):Task[]{
 return replace(rows,id,t=>readTask({...t,...patch,id:t.id}));
}
`,`import {board} from "./board";
function test_edit(){const rows=board([{id:"a",title:"A",status:"todo",estimate:3},{id:"b",title:"B",status:"done"}]);const next=editTask(rows,"a",{status:"doing",estimate:0});assert(rows[0].status==="todo"&&next[0].status==="doing"&&next[0].estimate===0&&next[1]===rows[1]);}
function test_bad(){let n=0;const rows=board([{id:"a",title:"A",status:"todo"}]);try{editTask(rows,"missing",{})}catch{n++}try{editTask(rows,"a",{title:" "})}catch{n++}assert(n===2);}
`,['Generic replace не знает предметную область.','Patch проверяется readTask.'],['Исходный массив не меняется.','Неверные команды отклоняются.']),
 step('kanban-json',4,'JSON и команды перемещения','src/commands.ts','Command union move(id,status) или rename(id,title). isObject — type guard. parseBoard(raw) проверяет объект с tasks и commands (оба массивы, commands по умолчанию []), команды проверяет без as Command. applyCommands использует editTask по порядку.',
 `import {Status,Task,statusOf} from "./model";
import {board} from "./board";
import {editTask} from "./actions";
export type Command={type:"move";id:string;status:Status}|{type:"rename";id:string;title:string};
export function isObject(v:unknown):v is Record<string,unknown>{
 // TODO: guard
 throw new Error("TODO");
}
export function parseBoard(raw:string):{tasks:readonly Task[];commands:Command[]}{
 // TODO: JSON и проверка команд
 throw new Error("TODO");
}
export function applyCommands(tasks:readonly Task[],commands:readonly Command[]):readonly Task[]{
 // TODO: switch по type
 throw new Error("TODO");
}
`,`import {Status,Task,statusOf} from "./model";
import {board} from "./board";
import {editTask} from "./actions";
export type Command={type:"move";id:string;status:Status}|{type:"rename";id:string;title:string};
export function isObject(v:unknown):v is Record<string,unknown>{return typeof v==="object"&&v!==null&&!Array.isArray(v);}
export function parseBoard(raw:string):{tasks:readonly Task[];commands:Command[]}{
 const data:unknown=JSON.parse(raw);
 if(!isObject(data)||!Array.isArray(data.tasks)||!Array.isArray(data.commands??[]))throw new Error("board");
 const commands=(data.commands??[]) as unknown[];
 return {tasks:board(data.tasks),commands:commands.map((v):Command=>{
   if(!isObject(v)||typeof v.id!=="string")throw new Error("command");
   if(v.type==="move")return {type:"move",id:v.id,status:statusOf(v.status)};
   if(v.type==="rename"&&typeof v.title==="string")return {type:"rename",id:v.id,title:v.title};
   throw new Error("command");
 })};
}
export function applyCommands(tasks:readonly Task[],commands:readonly Command[]):readonly Task[]{
 return commands.reduce<readonly Task[]>((rows,c)=>c.type==="move"?editTask(rows,c.id,{status:c.status}):editTask(rows,c.id,{title:c.title}),tasks);
}
`,`function test_commands(){const p=parseBoard(JSON.stringify({tasks:[{id:"a",title:"A",status:"todo"}],commands:[{type:"move",id:"a",status:"done"},{type:"rename",id:"a",title:"Finished"}]}));const r=applyCommands(p.tasks,p.commands);assert(r[0].status==="done"&&r[0].title==="Finished"&&p.tasks[0].status==="todo");}
function test_bad(){let bad=false;try{parseBoard('{"tasks":[],"commands":[{"type":"oops","id":"a"}]}')}catch{bad=true}assert(bad);}
`,['JSON.parse возвращает непроверенное значение.','Discriminant type выбирает действительную форму.'],['Команды проверяются и применяются последовательно.']),
 step('kanban-store',5,'Загрузка несколькими наборами','src/store.ts','buildBoard(raw) применяет parseBoard/applyCommands, возвращает cards и totals; loadBoards(raws) асинхронно координирует вычисление Promise.all. Ошибка входного набора не превращается в пустую доску.',
 `import {parseBoard,applyCommands} from "./commands";
import {totals} from "./board";
export function buildBoard(raw:string){
 // TODO: собрать доску
 throw new Error("TODO");
}
export async function loadBoards(raws:readonly string[]){
 // TODO: Promise.all
 throw new Error("TODO");
}
`,`import {parseBoard,applyCommands} from "./commands";
import {totals} from "./board";
export function buildBoard(raw:string){
 const {tasks,commands}=parseBoard(raw),cards=applyCommands(tasks,commands);
 return {cards,summary:totals(cards)};
}
export async function loadBoards(raws:readonly string[]){
 return Promise.all(raws.map(async raw=>{await Promise.resolve();return buildBoard(raw);}));
}
`,`async function test_batch(){const a=JSON.stringify({tasks:[{id:"a",title:"A",status:"todo",estimate:3}],commands:[]}),b=JSON.stringify({tasks:[{id:"b",title:"B",status:"done",estimate:5}]});const r=await loadBoards([a,b]);assert.deepEqual(r[0].summary.todo,[1,3]);assert.deepEqual(r[1].summary.done,[1,5]);}
async function test_error(){let failed=false;try{await loadBoards(["not json"])}catch{failed=true}assert(failed);}
`,['Не скрывайте отклонённый Promise.','Используйте фактический buildBoard.'],['Разные наборы имеют разные итоговые колонки.']),
 step('kanban-app',6,'Экспорт локальной Kanban-доски','src/main.ts','renderFromJson(raw) использует buildBoard/columns, формирует HTML из трёх колонок, каждая с раскрываемым details и карточками data-row. Экранируйте заголовки, добавьте локальный поиск. data.json меняется пользователем.',
 `import {buildBoard} from "./store";
import {columns} from "./board";
import {STATUSES} from "./model";
`+shellStarter+`export function renderFromJson(raw:string):string{
 // TODO: три колонки и итоговые показатели
 throw new Error("TODO");
}
`+browserEntry(kanbanData),`import {buildBoard} from "./store";
import {columns} from "./board";
import {STATUSES} from "./model";
`+shell+`export function renderFromJson(raw:string):string{
 const {cards,summary}=buildBoard(raw),groups=columns(cards);
 return html("Kanban",STATUSES.map(s=>'<details open><summary>'+s+' — '+summary[s][0]+' задач, '+summary[s][1]+' баллов</summary>'+groups[s].map(t=>'<article data-row><strong>'+esc(t.title)+'</strong><p>'+esc(t.id)+' · '+t.estimate+'</p></article>').join("")+'</details>').join(""));
}
`+browserEntry(kanbanData),`function test_html(){const data=JSON.stringify({tasks:[{id:"x",title:"<script>",status:"todo",estimate:2}],commands:[{type:"move",id:"x",status:"done"}]});const page=renderFromJson(data);assert(page.includes("done — 1 задач, 2 баллов")&&page.includes("&lt;script&gt;")&&page.includes("type=\\"search\\""));}
function test_other(){const page=renderFromJson('{"tasks":[{"id":"y","title":"Review","status":"doing"}]}');assert(page.includes("doing — 1 задач")&&page.includes("Review")&&!page.includes("&lt;script&gt;"));}
`,['Состояние и итоги приходят из store, не из demo.','Пользовательские строки экранируются, поиск работает в экспортированном HTML.'],['Контрастные JSON дают разные колонки.','Node CLI создаёт открываемый HTML без сетевого сервиса.']),
 ],
},


{
 projectId:'ts_saas_lms',langId:'typescript',mode:'workspace',title:'Локальный мини-LMS: каталог и прогресс',
 summary:'Каталог уроков, проверка попыток, модель ролей и прогресс на JSON-данных; CLI создаёт HTML с фильтром. Не онлайн SaaS, SSR или удалённая авторизация.',
 features:['Уроки и курс с типизированным контрактом','Результаты попыток и порог освоения','Команды submit/reset с локальной моделью ролей','HTML-прогресс'],outcome:'Измените data.json с уроками и командами, получите прогресс и отчёт.',
 entryPath:'src/main.ts',runCommands:cmds,supportFiles:fixture({lessons:[{id:'one',course:'TS',title:'Типы',pass:60},{id:'two',course:'TS',title:'Union',pass:80}],commands:[{type:'submit',role:'student',id:'one',score:75}]}),extensions:['Next.js + реальная авторизация и БД'],topicExtensions:options('уроков и прогресса'),milestones:[
 step('lms-model',1,'Тип урока и порог','src/model.ts','Lesson readonly id/course/title/pass. readLesson проверяет строки и целый pass 0..100 (nullish default=60, сохранять 0). Role student|teacher, roleOf проверяет значение.',
 `export const ROLES=["student","teacher"] as const;
export type Role=typeof ROLES[number];
export interface Lesson{readonly id:string;course:string;title:string;pass:number}
export function roleOf(v:unknown):Role{
 // TODO: union
 throw new Error("TODO");
}
export function readLesson(v:unknown):Lesson{
 // TODO: validate
 throw new Error("TODO");
}
`,`export const ROLES=["student","teacher"] as const;
export type Role=typeof ROLES[number];
export interface Lesson{readonly id:string;course:string;title:string;pass:number}
export function roleOf(v:unknown):Role{
 if(v==="student"||v==="teacher")return v;
 throw new Error("role");
}
export function readLesson(value:unknown):Lesson{
 if(typeof value!=="object"||value===null)throw new Error("lesson");
 const v=value as Record<string,unknown>,pass=v.pass??60;
 if(typeof v.id!=="string"||!v.id.trim()||typeof v.course!=="string"||!v.course.trim()||typeof v.title!=="string"||!v.title.trim()||typeof pass!=="number"||!Number.isInteger(pass)||pass<0||pass>100)throw new Error("lesson");
 return {id:v.id.trim(),course:v.course.trim(),title:v.title.trim(),pass};
}
`,`function test_lesson(){assert(readLesson({id:"a",course:"X",title:"A",pass:0}).pass===0);assert(readLesson({id:"b",course:"X",title:"B"}).pass===60);assert(roleOf("teacher")==="teacher");}
function test_invalid(){let n=0;for(const x of [null,{id:"a",course:"X",title:"A",pass:101}])try{readLesson(x)}catch{n++}try{roleOf("admin")}catch{n++}assert(n===3);}
`,['Сужайте unknown, потом проверяйте поля.','?? сохраняет нулевой порог.'],['Роли и баллы проверяются.']),
 step('lms-catalog',2,'Индекс курсов и уроков','src/catalog.ts','catalog(values) превращает массив в readonly Lesson[], запрещает повтор id. byCourse(lessons) — Record<string,Lesson[]>; courseCounts — отсортированные [course,count].',
 `import {Lesson,readLesson} from "./model";
export function catalog(values:readonly unknown[]):readonly Lesson[]{
 // TODO: проверка и дубли
 throw new Error("TODO");
}
export function byCourse(lessons:readonly Lesson[]):Record<string,Lesson[]>{
 // TODO: группировка
 throw new Error("TODO");
}
export function courseCounts(lessons:readonly Lesson[]):[string,number][]{
 // TODO: пары
 throw new Error("TODO");
}
`,`import {Lesson,readLesson} from "./model";
export function catalog(values:readonly unknown[]):readonly Lesson[]{
 const rows=values.map(readLesson);
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new Error("duplicate");
 return rows;
}
export function byCourse(lessons:readonly Lesson[]):Record<string,Lesson[]>{
 const groups:Record<string,Lesson[]>=Object.create(null);
 for(const l of lessons)(groups[l.course]??=[]).push(l);
 return groups;
}
export function courseCounts(lessons:readonly Lesson[]):[string,number][]{
 return Object.entries(byCourse(lessons)).map(([name,rows]):[string,number]=>[name,rows.length]).sort((a,b)=>a[0].localeCompare(b[0]));
}
`,`const l=(id,course)=>({id,course,title:id});
function test_group(){const rows=catalog([l("a","TS"),l("b","SQL"),l("c","TS")]);assert.deepEqual(courseCounts(rows),[["SQL",1],["TS",2]]);assert(byCourse(rows).TS.length===2);}
function test_dup(){let bad=false;try{catalog([l("a","TS"),l("a","SQL")])}catch{bad=true}assert(bad);}
`,['Группировка по course через Record.','Идентификаторы уроков уникальны.'],['Несколько курсов разделены.']),
 step('lms-grades',3,'Попытки и неизменяемые оценки','src/progress.ts','Progress {id,best,attempts,complete}. put<T extends {id:string}> заменяет или добавляет. submit(lessons,progress,id,score) валидирует int 0..100, сохраняет максимум и увеличивает attempts; complete по порогу. Используйте Partial<Pick<Progress,...>> для обновления.',
 `import {Lesson} from "./model";
export interface Progress{readonly id:string;best:number;attempts:number;complete:boolean}
type Patch=Partial<Pick<Progress,"best"|"attempts"|"complete">>;
export function put<T extends {id:string}>(rows:readonly T[],value:T):T[]{
 // TODO: upsert
 throw new Error("TODO");
}
export function submit(lessons:readonly Lesson[],progress:readonly Progress[],id:string,score:number):Progress[]{
 // TODO: лучшая попытка
 throw new Error("TODO");
}
`,`import {Lesson} from "./model";
export interface Progress{readonly id:string;best:number;attempts:number;complete:boolean}
type Patch=Partial<Pick<Progress,"best"|"attempts"|"complete">>;
export function put<T extends {id:string}>(rows:readonly T[],value:T):T[]{
 return rows.some(r=>r.id===value.id)?rows.map(r=>r.id===value.id?value:r):[...rows,value];
}
export function submit(lessons:readonly Lesson[],progress:readonly Progress[],id:string,score:number):Progress[]{
 const lesson=lessons.find(l=>l.id===id);
 if(!lesson||!Number.isInteger(score)||score<0||score>100)throw new Error("score");
 const previous=progress.find(x=>x.id===id)??{id,best:0,attempts:0,complete:false};
 const best=Math.max(previous.best,score);
 const patch:Patch={best,attempts:previous.attempts+1,complete:best>=lesson.pass};
 return put(progress,{...previous,...patch});
}
`,`import {catalog} from "./catalog";
function test_retry(){const ls=catalog([{id:"a",course:"X",title:"A",pass:60}]);const one=submit(ls,[],"a",80),two=submit(ls,one,"a",20);assert(two[0].best===80&&two[0].attempts===2&&two[0].complete&&one[0].attempts===1);}
function test_boundary(){const ls=catalog([{id:"b",course:"X",title:"B",pass:60}]);assert(!submit(ls,[],"b",59)[0].complete&&submit(ls,[],"b",60)[0].complete);let bad=false;try{submit(ls,[],"b",101)}catch{bad=true}assert(bad);}
`,['Лучший балл не снижается при повторной попытке.','Порог включителен.'],['Попытки и освоение рассчитываются по данным.']),
 step('lms-commands',4,'JSON-контракт и локальные роли','src/commands.ts','Command union submit(student,id,score) / reset(teacher,id). parse(raw) валидирует lessons/commands; reset допустим только teacher, submit только student. apply выполняет команды, reset удаляет прогресс существующего урока.',
 `import {Lesson,Role,roleOf} from "./model";
import {catalog} from "./catalog";
import {Progress,submit} from "./progress";
type Command={type:"submit";role:"student";id:string;score:number}|{type:"reset";role:"teacher";id:string};
function obj(v:unknown):v is Record<string,unknown>{
 // TODO: guard
 throw new Error("TODO");
}
export function parse(raw:string):{lessons:readonly Lesson[];commands:Command[]}{
 // TODO: JSON
 throw new Error("TODO");
}
export function apply(lessons:readonly Lesson[],commands:readonly Command[]):readonly Progress[]{
 // TODO: submit/reset
 throw new Error("TODO");
}
`,`import {Lesson,roleOf} from "./model";
import {catalog} from "./catalog";
import {Progress,submit} from "./progress";
type Command={type:"submit";role:"student";id:string;score:number}|{type:"reset";role:"teacher";id:string};
function obj(v:unknown):v is Record<string,unknown>{return typeof v==="object"&&v!==null&&!Array.isArray(v);}
export function parse(raw:string):{lessons:readonly Lesson[];commands:Command[]}{
 const data:unknown=JSON.parse(raw);
 if(!obj(data)||!Array.isArray(data.lessons)||!Array.isArray(data.commands??[]))throw new Error("LMS");
 return {lessons:catalog(data.lessons),commands:((data.commands??[]) as unknown[]).map((v):Command=>{
   if(!obj(v)||typeof v.id!=="string")throw new Error("command");
   const role=roleOf(v.role);
   if(v.type==="submit"&&role==="student"&&typeof v.score==="number")return {type:"submit",role,id:v.id,score:v.score};
   if(v.type==="reset"&&role==="teacher")return {type:"reset",role,id:v.id};
   throw new Error("permission");
 })};
}
export function apply(lessons:readonly Lesson[],commands:readonly Command[]):readonly Progress[]{
 let result:readonly Progress[]=[];
 for(const c of commands){
   if(!lessons.some(l=>l.id===c.id))throw new Error("lesson");
   result=c.type==="submit"?submit(lessons,result,c.id,c.score):result.filter(r=>r.id!==c.id);
 }
 return result;
}
`,`const lessons=[{id:"a",course:"TS",title:"A"}];
function test_permissions(){const x=parse(JSON.stringify({lessons,commands:[{type:"submit",role:"student",id:"a",score:90},{type:"reset",role:"teacher",id:"a"}]}));assert(apply(x.lessons,x.commands).length===0);}
function test_denied(){let bad=false;try{parse(JSON.stringify({lessons,commands:[{type:"reset",role:"student",id:"a"}]}))}catch{bad=true}assert(bad);}
`,['Проверьте discriminant type и role до возврата объекта.','Локальная модель роли не заменяет авторизацию сервера.'],['Учитель и ученик имеют различные команды.']),
 step('lms-load',5,'Расчёт курса и асинхронный импорт','src/dashboard.ts','buildDashboard(raw) использует parse/apply, группирует уроки по курсу и возвращает {lessons,progress,counts:{course:[done,total]}}. loadDashboards через Promise.all не скрывает ошибки.',
 `import {parse,apply} from "./commands";
import {byCourse} from "./catalog";
export function buildDashboard(raw:string){
 // TODO: агрегаты освоения
 throw new Error("TODO");
}
export async function loadDashboards(raws:readonly string[]){
 // TODO: Promise.all
 throw new Error("TODO");
}
`,`import {parse,apply} from "./commands";
import {byCourse} from "./catalog";
export function buildDashboard(raw:string){
 const {lessons,commands}=parse(raw),progress=apply(lessons,commands);
 const counts:Record<string,[number,number]>=Object.create(null);
 for(const [course,rows] of Object.entries(byCourse(lessons))){
   counts[course]=[rows.filter(l=>progress.some(p=>p.id===l.id&&p.complete)).length,rows.length];
 }
 return {lessons,progress,counts};
}
export async function loadDashboards(raws:readonly string[]){return Promise.all(raws.map(async raw=>{await Promise.resolve();return buildDashboard(raw)}));}
`,`async function test_batch(){const l={id:"a",course:"TS",title:"A"};const a=JSON.stringify({lessons:[l]}),b=JSON.stringify({lessons:[l],commands:[{type:"submit",role:"student",id:"a",score:60}]});const r=await loadDashboards([a,b]);assert.deepEqual(r[0].counts.TS,[0,1]);assert.deepEqual(r[1].counts.TS,[1,1]);}
`,['Считайте реальные complete, не число попыток.','Promise.all сохраняет порядок входа.'],['Прогресс разных импортов не смешан.']),
 step('lms-app',6,'Локальная LMS-панель','src/main.ts','renderFromJson(raw) показывает курс, completed/total и каждую попытку (best/attempts), экранирует имена; полный HTML с поиском. data.json проверяется до рендера.',
 `import {buildDashboard} from "./dashboard";
import {byCourse} from "./catalog";
`+shellStarter+`export function renderFromJson(raw:string):string{
 // TODO: список уроков и прогресс
 throw new Error("TODO");
}
`+browserEntry({lessons:[{id:'one',course:'TS',title:'Типы'},{id:'two',course:'TS',title:'Union'}],commands:[{type:'submit',role:'student',id:'one',score:75}]}),`import {buildDashboard} from "./dashboard";
import {byCourse} from "./catalog";
`+shell+`export function renderFromJson(raw:string):string{
 const {lessons,progress,counts}=buildDashboard(raw);
 return html("Мини-LMS",Object.entries(byCourse(lessons)).map(([c,rows])=>'<details open><summary>'+esc(c)+' — '+counts[c][0]+'/'+counts[c][1]+'</summary>'+rows.map(l=>{const p=progress.find(r=>r.id===l.id);return '<article data-row><strong>'+esc(l.title)+'</strong><p>'+(p?.complete?"Освоено":"Не освоено")+' · балл '+(p?.best??"—")+' · попыток '+(p?.attempts??0)+'</p></article>'}).join("")+'</details>').join(""));
}
`+browserEntry({lessons:[{id:'one',course:'TS',title:'Типы'},{id:'two',course:'TS',title:'Union'}],commands:[{type:'submit',role:'student',id:'one',score:75}]}),`function test_real(){const lessons=[{id:"a",course:"TS",title:"<Title>"}];const passed=renderFromJson(JSON.stringify({lessons,commands:[{type:"submit",role:"student",id:"a",score:90}]}));const pending=renderFromJson(JSON.stringify({lessons}));assert(passed.includes("TS — 1/1")&&passed.includes("&lt;Title&gt;")&&passed.includes("балл 90"));assert(pending.includes("TS — 0/1")&&pending.includes("Не освоено"));}
`,['Сводка и карточки используют реальные результаты.','data.json — вход; HTML не является серверным LMS.'],['Два контрастных прохождения отображаются по-разному.']),
 ],
},
{
 projectId:'ts_micro_crm',langId:'typescript',mode:'workspace',title:'Локальная Micro-CRM: воронка сделок',
 summary:'JSON-контакты и сделки, переходы по стадиям, локальные изменения, вероятность и взвешенная сумма. CLI-отчёт с поиском, не сервер CRM.',
 features:['Валидация сделки','Воронка и суммы','Контролируемые переходы стадий','Взвешенный прогноз и HTML'],outcome:'Изменяйте сделки/команды в data.json и получите актуальную локальную воронку.',
 entryPath:'src/main.ts',runCommands:cmds,supportFiles:fixture({deals:[{id:'d1',contact:'Acme',stage:'prospect',amount:10000,probability:20},{id:'d2',contact:'Beta',stage:'qualified',amount:5000,probability:70}],commands:[{type:'move',id:'d1',stage:'qualified'}]}),extensions:['NestJS, реальная БД и подписанные вебхуки'],topicExtensions:options('сделок CRM'),milestones:[
 step('crm-model',1,'Контракт сделки','src/model.ts','Stages prospect/qualified/won/lost. Deal readonly id, contact, stage, amount целые минимальные единицы >=0, probability целое 0..100 (default 0, won=100/lost=0). stageOf проверяет unknown.',
 `export const STAGES=["prospect","qualified","won","lost"] as const;
export type Stage=typeof STAGES[number];
export interface Deal{readonly id:string;contact:string;stage:Stage;amount:number;probability:number}
export function stageOf(v:unknown):Stage{
 // TODO: union
 throw new Error("TODO");
}
export function readDeal(v:unknown):Deal{
 // TODO: проверка суммы/вероятности
 throw new Error("TODO");
}
`,`export const STAGES=["prospect","qualified","won","lost"] as const;
export type Stage=typeof STAGES[number];
export interface Deal{readonly id:string;contact:string;stage:Stage;amount:number;probability:number}
export function stageOf(v:unknown):Stage{
 if(v==="prospect"||v==="qualified"||v==="won"||v==="lost")return v;
 throw new Error("stage");
}
export function readDeal(value:unknown):Deal{
 if(typeof value!=="object"||value===null)throw new Error("deal");
 const v=value as Record<string,unknown>,stage=stageOf(v.stage),p=v.probability??0;
 if(typeof v.id!=="string"||!v.id.trim()||typeof v.contact!=="string"||!v.contact.trim()||typeof v.amount!=="number"||!Number.isSafeInteger(v.amount)||v.amount<0||typeof p!=="number"||!Number.isInteger(p)||p<0||p>100)throw new Error("deal");
 return {id:v.id.trim(),contact:v.contact.trim(),stage,amount:v.amount,probability:stage==="won"?100:stage==="lost"?0:p};
}
`,`function test_deal(){assert(readDeal({id:"x",contact:"A",stage:"qualified",amount:0,probability:0}).probability===0);assert(readDeal({id:"y",contact:"B",stage:"won",amount:200}).probability===100);}
function test_error(){let n=0;for(const v of [null,{id:"x",contact:"A",stage:"bad",amount:1},{id:"x",contact:"A",stage:"prospect",amount:-1}])try{readDeal(v)}catch{n++}assert(n===3);}
`,['Деньги — safe integer, вероятность 0..100.','Closed stage задаёт вероятность.'],['Данные валидируются до расчётов.']),
 step('crm-pipeline',2,'Воронка и суммы по стадиям','src/pipeline.ts','pipeline(values) — readonly Deal[] с уникальными id. groups — Record<Stage,Deal[]>; totals — (count,amount) для каждой стадии. Не мутировать вход.',
 `import {Deal,Stage,readDeal} from "./model";
export function pipeline(values:readonly unknown[]):readonly Deal[]{
 // TODO: индекс
 throw new Error("TODO");
}
export function groups(rows:readonly Deal[]):Record<Stage,Deal[]>{
 // TODO: стадии
 throw new Error("TODO");
}
export function totals(rows:readonly Deal[]):Record<Stage,[number,number]>{
 // TODO: сумма
 throw new Error("TODO");
}
`,`import {Deal,Stage,readDeal} from "./model";
export function pipeline(values:readonly unknown[]):readonly Deal[]{
 const rows=values.map(readDeal);if(new Set(rows.map(d=>d.id)).size!==rows.length)throw new Error("duplicate");return rows;
}
export function groups(rows:readonly Deal[]):Record<Stage,Deal[]>{
 return {prospect:rows.filter(r=>r.stage==="prospect"),qualified:rows.filter(r=>r.stage==="qualified"),won:rows.filter(r=>r.stage==="won"),lost:rows.filter(r=>r.stage==="lost")};
}
export function totals(rows:readonly Deal[]):Record<Stage,[number,number]>{
 const g=groups(rows),pair=(xs:Deal[]):[number,number]=>[xs.length,xs.reduce((sum,d)=>sum+d.amount,0)];
 return {prospect:pair(g.prospect),qualified:pair(g.qualified),won:pair(g.won),lost:pair(g.lost)};
}
`,`const d=(id,stage,amount)=>({id,stage,amount,contact:id});
function test_totals(){const rows=pipeline([d("x","prospect",5),d("y","prospect",7),d("z","won",20)]);assert.deepEqual(totals(rows).prospect,[2,12]);assert.deepEqual(totals(rows).lost,[0,0]);}
function test_duplicate(){let bad=false;try{pipeline([d("x","won",5),d("x","lost",5)])}catch{bad=true}assert(bad);}
`,['Не прячьте пустые стадии.','Каждая сделка уникальна.'],['Итоги соответствуют реальным суммам.']),
 step('crm-changes',3,'Допустимые переходы сделки','src/actions.ts','Patch=Partial<Pick<Deal,"stage"|"amount"|"probability">>; replace generic меняет одну запись. change разрешает prospect→qualified/lost, qualified→won/lost, same stage; closed сделки нельзя открывать. readDeal проверяет patch.',
 `import {Deal,Stage,readDeal} from "./model";
type Patch=Partial<Pick<Deal,"stage"|"amount"|"probability">>;
export function replace<T extends {id:string}>(rows:readonly T[],id:string,fn:(x:T)=>T):T[]{
 // TODO: замена
 throw new Error("TODO");
}
export function change(rows:readonly Deal[],id:string,patch:Patch):Deal[]{
 // TODO: ограничить переход
 throw new Error("TODO");
}
`,`import {Deal,Stage,readDeal} from "./model";
type Patch=Partial<Pick<Deal,"stage"|"amount"|"probability">>;
const allowed:Record<Stage,readonly Stage[]>={prospect:["prospect","qualified","lost"],qualified:["qualified","won","lost"],won:["won"],lost:["lost"]};
export function replace<T extends {id:string}>(rows:readonly T[],id:string,fn:(x:T)=>T):T[]{
 if(!rows.some(r=>r.id===id))throw new Error("id");return rows.map(r=>r.id===id?fn(r):r);
}
export function change(rows:readonly Deal[],id:string,patch:Patch):Deal[]{
 return replace(rows,id,d=>{const next=readDeal({...d,...patch,id:d.id});if(!allowed[d.stage].includes(next.stage))throw new Error("transition");return next;});
}
`,`import {pipeline} from "./pipeline";
function test_move(){const rows=pipeline([{id:"a",contact:"A",stage:"prospect",amount:100,probability:20}]);const moved=change(rows,"a",{stage:"qualified"}),won=change(moved,"a",{stage:"won"});assert(rows[0].stage==="prospect"&&won[0].stage==="won"&&won[0].probability===100);}
function test_invalid(){let bad=false;try{change(pipeline([{id:"a",contact:"A",stage:"lost",amount:100}]),"a",{stage:"prospect"})}catch{bad=true}assert(bad);}
`,['Record allowed описывает доменный автомат.','readDeal повторно валидирует изменения.'],['Нельзя переоткрыть закрытую сделку.']),
 step('crm-json',4,'Команды и аудит изменений','src/commands.ts','JSON {deals,commands}; Command union move(id,stage) / value(id,amount,probability). Валидация неизвестного JSON, apply возвращает {deals,log} с записями type:id, использует change.',
 `import {Deal,Stage,stageOf} from "./model";
import {pipeline} from "./pipeline";
import {change} from "./actions";
type Command={type:"move";id:string;stage:Stage}|{type:"value";id:string;amount:number;probability:number};
function obj(v:unknown):v is Record<string,unknown>{
 // TODO: guard
 throw new Error("TODO");
}
export function parse(raw:string):{deals:readonly Deal[];commands:Command[]}{
 // TODO: validate
 throw new Error("TODO");
}
export function apply(deals:readonly Deal[],commands:readonly Command[]){
 // TODO: изменения + log
 throw new Error("TODO");
}
`,`import {Deal,Stage,stageOf} from "./model";
import {pipeline} from "./pipeline";
import {change} from "./actions";
type Command={type:"move";id:string;stage:Stage}|{type:"value";id:string;amount:number;probability:number};
function obj(v:unknown):v is Record<string,unknown>{return typeof v==="object"&&v!==null&&!Array.isArray(v);}
export function parse(raw:string):{deals:readonly Deal[];commands:Command[]}{
 const data:unknown=JSON.parse(raw);
 if(!obj(data)||!Array.isArray(data.deals)||!Array.isArray(data.commands??[]))throw new Error("CRM");
 return {deals:pipeline(data.deals),commands:((data.commands??[]) as unknown[]).map((v):Command=>{if(!obj(v)||typeof v.id!=="string")throw new Error("command");if(v.type==="move")return {type:"move",id:v.id,stage:stageOf(v.stage)};if(v.type==="value"&&typeof v.amount==="number"&&typeof v.probability==="number")return {type:"value",id:v.id,amount:v.amount,probability:v.probability};throw new Error("command");})};
}
export function apply(deals:readonly Deal[],commands:readonly Command[]){
 let current=deals;const log:string[]=[];
 for(const c of commands){current=change(current,c.id,c.type==="move"?{stage:c.stage}:{amount:c.amount,probability:c.probability});log.push(c.type+":"+c.id);}
 return {deals:current,log};
}
`,`function test_apply(){const p=parse('{"deals":[{"id":"a","contact":"A","stage":"prospect","amount":100}],"commands":[{"type":"move","id":"a","stage":"qualified"},{"type":"value","id":"a","amount":250,"probability":40}]}');const r=apply(p.deals,p.commands);assert(r.deals[0].stage==="qualified"&&r.deals[0].amount===250);assert.deepEqual(r.log,["move:a","value:a"]);}
function test_invalid(){let bad=false;try{parse('{"deals":[],"commands":[{"type":"no","id":"x"}]}')}catch{bad=true}assert(bad);}
`,['Проверяйте тип команды до применения.','Лог добавляется только после успешного изменения.'],['Два реальных изменения отражаются в журнале.']),
 step('crm-forecast',5,'Взвешенная сумма воронки','src/forecast.ts','forecast(raw) применяет команды, считает totals и weighted=sum(round(amount*probability/100)), lost дают 0, won 100%. loadForecasts async Promise.all без смешивания наборов.',
 `import {parse,apply} from "./commands";
import {totals} from "./pipeline";
export function forecast(raw:string){
 // TODO: взвешенная сумма
 throw new Error("TODO");
}
export async function loadForecasts(raws:readonly string[]){
 // TODO: Promise.all
 throw new Error("TODO");
}
`,`import {parse,apply} from "./commands";
import {totals} from "./pipeline";
export function forecast(raw:string){
 const {deals,commands}=parse(raw),result=apply(deals,commands);
 return {...result,summary:totals(result.deals),weighted:result.deals.reduce((sum,d)=>sum+Math.round(d.amount*d.probability/100),0)};
}
export async function loadForecasts(raws:readonly string[]){return Promise.all(raws.map(async raw=>{await Promise.resolve();return forecast(raw)}));}
`,`async function test_forecasts(){const a=JSON.stringify({deals:[{id:"x",contact:"A",stage:"qualified",amount:1000,probability:40},{id:"y",contact:"B",stage:"won",amount:500},{id:"z",contact:"C",stage:"lost",amount:999}]});const r=await loadForecasts([a,'{"deals":[]}']);assert(r[0].weighted===900&&r[1].weighted===0);}
`,['Суммируйте вероятностный вклад каждой сделки.','Закрытые сделки уже нормализованы моделью.'],['Won входит полностью, lost не входит.']),
 step('crm-app',6,'HTML-воронка локального CRM','src/main.ts','renderFromJson(raw) показывает все стадии, count/amount, взвешенную сумму и журнал; контакты экранированы, поиск по карточкам. Поддерживает разные JSON.',
 `import {forecast} from "./forecast";
import {groups} from "./pipeline";
import {STAGES} from "./model";
`+shellStarter+`export function renderFromJson(raw:string):string{
 // TODO: воронка и лог
 throw new Error("TODO");
}
`+browserEntry({deals:[{id:'d1',contact:'Acme',stage:'prospect',amount:10000,probability:20}],commands:[{type:'move',id:'d1',stage:'qualified'}]}),`import {forecast} from "./forecast";
import {groups} from "./pipeline";
import {STAGES} from "./model";
`+shell+`export function renderFromJson(raw:string):string{
 const r=forecast(raw),g=groups(r.deals);
 return html("Micro-CRM",'<p>Взвешенная сумма: '+(r.weighted/100).toFixed(2)+'</p>'+STAGES.map(s=>'<details open><summary>'+s+' — '+r.summary[s][0]+' / '+(r.summary[s][1]/100).toFixed(2)+'</summary>'+g[s].map(d=>'<article data-row>'+esc(d.contact)+' · '+(d.amount/100).toFixed(2)+' · '+d.probability+'%</article>').join("")+'</details>').join("")+'<section><h2>Журнал</h2>'+r.log.map(x=>'<p data-row>'+esc(x)+'</p>').join("")+'</section>');
}
`+browserEntry({deals:[{id:'d1',contact:'Acme',stage:'prospect',amount:10000,probability:20}],commands:[{type:'move',id:'d1',stage:'qualified'}]}),`function test_html(){const page=renderFromJson('{"deals":[{"id":"a","contact":"<A>","stage":"qualified","amount":10000,"probability":40}],"commands":[{"type":"move","id":"a","stage":"won"}]}');assert(page.includes("&lt;A&gt;")&&page.includes("Взвешенная сумма: 100.00")&&page.includes("move:a"));assert(renderFromJson('{"deals":[]}').includes("Взвешенная сумма: 0.00"));}
`,['Отчёт получает forecast, а не произвольное число.','Суммы отображаются в денежных единицах, контакты безопасны.'],['Изменение сделки меняет сумму/стадию.','Экспортируемый локальный отчёт работает с новым JSON.']),
 ],
},


{
 projectId:'ts_design_studio',langId:'typescript',mode:'workspace',title:'Локальная студия цветовых дизайн-токенов',
 summary:'Импорт палитры JSON, обновление цвета и undo, реальная формула WCAG contrast, экспорт CSS и HTML-превью с поиском. Не React-редактор в реальном времени.',
 features:['Валидируемые CSS-токены','Отношение контрастности sRGB','Команды set/undo','Экспорт CSS variables и HTML'],outcome:'Измените data.json, создайте CSS-палитру, визуально проверьте контраст.',
 entryPath:'src/main.ts',runCommands:cmds,supportFiles:fixture({tokens:[{id:'ink',role:'text',hex:'#173b3b'},{id:'canvas',role:'background',hex:'#f7f8f4'},{id:'accent',role:'accent',hex:'#075b59'}],threshold:4.5,commands:[]}),extensions:['React-редактор, история в localStorage, типографические токены'],topicExtensions:options('дизайн-токенов'),milestones:[
 step('design-token',1,'Тип цветового токена','src/model.ts','Roles text/background/accent, Token id/role/hex; id — /^[a-z][a-z0-9-]*$/, hex — #RRGGBB в lower-case. thresholdOf(value) nullish→4.5, finite 1..21. roleOf проверяет unknown.',
 `export const ROLES=["text","background","accent"] as const;
export type Role=typeof ROLES[number];
export interface Token{readonly id:string;role:Role;hex:string}
export function thresholdOf(v:unknown):number{
 // TODO: граница
 throw new Error("TODO");
}
export function readToken(v:unknown):Token{
 // TODO: id, role, hex
 throw new Error("TODO");
}
`,`export const ROLES=["text","background","accent"] as const;
export type Role=typeof ROLES[number];
export interface Token{readonly id:string;role:Role;hex:string}
export function thresholdOf(v:unknown):number{
 const threshold=v??4.5;
 if(typeof threshold!=="number"||!Number.isFinite(threshold)||threshold<1||threshold>21)throw new Error("threshold");
 return threshold;
}
export function readToken(value:unknown):Token{
 if(typeof value!=="object"||value===null)throw new Error("token");
 const v=value as Record<string,unknown>,role=v.role;
 if(typeof v.id!=="string"||!/^[a-z][a-z0-9-]*$/.test(v.id)||typeof v.hex!=="string"||!/^#[0-9a-f]{6}$/i.test(v.hex)|| (role!=="text"&&role!=="background"&&role!=="accent"))throw new Error("token");
 return {id:v.id,role,hex:v.hex.toLowerCase()};
}
`,`function test_token(){assert(readToken({id:"brand-main",role:"accent",hex:"#AABBCC"}).hex==="#aabbcc");assert(thresholdOf(null)===4.5&&thresholdOf(7)===7);}
function test_bad(){let n=0;for(const x of [{id:"bad;css",role:"text",hex:"#123456"},{id:"safe",role:"text",hex:"red"},{id:"safe",role:"other",hex:"#123456"}])try{readToken(x)}catch{n++}try{thresholdOf(0)}catch{n++}assert(n===4);}
`,['Валидируйте CSS-идентификатор и цвет до генерации CSS.','WCAG-отношение находится от 1 до 21.'],['Некорректный CSS/цвет не проходит.']),
 step('design-palette',2,'Палитра и роли','src/palette.ts','palette(values) → readonly Token[] с уникальными id. groups → Record<Role,Token[]>; pairs → [(text Token,background Token)] для всех сочетаний.',
 `import {Role,Token,readToken} from "./model";
export function palette(values:readonly unknown[]):readonly Token[]{
 // TODO: уникальные токены
 throw new Error("TODO");
}
export function groups(rows:readonly Token[]):Record<Role,Token[]>{
 // TODO: роли
 throw new Error("TODO");
}
export function pairs(rows:readonly Token[]):[Token,Token][]{
 // TODO: text/background
 throw new Error("TODO");
}
`,`import {Role,Token,readToken} from "./model";
export function palette(values:readonly unknown[]):readonly Token[]{
 const rows=values.map(readToken);if(new Set(rows.map(t=>t.id)).size!==rows.length)throw new Error("duplicate");return rows;
}
export function groups(rows:readonly Token[]):Record<Role,Token[]>{
 return {text:rows.filter(t=>t.role==="text"),background:rows.filter(t=>t.role==="background"),accent:rows.filter(t=>t.role==="accent")};
}
export function pairs(rows:readonly Token[]):[Token,Token][]{
 const g=groups(rows);return g.text.flatMap(t=>g.background.map((b):[Token,Token]=>[t,b]));
}
`,`const t=(id,role,hex)=>({id,role,hex});
function test_pairs(){const p=palette([t("ink","text","#000000"),t("paper","background","#ffffff"),t("grey","background","#777777"),t("brand","accent","#009900")]);assert(groups(p).accent.length===1&&pairs(p).length===2);assert(pairs(p)[0][0].id==="ink");}
function test_dup(){let bad=false;try{palette([t("x","text","#000000"),t("x","background","#ffffff")])}catch{bad=true}assert(bad);}
`,['Кортеж пары имеет направленные роли.','Каждый id CSS уникален.'],['Текст сравнивается с каждым фоном.']),
 step('design-contrast',3,'WCAG contrast и редактирование','src/contrast.ts','luminance(hex) линейное sRGB: c<=.04045→c/12.92, иначе ((c+.055)/1.055)^2.4; веса .2126/.7152/.0722. contrast=(max+.05)/(min+.05). Patch=Partial<Pick<Token,"hex"|"role">>; update<T> generic, edit валидирует readToken.',
 `import {Token,readToken} from "./model";
type Patch=Partial<Pick<Token,"hex"|"role">>;
export function luminance(hex:string):number{
 // TODO: sRGB
 throw new Error("TODO");
}
export function contrast(a:string,b:string):number{
 // TODO: contrast ratio
 throw new Error("TODO");
}
export function update<T extends {id:string}>(rows:readonly T[],id:string,fn:(x:T)=>T):T[]{
 // TODO: замена
 throw new Error("TODO");
}
export function edit(rows:readonly Token[],id:string,patch:Patch):Token[]{
 // TODO: валидация
 throw new Error("TODO");
}
`,`import {Token,readToken} from "./model";
type Patch=Partial<Pick<Token,"hex"|"role">>;
export function luminance(hex:string):number{
 if(!/^#[0-9a-f]{6}$/i.test(hex))throw new Error("hex");
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
export function contrast(a:string,b:string):number{
 const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
export function update<T extends {id:string}>(rows:readonly T[],id:string,fn:(x:T)=>T):T[]{
 if(!rows.some(r=>r.id===id))throw new Error("id");return rows.map(r=>r.id===id?fn(r):r);
}
export function edit(rows:readonly Token[],id:string,patch:Patch):Token[]{
 return update(rows,id,t=>readToken({...t,...patch,id:t.id}));
}
`,`import {palette} from "./palette";
function test_wcag(){assert(Math.abs(contrast("#000000","#ffffff")-21)<.001);assert(Math.abs(contrast("#777777","#ffffff")-4.478)<.01);assert(contrast("#000000","#000000")===1);}
function test_edit(){const p=palette([{id:"ink",role:"text",hex:"#000000"}]);const r=edit(p,"ink",{hex:"#ffffff"});assert(p[0].hex==="#000000"&&r[0].hex==="#ffffff");}
`,['Нормализуйте канал к 0..1.','Отношение использует светлость, не расстояние RGB.'],['Белый/чёрный дают 21:1; одинаковые дают 1:1.','Редактирование неизменяемо.']),
 step('design-json',4,'Импорт палитры и undo','src/commands.ts','JSON tokens/threshold/commands; Command set(id,hex) или undo. parse проверяет объект, массивы и типы. apply использует edit, сохраняет предыдущие массивы, undo восстанавливает последнее состояние (пустой undo — no-op).',
 `import {Token,thresholdOf} from "./model";
import {palette} from "./palette";
import {edit} from "./contrast";
type Command={type:"set";id:string;hex:string}|{type:"undo"};
function obj(v:unknown):v is Record<string,unknown>{
 // TODO: guard
 throw new Error("TODO");
}
export function parse(raw:string):{tokens:readonly Token[];threshold:number;commands:Command[]}{
 // TODO: JSON
 throw new Error("TODO");
}
export function apply(tokens:readonly Token[],commands:readonly Command[]):readonly Token[]{
 // TODO: set и undo
 throw new Error("TODO");
}
`,`import {Token,thresholdOf} from "./model";
import {palette} from "./palette";
import {edit} from "./contrast";
type Command={type:"set";id:string;hex:string}|{type:"undo"};
function obj(v:unknown):v is Record<string,unknown>{return typeof v==="object"&&v!==null&&!Array.isArray(v);}
export function parse(raw:string):{tokens:readonly Token[];threshold:number;commands:Command[]}{
 const data:unknown=JSON.parse(raw);
 if(!obj(data)||!Array.isArray(data.tokens)||!Array.isArray(data.commands??[]))throw new Error("theme");
 return {tokens:palette(data.tokens),threshold:thresholdOf(data.threshold),commands:((data.commands??[]) as unknown[]).map((v):Command=>{if(!obj(v))throw new Error("command");if(v.type==="undo")return {type:"undo"};if(v.type==="set"&&typeof v.id==="string"&&typeof v.hex==="string")return {type:"set",id:v.id,hex:v.hex};throw new Error("command");})};
}
export function apply(tokens:readonly Token[],commands:readonly Command[]):readonly Token[]{
 let current=tokens;const history:(readonly Token[])[]=[];
 for(const c of commands){if(c.type==="undo"){current=history.pop()??current;}else{const next=edit(current,c.id,{hex:c.hex});history.push(current);current=next;}}
 return current;
}
`,`function test_undo(){const p=parse('{"tokens":[{"id":"ink","role":"text","hex":"#000000"}],"commands":[{"type":"set","id":"ink","hex":"#ffffff"},{"type":"undo"}]}');assert(apply(p.tokens,p.commands)[0].hex==="#000000");assert(apply(p.tokens,[{type:"set",id:"ink",hex:"#111111"}])[0].hex==="#111111");}
function test_invalid(){let bad=false;try{parse('{"tokens":[],"commands":[{"type":"other"}]}')}catch{bad=true}assert(bad);}
`,['История хранит неизменяемые снимки.','Undo не должен изменять исходный массив.'],['Set и undo работают на реальных токенах.']),
 step('design-export',5,'Генерация CSS и проверка пар','src/theme.ts','buildTheme(raw) применяет parse/apply, вычисляет contrast для каждой пары, pass если ratio>=threshold, CSS :root{--id:hex;...}. loadThemes асинхронно импортирует каждый JSON через Promise.all.',
 `import {parse,apply} from "./commands";
import {pairs} from "./palette";
import {contrast} from "./contrast";
export function buildTheme(raw:string){
 // TODO: CSS и проверка
 throw new Error("TODO");
}
export async function loadThemes(raws:readonly string[]){
 // TODO: Promise.all
 throw new Error("TODO");
}
`,`import {parse,apply} from "./commands";
import {pairs} from "./palette";
import {contrast} from "./contrast";
export function buildTheme(raw:string){
 const p=parse(raw),tokens=apply(p.tokens,p.commands);
 const checks=pairs(tokens).map(([text,bg])=>{const ratio=contrast(text.hex,bg.hex);return {text:text.id,background:bg.id,ratio,pass:ratio>=p.threshold}});
 const css=":root{"+tokens.map(t=>"--"+t.id+":"+t.hex+";").join("")+"}";
 return {tokens,checks,css,threshold:p.threshold};
}
export async function loadThemes(raws:readonly string[]){return Promise.all(raws.map(async raw=>{await Promise.resolve();return buildTheme(raw)}));}
`,`async function test_themes(){const data=hex=>JSON.stringify({tokens:[{id:"ink",role:"text",hex},{id:"paper",role:"background",hex:"#ffffff"}],threshold:4.5});const r=await loadThemes([data("#000000"),data("#bbbbbb")]);assert(r[0].checks[0].pass&&!r[1].checks[0].pass&&r[0].css.includes("--ink:#000000;"));}
`,['Сравните ratio без округления при решении pass.','CSS создаётся только из проверенных id/hex.'],['Контраст реальных пар различается.']),
 step('design-app',6,'Локальный предпросмотр темы и CSS','src/main.ts','renderFromJson(raw) показывает swatch каждого token, CSS в pre и таблицу contrast/pass. Добавьте поиск, экранирование; цвет применяется как style только из проверенного hex. data.json меняет тему.',
 `import {buildTheme} from "./theme";
`+shellStarter+`export function renderFromJson(raw:string):string{
 // TODO: swatches, CSS и проверки
 throw new Error("TODO");
}
`+browserEntry({tokens:[{id:'ink',role:'text',hex:'#000000'},{id:'paper',role:'background',hex:'#ffffff'}]}),`import {buildTheme} from "./theme";
`+shell+`export function renderFromJson(raw:string):string{
 const r=buildTheme(raw);
 const swatches=r.tokens.map(t=>'<article data-row><span style="display:inline-block;width:2rem;height:2rem;border:1px solid #999;background:'+t.hex+'"></span> '+esc(t.id)+' · '+t.hex+' · '+t.role+'</article>').join("");
 const checks=r.checks.map(c=>'<tr data-row><td>'+esc(c.text)+' / '+esc(c.background)+'</td><td>'+c.ratio.toFixed(2)+':1</td><td>'+(c.pass?"PASS":"FAIL")+'</td></tr>').join("");
 return html("Студия темы",'<section>'+swatches+'</section><section><h2>CSS</h2><pre>'+esc(r.css)+'</pre></section><section><h2>Контраст '+r.threshold+':1</h2><table>'+checks+'</table></section>');
}
`+browserEntry({tokens:[{id:'ink',role:'text',hex:'#000000'},{id:'paper',role:'background',hex:'#ffffff'}]}),`function test_html(){const data=hex=>JSON.stringify({tokens:[{id:"ink",role:"text",hex},{id:"paper",role:"background",hex:"#ffffff"}]});const a=renderFromJson(data("#000000")),b=renderFromJson(data("#bbbbbb"));assert(a.includes("21.00:1")&&a.includes("PASS")&&a.includes("--ink:#000000")&&b.includes("FAIL")&&b.includes("background:#bbbbbb"));}
`,['HTML отображает реальные CSS vars и WCAG-пары.','Не вставляйте непроверенные свойства в style.'],['Две палитры демонстрируют разные результаты и реальные цвета.']),
 ],
},
{
 projectId:'ts_api_gateway',langId:'typescript',mode:'workspace',title:'Локальная модель API-шлюза с квотами',
 summary:'Офлайн-роутер запросов JSON с longest-prefix маршрутом, квотой tenant, reset-командами, корреляционным журналом и HTML-отчётом. Никаких внешних HTTP-запросов.',
 features:['Типизированные маршруты и запросы','Маршрутизация по наиболее точному префиксу','Квота tenant и отказ 429','Локальный аудит решений'],outcome:'Измените routes/commands/quota в data.json и исследуйте решения шлюза.',
 entryPath:'src/main.ts',runCommands:cmds,supportFiles:fixture({routes:[{prefix:'/api',method:'GET',service:'catalog'},{prefix:'/api/orders',method:'GET',service:'orders'}],quota:2,commands:[{type:'request',value:{id:'r1',tenant:'t1',path:'/api/orders',method:'GET',cost:2}},{type:'request',value:{id:'r2',tenant:'t1',path:'/api',method:'GET'}}]}),extensions:['Реальный Node/NestJS reverse proxy, TLS и централизованные лимиты'],topicExtensions:options('маршрутов и запросов API'),milestones:[
 step('gateway-model',1,'Контракт запроса и маршрута','src/model.ts','Method GET/POST/PUT/DELETE. Route(prefix,method,service) — локальный label, prefix начинается / не //, нет завершающего / кроме /. Request(id,tenant,path,method,cost), cost int>=1 default 1. routeOf и requestOf валидируют unknown.',
 `export const METHODS=["GET","POST","PUT","DELETE"] as const;
export type Method=typeof METHODS[number];
export interface Route{readonly prefix:string;method:Method;service:string}
export interface Request{readonly id:string;tenant:string;path:string;method:Method;cost:number}
export function routeOf(v:unknown):Route{
 // TODO: проверка маршрута
 throw new Error("TODO");
}
export function requestOf(v:unknown):Request{
 // TODO: проверка запроса
 throw new Error("TODO");
}
`,`export const METHODS=["GET","POST","PUT","DELETE"] as const;
export type Method=typeof METHODS[number];
export interface Route{readonly prefix:string;method:Method;service:string}
export interface Request{readonly id:string;tenant:string;path:string;method:Method;cost:number}
function method(v:unknown):Method{if(v==="GET"||v==="POST"||v==="PUT"||v==="DELETE")return v;throw new Error("method");}
function path(v:unknown):string{if(typeof v!=="string"||!v.startsWith("/")||v.startsWith("//"))throw new Error("path");return v;}
function object(v:unknown):Record<string,unknown>{if(typeof v!=="object"||v===null||Array.isArray(v))throw new Error("object");return v as Record<string,unknown>;}
export function routeOf(value:unknown):Route{
 const v=object(value),prefix=path(v.prefix);
 if((prefix!="/"&&prefix.endsWith("/"))||typeof v.service!=="string"||!v.service.trim())throw new Error("route");
 return {prefix,method:method(v.method),service:v.service.trim()};
}
export function requestOf(value:unknown):Request{
 const v=object(value),cost=v.cost??1;
 if(typeof v.id!=="string"||!v.id.trim()||typeof v.tenant!=="string"||!v.tenant.trim()||typeof cost!=="number"||!Number.isSafeInteger(cost)||cost<1)throw new Error("request");
 return {id:v.id.trim(),tenant:v.tenant.trim(),path:path(v.path),method:method(v.method),cost};
}
`,`function test_parse(){assert(routeOf({prefix:"/api",method:"GET",service:"catalog"}).service==="catalog");assert(requestOf({id:"r",tenant:"a",path:"/api/items",method:"GET"}).cost===1);}
function test_bad(){let n=0;for(const x of [{prefix:"//host",method:"GET",service:"a"},{prefix:"/api/",method:"GET",service:"a"}])try{routeOf(x)}catch{n++}try{requestOf({id:"r",tenant:"a",path:"/x",method:"GET",cost:0})}catch{n++}assert(n===3);}
`,['Сервис — label, не URL назначения.','Не допускайте пути //host.'],['Входные запросы и маршруты проверены.']),
 step('gateway-index',2,'Индекс маршрутов и tenant','src/indexes.ts','routes(values) → readonly Route[] без повтор method+prefix. requests(values) → readonly Request[] с уникальными id. tenantTotals → Record<tenant,[count,cost]>. Не изменяйте массивы.',
 `import {Route,Request,routeOf,requestOf} from "./model";
export function routes(values:readonly unknown[]):readonly Route[]{
 // TODO: уникальные маршруты
 throw new Error("TODO");
}
export function requests(values:readonly unknown[]):readonly Request[]{
 // TODO: уникальные запросы
 throw new Error("TODO");
}
export function tenantTotals(rows:readonly Request[]):Record<string,[number,number]>{
 // TODO: count и cost
 throw new Error("TODO");
}
`,`import {Route,Request,routeOf,requestOf} from "./model";
export function routes(values:readonly unknown[]):readonly Route[]{
 const rows=values.map(routeOf);if(new Set(rows.map(r=>r.method+":"+r.prefix)).size!==rows.length)throw new Error("duplicate route");return rows;
}
export function requests(values:readonly unknown[]):readonly Request[]{
 const rows=values.map(requestOf);if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new Error("duplicate request");return rows;
}
export function tenantTotals(rows:readonly Request[]):Record<string,[number,number]>{
 const result:Record<string,[number,number]>=Object.create(null);
 for(const r of rows){const pair=result[r.tenant]??[0,0];result[r.tenant]=[pair[0]+1,pair[1]+r.cost];}
 return result;
}
`,`function test_index(){const rs=requests([{id:"a",tenant:"one",path:"/x",method:"GET",cost:2},{id:"b",tenant:"one",path:"/x",method:"GET"},{id:"c",tenant:"two",path:"/x",method:"GET"}]);assert.deepEqual(tenantTotals(rs).one,[2,3]);assert.deepEqual(tenantTotals(rs).two,[1,1]);}
function test_duplicate(){let bad=false;const r={prefix:"/a",method:"GET",service:"A"};try{routes([r,r])}catch{bad=true}assert(bad);}
`,['Маршрут уникален по method+prefix.','Счётчики tenant хранятся отдельно.'],['Два tenant не смешиваются.']),
 step('gateway-route',3,'Точный маршрут и квота','src/routing.ts','choose(routes,request) выбирает совпадающий method и longest prefix на границе пути (/api != /api2), undefined если нет. Decision status 200/404/429, service nullable, used. decide(q,used,quota) с 404 без расхода, 429 если cost превышает лимит, иначе 200. withPatch<T> generic merge и adjustCost используют Partial<Pick<Request,"cost">> + requestOf.',
 `import {Request,Route,requestOf} from "./model";
export interface Decision{status:200|404|429;service:string|null;used:number}
export function choose(routes:readonly Route[],request:Request):Route|undefined{
 // TODO: longest prefix
 throw new Error("TODO");
}
export function decide(routes:readonly Route[],q:Request,used:number,quota:number):Decision{
 // TODO: квота
 throw new Error("TODO");
}
export function withPatch<T>(value:T,patch:Partial<T>):T{
 // TODO: generic merge
 throw new Error("TODO");
}
export function adjustCost(q:Request,patch:Partial<Pick<Request,"cost">>):Request{
 // TODO: validate
 throw new Error("TODO");
}
`,`import {Request,Route,requestOf} from "./model";
export interface Decision{status:200|404|429;service:string|null;used:number}
export function choose(routes:readonly Route[],request:Request):Route|undefined{
 return routes.filter(r=>r.method===request.method&&(r.prefix==="/"||request.path===r.prefix||request.path.startsWith(r.prefix+"/"))).sort((a,b)=>b.prefix.length-a.prefix.length)[0];
}
export function decide(routes:readonly Route[],q:Request,used:number,quota:number):Decision{
 const r=choose(routes,q);if(!r)return {status:404,service:null,used};
 if(used+q.cost>quota)return {status:429,service:r.service,used};
 return {status:200,service:r.service,used:used+q.cost};
}
export function withPatch<T>(value:T,patch:Partial<T>):T{return {...value,...patch};}
export function adjustCost(q:Request,patch:Partial<Pick<Request,"cost">>):Request{return requestOf(withPatch(q,patch));}
`,`import {routes,requests} from "./indexes";
const rs=routes([{prefix:"/api",method:"GET",service:"general"},{prefix:"/api/orders",method:"GET",service:"orders"}]);
const q=requests([{id:"r",tenant:"a",path:"/api/orders/item",method:"GET",cost:2}])[0];
function test_route(){assert(choose(rs,q)?.service==="orders");assert(choose(rs,{...q,path:"/api2"})===undefined);assert(decide(rs,q,1,3).status===200&&decide(rs,q,2,3).status===429);assert(adjustCost(q,{cost:3}).cost===3&&q.cost===2);}
function test_no_route(){assert.deepEqual(decide(rs,{...q,method:"POST"},0,3),{status:404,service:null,used:0});}
`,['Префикс должен совпадать по сегменту, не подстроке.','Ошибка/лимит не увеличивают счётчик.'],['Наиболее точный маршрут выбирается независимо от порядка.','404/429 не расходуют квоту.']),
 step('gateway-json',4,'Входной сценарий и команды','src/commands.ts','JSON routes, quota int>=1, commands request(value) или reset(tenant), unknown guard; validate requestOf и уникальный id запросов в commands. parse возвращает реальные маршруты и команды.',
 `import {Route,Request,requestOf} from "./model";
import {routes,requests} from "./indexes";
export type Command={type:"request";value:Request}|{type:"reset";tenant:string};
function obj(v:unknown):v is Record<string,unknown>{
 // TODO: guard
 throw new Error("TODO");
}
export function parse(raw:string):{routes:readonly Route[];quota:number;commands:Command[]}{
 // TODO: неизвестный JSON
 throw new Error("TODO");
}
`,`import {Route,Request,requestOf} from "./model";
import {routes,requests} from "./indexes";
export type Command={type:"request";value:Request}|{type:"reset";tenant:string};
function obj(v:unknown):v is Record<string,unknown>{return typeof v==="object"&&v!==null&&!Array.isArray(v);}
export function parse(raw:string):{routes:readonly Route[];quota:number;commands:Command[]}{
 const data:unknown=JSON.parse(raw);
 if(!obj(data)||!Array.isArray(data.routes)||!Array.isArray(data.commands)||typeof data.quota!=="number"||!Number.isSafeInteger(data.quota)||data.quota<1)throw new Error("gateway");
 const commands=data.commands.map((v):Command=>{if(!obj(v))throw new Error("command");if(v.type==="request")return {type:"request",value:requestOf(v.value)};if(v.type==="reset"&&typeof v.tenant==="string"&&v.tenant.trim())return {type:"reset",tenant:v.tenant.trim()};throw new Error("command");});
 requests(commands.flatMap(c=>c.type==="request"?[c.value]:[]));
 return {routes:routes(data.routes),quota:data.quota,commands};
}
`,`function test_parse(){const p=parse('{"routes":[{"prefix":"/api","method":"GET","service":"catalog"}],"quota":2,"commands":[{"type":"request","value":{"id":"a","tenant":"t","path":"/api","method":"GET"}},{"type":"reset","tenant":"t"}]}');assert(p.quota===2&&p.commands[0].type==="request"&&p.commands[1].type==="reset");}
function test_bad(){let bad=false;try{parse('{"routes":[],"quota":0,"commands":[]}')}catch{bad=true}assert(bad);}
`,['Передайте requestOf вложенный объект.','Повтор корреляционного id не разрешён.'],['Сценарий проверен до симуляции.']),
 step('gateway-sim',5,'Диспетчер с изолированной квотой','src/simulator.ts','simulate(raw) выполняет commands, использует decide, usage:Record<string,number> по tenant; reset обнуляет конкретный tenant; log содержит request id/tenant/path/status/service/used. runBatches через Promise.all.',
 `import {parse} from "./commands";
import {decide} from "./routing";
import {tenantTotals} from "./indexes";
export function simulate(raw:string){
 // TODO: очередь и quota
 throw new Error("TODO");
}
export async function runBatches(raws:readonly string[]){
 // TODO: Promise.all
 throw new Error("TODO");
}
`,`import {parse} from "./commands";
import {decide,adjustCost} from "./routing";
import {tenantTotals} from "./indexes";
export function simulate(raw:string){
 const p=parse(raw),usage:Record<string,number>=Object.create(null);
 const log:{id:string;tenant:string;path:string;status:number;service:string|null;used:number}[]=[];
 const source=p.commands.flatMap(c=>c.type==="request"?[c.value]:[]);
 for(const c of p.commands){
   if(c.type==="reset"){usage[c.tenant]=0;continue;}
   const q=adjustCost(c.value,{}),d=decide(p.routes,q,usage[q.tenant]??0,p.quota);
   usage[q.tenant]=d.used;log.push({id:q.id,tenant:q.tenant,path:q.path,...d});
 }
 return {log,usage,quota:p.quota,totals:tenantTotals(source)};
}
export async function runBatches(raws:readonly string[]){return Promise.all(raws.map(async raw=>{await Promise.resolve();return simulate(raw)}));}
`,`const rq=(id,tenant,cost)=>({type:"request",value:{id,tenant,path:"/api",method:"GET",cost}});
function test_quota(){const data={routes:[{prefix:"/api",service:"catalog",method:"GET"}],quota:2,commands:[rq("a","t1",2),rq("b","t1",1),rq("c","t2",1),{type:"reset",tenant:"t1"},rq("d","t1",1)]};const r=simulate(JSON.stringify(data));assert.deepEqual(r.log.map(x=>x.status),[200,429,200,200]);assert(r.usage.t1===1&&r.usage.t2===1&&r.totals.t1[0]===3);}
async function test_batch(){const r=await runBatches(['{"routes":[],"quota":2,"commands":[]}','{"routes":[],"quota":1,"commands":[]}']);assert(r[0].quota===2&&r[1].quota===1);}
`,['usage отделяет tenant.','Reset касается только одного tenant; журнал сохраняет прежние решения.'],['200/429 из реальных квот, tenant независимы.']),
 step('gateway-app',6,'Локальный отчёт решений','src/main.ts','renderFromJson(raw) использует simulate, показывает квоту и usage каждого tenant, correlation id/path/status/service, фильтруемую таблицу. Экранируйте пользовательские строки; реальные HTTP-запросы не отправляются.',
 `import {simulate} from "./simulator";
`+shellStarter+`export function renderFromJson(raw:string):string{
 // TODO: отчёт по tenants и решениям
 throw new Error("TODO");
}
`+browserEntry({routes:[{prefix:'/api',method:'GET',service:'catalog'}],quota:1,commands:[{type:'request',value:{id:'r1',tenant:'demo',path:'/api',method:'GET'}},{type:'request',value:{id:'r2',tenant:'demo',path:'/api',method:'GET'}}]}),`import {simulate} from "./simulator";
`+shell+`export function renderFromJson(raw:string):string{
 const r=simulate(raw);
 const tenants=Object.entries(r.usage).map(([tenant,used])=>'<article data-row>'+esc(tenant)+' · '+used+'/'+r.quota+' · запросов '+(r.totals[tenant]?.[0]??0)+'</article>').join("");
 const log=r.log.map(x=>'<tr data-row><td>'+esc(x.id)+'</td><td>'+esc(x.tenant)+'</td><td>'+esc(x.path)+'</td><td>'+x.status+'</td><td>'+esc(x.service??"—")+'</td></tr>').join("");
 return html("API Gateway — симуляция",'<section><h2>Квоты</h2>'+tenants+'</section><section><h2>Журнал</h2><table><tr><th>id</th><th>Tenant</th><th>Путь</th><th>Статус</th><th>Сервис</th></tr>'+log+'</table></section>');
}
`+browserEntry({routes:[{prefix:'/api',method:'GET',service:'catalog'}],quota:1,commands:[{type:'request',value:{id:'r1',tenant:'demo',path:'/api',method:'GET'}},{type:'request',value:{id:'r2',tenant:'demo',path:'/api',method:'GET'}}]}),`function test_report(){const routes=[{prefix:"/api",method:"GET",service:"catalog"}];const req=(id,path)=>({type:"request",value:{id,tenant:"t",path,method:"GET"}});const a=renderFromJson(JSON.stringify({routes,quota:1,commands:[req("one","/api"),req("two","/api"),req("three","/none")]}));assert(a.includes("<td>200</td>")&&a.includes("<td>429</td>")&&a.includes("<td>404</td>")&&a.includes("t · 1/1"));const b=renderFromJson(JSON.stringify({routes,quota:3,commands:[req("one","/api"),req("two","/api")]}));assert(!b.includes("<td>429</td>")&&b.includes("t · 2/3"));}
`,['Отчёт получает реальный журнал simulate.','Search и экранирование работают в локальном HTML.'],['Контрастные квоты дают разное число 429.','Симуляция не контактирует с внешним сервером.']),
 ],
},

];
