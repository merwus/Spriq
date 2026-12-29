import type { CefrLevel, EnglishVocabItem } from '../data/englishTypes';

interface CompactVocabEntry {
  id: string;
  w: string;
  p: string;
  s: string;
  t: string;
  e?: string;
  er?: string;
  v?: string;
}

export interface VocabManifest {
  total: number;
  levels: Record<CefrLevel, { count: number; withExamples: number; file: string }>;
}

const levelCache = new Map<CefrLevel, EnglishVocabItem[]>();
const inflight = new Map<CefrLevel, Promise<EnglishVocabItem[]>>();
let manifestCache: VocabManifest | null = null;

function expand(raw: CompactVocabEntry, cefr: CefrLevel): EnglishVocabItem {
  return {
    id: raw.id,
    cefr,
    word: raw.w,
    transcription: raw.p,
    partOfSpeech: raw.s,
    translation: raw.t,
    example: raw.e ?? '',
    exampleRu: raw.er ?? '',
    verbForms: raw.v,
  };
}

export async function loadVocabManifest(): Promise<VocabManifest> {
  if (manifestCache) return manifestCache;
  try {
    const res = await fetch('/data/vocab/en_manifest.json');
    if (res.ok) {
      const data = (await res.json()) as VocabManifest;
      manifestCache = data;
      return data;
    }
  } catch {
    // Fallback static summary
  }
  return {
    total: 8501,
    levels: {
      A0: { count: 1020, withExamples: 945, file: '/data/vocab/en_a0.json' },
      A1: { count: 1100, withExamples: 889, file: '/data/vocab/en_a1.json' },
      A2: { count: 1250, withExamples: 1100, file: '/data/vocab/en_a2.json' },
      B1: { count: 1450, withExamples: 842, file: '/data/vocab/en_b1.json' },
      B2: { count: 1431, withExamples: 376, file: '/data/vocab/en_b2.json' },
      C1: { count: 1150, withExamples: 521, file: '/data/vocab/en_c1.json' },
      C2: { count: 1100, withExamples: 53, file: '/data/vocab/en_c2.json' },
    },
  };
}

export function getCachedVocabLevel(cefr: CefrLevel): EnglishVocabItem[] | null {
  return levelCache.get(cefr) ?? null;
}

export async function loadVocabLevel(cefr: CefrLevel): Promise<EnglishVocabItem[]> {
  const cached = levelCache.get(cefr);
  if (cached) return cached;

  const pending = inflight.get(cefr);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const res = await fetch(`/data/vocab/en_${cefr.toLowerCase()}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = (await res.json()) as CompactVocabEntry[];
      const expanded = raw.map((item) => expand(item, cefr));
      levelCache.set(cefr, expanded);
      return expanded;
    } finally {
      inflight.delete(cefr);
    }
  })();

  inflight.set(cefr, promise);
  return promise;
}
