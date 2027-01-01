import type { InterviewQuestion, InterviewTrack } from '../data/interviewCatalog';
import type { SandboxRunResult } from './codeSandbox';
import { initialInterviewWorkspace,interviewWorkspaceRunnable,interviewWorkspaceComplete,validateInterviewWorkspace,type InterviewWorkspaceState } from './interviewWorkspace.ts';

export type InterviewMode = 'practice' | 'mock';
export type InterviewVerdict = 'correct' | 'incorrect' | 'manual' | 'unavailable';
export interface InterviewAnswer {
  selected?: number[]; order?: number[]; pairs?: Record<number, number>; text?: string;
  rubric?: number[]; verdict?: InterviewVerdict; evidence?: string; workspace?:InterviewWorkspaceState;
}
export interface InterviewDraft {
  version: 1; trackId: string; questionIds: string[]; mode: InterviewMode;
  startedAt: number; deadline: number | null; index: number;
  answers: Record<string, InterviewAnswer>;
}
interface Counts { total: number; checked: number; correct: number; manual: number; skipped: number; unavailable: number }
export interface InterviewSessionSummary extends Counts {
  sessionId: string; trackId: string; trackTitle: string; mode: InterviewMode; completedAt: number;
  durationSeconds: number; scorePct: number | null;
  competencies: Array<Counts & { name: string }>; missedQuestionIds: string[];
}

