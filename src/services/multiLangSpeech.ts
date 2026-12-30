/**
 * Универсальный синтез и распознавание речи для всех 5 языков Spriq:
 * EN (en-US/en-GB), DE (de-DE/de-AT), FR (fr-FR/fr-CA), ES (es-ES/es-MX), ZH (zh-CN/zh-TW).
 */

let cachedVoices: SpeechSynthesisVoice[] = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const refresh = () => {
    try {
      cachedVoices = window.speechSynthesis.getVoices();
    } catch {
      cachedVoices = [];
    }
  };
  refresh();
  if (typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', refresh);
  }
}

function pickVoice(bcp47: string): SpeechSynthesisVoice | undefined {
  const list = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
  const low = bcp47.toLowerCase();
  const exact = list.find((v) => v.lang.toLowerCase() === low);
  if (exact) return exact;
  const prefix = low.slice(0, 2);
  return list.find((v) => v.lang.toLowerCase().startsWith(prefix));
}

export function stopLangSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakLangText(
  text: string,
  bcp47: string,
  rate = 1,
  onEnd?: () => void,
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = bcp47;
    utter.rate = rate;
    const voice = pickVoice(bcp47);
    if (voice) utter.voice = voice;
    if (onEnd) {
      utter.onend = onEnd;
      utter.onerror = onEnd;
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function isLangSpeechRecognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function recognizeLangOnce(
  bcp47: string,
  onResult: (transcript: string) => void,
  onError: (reason: string) => void,
): () => void {
  const w = window as unknown as Record<
    string,
    new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((e: { error: string }) => void) | null;
      start: () => void;
      stop: () => void;
    }
  >;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    onError('Браузер не поддерживает распознавание речи');
    return () => undefined;
  }
  const rec = new Ctor();
  rec.lang = bcp47;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (e) => onResult(e.results?.[0]?.[0]?.transcript ?? '');
  rec.onerror = (e) =>
    onError(e.error === 'not-allowed' ? 'Доступ к микрофону запрещён' : `Ошибка микрофона: ${e.error}`);
  try {
    rec.start();
  } catch {
    onError('Не удалось запустить микрофон');
  }
  return () => {
    try {
      rec.stop();
    } catch {
      // ignore
    }
  };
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
