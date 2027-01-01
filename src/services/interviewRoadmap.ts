import { INTERVIEW_COURSE_INDEX } from '../data/interviewCourseIndex.ts';
import { INTERVIEW_TRACKS, IT_INTERVIEW_SPECIALIZATIONS, type InterviewTrack, type InterviewQuestion } from '../data/interviewCatalog.ts';
import { INTERVIEW_INDUSTRY_ROADMAPS } from '../data/interviewIndustryRoadmaps.ts';
import { INTERVIEW_DYNAMIC_ROADMAPS } from '../data/interviewDynamicRoadmaps.ts';
import { INTERVIEW_NATIVE_ROADMAPS } from '../data/interviewNativeRoadmaps.ts';
import type { ProgLangId } from '../data/programmingCurriculum';
import type { ProgrammingHubTab } from '../data/cs/csTypes';
import type { AnalyzedVacancy } from './interviewAnalyzer';
import type { StudyEvidence } from './studyEvidence';

export type InterviewCourseTarget =
  | {kind:'learning';section:'code'|'digital'|'languages';languageId?:ProgLangId;topicId?:string;csSection?:Exclude<ProgrammingHubTab,'languages'>;digitalCourse?:'data'|'ai'}
  | {kind:'custom';courseId?:string;query?:string};
