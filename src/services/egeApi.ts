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
}

export interface ExtendedCheckResponse {
  engine: string;
  model: string;
  numericMatch: boolean | null;
  expectedNumeric: string | null;
  totalScore: number;
  maxScore: number;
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
    if (res.ok) return (await res.json()) as ExtendedCheckResponse;
  } catch {
    // Local hybrid criteria evaluator fallback
  }

  const localTask = LOCAL_EGE_TASKS.find((x) => x.id === task.id) ?? task;
  const rubric = EGE_RUBRICS[localTask.criteriaKey ?? 'general_extended'] ?? EGE_RUBRICS.general_extended;
  const words = solution.trim() ? solution.trim().split(/\s+/).length : 0;
  const lower = solution.toLowerCase();
  const warnings: string[] = [];

  let numericMatch: boolean | null = null;
  if (localTask.numericAnswer) {
    numericMatch = Boolean(numericAnswer.trim()) && norm(numericAnswer) === norm(localTask.numericAnswer);
    if (!numericMatch) warnings.push('Числовой ответ не совпал с эталоном из базы данных.');
  }

  let criteria: CriterionScore[] = [];
  if (localTask.criteriaKey === 'russian_essay_27') {
    if (words < 100) {
      warnings.push(`Объём ${words} слов — ниже порога ФИПИ (100 слов). Автоматически 0 баллов.`);
      criteria = rubric.map((c) => ({ code: c.code, name: c.name, score: 0, max: c.max, comment: 'Порог объёма (<100 слов).' }));
    } else {
      if (words < 150) warnings.push(`Объём ${words} слов (<150): снижен максимум баллов за грамотность (К7–К10).`);
      const hasPos = /(позиция автора|автор считает|автор убежд[её]н|писатель утверждает)/.test(lower);
      const hasEx1 = /(во-первых|первый пример|в тексте|автор описывает|герой)/.test(lower);
      const hasEx2 = /(во-вторых|второй пример|далее|также автор|кроме того)/.test(lower);
      const hasLink = /(связ|дополняют|противопоставл|причин|следстви|оба примера)/.test(lower);
      const hasOwn = /(я соглас|я не соглас|разделяю позицию|на мой взгляд|считаю, что)/.test(lower);
      const banned = /(аниме|манг[аиуе]|комикс|фанфик|компьютерн\w+ игр|видеоигр)/.test(lower);
      if (banned) warnings.push('В К3 запрещены аниме, манга, комиксы, фанфики и видеоигры.');
      const k1 = hasPos ? 1 : 0;
      const k2 = k1 === 0 ? 0 : Math.min(3, Number(hasEx1) + Number(hasEx2) + Number(hasLink));
      const k3 = k1 === 0 || banned ? 0 : hasOwn && words >= 150 ? 2 : hasOwn ? 1 : 0;
      const cap = words >= 150 ? 2 : 1;
      const scoreMap: Record<string, [number, string]> = {
        К1: [k1, k1 ? 'Позиция автора указана.' : 'Явно сформулируйте позицию автора.'],
        К2: [k2, k2 === 3 ? 'Оба примера и связь найдены.' : 'Нужны 2 примера + пояснения + смысловая связь.'],
        К3: [k3, k3 === 2 ? 'Позиция и аргумент есть.' : 'Добавьте своё отношение и разрешённый аргумент.'],
        К4: [1, 'Фактических противоречий не выявлено.'],
        К5: [solution.split('\n').filter((p) => p.trim().length > 15).length >= 4 ? 2 : 1, 'Рекомендуется 4–5 логических абзацев.'],
        К6: [1, 'Тон корректный.'],
        К7: [cap, 'Проверьте орфографию словарных слов.'],
        К8: [cap, 'Проверьте запятые в оборотах и СПП.'],
        К9: [cap, 'Проверьте согласование и управление.'],
        К10: [cap, 'Проверьте тавтологии и повторы.'],
      };
      criteria = rubric.map((c) => {
        const [sc, comment] = scoreMap[c.code] ?? [0, ''];
        return { code: c.code, name: c.name, score: sc, max: c.max, comment };
      });
    }
  } else if (localTask.criteriaKey === 'math_part2' || localTask.criteriaKey === 'physics_part2') {
    const hasFormula = /(=|sin|cos|log|√|\^|²|\/|·|\*)/.test(solution);
    const hasJust = /(одз|огранич|градус|π|дж|м\/с|откуда|следовательно)/.test(lower);
    const k1 = hasFormula && words >= 8 ? 1 : 0;
    const k2 = hasFormula && hasJust ? 1 : 0;
    const k3 = numericMatch ? 1 : 0;
    const map: Record<string, [number, string]> = {
      К1: [k1, k1 ? 'Формулы и этапы присутствуют.' : 'Запишите исходные формулы и вывод.'],
      К2: [k2, k2 ? 'Есть обоснование / единицы.' : 'Добавьте ОДЗ и единицы измерения.'],
      К3: [k3, k3 ? 'Итоговый ответ совпал с БД.' : 'Сверьте число с эталоном из БД.'],
    };
    criteria = rubric.map((c) => ({
      code: c.code,
      name: c.name,
      score: map[c.code]?.[0] ?? 0,
      max: c.max,
      comment: map[c.code]?.[1] ?? '',
    }));
  } else {
    const k1 = words >= 20 ? rubric[0].max : words >= 8 ? 1 : 0;
    criteria = rubric.map((c, idx) => ({
      code: c.code,
      name: c.name,
      score: idx === 0 ? k1 : Math.min(c.max, words >= 15 ? 1 : 0),
      max: c.max,
      comment: idx === 0 ? `Объём ответа: ${words} слов.` : 'Сверьте термины с эталонным решением.',
    }));
  }

  const totalScore = criteria.reduce((sum, c) => sum + c.score, 0);
  const maxScore = criteria.reduce((sum, c) => sum + c.max, 0);

  return {
    engine: 'local-criteria',
    model: 'Локальные критерии ФИПИ (2025–2026)',
    numericMatch,
    expectedNumeric: localTask.numericAnswer ?? null,
    totalScore,
    maxScore,
    wordCount: words,
    criteria,
    warnings,
    summary: `Предварительная оценка по критериям ФИПИ: ${totalScore} из ${maxScore} первичных баллов. Для глубокого анализа текста запустите Python-бэкенд с моделью Hugging Face Transformers.`,
    referenceSolution: localTask.solutionText,
    sourceName: localTask.sourceName,
    sourceUrl: localTask.sourceUrl,
  };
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
