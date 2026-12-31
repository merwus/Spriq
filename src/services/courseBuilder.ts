import type { CustomCourse, CustomCourseModule, CustomCourseStep, CustomStepType, CustomAssessmentQuestion } from '../data/customCoursesCatalog';

export type CourseTemplate = 'blank' | 'lesson' | 'workshop';
export type CourseValidationIssue = { path: string; message: string; severity: 'error' | 'warning'; moduleId?: string; stepId?: string };
export const COURSE_LIMITS = { modules: 40, steps: 300, questions: 40, options: 20, title: 140, body: 20000, url: 2048, bytes: 1024 * 1024 };
const TYPES: CustomStepType[] = ['theory','quiz','short_answer','flashcards','matching','ordering','fill_blank','checklist','code','media','resource','assignment','assessment'];
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const ASSET = /^\/api\/course-assets\/[a-f0-9]{32}$/;
export const isInternalCourseAsset = (value: string) => ASSET.test(value);
export function isCourseUrl(value: string): boolean {
  if (value.length > COURSE_LIMITS.url || value.trim() !== value || /[\s\\<>"]/u.test(value) || [...value].some(ch=>{const n=ch.charCodeAt(0);return n<33||(n>=127&&n<=159);})) return false;
  if (isInternalCourseAsset(value)) return true;
  if(!/^https:\/\/[^/]/i.test(value))return false;
  try { const u = new URL(value); return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password; } catch { return false; }
}
export const newCourseId = (prefix: string) => prefix + '_' + (typeof crypto.randomUUID==='function'?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const norm = (v: string) => v.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g,' ');

export function createAssessmentQuestion(): CustomAssessmentQuestion {
  return { id:newCourseId('q'),kind:'single',prompt:'',options:['',''],correctIndices:[0],explanation:'' };
}

export function createCourseStep(type: CustomStepType): CustomCourseStep {
  const title: Record<CustomStepType,string> = { theory:'Новая лекция',quiz:'Новый вопрос',short_answer:'Краткий ответ',flashcards:'Карточки',matching:'Сопоставление',ordering:'Последовательность',fill_blank:'Заполните пропуски',checklist:'Практикум',code:'Задача с кодом',media:'Мультимедиа',resource:'Учебный материал',assignment:'Самостоятельная работа',assessment:'Итоговая проверка' };
  const shared: CustomCourseStep = { id:newCourseId('step'), title:title[type], type, body:'' };
  switch (type) {
    case 'theory': return { ...shared, keyPoints:[] };
    case 'quiz': return { ...shared, options:['',''], correctIndex:0, multiSelect:false, correctIndices:[0] };
    case 'short_answer': return { ...shared, acceptedAnswers:[''] };
    case 'matching': case 'flashcards': return { ...shared, pairs:[{left:'',right:''},{left:'',right:''}] };
    case 'ordering': return { ...shared, orderedItems:['',''] };
    case 'fill_blank': return { ...shared, blankTemplate:'' };
    case 'checklist': return { ...shared, checklistItems:[''] };
    case 'code': return { ...shared,lang:'javascript',starterCode:'',expectedOutput:'' };
    case 'media': return { ...shared, mediaKind:'link',mediaUrl:'',transcript:'',mediaAlt:'' };
    case 'resource': return { ...shared, resourceUrl:'',resourceLabel:'' };
    case 'assignment': return { ...shared, rubric:[''],sampleAnswer:'' };
    case 'assessment': return { ...shared, questions:[createAssessmentQuestion()],passPercent:70 };
  }
}
export function createCourseModule(title='Новый модуль', types: CustomStepType[]=[]): CustomCourseModule {
  return {id:newCourseId('module'),title,goal:'',steps:types.map(createCourseStep)};
}
export function createCourseDraft(author:string,template:CourseTemplate='blank'):CustomCourse {
  const modules=template==='lesson'?[createCourseModule('Введение',['theory','quiz','short_answer'])]:
    template==='workshop'?[createCourseModule('Подготовка',['theory','resource']),createCourseModule('Практика',['assignment','checklist','assessment'])]:[createCourseModule()];
  return { id:newCourseId('course'), title:'Новая программа',author,description:'',category:'Другое',keywords:[],level:'Базовый',accent:'#0d9488',isUserCreated:true,status:'draft',visibility:'private',objectives:[],prerequisites:[],audience:'',learnersCount:0,updatedAt:new Date().toISOString(),modules };
}
function copyStep(step:CustomCourseStep, stripAssets:boolean):CustomCourseStep {
  const result = {...clone(step),id:newCourseId('step')};
  if(result.questions) result.questions=result.questions.map(q=>({...q,id:newCourseId('q')}));
  if(stripAssets) {
    if(result.mediaUrl && isInternalCourseAsset(result.mediaUrl)) result.mediaUrl='';
    if(result.resourceUrl && isInternalCourseAsset(result.resourceUrl)) result.resourceUrl='';
  }
  return result;
}
export function duplicateCourseStep(step:CustomCourseStep):CustomCourseStep {
  return {...copyStep(step,false),title:(step.title+' — копия').slice(0,COURSE_LIMITS.title)};
}
export function duplicateCourseModule(m:CustomCourseModule):CustomCourseModule {
  return {...clone(m),id:newCourseId('module'),title:(m.title+' — копия').slice(0,COURSE_LIMITS.title),steps:m.steps.map(s=>copyStep(s,false))};
}
export function duplicateCourse(course:CustomCourse,author=course.author):CustomCourse {
  const result:CustomCourse = { ...clone(course), id:newCourseId('course'), title:(course.title+' — копия').slice(0,140),author,isUserCreated:true,status:'draft',visibility:'private',learnersCount:0,updatedAt:new Date().toISOString(),modules:course.modules.map(m=>({...clone(m),id:newCourseId('module'),steps:m.steps.map(s=>copyStep(s,true))})) };
  delete result.authorUserId;delete result.isServerBacked;delete result.revision; delete result.publishedRevision; delete result.publishedAt; delete result.publishedVisibility; delete result.hasPublishedVersion;
  return result;
}
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return items;
  const next=items.slice(); const [item]=next.splice(from,1);next.splice(to,0,item);return next;
}
export function moveCourseSteps(course:CustomCourse,sourceId:string,targetId:string,stepIds:string[]):CustomCourse {
  if(sourceId===targetId)return course;
  const src=course.modules.find(m=>m.id===sourceId), dest=course.modules.find(m=>m.id===targetId);
  if(!src||!dest)return course;
  const wanted=new Set(stepIds), steps=src.steps.filter(s=>wanted.has(s.id)); if(!steps.length)return course;
  return {...course,modules:course.modules.map(m=>m.id===sourceId?{...m,steps:m.steps.filter(s=>!wanted.has(s.id))}:m.id===targetId?{...m,steps:[...m.steps,...steps]}:m)};
}
const validInt=(n:unknown,min:number,max:number):n is number=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
const uniqueText=(v:string[])=>new Set(v.map(norm)).size===v.length;

export function validateCourse(course:CustomCourse):CourseValidationIssue[] {
  const issues:CourseValidationIssue[]=[];
  let moduleId:string|undefined,stepId:string|undefined;
  const add=(path:string,message:string,severity:'error'|'warning'='error')=>issues.push({path,message,severity,moduleId,stepId});
  function required(v:unknown,path:string,label:string,max:number=COURSE_LIMITS.body){if(typeof v!=='string'||!v.trim())add(path,label+': заполните поле.');else if(v.length>max)add(path,label+': предел '+max+' символов.');}
  function url(v:string|undefined,path:string,mandatory=false){if((mandatory||v)&&(!v||!isCourseUrl(v)))add(path,'Укажите HTTPS-ссылку или файл, загруженный в этот курс.');}
  function list(v:string[]|undefined,path:string,min:number,label:string,distinct=false,max=100){if(!v||v.length<min||v.length>max||v.some(x=>!x.trim()))add(path,label+': заполните все элементы (от '+min+' до '+max+').');else if(distinct&&!uniqueText(v))add(path,label+': элементы должны отличаться.');}
  required(course.title,'title','Название',140); if(course.title.trim().length<3) add('title','Название курса должно содержать хотя бы 3 символа.'); required(course.description,'description','Описание',1500);
  if(!course.objectives?.some(x=>x.trim()))add('objectives','Сформулируйте измеримые результаты обучения.','warning');
  if(!course.audience?.trim())add('audience','Укажите, кому подходит курс.','warning');
  if(course.estimatedMinutes!==undefined&&!validInt(course.estimatedMinutes,1,100000))add('estimatedMinutes','Длительность: целое положительное число минут.');
  if(!course.modules.length||course.modules.length>COURSE_LIMITS.modules)add('modules','В курсе должно быть от 1 до 40 модулей.');
  if(course.modules.reduce((n,m)=>n+m.steps.length,0)>COURSE_LIMITS.steps)add('modules','Максимум 300 шагов на курс.');
  if(new TextEncoder().encode(JSON.stringify(course)).length>COURSE_LIMITS.bytes)add('course','JSON программы больше 1 МБ.');
  required(course.category,'category','Категория',60);
  if(course.audience&&course.audience.length>1500)add('audience','Аудитория: максимум 1500 символов.');
  if(course.keywords&&(course.keywords.length>20||!uniqueText(course.keywords)||course.keywords.some(v=>!v.trim()||v.length>32)))add('keywords','До 20 уникальных ключевых слов по 32 символа.');
  for(const key of ['objectives','prerequisites'] as const){const values=course[key];if(values&&(values.length>100||values.some(v=>!v.trim()||v.length>1500)))add(key,'Заполните все строки (до 100 элементов по 1500 символов).');}
  const ids=new Set<string>();
  const checkId=(id:string,path:string)=>{if(!SAFE_ID.test(id)||ids.has(id))add(path,'Идентификатор отсутствует, недопустим или повторяется.');ids.add(id);};
  checkId(course.id,'id');
  for(const [mi,m] of course.modules.entries()){
    moduleId=m.id;stepId=undefined;const mp='modules.'+mi;checkId(m.id,mp+'.id');required(m.title,mp+'.title','Название модуля',140);
    if(m.goal&&m.goal.length>1500)add(mp+'.goal','Цель модуля должна быть не длиннее 1500 символов.');
    if(!m.steps.length)add(mp+'.steps','Добавьте хотя бы один учебный шаг в модуль.');
    for(const [si,s] of m.steps.entries()){
      stepId=s.id;const p=mp+'.steps.'+si;checkId(s.id,p+'.id');required(s.title,p+'.title','Название шага',140);required(s.body,p+'.body','Материал или инструкция');
      if(!TYPES.includes(s.type)){add(p+'.type','Неизвестный тип шага.');continue;}
      if(s.estimatedMinutes!==undefined&&!validInt(s.estimatedMinutes,1,1440))add(p+'.estimatedMinutes','Длительность должна быть целым положительным числом.');
      url(s.resourceUrl,p+'.resourceUrl',s.type==='resource');url(s.mediaUrl,p+'.mediaUrl',s.type==='media');
      const fields:[[string,string|undefined,number],...Array<[string,string|undefined,number]>]=[['hint',s.hint,5000],['explanation',s.explanation,5000],['mediaAlt',s.mediaAlt,1000],['resourceLabel',s.resourceLabel,140],['starterCode',s.starterCode,20000],['expectedOutput',s.expectedOutput,20000],['sqlSolution',s.sqlSolution,20000],['transcript',s.transcript,20000],['sampleAnswer',s.sampleAnswer,20000]];
      for(const [key,value,max] of fields)if(value!==undefined&&value.length>max)add(p+'.'+key,'Превышен предел '+max+' символов.');
      const arrays:[string,string[]|undefined,number,number][]=[['keyPoints',s.keyPoints,100,1500],['options',s.options,20,1000],['acceptedAnswers',s.acceptedAnswers,100,1000],['orderedItems',s.orderedItems,100,1000],['checklistItems',s.checklistItems,100,1500],['rubric',s.rubric,100,1500]];
      for(const [key,values,cap,max] of arrays)if(values&&(values.length>cap||values.some(x=>x.length>max||!x.trim())))add(p+'.'+key,'Заполните все строки; максимум '+cap+' элементов по '+max+' символов.');
      if(s.pairs?.some(x=>x.left.length>1500||x.right.length>1500))add(p+'.pairs','Каждая сторона пары: не больше 1500 символов.');
      if(s.type==='quiz'){
        list(s.options,p+'.options',2,'Варианты ответа',true,COURSE_LIMITS.options);
        const n=s.options?.length??0,k=s.multiSelect?s.correctIndices??[]:[s.correctIndex];
        if(!k.length||new Set(k).size!==k.length||!k.every(i=>validInt(i,0,n-1)))add(p+'.correctIndices','Отметьте допустимый правильный ответ.');
      }else if(s.type==='short_answer')list(s.acceptedAnswers,p+'.acceptedAnswers',1,'Допустимые ответы',true);
      else if(s.type==='flashcards'||s.type==='matching'){
        const min=s.type==='matching'?2:1, pairs=s.pairs??[];
        if(pairs.length<min||pairs.length>100||pairs.some(x=>!x.left.trim()||!x.right.trim()))add(p+'.pairs','Заполните обе стороны каждой пары.');
        else if(s.type==='matching'&&(!uniqueText(pairs.map(x=>x.left))||!uniqueText(pairs.map(x=>x.right))))add(p+'.pairs','При сопоставлении обе колонки должны содержать уникальные значения.');
      }else if(s.type==='ordering')list(s.orderedItems,p+'.orderedItems',2,'Упорядоченные элементы',true);
      else if(s.type==='fill_blank'){
        const v=s.blankTemplate??'', solved=v.replace(/\{\{[^{}]+\}\}/g,'');
        if(!/\{\{[^{}]+\}\}/.test(v)||/\{\{|\}\}/.test(solved)||[...v.matchAll(/\{\{([^{}]+)\}\}/g)].some(x=>!x[1].trim()))add(p+'.blankTemplate','Используйте непустые пропуски {{ответ}}; не вкладывайте фигурные скобки.');
      }else if(s.type==='checklist')list(s.checklistItems,p+'.checklistItems',1,'Пункты чек-листа',true);
      else if(s.type==='code'){
        if(!s.lang||!['javascript','typescript','python','sql'].includes(s.lang))add(p+'.lang','Выберите язык песочницы.');
        if(s.lang==='sql')required(s.sqlSolution,p+'.sqlSolution','Эталонный SQL-запрос');
        else if(s.expectedOutput===undefined)add(p+'.expectedOutput','Укажите ожидаемый вывод программы; пустой вывод допустим.');
      }else if(s.type==='media'){
        if(!s.mediaKind||!['image','audio','video','link'].includes(s.mediaKind))add(p+'.mediaKind','Выберите формат материала.');
        if(s.mediaKind==='image')required(s.mediaAlt,p+'.mediaAlt','Описание изображения');
        if((s.mediaKind==='audio'||s.mediaKind==='video')&&!s.transcript?.trim())add(p+'.transcript','Добавьте текстовый эквивалент для доступности.','warning');
      }else if(s.type==='assignment'){list(s.rubric,p+'.rubric',1,'Критерии самопроверки',true);required(s.sampleAnswer,p+'.sampleAnswer','Образец решения');}
      else if(s.type==='assessment'){
        if(!validInt(s.passPercent,1,100))add(p+'.passPercent','Порог прохождения — целое число от 1 до 100%.');
        const questions=s.questions??[];if(!questions.length||questions.length>COURSE_LIMITS.questions)add(p+'.questions','Добавьте от 1 до 40 вопросов.');
        questions.forEach((q,i)=>{
          const a=p+'.questions.'+i;
          checkId(q.id,a+'.id');
          required(q.prompt,a+'.prompt','Формулировка вопроса',5000);required(q.explanation,a+'.explanation','Обратная связь',5000);
          if(q.options?.some(x=>x.length>1000)||q.acceptedAnswers?.some(x=>x.length>1000))add(a,'Вариант или ответ длиннее 1000 символов.');
          if(q.kind==='short'){list(q.acceptedAnswers,a+'.acceptedAnswers',1,'Допустимые ответы',true);if(q.options.length||q.correctIndices.length)add(a,'Краткий ответ не должен содержать варианты или индексы.');}
          else{list(q.options,a+'.options',2,'Варианты вопроса',true,COURSE_LIMITS.options);
            const k=q.correctIndices??[], multi=q.kind==='multi'||(!q.kind&&k.length>1);
            if(!k.length||(!multi&&k.length!==1)||new Set(k).size!==k.length||!k.every(v=>validInt(v,0,(q.options?.length??0)-1)))add(a+'.correctIndices','Отметьте допустимые правильные варианты.');
          }
        });
      }
      if(['quiz','short_answer','ordering','fill_blank','code'].includes(s.type)&&!s.explanation?.trim())add(p+'.explanation','Добавьте пояснение ответа для ученика.','warning');
    }
  }
  return issues;
}

// Import accepts only the versioned content schema. No arbitrary executable fields,
// ownership, progress, publishing state, or internal asset URLs cross course boundaries.
type Obj=Record<string,unknown>;
function object(v:unknown,label:string):Obj { if(!v||typeof v!=='object'||Array.isArray(v))throw Error(label+': ожидается объект.');return v as Obj; }
function arr(v:unknown,label:string,max=100):unknown[]{ if(!Array.isArray(v)||v.length>max)throw Error(label+': ожидается массив (не более '+max+').');return v;}
function str(v:unknown,label:string,max=20000):string { if(typeof v!=='string'||v.length>max||[...v].some(ch=>{const n=ch.charCodeAt(0);return (n<32&&n!==9&&n!==10&&n!==13)||(n>=127&&n<=159);}))throw Error(label+': ожидается строка до '+max+' символов.');return v; }
function strings(v:unknown,label:string,max=100):string[]{return arr(v,label,max).map(a=>str(a,label));}
function optionalStr(o:Obj,key:string,max=20000):string|undefined{return o[key]===undefined?undefined:str(o[key],key,max);}
function optionalStrings(o:Obj,key:string,max=100):string[]|undefined{return o[key]===undefined?undefined:strings(o[key],key,max);}
function num(v:unknown,label:string,min=0,max=100000):number { if(!validInt(v,min,max))throw Error(label+': недопустимое число.');return v; }
function optionalNum(o:Obj,key:string,min=0,max=100000):number|undefined{return o[key]===undefined?undefined:num(o[key],key,min,max);}
function choice<T extends string>(v:unknown,choices:readonly T[],label:string):T{if(!choices.includes(v as T))throw Error(label+': неизвестное значение.');return v as T;}
function safeImportUrl(o:Obj,key:string){const s=optionalStr(o,key,2048);if(!s||isInternalCourseAsset(s))return s?'':s;if(!isCourseUrl(s))throw Error(key+': небезопасный URL.');return s;}
function indices(v:unknown,label:string){return arr(v,label,20).map(x=>num(x,label,0,19));}

function importStep(raw:unknown):CustomCourseStep{
  const o=object(raw,'Шаг'),type=choice(o.type,TYPES,'Тип шага');
  const s:CustomCourseStep={id:newCourseId('step'),title:str(o.title,'Название шага',140),type,body:str(o.body,'Содержание'),hint:optionalStr(o,'hint',5000),explanation:optionalStr(o,'explanation',5000),estimatedMinutes:optionalNum(o,'estimatedMinutes',1,1440)};
  const link=safeImportUrl(o,'resourceUrl');if(link!==undefined)s.resourceUrl=link;
  switch(type){
    case 'theory':s.keyPoints=optionalStrings(o,'keyPoints');break;
    case 'quiz':s.options=optionalStrings(o,'options',20);s.correctIndex=optionalNum(o,'correctIndex',0,19);if(o.multiSelect!==undefined&&typeof o.multiSelect!=='boolean')throw Error('multiSelect: ожидается true/false.');s.multiSelect=o.multiSelect===true;s.correctIndices=o.correctIndices===undefined?undefined:indices(o.correctIndices,'correctIndices');break;
    case 'short_answer':s.acceptedAnswers=optionalStrings(o,'acceptedAnswers');break;
    case 'flashcards':case 'matching': s.pairs=o.pairs===undefined?undefined:arr(o.pairs,'Пары').map(p=>{const x=object(p,'Пара');return {left:str(x.left,'Левая сторона'),right:str(x.right,'Правая сторона')};});break;
    case 'ordering':s.orderedItems=optionalStrings(o,'orderedItems');break;
    case 'fill_blank':s.blankTemplate=optionalStr(o,'blankTemplate');break;
    case 'checklist':s.checklistItems=optionalStrings(o,'checklistItems');break;
    case 'code':s.lang=o.lang===undefined?undefined:choice(o.lang,['javascript','typescript','python','sql'] as const,'Язык');s.starterCode=optionalStr(o,'starterCode');s.expectedOutput=optionalStr(o,'expectedOutput');s.sqlSolution=optionalStr(o,'sqlSolution');break;
    case 'media':s.mediaKind=o.mediaKind===undefined?undefined:choice(o.mediaKind,['image','audio','video','link'] as const,'Формат');s.mediaUrl=safeImportUrl(o,'mediaUrl');s.mediaAlt=optionalStr(o,'mediaAlt',1000);s.transcript=optionalStr(o,'transcript');break;
    case 'resource':s.resourceLabel=optionalStr(o,'resourceLabel',140);break;
    case 'assignment':s.rubric=optionalStrings(o,'rubric');s.sampleAnswer=optionalStr(o,'sampleAnswer');break;
    case 'assessment':s.passPercent=optionalNum(o,'passPercent',1,100);s.questions=o.questions===undefined?undefined:arr(o.questions,'Вопросы',40).map(q=>{const x=object(q,'Вопрос');return {id:newCourseId('q'),prompt:str(x.prompt,'Вопрос',5000),options:strings(x.options??[],'Варианты',20),correctIndices:indices(x.correctIndices??[],'Ответы'),explanation:str(x.explanation??'','Обратная связь',5000),kind:x.kind===undefined?undefined:choice(x.kind,['single','multi','short'] as const,'Тип вопроса'),acceptedAnswers:optionalStrings(x,'acceptedAnswers')};});break;
  }
  return s;
}
export function parseCourseImport(raw:string,author:string):CustomCourse[]{
  if(new TextEncoder().encode(raw).length>COURSE_LIMITS.bytes)throw Error('Файл программы должен занимать не более 1 МБ.');
  const parsed:unknown=JSON.parse(raw);
  const wrapped=parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed as Obj:null;
  if(wrapped&&'schemaVersion' in wrapped&&wrapped.schemaVersion!==1)throw Error('Эта версия файла не поддерживается.');
  const payload=wrapped&&'courses' in wrapped?wrapped.courses:wrapped&&'course' in wrapped?wrapped.course:parsed;
  const rows=Array.isArray(payload)?arr(payload,'Программы',20):[payload];if(!rows.length)throw Error('Нет программ для импорта.');
  return rows.map(v=>{
    const o=object(v,'Программа');let count=0;
    const modules:CustomCourseModule[]=arr(o.modules,'Модули',COURSE_LIMITS.modules).map(m=>{
      const x=object(m,'Модуль');const steps=arr(x.steps,'Шаги',COURSE_LIMITS.steps).map(importStep);
      count+=steps.length;if(count>COURSE_LIMITS.steps)throw Error('В программе более 300 шагов.');
      return {id:newCourseId('module'),title:str(x.title,'Название модуля',140),goal:optionalStr(x,'goal',1500),steps};
    });
    const accent=optionalStr(o,'accent',20);
    const course:CustomCourse={...createCourseDraft(author),title:str(o.title,'Название курса',140),description:str(o.description??'','Описание',1500),category:str(o.category??'Другое','Категория',60),level:choice(o.level??'Базовый',['Базовый','Средний','Продвинутый'] as const,'Уровень'),accent:accent&&/^#[a-f0-9]{6}$/i.test(accent)?accent:'#0d9488',keywords:optionalStrings(o,'keywords'),objectives:optionalStrings(o,'objectives'),prerequisites:optionalStrings(o,'prerequisites'),audience:optionalStr(o,'audience'),estimatedMinutes:optionalNum(o,'estimatedMinutes',1),modules};
    return course;
  });
}
export function exportCourseJson(course:CustomCourse):string {
  const clean=clone(course);delete clean.authorUserId;delete clean.isServerBacked;delete clean.revision;delete clean.publishedRevision;delete clean.publishedAt;delete clean.publishedVisibility;delete clean.hasPublishedVersion;
  clean.author='';clean.isUserCreated=true;clean.status='draft';clean.visibility='private';clean.learnersCount=0;
  clean.modules.forEach(m=>m.steps.forEach(s=>{if(s.mediaUrl&&isInternalCourseAsset(s.mediaUrl))s.mediaUrl='';if(s.resourceUrl&&isInternalCourseAsset(s.resourceUrl))s.resourceUrl='';}));
  const envelope={schemaVersion:1,course:clean};const pretty=JSON.stringify(envelope,null,2);return new TextEncoder().encode(pretty).length<=COURSE_LIMITS.bytes?pretty:JSON.stringify(envelope);
}
