/**
 * Single owner for speech playback across English and the other language courses.
 * A new request cancels the previous request, its audio/utterance, and all stale callbacks.
 * Only actual playback completion is a success. Network failure can choose an explicit LOCAL browser voice.
 */
import {
  clampSpeechRate, getSpeechStatus, invalidateSpeechStatus, normalizeSpeechLocale,
  SPEECH_TEXT_LIMIT, speechLanguage, synthesizeSpeech,
  type SpeechAudio, type SpeechStatus, type SpeechTtsVoice,
} from './speechApi.ts';

export type SpeechPlaybackPhase='idle'|'loading'|'playing'|'ended'|'error';
export type SpeechPlaybackSource='piper'|'browser'|null;
export interface SpeechPlaybackState {
  phase:SpeechPlaybackPhase;
  source:SpeechPlaybackSource;
  locale:string|null;          // actual speaking voice, not just the requested accent
  requestedLocale:string|null;
  voice:string|null;
  error:string|null;
}
interface VoiceChoice { key:string; voice:SpeechTtsVoice }
interface CallbackPair {onEnd?:()=>void;onError?:(reason:string)=>void}
export interface SpeechPlaybackOptions {
  /** Prevent another feature replacing this job from advancing its queue. */
  owner?:symbol;
  onCancel?:()=>void;
  /** Private conversational speech is deliberately not retained in the reusable WAV cache. */
  cache?:boolean;
}
interface AudioHandle {audio:HTMLAudioElement;url:string}
interface NativeHandle {synthesis:SpeechSynthesis;utterance:SpeechSynthesisUtterance}
interface Job {
  phrase:string; asked:string; rate:number; controller:AbortController;
  callbacks:CallbackPair; options:SpeechPlaybackOptions; audio:AudioHandle|null; native:NativeHandle|null;
}
const IDLE:SpeechPlaybackState=Object.freeze({phase:'idle',source:null,locale:null,requestedLocale:null,voice:null,error:null});
let state:SpeechPlaybackState=IDLE;
let active:Job|null=null;
const subscribers=new Set<()=>void>();
// Only reusable local WAV bytes, never object URLs or remote voices. Keep a small, short-lived memory cache.
const audioCache=new Map<string,{audio:SpeechAudio;until:number}>();
const MAX_AUDIO_CACHE_BYTES=8*1024*1024;
export function clearSpeechPlaybackCache():void {audioCache.clear();}
function getCachedAudio(key:string):SpeechAudio|undefined {
  const cached=audioCache.get(key);
  if(!cached)return undefined;
  audioCache.delete(key);
  if(cached.until<=Date.now())return undefined;
  audioCache.set(key,cached);return cached.audio;
}
function rememberAudio(key:string,audio:SpeechAudio):void {
  if(audio.blob.size>MAX_AUDIO_CACHE_BYTES)return;
  for(const [k,v] of audioCache)if(v.until<=Date.now())audioCache.delete(k);
  audioCache.delete(key);audioCache.set(key,{audio,until:Date.now()+120_000});
  while(audioCache.size>12||[...audioCache.values()].reduce((total,v)=>total+v.audio.blob.size,0)>MAX_AUDIO_CACHE_BYTES){const eldest=audioCache.keys().next().value;if(eldest===undefined)break;audioCache.delete(eldest);}
}
export const getSpeechPlaybackState=()=>state;
export function subscribeSpeechPlayback(listener:()=>void):()=>void {
  subscribers.add(listener);return()=>subscribers.delete(listener);
}
function setState(next:SpeechPlaybackState):void {
  if(next.phase===state.phase&&next.source===state.source&&next.locale===state.locale&&next.requestedLocale===state.requestedLocale&&next.voice===state.voice&&next.error===state.error)return;
  state=Object.freeze(next);
  for(const listener of [...subscribers]){try{listener();}catch{/* one view cannot interrupt the player's lifecycle */}}
}
const live=(job:Job)=>active===job&&!job.controller.signal.aborted;
function progress(job:Job,phase:SpeechPlaybackPhase,source:SpeechPlaybackSource,locale:string|null,voice:string|null,error:string|null=null) {
  if(live(job))setState({phase,source,locale,requestedLocale:job.asked,voice,error});
}
const abortError=(job:Job)=>job.controller.signal.reason??new DOMException('Озвучка остановлена','AbortError');
function checkLive(job:Job):void {if(!live(job))throw abortError(job);}

