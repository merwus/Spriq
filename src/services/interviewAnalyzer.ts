import {
  INTERVIEW_TRACKS,
  IT_INTERVIEW_SPECIALIZATIONS,
  type InterviewQuestion,
  type InterviewTrack,
} from '../data/interviewCatalog.ts';
import { throwIfAiRefusal, isAiRefusalError } from './aiRefusal.ts';
import { asRecord, studyText, verifiedStudyEvidence, type StudyEvidence } from './studyEvidence.ts';
import { buildRoadmapCandidates, type InterviewRoadmapPriority } from './interviewRoadmap.ts';

export interface AnalyzedVacancy {
  title: string;
  seniority: string;
  skills: string[];
  optionalSkills?: string[];
  aiCanUseRuleFallback?: boolean;
  aiFailureKind?: 'timeout'|'unavailable'|'unverified';
  aiRoadmapMethod?: 'evidence-linked'|'catalog-order';
  aiFocuses?: Array<StudyEvidence & {kind:'knowledge'|'practice'|'experience'|'optional'}>;
  checklist: string[];
  matchedTracks?: string[];
  matchedTrackIds?: string[];
  aiRoadmap?: InterviewRoadmapPriority[];
  aiRoadmapCoverage?: 'full'|'selected-source-excerpts';
  engine: 'local-rules';
  aiEngine?: 'local-ai';
  aiModel?: string;
  aiRecommendations?: string[];
  aiQuestions?: Array<StudyEvidence & { question: string }>;
  aiSkills?: Array<StudyEvidence & { skill: string }>;
  aiReason?: string;
  assembledTrack: InterviewTrack;
}

