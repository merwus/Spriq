import {
  ALL_INTERVIEW_QUESTIONS,
  INTERVIEW_TRACKS,
  type InterviewQuestion,
  type InterviewTrack,
} from '../data/interviewCatalog';
import { asRecord, studyText, verifiedStudyEvidence, type StudyEvidence } from './studyEvidence';

export interface AnalyzedVacancy {
  title: string;
  seniority: string;
  skills: string[];
  checklist: string[];
  engine: 'local-rules';
  aiEngine?: 'local-ai';
  aiModel?: string;
  aiRecommendations?: string[];
  aiQuestions?: Array<StudyEvidence & { question: string }>;
  aiSkills?: Array<StudyEvidence & { skill: string }>;
  aiReason?: string;
  assembledTrack: InterviewTrack;
}

const KEYWORD_SKILLS: Array<[string, string, string]> = [
  ['python', 'Python', 'python'],
  ['fastapi', 'FastAPI', 'python'],
  ['django', 'Django', 'python'],
  ['sql', 'SQL', 'sql'],
  ['postgresql', 'PostgreSQL', 'postgresql'],
  ['docker', 'Docker', 'docker'],
  ['git', 'Git', 'git'],
  ['kubernetes', 'Kubernetes', 'kubernetes'],
  ['golang', 'Go', 'go'],
  ['go', 'Go', 'go'],
  ['rust', 'Rust', 'rust'],
  ['java', 'Java', 'java'],
  ['c++', 'C++', 'c++'],
  ['linux', 'Linux', 'linux'],
  ['grpc', 'gRPC', 'grpc'],
  ['excel', 'Excel', 'excel'],
  ['typescript', 'TypeScript', 'typescript'],
  ['javascript', 'JavaScript', 'javascript'],
  ['react', 'React', 'react'],
  ['redis', 'Redis', 'redis'],
  ['kafka', 'Kafka', 'kafka'],
  ['a/b', 'A/B-тестирование', 'a/b'],
  ['аналитик', 'Аналитика данных', 'аналитика'],
  ['figma', 'Figma', 'figma'],
  ['ux', 'UX-исследования', 'ux'],
  ['ui', 'UI-системы', 'ui'],
  ['wcag', 'Доступность (WCAG)', 'wcag'],
  ['agile', 'Agile / Scrum', 'agile'],
  ['scrum', 'Scrum', 'agile'],
  ['kpi', 'KPI и метрики', 'kpi'],
  ['ltv', 'Юнит-экономика (LTV/CAC)', 'ltv'],
  ['cac', 'Юнит-экономика (LTV/CAC)', 'cac'],
  ['финанс', 'Финансовый анализ', 'финанс'],
  ['маркет', 'Маркетинг', 'маркет'],
  ['переговор', 'Переговоры', 'переговоры'],
  ['rest', 'REST API', 'api'],
  ['ci/cd', 'CI/CD', 'ci/cd'],
];

