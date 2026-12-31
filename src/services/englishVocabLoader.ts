import { scenarioMaterials } from '../data/englishScenarios.ts';
import { englishLexicalContext } from '../data/englishLexicalQuality.ts';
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

// Summary of the learner-facing, merged inventory (including the course studio).
export const ENGLISH_MANIFEST_FALLBACK: VocabManifest = {
  "total": 8519,
  "levels": {
    "A0": {
      "count": 1021,
      "withExamples": 951,
      "file": "/data/vocab/en_a0.json"
    },
    "A1": {
      "count": 1102,
      "withExamples": 899,
      "file": "/data/vocab/en_a1.json"
    },
    "A2": {
      "count": 1253,
      "withExamples": 1110,
      "file": "/data/vocab/en_a2.json"
    },
    "B1": {
      "count": 1453,
      "withExamples": 856,
      "file": "/data/vocab/en_b1.json"
    },
    "B2": {
      "count": 1434,
      "withExamples": 387,
      "file": "/data/vocab/en_b2.json"
    },
    "C1": {
      "count": 1153,
      "withExamples": 531,
      "file": "/data/vocab/en_c1.json"
    },
    "C2": {
      "count": 1103,
      "withExamples": 63,
      "file": "/data/vocab/en_c2.json"
    }
  }
};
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
    ...englishLexicalContext(raw),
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
  return ENGLISH_MANIFEST_FALLBACK;
}

export function englishLevelInventory(raw: CompactVocabEntry[], cefr: CefrLevel): EnglishVocabItem[] {
  const entries = raw.map(item => expand(item,cefr));
  const terms = new Set(entries.map(v=>v.word.toLowerCase()));
  const studio = scenarioMaterials(cefr).vocab.filter(v=>!terms.has(v.word.toLowerCase()));
  return [...entries, ...studio];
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
      const expanded = englishLevelInventory(raw,cefr);
      levelCache.set(cefr, expanded);
      return expanded;
    } finally {
      inflight.delete(cefr);
    }
  })();

  inflight.set(cefr, promise);
  return promise;
}
