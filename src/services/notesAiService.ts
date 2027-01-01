import {isAiRefusalError} from './aiRefusal.ts';
import { makeFlashcard, type NoteFlashcard, type NoteSourceKind } from './notesStore';
import { noteFileIssue,noteWarnings,notesEngineLabel,requestNotesJson,throwIfNotesAborted,NotesRequestError,NOTES_TEXT_MAX_CHARS,NOTES_TITLE_MAX_CHARS,NOTES_PROMPT_MAX_CHARS,NOTES_GENERATION_TIMEOUT_MS,NOTES_MEDIA_TIMEOUT_MS,type NotesMediaLanguage } from './notesMediaApi';

export type NoteStyle = 'concise' | 'tickets' | 'formulas' | 'qa';

export interface GeneratedNoteResult {
  title: string;
  markdown: string;
  cards: NoteFlashcard[];
  engine: string;
  model?: string;
  extractionEngine?: string;
  extractionModel?: string;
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
    (bullets.length ? bullets : definitions.map(d=>d.term+' — '+d.desc)).slice(0, 12).forEach((b, i) => {
      md.push(`### Билет ${i + 1}`, b, '');
    });
  } else if (style === 'formulas' || /формул/i.test(customPrompt)) {
    md.push('## Ключевые формулы и зависимости');
    if (formulas.length > 0) {
      formulas.slice(0, 16).forEach((f) => md.push(`- \`${f}\``));
    } else {
      md.push('- В предоставленном тексте формулы не найдены.');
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

type TextGenerationParams = {
  title:string;subject:string;rawText:string;customPrompt:string;style:NoteStyle;
  sourceKind:NoteSourceKind;sourceName?:string;signal?:AbortSignal;
};
type MediaGenerationParams = {
  file:File;title?:string;subject:string;customPrompt:string;style:NoteStyle;
  transcript:string;sourceKind:NoteSourceKind;language?:NotesMediaLanguage;signal?:AbortSignal;
};
const record=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const SOURCE_KINDS:NoteSourceKind[]=['text','image','audio','video','document'];
const charLength=(value:string)=>Array.from(value).length;
function validateLimits(title:string,rawText:string,prompt:string){
  if(charLength(title)>NOTES_TITLE_MAX_CHARS)throw new Error('Название превышает '+NOTES_TITLE_MAX_CHARS+' символов.');
  if(charLength(rawText)>NOTES_TEXT_MAX_CHARS)throw new Error('Исходный текст превышает '+NOTES_TEXT_MAX_CHARS.toLocaleString('ru-RU')+' символов.');
  if(charLength(prompt)>NOTES_PROMPT_MAX_CHARS)throw new Error('Пожелания превышают '+NOTES_PROMPT_MAX_CHARS+' символов.');
}
function parseGenerated(value:unknown,subject:string) {
  if(!record(value)||typeof value.markdown!=='string'||!value.markdown.trim()||charLength(value.markdown)>250_000||
    typeof value.engine!=='string'||!value.engine.trim()||!Array.isArray(value.cards)||value.cards.length>100) {
    throw new NotesRequestError(502,'Сервер не вернул готовый конспект.');
  }
  const cards=value.cards.map(card=>{
    if(!record(card)||typeof card.front!=='string'||!card.front.trim()||typeof card.back!=='string'||!card.back.trim()||charLength(card.front)>8_000||charLength(card.back)>8_000){
      throw new NotesRequestError(502,'Сервер вернул неполные карточки.');
    }
    return makeFlashcard(card.front,card.back,null,subject);
  });
  const engine=value.engine.trim().slice(0,120),warnings=noteWarnings(value.warnings);
  if(engine==='local-rules'&&!warnings.some(w=>w.toLowerCase().includes('правил')))warnings.push('Конспект структурирован локальными правилами, не языковой моделью.');
  return {
    markdown:value.markdown,engine,cards,warnings,
    model:typeof value.model==='string'&&value.model.trim()?value.model.trim().slice(0,160):undefined,
  };
}
function fallbackNote(title:string,rawText:string,params:{subject:string;customPrompt:string;style:NoteStyle;sourceKind:NoteSourceKind;sourceName?:string},reason:string,extraWarning?:string):GeneratedNoteResult {
  const local=localStructureNote(title,rawText,params.customPrompt,params.style,params.sourceKind,params.sourceName);
  return {title,markdown:local.markdown,cards:local.cards.map(c=>makeFlashcard(c.front,c.back,null,params.subject)),
    engine:'local-rules',warnings:[(reason?reason+' ':'')+'Конспект структурирован локальными правилами, не языковой моделью.',...(extraWarning?[extraWarning]:[])],
    sourceKind:params.sourceKind,sourceName:params.sourceName};
}
/** Save true processing provenance in existing Markdown, without changing
 * StudyNote storage or duplicating the learner's source transcript. */
export function addNoteProvenance(result:GeneratedNoteResult,sourceDetails:readonly string[]=[]):GeneratedNoteResult {
  const safe=(text:string)=>text.replace(/\s+/g,' ').replace(/[<>`]/g,'').trim().slice(0,320);
  const generation='Составление: '+safe(notesEngineLabel(result.engine,result.model))+'.';
  const extraction=result.extractionEngine?['Извлечение: '+safe(notesEngineLabel(result.extractionEngine,result.extractionModel))+'.']:[];
  const details=[...new Set([...extraction,...sourceDetails.map(safe).filter(Boolean)])].slice(0,10);
  const metadata=[generation,...details].map(line=>'> '+line).join('\n');
  const index=result.markdown.indexOf('\n');
  const markdown=result.markdown.startsWith('# ')&&index>=0?result.markdown.slice(0,index)+'\n\n'+metadata+'\n'+result.markdown.slice(index):metadata+'\n\n'+result.markdown;
  return {...result,markdown};
}
const inputError=(error:unknown)=>error instanceof NotesRequestError&&[400,413,415,422].includes(error.status);
function reasonOf(error:unknown){return error instanceof Error?error.message.slice(0,400):'Локальный сервер недоступен.';}
function replaceHeading(markdown:string,title:string){
  if(/^# [^\n]*/.test(markdown))return markdown.replace(/^# [^\n]*/,()=> '# '+title);
  return '# '+title+'\n\n'+markdown;
}

export async function generateNoteFromText(params:TextGenerationParams):Promise<GeneratedNoteResult>{
  throwIfNotesAborted(params.signal);
  const title=params.title.trim()||'Новый конспект';
  validateLimits(title,params.rawText,params.customPrompt);
  if(!params.rawText.trim())throw new Error('Добавьте исходный текст для конспекта.');
  try{
    const data=await requestNotesJson('/api/notes/generate',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        title,rawText:params.rawText,customPrompt:params.customPrompt,style:params.style,sourceKind:params.sourceKind,
      }),
    },params.signal,NOTES_GENERATION_TIMEOUT_MS);
    return {title,...parseGenerated(data,params.subject),sourceKind:params.sourceKind,sourceName:params.sourceName};
  }catch(error){
    throwIfNotesAborted(params.signal);
    if(isAiRefusalError(error)||inputError(error))throw error;
    if(params.customPrompt.trim())throw new Error('Сервис не подтвердил обработку ваших пожеланий. Исходный текст сохранён в форме; попробуйте позже.');
    return fallbackNote(title,params.rawText,params,reasonOf(error));
  }
}

export async function generateNoteFromMediaFile(params:MediaGenerationParams):Promise<GeneratedNoteResult>{
  throwIfNotesAborted(params.signal);
  const issue=noteFileIssue(params.file,params.sourceKind);
  if(issue)throw new Error(issue);
  const title=params.title?.trim()||params.file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim().slice(0,NOTES_TITLE_MAX_CHARS)||'Новый конспект';
  validateLimits(title,params.transcript,params.customPrompt);
  let failure:unknown;
  try{
    const form=new FormData();
    form.append('file',params.file);
    form.append('sourceKind',params.sourceKind);
    form.append('language',params.language??'auto');
    form.append('title',title);
    form.append('customPrompt',params.customPrompt);
    form.append('style',params.style);
    form.append('transcript',params.transcript);
    const data=await requestNotesJson('/api/notes/from-media',{method:'POST',body:form},params.signal,NOTES_MEDIA_TIMEOUT_MS+NOTES_GENERATION_TIMEOUT_MS);
    if(!record(data)||typeof data.sourceKind!=='string'||!SOURCE_KINDS.includes(data.sourceKind as NoteSourceKind))
      throw new NotesRequestError(502,'Сервер не подтвердил источник конспекта.');
    const parsed=parseGenerated(data,params.subject);
    return {title,...parsed,markdown:replaceHeading(parsed.markdown,title),
      sourceKind:data.sourceKind as NoteSourceKind,sourceName:typeof data.sourceName==='string'&&data.sourceName.trim()?data.sourceName:params.file.name,
      extractionEngine:typeof data.extractionEngine==='string'?data.extractionEngine:undefined,
      extractionModel:typeof data.extractionModel==='string'?data.extractionModel:undefined};
  }catch(error){
    throwIfNotesAborted(params.signal);
    if(isAiRefusalError(error)||inputError(error))throw error;
    if(params.customPrompt.trim())throw new Error('Сервис не подтвердил обработку ваших пожеланий. Файл и текст остались в форме; попробуйте позже.');
    failure=error;
  }
  // Existing plain-text/document fallback is honest and contains only source
  // material actually accessible to this browser. Never fabricate ASR/OCR.
  const readableText=/\.(txt|md|csv|py|sql|ts|js)$/i.test(params.file.name)&&['text','document'].includes(params.sourceKind);
  const fallbackText=[readableText?(await params.file.text()).trim():'',params.transcript.trim()].filter(Boolean).join('\n');
  throwIfNotesAborted(params.signal);
  if(!fallbackText)throw new Error(reasonOf(failure)+' Добавьте расшифровку или исходный текст вручную.');
  validateLimits(title,fallbackText,params.customPrompt);
  return fallbackNote(title,fallbackText,{...params,sourceName:params.file.name},reasonOf(failure),
    readableText?'Использован прочитанный в браузере текстовый файл и введённый текст.':'Файл не распознан. Конспект построен только по введённому вами тексту.');
}
