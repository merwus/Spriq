import test from 'node:test';
import assert from 'node:assert/strict';
import {VoiceConversationSession} from '../src/services/voiceConversationSession.ts';
import {CONVERSATION_LIMITS} from '../src/services/conversationApi.ts';

const status={available:true,engine:'llama.cpp',profiles:{quality:{available:true,ready:true,model:'Qwen quality',reason:null},fast:{available:true,ready:false,model:'Qwen fast',reason:null}},
  supportedLocales:['en-US','en-GB'],scenarios:['daily','cafe'],levels:['A0','A1','B1'],limits:CONVERSATION_LIMITS};
const speech={asr:{en:{available:true,engine:'vosk',model:'vosk'}},tts:{'en-US':{available:true,engine:'piper',model:'piper',voice:'Joe',locale:'en-US'}},maxRecordingSeconds:15,maxTextChars:500};
const wait=()=>new Promise(r=>setImmediate(r));
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
function setup(t,options={}){
  const calls=[],plays=[],recordings=[],transcribes=[],listeners=new Set();
  let activePlayback=null;let hidden=false;let playback={phase:'idle',source:null,locale:null,voice:null};
  const notify=()=>{for(const listener of listeners)listener();};
  const deps={
    getStatus:async()=>status,getSpeechStatus:async()=>speech,warmup:async()=>status,
    turn:(turn,options)=>{const job={turn,...options,...deferred()};calls.push(job);return job.promise;},
    record:async config=>{
      const rec={config,cancelled:false,finished:false,startedAt:0,elapsed:()=>1,
        cancel(){this.cancelled=true;},finish(){this.finished=true;return {seconds:1,rms:.04,samples:16000,wav:new Blob(['fixture'])};}};
      recordings.push(rec);return rec;
    },
    transcribe:(locale,wav,signal)=>{const job={locale,wav,signal,...deferred()};transcribes.push(job);return job.promise;},
    play:(text,locale,rate,onEnd,onError,opts)=>{
      if(activePlayback)activePlayback.opts.onCancel?.();
      const p={text,locale,rate,onEnd,onError,opts};plays.push(p);activePlayback=p;
      playback={phase:'loading',source:'piper',locale,voice:'Joe'};notify();return true;
    },
    stop:(owner)=>{
      if(activePlayback&&(owner===undefined||activePlayback.opts.owner===owner)){
        const old=activePlayback;activePlayback=null;old.opts.onCancel?.();playback={phase:'idle',source:null,locale:null,voice:null};notify();
      }
    },
    getPlayback:()=>playback,subscribePlayback:listener=>{listeners.add(listener);return()=>listeners.delete(listener);},
    micSupported:()=>true,hidden:()=>hidden,...options,
  };
  const session=new VoiceConversationSession('en-US','A0',deps);session.activate();
  t.after(()=>session.dispose());
  return {session,calls,plays,recordings,transcribes,setHidden:value=>hidden=value,
    complete(job,text){job.onDelta(text);job.resolve({text,locale:'en-US',profile:job.turn.profile});},
    end(){const old=activePlayback;activePlayback=null;playback={phase:'ended',source:'piper',locale:'en-US',voice:'Joe'};notify();old?.onEnd();},
    external(){playback={phase:'loading',source:null,locale:'en-US',voice:null};notify();},
  };
}
test('real turn lifecycle: greeting empty history, stream voice before done, queued sentences, reply commit and no cached audio',async t=>{
  const f=setup(t);const s=f.session;await wait();
  assert.equal(s.getSnapshot().activeModel,'Qwen quality');assert.equal(s.getSnapshot().level,'A0');
  const start=s.start();const job=f.calls[0];assert.deepEqual(job.turn.messages,[]);
  job.onDelta('Hello. ');assert.equal(s.getSnapshot().partial,'Hello. ');assert.equal(f.plays[0].text,'Hello.');
  assert.equal(f.plays[0].opts.cache,false);
  job.onDelta('How are you?');assert.equal(f.plays.length,1);
  job.resolve({text:'Hello. How are you?',locale:'en-US',profile:'quality'});await start;
  assert.equal(s.getSnapshot().messages[0].content,'Hello. How are you?');
  assert.equal(s.getSnapshot().phase,'speaking');
  f.end();assert.equal(f.plays[1].text,'How are you?');f.end();assert.equal(s.getSnapshot().phase,'idle');
  s.setVoiceEnabled(false);s.setDraft('Fine');const send=s.sendText();const second=f.calls[1];assert.deepEqual(second.turn.messages.map(x=>x.role),['assistant','user']);
  f.complete(second,'Great.');await send;assert.equal(f.plays.length,2);assert.equal(s.getSnapshot().messages.length,3);
});
test('interrupt during streamed answer cancels network/audio, restores user text, stale completion cannot append',async t=>{
  const f=setup(t);const s=f.session;await wait();s.setDraft('Please help');
  const promise=s.sendText();const job=f.calls[0];job.onDelta('Sure. ');assert.equal(f.plays.length,1);
  s.interrupt();assert.equal(job.signal.aborted,true);assert.equal(s.getSnapshot().draft,'Please help');assert.deepEqual(s.getSnapshot().messages,[]);
  job.onDelta('late');job.resolve({text:'Sure. late',locale:'en-US',profile:'quality'});await promise;
  assert.equal(s.getSnapshot().partial,'');assert.equal(f.plays.length,1);assert.deepEqual(s.getSnapshot().messages,[]);
  const retry=s.sendText();assert.equal(f.calls[1].turn.messages.length,1);f.complete(f.calls[1],'Done.');await retry;
  assert.equal(s.getSnapshot().messages.length,2);
});
test('manual mic releases before local ASR, transcript editable, no network turn until send',async t=>{
  const f=setup(t);const s=f.session;await wait();assert.equal(s.getSnapshot().micAvailable,true);
  await s.startRecording();assert.equal(s.getSnapshot().phase,'listening');assert.equal(f.recordings.length,1);
  const stop=s.stopRecording();assert.equal(f.recordings[0].finished,true);assert.equal(f.transcribes.length,1);assert.equal(s.getSnapshot().phase,'transcribing');
  f.transcribes[0].resolve({transcript:'I want tea'});await stop;
  assert.equal(s.getSnapshot().draft,'I want tea');assert.equal(s.getSnapshot().phase,'review');assert.equal(f.calls.length,0);
  s.setDraft('I would like tea');const send=s.sendText();assert.equal(f.calls[0].turn.messages[0].content,'I would like tea');f.complete(f.calls[0],'Of course.');await send;
});
test('explicit VAD auto-send detects speech then silence once, and never opens a new mic by itself',async t=>{
  const f=setup(t);const s=f.session;await wait();s.setAutoTurn(true);await s.startRecording();
  const meter=f.recordings[0].config.onAudioLevel;
  for(let i=0;i<10;i++)meter(.06,i*.05);
  for(let i=10;i<28;i++)meter(.002,i*.05);
  await wait();assert.equal(f.transcribes.length,1);assert.equal(f.recordings[0].finished,true);
  f.transcribes[0].resolve({transcript:'Tea please',confidence:.92,words:[{text:'tea',confidence:.94},{text:'please',confidence:.90}]});await wait();
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].turn.messages[0].content,'Tea please');
  f.complete(f.calls[0],'Here you are.');await wait();f.end();
  assert.equal(f.recordings.length,1);assert.equal(s.getSnapshot().phase,'idle');
});
test('uncertain ASR remains editable and barge-in preserves pending draft instead of silently replacing it',async t=>{
  const f=setup(t);const s=f.session;await wait();s.setAutoTurn(true);await s.startRecording();
  const stopped=s.stopRecording();
  f.transcribes[0].resolve({transcript:'uncertain words',confidence:.45,words:[{confidence:.4}]});await stopped;
  assert.equal(s.getSnapshot().phase,'review');assert.equal(s.getSnapshot().draft,'uncertain words');assert.equal(f.calls.length,0);assert.ok(s.getSnapshot().notice);
  s.setDraft('Original question');const turn=s.sendText();const job=f.calls[0];job.onDelta('Thinking. ');
  await s.startRecording();assert.equal(job.signal.aborted,true);const stop=s.stopRecording();
  f.transcribes[1].resolve({transcript:'Additional sentence',confidence:.98,words:[{confidence:.98}]});await stop;
  job.resolve({text:'Thinking.',locale:'en-US',profile:'quality'});await turn;
  assert.equal(s.getSnapshot().draft,'Original question\nAdditional sentence');assert.equal(s.getSnapshot().phase,'review');
  assert.equal(f.calls.length,1);assert.ok(s.getSnapshot().notice);
});
test('closing or hiding during permission/transcription stops late mic, cancels and never writes stale reply',async t=>{
  const pending=deferred();const f=setup(t,{record:()=>pending.promise});const s=f.session;await wait();
  const start=s.startRecording();assert.equal(s.getSnapshot().requestingMic,true);
  s.dispose();let cancelled=false;pending.resolve({cancel(){cancelled=true;}});
  await start;assert.equal(cancelled,true);assert.equal(f.transcribes.length,0);
  s.activate();await wait();s.setDraft('Text');const turn=s.sendText();
  f.setHidden(true);s.interrupt();f.calls[0].onDelta('hidden');f.calls[0].resolve({text:'hidden',locale:'en-US',profile:'quality'});await turn;
  assert.equal(f.plays.length,0);assert.equal(s.getSnapshot().messages.length,0);
});
test('external playback interrupts microphone; failed TTS keeps real text, no duplicate fallback reply',async t=>{
  const f=setup(t);const s=f.session;await wait();await s.startRecording();
  f.external();assert.equal(f.recordings[0].cancelled,true);assert.equal(s.getSnapshot().phase,'idle');
  s.setDraft('Hi');const turn=s.sendText();const job=f.calls[0];f.complete(job,'Hello.');await turn;
  f.plays.at(-1).onError('Playback blocked');
  assert.equal(s.getSnapshot().voiceError,'Playback blocked');assert.equal(s.getSnapshot().messages.at(-1).content,'Hello.');
  assert.equal(s.getSnapshot().phase,'idle');
});
test('unavailable model never sends fake response, invalid message is not truncated, profile/scenario change resets only appropriate context',async t=>{
  const f=setup(t,{getStatus:async()=>({...status,available:false})});const s=f.session;await wait();
  await s.start();assert.equal(f.calls.length,0);assert.equal(s.getSnapshot().phase,'error');
  s.setDraft('x'.repeat(501));await s.sendText();assert.equal(f.calls.length,0);assert.equal(s.getSnapshot().draft.length,501);
  s.setScenario('cafe');assert.equal(s.getSnapshot().scenario,'cafe');assert.equal(s.getSnapshot().draft,'');
});
