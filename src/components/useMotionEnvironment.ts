import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

// External browser flags need subscriptions, not a matchMedia check performed only on mount.
const reducedQuery='(prefers-reduced-motion: reduce)';
const listenReduced=(notify:()=>void)=>{
  if(typeof window==='undefined'||typeof window.matchMedia!=='function')return ()=>{};
  const mq=window.matchMedia(reducedQuery);
  mq.addEventListener('change',notify);
  return ()=>mq.removeEventListener('change',notify);
};
const readReduced=()=>typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia(reducedQuery).matches;
const listenVisible=(notify:()=>void)=>{
  if(typeof document==='undefined')return ()=>{};
  document.addEventListener('visibilitychange',notify);
  return ()=>document.removeEventListener('visibilitychange',notify);
};
const readVisible=()=>typeof document!=='undefined'&&!document.hidden;
const falseFlag=()=>false;

export function useMotionEnvironment(ref:RefObject<Element|null>) {
  const reduced=useSyncExternalStore(listenReduced,readReduced,falseFlag);
  const pageVisible=useSyncExternalStore(listenVisible,readVisible,falseFlag);
  const [intersecting,setIntersecting]=useState(()=>typeof IntersectionObserver==='undefined');
  useEffect(()=>{
    const target=ref.current;
    if(!target||typeof IntersectionObserver==='undefined')return;
    const observer=new IntersectionObserver(entries=>{
      const entry=entries.find(x=>x.target===target);
      if(entry)setIntersecting(entry.isIntersecting&&entry.intersectionRatio>=0.15);
    },{threshold:[0,0.15]});
    observer.observe(target);
    return ()=>observer.disconnect();
  },[ref]);
  return {reduced,visible:pageVisible&&intersecting,pageVisible,intersecting};
}