function releaseAudio(job:Job,handle:AudioHandle) {
  if(job.audio!==handle)return;
  job.audio=null;
  const {audio,url}=handle;
  audio.onended=null;audio.onerror=null;
  try {audio.pause();audio.removeAttribute('src');audio.load();}catch{/* resource still revoked */}
  URL.revokeObjectURL(url);
}
function releaseNative(job:Job,handle:NativeHandle,cancel:boolean) {
  if(job.native!==handle)return;
  job.native=null;
  handle.utterance.onstart=null;handle.utterance.onend=null;handle.utterance.onerror=null;
  if(cancel)try{handle.synthesis.cancel();}catch{/* no stale callbacks */}
}
function clean(job:Job,cancelNative:boolean) {
  if(job.audio)releaseAudio(job,job.audio);
  if(job.native)releaseNative(job,job.native,cancelNative);
}
/** Close before aborting: synchronous abort/error callbacks cannot complete a cancelled playlist. */
function cancelJob(job:Job,notify=true) {
  if(active===job)active=null;
  job.controller.abort();
  clean(job,true);
  if(notify){try{job.options.onCancel?.();}catch{/* cancellation is not a consumer failure */}}
}
export function stopSpeechPlayback(owner?:symbol):void {
  if(owner!==undefined&&active?.options.owner!==owner)return;
  if(active)cancelJob(active);
  setState(IDLE);
}

/** Split on a sentence or word boundary where possible. Count Unicode characters like Python len(). */
export function splitSpeechText(text:string,maxChars=SPEECH_TEXT_LIMIT):string[] {
  const size=Number.isFinite(maxChars)?Math.max(1,Math.min(SPEECH_TEXT_LIMIT,Math.floor(maxChars))):SPEECH_TEXT_LIMIT;
  const chars=Array.from(text.trim());
  const parts:string[]=[];
  let offset=0;
  while(offset<chars.length){
    let end=Math.min(chars.length,offset+size);
    if(end<chars.length){
      const earliest=offset+Math.max(1,Math.floor(size*.55));
      let boundary=-1;
      for(let i=end-1;i>=earliest-1;i--){if(/[.!?;。！？；\n]/u.test(chars[i])){boundary=i+1;break;}}
      if(boundary<0){for(let i=end-1;i>=earliest-1;i--){if(/\s/u.test(chars[i])){boundary=i+1;break;}}}
      if(boundary>offset)end=boundary;
    }
    const part=chars.slice(offset,end).join('').trim();
    if(part)parts.push(part);
    offset=end;
    while(offset<chars.length&&/\s/u.test(chars[offset]))offset++;
  }
  return parts;
}

