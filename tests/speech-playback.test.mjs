import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSpeechStatus,invalidateSpeechStatus,synthesizeSpeech,transcribeSpeech,normalizeSpeechLocale,SpeechApiError,
} from '../src/services/speechApi.ts';
import {
  getSpeechPlaybackState,subscribeSpeechPlayback,startSpeechPlayback,stopSpeechPlayback,splitSpeechText,selectLocalVoice,clearSpeechPlaybackCache,
} from '../src/services/speechPlayback.ts';
import {speakEnglish,stopEnglishSpeech,isSpeechRecognitionAvailable,recognizeEnglishOnce} from '../src/services/englishSpeech.ts';
import {speakLangText,stopLangSpeech,isLangSpeechRecognitionAvailable,recognizeLangOnce} from '../src/services/multiLangSpeech.ts';

const status=()=>({
  tts:{
    'en-US':{available:true,voice:'US Voice',locale:'en-US',engine:'piper',model:'en-model'},
    'en-GB':{available:true,voice:'UK Voice',locale:'en-GB',engine:'piper',model:'uk-model'},
    'de-DE':{available:true,voice:'German Voice',locale:'de-DE',engine:'piper',model:'de-model'},
    'de-AT':{available:true,voice:'German Voice',locale:'de-DE',engine:'piper',model:'de-model'},
    'fr-FR':{available:true,voice:'French Voice',locale:'fr-FR',engine:'piper',model:'fr-model'},
    'es-ES':{available:true,voice:'Spanish Voice',locale:'es-ES',engine:'piper',model:'es-model'},
    'zh-CN':{available:true,voice:'Chinese Voice',locale:'zh-CN',engine:'piper',model:'zh-model'},
  },
  asr:Object.fromEntries(['en','de','fr','es','zh'].map(base=>[base,{available:true,engine:'vosk',model:base+'-model'}])),
  maxTextChars:500,maxRecordingSeconds:15,
});
function wavBlob(){
  const buffer=Buffer.alloc(48);
  buffer.write('RIFF',0);buffer.writeUInt32LE(40,4);buffer.write('WAVE',8);buffer.write('fmt ',12);
  buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);
  buffer.writeUInt32LE(16000,24);buffer.writeUInt32LE(32000,28);buffer.writeUInt16LE(2,32);
  buffer.writeUInt16LE(16,34);buffer.write('data',36);buffer.writeUInt32LE(4,40);
  return new Blob([buffer],{type:'audio/wav'});
}
const wav=(headers={})=>new Response(wavBlob(),{headers:{'Content-Type':'audio/wav',...headers}});
const json=(value,code=200)=>Response.json(value,{status:code});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate,label,ms=3000){
  const deadline=Date.now()+ms;while(Date.now()<deadline){if(predicate())return;await sleep(5);}
  throw Error('Timed out: '+label+' state='+JSON.stringify(getSpeechPlaybackState()));
}
const local=(lang,name=lang,extra={})=>({lang,name,localService:true,default:false,voiceURI:name,...extra});
function setup(t,options={}){
  stopSpeechPlayback();clearSpeechPlaybackCache();invalidateSpeechStatus();
  const calls=[],audios=[],utt=[],created=[],revoked=[];
  let serial=0,recognitionAttempts=0;
  const settings={voices:options.voices??[],blocked:false,failAudio:false};
  const synth=new EventTarget();
  synth.getVoices=()=>settings.voices;
  synth.speak=u=>{utt.push(u);queueMicrotask(()=>u.onstart?.({}));};
  synth.cancel=()=>{const last=utt.at(-1);last?.onerror?.({error:'canceled'});};
  class Audio{
    constructor(){this.onended=null;this.onerror=null;this.paused=false;this.src='';audios.push(this);}
    play(){if(settings.blocked)return Promise.reject(new DOMException('blocked','NotAllowedError'));if(settings.failAudio)return Promise.reject(Error('device'));return Promise.resolve();}
    pause(){this.paused=true;}
    removeAttribute(key){if(key==='src')this.src='';}
    load(){}
  }
  class Utterance{
    constructor(text){this.text=text;this.voice=null;this.lang='';this.rate=1;this.onstart=null;this.onend=null;this.onerror=null;}
  }
  const original=globalThis.window;
  globalThis.window={Audio,SpeechSynthesisUtterance:Utterance,speechSynthesis:synth,SpeechRecognition:class{constructor(){recognitionAttempts++;}}};
  t.after(()=>{stopSpeechPlayback();clearSpeechPlaybackCache();invalidateSpeechStatus();if(original===undefined)delete globalThis.window;else globalThis.window=original;});
  t.mock.method(URL,'createObjectURL',blob=>{assert.equal(blob.type,'audio/wav');const value='blob:fixture-'+(++serial);created.push(value);return value;});
  t.mock.method(URL,'revokeObjectURL',url=>revoked.push(url));
  t.mock.method(globalThis,'fetch',async(url,request)=>{
    assert.ok(String(url).startsWith('/api/speech/'));
    const call={url:String(url),...request,parsed:typeof request?.body==='string'?JSON.parse(request.body):undefined};
    calls.push(call);
    if(options.route)return options.route(call,calls);
    if(call.url==='/api/speech/status')return json(status());
    if(call.url==='/api/speech/synthesize')return wav();
    throw Error('unexpected '+call.url);
  });
  return {calls,audios,utt,settings,created,revoked,recognitionAttempts:()=>recognitionAttempts,requests:()=>calls.filter(c=>c.url.includes('/synthesize'))};
}

