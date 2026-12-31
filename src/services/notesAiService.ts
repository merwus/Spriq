import { makeFlashcard, type NoteFlashcard, type NoteSourceKind } from './notesStore';

export type NoteStyle = 'concise' | 'tickets' | 'formulas' | 'qa';

export interface GeneratedNoteResult {
  title: string;
  markdown: string;
  cards: NoteFlashcard[];
  engine: string;
  warnings: string[];
  sourceKind: NoteSourceKind;
  sourceName?: string;
}

function localStructureNote(
  title: string,
  rawText: string,
  customPrompt: string,
  style: NoteStyle,
  sourceKind: NoteSourceKind,
  sourceName?: string,
): { markdown: string; cards: Array<{ front: string; back: string }> } {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const definitions: Array<{ term: string; desc: string }> = [];
  const formulas: string[] = [];
  const bullets: string[] = [];

  for (const ln of lines) {
    if (/[=≈∑∫→≤≥]/.test(ln) && ln.length <= 140) {
      formulas.push(ln);
    }
    const defMatch = ln.match(/^[-*•\d.]*\s*\**([^—–:]{2,56}?)\**\s*(?:—|–|:)\s+(.{4,260})$/);
    if (defMatch) {
      definitions.push({ term: defMatch[1].trim(), desc: defMatch[2].trim() });
      continue;
    }
    bullets.push(ln.replace(/^[-*•]\s*/, ''));
  }

  const sourceLabels: Record<NoteSourceKind, string> = {
    text: 'текст лекции',
    image: 'фото с доски / тетради',
    audio: 'аудиозапись / диктофон',
    video: 'видеозапись лекции',
    document: 'документ',
  };

  const md: string[] = [`# ${title}`, '', `> Источник: ${sourceLabels[sourceKind]}${sourceName ? ` (${sourceName})` : ''}`];
  if (customPrompt.trim()) {
    md.push(`> Уточнение: ${customPrompt.trim()}`);
  }
  md.push('');

  if (style === 'tickets') {
    md.push('## Ответы по билетам / тезисам');
    (bullets.length ? bullets : ['Добавьте основные тезисы лекции']).slice(0, 12).forEach((b, i) => {
      md.push(`### Билет ${i + 1}`, b, '');
    });
  } else if (style === 'formulas' || /формул/i.test(customPrompt)) {
    md.push('## Ключевые формулы и зависимости');
    if (formulas.length > 0) {
      formulas.slice(0, 16).forEach((f) => md.push(`- \`${f}\``));
    } else {
      md.push('- Допишите ключевые формулы и обозначения темы.');
    }
    md.push('');
  }

  if (definitions.length > 0) {
    md.push('## Определения и термины');
    definitions.slice(0, 18).forEach((d) => md.push(`- **${d.term}** — ${d.desc}`));
    md.push('');
  }

  if (bullets.length > 0) {
    md.push('## Основные тезисы');
    bullets.slice(0, 20).forEach((b) => md.push(`- ${b}`));
    md.push('');
  }

  if (style === 'qa' || /вопрос|самопроверк/i.test(customPrompt)) {
    md.push('## Вопросы для самопроверки');
    if (definitions.length > 0) {
      definitions.slice(0, 8).forEach((d, i) => md.push(`${i + 1}. Что такое «${d.term}» и когда это применяется?`));
    } else {
      md.push('1. В чём главная идея разобранной темы?');
      md.push('2. Какие типичные ошибки или ограничения важно учитывать?');
    }
    md.push('');
  }

  const cards = definitions.slice(0, 12).map((d) => ({
    front: `Что такое «${d.term}»?`,
    back: d.desc,
  }));
  if (cards.length === 0) {
    bullets.slice(0, 6).forEach((b) => {
      if (b.length >= 18) {
        cards.push({
          front: `Продолжите тезис: ${b.split(' ').slice(0, 4).join(' ')}…`,
          back: b,
        });
      }
    });
  }

  return { markdown: md.join('\n').trim(), cards };
}

