/** Original, deliberately small fictional study dataset; no personal records or external API. */
export type CourseId = 'data' | 'ai';
export interface WorkshopStep {title:string; goal:string; example:string; task:string}
export const workshops:Record<CourseId,{title:string;outcome:string;steps:WorkshopStep[]}>={
  data:{title:'От таблицы к решению',outcome:'Таблица посещений, график и презентация для команды.',steps:[
    {title:'Очистить журнал',goal:'Одна строка представляет одно занятие. Нельзя считать строки людьми или заменять неизвестное значение нулём. Пустая ячейка означает, что отчёт о явке ещё не пришёл.',example:'Две записи с одним ID и теми же значениями — один сеанс; для расчёта оставьте первую. Запись без явки храните в исходнике, но не включайте ни в числитель, ни в знаменатель доли.',task:'Проверьте журнал учебной библиотеки. Снимите отметки у повторной строки и строки без данных о явке. Исходник останется без изменений.'},
    {title:'Вычислить явку',goal:'Формула описывает зависимость между столбцами, а не только ответ в одной ячейке. В столбце B находятся регистрации, в C — посещения, в D нужен процент явки.',example:'Если оплачено 6 из 8 заказов, процент оплаты =6/8*100 = 75. При копировании формулы вниз ссылки на строку должны смещаться.',task:'Введите формулу для D2 со ссылками B2 и C2. Она автоматически применится к остальным включённым строкам.'},
    {title:'Отфильтровать неделю',goal:'Фильтр временно меняет выборку, не удаляя строки. Чтобы оценить долю по всем занятиям, сложите числители и знаменатели, а затем делите. Среднее процентов может исказить результат.',example:'В двух залах пришли 2 из 2 и 4 из 8. Простое среднее 100% и 50% даст 75%, а доля посетивших — 6 из 10, то есть 60%.',task:'Отберите вторую неделю и введите суммарное число посещений по включённым занятиям. Один человек мог посещать разные занятия.'},
    {title:'Построить диаграмму',goal:'Сначала решите, на какой вопрос отвечает график. Число визитов измеряет объём, а процент явки учитывает разное число регистраций. Столбцы корректно сравнивать от нуля.',example:'У клуба с 40 посещениями из 100 регистраций явка ниже, чем у клуба с 24 из 30. Чтобы сравнить именно явку, выберите проценты и общую шкалу 0–100.',task:'Сравните явку двух форматов за выбранную неделю. Задайте показатель и дайте графику содержательный заголовок.'},
    {title:'Написать вывод',goal:'Отделяйте наблюдение от причины. Один журнал не показывает, почему люди пропускали занятия. Сделайте рекомендацию проверяемой: что изменить, что измерить и с чем сравнить.',example:'В образце из двух залов доля отличается на 50 процентных пунктов. Нельзя заключить, что причина — ведущий: аудитории и время могли различаться.',task:'Сформулируйте наблюдение, ограничение данных и следующее действие для команды. Опирайтесь на свой график.'},
    {title:'Защитить решение',goal:'Хорошая защита объясняет, почему результат не получается простым подсчётом всех строк. Перед показом проверьте исходные данные, подписи и суждения.',example:'На вопрос «что изменится после получения недостающего отчёта?» укажите, какие числитель и знаменатель будут пересчитаны и почему вывод может измениться.',task:'Ответьте на вопрос о пропусках или повторной записи. Скачайте таблицу и самостоятельную презентацию, которую можно открыть без SPRIQ.'},
  ]},
  ai:{title:'Фактчек ответа ИИ',outcome:'Редакторское досье: утверждения, первичные данные, расчёт и исправленный вывод.',steps:[
    {title:'Разделить утверждения',goal:'Ответ ИИ может соединять верное число, неверное обобщение и необоснованную причину в одной фразе. Проверяйте каждое утверждение отдельно, прежде чем публиковать общий вывод.',example:'«Опрос понравился 80% участников, значит новая методика эффективна» содержит наблюдение о выборке и причинный вывод об эффективности. Для них нужны разные данные.',task:'Сопоставьте три утверждения учебного ответа с вердиктами: подтверждается, опровергается или недостаточно данных.'},
    {title:'Найти первичный источник',goal:'Десять пересказов одной заметки не дают десяти независимых подтверждений. Для чисел ищите исходный журнал, для описания изменения — документ с датой; отдельно проверяйте границы выборки.',example:'Анонс говорит о запланированной акции, а регистрационная ведомость — о фактических посещениях. Даже подлинный анонс не измеряет результат.',task:'Выберите источник для проверки числа посещений и независимый документ, из которого видна дата рассылки.'},
    {title:'Пересчитать показатель',goal:'Процентный рост сравнивается с исходной величиной: (новое − старое) / старое × 100. Процентные пункты описывают разницу двух процентных величин. Ни один показатель сам по себе не доказывает причинность.',example:'Рост с 50 до 60 посещений равен 20%, а не 10%. Если доля выросла с 50% до 60%, это +10 процентных пунктов.',task:'Используя числа из журнала, рассчитайте относительный рост посещений с первой недели до второй.'},
    {title:'Переписать ответ',goal:'Исправление должно быть пригодно для публикации: уточните единицу наблюдения, период, источник и границу знания. Не превращайте отсутствие доказательства в доказательство обратного.',example:'Вместо «все жители стали читать больше» можно написать «в опрошенной группе выросло число названных книг; о других группах данных нет».',task:'Напишите собственную версию заметки. Назовите источник цифр и поясните, какое утверждение проверить нельзя.'},
    {title:'Защитить проверку',goal:'Проверяемый вывод допускает опровержение. Предложите следующий сбор данных без персональных сведений: сравнимые группы, одинаковый период наблюдения, заранее выбранный показатель.',example:'Если эффект приписан напоминанию, наблюдайте сопоставимые сеансы с напоминанием и без него, а не только дату введения рассылки.',task:'Опишите, какие дополнительные данные помогли бы оценить эффект. Скачайте досье с вашими пометками, ссылками на источники кейса и выводом.'},
  ]},
};
export interface SessionRow {id:string;week:number;format:'Мастерская'|'Клуб';booked:number;visits:number|null}
export const sessions:SessionRow[]=[
  {id:'L01',week:1,format:'Мастерская',booked:20,visits:16},{id:'L02',week:1,format:'Клуб',booked:25,visits:15},
  {id:'L03',week:1,format:'Мастерская',booked:15,visits:9},{id:'L04',week:1,format:'Клуб',booked:20,visits:12},
  {id:'L05',week:2,format:'Мастерская',booked:30,visits:24},{id:'L06',week:2,format:'Клуб',booked:20,visits:12},
  {id:'L06',week:2,format:'Клуб',booked:20,visits:12},{id:'L07',week:2,format:'Мастерская',booked:10,visits:8},
  {id:'L08',week:2,format:'Клуб',booked:25,visits:15},{id:'L09',week:2,format:'Клуб',booked:12,visits:null},
];
export const evidence=[
  {id:'A',title:'Журнал кружка',body:'Учебный первичный источник. Неделя 1: 40 посещений за четыре занятия. Неделя 2: 50 посещений за пять занятий. Учтены входы на занятия, а не уникальные люди; идентификаторов посетителей нет.'},
  {id:'B',title:'Журнал отправки',body:'Учебный первичный источник. Перед первой встречей второй недели отправлено первое напоминание. Списка получателей и данных о переходах в этом журнале нет.'},
  {id:'C',title:'Пересказ в блоге',body:'Учебный вторичный источник. «Посетителей стало больше после рассылки», — написал автор, сославшись только на журнал кружка. Собственных наблюдений не приведено.'},
];
export const claims=[
  {text:'Во вторую неделю зарегистрировано 50 посещений.',verdict:'yes',why:'В журнале A прямо указаны 50 входов на занятия за неделю 2.'},
  {text:'В обе недели проведено одинаковое число занятий.',verdict:'no',why:'В источнике A указаны четыре занятия и пять, а не одинаковое количество.'},
  {text:'Именно рассылка привлекла новых людей.',verdict:'unknown',why:'B подтверждает дату рассылки, но нет ни уникальных посетителей, ни сравнимой группы без напоминания. C пересказывает A.'},
] as const;
export type ChartMetric = 'visits'|'rate';
export interface DigitalWork {version:1;course:CourseId;stepData:number;stepAi:number;included:boolean[];formula:string;week:string;total:string;metric:ChartMetric;chartTitle:string;finding:string;limit:string;action:string;defense:string;verdicts:string[];sourceVisits:string;sourceMail:string;growth:string;rewrite:string;followup:string}
export const freshWork=():DigitalWork=>({version:1,course:'data',stepData:0,stepAi:0,included:sessions.map(()=>true),formula:'',week:'all',total:'',metric:'visits',chartTitle:'',finding:'',limit:'',action:'',defense:'',verdicts:['','',''],sourceVisits:'',sourceMail:'',growth:'',rewrite:'',followup:''});
export const digitalKey=(scope:string)=>'spriq_private_v1:'+JSON.stringify([scope,'digital-progress','workbench-v1']);
export function parseWork(raw:string|null):DigitalWork|null{
  if(!raw||raw.length>45000)return null;
  try {const d=JSON.parse(raw),empty=freshWork();if(d?.version!==1||!['data','ai'].includes(d.course)||!['visits','rate'].includes(d.metric)||!['all','1','2'].includes(d.week)||!Number.isInteger(d.stepData)||d.stepData<0||d.stepData>=6||!Number.isInteger(d.stepAi)||d.stepAi<0||d.stepAi>=5)return null;
    if(!Array.isArray(d.included)||d.included.length!==sessions.length||!d.included.every((b:unknown)=>typeof b==='boolean')||!Array.isArray(d.verdicts)||d.verdicts.length!==3||!d.verdicts.every((v:unknown)=>typeof v==='string'&&['','yes','no','unknown'].includes(v)))return null;
    for(const k of Object.keys(empty) as (keyof DigitalWork)[])if(typeof empty[k]==='string'&&(typeof d[k]!=='string'||d[k].length>3000))return null;
    return Object.fromEntries(Object.keys(empty).map(k=>[k,d[k]])) as unknown as DigitalWork;
  }catch{return null;}
}
/** Retain unsaved fields across storage failures; detect same-field remote edits. */
export function mergeDigitalDraft(base:DigitalWork,local:DigitalWork,latest:DigitalWork,dirty:ReadonlySet<keyof DigitalWork>){
 const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 const conflicts=[...dirty].filter(key=>!same(base[key],latest[key])&&!same(local[key],latest[key]));
 if(conflicts.length)return {work:local,conflicts};
 const work={...latest};
 for(const key of dirty)Object.assign(work,{[key]:local[key]});
 return {work,conflicts};
}
export const activeRows=(work:DigitalWork)=>sessions.filter((r,i)=>work.included[i]&&(work.week==='all'||String(r.week)===work.week));
export const cleanRows=(work:DigitalWork)=>work.included.every((v,i)=>v===(i!==6&&i!==9));
export const numberInput=(s:string)=>/^[-+]?\d+(?:[.,]\d+)?$/.test(s.trim())?Number(s.trim().replace(',','.')):NaN;
// Tiny arithmetic grammar. Never invoke eval or interpret spreadsheet functions/scripts.
export function rowFormula(formula:string,booked:number,visits:number):number|null{
  const s=formula.trim().toUpperCase().replace(/\s/g,'');if(!s.startsWith('=')||s.length>80)return null;
  const tokens=s.slice(1).match(/(?:B2|C2|\d+(?:[.,]\d+)?|[()+*/-])/g)??[];if(tokens.join('')!==s.slice(1)||tokens.length>35)return null;
  let i=0;
  function atom():number{const v=tokens[i++];if(v==='('){const n=expr();return tokens[i++]===')'?n:NaN;}if(v==='B2')return booked;if(v==='C2')return visits;return v?numberInput(v):NaN;}
  function product(){let n=atom();while(tokens[i]==='*'||tokens[i]==='/'){const op=tokens[i++],r=atom();n=op==='*'?n*r:n/r;}return n;}
  function expr(){let n=product();while(tokens[i]==='+'||tokens[i]==='-'){const op=tokens[i++],r=product();n=op==='+'?n+r:n-r;}return n;}
  const n=expr();return i===tokens.length&&Number.isFinite(n)?n:null;
}
export function formulaWorks(formula:string){return [[40,20],[30,9],[7,2],[8,8],[9,0]].every(([b,c])=>{const n=rowFormula(formula,b,c);return n!==null&&Math.abs(n-100*c/b)<1e-8;});}
export function series(w:DigitalWork){const rows=activeRows(w);return (['Мастерская','Клуб'] as const).map(name=>{const group=rows.filter(r=>r.format===name&&r.visits!==null);const booked=group.reduce((a,r)=>a+r.booked,0),visits=group.reduce((a,r)=>a+(r.visits??0),0);return {name,booked,visits,rate:booked?100*visits/booked:null};});}
export function checkStep(w:DigitalWork,course:CourseId,i:number):{ok:boolean;text:string;manual?:boolean}{
 const text=(s:string)=>s.trim().length>0;
 if(course==='data'){
  switch(i){
   case 0:return {ok:cleanRows(w),text:cleanRows(w)?'Остались восемь независимых строк с известной явкой.':'Сравните ID, сохраните первое вхождение повтора и исключите из расчёта строку без явки.'};
   case 1:return {ok:formulaWorks(w.formula),text:formulaWorks(w.formula)?'Формула работает и на других значениях, включая нулевую явку.':'Проверьте порядок деления, ссылки B2 и C2 и перевод в проценты.'};
   case 2:{const ok=cleanRows(w)&&w.week==='2'&&numberInput(w.total)===59;return {ok,text:ok?'Итого 59 посещений. Это не число уникальных людей.':'Вернитесь к очищенным данным, выберите неделю 2 и сложите посещения.'};}
   case 3:{const ok=w.week==='2'&&cleanRows(w)&&w.metric==='rate'&&text(w.chartTitle);return {ok,text:ok?'На графике сравниваются 80% и 60%. Заголовок оцените по смыслу самостоятельно.':'Выберите явку в процентах для очищенной второй недели и подпишите график.'};}
   case 4:return {ok:[w.finding,w.limit,w.action].every(text),manual:true,text:'Самопроверка: вывод сравнивает два формата, называет ограничение выборки и предлагает измеримое действие. Текст не получает автоматической оценки.'};
   default:return {ok:text(w.defense),manual:true,text:'Самопроверка: пояснено, почему пропуск не равен нулю или почему повтор не даёт нового наблюдения. Ответ может проверить преподаватель.'};
  }
 }
 switch(i){
  case 0:{const ok=claims.every((c,j)=>c.verdict===w.verdicts[j]);return {ok,text:ok?'Вердикты совпали с тремя документами.':'Не путайте хронологию с причиной, а отсутствие доказательства — с опровержением.'};}
  case 1:{const ok=w.sourceVisits==='A'&&w.sourceMail==='B';return {ok,text:ok?'A измеряет посещения; B фиксирует отправку. Блог C не добавляет измерений.':'Посмотрите, кто непосредственно зарегистрировал каждое событие.'};}
  case 2:{const ok=numberInput(w.growth)===25;return {ok,text:ok?'(50 − 40) / 40 × 100 = 25%. На одно занятие в обе недели приходится 10 посещений.':'Используйте первую неделю как базу. Не вычитайте число занятий из числа посещений.'};}
  case 3:return {ok:text(w.rewrite),manual:true,text:'Самопроверка: названы 40 и 50 посещений, не людей; указана разная численность занятий и не утверждается эффект рассылки.'};
  default:return {ok:text(w.followup),manual:true,text:'Самопроверка: какие сравнимые группы нужны, какой показатель будет измерен, какие персональные данные собирать не требуется?'};
 }
}
const esc=(x:string)=>x.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function makeCsv(w:DigitalWork){return '\uFEFF'+['ID;Регистрации;Посещения;Явка (%);Неделя;Формат',...activeRows(w).map(r=>[r.id,r.booked,r.visits??'',r.visits===null?'':(rowFormula(w.formula,r.booked,r.visits)?.toFixed(2).replace('.',',')??''),r.week,r.format].join(';'))].join('\r\n');}
export function makeArtifact(w:DigitalWork,course:CourseId){
 const section=(title:string,body:string)=>'<section><h2>'+esc(title)+'</h2>'+body+'</section>',p=(s:string)=>'<p>'+esc(s)+'</p>';
 const s=series(w);const cells=(tag:string,x:(string|number)[])=>'<tr>'+x.map(a=>'<'+tag+'>'+esc(String(a))+'</'+tag+'>').join('')+'</tr>';
 const content=course==='data'?[
 section(w.chartTitle||'Результаты наблюдений',p('Учебный журнал библиотеки · неделя '+(w.week==='all'?'1 и 2':w.week))+s.map(x=>'<p>'+esc(x.name)+' · '+(w.metric==='rate'?(x.rate===null?'Нет данных':x.rate.toFixed(1)+'%'):x.visits+' посещений')+'</p>'+(x[w.metric]===null?'':'<meter min="0" max="'+(w.metric==='rate'?100:Math.max(...s.map(x=>x.visits),1))+'" value="'+x[w.metric]+'"></meter>')).join('')+'<table>'+cells('th',['Формат','Регистрации','Посещения','Явка'])+s.map(x=>cells('td',[x.name,x.booked,x.visits,x.rate===null?'Нет данных':x.rate.toFixed(1)+'%'])).join('')+'</table>'),
 section('Вывод и ограничения',p(w.finding)+p(w.limit)),section('Действие и защита',p(w.action)+p(w.defense)),
 ]:[section('Проверяемые утверждения',claims.map((c,i)=>p(c.text+' — '+({yes:'подтверждается',no:'опровергается',unknown:'недостаточно данных'}[w.verdicts[i]]??'не проверено'))).join('')),
 section('Паспорт источников',evidence.map(e=>p(e.id+' · '+e.title+': '+e.body)).join('')+p('Число посещений: '+w.sourceVisits+'; дата рассылки: '+w.sourceMail+'; рассчитанный рост: '+w.growth+'%.')),
 section('Редакторская версия',p(w.rewrite)),section('Как проверить дальше',p(w.followup))];
 return '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(workshops[course].title)+'</title><style>body{max-width:52rem;margin:auto;padding:2rem;color:#1b2730;font:18px/1.5 system-ui;background:#fcfcfa}section{border-top:2px solid #34706e;padding:1rem 0;break-inside:avoid}table{border-collapse:collapse;display:block;overflow:auto}td,th{padding:.3rem .6rem;border:1px solid #aeb8bf}h1,h2{line-height:1.2}p{white-space:pre-wrap;overflow-wrap:anywhere}meter{width:80%}@media print{section{break-before:page}}</style><h1>'+esc(workshops[course].title)+'</h1><p>Учебная работа SPRIQ · вымышленные данные. Письменные выводы принадлежат учащемуся, не оценены автоматически.</p>'+content.join('')+'</html>';
}
