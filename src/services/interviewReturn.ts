import type { AnalyzedVacancy } from './interviewAnalyzer';
import type { RoundMode, RoundPlan } from './interviewPlanner';

// A recommendation temporarily takes the learner out of this route. Store only an opaque token in browser
// history; the private role, pasted vacancy and plan stay in JS memory, across this one Back operation only.
export type HubReturnState = {
  tab:'tracks'|'vacancy'; custom:AnalyzedVacancy|null; roleId:string; specialization:string;
  plan:RoundPlan; mode:RoundMode; limit:number;
  scratch:{title:string;description:string;result:AnalyzedVacancy|null};
};
const field='spriqInterviewRoadmapReturn';
let memory:{token:string;scope:string;value:HubReturnState;expires:number}|null=null;
let expiry:ReturnType<typeof setTimeout>|undefined;
function forget(){memory=null;clearTimeout(expiry);expiry=undefined;}
export function stashInterviewReturn(scope:string,value:HubReturnState) {
  forget();
  try {const token=globalThis.crypto.randomUUID();history.replaceState({...history.state,[field]:token},'');
    memory={token,scope,value,expires:Date.now()+60*60_000};expiry=setTimeout(forget,60*60_000);
  }catch{/* Navigation is still available if the browser forbids history writes. */}
}
export function readInterviewReturn(scope:string):HubReturnState|null {
  try{return memory?.scope===scope&&memory.token===history.state?.[field]&&memory.expires>Date.now()?memory.value:null;}catch{return null;}
}
export function consumeInterviewReturn(scope:string){
  if(!memory)return;
  // One snapshot per tab, not a browsing history. An unrelated visit invalidates it.
  const matched=readInterviewReturn(scope)!==null;forget();
  if(matched)try{const next={...history.state};delete next[field];history.replaceState(next,'');}catch{/* Already consumed in memory. */}
}
