import { useSyncExternalStore } from 'react';

/** Device-local SPRIQ preference. Never modify OS/browser accessibility settings. */
export type MotionPreference='system'|'full'|'reduced';
export type EffectiveMotion='full'|'reduced';
export interface MotionPreferenceState {
  preference:MotionPreference;
  effective:EffectiveMotion;
  reducedMotion:boolean;
  systemReduced:boolean;
}
export const MOTION_PREFERENCE_KEY='spriq_motion_preference_v1';
const QUERY='(prefers-reduced-motion: reduce)';
const DEFAULT_STATE:MotionPreferenceState=Object.freeze({
  preference:'system',effective:'full',reducedMotion:false,systemReduced:false,
});
let snapshot:MotionPreferenceState=DEFAULT_STATE;
let initialized=false;
let media:MediaQueryList|null=null;
const listeners=new Set<()=>void>();

function browserAvailable(){return typeof window!=='undefined'&&typeof document!=='undefined';}
function normalize(value:unknown):MotionPreference{
  return value==='full'||value==='reduced'||value==='system'?value:'system';
}
function readPreference():MotionPreference{
  try{return normalize(window.localStorage.getItem(MOTION_PREFERENCE_KEY));}
  catch{return 'system';}
}
function applyRoot(state:MotionPreferenceState){
  if(!browserAvailable())return;
  const root=document.documentElement;
  if(root){root.dataset.motion=state.effective;root.dataset.motionPreference=state.preference;}
}
function publish(preference:MotionPreference,systemReduced:boolean){
  const reducedMotion=preference==='reduced'||preference==='system'&&systemReduced;
  const effective:EffectiveMotion=reducedMotion?'reduced':'full';
  const differs=snapshot.preference!==preference||snapshot.systemReduced!==systemReduced||snapshot.effective!==effective;
  if(differs)snapshot=Object.freeze({preference,effective,reducedMotion,systemReduced});
  // Apply even on initial hydration when the effective values match the default.
  applyRoot(snapshot);
  if(differs)for(const listener of [...listeners]){try{listener();}catch{/* one consumer cannot block the setting */}}
}
function onMediaChange(event:MediaQueryListEvent){
  if(initialized)publish(snapshot.preference,typeof event.matches==='boolean'?event.matches:Boolean(media?.matches));
}
function onStorage(event:StorageEvent){
  if(!initialized||(event.key!==MOTION_PREFERENCE_KEY&&event.key!==null))return;
  try{if(event.storageArea&&event.storageArea!==window.localStorage)return;}catch{/* storage blocked: never overwrite the event */}
  publish(event.key===MOTION_PREFERENCE_KEY?normalize(event.newValue):readPreference(),Boolean(media?.matches));
}
function addMediaListener(value:MediaQueryList|null){
  if(!value)return;
  if(typeof value.addEventListener==='function')value.addEventListener('change',onMediaChange);
  else if(typeof value.addListener==='function')value.addListener(onMediaChange);
}
function removeMediaListener(value:MediaQueryList|null){
  if(!value)return;
  if(typeof value.removeEventListener==='function')value.removeEventListener('change',onMediaChange);
  else if(typeof value.removeListener==='function')value.removeListener(onMediaChange);
}

/** Initialize before React renders. Idempotent and cleanable for HMR / test environments. */
export function initializeMotionPreference():()=>void{
  if(!browserAvailable())return ()=>{};
  if(!initialized){
    initialized=true;
    try{media=typeof window.matchMedia==='function'?window.matchMedia(QUERY):null;}catch{media=null;}
    addMediaListener(media);
    window.addEventListener('storage',onStorage);
    publish(readPreference(),Boolean(media?.matches));
  }
  return disposeMotionPreference;
}
export function disposeMotionPreference():void{
  if(!initialized)return;
  initialized=false;
  removeMediaListener(media);media=null;
  if(browserAvailable())window.removeEventListener('storage',onStorage);
}
export function getMotionPreferenceState():MotionPreferenceState{
  if(!browserAvailable())return DEFAULT_STATE;
  initializeMotionPreference();
  return snapshot;
}
export function getMotionPreference():MotionPreference{return getMotionPreferenceState().preference;}
export function isReducedMotion():boolean{return getMotionPreferenceState().reducedMotion;}

/** Persist when possible; a storage failure still honors the choice in this tab. */
export function setMotionPreference(preference:MotionPreference):boolean{
  if(!browserAvailable()||normalize(preference)!==preference)return false;
  initializeMotionPreference();
  try{window.localStorage.setItem(MOTION_PREFERENCE_KEY,preference);}catch{/* device setting still takes effect now */}
  publish(preference,Boolean(media?.matches));
  return true;
}
export function subscribeMotionPreference(listener:()=>void):()=>void{
  initializeMotionPreference();
  listeners.add(listener);
  return ()=>listeners.delete(listener);
}
export function useMotionPreference():MotionPreferenceState{
  return useSyncExternalStore(subscribeMotionPreference,getMotionPreferenceState,()=>DEFAULT_STATE);
}
