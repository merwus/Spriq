/**
 * Same-origin Spriq speech API. No browser/cloud speech recognition or external service.
 * API transport is intentionally separated from playback so microphone requests can be aborted independently.
 */
export type SpeechBaseLocale = 'en' | 'de' | 'fr' | 'es' | 'zh' | 'ru';
export interface SpeechTtsVoice {
  available: boolean;
  voice: string | null;
  locale: string | null;
  engine: 'piper';
  model: string | null;
}
export interface SpeechAsrModel {
  available: boolean;
  engine: 'vosk';
  model: string | null;
}
export interface SpeechStatus {
  tts: Record<string, SpeechTtsVoice>;
  asr: Record<SpeechBaseLocale, SpeechAsrModel>;
  maxRecordingSeconds: number;
  maxTextChars: number;
}
export interface SpeechWord { text: string; start: number; end: number; confidence: number | null }
export interface SpeechTranscript {
  transcript: string;
  confidence: number | null;
  words: SpeechWord[];
  engine: 'vosk';
  locale: string;
}
export interface SpeechAudio {
  blob: Blob;
  /** actual voice metadata sent by the server, if supplied */
  locale: string | null;
  voice: string | null;
  model: string | null;
  engine: 'piper';
}

const BASES: SpeechBaseLocale[] = ['en','de','fr','es','zh','ru'];
const DEFAULT_LOCALES: Record<SpeechBaseLocale,string>={en:'en-US',de:'de-DE',fr:'fr-FR',es:'es-ES',zh:'zh-CN',ru:'ru-RU'};
export const SPEECH_TEXT_LIMIT = 500;
export const SPEECH_RECORDING_LIMIT_SECONDS = 15;
const TTL_MS=15_000;
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
const record=(value:unknown): value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const stringOrNull=(value:unknown):string|null=>typeof value==='string'&&value.trim()?value.trim().slice(0,200):null;
export function speechLanguage(locale:string):SpeechBaseLocale|null {
  const language=locale.trim().replace(/_/g,'-').split('-')[0].toLowerCase();
  return BASES.includes(language as SpeechBaseLocale)?language as SpeechBaseLocale:null;
}
export function normalizeSpeechLocale(locale:string):string|null {
  const value=locale.trim().replace(/_/g,'-');
  const base=speechLanguage(value);
  if(!base)return null;
  if(value.toLowerCase()===base)return DEFAULT_LOCALES[base];
  try{return Intl.getCanonicalLocales(value)[0]??null;}catch{return null;}
}
export function clampSpeechRate(rate:number):number {
  return Number.isFinite(rate)?Math.max(.65,Math.min(1.3,rate)):1;
}
export class SpeechApiError extends Error {
  readonly status:number;
  constructor(status:number,message:string) {super(message);this.name='SpeechApiError';this.status=status;}
}
function aborted(signal?:AbortSignal):never {
  throw signal?.reason??new DOMException('Операция отменена','AbortError');
}
function signalFor(signal:AbortSignal|undefined,ms:number) {
  return signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);
}
async function errorDetail(res:Response):Promise<string> {
  const fallback=res.status===503?'Локальная речевая модель пока недоступна.':res.status===429?'Слишком много запросов речи. Повторите немного позже.':`Речевой сервис не подтвердил запрос (HTTP ${res.status}).`;
  try{
    const body=await res.json() as {detail?:unknown};
    if(typeof body.detail==='string'&&body.detail.trim())return body.detail.slice(0,300);
    if(record(body.detail)&&typeof body.detail.message==='string')return body.detail.message.slice(0,300);
  }catch{/* ignore non-JSON/proxy errors */}
  return fallback;
}
async function request(path:string,options:RequestInit,signal:AbortSignal|undefined,timeout:number):Promise<Response> {
  if(signal?.aborted)aborted(signal);
  let result:Response;
  try {
    result=await fetch(path,{...options,credentials:'same-origin',cache:'no-store',signal:signalFor(signal,timeout)});
  }catch(error){
    if(signal?.aborted)aborted(signal);
    if(error instanceof SpeechApiError)throw error;
    if(error instanceof Error&&error.name==='TimeoutError')throw new SpeechApiError(0,'Локальный речевой сервис не ответил вовремя.');
    throw new SpeechApiError(0,'Локальный речевой сервис недоступен.');
  }
  if(!result.ok)throw new SpeechApiError(result.status,await errorDetail(result));
  return result;
}
function parseStatus(data:unknown):SpeechStatus {
  if(!record(data)||!record(data.tts)||!record(data.asr)||!finite(data.maxRecordingSeconds)||data.maxRecordingSeconds<=0||!finite(data.maxTextChars)||data.maxTextChars<1)throw new SpeechApiError(502,'Сервер вернул неполные настройки речи.');
  const tts:Record<string,SpeechTtsVoice>={};
  for(const [key,value] of Object.entries(data.tts)){
    const locale=normalizeSpeechLocale(key);
    if(!locale||!record(value)||typeof value.available!=='boolean'||value.engine!=='piper')continue;
    const actual=typeof value.locale==='string'?normalizeSpeechLocale(value.locale):null;
    const same=actual&&speechLanguage(actual)===speechLanguage(locale);
    tts[locale]={available:value.available&&Boolean(same),locale:same?actual:null,voice:stringOrNull(value.voice),model:stringOrNull(value.model),engine:'piper'};
  }
  const asrValues=data.asr;
  const asr=Object.fromEntries(BASES.map(base=>{
    const value=asrValues[base];
    return [base,{available:record(value)&&value.available===true&&value.engine==='vosk',engine:'vosk',model:record(value)?stringOrNull(value.model):null}];
  })) as Record<SpeechBaseLocale,SpeechAsrModel>;
  return {tts,asr,maxRecordingSeconds:Math.max(1,Math.min(SPEECH_RECORDING_LIMIT_SECONDS,Math.floor(data.maxRecordingSeconds))),maxTextChars:Math.min(SPEECH_TEXT_LIMIT,Math.floor(data.maxTextChars))};
}

