import {throwIfAiRefusal} from './aiRefusal.ts';
import type { NoteSourceKind } from './notesStore';

export const NOTES_MEDIA_MAX_BYTES=25*1024*1024;
export const NOTES_TEXT_MAX_CHARS=120_000;
export const NOTES_TITLE_MAX_CHARS=160;
export const NOTES_PROMPT_MAX_CHARS=1200;
export const NOTES_GENERATION_TIMEOUT_MS=75_000;
// The backend may use the full 240 seconds for local transcription.
export const NOTES_MEDIA_TIMEOUT_MS=250_000;
export type NotesMediaLanguage='auto'|'ru'|'en'|'de'|'fr'|'es'|'zh';
export interface NotesMediaTranscriptionStatus {
  available:boolean;engine:string;model:string|null;localOnly:boolean;
  formats:string[];supportedLocales:string[];maxBytes:number;maxDurationSeconds:number;reason?:string;
}
export interface NotesMediaOcrStatus {
  available:boolean;engine:string;model:string|null;localOnly:boolean;formats:string[];
  supportedLocales:string[];maxBytes:number;maxPixels:number;reason?:string;
}
export interface NotesMediaStatus {
  transcription:NotesMediaTranscriptionStatus;
  ocr:NotesMediaOcrStatus;
}
export interface NotesMediaExtraction {
  title:string;sourceKind:'audio'|'video';sourceName:string;
  extractedText:string;engine:string;model?:string;warnings:string[];
  durationSeconds?:number;locale?:string;
}
const isObject=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
const short=(value:unknown,limit=300):string|null=>typeof value==='string'&&value.trim()?value.trim().slice(0,limit):null;
const strings=(value:unknown):string[]=>Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'&&Boolean(item.trim())).slice(0,60).map(item=>item.trim().slice(0,100)):[];
const bytes=(value:unknown)=>finite(value)&&value>0?Math.min(NOTES_MEDIA_MAX_BYTES,Math.floor(value)):NOTES_MEDIA_MAX_BYTES;
function mediaReason(value:unknown):string|undefined {
  const reason=short(value);
  if(reason==='model_not_installed')return 'Локальная модель ещё не установлена.';
  if(reason==='runtime_unavailable')return 'Среда локальной модели пока не готова.';
  return reason??undefined;
}
const signalFor=(signal:AbortSignal|undefined,ms:number)=>signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);
export function throwIfNotesAborted(signal?:AbortSignal):void {
  if(signal?.aborted)throw signal.reason??new DOMException('Операция отменена.','AbortError');
}
export class NotesRequestError extends Error {
  readonly status:number;
  constructor(status:number,message:string){super(message);this.name='NotesRequestError';this.status=status;}
}
export async function requestNotesJson(path:string,options:RequestInit,signal:AbortSignal|undefined,timeoutMs:number):Promise<unknown> {
  throwIfNotesAborted(signal);
  let response:Response;
  try {
    response=await fetch(path,{...options,credentials:'same-origin',cache:'no-store',signal:signalFor(signal,timeoutMs)});
  }catch(error){
    throwIfNotesAborted(signal);
    throw new NotesRequestError(0,error instanceof Error&&error.name==='TimeoutError'?'Локальный сервис не ответил вовремя.':'Не удалось соединиться с локальным сервисом SPRIQ.');
  }
  await throwIfAiRefusal(response);
  if(!response.ok){
    let detail=response.status===503?'Локальная модель пока недоступна.':response.status===429?'Сервис занят: повторите попытку немного позже.':'Сервис вернул ошибку HTTP '+response.status+'.';
    try{
      const data:unknown=await response.json();
      if(isObject(data)){
        if(typeof data.detail==='string'&&data.detail.trim())detail=data.detail.slice(0,500);
        else if(isObject(data.detail)&&typeof data.detail.message==='string')detail=data.detail.message.slice(0,500);
      }
    }catch{/* proxy error */}
    throwIfNotesAborted(signal);
    throw new NotesRequestError(response.status,detail);
  }
  let data:unknown;
  try{data=await response.json();}catch{throw new NotesRequestError(502,'Локальный сервис вернул неполный ответ.');}
  throwIfNotesAborted(signal);
  return data;
}
export function parseNotesMediaStatus(value:unknown):NotesMediaStatus {
  if(!isObject(value)||!isObject(value.transcription)||!isObject(value.ocr))throw new Error('Сервер не предоставил статус обработки медиа.');
  const asr=value.transcription,ocr=value.ocr;
  const localOnly=asr.localOnly===true;
  const duration=finite(asr.maxDurationSeconds)&&asr.maxDurationSeconds>0?Math.floor(asr.maxDurationSeconds):0;
  const transcriptionEngine=short(asr.engine)??'unknown';
  const formats=strings(asr.formats).map(format=>format.toLowerCase().replace(/^\./,''));
  const locales=strings(asr.supportedLocales);
  const confirmed=localOnly&&transcriptionEngine==='faster-whisper'&&duration>0&&formats.length>0&&locales.length>0;
  return {
    transcription:{
      available:asr.available===true&&confirmed,engine:transcriptionEngine,model:short(asr.model),localOnly,
      formats,supportedLocales:locales,maxBytes:bytes(asr.maxBytes),maxDurationSeconds:duration,
      reason:mediaReason(asr.reason)??(!confirmed?'Локальное распознавание файла не подтверждено сервером.':undefined),
    },
    ocr:{
      available:ocr.available===true&&ocr.localOnly===true,engine:short(ocr.engine)??'unknown',model:short(ocr.model),localOnly:ocr.localOnly===true,
      formats:strings(ocr.formats).map(format=>format.toLowerCase().replace(/^\./,'')),supportedLocales:strings(ocr.supportedLocales),
      maxBytes:bytes(ocr.maxBytes),maxPixels:finite(ocr.maxPixels)&&ocr.maxPixels>0?Math.floor(ocr.maxPixels):0,
      reason:mediaReason(ocr.reason)??(ocr.localOnly!==true?'Локальное OCR не подтверждено сервером.':undefined),
    },
  };
}
export async function getNotesMediaStatus(signal?:AbortSignal):Promise<NotesMediaStatus> {
  return parseNotesMediaStatus(await requestNotesJson('/api/notes/media-status',{method:'GET'},signal,8000));
}
export function supportsNotesMediaLanguage(status:NotesMediaTranscriptionStatus,language:NotesMediaLanguage) {
  return status.supportedLocales.some(locale=>language==='auto'?locale.toLowerCase()==='auto':locale.trim().toLowerCase().split(/[-_]/)[0]===language);
}
const FORMATS:Record<NoteSourceKind,readonly string[]>={
  audio:['wav','mp3','m4a','aac','ogg','opus','flac','webm'],
  video:['mp4','webm','mov','mkv','avi'],
  image:['png','jpg','jpeg','webp','bmp'],
  text:['txt','md','csv','pdf','docx','py','sql','ts','js'],
  document:['txt','md','csv','pdf','docx','py','sql','ts','js'],
};
export function noteFileFormats(sourceKind:NoteSourceKind,status?:NotesMediaStatus|null):string[] {
  const available=[...FORMATS[sourceKind]];
  const advertised=(sourceKind==='audio'||sourceKind==='video')?status?.transcription.formats:sourceKind==='image'?status?.ocr.formats:undefined;
  return advertised?.length?available.filter(format=>advertised.includes(format)):available;
}
export function noteFileMaxBytes(sourceKind:NoteSourceKind,status?:NotesMediaStatus|null):number {
  return sourceKind==='audio'||sourceKind==='video'?status?.transcription.maxBytes??NOTES_MEDIA_MAX_BYTES:sourceKind==='image'?status?.ocr.maxBytes??NOTES_MEDIA_MAX_BYTES:NOTES_MEDIA_MAX_BYTES;
}
export function noteFileIssue(file:File,sourceKind:NoteSourceKind,status?:NotesMediaStatus|null):string|null {
  if(!file.size)return 'Выбран пустой файл. Добавьте материал.';
  const maxBytes=noteFileMaxBytes(sourceKind,status);
  if(file.size>maxBytes)return 'Размер файла превышает '+(maxBytes/1024/1024).toLocaleString('ru-RU',{maximumFractionDigits:1})+' МБ.';
  const ext=file.name.split('.').at(-1)?.toLowerCase();
  if(!ext||!noteFileFormats(sourceKind,status).includes(ext))return 'Этот формат не поддерживается для выбранного источника.';
  return null;
}
export function noteWarnings(value:unknown):string[] {
  return Array.isArray(value)?value.flatMap(item=>{const text=short(item,700);return text?[text]:[];}).slice(0,15):[];
}
export function notesEngineLabel(engine:string,model?:string|null):string {
  const names:Record<string,string>={
    'local-ai':'Локальная ИИ-модель',
    'local-rules':'Локальные правила (не ИИ)',
    'transcript-guided':'По предоставленной расшифровке',
    'faster-whisper':'Whisper (локальная расшифровка)',
    'ocr-tesseract':'Tesseract (локальное распознавание текста)',
    'tesseract':'Tesseract (локальное распознавание текста)',
    'rapidocr':'RapidOCR (локальное распознавание текста)',
    'vosk':'Vosk (локальная диктовка)',
  };
  return (names[engine]??('Движок: '+engine))+(model?' · '+model:'');
}
/** Extract-only path: no note saved/generated, no user annotation sent, no
 * second upload required to create a note after the learner reviews the text. */
