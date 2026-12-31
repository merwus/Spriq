import { placementAdditions } from './worldPlacement.ts';
import { contrasts } from './worldContrasts.ts';
import type { WorldLanguagePack, WorldReadingQuestion, WorldDialogueLine, WorldLesson, WorldVocabItem } from './types.ts';

interface Decision { prompt: string; right: string; alternative: string; other: string; explanation: string }
interface Phrase { text: string; ru: string; reading?: string }
export interface FieldCase {
  level: string; slug: string; title: string; genre: string;
  grammar: { title: string; formula: string; explanation: string; gap: string; gapRu: string; order: string[]; orderRu: string };
  terms: { term: string; ru: string; reading?: string }[];
  glossary: {term: string; ru: string}[]; transcription?: string;
  lines: Phrase[]; text: string; translation: string; questions: Decision[];
  listen: Decision & { line: number };
  write: { scenario: string; model: string; translation: string; keywords: string[]; rubric: string[] };
  decision: Decision;
}

// Vary answer positions without ever changing the key, even when re-rendering.
function choices(q: Decision, offset: number): WorldReadingQuestion {
  const options = [q.alternative, q.other];
  const correctIndex = offset % 3;
  options.splice(correctIndex, 0, q.right);
  return { prompt: q.prompt, options, correctIndex, explanation: q.explanation };
}

