import type {
  BackendHealth,
  DefenseExplanationSection,
  DefenseMcqQuestion,
  DefenseQuestion,
  DefenseQuizSection,
  DefenseResult,
  DefenseStrictness,
} from '../types';

function splitIntoSections(
  documentName: string,
  rawText: string,
): Array<{ id: string; title: string; sentences: string[]; rawBlock: string }> {
  // Пытаемся распознать реальные заголовки Markdown / нумерованные разделы
  const blocks = rawText
    .split(/\n(?=(?:#{1,3}\s+|\d+[.)]\s+[А-ЯЁA-Z]))|\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 25);

  const rawParagraphs =
    blocks.length >= 2
      ? blocks
      : rawText
          .split(/(?<=[.!?])\s+|\n+/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 25);

  // Группируем в 2–5 осмысленных разделов в зависимости от объёма работы
  const targetSections = Math.min(5, Math.max(2, Math.ceil(rawParagraphs.length / 2)));
  const grouped: Array<{ id: string; title: string; sentences: string[]; rawBlock: string }> = [];

  const chunkSize = Math.max(1, Math.ceil(rawParagraphs.length / targetSections));
  for (let i = 0; i < rawParagraphs.length; i += chunkSize) {
    const slice = rawParagraphs.slice(i, i + chunkSize);
    const joined = slice.join(' ');
    const sentences = joined
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.replace(/^#+\s*/, '').trim())
      .filter((s) => s.length >= 18);

    // Заголовок раздела из текста или по ключевой теме
    const firstHeading = slice[0].match(/^(?:#{1,3}\s+|\d+[.)]\s+)([^\n.]{4,54})/)?.[1]?.trim();
    let title = firstHeading ?? '';
    if (!title) {
      if (/(цел|актуаль|проблем|введен|задач|аудитор)/i.test(joined)) {
        title = 'Введение, цель и аудитория';
      } else if (/(архитектур|стек|модел|алгоритм|backend|frontend|api|данн|метод|sql|python|react)/i.test(joined)) {
        title = 'Архитектура и реализация';
      } else if (/(метрик|результат|цифр|выруч|mau|roc|auc|тест|эффектив|процент|\d+\s*(%|млн|тыс|руб))/i.test(joined)) {
        title = 'Показатели, расчёты и метрики';
      } else if (/(риск|безопас|152-фз|огранич|уязвим|проблем|сбой|недостат)/i.test(joined)) {
        title = 'Риски, ограничения и защита';
      } else if (/(вывод|итог|заключен|развит|дальнейш|перспектив)/i.test(joined)) {
        title = 'Выводы и дальнейшие шаги';
      } else {
        const snippet = (sentences[0] ?? documentName)
          .split(/\s+/)
          .slice(0, 4)
          .join(' ')
          .replace(/[,.;:]+$/, '');
        title = `Раздел ${grouped.length + 1}: ${snippet}`;
      }
    }

    // Избегаем дублирования заголовков
    if (grouped.some((g) => g.title === title)) {
      title = `${title} (часть ${grouped.length + 1})`;
    }

    grouped.push({
      id: `sec_${grouped.length + 1}`,
      title,
      sentences: sentences.slice(0, 5),
      rawBlock: joined,
    });
  }

  return grouped.slice(0, 5);
}

function buildSectionQuiz(
  sec: { id: string; title: string; sentences: string[]; rawBlock: string },
  mode: DefenseStrictness,
  customPrompt?: string,
): DefenseMcqQuestion[] {
  const modeTone =
    mode === 'commission'
      ? 'Вопрос комиссии'
      : mode === 'custom' && customPrompt?.trim()
        ? `Фокус (${customPrompt.trim().slice(0, 32)})`
        : 'Проверка понимания';

  const questions: DefenseMcqQuestion[] = [];
  const mainFact = sec.sentences[0] ?? sec.rawBlock.slice(0, 140);
  const shortFact = mainFact.length > 110 ? `${mainFact.slice(0, 108).trim()}…` : mainFact;
  const nums = Array.from(
    new Set(sec.rawBlock.match(/\d+[,.]?\d*\s*(?:%|млн|тыс|руб|сек|мс|МБ|ГБ|лет|года)?/gi) ?? []),
  ).slice(0, 3);

  // Вопрос 1: суть раздела (поддерживает все режимы)
  questions.push({
    id: `${sec.id}_q1`,
    sectionId: sec.id,
    sectionTitle: sec.title,
    question: `${modeTone}: какое утверждение точно соответствует разделу «${sec.title}»?`,
    options: [
      shortFact,
      'Данный раздел полностью исключён из работы и не влияет на конечный результат.',
      'В разделе утверждается отказ от проверки результатов и входных данных.',
      'Упомянутый подход противоречит основной цели проекта и не применяется.',
    ],
    correctIndex: 0,
    explanation: `В исходном тексте раздела «${sec.title}» прямо зафиксирован тезис: «${mainFact}».`,
  });

  // Вопрос 2: если есть числа/метрики — проверяем именно их!
  if (nums.length > 0) {
    const rightVal = nums[0];
    questions.push({
      id: `${sec.id}_q2`,
      sectionId: sec.id,
      sectionTitle: sec.title,
      question: `Какой ключевой показатель или числовое ограничение фигурирует в разделе «${sec.title}»?`,
      options: [
        'Показатель не измерялся и задан случайно',
        rightVal,
        '0.001 (погрешность по умолчанию)',
        'Неограниченное значение без лимитов',
      ],
      correctIndex: 1,
      explanation: `В тексте раздела указан конкретный ориентир «${rightVal}». На защите будьте готовы пояснить источник этой цифры и допущения.`,
    });
  } else {
    questions.push({
      id: `${sec.id}_q2`,
      sectionId: sec.id,
      sectionTitle: sec.title,
      question:
        mode === 'commission'
          ? `Комиссия спрашивает: как лучше всего аргументировать решение из раздела «${sec.title}»?`
          : `Какой ответ наиболее убедительно раскрывает раздел «${sec.title}»?`,
      options: [
        'Сказать, что решение скопировано без проверки и сравнения',
        'Показать связь с задачей, назвать 1–2 альтернативы и измеримый критерий качества',
        'Ответить, что этот раздел не относится к защите',
        'Повторить название работы без объяснения механики',
      ],
      correctIndex: 1,
      explanation:
        'Сильный ответ на защите опирается на конкретный выбор, сравнение с альтернативами и проверяемую метрику успеха.',
    });
  }

  // В режиме «Комиссия» добавляем 3-й вопрос на критическое мышление, если раздел насыщенный
  if ((mode === 'commission' || sec.sentences.length >= 2) && sec.rawBlock.length >= 120) {
    const extraTopic = (sec.sentences[1] ?? sec.sentences[0] ?? '').slice(0, 88).trim();
    questions.push({
      id: `${sec.id}_q3`,
      sectionId: sec.id,
      sectionTitle: sec.title,
      question: `Какое ограничение или практический шаг важно упомянуть дополнительно к тезису «${extraTopic}…»?`,
      options: [
        'Валидацию краевых случаев, мониторинг и план снижения рисков при росте нагрузки',
        'Полное отключение логирования и проверок ради скорости',
        'Перенос всей ответственности на пользователя системы',
        'Отказ от воспроизводимости и документации',
      ],
      correctIndex: 0,
      explanation:
        'На защите ценятся честное понимание ограничений решения и конкретный план их контроля.',
    });
  }

  return questions;
}

function localAnalyzeDefense(
  documentName: string,
  rawText: string,
  mode: DefenseStrictness,
  customPrompt?: string,
): DefenseResult {
  const sections = splitIntoSections(documentName, rawText);

  const explanationSections: DefenseExplanationSection[] = sections.map((sec) => {
    const summary =
      sec.sentences.length >= 2
        ? `${sec.sentences[0]} ${sec.sentences[1]}`
        : sec.sentences[0] ?? sec.rawBlock.slice(0, 260);
    return {
      id: sec.id,
      title: sec.title,
      summary: `В этом разделе работы «${documentName}» выполнено следующее: ${summary}`,
      keyPoints: sec.sentences.slice(0, 3),
    };
  });

  const quizSections: DefenseQuizSection[] = sections.map((sec) => ({
    sectionId: sec.id,
    sectionTitle: sec.title,
    questions: buildSectionQuiz(sec, mode, customPrompt),
  }));

  const flatQuestions: DefenseQuestion[] = quizSections.flatMap((qs) =>
    qs.questions.map((q) => ({
      id: q.id,
      question: q.question,
      referenceAnswer: q.explanation,
      sourceLocation: qs.sectionTitle,
      category:
        mode === 'commission' ? 'Комиссия' : mode === 'custom' ? 'Свой вариант' : 'Стандарт',
      documentName,
    })),
  );

  return {
    engine: 'local-nlp',
    model: 'Локальный структурный анализатор (подключите backend с transformers для LLM-генерации)',
    mode,
    customPrompt,
    explanationSections,
    quizSections,
    questions: flatQuestions,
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
  mode: DefenseStrictness,
  customPrompt?: string,
): Promise<DefenseResult> {
  const legacyStrictness = mode === 'commission' ? 'diploma' : mode === 'standard' ? 'calm' : 'strict';
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const res = await fetch('/api/defense/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentName,
        text,
        strictness: legacyStrictness,
        maxQuestions: mode === 'commission' ? 8 : 6,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const apiData = (await res.json()) as {
        engine: 'transformers' | 'local-nlp';
        model: string;
        questions?: DefenseQuestion[];
      };
      // Строим структурированные разделы «Объяснение» + MCQ «Защита», обогащая ответом backend
      const enriched = localAnalyzeDefense(documentName, text, mode, customPrompt);
      return {
        ...enriched,
        engine: apiData.engine,
        model: apiData.model,
        questions:
          apiData.questions && apiData.questions.length > 0
            ? apiData.questions.map((q) => ({ ...q, documentName }))
            : enriched.questions,
      };
    }
  } catch {
    // Плавный переход на локальный структурный анализатор
  }

  await new Promise((r) => window.setTimeout(r, 850));
  return localAnalyzeDefense(documentName, text, mode, customPrompt);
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
