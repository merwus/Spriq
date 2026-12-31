/** Conservative text matching of recognition output, not phonetic assessment. */
export type PronunciationOutcome = 'matched' | 'different' | 'uncertain' | 'no-speech' | 'skipped';
export interface RecognizedWord { text: string; start: number; end: number; confidence: number | null }
export interface RecognitionInput { transcript: string; confidence: number | null; words: RecognizedWord[]; engine?: string; locale?: string }
export interface PronunciationComparison {
  exact: boolean;
  targetTokens: string[];
  transcriptTokens: string[];
  matched: string[];
  missing: string[];
  extra: string[];
  alignment: { kind: 'matched' | 'missing' | 'extra'; text: string }[];
}
export interface PronunciationPracticeResult {
  outcome: PronunciationOutcome;
  transcript: string;
  confidence: number | null;
  comparison: PronunciationComparison;
  engine: string | null;
  locale: string;
  reason?: 'low-confidence' | 'no-speech' | 'short-recording' | 'manual-skip';
}
export const MIN_TRANSCRIPT_CONFIDENCE = 0.72;
export const MIN_WORD_CONFIDENCE = 0.60;

export function baseSpeechLocale(locale: string): 'en' | 'de' | 'fr' | 'es' | 'zh' | null {
  const base=locale.trim().toLowerCase().split(/[-_]/u)[0];
  return base==='en'||base==='de'||base==='fr'||base==='es'||base==='zh'?base:null;
}
export function pronunciationTokens(value: string, locale: string): string[] {
  const base=baseSpeechLocale(locale)??'en';
  // NFC keeps all diacritics. Punctuation, spacing and letter case are not
  // graded as speech; accents, ß, accented ü and distinct Han characters are.
  const text=value.normalize('NFC').toLocaleLowerCase(base);
  if(base==='zh'){
    const letters=text.replace(/[^\p{L}\p{M}\p{N}]/gu,'');
    if(typeof Intl.Segmenter!=='undefined')return Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(letters),s=>s.segment);
    return Array.from(letters);
  }
  return text.match(/[\p{L}\p{M}\p{N}]+/gu)??[];
}

export function comparePronunciation(target: string, transcript: string, locale: string): PronunciationComparison {
  const allTarget=pronunciationTokens(target,locale),allTranscript=pronunciationTokens(transcript,locale);
  const targetTokens=allTarget.slice(0,2000),transcriptTokens=allTranscript.slice(0,2000);
  const fullComparison=allTarget.length===targetTokens.length&&allTranscript.length===transcriptTokens.length;
  // LCS: a repeated or reordered word cannot count twice as a correct match.
  const a=targetTokens,b=transcriptTokens,cols=b.length+1;
  const dp=new Uint16Array((a.length+1)*cols);
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--){
    dp[i*cols+j]=a[i]===b[j]?1+dp[(i+1)*cols+j+1]:Math.max(dp[(i+1)*cols+j],dp[i*cols+j+1]);
  }
  const alignment:PronunciationComparison['alignment']=[];let i=0,j=0;
  while(i<a.length||j<b.length){
    if(i<a.length&&j<b.length&&a[i]===b[j]){alignment.push({kind:'matched',text:a[i++]});j++;}
    else if(i<a.length&&(j>=b.length||dp[(i+1)*cols+j]>=dp[i*cols+j+1]))alignment.push({kind:'missing',text:a[i++]});
    else alignment.push({kind:'extra',text:b[j++]});
  }
  const missing=alignment.filter(x=>x.kind==='missing').map(x=>x.text),extra=alignment.filter(x=>x.kind==='extra').map(x=>x.text);
  return {targetTokens,transcriptTokens,exact:fullComparison&&a.length>0&&missing.length===0&&extra.length===0,matched:alignment.filter(x=>x.kind==='matched').map(x=>x.text),missing,extra,alignment};
}
function acceptableConfidence(value: unknown, min: number): value is number {
  return typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=1;
}
export function assessPronunciation(target: string, locale: string, recognized: RecognitionInput):PronunciationPracticeResult{
  const transcript=recognized.transcript.trim();
  const comparison=comparePronunciation(target,transcript,locale);
  const confidence=typeof recognized.confidence==='number'&&Number.isFinite(recognized.confidence)&&recognized.confidence>=0&&recognized.confidence<=1?recognized.confidence:null;
  const common={transcript,confidence,comparison,engine:recognized.engine??null,locale:recognized.locale??locale};
  if(!comparison.transcriptTokens.length)return {...common,outcome:'no-speech',reason:'no-speech'};
  const reliable=acceptableConfidence(confidence,MIN_TRANSCRIPT_CONFIDENCE)&&recognized.words.length>0&&recognized.words.every(w=>acceptableConfidence(w.confidence,MIN_WORD_CONFIDENCE));
  if(!reliable)return {...common,outcome:'uncertain',reason:'low-confidence'};
  return {...common,outcome:comparison.exact?'matched':'different'};
}
export function emptyPracticeResult(target:string,locale:string,outcome:'no-speech'|'uncertain'|'skipped',reason:PronunciationPracticeResult['reason']):PronunciationPracticeResult{
  return {outcome,transcript:'',confidence:null,comparison:comparePronunciation(target,'',locale),engine:null,locale,reason};
}