export function withFieldwork(base: WorldLanguagePack, cases: FieldCase[]): WorldLanguagePack {
  const pack: WorldLanguagePack = { ...base, units: base.units.map(u => ({ ...u, lessons: u.lessons.map(l => ({...l, exercises: [...l.exercises]})), grammarGuide: [...u.grammarGuide] })),
    placement: [...base.placement], readings: [...base.readings], dialogues: [...base.dialogues], writings: [...base.writings], themeVocab: [] };
  const zh = base.meta.id === 'zh';
  cases.forEach((c, i) => {
    const unit = pack.units.find(u => u.level === c.level);
    if (!unit) throw Error('Unknown fieldwork level: ' + c.level);
    const id = base.meta.id + '_field_' + c.slug;
    pack.placement.push({ id: id + '_placement', level: c.level, ...choices(placementAdditions[base.meta.id][c.level], i + id.length) });
    const bridge = contrasts[base.meta.id][c.level];
    const blank = /\[([^\]]+)\]/u.exec(bridge.gap)!;
    const complete = bridge.gap.replace(blank[0], blank[1]);
    const sentence = bridge.order.join(zh ? '' : ' ');
    unit.grammarGuide.push({ title: bridge.title, explanation: bridge.explanation, examples: [
      { target: complete, ru: bridge.ru }, { target: sentence, ru: bridge.orderRu }
    ] });
    unit.lessons[0].exercises.push(
      { id: id + '_bridge_use', type: 'choice', ...choices(bridge, i + id.length + 2) },
      { id: id + '_bridge_fill', type: 'fill', prompt: bridge.title + ': восстановите выделенную форму по переводу.', sentence: bridge.gap.replace(blank[0], '___'), answer: blank[1], translationRu: bridge.ru, explanation: bridge.explanation },
      { id: id + '_bridge_order', type: 'order', prompt: 'Соберите фразу: ' + bridge.title + '.', tokens: bridge.order, translationRu: bridge.orderRu, explanation: sentence + ' — ' + bridge.orderRu }
    );
    const g = c.grammar;
    const gap = /\[([^\]]+)\]/u.exec(g.gap);
    if (!gap) throw Error('Missing answer: ' + id);
    const reconstructed = g.order.join(zh ? '' : ' ');
    unit.grammarGuide.push({ title: g.title, formula: g.formula, explanation: g.explanation,
      examples: [{ target: g.gap.replace(gap[0], gap[1]), ru: g.gapRu }, { target: reconstructed, ru: g.orderRu }] });
    const lines: WorldDialogueLine[] = c.lines.map((l, n) => ({...l, speaker: n % 2 ? 'B' : 'A', name: n % 2 ? 'Собеседник Б' : 'Собеседник А'}));
    const keyPhrases = c.terms.map(t => ({ text: t.term, ru: t.ru, reading: t.reading }));
    const heard = lines[c.listen.line];
    const role = lines[(c.listen.line + 1) % lines.length];
    const lessons: WorldLesson[] = [
      { id: id + '_understand', title: c.title + ': разобраться', desc: g.title + '. Разберите слова, форму и ответ на слух.', xp: 25 + i * 5,
        exercises: [
          { id: id + '_lex', type: 'match', prompt: 'Сопоставьте выражения из ситуации «' + c.title + '» с переводами.', pairs: keyPhrases.map(p => ({ target: p.text, ru: p.ru, reading: p.reading })), explanation: keyPhrases.map(p => p.text + ' — ' + p.ru).join('; ') + '.' },
          { id: id + '_gap', type: 'fill', prompt: g.title + ': восстановите пропуск по переводу.', sentence: g.gap.replace(gap[0], '___'), answer: gap[1], translationRu: g.gapRu, hint: g.formula, explanation: g.explanation },
          { id: id + '_audio', type: 'listen', targetText: heard.text, reading: heard.reading, ...choices(c.listen, i + id.length) },
        ] },
      { id: id + '_respond', title: c.title + ': ответить', desc: 'Соберите фразу, выберите подходящую реплику и проговорите её в роли участника.', xp: 30 + i * 5,
        exercises: [
          { id: id + '_order', type: 'order', prompt: 'Восстановите реплику по смысловым группам.', translationRu: g.orderRu, tokens: g.order, explanation: reconstructed + ' — ' + g.orderRu },
          { id: id + '_decision', type: 'choice', ...choices(c.decision, i + 1) },
          { id: id + '_speak', type: 'speak', prompt: 'Скажите реплику в ситуации «' + c.title + '».', phrase: role.text, translationRu: role.ru, reading: role.reading, explanation: 'Смысл реплики: «' + role.ru + '». Сравните с образцом, затем попробуйте передать тот же смысл своими словами.' },
        ] },
    ];
    unit.lessons.push(...lessons);
    pack.dialogues.push({ id: id + '_dialogue', level: c.level, title: c.title, situation: 'Разыграйте обе роли. Затем скройте реплики и решите ту же задачу со своими деталями: ' + c.title + '.', lines, keyPhrases });
    pack.readings.push({ id: id + '_reading', level: c.level, title: c.title, genre: c.genre, text: c.text, translationRu: c.translation,
      glossary: c.glossary, reading: c.transcription,
      questions: c.questions.map((q, n) => choices(q, i + n + 1)) });
    const w = c.write;
    const size = zh ? (w.model.match(/\p{Script=Han}/gu) ?? []).length : w.model.trim().split(/\s+/u).length;
    pack.writings.push({ id: id + '_writing', level: c.level, title: c.title, scenario: w.scenario, minWords: Math.max(3, Math.floor(size * .7)),
      targetKeywords: w.keywords, rubricChecklist: w.rubric, modelAnswer: w.model, modelTranslationRu: w.translation });
    const cards: WorldVocabItem[] = c.terms.map((t, n) => {
      const term = t.term.toLowerCase().replace(/^(der |die |das |ein |eine |un |une |le |la |los |el )/u, '');
      const ex = lines.find(l => l.text.toLowerCase().includes(term));
      if (!ex) throw Error('Missing contextual example: ' + t.term);
      return { id: id + '_word_' + n, level: c.level, topic: c.title, pos: 'выражение', word: t.term, reading: t.reading, ru: t.ru, example: ex.text, exampleRu: ex.ru };
    });
    pack.themeVocab!.push(...cards);
  });
  const rank = (v: {level: string}) => pack.meta.levels.indexOf(v.level);
  for (const list of [pack.readings, pack.dialogues, pack.writings, pack.placement]) list.sort((a,b) => rank(a) - rank(b));
  return pack;
}