function hasKeyword(text: string, needle: string): boolean {
  // English technology names must be words, not substrings (Java != JavaScript, UI != build).
  if ([...needle].every((ch) => ch.charCodeAt(0) < 128)) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9_])${escaped}(?=$|[^a-z0-9_])`, 'i').test(text);
  }
  return text.includes(needle);
}

export async function analyzeCustomVacancy(
  title: string,
  description: string,
  signal?: AbortSignal,
): Promise<AnalyzedVacancy> {
  const low = `${title} ${description}`.toLowerCase();

  let seniority = 'Не указан';
  let skills: string[] = [];
  let checklist: string[] = [];
  let aiModel: string | undefined;
  let aiReason: string | undefined;
  let aiRecommendations: string[] = [];
  let aiQuestions: NonNullable<AnalyzedVacancy['aiQuestions']> = [];
  let aiSkills: NonNullable<AnalyzedVacancy['aiSkills']> = [];
  // The graded track remains a deterministic catalog selection. The local model may add
  // separately labelled, evidence-linked preparation suggestions, never a candidate's history.
  try {
    const timeout=AbortSignal.timeout(120000);
    const res=await fetch('/api/interview/analyze',{
      method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({title,description}),signal:signal?AbortSignal.any([signal,timeout]):timeout,
    });
    if(signal?.aborted)throw signal.reason??new DOMException('Анализ отменён.','AbortError');
    if(res.ok){
      const data=asRecord(await res.json());
      if(data?.engine==='local-rules'){
        skills=Array.isArray(data.skills)?data.skills.filter((s):s is string=>typeof s==='string'&&Boolean(s.trim())).slice(0,40):[];
        checklist=Array.isArray(data.checklist)?data.checklist.filter((s):s is string=>typeof s==='string'&&Boolean(s.trim())).slice(0,20):[];
        aiReason=studyText(data.aiReason,350)||undefined;
        if(data.aiEngine==='local-ai'||data.aiEngine==='llama.cpp'){
          aiQuestions=(Array.isArray(data.aiQuestions)?data.aiQuestions:[]).slice(0,6).flatMap(raw=>{
            const item=asRecord(raw),evidence=verifiedStudyEvidence(item?.evidence??item,description),question=studyText(item?.question,400);
            return evidence&&question&&question.endsWith('?')?[{...evidence,question}]:[];
          });
          aiSkills=(Array.isArray(data.aiSkillEvidence)?data.aiSkillEvidence:[]).slice(0,6).flatMap(raw=>{
            const item=asRecord(raw),evidence=verifiedStudyEvidence(item?.evidence??item,description),skill=studyText(item?.skill,70);
            return evidence&&skill&&evidence.excerpt.toLowerCase().includes(skill.toLowerCase())?[{...evidence,skill}]:[];
          });
          if(aiQuestions.length||aiSkills.length){
            aiModel=studyText(data.aiModel,150)||undefined;
            aiRecommendations=(Array.isArray(data.aiRecommendations)?data.aiRecommendations:[]).map(s=>studyText(s,500)).filter(Boolean).slice(0,6);
          }else{
            aiReason='Дополнительные вопросы модели не подтверждены фрагментами описания.';
          }
        }
      }
    }else{
      aiReason='Сервер разбора вакансии недоступен. Используются правила.';
    }
  }catch(error){
    if(signal?.aborted)throw signal.reason??error;
    aiReason='Локальная ИИ-модель не ответила; подбор выполнен по правилам.';
  }

  // Локальное извлечение навыков и подбор релевантных вопросов
  const matchedTags = new Set<string>();
  const knownLabels = new Set(KEYWORD_SKILLS.map(([, label]) => label));
  skills = skills.filter((label) => !knownLabels.has(label));
  for (const [needle, label, tag] of KEYWORD_SKILLS) {
    if (hasKeyword(low, needle)) {
      if (!skills.includes(label)) skills.push(label);
      matchedTags.add(tag);
    }
  }

  if (/(\blead\b|тимлид|руководител|\bstaff\b)/i.test(low)) seniority = 'Lead / Staff';
  else if (/(\bsenior\b|старший|ведущий)/i.test(low)) seniority = 'Senior';
  else if (/(\bmiddle\b|мидл)/i.test(low)) seniority = 'Middle';
  else if (/(\bjunior\b|джуниор|стаж[её]р)/i.test(low)) seniority = 'Junior / Старт';
  else seniority = 'Не указан в описании';

  if (!checklist.length) {

    checklist = [
      `Подготовить 2 конкретные истории (STAR) под задачи роли «${title || 'вакансия'}».`,
      ...skills.slice(0, 8).map((s) => `Закрыть теорию и практические примеры по «${s}».`),
      'Сформулировать 3 вопроса о продукте, метриках успеха и процессах команды.',
    ];
  }

  // Подбираем до 5 самых релевантных вопросов по совпадению тегов + добавляем 1 STAR + 1 профильный открытый вопрос
  const scored = ALL_INTERVIEW_QUESTIONS.map((q) => {
    const score = q.tags.reduce((s, t) => s + (matchedTags.has(t) ? 1 : 0), 0);
    return { q, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.q);

  const customQuestions: InterviewQuestion[] = [...scored];
  if (customQuestions.length < 3) {
    const usedIds = new Set(customQuestions.map((q) => q.id));
    customQuestions.push(...INTERVIEW_TRACKS[INTERVIEW_TRACKS.length - 1].questions.filter((q) => !usedIds.has(q.id)).slice(0, 3 - customQuestions.length));
  }

  // Обязательный персональный вопрос именно под введённую вакансию
  customQuestions.push({
    id: `custom_open_${Date.now()}`,
    type: 'open',
    competency: 'Под вашу вакансию',
    level: seniority.includes('Senior') || seniority.includes('Lead') ? 'Senior' : seniority === 'Middle' ? 'Middle' : 'Junior',
    tags: ['custom'],
    prompt: `Почему именно ваш опыт подходит под позицию «${title || 'эта вакансия'}» (${seniority}) и какую первую измеримую пользу вы принесёте за 30 дней?`,
    minWords: 25,
    keywords: skills.slice(0, 4).map((s) => s.toLowerCase().split(' ')[0]),
    rubric: [
      'Связаны конкретные требования вакансии с вашими проектами',
      'Есть измеримый результат из прошлого опыта',
      'Назван понятный план первых 30 дней',
    ],
    modelAnswer: 'Шаблон, который нужно заполнить только своими фактами: [требование вакансии] — [реальная задача или учебный проект], [ваша роль и действие], [подтверждённый результат, если он есть]. Если с инструментом не работали, скажите об этом прямо и объясните, как будете восполнять пробел. На первые 30 дней предложите конкретный план изучения продукта, метрик и небольшого первого результата. Не придумывайте опыт или цифры.',
    explanation: 'Конкретная привязка к задачам компании отличает подготовленного кандидата.',
  });

  return {
    title: title.trim() || 'Собственная вакансия',
    seniority,
    skills,
    checklist,
    engine: 'local-rules',
    ...((aiQuestions.length||aiSkills.length)?{aiEngine:'local-ai' as const,aiModel,aiQuestions,aiSkills,aiRecommendations}:{ aiReason }),
    assembledTrack: {
      id: `custom_${Date.now()}`,
      title: title.trim() || 'Собственная вакансия',
      subtitle: `${seniority} • ${skills.length} навыков • персональный набор вопросов`,
      accent: '#0b5d6b',
      softBg: 'rgba(11,93,107,0.10)',
      border: 'rgba(11,93,107,0.32)',
      questions: customQuestions,
    },
  };
}
