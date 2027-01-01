import {throwIfAiRefusal,isAiRefusalError} from './aiRefusal.ts';
import {
  EGE_RUBRICS,
  LOCAL_EGE_TASKS,
  type EgeFullTask,
  type EgeSubjectId,
} from '../data/egeCatalog';

export interface ShortCheckResponse {
  correct: boolean;
  expectedAnswer: string;
  points: number;
  maxPoints: number;
  explanation: string;
  sourceName: string;
  sourceUrl: string;
}

export interface CriterionScore {
  code: string;
  name: string;
  score: number;
  max: number;
  comment: string;
  assessment: 'manual' | 'rule' | 'exact';
}

export interface ExtendedCheckResponse {
  engine: string;
  model: string;
  numericMatch: boolean | null;
  expectedNumeric: string | null;
  totalScore: number;
  maxScore: number;
  assessedMaxScore: number;
  requiresReview: boolean;
  estimated: boolean;
  wordCount: number;
  criteria: CriterionScore[];
  warnings: string[];
  summary: string;
  referenceSolution: string;
  sourceName: string;
  sourceUrl: string;
}

export interface SyncReport {
  source: string;
  url: string;
  status: string;
  added: number;
  message: string;
  variantsFound?: string[];
}

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/ё/g, 'е').replace(',', '.').replace(/\s+/g, '');
}

export async function fetchEgeTasks(
  subject: EgeSubjectId,
  taskNumber?: number | null,
): Promise<EgeFullTask[]> {
  try {
    const params = new URLSearchParams({ subject });
    if (taskNumber) params.set('number', String(taskNumber));
    const controller = new AbortController();
    const t = window.setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`/api/ege/tasks?${params.toString()}`, { signal: controller.signal });
    window.clearTimeout(t);
    if (res.ok) {
      const data = (await res.json()) as { tasks: EgeFullTask[] };
      if (data.tasks.length > 0) return data.tasks;
    }
  } catch {
    // Fallback to local catalog DB
  }

  return LOCAL_EGE_TASKS.filter(
    (t) => t.subject === subject && (!taskNumber || t.taskNumber === taskNumber),
  );
}

export async function checkShortAnswer(
  task: EgeFullTask,
  answer: string,
): Promise<ShortCheckResponse> {
  try {
    const controller = new AbortController();
    const t = window.setTimeout(() => controller.abort(), 2000);
    const res = await fetch('/api/ege/check-short', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId: task.id, answer }),
      signal: controller.signal,
    });
    window.clearTimeout(t);
    if (res.ok) return (await res.json()) as ShortCheckResponse;
  } catch {
    // Local DB fallback
  }

  const expected = task.correctAnswer ?? LOCAL_EGE_TASKS.find((x) => x.id === task.id)?.correctAnswer ?? '';
  const correct = Boolean(expected) && norm(answer) === norm(expected);
  return {
    correct,
    expectedAnswer: expected,
    points: correct ? task.maxPoints : 0,
    maxPoints: task.maxPoints,
    explanation: task.solutionText,
    sourceName: task.sourceName,
    sourceUrl: task.sourceUrl,
  };
}

export async function checkExtendedAnswer(
  task: EgeFullTask,
  solution: string,
  numericAnswer: string,
): Promise<ExtendedCheckResponse> {
  try {
    const controller = new AbortController();
    const t = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch('/api/ege/check-extended', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId: task.id, solution, numericAnswer: numericAnswer || null }),
      signal: controller.signal,
    });
    window.clearTimeout(t);
    await throwIfAiRefusal(res);
    if (res.ok) {
      const response = await res.json() as ExtendedCheckResponse;
      if (typeof response.assessedMaxScore === 'number' && response.estimated === true &&
          Array.isArray(response.criteria) && response.criteria.every(c => ['manual','rule','exact'].includes(c.assessment))) return response;
    }
  } catch(error) {
    if(isAiRefusalError(error))throw error;
    // Local hybrid criteria evaluator fallback
  }

  return evaluateExtendedOffline(task, solution, numericAnswer);
}

/** Only an exact answer key or a verifiable rule receives confirmed credit.
 * Manual criteria use 0 as a placeholder, not a judgment of the learner. */