/** Prefer the requested neural mapping, then any explicitly available voice of the same language. */
export function chooseNeuralVoice(status:SpeechStatus,requested:string):VoiceChoice|null {
  const base=speechLanguage(requested);
  if(!base)return null;
  const suitable=(voice:SpeechTtsVoice|undefined):voice is SpeechTtsVoice=>Boolean(voice?.available&&voice.locale&&speechLanguage(voice.locale)===base);
  const exact=status.tts[requested];
  if(suitable(exact))return {key:requested,voice:exact};
  for(const [key,voice] of Object.entries(status.tts)){
    if(speechLanguage(key)===base&&suitable(voice))return {key,voice};
  }
  return null;
}
/** Remote/cloud and unclassified voices must never become the implicit fallback. */
export function selectLocalVoice(voices:readonly SpeechSynthesisVoice[],requested:string):SpeechSynthesisVoice|null {
  const base=speechLanguage(requested);
  if(!base)return null;
  const candidates=voices.filter(voice=>voice.localService===true&&speechLanguage(voice.lang)===base);
  const exact=candidates.find(v=>normalizeSpeechLocale(v.lang)?.toLowerCase()===requested.toLowerCase());
  if(exact)return exact;
  if(base==='zh'){
    const traditional=/\b(TW|HK|Hant)\b/i.test(requested);
    const script=candidates.find(v=>traditional?/\b(TW|HK|Hant)\b/i.test(v.lang):/\b(CN|SG|Hans)\b/i.test(v.lang));
    if(script)return script;
  }
  return candidates.find(v=>v.default)??candidates[0]??null;
}
function readableError(error:unknown):string {
  return error instanceof Error&&error.message?error.message:'Не удалось воспроизвести речь.';
}
function playbackError(error:unknown):Error {
  if(error instanceof Error&&error.name==='NotAllowedError')return new Error('Браузер заблокировал воспроизведение. Нажмите кнопку озвучки ещё раз.');
  return new Error('Не удалось запустить WAV-аудио. Проверьте устройство вывода звука.');
}
function playbackLimit(text:string):number {
  return Math.max(30_000,Array.from(text).length*350+15_000);
}
/** Attach terminal listeners before calling play(), and wait for actual ended. */
function playWav(job:Job,meta:SpeechAudio,locale:string,voice:string|null,phrase:string):Promise<void> {
  checkLive(job);
  if(typeof window.Audio!=='function')return Promise.reject(new Error('В этом браузере нет аудиопроигрывателя.'));
  const audio=new window.Audio();
  const url=URL.createObjectURL(meta.blob);
  const handle={audio,url};
  job.audio=handle;
  return new Promise<void>((resolve,reject)=>{
    let settled=false;
    let timer:ReturnType<typeof setTimeout>;
    const signal=job.controller.signal;
    const finish=(error?:unknown)=>{
      if(settled)return;
      settled=true;clearTimeout(timer);signal.removeEventListener('abort',onAbort);
      releaseAudio(job,handle);
      if(error!==undefined)reject(error);else resolve();
    };
    const onAbort=()=>finish(abortError(job));
    if(signal.aborted){finish(abortError(job));return;}
    signal.addEventListener('abort',onAbort,{once:true});
    timer=setTimeout(()=>finish(new Error('Аудио не начало воспроизводиться вовремя. Повторите попытку.')),14_000);
    audio.onended=()=>finish();
    audio.onerror=()=>finish(new Error('Не удалось воспроизвести WAV-аудио.'));
    try {
      audio.src=url;
      void Promise.resolve(audio.play()).then(()=>{
        if(settled||!live(job))return;
        clearTimeout(timer);
        timer=setTimeout(()=>finish(new Error('Воспроизведение не завершилось. Повторите попытку.')),playbackLimit(phrase));
        progress(job,'playing','piper',locale,voice);
      }).catch(e=>finish(playbackError(e)));
    } catch (error){finish(playbackError(error));}
  });
}