type Skill = { name: string; tag: string; terms: string[]; specialization?: string; sector?: string };
const SKILLS: Skill[] = [
  {name:'Python',tag:'python',terms:['python','питон', 'пайто'],specialization:'it_python'},
  {name:'FastAPI',tag:'python',terms:['fastapi'],specialization:'it_python'},
  {name:'Django',tag:'python',terms:['django'],specialization:'it_python'},
  {name:'SQL',tag:'sql',terms:['sql','sqlite','mysql'],specialization:'it_sql'},
  {name:'PostgreSQL',tag:'postgresql',terms:['postgresql','postgres'],specialization:'it_sql'},
  {name:'TypeScript',tag:'typescript',terms:['typescript','ts'],specialization:'it_typescript'},
  {name:'JavaScript',tag:'javascript',terms:['javascript','js','ecmascript','node.js','nodejs'],specialization:'it_javascript'},
  {name:'React',tag:'react',terms:['react','reactjs','react.js'],specialization:'it_javascript'},
  {name:'HTML/CSS',tag:'frontend',terms:['html','css','frontend'],specialization:'it_javascript'},
  {name:'Go',tag:'go',terms:['go','golang'],specialization:'it_go'},
  {name:'Rust',tag:'rust',terms:['rust'],specialization:'it_rust'},
  {name:'Java',tag:'java',terms:['java','spring boot','spring'],specialization:'it_java'},
  {name:'C++',tag:'c++',terms:['c++','cpp'],specialization:'it_cpp'},
  {name:'Docker',tag:'docker',terms:['docker']},
  {name:'Kubernetes',tag:'kubernetes',terms:['kubernetes','k8s']},
  {name:'Git',tag:'git',terms:['git']},
  {name:'Linux',tag:'linux',terms:['linux']},
  {name:'gRPC',tag:'grpc',terms:['grpc']},
  {name:'REST API',tag:'api',terms:['rest','api','http']},
  {name:'CI/CD',tag:'ci/cd',terms:['ci/cd','ci-cd']},
  {name:'Redis',tag:'redis',terms:['redis']},
  {name:'Kafka',tag:'kafka',terms:['kafka']},
  {name:'Асинхронность и конкурентность',tag:'async',terms:['async','await','асинхрон','конкурент','goroutine','concurrency','многопоточ']},
  {name:'Наблюдаемость',tag:'monitoring',terms:['мониторинг','observability','monitoring','логирование','metrics','slo']},
  {name:'Тестирование',tag:'testing',terms:['тестирован','автотест','testing','pytest','junit']},
  {name:'Алгоритмы',tag:'алгоритмы',terms:['алгоритм','algorithms','data structures','структуры данных']},
  {name:'Архитектура',tag:'архитектура',terms:['архитектур','system design','микросервис','distributed systems']},
  {name:'Excel',tag:'excel',terms:['excel','электронные таблицы'],sector:'data_analytics'},
  {name:'pandas',tag:'pandas',terms:['pandas'],sector:'data_analytics'},
  {name:'NumPy',tag:'numpy',terms:['numpy'],sector:'data_analytics'},
  {name:'Визуализация данных и BI',tag:'визуализация',terms:['визуализац','data visualization','dashboard','dashboards','дашборд','bi','business intelligence','power bi','tableau'],sector:'data_analytics'},
  {name:'Power BI',tag:'power bi',terms:['power bi','powerbi'],sector:'data_analytics'},
  {name:'Tableau',tag:'tableau',terms:['tableau'],sector:'data_analytics'},
  {name:'ETL и качество данных',tag:'etl',terms:['etl','elt','data pipeline','data pipelines','data quality','качество данных','преобразование данных'],sector:'data_analytics'},
  {name:'Продуктовые метрики',tag:'метрики',terms:['product metrics','product analytics','retention','activation','churn','продуктовые метрик','продуктовая аналитик','удержание пользователей','когортный анализ'],sector:'data_analytics'},
  {name:'Машинное обучение (ML)',tag:'ml',terms:['ml','machine learning','машинное обучени','машинного обучени','scikit-learn','sklearn','xgboost'],sector:'data_analytics'},
  {name:'Аналитика данных',tag:'аналитика',terms:['аналитик данных','data analyst','data analytics','аналитика данных'],sector:'data_analytics'},
  {name:'Статистика',tag:'статистика',terms:['статистик','statistics','гипотез'],sector:'data_analytics'},
  {name:'A/B-тестирование',tag:'a/b',terms:['a/b','ab-тест','ab test'],sector:'data_analytics'},
  {name:'KPI и метрики',tag:'kpi',terms:['kpi','метрик'],sector:'product_pm'},
  {name:'Юнит-экономика (LTV/CAC)',tag:'ltv',terms:['ltv','cac','юнит-экономик'],sector:'finance_marketing'},
  {name:'Финансовый анализ',tag:'финанс',terms:['финанс','financial analysis','budget','бюджет'],sector:'finance_marketing'},
  {name:'Маркетинг',tag:'маркетинг',terms:['маркетинг','marketing','воронк','conversion'],sector:'finance_marketing'},
  {name:'Figma',tag:'figma',terms:['figma'],sector:'design_ux'},
  {name:'UX-исследования',tag:'ux',terms:['ux','ux research','исследование пользователей','юзабилити'],sector:'design_ux'},
  {name:'UI-системы',tag:'ui',terms:['ui','design system','дизайн-систем'],sector:'design_ux'},
  {name:'Доступность (WCAG)',tag:'wcag',terms:['wcag','доступност'],sector:'design_ux'},
  {name:'Agile / Scrum',tag:'agile',terms:['agile','scrum','kanban','скрам'],sector:'product_pm'},
  {name:'Приоритизация',tag:'приоритизация',terms:['приоритизац','roadmap','бэклог','backlog','stakeholder'],sector:'product_pm'},
  {name:'Переговоры',tag:'переговоры',terms:['переговор','negotiation']},
  {name:'Деловой английский',tag:'english',terms:['english','английск','b2 english','c1 english']},
];

