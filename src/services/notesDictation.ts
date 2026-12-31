/** Dictation for notes uses only the same-origin Vosk endpoint. Russian is
 * intentionally scoped here, independent of the five learning-course locales.
 * No browser SpeechRecognition or cloud fallback. */
export type NotesDictationLocale='ru-RU'|'en-US';
export interface NotesDictationModel {available:boolean;engine:'vosk';model:string|null}
export interface NotesDictationStatus {
  models:Record<NotesDictationLocale,NotesDictationModel>;
  maxRecordingSeconds:number;
}
export interface NotesDictationTranscript {
  transcript:string;engine:'vosk';locale:string;confidence:number|null;
}
const BASES:Record<NotesDictationLocale,'ru'|'en'>={'ru-RU':'ru','en-US':'en'};
const record=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
const abort=(signal?:AbortSignal):never=>{throw signal?.reason??new DOMException('Диктовка отменена.','AbortError');};
const combinedSignal=(signal:AbortSignal|undefined,ms:number)=>signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);
async function errorDetail(response:Response) {
  const fallback=response.status===503?'Локальная модель распознавания речи недоступна.':response.status===429?'Слишком много запросов распознавания. Попробуйте позже.':'Сервис распознавания не подтвердил запрос (HTTP '+response.status+').';
  try {
    const data:unknown=await response.json();
    if(record(data)&&typeof data.detail==='string'&&data.detail.trim())return data.detail.slice(0,400);
    if(record(data)&&record(data.detail)&&typeof data.detail.message==='string')return data.detail.message.slice(0,400);
  }catch{/* proxy error */}
  return fallback;
}
async function request(path:string,options:RequestInit,signal:AbortSignal|undefined,ms:number) {
  if(signal?.aborted)abort(signal);
  let response:Response;
  try {
    response=await fetch(path,{...options,cache:'no-store',credentials:'same-origin',signal:combinedSignal(signal,ms)});
  }catch(error){
    if(signal?.aborted)abort(signal);
    throw new Error(error instanceof Error&&error.name==='TimeoutError'?'Локальная модель речи не ответила вовремя.':'Не удалось соединиться с локальным сервисом распознавания.');
  }
  if(!response.ok)throw new Error(await errorDetail(response));
  return response;
}
export function parseNotesDictationStatus(raw:unknown):NotesDictationStatus {
  if(!record(raw)||!record(raw.asr)||!finite(raw.maxRecordingSeconds)||raw.maxRecordingSeconds<=0)throw new Error('Сервер не предоставил параметры локального распознавания.');
  const asr=raw.asr;
  const models=Object.fromEntries((Object.keys(BASES) as NotesDictationLocale[]).map(locale=>{
    const value=asr[BASES[locale]];
    const available=record(value)&&value.available===true&&value.engine==='vosk';
    return [locale,{available,engine:'vosk',model:record(value)&&typeof value.model==='string'?value.model.slice(0,160):null}];
  })) as Record<NotesDictationLocale,NotesDictationModel>;
  return {models,maxRecordingSeconds:Math.max(1,Math.min(15,Math.floor(raw.maxRecordingSeconds)))};
}
export async function getNotesDictationStatus(signal?:AbortSignal):Promise<NotesDictationStatus> {
  const response=await request('/api/speech/status',{method:'GET'},signal,8000);
  const data:unknown=await response.json();
  if(signal?.aborted)abort(signal);
  return parseNotesDictationStatus(data);
}
export function parseNotesDictationTranscript(raw:unknown,requested:NotesDictationLocale):NotesDictationTranscript {
  if(!record(raw)||raw.engine!=='vosk'||typeof raw.transcript!=='string'||typeof raw.locale!=='string'||!Array.isArray(raw.words))throw new Error('Сервер не вернул настоящую расшифровку Vosk.');
  const transcript=raw.transcript.trim();
  const base=raw.locale.trim().toLowerCase().split(/[-_]/)[0];
  if(base!==BASES[requested]||Array.from(transcript).length>120_000)throw new Error('Некорректный результат локального распознавания.');
  let locale=requested as string;
  try{if(raw.locale.includes('-')||raw.locale.includes('_'))locale=Intl.getCanonicalLocales(raw.locale.replace(/_/g,'-'))[0]??requested;}catch{/* known base, use requested tag */}
  const confidence=finite(raw.confidence)&&raw.confidence>=0&&raw.confidence<=1?raw.confidence:null;
  return {transcript,locale,confidence,engine:'vosk'};
}
export async function transcribeNotesDictation(locale:NotesDictationLocale,wav:Blob,signal?:AbortSignal):Promise<NotesDictationTranscript> {
  if(!BASES[locale])throw new Error('Выберите русский или английский язык диктовки.');
  if(wav.size<44||wav.size>512*1024)throw new Error('Требуется короткая WAV-запись до 15 секунд.');
  const response=await request('/api/speech/transcribe?locale='+encodeURIComponent(BASES[locale]),{method:'POST',headers:{'Content-Type':'audio/wav'},body:wav},signal,65_000);
  const data:unknown=await response.json();
  if(signal?.aborted)abort(signal);
  return parseNotesDictationTranscript(data,locale);
}