test('status consumers share one request, abort independently, failures retry; valid WAV headers and raw WAV ASR',async t=>{
  let completeStatus;
  let statusRequests=0;
  const f=setup(t,{route(call){
    if(call.url==='/api/speech/status'){
      ++statusRequests;
      if(statusRequests===1)return new Promise(r=>completeStatus=r);
      if(statusRequests===2)return json({detail:{message:'unavailable'}},503);
      return json(status());
    }
    if(call.url==='/api/speech/synthesize')return wav({'X-Speech-Locale':'de-DE','X-Speech-Voice':encodeURIComponent('Голос')});
    if(call.url==='/api/speech/transcribe?locale=zh')return json({transcript:'你好',confidence:.8,words:[{text:'你好',start:0,end:.8,confidence:.8}],engine:'vosk',locale:'zh-CN'});
    throw Error('unexpected route '+call.url);
  }});
  const controller=new AbortController();
  const a=getSpeechStatus(controller.signal);const b=getSpeechStatus();
  assert.equal(statusRequests,1);
  controller.abort();
  await assert.rejects(a,err=>err.name==='AbortError');
  completeStatus(json(status()));
  assert.equal((await b).tts['de-AT'].locale,'de-DE');await getSpeechStatus();assert.equal(statusRequests,1);
  invalidateSpeechStatus();
  await assert.rejects(getSpeechStatus(),err=>err instanceof SpeechApiError&&err.status===503);
  assert.equal((await getSpeechStatus()).asr.zh.available,true);assert.equal(statusRequests,3);
  const audio=await synthesizeSpeech('Guten Tag','de-at',.1);
  assert.equal(audio.locale,'de-DE');assert.equal(audio.voice,'Голос');
  assert.equal(f.requests()[0].parsed.rate,.65);assert.equal(f.requests()[0].parsed.locale,'de-AT');
  const transcript=await transcribeSpeech('zh-TW',wavBlob());
  assert.equal(transcript.transcript,'你好');assert.equal(transcript.locale,'zh-CN');
  const req=f.calls.at(-1);assert.equal(req.headers['Content-Type'],'audio/wav');assert.ok(req.body instanceof Blob);assert.equal(transcript.words[0].confidence,.8);
  assert.equal(normalizeSpeechLocale('en_gb'),'en-GB');
});

