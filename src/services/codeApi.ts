import type { ProgTopic } from '../data/programmingCurriculum';

export interface HintResponse {
  nextCode: string;
  step: number;
  totalSteps: number;
  note: string;
  complete: boolean;
  engine: string;
}

export interface CodeCheckResult {
  passed: boolean;
  feedback: string;
  engine: string;
}

export async function requestIncrementalHint(
  lang: string,
  userCode: string,
  topic: ProgTopic,
  currentStep: number,
): Promise<HintResponse> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2000);
    const res = await fetch('/api/code/hint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang,
        userCode,
        solutionCode: topic.solutionCode,
        hintStep: currentStep,
        hintNotes: topic.hintNotes,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) return (await res.json()) as HintResponse;
  } catch {
    // Local step-by-step hint fallback
  }

  const solLines = topic.solutionCode.split('\n').filter((l) => l.trim().length > 0);
  const nextStep = Math.min(solLines.length, Math.max(1, currentStep + 1));
  const nextCode = solLines.slice(0, nextStep).join('\n');
  const note =
    topic.hintNotes[nextStep - 1] ?? `Добавлен шаг ${nextStep} из ${solLines.length}.`;

  return {
    nextCode,
    step: nextStep,
    totalSteps: solLines.length,
    note,
    complete: nextStep >= solLines.length,
    engine: 'local-assistant',
  };
}

export async function requestGeneratedTask(
  lang: string,
  topic: ProgTopic,
): Promise<{ prompt: string; engine: string }> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    const res = await fetch('/api/code/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang,
        topicTitle: topic.title,
        level: topic.level,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { prompt: string; engine: string };
      return data;
    }
  } catch {
    // Fallback
  }
  return { prompt: topic.taskPrompt, engine: 'local-curriculum' };
}

export async function checkCodeWithAi(
  lang: string,
  userCode: string,
  topic: ProgTopic,
): Promise<CodeCheckResult> {
  // Быстрая структурная проверка
  const patternMatch = topic.requiredPatterns.every((rx) => rx.test(userCode));
  const normUser = userCode.replace(/\s+/g, '').toLowerCase();
  const normSol = topic.solutionCode.replace(/\s+/g, '').toLowerCase();
  if (patternMatch || (normUser && normUser === normSol)) {
    return {
      passed: true,
      feedback: `Верно! ${topic.expectedSummary}`,
      engine: 'local-checker',
    };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    const res = await fetch('/api/code/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang,
        userCode,
        solutionCode: topic.solutionCode,
        expectedSummary: topic.expectedSummary,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) return (await res.json()) as CodeCheckResult;
  } catch {
    // Fallback
  }

  return {
    passed: false,
    feedback:
      'Код пока не соответствует условию задачи. Нажмите «Подсказка» — ИИ добавит следующий шаг прямо в редактор.',
    engine: 'local-checker',
  };
}