export function evaluateExtendedOffline(task:EgeFullTask,solution:string,numericAnswer:string):ExtendedCheckResponse {
  const localTask=LOCAL_EGE_TASKS.find(x=>x.id===task.id)??task;
  const rubric=EGE_RUBRICS[localTask.criteriaKey??'general_extended']??EGE_RUBRICS.general_extended;
  const text=solution.trim(),lower=text.toLocaleLowerCase('ru');
  const words=(text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)??[]).length;
  const warnings=['Тренировочная проверка структуры. Содержательные критерии, факты, вычисления и грамотность без эксперта не подтверждаются; это не итоговая оценка ЕГЭ.'];
  const expected=localTask.numericAnswer?.trim();
  const numericMatch=expected?Boolean(numericAnswer.trim())&&norm(numericAnswer)===norm(expected):null;
  if(numericMatch===false) warnings.push('Итоговый ответ не совпал с эталоном в базе.');
  const criteria:CriterionScore[]=rubric.map(c=>({code:c.code,name:c.name,score:0,max:c.max,comment:c.desc||'Требуется ручная проверка.',assessment:'manual'}));
  const set=(code:string,comment:string,assessment:CriterionScore['assessment']='manual',score=0)=>{
    const item=criteria.find(c=>c.code===code);if(item){item.comment=comment;item.assessment=assessment;item.score=Math.min(item.max,Math.max(0,score));}
  };
  if(localTask.criteriaKey==='russian_essay_27'){
    if(words<100){warnings.push(`Объём: ${words} слов; ниже минимального порога 100 слов в тренировочной рубрике.`);for(const item of criteria)set(item.code,'Порог объёма тренировочной рубрики.','rule');}
    else{
      if(words<150)warnings.push(`Объём: ${words} слов; рекомендуется не менее 150.`);
      set('К1',/(позиция автора|автор считает|автор убежд[её]н|писатель утверждает)/.test(lower)?'Есть маркер позиции автора; соответствие исходному тексту проверяет эксперт.':'Не найден явный маркер позиции автора; проверьте формулировку.');
      set('К2','Проверьте два примера, пояснения и смысловую связь по исходному тексту.');
      set('К3','Проверьте собственную позицию и фактическую силу аргумента.');
    }
  }else if(localTask.criteriaKey==='math_part2'||localTask.criteriaKey==='physics_part2'){
    set('К1',`Маркеры формул: ${/[=√^²/·*]|sin|cos|log/.test(text)?'есть':'не найдены'}; корректность вывода требует проверки.`);
    set('К2','Промежуточные преобразования, условия и единицы измерения требуют ручной проверки.');
    set('К3',numericMatch===true?'Итог совпал с эталоном.':numericMatch===false?'Итог не совпал с эталоном.':'Эталон итогового ответа не задан.',numericMatch===null?'manual':'exact',numericMatch===true?1:0);
  }else if(localTask.criteriaKey==='english_essay_38'){
    if(words<180||words>275)warnings.push(`Объём: ${words} слов; диапазон тренировочной рубрики 180–275.`);
    set('К1','Проверьте все пункты плана и точность фактов.');
    set('К2','Логичность, средства связи и грамотность требуют ручной проверки.');
  }else if(localTask.criteriaKey==='social_plan_24'){
    set('24.1',`Структура: ${(text.match(/^\s*\d+[.)]\s+\S.+$/gm)??[]).length} пунктов. Полноту именно по теме проверяет преподаватель.`);
    set('24.2','Фактические термины должен проверить эксперт.');
  }else{
    set('К1',`Объём ответа: ${words} слов. Сверьте ключевые элементы с эталоном.`);
    set('К2','Логика и фактическая точность требуют ручной проверки.');
  }
  const totalScore=criteria.reduce((sum,c)=>sum+c.score,0),maxScore=criteria.reduce((sum,c)=>sum+c.max,0);
  const assessedMaxScore=criteria.reduce((sum,c)=>sum+(c.assessment==='manual'?0:c.max),0);
  const manualCount=criteria.filter(c=>c.assessment==='manual').length;
  return {engine:'local-criteria',model:'Локальная сверка ответа и структурная рубрика',numericMatch,expectedNumeric:localTask.numericAnswer??null,totalScore,maxScore,assessedMaxScore,requiresReview:manualCount>0,estimated:true,wordCount:words,criteria,warnings,
    summary:`Автоматически подтверждено ${totalScore} из ${assessedMaxScore} проверяемых баллов; полная рубрика — ${maxScore}. Критериев для ручной проверки: ${manualCount}. Ноль в непроверенном критерии не означает ошибку и не является экзаменационной оценкой.`,referenceSolution:localTask.solutionText,sourceName:localTask.sourceName,sourceUrl:localTask.sourceUrl};
}

export async function syncEgeSources(subject: EgeSubjectId): Promise<{
  ok: boolean;
  totalAdded: number;
  reports: SyncReport[];
}> {
  try {
    const res = await fetch('/api/ege/sync', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject }),
    });
    if (res.ok) return (await res.json()) as { ok: boolean; totalAdded: number; reports: SyncReport[] };
  } catch {
    // Offline mode
  }

  return {
    ok: false,
    totalAdded: 0,
    reports: [
      {
        source: 'Локальная база Spriq',
        url: 'https://fipi.ru/',
        status: 'offline',
        added: 0,
        message: 'Для онлайн-подгрузки свежих вариантов (kompege.ru / РЕШУ ЕГЭ) запустите Python backend.',
      },
    ],
  };
}