test('neural playback reports actual voice, deduplicates active requests and cached audio, only ended invokes latest completion',async t=>{
  const f=setup(t,{route(call){return call.url==='/api/speech/status'?json(status()):wav({'X-Speech-Locale':'de-DE','X-Speech-Voice':'Actual German'});}});
  let obsolete=0,completed=0;
  const history=[];const unsubscribe=subscribeSpeechPlayback(()=>history.push(getSpeechPlaybackState()));
  t.after(unsubscribe);
  assert.equal(speakLangText('Guten Tag','de-AT',.85,()=>obsolete++),true);
  assert.equal(speakLangText('Guten Tag','de-AT',.85,()=>completed++),true);
  await until(()=>getSpeechPlaybackState().phase==='playing','first play');
  assert.equal(f.requests().length,1);const playing=getSpeechPlaybackState();
  assert.equal(playing.source,'piper');assert.equal(playing.locale,'de-DE');assert.equal(playing.requestedLocale,'de-AT');assert.equal(playing.voice,'Actual German');
  assert.equal(completed,0);const stale=f.audios[0].onended;
  stale();await until(()=>completed===1,'done');stale();assert.equal(obsolete,0);assert.equal(completed,1);
  assert.deepEqual(f.revoked,f.created);
  speakLangText('Guten Tag','de-AT',.85,()=>completed++);
  await until(()=>f.audios.length===2&&getSpeechPlaybackState().phase==='playing','cached replay');
  assert.equal(f.requests().length,1);f.audios[1].onended();await until(()=>completed===2,'second done');
  assert.deepEqual(f.revoked,f.created);
  stopEnglishSpeech();assert.equal(getSpeechPlaybackState().phase,'idle');
  assert.ok(history.some(s=>s.phase==='loading'));assert.ok(history.some(s=>s.phase==='ended'));
});

test('cancellation and superseding language requests ignore stale synthesis and events, release object URLs once',async t=>{
  let releaseFirst;
  const f=setup(t,{route(call){
    if(call.url==='/api/speech/status')return json(status());
    if(call.parsed.text==='first')return new Promise(r=>releaseFirst=r);
    return wav();
  }});
  let previous=0,next=0,failure=0;
  speakEnglish('first',1,'en-US',()=>previous++,()=>failure++);
  await until(()=>f.requests().length===1,'first request');
  speakLangText('zweite','de-DE',1,()=>next++,()=>failure++);
  await until(()=>getSpeechPlaybackState().phase==='playing','new play');
  assert.equal(f.requests()[0].signal.aborted,true);
  releaseFirst(wav());await sleep(25);
  assert.equal(f.audios.length,1);const event=f.audios[0].onended;
  stopEnglishSpeech();assert.equal(f.audios[0].paused,true);
  event();await sleep(10);
  assert.equal(previous+next+failure,0);
  assert.equal(getSpeechPlaybackState().phase,'idle');assert.deepEqual(f.revoked,f.created);
});

test('model/network failure uses strictly local matching language fallback and reports actual regional voice',async t=>{
  const f=setup(t,{voices:[local('fr-FR','remote',{localService:false,default:true}),local('de-DE'),local('fr-CA','Local Canada')],route(call){return call.url==='/api/speech/status'?json(status()):json({detail:'model unavailable'},503);}});
  let success=0,error=0;speakLangText('Bonjour','fr-FR',1,()=>success++,()=>error++);
  await until(()=>getSpeechPlaybackState().phase==='playing','native start');
  const s=getSpeechPlaybackState();assert.equal(s.source,'browser');assert.equal(s.locale,'fr-CA');assert.equal(s.requestedLocale,'fr-FR');assert.equal(f.utt[0].voice.name,'Local Canada');
  assert.equal(f.utt[0].voice.localService,true);assert.equal(success,0);f.utt[0].onend();await until(()=>success===1,'native ended');
  assert.equal(error,0);assert.equal(f.audios.length,0);
  assert.equal(selectLocalVoice([local('fr-FR','remote',{localService:false})],'fr-FR'),null);
});
test('network unavailable and only remote voices: fail without external speech or completion',async t=>{
  const f=setup(t,{voices:[local('en-US','remote',{localService:false})],route(){throw Error('offline');}});
  let success=0,error=0;speakEnglish('test',1,'en-US',()=>success++,()=>error++);
  await until(()=>getSpeechPlaybackState().phase==='error','no local voice');
  assert.equal(f.utt.length,0);assert.equal(success,0);assert.equal(error,1);assert.ok(getSpeechPlaybackState().error);
});

