import {throwIfAiRefusal,isAiRefusalError} from './aiRefusal.ts';
import type {
  BackendHealth,
  DefenseExplanationSection,
  DefenseMcqQuestion,
  DefenseQuestion,
  DefenseQuizSection,
  DefenseResult,
  DefenseStrictness,
} from '../types';
import { asRecord, studyText, verifiedStudyEvidence } from './studyEvidence.ts';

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

function shuffleOptions(
  correct: string,
  distractors: string[],
): { options: string[]; correctIndex: number } {
  const uniqueDistractors = Array.from(
    new Set(distractors.map((d) => d.trim()).filter((d) => d.length > 0 && d !== correct.trim())),
  ).slice(0, 3);
  const pool = [correct, ...uniqueDistractors];
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return { options: pool, correctIndex: pool.indexOf(correct) };
}

function perturbNumericToken(token: string): string[] {
  const m = token.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!m) return ['В два раза меньше', 'В полтора раза больше', 'Без ограничений'];
  const num = Number(m[1].replace(',', '.'));
  const unit = m[2] ? ` ${m[2].trim()}` : '';
  const fmt = (v: number) =>
    Number.isInteger(num) ? `${Math.max(1, Math.round(v))}${unit}` : `${v.toFixed(2)}${unit}`;
  return [
    fmt(num * 0.5),
    fmt(num * 1.5),
    fmt(num < 1 ? Math.min(0.99, num + 0.12) : num * 2),
  ];
}