function hasKeyword(text: string, needle: string): boolean {
  // Avoid Java/JavaScript, Go in words, and short English abbreviations in unrelated words.
  if (/^[\x00-\x7f]+$/.test(needle)) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9_])${escaped}(?=$|[^a-z0-9_])`, 'i').test(text);
  }
  return text.includes(needle);
}
const hasAny = (text:string, terms:string[]) => terms.some(term=>hasKeyword(text,term));
const OPTIONAL_MARKER=/необязател|не\s+обязател|не\s+требуется|желател|будет\s+плюс|плюсом|nice[- ]to[- ]have|optional|preferred|not\s+required/i;
/** A skill explicitly marked optional stays in the catalogue-review pool, not in the required preparation checklist. */
const optionalOnly=(title:string,description:string,skill:Skill)=>{
  if(hasAny(title.toLowerCase(),skill.terms))return false;
  const lines=description.toLowerCase().split(/[\r\n]+/);
  const mentions=lines.flatMap(line=>{
    const optionalHeading=/^\s*(?:будет\s+плюсом|желательно|необязательн\w*|nice[- ]to[- ]have|optional|preferred)\s*:/i.test(line);
    return line.split(/[,;!?]+|[.]\s+/).filter(clause=>hasAny(clause,skill.terms)).map(clause=>optionalHeading||OPTIONAL_MARKER.test(clause));
  });
  return mentions.length>0&&mentions.every(Boolean);
};
const ROLES: Array<[string,string[]]> = [
  ['data_analytics',['аналитик','data analyst','data scientist','business intelligence','bi analyst','аналитика данных','data engineer']],
  ['design_ux',['дизайнер','designer','ux','ui','исследователь интерфейс','ux research']],
  ['product_pm',['product manager','product owner','project manager','продакт','проджект','менеджер продукта','менеджер проект','владелец продукта']],
  ['finance_marketing',['финанс','маркетолог','marketing','finance','экономист','бухгалтер','аналитик маркетинг','growth']],
  ['it_backend',['разработчик','программист','developer','software engineer','backend','frontend','full stack','fullstack','devops','qa engineer','инженер по тестирован']],
  ['behavioral_general',['рекрутер','recruiter','human resources','hr','специалист по персоналу']],
];

function levelFor(text:string): string {
  if (/(\blead\b|тимлид|руководител|\bstaff\b|\bprincipal\b)/i.test(text)) return 'Lead / Staff';
  if (/(\bsenior\b|старший|ведущий)/i.test(text)) return 'Senior';
  if (/(\bmiddle\b|мидл|\bmid-level\b)/i.test(text)) return 'Middle';
  if (/(\bjunior\b|джуниор|стаж[её]р|\bintern\b|начинающ)/i.test(text)) return 'Junior / Старт';
  return 'Не указан в описании';
}
function levelTarget(seniority:string):InterviewQuestion['level']|null {
  return seniority.includes('Senior')||seniority.includes('Lead')?'Senior':seniority==='Middle'?'Middle':seniority.includes('Junior')?'Junior':null;
}
function stableId(text:string) {
  let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return (h>>>0).toString(36);
}

const normalizeTag=(s:string)=>s.toLowerCase().trim();
const TAG_EQUIVALENTS:Record<string,string[]> = {
  sql:['postgresql','sqlite','базы данных','витрины','sql'], postgresql:['postgres','sql','индексы','транзакции'],
  javascript:['js','node.js','frontend','ecmascript','typescript'], typescript:['ts','javascript','типизация','frontend'],
  'c++':['cpp','c++'], testing:['тестирование','тесты','автотесты','test','qa'], async:['асинхронность','concurrency','asyncio','конкурентность','event loop'],monitoring:['наблюдаемость','мониторинг','observability','метрики','логи'],
  аналитика:['данные','аналитика данных','data','analytics'], 'a/b':['ab','эксперимент','статистика','эксперименты'],
  архитектура:['system design','распределенные системы','системный дизайн','design','масштабирование'],
  api:['http','rest','сети','backend'], kpi:['метрики','показатели','metrics'], ltv:['cac','юнит-экономика'],
  финанс:['финансы','финансовый анализ','экономика','бюджет'], маркетинг:['воронки','конверсия','marketing'],
  ux:['исследования','user research','юзабилити','ux research'], ui:['дизайн','design system','интерфейсы'],
  go:['golang'], алгоритмы:['алгоритм','структуры данных','big-o','algorithms'],
};

const questionLang = (q:InterviewQuestion) => q.type==='code'?q.lang:null;
function chooseQuestions(title:string, description:string, seniority:string, matched:Skill[]) {
  const titleLow=title.toLowerCase(), low=(title+' '+description).toLowerCase();
  // Title takes precedence: an analyst using SQL is not assumed to be a backend developer.
  const titleRole=hasAny(titleLow,['финансовый аналитик','аналитик маркетинг','финансовая аналитика','financial analyst'])?'finance_marketing':ROLES.find(([,terms])=>hasAny(titleLow,terms))?.[0];
  const describedRole=ROLES.find(([,terms])=>hasAny(low,terms))?.[0];
  const technical=matched.some(s=>s.specialization||['api','docker','git','kubernetes','архитектура','testing','linux'].includes(s.tag));
  const suggestedSector=matched.find(s=>s.sector)?.sector;
  const primary=titleRole??(technical&& !describedRole?'it_backend':describedRole??suggestedSector??'behavioral_general');
  const specialties=new Set(matched.flatMap(s=>s.specialization?[s.specialization]:[]));
  // React/HTML alone point at JavaScript; an explicit TypeScript role should
  // remain a TypeScript preparation path unless JavaScript is separately named.
  if(specialties.has('it_typescript')&&!matched.some(s=>s.tag==='javascript'))specialties.delete('it_javascript');
  const actualSpecialties=IT_INTERVIEW_SPECIALIZATIONS.filter(t=>specialties.has(t.id)).sort((a,b)=>{
    const relevance=(id:string)=>matched.filter(s=>s.specialization===id&&hasAny(titleLow,s.terms)).length;
    return relevance(b.id)-relevance(a.id);
  });
  // If the standalone JS specialization isn't present, TS still covers JS foundations.
  if(specialties.has('it_javascript')&&!actualSpecialties.some(t=>t.id==='it_javascript')){
    const ts=IT_INTERVIEW_SPECIALIZATIONS.find(t=>t.id==='it_typescript');
    if(ts&&!actualSpecialties.includes(ts))actualSpecialties.push(ts);
  }
  const main=INTERVIEW_TRACKS.find(t=>t.id===primary)??INTERVIEW_TRACKS[INTERVIEW_TRACKS.length-1];
  const pool = primary==='it_backend' && actualSpecialties.length
    ? [...actualSpecialties,main]
    : [main,...(primary==='data_analytics'?actualSpecialties:[])];
  const tags = new Set(matched.flatMap(s=>[s.tag,...(TAG_EQUIVALENTS[s.tag]??[])]).map(normalizeTag));
  const target=levelTarget(seniority);
  const allowedLanguages = new Set(actualSpecialties.map(t=>t.id.replace('it_','')));
  // Interview language choices: exclude unrelated languages from objectively checked tasks.
  if(allowedLanguages.has('typescript'))allowedLanguages.add('javascript');
  const candidates = pool.flatMap((track,rank)=>track.questions.flatMap(q=>{
    const lang=questionLang(q);
    if(lang&&allowedLanguages.size&&!allowedLanguages.has(lang))return [];
    if(target==='Junior'&&q.level!=='Junior')return [];
    if(target==='Middle'&&q.level==='Senior')return [];
    const qTags=q.tags.map(normalizeTag);
    const relevance=qTags.filter(t=>tags.has(t)).length;
    const levelBonus=q.level===target?4:target?1:q.level==='Middle'?2:1;
    const specialized=track.id.startsWith('it_')&&track.id!=='it_backend';
    const score=relevance*5+levelBonus+(specialized?5:rank===0?3:0);
    return [{q,score,track:track.id}];
  })).sort((a,b)=>b.score-a.score||a.q.id.localeCompare(b.q.id,'en'));
  const chosen:InterviewQuestion[]=[];
  const competencies=new Map<string,number>(), types=new Map<string,number>(), used=new Set<string>();
  const add=(q:InterviewQuestion)=>{if(used.has(q.id))return;used.add(q.id);chosen.push(q);competencies.set(q.competency,(competencies.get(q.competency)??0)+1);types.set(q.type,(types.get(q.type)??0)+1);};
  // Every relevant track gets one question first, then diversify types and skills.
  for(const t of pool.slice(0,4)){const x=candidates.find(c=>c.track===t.id&&!used.has(c.q.id));if(x)add(x.q);}
  for(const kind of ['open','code'] as const){const x=candidates.find(c=>c.q.type===kind&&!used.has(c.q.id));if(x&&!(types.get(kind)??0))add(x.q);}
  for(const c of candidates){if(chosen.length>=8)break;if((competencies.get(c.q.competency)??0)<2&&(types.get(c.q.type)??0)<4)add(c.q);}
  for(const c of candidates){if(chosen.length>=8)break;add(c.q);}
  const behavioral=INTERVIEW_TRACKS.find(t=>t.id==='behavioral_general')!;
  const star=behavioral.questions.find(q=>q.id==='bh_3');
  if(star&&!used.has(star.id))add(star);
  return {chosen,matchedTracks:pool.map(t=>t.title),matchedTrackIds:pool.map(t=>t.id)};
}

/** Always available promptly and offline. Vacancy content is analyzed only after
 * the learner explicitly submits it; the scored questions are hand-authored
 * and independent of optional LLM output. */
export function buildVacancyPlan(rawTitle:string, rawDescription:string):AnalyzedVacancy {
  const title=rawTitle.trim().slice(0,160);
  const description=rawDescription.slice(0,25000);
  const low=(title+' '+description).toLowerCase();
  const matched=SKILLS.filter(s=>hasAny(low,s.terms)&&(s.tag!=='go'||hasKeyword(low,'golang')||hasAny(low,['go developer','go backend','go разработчик','go language','go,','go и','go /','язык go'])||(/\bGo\b/.test(title+' '+description)&&hasAny(low,['backend','developer','разработчик','rust','java','программист']))));
  const skills=[...new Set(matched.map(s=>s.name))];
  const optionalSkills=[...new Set(matched.filter(s=>optionalOnly(title,description,s)).map(s=>s.name))];
  const seniority=levelFor(title)||levelFor(low);
  const inferredLevel=seniority==='Не указан в описании'?levelFor(low):seniority;
  const {chosen,matchedTracks,matchedTrackIds}=chooseQuestions(title,description,inferredLevel,matched.filter(s=>!optionalSkills.includes(s.name)));
  const id=stableId(title+'\n'+description);
  const role=title||'Собственная вакансия';
  const custom:InterviewQuestion={
    id:'custom_open_'+id,type:'open',competency:'Под вашу вакансию',level:levelTarget(inferredLevel)??'Junior',tags:['custom'],
    prompt:`Свяжите свой опыт с требованиями позиции «${role}». Какие задачи вы уже решали и какой первый реалистичный результат могли бы показать за 30 дней?`,
    minWords:25,keywords:[],
    rubric:['Названо конкретное требование и честный пример из собственного проекта или учёбы','Объяснены собственные действия и проверяемый результат (если он есть)','Назван реалистичный план первых 30 дней, включая пробелы в опыте'],
    modelAnswer:'Шаблон, который нужно заполнить только своими фактами: [требование вакансии] — [реальная задача или учебный проект], [ваша роль и действие], [подтверждённый результат, если он есть]. Если с инструментом не работали, скажите об этом прямо и объясните, как будете восполнять пробел. На первые 30 дней предложите конкретный план изучения продукта, метрик и небольшого первого результата. Не придумывайте опыт или цифры.',
    explanation:'Свяжите требования с доказательствами, а не с общими характеристиками; собственный ответ оценивается по критериям, не по ключевым словам.',
  };
  return {
    title:role,seniority:inferredLevel,skills,optionalSkills,matchedTracks,matchedTrackIds,engine:'local-rules',
    checklist:[
      'Уточнить у рекрутера формат этапов, критерии роли и ожидаемую глубину знаний.',
      `Подготовить два честных рассказа STAR под задачи «${role}».`,
      ...skills.filter(s=>!optionalSkills.includes(s)).slice(0,8).map(s=>`Повторить понятия и решить пример по «${s}».`),
      ...(optionalSkills.length?[`По желанию после основной подготовки: ${optionalSkills.join(', ')}.`]:[]),
      'Отрепетировать объяснение решений, границ применимости, тестов и компромиссов.',
      'Подготовить три вопроса о команде, продукте и результате первых месяцев.',
    ],
    assembledTrack:{id:'custom_'+id,title:role,subtitle:`${inferredLevel} • ${skills.length} навыков • персональный набор`,accent:'#0b5d6b',softBg:'rgba(11,93,107,0.10)',border:'rgba(11,93,107,0.32)',questions:[...chosen,custom]},
  };
}

/** Optional evidence-grounded backend advice. The model never changes the
 * deterministic set, title, detected level, or scoring. */
export async function analyzeCustomVacancy(title:string,description:string,signal?:AbortSignal,onPhase?:(phase:'model'|'validation')=>void):Promise<AnalyzedVacancy>{
  const base=buildVacancyPlan(title,description);
  const text=description.slice(0,25000);
  const roadmapCandidates=buildRoadmapCandidates(base);
  try{
    const timeout=AbortSignal.timeout(120000);
    onPhase?.('model');
    const res=await fetch('/api/interview/analyze',{
      method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({title:title.trim().slice(0,160),description:text,roadmapCandidates}),signal:signal?AbortSignal.any([signal,timeout]):timeout,
    });
    if(signal?.aborted)throw signal.reason??new DOMException('Анализ отменён.','AbortError');
    await throwIfAiRefusal(res);
    if(!res.ok)return {...base,aiFailureKind:'unavailable',aiCanUseRuleFallback:false,aiReason:'Сервер разбора вакансии недоступен. Проверьте подключение и повторите анализ.'};
    onPhase?.('validation');
    const data=asRecord(await res.json());
    if(signal?.aborted)throw signal.reason??new DOMException('Анализ отменён.','AbortError');
    if(!data||data.engine!=='local-rules')return {...base,aiFailureKind:'unverified',aiCanUseRuleFallback:false,aiReason:'Сервер не вернул подтверждённый результат анализа.'};
    if(data.aiEngine!=='local-ai'&&data.aiEngine!=='llama.cpp'){
      const capacity=res.headers.get('X-SPRIQ-AI-Capacity');
      const retry=capacity==='busy'?'Qwen сейчас отвечает на другой запрос. Повторите анализ чуть позже.':capacity==='verifying'?'Сервер проверяет файлы модели перед запуском. Повторите анализ чуть позже.':null;
      return {...base,aiFailureKind:'unavailable',aiCanUseRuleFallback:true,aiReason:retry||studyText(data.aiReason,350)||'Локальная модель недоступна или занята. Можно повторить анализ или отдельно открыть маршрут по правилам.'};
    }
    const aiQuestions=(Array.isArray(data.aiQuestions)?data.aiQuestions:[]).slice(0,6).flatMap(raw=>{
      const item=asRecord(raw),evidence=verifiedStudyEvidence(item?.evidence??item,text),question=studyText(item?.question,400);
      return evidence&&question&&question.endsWith('?')?[{...evidence,question}]:[];
    });
    const aiSkills=(Array.isArray(data.aiSkillEvidence)?data.aiSkillEvidence:[]).slice(0,6).flatMap(raw=>{
      const item=asRecord(raw),evidence=verifiedStudyEvidence(item?.evidence??item,text),skill=studyText(item?.skill,70);
      return evidence&&skill&&evidence.excerpt.toLowerCase().includes(skill.toLowerCase())?[{...evidence,skill}]:[];
    });
    const usedStages=new Set<string>();
    const aiRoadmap=(Array.isArray(data.aiRoadmap)?data.aiRoadmap:[]).slice(0,12).flatMap(raw=>{
      const item=asRecord(raw),evidence=verifiedStudyEvidence(item?.evidence??item,text),stageId=studyText(item?.stageId,120);
      const candidate=roadmapCandidates.find(c=>c.id===stageId),ci=item?.courseIndex,qi=item?.questionIndex;
      if(!evidence||!candidate||usedStages.has(stageId)||typeof ci!=='number'||typeof qi!=='number'||!Number.isInteger(ci)||!Number.isInteger(qi)||ci<0||qi<0||ci>candidate.courses.length||qi>candidate.questions.length)return [];
      usedStages.add(stageId);return [{...evidence,stageId,courseIndex:ci,questionIndex:qi}];
    });
    const seenFocus=new Set<number>();
    const aiFocuses=(Array.isArray(data.aiFocuses)?data.aiFocuses:[]).slice(0,4).flatMap(raw=>{
      const item=asRecord(raw),evidence=verifiedStudyEvidence(item?.evidence??item,text),kind=item?.kind;
      if(!evidence||seenFocus.has(evidence.start)||!['knowledge','practice','experience','optional'].includes(String(kind)))return [];
      seenFocus.add(evidence.start);
      return [{...evidence,kind:OPTIONAL_MARKER.test(evidence.excerpt)?'optional' as const:kind as 'knowledge'|'practice'|'experience'|'optional'}];
    });
    if(!aiRoadmap.length)return {...base,aiFailureKind:'unverified',aiCanUseRuleFallback:true,aiReason:'Qwen не вернул подтверждённую связь требований с этапами и каталогом. Попробуйте ещё раз или отдельно откройте маршрут по правилам.'};
    const aiRecommendations=(Array.isArray(data.aiRecommendations)?data.aiRecommendations:[]).map(s=>studyText(s,500)).filter(Boolean).slice(0,6);
    return {...base,aiEngine:'local-ai',aiModel:studyText(data.aiModel,150)||undefined,aiQuestions,aiSkills,aiRecommendations,aiRoadmap,aiFocuses,aiRoadmapMethod:data.aiRoadmapMethod==='evidence-linked'?'evidence-linked':'catalog-order',aiRoadmapCoverage:data.aiRoadmapCoverage==='selected-source-excerpts'?'selected-source-excerpts':data.aiRoadmapCoverage==='full'?'full':undefined};
  }catch(error){
    if(signal?.aborted)throw signal.reason??error;
    if(isAiRefusalError(error))throw error;
    const expired=error instanceof Error&&error.name==='TimeoutError';
    return {...base,aiCanUseRuleFallback:false,aiFailureKind:expired?'timeout':'unavailable',aiReason:expired?'Сервер не успел завершить проверку. Повторите анализ немного позже.':'Не удалось получить подтверждённый ответ сервера. Проверьте подключение и повторите анализ.'};
  }
}
