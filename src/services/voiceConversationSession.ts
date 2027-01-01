import {isAiRefusalError} from './aiRefusal.ts';
/** Single conversation session. Ephemeral transcript; mic, streaming and playback share a cancel boundary. */
import {
  CONVERSATION_LIMITS, getConversationStatus, requestConversationTurn, resolveConversationLevel,
  resolveConversationLocale, warmupConversation,
  type ConversationMessage,type ConversationProfile,type ConversationStatus,
} from './conversationApi.ts';
import { getSpeechStatus,speechLanguage,transcribeSpeech,normalizeSpeechLocale,clampSpeechRate,type SpeechStatus } from './speechApi.ts';
import { beginPronunciationRecording,MIN_PRONUNCIATION_SECONDS,type PronunciationRecorder } from './pronunciationRecorder.ts';
import { chooseNeuralVoice,getSpeechPlaybackState,selectLocalVoice,startSpeechPlayback,stopSpeechPlayback,subscribeSpeechPlayback,type SpeechPlaybackSource } from './speechPlayback.ts';

export type VoiceConversationPhase='idle'|'warming'|'connecting'|'permission'|'listening'|'transcribing'|'review'|'thinking'|'speaking'|'error';
export interface VoiceConversationState {
  phase:VoiceConversationPhase;status:ConversationStatus|null;statusLoading:boolean;
  speechStatus:SpeechStatus|null;messages:ConversationMessage[];partial:string;draft:string;
  scenario:string;level:string;profile:ConversationProfile;rate:number;autoTurn:boolean;voiceEnabled:boolean;
  error:string|null;refused:boolean;voiceError:string|null;notice:string|null;micAvailable:boolean;micDuration:number;micRms:number;requestingMic:boolean;
  playing:boolean;audioLoading:boolean;playbackSource:SpeechPlaybackSource;playbackLocale:string|null;playbackVoice:string|null;
  activeModel:string|null;ttsAvailable:boolean;ttsLocale:string|null;ttsVoice:string|null;ttsSource:SpeechPlaybackSource;
}
interface TurnOperation {controller:AbortController;committed:ConversationMessage[];pendingUser:string;finished:boolean}
interface AudioQueue {id:number;chunks:string[];tail:string;cancelled:boolean;inFlight:boolean;finished:boolean}
const count=(s:string)=>Array.from(s).length;
const message=(error:unknown,fallback:string)=>error instanceof Error&&error.message?error.message:fallback;
const isHidden=()=>typeof document!=='undefined'&&document.visibilityState==='hidden';
const supportedMic=()=>typeof navigator!=='undefined'&&Boolean(navigator.mediaDevices?.getUserMedia)&&typeof AudioContext!=='undefined';
const INITIAL_SCENARIO='daily';
const MAX_DISPLAY_MESSAGES=80;

/** A conservative end-of-turn detector: speech must have occurred before silence can send. */
export class VoiceTurnDetector {
  private floor=.004;
  private loudSince:number|null=null;
  private lastLoud:number|null=null;
  private heard=false;
  feed(rms:number,seconds:number):boolean{
    if(!Number.isFinite(rms)||!Number.isFinite(seconds)||seconds<0)return false;
    const floorThreshold=Math.max(.012,Math.min(.075,this.floor*3));
    if(rms>=floorThreshold){
      if(this.loudSince===null)this.loudSince=seconds;
      this.lastLoud=seconds;
      if(seconds-this.loudSince>=.1)this.heard=true;
    }else{
      if(!this.heard)this.floor=Math.min(.025,this.floor*.92+Math.max(0,rms)*.08);
      this.loudSince=null;
    }
    return this.heard&&this.lastLoud!==null&&seconds>=MIN_PRONUNCIATION_SECONDS&&seconds-this.lastLoud>=.8;
  }
}

/** Sentence boundaries let local TTS start before the model finishes its response.
 * Retain unfinished tails and avoid splitting decimal punctuation. */