export async function generateNoteFromText(params: {
  title: string;
  subject: string;
  rawText: string;
  customPrompt: string;
  style: NoteStyle;
  sourceKind: NoteSourceKind;
  sourceName?: string;
}): Promise<GeneratedNoteResult> {
  if (!params.rawText.trim()) throw new Error('Добавьте исходный текст для конспекта.');
  const warnings: string[] = [];
  try {
    const signal = AbortSignal.timeout(3500);
    const res = await fetch('/api/notes/generate', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: params.title,
        rawText: params.rawText,
        customPrompt: params.customPrompt,
        style: params.style,
        sourceKind: params.sourceKind,
      }),
      signal,
    });
    if (res.ok) {
      const data = (await res.json()) as {
        markdown: string;
        cards: Array<{ front: string; back: string }>;
        engine: string;
      };
      return {
        title: params.title,
        markdown: data.markdown,
        cards: data.cards.map((c) => makeFlashcard(c.front, c.back, null, params.subject)),
        engine: data.engine,
        warnings,
        sourceKind: params.sourceKind,
        sourceName: params.sourceName,
      };
    }
  } catch {
    // Offline local structuring fallback
  }

  const local = localStructureNote(
    params.title,
    params.rawText,
    params.customPrompt,
    params.style,
    params.sourceKind,
    params.sourceName,
  );
  return {
    title: params.title,
    markdown: local.markdown,
    cards: local.cards.map((c) => makeFlashcard(c.front, c.back, null, params.subject)),
    engine: 'local-rules',
    warnings,
    sourceKind: params.sourceKind,
    sourceName: params.sourceName,
  };
}

export async function generateNoteFromMediaFile(params: {
  file: File;
  subject: string;
  customPrompt: string;
  style: NoteStyle;
  transcript: string;
  sourceKind: NoteSourceKind;
}): Promise<GeneratedNoteResult> {
  if (params.file.size > 25 * 1024 * 1024) throw new Error('Размер файла превышает 25 МБ.');
  let serverDetail = '';
  try {
    const form = new FormData();
    form.append('file', params.file);
    form.append('customPrompt', params.customPrompt);
    form.append('style', params.style);
    form.append('transcript', params.transcript);

    const signal = AbortSignal.timeout(12000);
    const res = await fetch('/api/notes/from-media', {
      method: 'POST',
      credentials: 'include',
      body: form,
      signal,
    });
    if (res.ok) {
      const data = (await res.json()) as {
        title: string;
        sourceKind: NoteSourceKind;
        sourceName: string;
        markdown: string;
        cards: Array<{ front: string; back: string }>;
        engine: string;
        warnings: string[];
      };
      return {
        title: data.title,
        markdown: data.markdown,
        cards: data.cards.map((c) => makeFlashcard(c.front, c.back, null, params.subject)),
        engine: data.engine,
        warnings: data.warnings ?? [],
        sourceKind: data.sourceKind,
        sourceName: data.sourceName,
      };
    }
    const problem = await res.json().catch(() => null);
    if (typeof problem?.detail === 'string') serverDetail = problem.detail;
  } catch {
    // Offline fallback
  }

  const isText = params.file.type.startsWith('text/') || /\.(txt|md|csv|py|sql|ts|js)$/i.test(params.file.name);
  const fallbackText = [isText ? (await params.file.text()).trim() : '', params.transcript.trim()].filter(Boolean).join('\n');
  if (!fallbackText) throw new Error(serverDetail || 'Не удалось извлечь текст. Запустите backend для PDF/DOCX или OCR; для аудио и видео добавьте расшифровку.');

  const title = params.file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Новый конспект';
  const local = localStructureNote(
    title,
    fallbackText,
    params.customPrompt,
    params.style,
    params.sourceKind,
    params.file.name,
  );
  const warnings: string[] = [];
  if (params.sourceKind === 'image') {
    warnings.push('OCR недоступен. Конспект составлен только по введённым вами пояснениям.');
  } else if (params.sourceKind === 'audio' && !params.transcript.trim()) {
    warnings.push('Для расшифровки аудио без сервера используйте кнопку «Записать с диктофона» (распознавание речи прямо в браузере).');
  } else if (params.sourceKind === 'video' && !params.transcript.trim()) {
    warnings.push('Вставьте субтитры или тезисы видео, чтобы получить более точную выжимку.');
  }
  return {
    title,
    markdown: local.markdown,
    cards: local.cards.map((c) => makeFlashcard(c.front, c.back, null, params.subject)),
    engine: 'local-rules',
    warnings,
    sourceKind: params.sourceKind,
    sourceName: params.file.name,
  };
}
