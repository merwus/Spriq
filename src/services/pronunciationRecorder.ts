/** Capture only after an explicit user gesture. PCM16 mono WAV, local memory only. */
export const PRONUNCIATION_SAMPLE_RATE = 16000;
export const MAX_PRONUNCIATION_SECONDS = 15;
export const MIN_PRONUNCIATION_SECONDS = 0.3;
export interface RecordedPronunciation { wav: Blob; seconds: number; rms: number; samples: number }
export interface PronunciationRecorder {
  startedAt: number;
  elapsed(): number;
  finish(): RecordedPronunciation;
  cancel(): void;
}
interface RecorderOptions {
  maxSeconds?: number;
  signal?: AbortSignal;
  onLimit: () => void;
  onInterrupted: () => void;
  /** Optional live mono RMS and captured duration; same mic, no second stream. */
  onAudioLevel?: (rms:number, seconds:number) => void;
}

export function resampleMono(input: Float32Array, sourceRate: number, targetRate = PRONUNCIATION_SAMPLE_RATE): Float32Array {
  if(!(sourceRate>0)||!(targetRate>0)||!input.length)return new Float32Array();
  if(sourceRate===targetRate)return input.slice();
  const ratio=sourceRate/targetRate;
  const size=Math.floor(input.length/ratio);
  const result=new Float32Array(size);
  if(ratio>1){
    // Average each covered source interval before decimation to reduce aliasing.
    for(let i=0;i<size;i++){
      const left=i*ratio,right=Math.min(input.length,(i+1)*ratio);
      let sum=0;
      for(let j=Math.floor(left);j<Math.ceil(right);j++){
        const w=Math.min(right,j+1)-Math.max(left,j);
        if(w>0)sum+=(Number.isFinite(input[j])?input[j]:0)*w;
      }
      result[i]=sum/Math.max(right-left,1e-12);
    }
  }else{
    for(let i=0;i<size;i++){
      const source=i*ratio,j=Math.floor(source),frac=source-j;
      const a=input[Math.min(j,input.length-1)],b=input[Math.min(j+1,input.length-1)];
      result[i]=(Number.isFinite(a)?a:0)*(1-frac)+(Number.isFinite(b)?b:0)*frac;
    }
  }
  return result;
}
export function encodePcm16Wav(samples: Float32Array, sampleRate=PRONUNCIATION_SAMPLE_RATE):ArrayBuffer {
  if(!Number.isInteger(sampleRate)||sampleRate<=0)throw new Error('Invalid sample rate');
  const bytes=new ArrayBuffer(44+samples.length*2),view=new DataView(bytes);
  const str=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
  str(0,'RIFF');view.setUint32(4,bytes.byteLength-8,true);str(8,'WAVE');
  str(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  str(36,'data');view.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){
    const v=Math.max(-1,Math.min(1,Number.isFinite(samples[i])?samples[i]:0));
    view.setInt16(44+i*2,Math.round(v<0?v*32768:v*32767),true);
  }
  return bytes;
}
function abortError(){return new DOMException('Запись отменена','AbortError');}
function stopStream(stream: MediaStream | undefined){stream?.getTracks().forEach(track=>{try{track.stop();}catch{/* release the remaining tracks */}});}
// One mic capture at a time even if multiple practice widgets are mounted.
let activeCapture: (()=>void) | null = null;
export function stopActivePronunciationCapture(){activeCapture?.();}

