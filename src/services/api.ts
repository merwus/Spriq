import type {
  BackendHealth,
  DefenseQuestion,
  DefenseResult,
  DefenseStrictness,
  PhilosophyAnalysis,
} from '../types';

function localExtractDefenseQuestions(
  documentName: string,
  rawText: string,
  strictness: DefenseStrictness,
  maxQuestions = 5,
): DefenseResult {
  const sentences = rawText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 35 && s.length <= 320);

  const prefixMap: Record<DefenseStrictness, string> = {
    calm: 'Поясните подробнее',
    strict: 'Обоснуйте критически',
    diploma: 'Вопрос комиссии ГЭК',
  };
  const prefix = prefixMap[strictness];

  const candidates: DefenseQuestion[] = [];

  const tech = sentences.find((s) =>
    /(архитектур|модел|алгоритм|api|сервер|данн|метод|react|python|sql|backend|frontend|безопасн)/i.test(
      s,
    ),
  );
  if (tech) {
    candidates.push({
      id: `loc_tech`,
      question: `${prefix}: почему в работе «${documentName}» выбран описанный подход и какие альтернативы вы сравнивали?`,
      referenceAnswer: `Опорный тезис: «${tech}». В ответе сравните выбранное решение с 1–2 альтернативами по сложности реализации, стоимости поддержки и масштабируемости.`,
      sourceLocation: `Ключевой тезис • ${documentName}`,
      category: 'Архитектура',
      documentName,
    });
  }

  const numeric = sentences.find((s) => /\d+[,.]?\d*\s*(%|млн|тыс|руб|сек|мс|мб|гб|раз)?/i.test(s));
  if (numeric) {
    const nums = Array.from(
      new Set(numeric.match(/\d+[,.]?\d*\s*(?:%|млн|тыс|руб|сек|мс|МБ|ГБ|раз)?/gi) ?? []),
    )
      .slice(0, 4)
      .join(', ');
    candidates.push({
      id: `loc_num`,
      question: `${prefix}: каким образом подтверждены указанные показатели (${nums}) и как они изменятся при росте нагрузки?`,
      referenceAnswer: `Фрагмент текста: «${numeric}». Объясните источник исходных цифр, допущения расчёта и базовую проверку чувствительности.`,
      sourceLocation: 'Числовой блок документа',
      category: 'Метрики и расчёты',
      documentName,
    });
  }

  const risk = sentences.find((s) =>
    /(риск|ошибк|огранич|уязвим|сбой|утечк|проблем|недостат|152-фз|38-фз)/i.test(s),
  );
  if (risk) {
    candidates.push({
      id: `loc_risk`,
      question: `${prefix}: какие слабые места и риски есть у решения и как вы проверяете их на практике?`,
      referenceAnswer: `По материалу: «${risk}». Дополните ответ конкретным планом снижения риска: валидация входных данных, резервирование и мониторинг.`,
      sourceLocation: 'Раздел ограничений и рисков',
      category: 'Риски и надёжность',
      documentName,
    });
  }

  sentences.forEach((s, idx) => {
    if (candidates.length >= maxQuestions) return;
    if (candidates.some((c) => c.referenceAnswer.includes(s))) return;
    const topic = s.split(/\s+/).slice(0, 6).join(' ').replace(/[,.;:]+$/, '');
    candidates.push({
      id: `loc_s_${idx}`,
      question: `${prefix}: раскройте тезис «${topic}…» и объясните, чем он подтверждён в вашей работе.`,
      referenceAnswer: `Цитата: «${s}». Покажите связь этого пункта с целью проекта и приведите проверяемый пример или результат.`,
      sourceLocation: `Абзац #${idx + 1} • ${documentName}`,
      category: 'Аргументация',
      documentName,
    });
  });

  if (candidates.length < 3) {
    candidates.push({
      id: 'loc_concl',
      question: `${prefix}: сформулируйте главный измеримый результат работы «${documentName}» и 2 шага дальнейшего развития.`,
      referenceAnswer:
        'Коротко назовите: что именно создано, какую проблему это решает, как проверен результат и что станет следующим этапом.',
      sourceLocation: `Итоги • ${documentName}`,
      category: 'Выводы',
      documentName,
    });
  }

  return {
    engine: 'local-nlp',
    model: 'Локальный NLP-анализатор (подключите backend с transformers для LLM-генерации)',
    questions: candidates.slice(0, maxQuestions),
  };
}