export function extractConversationSentences(input:string,flush=false):{sentences:string[];tail:string}{
  const sentences:string[]=[];let start=0;
  for(let i=0;i<input.length;i++){
    const char=input[i], next=input[i+1];
    const cjk=/[。！？]/u.test(char);
    const western=/[.!?]/u.test(char)&&next!==undefined&&/\s/u.test(next);
    const newline=char==='\n'&&input.slice(start,i).trim().length>=20;
    if(!cjk&&!western&&!newline)continue;
    let end=i+1;
    while(end<input.length&&/["'”’」』】）)]/u.test(input[end]))end++;
    const sentence=input.slice(start,end).trim();
    if(sentence)sentences.push(sentence);
    start=end;i=end-1;
  }
  let tail=input.slice(start);
  if(flush&&tail.trim()){sentences.push(tail.trim());tail='';}
  return {sentences,tail};
}
function localVoice(locale:string){
  try{return typeof window!=='undefined'&&window.speechSynthesis?selectLocalVoice(window.speechSynthesis.getVoices(),locale):null;}catch{return null;}
}

/** Dependencies injectable for deterministic lifecycle tests; production uses the actual local APIs. */
export interface VoiceConversationDependencies {
  getStatus:typeof getConversationStatus;getSpeechStatus:typeof getSpeechStatus;
  warmup:typeof warmupConversation;turn:typeof requestConversationTurn;
  record:typeof beginPronunciationRecording;transcribe:typeof transcribeSpeech;
  play:typeof startSpeechPlayback;stop:typeof stopSpeechPlayback;
  getPlayback:typeof getSpeechPlaybackState;subscribePlayback:typeof subscribeSpeechPlayback;
  micSupported:()=>boolean;hidden:()=>boolean;
}
const defaultDependencies:VoiceConversationDependencies={
  getStatus:getConversationStatus,getSpeechStatus,warmup:warmupConversation,turn:requestConversationTurn,
  record:beginPronunciationRecording,transcribe:transcribeSpeech,play:startSpeechPlayback,stop:stopSpeechPlayback,
  getPlayback:getSpeechPlaybackState,subscribePlayback:subscribeSpeechPlayback,micSupported:supportedMic,hidden:isHidden,
};
export class VoiceConversationSession {
  private deps:VoiceConversationDependencies;
  private requestedLocale:string;
  private requestedLevel:string|undefined;
  private state:VoiceConversationState;
  private listeners=new Set<()=>void>();
  private active=false;
  private op:AbortController|null=null;
  private statusOp:AbortController|null=null;
  private turnOp:TurnOperation|null=null;
  private mic:PronunciationRecorder|null=null;
  private queue:AudioQueue|null=null;
  private nextQueue=0;
  private owner=Symbol('voice-conversation');
  private playbackUnsubscribe:(()=>void)|null=null;
  private lastMeter=0;
  private recordAuto=false;
  constructor(locale:string,level?:string,deps:VoiceConversationDependencies=defaultDependencies){
    this.deps=deps;this.requestedLocale=normalizeSpeechLocale(locale)??locale;this.requestedLevel=level;
    this.state={phase:'idle',status:null,statusLoading:false,speechStatus:null,messages:[],partial:'',draft:'',
      scenario:INITIAL_SCENARIO,level:level??'A1',profile:'quality',rate:1,autoTurn:false,voiceEnabled:true,
      error:null,refused:false,voiceError:null,notice:null,micAvailable:false,micDuration:0,micRms:0,requestingMic:false,
      playing:false,audioLoading:false,playbackSource:null,playbackLocale:null,playbackVoice:null,
      activeModel:null,ttsAvailable:false,ttsLocale:null,ttsVoice:null,ttsSource:null};
  }
  getSnapshot=()=>this.state;
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>this.listeners.delete(listener);};
  private update(patch:Partial<VoiceConversationState>){
    this.state={...this.state,...('error' in patch?{refused:false}:{}),...patch};
    for(const listener of [...this.listeners])listener();
  }
  private live(controller:AbortController){return this.active&&!this.deps.hidden()&&this.op===controller&&!controller.signal.aborted;}
  private visibility=()=>{
    if(this.deps.hidden()){this.interrupt();this.statusOp?.abort();this.statusOp=null;this.update({statusLoading:false});}
    else if(this.active)void this.refreshStatus();
  };
  private pagehide=()=>{this.interrupt();this.statusOp?.abort();this.statusOp=null;this.update({statusLoading:false});};
  private playbackState=()=>{
    const state=this.deps.getPlayback();
    if((this.state.phase==='permission'||this.state.phase==='listening')&&(state.phase==='loading'||state.phase==='playing')){
      this.interrupt();this.update({error:'Запись остановлена: началась другая озвучка. Повторите запись после её завершения.'});return;
    }
    if(!this.queue?.inFlight)return;
    this.update({playing:state.phase==='playing',audioLoading:state.phase==='loading',
      playbackSource:state.source,playbackLocale:state.locale,playbackVoice:state.voice});
  };
  activate=()=>{
    if(this.active)return;
    this.active=true;this.playbackUnsubscribe=this.deps.subscribePlayback(this.playbackState);
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',this.visibility);
    if(typeof window!=='undefined')window.addEventListener('pagehide',this.pagehide);
    if(!this.deps.hidden())void this.refreshStatus();
  };
  dispose=()=>{
    if(!this.active)return;
    this.interrupt();this.active=false;this.statusOp?.abort();this.statusOp=null;
    this.playbackUnsubscribe?.();this.playbackUnsubscribe=null;
    if(typeof document!=='undefined')document.removeEventListener('visibilitychange',this.visibility);
    if(typeof window!=='undefined')window.removeEventListener('pagehide',this.pagehide);
    this.update({statusLoading:false});
  };
  refreshStatus=async()=>{
    if(!this.active||this.deps.hidden())return;
    this.statusOp?.abort();
    const controller=new AbortController();this.statusOp=controller;
    this.update({statusLoading:true});
    const [conversation,speech]=await Promise.allSettled([this.deps.getStatus(controller.signal),this.deps.getSpeechStatus(controller.signal)]);
    if(!this.active||this.statusOp!==controller||controller.signal.aborted||this.deps.hidden())return;
    this.statusOp=null;
    const status=conversation.status==='fulfilled'?conversation.value:null;
    const speechStatus=speech.status==='fulfilled'?speech.value:null;
    const locale=resolveConversationLocale(this.requestedLocale,status?.supportedLocales??[]);
    const base=speechLanguage(this.requestedLocale);
    const profile=status?.profiles[this.state.profile].available?this.state.profile:status?.profiles.quality.available?'quality':status?.profiles.fast.available?'fast':this.state.profile;
    const neural=speechStatus?chooseNeuralVoice(speechStatus,this.requestedLocale):null;
    const native=neural?null:localVoice(this.requestedLocale);
    const nextLevel=status?resolveConversationLevel(status.levels.includes(this.state.level)?this.state.level:this.requestedLevel??this.state.level,status.levels):this.state.level;
    const availabilityError=conversation.status==='rejected'?message(conversation.reason,'Не удалось получить состояние локальной модели.'):null;
    this.update({status,statusLoading:false,speechStatus,profile,level:nextLevel,
      scenario:status&&status.scenarios.includes(this.state.scenario)?this.state.scenario:status?.scenarios[0]??this.state.scenario,
      micAvailable:Boolean(locale&&base&&speechStatus?.asr[base]?.available&&this.deps.micSupported()),
      ttsAvailable:Boolean(neural||native),ttsSource:neural?'piper':native?'browser':null,ttsVoice:neural?.voice.voice??native?.name??null,ttsLocale:neural?.voice.locale??native?.lang??null,
      activeModel:status?.profiles[profile].model??null,
      ...(availabilityError?{error:availabilityError}:this.state.phase==='idle'||this.state.phase==='error'?{error:null}:{}),
    });
  };
  setDraft=(draft:string)=>{this.update({draft,error:null,notice:null,...(this.state.phase==='error'?{phase:'review' as const}:{})});};
  setScenario=(scenario:string)=>{
    if(!this.state.status?.scenarios.includes(scenario)||scenario===this.state.scenario)return;
    this.clear();this.update({scenario});
  };
  setLevel=(level:string)=>{
    if(!this.state.status?.levels.includes(level)||level===this.state.level)return;
    this.clear();this.update({level});
  };
  setProfile=(profile:ConversationProfile)=>{
    if(!this.state.status?.profiles[profile]?.available||profile===this.state.profile)return;
    this.interrupt();this.update({profile,activeModel:this.state.status.profiles[profile].model,error:null});
  };
  setRate=(rate:number)=>this.update({rate:clampSpeechRate(rate)});
  setAutoTurn=(autoTurn:boolean)=>this.update({autoTurn});
  setVoiceEnabled=(voiceEnabled:boolean)=>{
    if(!voiceEnabled)this.stopQueue();
    this.update({voiceEnabled});
    if(this.state.phase==='speaking'&&!voiceEnabled)this.update({phase:'idle'});
  };
  private stopQueue(){
    const queue=this.queue;
    if(queue){queue.cancelled=true;queue.chunks=[];queue.tail='';this.queue=null;}
    this.deps.stop(this.owner);
    this.update({playing:false,audioLoading:false,playbackSource:null,playbackLocale:null,playbackVoice:null});
  }
  /** An incomplete streamed message is not committed to model context. Restore its learner draft. */
  interrupt=()=>{
    const operation=this.turnOp;
    this.op?.abort();this.op=null;this.turnOp=null;
    this.mic?.cancel();this.mic=null;this.recordAuto=false;
    this.stopQueue();
    if(operation&&!operation.finished)this.update({messages:operation.committed,draft:this.state.draft||operation.pendingUser});
    this.update({phase:this.state.draft.trim()?'review':'idle',partial:'',micDuration:0,micRms:0,requestingMic:false,error:null,voiceError:null,notice:null});
  };
  clear=()=>{
    this.interrupt();
    this.update({messages:[],partial:'',draft:'',phase:'idle',error:null,voiceError:null,notice:null});
  };
  private beginOperation(){
    this.interrupt();
    const controller=new AbortController();this.op=controller;
    return controller;
  }
  private ready():boolean{
    return Boolean(this.active&&!this.deps.hidden()&&this.state.status?.available&&this.state.status?.profiles[this.state.profile]?.available&&resolveConversationLocale(this.requestedLocale,this.state.status.supportedLocales));
  }
  warmup=async()=>{
    if(!this.ready()){this.update({error:'Выбранная локальная модель недоступна.',phase:'error'});return;}
    const controller=this.beginOperation();const profile=this.state.profile;
    this.update({phase:'warming',error:null});
    try{
      const status=await this.deps.warmup(profile,controller.signal);
      if(!this.live(controller))return;
      await this.refreshStatus();
      if(this.live(controller)){
        this.op=null;
        if(!status.profiles[profile].ready)this.update({phase:'error',error:status.profiles[profile].reason??'Модель не подтвердила готовность.'});
        else this.update({phase:this.state.draft?'review':'idle'});
      }
    }catch(error){if(this.live(controller)){this.op=null;this.update({phase:'error',error:message(error,'Модель не удалось подготовить.')});}}
  };
  start=async()=>{
    if(this.state.messages.length||this.turnOp||this.state.phase==='warming'||this.state.phase==='listening'||this.state.phase==='permission'||this.state.phase==='transcribing')return;
    await this.generate('');
  };
  sendText=async(text?:string)=>{
    const value=(text??this.state.draft).trim();
    const max=this.state.status?.limits.maxMessageChars??CONVERSATION_LIMITS.maxMessageChars;
    if(!value){this.update({error:'Введите или запишите ответ.'});return;}
    if(count(value)>max){this.update({error:`Ответ должен содержать не более ${max} символов.`});return;}
    if(this.state.phase==='permission'||this.state.phase==='listening'||this.state.phase==='transcribing')return;
    await this.generate(value);
  };
  private newQueue():AudioQueue{
    const queue={id:++this.nextQueue,chunks:[],tail:'',cancelled:false,inFlight:false,finished:false} as AudioQueue;
    this.queue=queue;return queue;
  }
  private feedQueue(queue:AudioQueue,delta:string,flush=false){
    if(this.queue!==queue||queue.cancelled||!this.state.voiceEnabled||!this.active||this.deps.hidden())return;
    const result=extractConversationSentences(queue.tail+delta,flush);
    queue.tail=result.tail;queue.chunks.push(...result.sentences);
    if(flush)queue.finished=true;
    this.pump(queue);
  }
  private pump(queue:AudioQueue){
    if(this.queue!==queue||queue.cancelled||queue.inFlight||!this.active||this.deps.hidden())return;
    const next=queue.chunks.shift();
    if(!next){
      if(queue.finished){this.queue=null;this.update({playing:false,audioLoading:false,...(this.state.phase==='speaking'?{phase:'idle' as const}:{})});}
      return;
    }
    queue.inFlight=true;
    this.update({audioLoading:true,playing:false});
    const completed=()=>{
      if(this.queue!==queue||queue.cancelled)return;
      queue.inFlight=false;this.update({playing:false,audioLoading:false});this.pump(queue);
    };
    const failed=(reason:string)=>{
      if(this.queue!==queue||queue.cancelled)return;
      queue.cancelled=true;queue.chunks=[];queue.tail='';queue.inFlight=false;this.queue=null;
      this.update({playing:false,audioLoading:false,voiceError:reason,...(this.state.phase==='speaking'?{phase:'idle' as const}:{})});
    };
    const accepted=this.deps.play(next,this.requestedLocale,this.state.rate,completed,failed,{owner:this.owner,cache:false,onCancel:()=>failed('Озвучка остановлена. Текст ответа доступен.')});
    if(!accepted)failed('Озвучка недоступна. Текст ответа доступен.');
  }
  replay=(text:string)=>{
    if(!text.trim()||!this.active||this.deps.hidden())return;
    this.interrupt();
    const queue=this.newQueue();queue.chunks=[text.trim()];queue.finished=true;
    this.update({phase:'speaking',voiceError:null});this.pump(queue);
  };
  private async generate(userText:string){
    if(!this.ready()){this.update({phase:'error',error:'Локальная модель диалога недоступна. Проверьте её состояние.'});return;}
    const controller=this.beginOperation();
    const status=this.state.status!;
    const locale=resolveConversationLocale(this.requestedLocale,status.supportedLocales)!;
    const committed=this.state.messages.slice();
    const pending=userText?[...committed,{role:'user' as const,content:userText}]:committed;
    const operation:TurnOperation={controller,committed,pendingUser:userText,finished:false};
    this.turnOp=operation;
    const queue=this.state.voiceEnabled&&this.state.ttsAvailable?this.newQueue():null;
    let partial='';
    this.update({phase:'thinking',messages:pending,partial:'',draft:userText?'':this.state.draft,error:null,voiceError:null});
    try{
      const reply=await this.deps.turn({locale,level:this.state.level,scenario:this.state.scenario,
        profile:this.state.profile,rate:this.state.rate,messages:pending},{signal:controller.signal,limits:status.limits,onDelta:delta=>{
          if(!this.live(controller)||this.turnOp!==operation)return;
          partial+=delta;this.update({partial});
          if(queue)this.feedQueue(queue,delta);
        }});
      if(!this.live(controller)||this.turnOp!==operation)return;
      operation.finished=true;this.turnOp=null;this.op=null;
      this.update({messages:[...pending,{role:'assistant' as const,content:reply.text}].slice(-MAX_DISPLAY_MESSAGES),partial:'',phase:'idle'});
      if(queue&&this.queue===queue){
        this.feedQueue(queue,'',true);
        if(this.queue===queue&&(queue.inFlight||queue.chunks.length))this.update({phase:'speaking'});
      }
    }catch(error){
      if(!this.live(controller)||this.turnOp!==operation)return;
      this.turnOp=null;this.op=null;this.stopQueue();
      this.update({phase:'error',refused:isAiRefusalError(error),messages:committed,draft:this.state.draft||userText,partial:'',error:message(error,'Локальная модель не завершила ответ.')});
    }
  }
  startRecording=async()=>{
    if(!this.ready()||!this.state.micAvailable){this.update({error:'Локальное распознавание или микрофон недоступны. Можно ответить текстом.'});return;}
    if(this.state.phase==='permission'||this.state.phase==='listening'||this.state.phase==='transcribing')return;
    const controller=this.beginOperation();
    // Never capture the model or another course's audio into the learner's microphone.
    this.deps.stop();
    const detector=new VoiceTurnDetector();this.lastMeter=0;this.recordAuto=this.state.autoTurn&&!this.state.draft.trim();
    let autoRequested=false;
    this.update({phase:'permission',requestingMic:true,micDuration:0,micRms:0,error:null});
    try{
      const recorder=await this.deps.record({maxSeconds:this.state.speechStatus?.maxRecordingSeconds,signal:controller.signal,
        onAudioLevel:(rms,seconds)=>{
          if(!this.live(controller))return;
          if(seconds-this.lastMeter>=.09){this.lastMeter=seconds;this.update({micDuration:seconds,micRms:rms});}
          if(this.recordAuto&&this.state.autoTurn&&!autoRequested&&detector.feed(rms,seconds)){
            autoRequested=true;
            queueMicrotask(()=>{if(this.live(controller)&&this.mic)void this.stopRecording();});
          }
        },
        onLimit:()=>{queueMicrotask(()=>{if(this.live(controller)&&this.mic)void this.stopRecording();});},
        onInterrupted:()=>{
          if(this.live(controller)){this.mic=null;this.op=null;this.update({phase:'error',requestingMic:false,micDuration:0,micRms:0,error:'Запись прервана. Можно повторить или ответить текстом.'});}
        }});
      if(!this.live(controller)){recorder.cancel();return;}
      this.mic=recorder;this.update({phase:'listening',requestingMic:false});
      if(autoRequested)void this.stopRecording();
    }catch(error){
      if(!this.live(controller))return;
      this.op=null;this.mic=null;this.update({phase:'error',requestingMic:false,micDuration:0,micRms:0,error:error instanceof Error&&error.name==='NotAllowedError'?'Микрофон не разрешён. Разрешите запись в браузере или ответьте текстом.':message(error,'Не удалось начать запись. Проверьте разрешение на микрофон.')});
    }
  };
  cancelRecording=()=>this.interrupt();
  stopRecording=async()=>{
    const recorder=this.mic,controller=this.op;
    if(!recorder||!controller||!this.live(controller))return;
    this.mic=null;
    const automatic=this.recordAuto&&this.state.autoTurn;this.recordAuto=false;
    this.update({phase:'transcribing',requestingMic:false,micRms:0});
    try{
      const recording=recorder.finish(); // Physical microphone is released BEFORE ASR.
      if(recording.seconds<MIN_PRONUNCIATION_SECONDS||recording.rms<.004)throw new Error('Речь не обнаружена. Запишите ответ ещё раз или введите текст.');
      const result=await this.deps.transcribe(this.requestedLocale,recording.wav,controller.signal);
      if(!this.live(controller))return;
      this.op=null;
      if(!result.transcript.trim())throw new Error('Речь не распознана. Попробуйте ещё раз или ответьте текстом.');
      const transcript=result.transcript.trim();
      const existing=this.state.draft.trim();
      const combined=existing?existing+'\n'+transcript:transcript;
      // A low-confidence ASR guess is never sent autonomously; confidence is recognition certainty, not language skill.
      const confident=typeof result.confidence==='number'&&result.confidence>=.72&&Array.isArray(result.words)&&result.words.length>0&&result.words.every(word=>typeof word.confidence==='number'&&word.confidence>=.6);
      const withinLimit=count(combined)<=(this.state.status?.limits.maxMessageChars??CONVERSATION_LIMITS.maxMessageChars);
      const notice=existing?'Прерванный ответ сохранён вместе с новой записью. Проверьте объединённый текст.':automatic&&!confident?'Распознавание не уверено в записи. Проверьте текст перед отправкой.':!withinLimit?'Реплика длиннее лимита. Сократите её перед отправкой.':null;
      this.update({phase:'review',draft:combined,micDuration:recording.seconds,error:null,notice});
      if(automatic&&this.state.autoTurn&&!existing&&confident&&withinLimit)await this.sendText(combined);
    }catch(error){
      // op may already have been nulled after a completed but empty ASR response.
      if(this.active&&!this.deps.hidden()&&!controller.signal.aborted&&(this.op===controller||this.op===null)){
        this.op=null;this.update({phase:'error',error:message(error,'Не удалось распознать речь. Можно ответить текстом.'),micDuration:0,micRms:0,requestingMic:false});
      }
    }
  };
}