export async function extractNoteMediaText(params:{file:File;sourceKind:'audio'|'video';language:NotesMediaLanguage;signal?:AbortSignal}):Promise<NotesMediaExtraction> {
  const issue=noteFileIssue(params.file,params.sourceKind);
  if(issue)throw new Error(issue);
  if(!['auto','ru','en','de','fr','es','zh'].includes(params.language))throw new Error('Выберите язык расшифровки.');
  const form=new FormData();
  form.append('file',params.file);
  form.append('sourceKind',params.sourceKind);
  form.append('language',params.language);
  form.append('transcribeOnly','true');
  form.append('transcript','');
  const value=await requestNotesJson('/api/notes/from-media',{method:'POST',body:form},params.signal,NOTES_MEDIA_TIMEOUT_MS);
  if(!isObject(value)||value.engine!=='faster-whisper'||(value.sourceKind!=='audio'&&value.sourceKind!=='video')||typeof value.extractedText!=='string'||!value.extractedText.trim()||Array.from(value.extractedText).length>NOTES_TEXT_MAX_CHARS)throw new NotesRequestError(502,'Локальная модель не вернула подтверждённую расшифровку файла. Введите текст вручную или повторите попытку.');
  return {
    title:short(value.title,NOTES_TITLE_MAX_CHARS)??'Новый конспект',
    sourceKind:value.sourceKind,sourceName:short(value.sourceName,300)??params.file.name,
    extractedText:value.extractedText.trim(),engine:value.engine,
    model:short(value.model)??undefined,warnings:noteWarnings(value.warnings),
    durationSeconds:finite(value.durationSeconds)&&value.durationSeconds>=0?value.durationSeconds:undefined,
    locale:short(value.locale??value.language)??undefined,
  };
}
