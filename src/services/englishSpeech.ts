import { startSpeechPlayback, stopSpeechPlayback } from './speechPlayback.ts';

export function speakEnglish(
  text:string,
  rate=1,
  lang:'en-US'|'en-GB'='en-US',
  onEnd?:()=>void,
  onError?:(reason:string)=>void,
):boolean {
  return startSpeechPlayback(text,lang,rate,onEnd,onError);
}
export const stopEnglishSpeech=stopSpeechPlayback;

/** Kept for older callers, intentionally disabled: Web Speech ASR may use an external cloud. */
export function isSpeechRecognitionAvailable():boolean {return false;}
export function recognizeEnglishOnce(
  _lang:'en-US'|'en-GB',
  _onResult:(transcript:string)=>void,
  onError:(reason:string)=>void,
):()=>void {
  onError('Распознавание браузером отключено. Используйте локальную запись Spriq/Vosk.');
  return ()=>undefined;
}
