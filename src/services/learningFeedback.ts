import { getAuthHeaders, observeAuthSessionResponse } from './authApi';

export interface ReviewMeta { id:string; title:string; revision:number; active:boolean; claimed:boolean; expiresAt:string }
export interface ReviewVersion { revision:number; createdAt:string; answer:string; comment:string|null; notes:string[]; checkedAt:string|null }
export interface Review extends ReviewMeta { prompt:string; rubric:string[]; versions:ReviewVersion[] }
export interface GroupMeta {id:string;title:string;owner:boolean}
export interface Group extends GroupMeta {invitesOpen:boolean;members:{id:string;alias:string}[]; tasks:{id:string;title:string;due:string;instructions:string;courseId:string|null;mine:boolean;completed?:number}[]}
export interface Desk {mine:ReviewMeta[];incoming:ReviewMeta[];groups:GroupMeta[]}
export interface Ticket {id?:string;token:string;expiresAt:string;revision?:number}
export interface SignalAnalysis {minimum:number;currentRevision:number|null;steps:{revision:number;stepId:string;title:string;reached:number;attempted:number|null;independent:number|null;helped:number|null}[]}
export type SignalKind='reached'|'miss'|'pass'|'help'|'attempt';
export async function learningFeedback<T>(path:string,method='GET',body?:unknown,account?:number|null):Promise<T>{
  const res=await fetch('/api/learning-feedback'+path+(account===undefined?'':'?account='+encodeURIComponent(account??'guest')),{
    method,credentials:'include',cache:'no-store',headers:{...getAuthHeaders(),...(body===undefined?{}:{'Content-Type':'application/json'})},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),
  });
  await observeAuthSessionResponse(res);
  const result=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(typeof result.detail==='string'?result.detail:res.status===422?'Проверьте длину и формат полей.':'Сервис недоступен. Попробуйте ещё раз.');
  return result as T;
}
export function inviteHref(kind:'review'|'group',token:string){
  const u=new URL(window.location.href);u.search='';u.hash='/custom_courses?'+new URLSearchParams({[kind]:token});return u.href;
}
export function feedbackTarget(hash:string){
  const [route,query]=hash.split('?'); if(route!=='#/custom_courses'||!query)return null;
  const p=new URLSearchParams(query);
  for(const kind of ['review','group'] as const){const token=p.get(kind);if(token&&/^[\w-]{43}$/.test(token))return {kind,token};}
  return null;
}