export interface RoadmapStageSeed {
  title:string; knowledge:string[]; practice:string; check:string; tags:string[];
  topicIds?:string[];courseIds?:string[];
  tier?:'core'|'role-specific'|'advanced'; outcome?:string;
  externalResources?:{title:string;url:string}[];skillTriggers?:string[];
  csSections?:Exclude<ProgrammingHubTab,'languages'>[];digitalCourses?:('data'|'ai')[];
}
export interface InterviewCourseRecommendation {
  id:string;title:string;description:string;target:InterviewCourseTarget;
}
export interface RoadmapStage extends RoadmapStageSeed {
  id:string;trackId:string;trackTitle:string;recommendations:InterviewCourseRecommendation[];optionalInVacancy?:boolean;
  relatedQuestions:InterviewQuestion[];
}
export interface InterviewRoadmapCandidate {
  id:string;title:string;focus:string;courses:string[];questions:string[];
}
export interface InterviewRoadmapPriority extends StudyEvidence {
  stageId:string;courseIndex:number;questionIndex:number;
}
const SEEDS:Record<string,RoadmapStageSeed[]>={...INTERVIEW_INDUSTRY_ROADMAPS,...INTERVIEW_DYNAMIC_ROADMAPS,...INTERVIEW_NATIVE_ROADMAPS};
const TRACKS=[...INTERVIEW_TRACKS,...IT_INTERVIEW_SPECIALIZATIONS];
const languages=INTERVIEW_COURSE_INDEX.languages;
const CUSTOM_INDEX=INTERVIEW_COURSE_INDEX.custom;
const squash=(s:string)=>s.toLowerCase().replace(/ё/g,'е');
const tokens=(s:string)=>new Set(squash(s).match(/[a-z][a-z0-9+#./-]{1,}|[а-я][а-я0-9-]{2,}/g)??[]);
const COMMON=new Set(['урок','курс','ответ','задача','способ','работа','этап','практика','подготовка','система','проверка','проверять','пример','результат','объяснить','вопрос','and','the','for','with','основы','проект','действие']);
function matchScore(a:string,b:string){
  const aa=tokens(a),bb=tokens(b);let score=0;
  for(const x of aa)if(!COMMON.has(x)){
    if(bb.has(x))score+=3;
    else if(x.length>=5&&[...bb].some(y=>y.length>=5&&x.slice(0,5)===y.slice(0,5)))score++;
  }
  return score;
}
const langForTrack=(id:string)=>id==='it_javascript'?'typescript':languages.find(l=>'it_'+l.id===id)?.id;
const customCourse=(id:string):InterviewCourseRecommendation|null=>{
  const c=CUSTOM_INDEX.find(c=>c.id===id);
  return c?{id:'course:'+c.id,title:c.title,description:c.description,target:{kind:'custom',courseId:c.id}}:null;
};
const codeTopic=(lang:ProgLangId,topic:string):InterviewCourseRecommendation|null=>{
  const l=languages.find(l=>l.id===lang),t=l?.topics.find(t=>t.id===topic);
  return t?{id:'topic:'+t.id,title:l!.name+' · '+t.title,description:'Теория и практика · '+t.level,target:{kind:'learning',section:'code',languageId:lang,topicId:t.id}}:null;
};
const csCourse=(id:Exclude<ProgrammingHubTab,'languages'>):InterviewCourseRecommendation|null=>{
  const c=INTERVIEW_COURSE_INDEX.cs.find(s=>s.id===id);
  return c?{id:'cs:'+c.id,title:c.title,description:c.subtitle,target:{kind:'learning',section:'code',csSection:id}}:null;
};
const digitalCourse=(id:'data'|'ai'):InterviewCourseRecommendation|null=>{
  const c=INTERVIEW_COURSE_INDEX.digital.find(s=>s.id===id);
  return c?{id:'digital:'+c.id,title:c.title,description:c.outcome,target:{kind:'learning',section:'digital',digitalCourse:id}}:null;
};
const unique=<T extends {id:string}>(xs:T[])=>[...new Map(xs.map(x=>[x.id,x])).values()];
function recommend(trackId:string,seed:RoadmapStageSeed):InterviewCourseRecommendation[]{
  const text=[seed.title,...seed.knowledge,...seed.tags].join(' ');
  const known:InterviewCourseRecommendation[]=[];
  const push=(r:InterviewCourseRecommendation|null)=>{if(r)known.push(r);};
  const lang=langForTrack(trackId);
  // Explicit whole-course/workbench links stay visible even when a stage has many lessons.
  for(const id of seed.courseIds??[])push(customCourse(id));
  for(const id of seed.csSections??[])push(csCourse(id));
  for(const id of seed.digitalCourses??[])push(digitalCourse(id));
  for(const topic of seed.topicIds??[]){
    const owner=languages.find(l=>l.topics.some(t=>t.id===topic));
    if(owner&&(!lang||owner.id===lang))push(codeTopic(owner.id,topic));
  }
  // Dedicated self-study links are not an excuse to recommend an unrelated AI literacy course.
  if(seed.externalResources?.length&&!known.length)return [];
  if(known.length)return unique(known).slice(0,8);
  if(trackId==='it_backend'||lang){
    const choices:Array<[Exclude<ProgrammingHubTab,'languages'>,string]>=[
      ['algorithms','алгоритмы структуры данных сложность big-o граф хеш сортировка'],
      ['principles','ооп композиция solid функций чистый код абстракция парадигмы'],
      ['patterns','паттерны архитектура ddd проектирование адаптер события'],
      ['system_design','распределенные сети api кэш отказоустойчивость system design транзакции репликация'],
      ['engineering','тестирование git ci/cd docker linux безопасность отладка профилирование'],
    ];
    const hit=choices.map(([id,keywords])=>({id,score:matchScore(text,keywords)})).sort((a,b)=>b.score-a.score).find(x=>x.score>=3);
    if(hit&&!seed.csSections?.length)push(csCourse(hit.id));
    if(lang&&known.filter(r=>r.target.kind==='learning'&&r.target.languageId).length===0){
      const l=languages.find(l=>l.id===lang)!;
      const best=l.topics.map(t=>({t,score:matchScore(text,t.title)})).sort((a,b)=>b.score-a.score)[0];
      if(best?.score>=3)push(codeTopic(lang,best.t.id));
    }
  }
  if(trackId==='data_analytics'&&!seed.digitalCourses?.length&&matchScore(text,'excel таблицы график отчет сводная электронные таблицы')>=5)push(digitalCourse('data'));
  if(trackId==='data_analytics'&&(matchScore(text,'sql запрос join агрегация витрины window')>=3))push(customCourse('cc_sql_dwh'));
  if(trackId==='finance_marketing'&&(matchScore(text,'бюджет деньги риск финансовый план доход расходы процент')>=3))push(customCourse('cc_finance_life'));
  if((trackId==='product_pm'||trackId==='finance_marketing')&&matchScore(text,'данные метрики отчёт показатели гипотеза эксперимент анализ')>=3)push(digitalCourse('data'));
  if(trackId==='design_ux'&&matchScore(text,'визуальный дизайн интерфейс доступность контраст иерархия прототип')>=3)push(customCourse('cc_design_ui'));
  if(['product_pm','data_analytics','design_ux','finance_marketing'].includes(trackId)&&matchScore(text,'доказательство проверка источники исследование вывод гипотеза достоверность')>=3)push(digitalCourse('ai'));
  if(trackId==='behavioral_general'&&matchScore(text,'приоритет планирование задачи время фокус работа')>=3)push(customCourse('cc_productivity_focus'));
  return unique(known).slice(0,8);
}
function related(track:InterviewTrack,seed:RoadmapStageSeed):InterviewQuestion[]{
  const text=[seed.title,...seed.knowledge,...seed.tags].join(' ');
  return track.questions.map(q=>({q,score:matchScore(text,[q.competency,...q.tags,q.prompt].join(' '))}))
    .filter(x=>x.score>=3).sort((a,b)=>b.score-a.score||a.q.id.localeCompare(b.q.id,'en')).slice(0,3).map(x=>x.q);
}
function trackStages(track:InterviewTrack):RoadmapStage[]{
  const seeds=SEEDS[track.id]??[];
  return seeds.map((seed,i)=>({...seed,id:track.id+':'+(i+1),trackId:track.id,trackTitle:track.title,recommendations:recommend(track.id,seed),relatedQuestions:related(track,seed)}));
}
export function buildInterviewRoadmap(track:InterviewTrack,plan?:AnalyzedVacancy|null):RoadmapStage[]{
  if(!plan)return trackStages(TRACKS.find(t=>t.id===track.id)??track);
  const selectedIds=plan.matchedTrackIds??[];
  const pools=selectedIds.flatMap(id=>TRACKS.filter(t=>t.id===id));
  const sources=pools.length?pools:TRACKS.filter(t=>plan.matchedTracks?.includes(t.title));
  if(!sources.length)sources.push(TRACKS.find(t=>t.id==='behavioral_general')!);
  const optionalSkills=new Set(plan.optionalSkills??[]);
  const sourceStages=sources.flatMap(t=>trackStages(t)).map(s=>{
    const labels=(s.skillTriggers??s.tags).map(squash);
    const explicitlyRelated=plan.skills.filter(skill=>labels.some(label=>label===squash(skill)||squash(skill).includes('('+label+')')));
    // Explicitly optional skills never increase the base-completion requirement.
    return explicitlyRelated.length&&explicitlyRelated.every(x=>optionalSkills.has(x))?{...s,tier:'role-specific' as const,optionalInVacancy:true}:s;
  });
  const requirements=[...plan.skills,plan.title].join(' ');
  const stageText=(s:RoadmapStage)=>[s.title,...s.knowledge,...s.tags].join(' ');
  const relevance=(s:RoadmapStage)=>matchScore(requirements,stageText(s));
  const ranked=sourceStages.map(s=>({s,score:relevance(s)})).sort((a,b)=>b.score-a.score||a.s.id.localeCompare(b.s.id,'en'));
  const picked:RoadmapStage[]=[];
  const english=plan.skills.includes('Деловой английский');
  let capacity=english?8:9;
  const add=(s:RoadmapStage|undefined)=>{if(s&&picked.length<capacity&&!picked.some(p=>p.id===s.id))picked.push(s);};
  // Start with the actual role's curriculum rather than promoting isolated interview questions.
  // Reserve room for explicit complementary stacks; preserve authored prerequisite order.
  const primary=sourceStages.filter(s=>s.trackId===sources[0]?.id);
  const eligible=(s:RoadmapStage)=>{
    if(!s.tier||s.tier==='core')return true;
    if(!s.skillTriggers?.length)return relevance(s)>=6;
    const haystack=squash(requirements);
    return s.skillTriggers.some(v=>{
      const needle=squash(v).trim();
      if(!needle)return false;
      if(/[а-я]/.test(needle))return haystack.includes(needle);
      const escaped=needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      return new RegExp('(^|[^a-z0-9_])'+escaped+'(?=$|[^a-z0-9_])','i').test(haystack);
    });
  };
  // The analyst curriculum already contains dedicated Python and SQL steps. Do
  // not replace statistics/EDA with a duplicate general developer language path.
  const secondary=sources.slice(1,4).filter(t=>!(sources[0]?.id==='data_analytics'&&['it_python','it_sql'].includes(t.id))).map(t=>sourceStages.filter(s=>s.trackId===t.id)).filter(x=>x.length);
  const usedTrackIds=new Set([sources[0]?.id,...secondary.flatMap(stages=>stages.map(s=>s.trackId))]);

  const primaryCore=primary.filter(s=>!s.tier||s.tier==='core');
  const explicitExtras=primary.filter(s=>s.tier&&s.tier!=='core'&&s.skillTriggers?.length&&eligible(s));
  // Longer curricula must not lose requested specialization merely because they
  // contain more foundations. Keep the packet bounded at 12 and reserve English.
  const maxCapacity=english?11:12;
  capacity=Math.min(maxCapacity,Math.max(capacity,primaryCore.length+explicitExtras.length+secondary.length));
  const primaryLimit=Math.max(1,capacity-secondary.length-explicitExtras.length);
  primaryCore.slice(0,primaryLimit).forEach(add);
  for(const stages of secondary){
    const firstCore=stages.find(s=>!s.tier||s.tier==='core');
    // Secondary stacks start from foundations too. General backend is a
    // cross-cutting complement to a language-specific path; choose its relevant layer.
    const best=stages[0]?.trackId==='it_backend'?ranked.find(x=>stages.includes(x.s)&&x.score>=3&&eligible(x.s)&&x.s.tier!=='advanced')?.s:undefined;
    add(best??firstCore??stages[0]);
  }
  // Explicitly requested optional specialization takes precedence over loose lexical matches.
  for(const s of explicitExtras)add(s);
  for(const stages of secondary){
    const next=stages.find(s=>(!s.tier||s.tier==='core')&&!picked.some(p=>p.id===s.id));
    if(stages[0]?.trackId!=='it_backend'&&next)add(next);
  }
  // Relevant specialist/advanced stages are included only after a foundation is present.
  for(const x of ranked){if(x.score>=3&&usedTrackIds.has(x.s.trackId)&&eligible(x.s))add(x.s);}
  for(const s of primaryCore)add(s);
  for(const s of sourceStages){if(usedTrackIds.has(s.trackId)&&(!s.tier||s.tier==='core'))add(s);}
  const ordered=sources.flatMap(t=>sourceStages.filter(s=>s.trackId===t.id&&picked.some(p=>p.id===s.id)));
  if(plan.skills.includes('Деловой английский')){
    const course=customCourse('cc_eng_sprint_a2');
    ordered.push({id:'custom:business-english',trackId:'behavioral_general',trackTitle:'Коммуникация',title:'Отрепетируйте интервью на английском',tier:optionalSkills.has('Деловой английский')?'role-specific':'core',optionalInVacancy:optionalSkills.has('Деловой английский'),outcome:'Структурированное объяснение собственного проекта и уточняющий вопрос на английском.',knowledge:['Кратко описать проект и свою роль','Уточняющие вопросы и объяснение решения','Вежливо обозначить ограничение или пробел в навыке'],practice:'Запишите 90-секундное представление и объясните один рабочий кейс по-английски.',check:'Собственные факты, понятная структура и сформулированный вопрос команде; перепроверьте неточные термины.',tags:['английский','english','коммуникация'],recommendations:course?[course]:[],relatedQuestions:[]});
    return [...ordered.slice(0,capacity),ordered[ordered.length-1]].filter((s,i,a)=>a.findIndex(x=>x.id===s.id)===i);
  }
  return ordered.slice(0,capacity);
}
/** Bounded catalogue metadata for the optional local model. Integers returned
 * by the model point only to these actual, prevalidated choices. No user
 * drafts or personal course notes are included. */
export function buildRoadmapCandidates(plan:AnalyzedVacancy):InterviewRoadmapCandidate[]{
  return buildInterviewRoadmap(plan.assembledTrack,plan).slice(0,12).map(s=>({
    id:s.id,title:(s.title+' · '+s.trackTitle).slice(0,120),focus:s.knowledge.join('; ').slice(0,170),
    courses:s.recommendations.slice(0,2).map(r=>r.title.slice(0,100)),
    questions:s.relatedQuestions.slice(0,2).map(q=>(q.competency+': '+q.prompt).slice(0,110)),
  }));
}
export function matchPublishedInterviewCourses(
  courses:Array<{id:string;title:string;description:string;keywords?:string[];status?:string;visibility?:string}>,
  stages:RoadmapStage[],
):InterviewCourseRecommendation[]{
  const existing=new Set(stages.flatMap(s=>s.recommendations.map(r=>r.id)));
  const ranked=courses.filter(c=>c.status==='published'&&c.visibility==='public'&&!existing.has('course:'+c.id))
    .map(c=>({c,score:Math.max(0,...stages.map(s=>matchScore([s.title,...s.knowledge,...s.tags].join(' '),[c.title,c.description,...(c.keywords??[])].join(' '))))}))
    .filter(x=>x.score>=6).sort((a,b)=>b.score-a.score||a.c.id.localeCompare(b.c.id,'en')).slice(0,4);
  return ranked.map(({c})=>({id:'course:'+c.id,title:c.title,description:c.description.slice(0,220),target:{kind:'custom',courseId:c.id,query:c.keywords?.find(x=>x.trim().length>1)?.slice(0,100)}}));
}
// The curriculum was substantially revised, so v1 checkmarks must not be interpreted
// as completion of different, newly inserted skills. Keep v1 for backup and display a notice.
export const interviewRoadmapProgressKey=(scope:string)=>'spriq_interview_roadmap_v2:'+encodeURIComponent(scope);
export function readRoadmapProgress(scope:string,legacy=false):Record<string,string[]>{
  try{const raw=window.localStorage.getItem(legacy?'spriq_interview_roadmap_v1:'+encodeURIComponent(scope):interviewRoadmapProgressKey(scope)),x=raw&&JSON.parse(raw);
    if(!x||typeof x!=='object'||Array.isArray(x))return {};
    return Object.fromEntries(Object.entries(x).filter(([k,v])=>k.length<=100&&Array.isArray(v)&&v.length<=20&&v.every(s=>typeof s==='string'&&s.length<=100))) as Record<string,string[]>;
  }catch{return {};}
}
export function saveRoadmapProgress(scope:string,trackId:string,done:string[]){
  try{const all=readRoadmapProgress(scope);all[trackId]=[...new Set(done)].slice(0,20);
    window.localStorage.setItem(interviewRoadmapProgressKey(scope),JSON.stringify(Object.fromEntries(Object.entries(all).slice(-80))));
  }catch{/* local storage unavailable; visible session still works */}
}