function localAnalyzePhilosophy(prompt: string, reflection: string): PhilosophyAnalysis {
  const lower = reflection.toLowerCase();
  const toxic = ['ненавижу', 'убить', 'дурак', 'идиот', 'тупой', 'мерзость'];
  if (toxic.some((w) => lower.includes(w))) {
    return {
      engine: 'local-nlp',
      model: 'Локальный NLP-фильтр',
      safe: false,
      school: 'Требуется редакция',
      thinkers: '',
      depthScore: 0,
      comment:
        'В заметке найдены резкие или деструктивные формулировки. Попробуйте переписать мысль через спокойный аргумент.',
    };
  }

  const schools = [
    {
      name: 'Стоицизм',
      thinkers: 'Марк Аврелий, Сенека, Эпиктет',
      keys: ['контрол', 'приня', 'спокой', 'выбор', 'воля', 'долг', 'разум', 'внутрен'],
      note: 'Вы чётко разделяете то, что зависит от вас, и внешние обстоятельства.',
    },
    {
      name: 'Экзистенциализм',
      thinkers: 'Ж.-П. Сартр, А. Камю, В. Франкл',
      keys: ['смысл', 'свобод', 'ответствен', 'жизн', 'одиноч', 'тревог', 'судьб'],
      note: 'В центре мысли — личная ответственность и поиск собственного смысла.',
    },
    {
      name: 'Утилитаризм',
      thinkers: 'И. Бентам, Дж. С. Милль, П. Сингер',
      keys: ['польз', 'благо', 'обществ', 'последств', 'большин', 'результат', 'вред'],
      note: 'Оценка решений строится через последствия и общее благо.',
    },
    {
      name: 'Деонтология',
      thinkers: 'Иммануил Кант',
      keys: ['правил', 'закон', 'принцип', 'уваж', 'честн', 'морал', 'справедлив'],
      note: 'Вы опираетесь на устойчивые этические принципы и ценность человека.',
    },
    {
      name: 'Рационализм',
      thinkers: 'Р. Декарт, К. Поппер',
      keys: ['факт', 'провер', 'опыт', 'гипотез', 'логик', 'знани', 'доказат', 'сомнен'],
      note: 'Рассуждение опирается на проверку гипотез, логику и опыт.',
    },
  ];

  const ranked = schools
    .map((s) => ({ s, score: s.keys.filter((k) => lower.includes(k)).length }))
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  const words = reflection.split(/\s+/).filter(Boolean).length;
  const depthScore = Math.min(100, Math.max(40, 32 + words * 2 + best.score * 8));

  return {
    engine: 'local-nlp',
    model: 'Локальный NLP-анализатор',
    safe: true,
    school: best.s.name,
    thinkers: best.s.thinkers,
    depthScore,
    comment: `По вопросу «${prompt.slice(0, 56)}…» ваша позиция ближе всего к направлению «${best.s.name}» (${best.s.thinkers}). ${best.s.note} Попробуйте добавить один сильный контраргумент к своей точке зрения.`,
  };
}

export async function fetchBackendHealth(): Promise<BackendHealth | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1600);
    const res = await fetch('/api/health', { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as BackendHealth;
  } catch {
    return null;
  }
}

export async function uploadDefenseDocument(
  file: File,
): Promise<{ documentName: string; text: string; charCount: number }> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (['txt', 'md', 'py', 'ts', 'tsx', 'js', 'jsx', 'sql', 'json', 'csv'].includes(ext)) {
    const text = await file.text();
    return { documentName: file.name, text, charCount: text.length };
  }

  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/defense/upload', { method: 'POST', body: form });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail ?? 'Для чтения PDF/DOCX запустите Python backend (backend/main.py).');
  }
  return (await res.json()) as { documentName: string; text: string; charCount: number };
}

export async function generateDefenseQuestions(
  documentName: string,
  text: string,
  strictness: DefenseStrictness,
  maxQuestions = 5,
): Promise<DefenseResult> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const res = await fetch('/api/defense/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentName, text, strictness, maxQuestions }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as DefenseResult;
      return {
        ...data,
        questions: data.questions.map((q) => ({ ...q, documentName })),
      };
    }
  } catch {
    // Плавный переход на локальный NLP-анализатор
  }

  await new Promise((r) => window.setTimeout(r, 1100));
  return localExtractDefenseQuestions(documentName, text, strictness, maxQuestions);
}

export async function analyzePhilosophyReflection(
  prompt: string,
  reflection: string,
): Promise<PhilosophyAnalysis> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch('/api/philosophy/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, reflection }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      return (await res.json()) as PhilosophyAnalysis;
    }
  } catch {
    // Фоллбэк на локальный анализатор
  }

  await new Promise((r) => window.setTimeout(r, 600));
  return localAnalyzePhilosophy(prompt, reflection);
}

export async function submitFeedback(module: string, itemId: string, message: string): Promise<void> {
  try {
    await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ module, itemId, message }),
    });
  } catch {
    // Сохранение опционально при отключённом backend
  }
}