test('autoplay rejection never advances dialogue; retry reuses WAV after click',async t=>{
  const f=setup(t,{voices:[local('en-US')]});
  f.settings.blocked=true;
  let success=0,error=0;speakEnglish('Sample',1,'en-US',()=>success++,()=>error++);
  await until(()=>getSpeechPlaybackState().phase==='error','audio blocked');
  assert.equal(success,0);assert.equal(error,1);assert.equal(f.utt.length,0);assert.ok(getSpeechPlaybackState().error.includes('заблокировал'));
  assert.deepEqual(f.revoked,f.created);
  f.settings.blocked=false;speakEnglish('Sample',1,'en-US',()=>success++,()=>error++);
  await until(()=>getSpeechPlaybackState().phase==='playing','retry');
  assert.equal(f.requests().length,1);f.audios.at(-1).onended();await until(()=>success===1,'completed');
  assert.deepEqual(f.revoked,f.created);
});

test('long passages are split by Unicode characters, complete only after every chunk and use successful playlist callbacks',async t=>{
  const f=setup(t);
  const phrase=Array.from({length:95},(_,i)=>'这是学习语音的一个例子'+i+'。').join('');
  const expected=splitSpeechText(phrase);
  assert.ok(expected.length>2);assert.equal(expected.join(''),phrase);assert.ok(expected.every(s=>Array.from(s).length<=500));
  const unicode='𠀀'.repeat(501);assert.equal(splitSpeechText(unicode).map(s=>Array.from(s).length).join(','),'500,1');
  let finished=0;
  speakLangText(phrase,'zh-CN',1,()=>finished++);
  for(let i=0;i<expected.length;i++){
    await until(()=>f.audios.length===i+1&&getSpeechPlaybackState().phase==='playing','chunk '+i);
    assert.equal(f.requests()[i].parsed.text,expected[i]);assert.equal(finished,0);
    f.audios[i].onended();
  }
  await until(()=>finished===1,'last chunk');
  speakEnglish('follow up',1,'en-GB',()=>finished++);
  await until(()=>f.audios.length===expected.length+1&&getSpeechPlaybackState().phase==='playing','playlist next');
  assert.equal(finished,1);f.audios.at(-1).onended();await until(()=>finished===2,'playlist completed');
  assert.deepEqual(f.revoked,f.created);
});

test('private conversation sentences are not cached and owner cancellation cannot stop another feature',async t=>{
  const f=setup(t);const owner=Symbol('conversation');let completed=0,cancelled=0,failed=0;
  const options={owner,cache:false,onCancel:()=>cancelled++};
  startSpeechPlayback('Private conversational sentence.','en-US',1,()=>completed++,()=>failed++,options);
  await until(()=>getSpeechPlaybackState().phase==='playing','first private sentence');
  f.audios.at(-1).onended();await until(()=>completed===1,'first completion');
  startSpeechPlayback('Private conversational sentence.','en-US',1,()=>completed++,()=>failed++,options);
  await until(()=>f.audios.length===2&&getSpeechPlaybackState().phase==='playing','uncached private sentence');
  assert.equal(f.requests().length,2);
  const oldEnded=f.audios.at(-1).onended;
  speakEnglish('Vocabulary practice',1,'en-US');
  await until(()=>f.audios.length===3&&getSpeechPlaybackState().phase==='playing','another feature');
  assert.equal(cancelled,1);assert.equal(completed,1);assert.equal(failed,0);
  oldEnded();stopSpeechPlayback(owner);
  assert.equal(getSpeechPlaybackState().phase,'playing');assert.equal(f.audios.at(-1).paused,false);
  stopSpeechPlayback();assert.equal(getSpeechPlaybackState().phase,'idle');assert.deepEqual(f.revoked,f.created);
});

test('legacy ASR entry points never start browser/cloud recognition',t=>{
  const f=setup(t);let errors=0,results=0;
  assert.equal(isSpeechRecognitionAvailable(),false);assert.equal(isLangSpeechRecognitionAvailable(),false);
  recognizeEnglishOnce('en-US',()=>results++,()=>errors++);
  recognizeLangOnce('de-DE',()=>results++,()=>errors++);
  assert.equal(results,0);assert.equal(errors,2);assert.equal(f.recognitionAttempts(),0);
});