// Deterministic on reload, but never start an ordering question already solved.
export function shuffledIndices(count: number, seed: string): number[] {
  let n = 2166136261;
  for (const char of seed) n = Math.imul(n ^ char.charCodeAt(0), 16777619);
  const items = Array.from({length: count}, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
    const j = (n >>> 0) % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  if (count > 1 && items.every((v, i) => v === i)) [items[0], items[1]] = [items[1], items[0]];
  return items;
}
export function readyToSubmit(q: InterviewQuestion, a: InterviewAnswer): boolean {
  switch(q.type) {
    case 'single': return a.selected?.length === 1;
    case 'multi': return Boolean(a.selected?.length);
    case 'ordering': return q.orderedItems.length > 0;
    case 'matching': return q.pairs.every((_, i) => Number.isInteger(a.pairs?.[i]));
    case 'open': return q.manualCode?.workspace?interviewWorkspaceComplete(q.manualCode,a.workspace??initialInterviewWorkspace(q.manualCode)):Boolean((a.text??q.manualCode?.starterCode)?.trim());
    case 'code': return q.workspace?interviewWorkspaceRunnable(q,a.workspace??initialInterviewWorkspace(q)):Boolean((a.text ?? q.starterCode).trim());
  }
}
export function assessAnswer(q: InterviewQuestion, a: InterviewAnswer): InterviewVerdict | undefined {
  if (!readyToSubmit(q, a)) return;
  let ok: boolean;
  switch(q.type) {
    case 'open': return 'manual'; // No proxy based on keywords, length, or a checklist.
    case 'code': return; // Real execution must supply evidence.
    case 'single': ok = a.selected?.[0] === q.correctIndex; break;
    case 'multi': ok = a.selected?.length === q.correctIndices.length && q.correctIndices.every(i => a.selected?.includes(i)); break;
    case 'matching': ok = q.pairs.every((_, i) => a.pairs?.[i] === i); break;
    case 'ordering': {
      const order = a.order ?? shuffledIndices(q.orderedItems.length, q.id);
      ok = order.length === q.orderedItems.length && order.every((v, i) => i === v); break;
    }
  }
  return ok ? 'correct' : 'incorrect';
}
export function assessCode(res: SandboxRunResult): Pick<InterviewAnswer, 'verdict'|'evidence'> {
  const available = res.verification === 'executed' && typeof res.passedTest === 'boolean';
  const verdict = !available ? 'unavailable' : res.ok && res.exitCode === 0 && res.passedTest === true ? 'correct' : 'incorrect';
  const evidence = [res.engine, res.testNote, ...(res.testResults ?? []).slice(0, 10).map(t => (t.passed ? '✓ ' : '× ') + t.name + (t.detail ? ': ' + t.detail : '')), res.stderr, res.stdout && 'Вывод:\n'+res.stdout].filter(Boolean).join('\n').slice(0, 4800);
  return { verdict, evidence };
}
const counts = (): Counts => ({total:0, checked:0, correct:0, manual:0, skipped:0, unavailable:0});
function add(c: Counts, v?: InterviewVerdict) {
  c.total++;
  if(v === 'correct' || v === 'incorrect') { c.checked++; if(v === 'correct') c.correct++; }
  else if(v === 'manual') c.manual++;
  else if(v === 'unavailable') c.unavailable++;
  else c.skipped++;
}
export function summarizeInterview(track: InterviewTrack, draft: InterviewDraft, sessionId: string, now = Date.now()): InterviewSessionSummary {
  const sum = counts(), groups = new Map<string, Counts>(), missedQuestionIds: string[] = [];
  for(const q of track.questions) {
    const v = draft.answers[q.id]?.verdict, gc = groups.get(q.competency) ?? counts();
    add(sum, v); add(gc, v); groups.set(q.competency, gc);
    if(v === 'incorrect') missedQuestionIds.push(q.id);
  }
  return { ...sum, sessionId, trackId:track.id, trackTitle:track.title, mode:draft.mode, completedAt:now,
    durationSeconds:Math.max(0, Math.floor(((draft.deadline ? Math.min(now, draft.deadline) : now) - draft.startedAt)/1000)),
    scorePct:sum.checked ? Math.round(100*sum.correct/sum.checked) : null,
    competencies:[...groups].map(([name, c]) => ({name,...c})), missedQuestionIds };
}
export function makeInterviewDraft(track: InterviewTrack, mode: InterviewMode, minutes?: number, now=Date.now()): InterviewDraft {
  return {version:1,trackId:track.id,questionIds:track.questions.map(q=>q.id),mode,startedAt:now,
    deadline:Number.isFinite(minutes) && minutes! > 0 ? now+minutes!*60000 : null,index:0,answers:{}};
}
function key(scope: string, id: string) { return 'spriq.interview.session.v1:'+encodeURIComponent(scope)+':'+encodeURIComponent(id); }
export function hasInterviewDraft(scope: string,id: string): boolean {
  try { return Boolean(localStorage.getItem(key(scope,id))); } catch { return false; }
}
export function clearInterviewDraft(scope: string,id: string): void {
  try { localStorage.removeItem(key(scope,id)); } catch { /* unavailable storage */ }
}
export function saveInterviewDraft(scope: string,id: string,d: InterviewDraft): boolean {
  try { const raw=JSON.stringify(d);if(raw.length>2400000)return false;localStorage.setItem(key(scope,id),raw); return true; } catch { return false; }
}
export function readInterviewDraft(scope:string,id:string,track:InterviewTrack,mode:InterviewMode): InterviewDraft | null {
  try {
    const raw = localStorage.getItem(key(scope,id));
    if(!raw || raw.length > 2400000) return null;
    const d:InterviewDraft = JSON.parse(raw);
    if(d?.version!==1 || d.trackId!==track.id || d.mode!==mode || !Number.isInteger(d.index) || d.index<0 || d.index>=track.questions.length ||
      !Number.isFinite(d.startedAt) || d.startedAt<=0 || !(d.deadline===null || (Number.isFinite(d.deadline) && d.deadline>d.startedAt)) ||
      !Array.isArray(d.questionIds) || d.questionIds.length!==track.questions.length || !track.questions.every((q,i)=>q.id===d.questionIds[i]) ||
      !d.answers || typeof d.answers!=='object' || Array.isArray(d.answers)) return null;
    const clean:Record<string,InterviewAnswer> = {};
    for(const q of track.questions) {
      const a = d.answers[q.id]; if(!a || typeof a !== 'object') continue;
      const val:InterviewAnswer = {};
      const indices = (v:unknown, n:number): v is number[] => Array.isArray(v) && v.length<=n && new Set(v).size===v.length && v.every(i=>Number.isInteger(i) && i>=0 && i<n);
      if((q.type==='single'||q.type==='multi') && indices(a.selected,q.options.length)) val.selected=a.selected;
      if(q.type==='ordering' && indices(a.order,q.orderedItems.length) && a.order.length===q.orderedItems.length) val.order=a.order;
      if(q.type==='matching' && a.pairs && typeof a.pairs==='object') val.pairs=Object.fromEntries(q.pairs.flatMap((_,i)=>indices([a.pairs?.[i]],q.pairs.length)?[[i,a.pairs![i]]]:[]));
      if((q.type==='open'||q.type==='code') && typeof a.text==='string') val.text=a.text.slice(0,q.type==='code'||q.manualCode?32000:12000);
      if(q.type==='open' && indices(a.rubric,q.rubric.length)) val.rubric=a.rubric;
      if((q.type==='code'&&q.workspace)||(q.type==='open'&&q.manualCode?.workspace)){const ws=validateInterviewWorkspace(a.workspace);if(ws)val.workspace=ws;}
      if(q.type==='code' && (!q.workspace||(val.workspace&&interviewWorkspaceRunnable(q,val.workspace))) && ['correct','incorrect','unavailable'].includes(a.verdict??'')) {
        val.verdict=a.verdict; if(typeof a.evidence==='string') val.evidence=a.evidence.slice(0,4800);
      } else if(a.verdict && !(q.type==='open'&&q.manualCode?.workspace&&!val.workspace)) val.verdict=assessAnswer(q,val);
      clean[q.id]=val;
    }
    return {...d,answers:clean};
  } catch {return null;}
}