function synthesis():SpeechSynthesis|null {
  if(typeof window==='undefined'||typeof window.SpeechSynthesisUtterance!=='function')return null;
  try{return window.speechSynthesis??null;}catch{return null;}
}
function voiceList(synth:SpeechSynthesis):SpeechSynthesisVoice[]{
  try{return synth.getVoices();}catch{return [];}
}
async function waitForLocalVoice(synth:SpeechSynthesis,job:Job):Promise<SpeechSynthesisVoice> {
  checkLive(job);
  const existing=selectLocalVoice(voiceList(synth),job.asked);
  if(existing)return existing;
  return new Promise((resolve,reject)=>{
    const signal=job.controller.signal;
    let timer:ReturnType<typeof setTimeout>;
    let settled=false;
    const cleanup=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);if(typeof synth.removeEventListener==='function')synth.removeEventListener('voiceschanged',changed);};
    const end=(voice:SpeechSynthesisVoice|null,error?:unknown)=>{if(settled)return;settled=true;cleanup();if(voice)resolve(voice);else reject(error??new Error('Нет подходящего локального голоса. Установите речевую модель Spriq или локальный голос системы.'));};
    const changed=()=>{const v=selectLocalVoice(voiceList(synth),job.asked);if(v)end(v);};
    const abort=()=>end(null,abortError(job));
    if(signal.aborted){abort();return;}
    signal.addEventListener('abort',abort,{once:true});
    if(typeof synth.addEventListener==='function')synth.addEventListener('voiceschanged',changed);
    timer=setTimeout(()=>end(selectLocalVoice(voiceList(synth),job.asked)),1400);
    changed();
  });
}

function playNativeChunk(job:Job,synth:SpeechSynthesis,voice:SpeechSynthesisVoice,phrase:string):Promise<void> {
  checkLive(job);
  const actual=normalizeSpeechLocale(voice.lang)??voice.lang;
  const utterance=new window.SpeechSynthesisUtterance(phrase);
  utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=job.rate;
  const handle={synthesis:synth,utterance};
  job.native=handle;
  progress(job,'loading','browser',actual,voice.name);
  return new Promise((resolve,reject)=>{
    let settled=false;
    let timer:ReturnType<typeof setTimeout>;
    const signal=job.controller.signal;
    const finish=(error?:unknown)=>{
      if(settled)return;
      settled=true;clearTimeout(timer);signal.removeEventListener('abort',onAbort);
      releaseNative(job,handle,error!==undefined);
      if(error!==undefined)reject(error);else resolve();
    };
    const onAbort=()=>finish(abortError(job));
    if(signal.aborted){finish(abortError(job));return;}
    signal.addEventListener('abort',onAbort,{once:true});
    timer=setTimeout(()=>finish(new Error('Системный локальный голос не запустился. Повторите попытку.')),12_000);
    utterance.onstart=()=>{
      if(settled||!live(job))return;
      clearTimeout(timer);timer=setTimeout(()=>finish(new Error('Системная озвучка не завершилась.')),playbackLimit(phrase));
      progress(job,'playing','browser',actual,voice.name);
    };
    utterance.onend=()=>finish();
    utterance.onerror=event=>finish(new Error(event.error==='not-allowed'?'Браузер заблокировал системную озвучку. Нажмите кнопку ещё раз.':'Системный локальный голос не смог озвучить текст.'));
    try{synth.speak(utterance);}catch(error){finish(error);}
  });
}
async function nativeRemainder(job:Job,remaining:string[]):Promise<{locale:string;voice:string}> {
  const synth=synthesis();
  if(!synth)throw new Error('Локальная нейромодель недоступна, а браузер не поддерживает системные голоса. Текст остаётся доступен.');
  const voice=await waitForLocalVoice(synth,job);
  checkLive(job);
  for(const part of remaining){
    for(const chunk of splitSpeechText(part,220)){
      checkLive(job);await playNativeChunk(job,synth,voice,chunk);
    }
  }
  return {locale:normalizeSpeechLocale(voice.lang)??voice.lang,voice:voice.name};
}
function endJob(job:Job,source:SpeechPlaybackSource,locale:string|null,voice:string|null) {
  if(!live(job))return;
  active=null;clean(job,false);
  setState({phase:'ended',source,locale,requestedLocale:job.asked,voice,error:null});
  try{job.callbacks.onEnd?.();}catch{/* consumer error is not playback failure */}
}
function failJob(job:Job,error:unknown) {
  if(!live(job))return;
  const reason=readableError(error);
  const previous=state;
  cancelJob(job,false);
  setState({phase:'error',source:previous.source,locale:previous.locale,requestedLocale:job.asked,voice:previous.voice,error:reason});
  try{job.callbacks.onError?.(reason);}catch{/* consumer error is not playback failure */}
}
async function execute(job:Job) {
  let status:SpeechStatus|null=null;
  try{status=await getSpeechStatus(job.controller.signal);}catch{/* confirmed local voice may still be available */}
  checkLive(job);
  let candidate=status?chooseNeuralVoice(status,job.asked):null;
  const chunks=splitSpeechText(job.phrase,status?.maxTextChars??SPEECH_TEXT_LIMIT);
  let lastLocale:string|null=null,lastVoice:string|null=null;
  for(let i=0;i<chunks.length;i++){
    checkLive(job);
    if(!candidate){
      const native=await nativeRemainder(job,chunks.slice(i));
      endJob(job,'browser',native.locale,native.voice);return;
    }
    progress(job,'loading','piper',candidate.voice.locale,candidate.voice.voice);
    let response:SpeechAudio;
    try{
      const cacheKey=JSON.stringify([candidate.key,candidate.voice.locale,candidate.voice.model,candidate.voice.voice,job.rate,chunks[i]]);
      const recent=job.options.cache===false?undefined:getCachedAudio(cacheKey);
      response=recent??await synthesizeSpeech(chunks[i],candidate.key,job.rate,job.controller.signal);
      checkLive(job);
      if(!recent&&job.options.cache!==false)rememberAudio(cacheKey,response);
    }
    catch{
      checkLive(job);
      invalidateSpeechStatus();
      candidate=null;
      // Do not skip a failed chunk. Switch the current chunk and all remaining text to a local voice.
      const native=await nativeRemainder(job,chunks.slice(i));
      endJob(job,'browser',native.locale,native.voice);return;
    }
    checkLive(job);
    lastLocale=response.locale??candidate.voice.locale;
    lastVoice=response.voice??candidate.voice.voice;
    if(!lastLocale||speechLanguage(lastLocale)!==speechLanguage(job.asked))throw new Error('Не удалось подтвердить язык выбранного голоса.');
    // Playback-policy or audio-device failure is not a successful utterance and must not advance a dialogue.
    await playWav(job,response,lastLocale,lastVoice,chunks[i]);
  }
  endJob(job,'piper',lastLocale,lastVoice);
}