function buildSectionQuiz(
  sec: { id: string; title: string; sentences: string[]; rawBlock: string },
  allSections: Array<{ id: string; title: string; sentences: string[]; rawBlock: string }>,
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
  const shortFact = mainFact.length > 118 ? `${mainFact.slice(0, 115).trim()}…` : mainFact;
  const nums = Array.from(
    new Set(sec.rawBlock.match(/\d+[,.]?\d*\s*(?:%|млн|тыс|руб|сек|мс|МБ|ГБ|лет|года)?/gi) ?? []),
  ).slice(0, 3);

  // Реалистичные дистракторы из ДРУГИХ разделов того же отчёта!
  const otherFacts = allSections
    .filter((o) => o.id !== sec.id)
    .flatMap((o) => o.sentences)
    .map((s) => (s.length > 118 ? `${s.slice(0, 115).trim()}…` : s))
    .filter((s) => s !== shortFact && s.length > 24);

  const fallbackDistractors = [
    `В разделе «${sec.title}» описан отложенный эксперимент, перенесённый на следующую версию без оценки метрик.`,
    `Основная реализация вынесена во внешний сторонний сервис без локальной проверки и контроля ошибок.`,
    `Выводы раздела «${sec.title}» основаны исключительно на качественном осмотре без числовой проверки.`,
  ];

  const q1Set = shuffleOptions(shortFact, [...otherFacts.slice(0, 2), ...fallbackDistractors]);
  questions.push({
    id: `${sec.id}_q1`,
    sectionId: sec.id,
    sectionTitle: sec.title,
    question: `${modeTone}: какое положение относится именно к разделу «${sec.title}»?`,
    options: q1Set.options,
    correctIndex: q1Set.correctIndex,
    explanation: `В исходном тексте раздела «${sec.title}» зафиксировано: «${mainFact}».`,
  });

  // Вопрос 2: правдоподобные числовые возмущения либо защита архитектурного выбора
  if (nums.length > 0) {
    const rightVal = nums[0];
    const q2Set = shuffleOptions(rightVal, perturbNumericToken(rightVal));
    questions.push({
      id: `${sec.id}_q2`,
      sectionId: sec.id,
      sectionTitle: sec.title,
      question: `Какой точный показатель или ограничение указаны в разделе «${sec.title}»?`,
      options: q2Set.options,
      correctIndex: q2Set.correctIndex,
      explanation: `В тексте раздела указан ориентир «${rightVal}». На защите будьте готовы пояснить, как получена эта цифра и как она изменится при росте нагрузки.`,
    });
  } else {
    const q2Set = shuffleOptions(
      'Связать выбор с целью проекта, сравнить с 1–2 альтернативами и назвать проверяемую метрику качества.',
      [
        'Сослаться на популярность технологии в рейтингах без разбора ограничений и стоимости поддержки.',
        'Ограничиться пересказом оглавления документа и избегать сравнения с альтернативами.',
        'Утверждать, что выбранный подход не имеет недостатков и работает при любой нагрузке.',
      ],
    );
    questions.push({
      id: `${sec.id}_q2`,
      sectionId: sec.id,
      sectionTitle: sec.title,
      question:
        mode === 'commission'
          ? `Комиссия спрашивает: как убедительнее всего обосновать решения раздела «${sec.title}»?`
          : `Какой ответ наиболее точно раскрывает суть раздела «${sec.title}»?`,
      options: q2Set.options,
      correctIndex: q2Set.correctIndex,
      explanation:
        'Сильный ответ на защите опирается на конкретные компромиссы, сравнение альтернатив и проверяемый критерий качества.',
    });
  }

  // Вопрос 3: критический разбор ограничений для насыщенных разделов или режима «Комиссия»
  if ((mode === 'commission' || sec.sentences.length >= 2) && sec.rawBlock.length >= 120) {
    const extraTopic = (sec.sentences[1] ?? sec.sentences[0] ?? '').slice(0, 88).trim();
    const q3Set = shuffleOptions(
      'Валидация краевых случаев, мониторинг метрик и чёткий план снижения рисков при росте нагрузки.',
      [
        'Снижение требований к проверке входных данных ради ускорения первичного прототипа.',
        'Хранение промежуточных результатов и файлов только вручную без автоматических проверок.',
        'Упрощение архитектуры путём отказа от ограничений прав доступа и логирования ошибок.',
      ],
    );
    questions.push({
      id: `${sec.id}_q3`,
      sectionId: sec.id,
      sectionTitle: sec.title,
      question: `Какой шаг лучше всего закрывает уязвимости тезиса «${extraTopic}…»?`,
      options: q3Set.options,
      correctIndex: q3Set.correctIndex,
      explanation:
        'На защите комиссия оценивает зрелость оценки рисков: контроль краевых условий, наблюдаемость и воспроизводимость.',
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
    questions: buildSectionQuiz(sec, sections, mode, customPrompt),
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
    model: 'Локальный структурный анализатор по правилам',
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

interface DefenseDocumentUpload {
  documentName: string;
  text: string;
  charCount: number;
  truncated?: boolean;
  warnings?: string[];
}

function decodeDefenseText(bytes: Uint8Array): string {
  const [a,b,c,d] = bytes;
  if ((a === 0xff && b === 0xfe && c === 0 && d === 0) || (a === 0 && b === 0 && c === 0xfe && d === 0xff)) {
    throw new Error('Сохраните текстовый файл в UTF-8 или UTF-16.');
  }
  const encoding = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8';
  let text: string;
  try {
    text = new TextDecoder(encoding, {fatal: true}).decode(bytes);
  } catch {
    if (encoding !== 'utf-8') throw new Error('Файл содержит повреждённый текст UTF-16. Пересохраните его в UTF-8.');
    text = new TextDecoder('windows-1251').decode(bytes);
  }
  if (text.includes('\0')) throw new Error('Не удалось прочитать текст. Сохраните файл в UTF-8 или UTF-16 с BOM.');
  return text;
}

export async function uploadDefenseDocument(file: File,signal?:AbortSignal): Promise<DefenseDocumentUpload> {
  signal?.throwIfAborted();
  if (!file.size) throw new Error('Файл пуст.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Размер файла превышает 10 МБ.');
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (['txt', 'md', 'py', 'ts', 'tsx', 'js', 'jsx', 'sql', 'json', 'csv'].includes(ext)) {
    const text = decodeDefenseText(new Uint8Array(await file.arrayBuffer())).trim();
    signal?.throwIfAborted();
    if (!text) throw new Error('В файле нет текста для подготовки.');
    // Count Unicode scalar values, like the Python service; no half-surrogates.
    let charCount = 0;
    let end = 0;
    for (const char of text) {
      if (charCount === 100_000) {
        return { documentName: file.name, text: text.slice(0, end), charCount, truncated: true };
      }
      charCount++;
      end += char.length;
    }
    return { documentName: file.name, text, charCount };
  }

  const form = new FormData();
  form.append('file', file);
  const timeout=AbortSignal.timeout(60000);
  const res = await fetch('/api/defense/upload', { method: 'POST', body: form,signal:signal?AbortSignal.any([signal,timeout]):timeout });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail ?? 'Для чтения PDF/DOCX запустите Python backend (backend/main.py).');
  }
  const value=await res.json() as DefenseDocumentUpload;
  signal?.throwIfAborted();
  if(!value||typeof value.text!=='string'||!value.text.trim()||typeof value.documentName!=='string'||!Number.isFinite(value.charCount))throw new Error('Сервер не подтвердил содержимое документа.');
  return value;
}

export async function generateDefenseQuestions(
  documentName: string,
  text: string,
  mode: DefenseStrictness,
  customPrompt?: string,
  signal?: AbortSignal,
): Promise<DefenseResult> {
  const legacyStrictness = mode === 'commission' ? 'diploma' : mode === 'standard' ? 'calm' : 'strict';
  try {
    const timeout=AbortSignal.timeout(120000);
    const res = await fetch('/api/defense/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({documentName,text,...(mode==='custom'?{customPrompt:customPrompt??''}:{}),strictness:legacyStrictness,maxQuestions:mode==='commission'?8:6}),
      signal: signal ? AbortSignal.any([signal,timeout]) : timeout,
      credentials:'same-origin',
    });
    if(signal?.aborted)throw signal.reason??new DOMException('Подготовка отменена.','AbortError');
    await throwIfAiRefusal(res);
    if (res.ok) {
      const data=asRecord(await res.json());
      const enriched=localAnalyzeDefense(documentName,text,mode,customPrompt);
      // The visible explanation and MCQ are intentionally unchanged deterministic work.
      // Keep compatible server-created rule questions for revision/bookmarks; AI is supplementary.
      const deterministic=(data?.engine==='local-nlp'&&Array.isArray(data.questions)?data.questions:[]).slice(0,40).flatMap(raw=>{
        const q=asRecord(raw);const id=studyText(q?.id,170),question=studyText(q?.question,700),referenceAnswer=studyText(q?.referenceAnswer,2000),
          sourceLocation=studyText(q?.sourceLocation,250),category=studyText(q?.category,150);
        return id&&question&&referenceAnswer&&sourceLocation&&category?[{id,question,referenceAnswer,sourceLocation,category,documentName}]:[];
      });
      const aiQuestions=(data?.aiEngine==='local-ai'||data?.aiEngine==='llama.cpp')&&Array.isArray(data.aiQuestions)
        ?data.aiQuestions.slice(0,8).flatMap((raw,index)=>{
          const q=asRecord(raw),evidence=verifiedStudyEvidence(q?.evidence??q,text),question=studyText(q?.question,500);
          // The model's question cites real material; the reference answer must be the exact original fragment.
          if(!evidence||!question||!question.endsWith('?')||q?.referenceAnswer!==evidence.excerpt)return [];
          const item:DefenseQuestion={id:studyText(q.id,170)||'ai-defense-'+index,question,referenceAnswer:evidence.excerpt,
            sourceLocation:evidence.sourceLocation,category:'По материалу · ИИ',documentName,evidence};
          return [item];
        }):[];
      const aiModel=studyText(data?.aiModel,150)||undefined;
      const aiReason=studyText(data?.aiReason,350)||(data?.aiEngine&&!aiQuestions.length?'Вопросы ИИ не подтверждены точными фрагментами материала.':undefined);
      return {
        ...enriched,
        engine:'local-nlp',
        questions:deterministic.length?deterministic:enriched.questions,
        ...(aiQuestions.length?{aiEngine:'local-ai' as const,aiModel,aiQuestions}:{aiReason}),
      };
    }
  } catch(error) {
    if(signal?.aborted)throw signal.reason??error;
    if(isAiRefusalError(error))throw error;
    // Actual structural fallback, no simulated delay or invented model response.
  }
  if(signal?.aborted)throw signal.reason??new DOMException('Подготовка отменена.','AbortError');
  if(mode==='custom'&&customPrompt?.trim())throw new Error('Сервис не подтвердил обработку собственного запроса. Материал остался в форме; попробуйте позже.');
  return {...localAnalyzeDefense(documentName,text,mode,customPrompt),aiReason:'Дополнительные вопросы локального ИИ не получены.'};
}
export async function submitFeedback(module: string, itemId: string, message: string): Promise<boolean> {
  try {
    const response=await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ module, itemId, message }),
      signal:AbortSignal.timeout(12000),
    });
    if(!response.ok)return false;
    return asRecord(await response.json())?.ok===true;
  } catch {
    return false;
  }
}
