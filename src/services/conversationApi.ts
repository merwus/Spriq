import {AiRefusalError,readAiRefusal,throwIfAiRefusal} from './aiRefusal.ts';
/** Same-origin local conversation transport. Never emulates a model response. */
import { clampSpeechRate, normalizeSpeechLocale, speechLanguage } from './speechApi.ts';

export type ConversationProfile='quality'|'fast';
export type ConversationRole='user'|'assistant';
export interface ConversationMessage {role:ConversationRole;content:string}
export interface ConversationProfileStatus {available:boolean;model:string|null;ready:boolean;reason:string|null}
export interface ConversationLimits {maxMessages:number;maxMessageChars:number;maxHistoryChars:number;maxJsonBytes:number;maxOutputChars:number}
export interface ConversationStatus {
  available:boolean;engine:string;profiles:Record<ConversationProfile,ConversationProfileStatus>;
  limits:ConversationLimits;supportedLocales:string[];scenarios:string[];levels:string[];
}
export interface ConversationTurn {
  locale:string;level:string;scenario:string;messages:ConversationMessage[];profile:ConversationProfile;rate:number;
}
export interface ConversationReply {text:string;locale:string;profile:ConversationProfile}
export const CONVERSATION_LIMITS:ConversationLimits={maxMessages:13,maxMessageChars:500,maxHistoryChars:3500,maxJsonBytes:24576,maxOutputChars:700};
const PROFILES=['quality','fast'] as const;
const record=(x:unknown):x is Record<string,unknown>=>Boolean(x&&typeof x==='object'&&!Array.isArray(x));
const textOrNull=(x:unknown):string|null=>typeof x==='string'&&x.trim()?x.trim().slice(0,500):null;
const length=(value:string)=>Array.from(value).length;
const abortError=(signal?:AbortSignal)=>signal?.reason??new DOMException('Диалог остановлен.','AbortError');
export class ConversationApiError extends Error {
  readonly status:number;readonly code:string;
  constructor(status:number,code:string,message:string){super(message);this.name='ConversationApiError';this.status=status;this.code=code;}
}
const invalid=(message='Некорректный ответ локальной модели.')=>new ConversationApiError(502,'invalid_response',message);
function wireStrings(value:unknown):string[]{
  if(!Array.isArray(value)||!value.length||value.length>60||value.some(item=>typeof item!=='string'||!item.trim()||item.length>100))throw invalid('Сервер не предоставил параметры диалога.');
  return [...new Set(value as string[])];
}
export function parseConversationStatus(value:unknown):ConversationStatus {
  if(!record(value)||value.engine!=='llama.cpp'||typeof value.available!=='boolean'||!record(value.profiles)||!record(value.limits))throw invalid('Сервер не предоставил состояние модели.');
  const rawProfiles=value.profiles;const rawLimits=value.limits;
  const profiles=Object.fromEntries(PROFILES.map(key=>{
    const p=rawProfiles[key];
    if(!record(p)||typeof p.available!=='boolean')throw invalid('Неизвестный профиль модели.');
    return [key,{available:p.available,model:textOrNull(p.model),ready:p.ready===true||p.loaded===true,reason:textOrNull(p.reason)}];
  })) as Record<ConversationProfile,ConversationProfileStatus>;
  const limits=Object.fromEntries(Object.entries(CONVERSATION_LIMITS).map(([key,fallback])=>{
    const actual=rawLimits[key];
    if(!Number.isInteger(actual)||Number(actual)<1)throw invalid('Некорректные лимиты локальной модели.');
    return [key,Math.min(fallback,Number(actual))];
  })) as unknown as ConversationLimits;
  const supportedLocales=wireStrings(value.supportedLocales).filter(locale=>Boolean(normalizeSpeechLocale(locale)));
  if(!supportedLocales.length)throw invalid('Нет поддерживаемых языков диалога.');
  return {available:value.available&&PROFILES.some(profile=>profiles[profile].available),
    engine:'llama.cpp',profiles,limits,supportedLocales,
    scenarios:wireStrings(value.scenarios),levels:wireStrings(value.levels)};
}
function combinedSignal(signal:AbortSignal|undefined,ms:number){return signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);}
async function errorResponse(response:Response):Promise<ConversationApiError>{
  const fallback=response.status===503?'Локальная модель диалога пока недоступна.':response.status===429?'Модель занята. Повторите попытку немного позже.':`Сервис диалога не подтвердил запрос (HTTP ${response.status}).`;
  try{
    const body:unknown=await response.json();
    if(record(body)&&record(body.detail))return new ConversationApiError(response.status,textOrNull(body.detail.code)??'request_failed',textOrNull(body.detail.message)??fallback);
  }catch{/* proxy or empty response */}
  return new ConversationApiError(response.status,'request_failed',fallback);
}
async function request(path:string,options:RequestInit,signal:AbortSignal|undefined,ms:number):Promise<Response>{
  if(signal?.aborted)throw abortError(signal);
  let response:Response;
  try{response=await fetch('/api/conversation/'+path,{...options,signal:combinedSignal(signal,ms),cache:'no-store',credentials:'same-origin'});}
  catch(error){
    if(signal?.aborted)throw abortError(signal);
    throw new ConversationApiError(0,'network',error instanceof Error&&error.name==='TimeoutError'?'Модель не ответила вовремя.':'Не удалось соединиться с локальной моделью диалога.');
  }
  await throwIfAiRefusal(response);
  if(!response.ok)throw await errorResponse(response);
  return response;
}
export async function getConversationStatus(signal?:AbortSignal):Promise<ConversationStatus>{
  // During a cold integrity check all tabs share one verification, not one multi-GB
  // disk scan each. Retry only that specific GET, never a generation or a refusal.
  const budget=combinedSignal(signal,60_000);
  for(let attempt=0;;attempt++){
    let response:Response;
    try{response=await request('status',{method:'GET'},budget,60_000);}
    catch(error){
      if(!(error instanceof ConversationApiError)||error.status!==503||error.code!=='ai_verifying'||attempt>=12)throw error;
      await new Promise<void>((resolve,reject)=>{
        if(budget.aborted){reject(abortError(budget));return;}
        const stop=()=>{clearTimeout(timer);reject(abortError(budget));};
        const timer=setTimeout(()=>{budget.removeEventListener('abort',stop);resolve();},Math.min(4000,1000*(attempt+1)));
        budget.addEventListener('abort',stop,{once:true});
      });
      continue;
    }
    try{return parseConversationStatus(await response.json());}catch(error){if(error instanceof ConversationApiError)throw error;throw invalid();}
  }
}
export async function warmupConversation(profile:ConversationProfile,signal?:AbortSignal):Promise<ConversationStatus>{
  if(!PROFILES.includes(profile))throw new ConversationApiError(422,'invalid_profile','Неизвестный профиль модели.');
  const response=await request('warmup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profile})},signal,180_000);
  // An HTTP success alone does not establish model readiness.
  try{return parseConversationStatus(await response.json());}catch(error){if(error instanceof ConversationApiError)throw error;throw invalid();}
}
export function resolveConversationLocale(locale:string,supported:readonly string[]):string|null {
  const canonical=normalizeSpeechLocale(locale);
  if(!canonical)return null;
  return supported.find(value=>normalizeSpeechLocale(value)===canonical)??supported.find(value=>speechLanguage(value)===speechLanguage(canonical))??null;
}
export function resolveConversationLevel(level:string|undefined,supported:readonly string[]):string {
  const exact=supported.find(value=>value.toLowerCase()===level?.trim().toLowerCase());
  if(exact)return exact;
  const hsk=level?.match(/HSK\s*([1-6])/i);
  if(hsk){
    const normalized='HSK '+hsk[1];
    const found=supported.find(value=>value.replace(/\s+/g,'').toLowerCase()===normalized.replace(/\s+/g,'').toLowerCase());
    if(found)return found;
    const equivalent=['A1','A2','B1','B2','C1','C2'][Number(hsk[1])-1];
    if(supported.includes(equivalent))return equivalent;
  }
  if(level==='A0'&&supported.includes('A1'))return 'A1';
  return supported.includes('A1')?'A1':supported[0]??'A1';
}
/** Keep alternating, whole recent turns; never truncate message contents to hide invalid history. */
export function trimConversationHistory(messages:readonly ConversationMessage[],limits:ConversationLimits=CONVERSATION_LIMITS):ConversationMessage[]{
  const copy=messages.map(message=>({role:message.role,content:message.content.trim()}));
  if(!copy.length)return copy;
  if(copy.at(-1)?.role!=='user')throw new ConversationApiError(422,'invalid_history','Последнее сообщение должно быть ответом ученика.');
  for(let i=0;i<copy.length;i++){
    const message=copy[i];
    if((message.role!=='user'&&message.role!=='assistant')||!message.content||length(message.content)>(message.role==='assistant'?limits.maxOutputChars:limits.maxMessageChars)||i>0&&copy[i-1].role===message.role)
      throw new ConversationApiError(422,'invalid_history','Проверьте длину и порядок сообщений диалога.');
  }
  // An old opening greeting is not a two-message turn. Remove it first if needed.
  while(copy.length>limits.maxMessages||copy.reduce((total,x)=>total+length(x.content),0)>limits.maxHistoryChars){
    if(copy.length<=1)throw new ConversationApiError(422,'history_limit','Сообщение превышает допустимую длину диалога.');
    copy.splice(0,copy[0].role==='assistant'?1:2);
  }
  return copy;
}

interface SseOptions {signal?:AbortSignal;maxOutputChars?:number;onDelta?:(text:string)=>void;locale:string;profile:ConversationProfile}
/** Explicit event framing, bounded streaming UTF-8, strict terminal protocol. No final reply without a successful end event. */
export async function readConversationStream(stream:ReadableStream<Uint8Array>,options:SseOptions):Promise<ConversationReply>{
  const reader=stream.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const maxOutput=Math.max(1,Math.min(CONVERSATION_LIMITS.maxOutputChars,options.maxOutputChars??CONVERSATION_LIMITS.maxOutputChars));
  let buffer='',eventName='',data:string[]=[],bytes=0,eventCount=0,partial='',reply:ConversationReply|null=null,serverError:ConversationApiError|AiRefusalError|null=null,ended=false;
  let released=0;
  const abort=()=>{void reader.cancel(abortError(options.signal)).catch(()=>{});};
  if(options.signal?.aborted){abort();reader.releaseLock();throw abortError(options.signal);}
  options.signal?.addEventListener('abort',abort,{once:true});
  function dispatch(){
    if(!eventName&&!data.length)return;
    const event=eventName;const payload=data.join('\n');eventName='';data=[];
    if(++eventCount>3000||ended||!event||!payload)throw invalid('Нарушена последовательность событий модели.');
    let parsed:unknown;try{parsed=JSON.parse(payload);}catch{throw invalid('Некорректное событие потока модели.');}
    if(!record(parsed))throw invalid();
    if(event==='delta'){
      if(reply||serverError||typeof parsed.text!=='string'||!parsed.text||length(partial)+length(parsed.text)>maxOutput)throw invalid('Локальная модель превысила лимит или нарушила порядок ответа.');
      // The new server only marks deltas reviewed after the whole reply was screened.
      // A stale/legacy server must not feed unchecked fragments into the screen or speech queue.
      partial+=parsed.text;
      if(parsed.reviewed===true&&released===partial.length-parsed.text.length){released=partial.length;options.onDelta?.(parsed.text);}
      return;
    }
    if(event==='done'){
      const locale=typeof parsed.locale==='string'?normalizeSpeechLocale(parsed.locale):null;
      if(reply||serverError||!locale||speechLanguage(locale)!==speechLanguage(options.locale)||parsed.profile!==options.profile||typeof parsed.text!=='string'||!parsed.text.trim()||length(parsed.text)>maxOutput||parsed.text.trim()!==partial.trim())throw invalid('Финальный ответ модели не соответствует потоку.');
      if(parsed.reviewed!==true)throw invalid('Сервер не подтвердил проверку ответа. Обновите сервер SPRIQ и повторите запрос.');
      reply={text:parsed.text.trim(),locale,profile:options.profile};return;
    }
    if(event==='error'){
      if(reply||serverError||typeof parsed.code!=='string'||typeof parsed.message!=='string')throw invalid();
      serverError=readAiRefusal(parsed)??new ConversationApiError(503,parsed.code.slice(0,100),parsed.message.slice(0,500)||'Локальная модель остановила ответ.');return;
    }
    if(event==='end'){
      if(typeof parsed.ok!=='boolean'||(parsed.ok?!reply||serverError:!serverError||reply))throw invalid('Модель не подтвердила завершение ответа.');
      ended=true;return;
    }
    throw invalid('Неизвестный тип события модели.');
  }
  function line(raw:string){
    const value=raw.endsWith('\r')?raw.slice(0,-1):raw;
    if(!value){dispatch();return;}
    if(value.startsWith(':'))return; // optional local keepalive
    const separator=value.indexOf(':');
    const field=separator<0?value:value.slice(0,separator);
    const contents=separator<0?'':value.slice(separator+1).replace(/^ /,'');
    if(field==='event'){if(eventName)throw invalid();eventName=contents;}
    else if(field==='data'){data.push(contents);if(data.length>32||data.join('').length>12_000)throw invalid('Превышен размер события модели.');}
    else if(field!=='id'&&field!=='retry')throw invalid('Некорректное поле потока модели.');
  }
  try{
    while(!ended){
      if(options.signal?.aborted)throw abortError(options.signal);
      const result=await reader.read();
      if(options.signal?.aborted)throw abortError(options.signal);
      if(result.done){buffer+=decoder.decode();if(buffer)throw invalid('Поток модели оборвался.');break;}
      bytes+=result.value.byteLength;if(bytes>256_000)throw invalid('Поток модели превысил допустимый размер.');
      buffer+=decoder.decode(result.value,{stream:true});
      let newline=buffer.indexOf('\n');
      while(newline>=0){const value=buffer.slice(0,newline);buffer=buffer.slice(newline+1);line(value);newline=buffer.indexOf('\n');}
      if(buffer.length>12_000)throw invalid('Превышен размер строки потока модели.');
    }
    if(!ended||eventName||data.length||buffer.trim())throw invalid('Поток модели завершился без подтверждения.');
    if(serverError)throw serverError;
    if(!reply)throw invalid();
    if(released<partial.length)options.onDelta?.(partial.slice(released));
    return reply;
  }catch(error){
    if(options.signal?.aborted)throw abortError(options.signal);
    if(error instanceof ConversationApiError||error instanceof AiRefusalError)throw error;
    throw invalid('Не удалось прочитать поток локальной модели.');
  }finally{
    options.signal?.removeEventListener('abort',abort);
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
export async function requestConversationTurn(turn:ConversationTurn,options:{signal?:AbortSignal;limits?:ConversationLimits;onDelta?:(text:string)=>void}={}):Promise<ConversationReply>{
  const limits=options.limits??CONVERSATION_LIMITS;
  const locale=normalizeSpeechLocale(turn.locale);
  if(!locale||!PROFILES.includes(turn.profile)||!turn.scenario||!turn.level)throw new ConversationApiError(422,'invalid_config','Выберите параметры диалога.');
  const messages=trimConversationHistory(turn.messages,limits);
  const payload=JSON.stringify({...turn,locale:turn.locale,messages,rate:clampSpeechRate(turn.rate)});
  if(new TextEncoder().encode(payload).byteLength>limits.maxJsonBytes)throw new ConversationApiError(413,'history_limit','Диалог превысил допустимый объём.');
  const signal=combinedSignal(options.signal,240_000);
  const response=await request('turn',{method:'POST',headers:{'Content-Type':'application/json','Accept':'text/event-stream'},body:payload},signal,240_000);
  if(!response.headers.get('content-type')?.toLowerCase().startsWith('text/event-stream')||!response.body){
    await response.body?.cancel().catch(()=>{});throw invalid('Сервер не вернул поток модели.');
  }
  try{return await readConversationStream(response.body,{signal,maxOutputChars:limits.maxOutputChars,locale,profile:turn.profile,onDelta:options.onDelta});}
  catch(error){if(!options.signal?.aborted&&signal.aborted&&signal.reason instanceof Error&&signal.reason.name==='TimeoutError')throw new ConversationApiError(0,'timeout','Локальная модель не завершила ответ вовремя.');throw error;}
}