/** True means accepted for async playback, NOT played, completed, or graded. */
export function startSpeechPlayback(text:string,locale:string,rate=1,onEnd?:()=>void,onError?:(reason:string)=>void,options:SpeechPlaybackOptions={}):boolean {
  const phrase=typeof text==='string'?text.trim():'';
  const asked=typeof locale==='string'?normalizeSpeechLocale(locale):null;
  if(typeof window==='undefined'||!phrase||!asked||(!window.Audio&&!synthesis())){
    stopSpeechPlayback();
    setState({phase:'error',source:null,locale:null,requestedLocale:asked,voice:null,error:'Нет текста, поддерживаемого языка или средства озвучки.'});
    return false;
  }
  const speed=clampSpeechRate(rate);
  if(active&&active.phrase===phrase&&active.asked===asked&&active.rate===speed&&active.options.owner===options.owner&&active.options.cache===options.cache){
    // Repeated clicks while loading/playing must not issue a duplicate request.
    // The latest caller owns completion; a previous playlist cannot be advanced by the newer click.
    active.callbacks={onEnd,onError};active.options=options;
    return true;
  }
  if(active)cancelJob(active);
  const job:Job={phrase,asked,rate:speed,controller:new AbortController(),callbacks:{onEnd,onError},options,audio:null,native:null};
  active=job;
  progress(job,'loading',null,null,null);
  void execute(job).catch(error=>failJob(job,error));
  return true;
}