let cached:{value:SpeechStatus;until:number}|null=null;
let inFlight:Promise<SpeechStatus>|null=null;
let cacheGeneration=0;
function withAbort<T>(promise:Promise<T>,signal?:AbortSignal):Promise<T> {
  if(!signal)return promise;
  if(signal.aborted)return Promise.reject(signal.reason??new DOMException('Операция отменена','AbortError'));
  return new Promise((resolve,reject)=>{
    const onAbort=()=>{signal.removeEventListener('abort',onAbort);reject(signal.reason??new DOMException('Операция отменена','AbortError'));};
    signal.addEventListener('abort',onAbort,{once:true});
    promise.then(value=>{signal.removeEventListener('abort',onAbort);resolve(value);},error=>{signal.removeEventListener('abort',onAbort);reject(error);});
  });
}
/** Share the short read between consumers. One component aborting must not cancel the others' read. */
export function getSpeechStatus(signal?:AbortSignal):Promise<SpeechStatus> {
  if(signal?.aborted)return Promise.reject(signal.reason??new DOMException('Операция отменена','AbortError'));
  if(cached&&cached.until>Date.now())return Promise.resolve(cached.value);
  if(!inFlight){
    const generation=cacheGeneration;
    const promise=request('/api/speech/status',{method:'GET'},undefined,4500)
      .then(async res=>{try{return parseStatus(await res.json());}catch(error){if(error instanceof SpeechApiError)throw error;throw new SpeechApiError(502,'Сервер вернул некорректный статус речи.');}})
      .then(value=>{if(generation===cacheGeneration)cached={value,until:Date.now()+TTL_MS};return value;});
    inFlight=promise;
    void promise.finally(()=>{if(inFlight===promise)inFlight=null;}).catch(()=>{});
  }
  return withAbort(inFlight,signal);
}
export function invalidateSpeechStatus():void {++cacheGeneration;cached=null;inFlight=null;}
function headerText(res:Response,name:string):string|null {
  const raw=res.headers.get(name);
  if(!raw)return null;
  try{return stringOrNull(decodeURIComponent(raw));}catch{return stringOrNull(raw);}
}
/** WAV is local PCM generated by Piper. Do not treat HTML/proxy content as audio. */
export async function synthesizeSpeech(text:string,locale:string,rate=1,signal?:AbortSignal):Promise<SpeechAudio> {
  const normalized=normalizeSpeechLocale(locale);
  const phrase=text.trim();
  if(!normalized||!phrase||Array.from(phrase).length>SPEECH_TEXT_LIMIT)throw new SpeechApiError(422,'Выберите поддерживаемый язык и текст до 500 символов.');
  const res=await request('/api/speech/synthesize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:phrase,locale:normalized,rate:clampSpeechRate(rate)})},signal,45_000);
  const type=res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if(type!=='audio/wav'&&type!=='audio/x-wav'&&type!=='audio/wave')throw new SpeechApiError(502,'Сервер не вернул WAV-аудио.');
  const blob=await res.blob();
  if(signal?.aborted)aborted(signal);
  if(blob.size<44)throw new SpeechApiError(502,'Сервер вернул пустое или повреждённое WAV-аудио.');
  const wavHeader=await blob.slice(0,12).arrayBuffer();
  const header=new Uint8Array(wavHeader);
  const tag=(i:number)=>String.fromCharCode(...header.slice(i,i+4));
  if(tag(0)!=='RIFF'||tag(8)!=='WAVE')throw new SpeechApiError(502,'Полученный файл не является WAV-аудио.');
  if(signal?.aborted)aborted(signal);
  const advertisedEngine=headerText(res,'X-Speech-Engine');
  if(advertisedEngine&&advertisedEngine!=='piper')throw new SpeechApiError(502,'Сервер не подтвердил локальный движок Piper.');
  const actual=headerText(res,'X-Speech-Locale');
  const spokenLocale=actual?normalizeSpeechLocale(actual):null;
  if(spokenLocale&&speechLanguage(spokenLocale)!==speechLanguage(normalized))throw new SpeechApiError(502,'Сервер выбрал голос другого языка.');
  return {blob,locale:spokenLocale,voice:headerText(res,'X-Speech-Voice'),model:headerText(res,'X-Speech-Model'),engine:'piper'};
}
const confidence=(value:unknown):number|null=>finite(value)&&value>=0&&value<=1?value:null;
export async function transcribeSpeech(locale:string,wav:Blob,signal?:AbortSignal):Promise<SpeechTranscript> {
  const base=speechLanguage(locale);
  if(!base)throw new SpeechApiError(422,'Этот язык не поддерживается локальным распознаванием.');
  if(wav.size<44||wav.size>512*1024)throw new SpeechApiError(413,'Требуется WAV-запись до 15 секунд.');
  const res=await request('/api/speech/transcribe?locale='+encodeURIComponent(base),{method:'POST',headers:{'Content-Type':'audio/wav'},body:wav},signal,65_000);
  const data:unknown=await res.json();
  if(signal?.aborted)aborted(signal);
  if(!record(data)||typeof data.transcript!=='string'||data.engine!=='vosk'||typeof data.locale!=='string'||speechLanguage(data.locale)!==base||!Array.isArray(data.words))throw new SpeechApiError(502,'Сервер вернул неполный результат распознавания.');
  const words:SpeechWord[]=[];
  for(const word of data.words){
    if(!record(word)||typeof word.text!=='string'||!finite(word.start)||!finite(word.end)||word.start<0||word.end<word.start)continue;
    words.push({text:word.text,start:word.start,end:word.end,confidence:confidence(word.confidence)});
  }
  return {transcript:data.transcript.trim(),confidence:confidence(data.confidence),words,engine:'vosk',locale:normalizeSpeechLocale(data.locale)??DEFAULT_LOCALES[base]};
}