export async function beginPronunciationRecording({maxSeconds=MAX_PRONUNCIATION_SECONDS,signal,onLimit,onInterrupted,onAudioLevel}:RecorderOptions):Promise<PronunciationRecorder>{
  if(!navigator.mediaDevices?.getUserMedia||typeof AudioContext==='undefined')throw new Error('Запись недоступна. Откройте SPRIQ в браузере с поддержкой микрофона через защищённое соединение.');
  if(signal?.aborted)throw abortError();
  stopActivePronunciationCapture();
  const maxDuration=Math.max(MIN_PRONUNCIATION_SECONDS,Math.min(MAX_PRONUNCIATION_SECONDS,Number.isFinite(maxSeconds)?maxSeconds:MAX_PRONUNCIATION_SECONDS));
  let stream:MediaStream|undefined,ctx:AudioContext|undefined,source:MediaStreamAudioSourceNode|undefined,capture:AudioWorkletNode|ScriptProcessorNode|undefined,mute:GainNode|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined,closed=false,startedAt=0,written=0,limitSent=false;
  let samples:Float32Array|undefined;
  let rate=PRONUNCIATION_SAMPLE_RATE;
  let meterEnergy=0,meterSamples=0;
  function cleanup(){
    if(closed)return;
    closed=true; if(timer!==undefined)clearTimeout(timer);
    if(activeCapture===interrupted)activeCapture=null;
    signal?.removeEventListener('abort',cancel);
    stream?.getTracks().forEach(track=>track.removeEventListener('ended',interrupted));
    stopStream(stream);
    try{if(typeof AudioWorkletNode!=='undefined'&&capture instanceof AudioWorkletNode)capture.port.onmessage=null;else if(capture&&'onaudioprocess' in capture)capture.onaudioprocess=null;}catch{/* unsupported constructor */}
    for(const node of [source,capture,mute])try{node?.disconnect();}catch{/* disconnected */}
    if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{});
  }
  function cancel(){cleanup();samples=undefined;written=0;}
  function interrupted(){if(!closed){cancel();onInterrupted();}}
  function limit(){
    if(closed||limitSent)return;
    // Stop physical capture even if a consumer neglects to finish its result.
    limitSent=true;cleanup();onLimit();
  }
  function append(mono:Float32Array){
    if(closed||!samples||!mono.length)return;
    const take=Math.min(samples.length-written,mono.length);
    if(take>0){
      samples.set(mono.subarray(0,take),written);written+=take;
      if(onAudioLevel){
        for(let i=0;i<take;i++){const value=Number.isFinite(mono[i])?mono[i]:0;meterEnergy+=value*value;}
        meterSamples+=take;
        if(meterSamples>=rate*.05){
          const rms=Math.sqrt(meterEnergy/meterSamples);meterEnergy=0;meterSamples=0;
          try{onAudioLevel(rms,written/rate);}catch{/* meter must not interrupt physical recording */}
        }
      }
    }
    if(written>=samples.length&&startedAt)limit();
  }
  activeCapture=interrupted;
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    // Do not request audio until the learner activates the record control.
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    if(signal?.aborted||closed){stopStream(stream);throw abortError();}
    timer=setTimeout(interrupted,10_000);
    ctx=new AudioContext();
    if(signal?.aborted||closed){stopStream(stream);void ctx.close().catch(()=>{});throw abortError();}
    rate=ctx.sampleRate;
    samples=new Float32Array(Math.floor(rate*maxDuration));
    source=ctx.createMediaStreamSource(stream);
    mute=ctx.createGain();mute.gain.value=0;
    try{
      if(!ctx.audioWorklet||typeof AudioWorkletNode==='undefined')throw new Error('AudioWorklet unavailable');
      await ctx.audioWorklet.addModule(new URL('./pronunciationCapture.worklet.js?no-inline',import.meta.url));
      if(signal?.aborted||closed)throw abortError();
      const worker=new AudioWorkletNode(ctx,'spriq-pronunciation-capture',{numberOfInputs:1,numberOfOutputs:1,channelCount:1,channelCountMode:'explicit',outputChannelCount:[1]});
      worker.port.onmessage=(event:MessageEvent<Float32Array>)=>append(event.data);
      capture=worker;
    }catch(error){
      if(signal?.aborted||closed||error instanceof DOMException&&error.name==='AbortError')throw abortError();
      // A local, muted fallback for browsers without AudioWorklet; never cloud ASR.
      const legacy=ctx.createScriptProcessor(1024,1,1);
      legacy.onaudioprocess=event=>append(event.inputBuffer.getChannelData(0));
      capture=legacy;
    }
    source.connect(capture);capture.connect(mute);mute.connect(ctx.destination);
    await ctx.resume();
    if(signal?.aborted||closed)throw abortError();
    stream.getTracks().forEach(track=>track.addEventListener('ended',interrupted,{once:true}));
    startedAt=Date.now();
    if(timer!==undefined)clearTimeout(timer);
    timer=setTimeout(limit,written>=samples.length?0:maxDuration*1000);
  }catch(error){cancel();throw error;}
  return {
    startedAt,
    elapsed:()=>Math.min(maxDuration,Math.max(0,(Date.now()-startedAt)/1000)),
    finish(){
      if(!samples||(closed&&!limitSent))throw abortError();
      const raw=samples.subarray(0,written);cleanup();
      const pcm=resampleMono(raw,rate);
      samples=undefined;written=0;
      let energy=0;for(const sample of pcm)energy+=sample*sample;
      const rms=Math.sqrt(energy/Math.max(1,pcm.length));
      return {wav:new Blob([encodePcm16Wav(pcm)],{type:'audio/wav'}),seconds:pcm.length/PRONUNCIATION_SAMPLE_RATE,rms,samples:pcm.length};
    },
    cancel,
  };
}
