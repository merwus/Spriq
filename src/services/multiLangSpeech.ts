/** Shared local speech playback for English, German, French, Spanish and Chinese. */
import { startSpeechPlayback, stopSpeechPlayback } from './speechPlayback.ts';

export const stopLangSpeech=stopSpeechPlayback;
export function speakLangText(text:string,bcp47:string,rate=1,onEnd?:()=>void,onError?:(reason:string)=>void):boolean {
  return startSpeechPlayback(text,bcp47,rate,onEnd,onError);
}

/** Legacy recognition API remains safe for any old caller. Real ASR uses the local WAV recorder/Vosk. */
export function isLangSpeechRecognitionAvailable():boolean {return false;}
export function recognizeLangOnce(_bcp47:string,_onResult:(transcript:string)=>void,onError:(reason:string)=>void):()=>void {
  onError('Распознавание браузером отключено. Используйте локальную запись Spriq/Vosk.');
  return ()=>undefined;
}

export function normalizeTextLoose(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[.,!?;:"()¿¡«»—–。，！？、；：（）“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');
}

export function checkTypedAnswer(
  input: string,
  expected: string,
  accept: string[] = [],
): { ok: boolean; almost: boolean } {
  const u = normalizeTextLoose(input);
  if (!u) return { ok: false, almost: false };
  const cands = [expected, ...accept].map(normalizeTextLoose).filter(Boolean);
  if (cands.includes(u)) return { ok: true, almost: false };
  // Если пользователь не поставил умлаут/акцент — засчитаем как «почти» с напоминанием
  const uPlain = stripDiacritics(u);
  if (cands.some((c) => stripDiacritics(c) === uPlain)) {
    return { ok: true, almost: true };
  }
  return { ok: false, almost: false };
}

export function scoreTextMatch(spoken: string, target: string): number {
  const a = stripDiacritics(normalizeTextLoose(spoken));
  const b = stripDiacritics(normalizeTextLoose(target));
  if (!a || !b) return 0;
  if (a === b) return 1;
  // Для китайского сравниваем по символам
  if (/[\u4e00-\u9fff]/.test(b)) {
    const targetChars = Array.from(b.replace(/\s+/g, ''));
    const hits = targetChars.filter((c) => a.includes(c)).length;
    return targetChars.length > 0 ? hits / targetChars.length : 0;
  }
  const tw = b.split(' ').filter(Boolean);
  const sw = a.split(' ').filter(Boolean);
  const hits = tw.filter((w) => sw.includes(w)).length;
  return tw.length > 0 ? hits / tw.length : 0;
}
