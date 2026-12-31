import { useEffect, useLayoutEffect, useRef } from 'react';
import type { CustomCourse } from '../../data/customCoursesCatalog';

type Point={x:number;y:number};
const rowSelector='[data-motion-row-id]';
const preference='(prefers-reduced-motion: reduce)';
const motionAllowed=()=>typeof document!=='undefined'&&document.visibilityState!=='hidden'&&!window.matchMedia(preference).matches;

function visibleRows(root:HTMLElement){
  const rows:{id:string;node:HTMLElement;rect:DOMRect}[]=[];
  for(const node of root.querySelectorAll<HTMLElement>(rowSelector)){
    const id=node.dataset.motionRowId,rect=node.getBoundingClientRect();
    const clip=node.closest<HTMLElement>('.studio-step-list,.studio-outline')?.getBoundingClientRect();
    if(!id||!rect.height||!rect.width||rect.bottom<=Math.max(0,clip?.top??0)||rect.top>=Math.min(window.innerHeight,clip?.bottom??window.innerHeight))continue;
    if(rect.right<=0||rect.left>=window.innerWidth)continue;
    rows.push({id,node,rect});
    // Limit work to the visible portion of the two compact editor lists.
    if(rows.length>=26)break;
  }
  return rows;
}

/** FLIP per explicit structural action only. DOM order and focus change immediately. */
export function useStudioTreeMotion(modules:CustomCourse['modules']){
  const rootRef=useRef<HTMLElement>(null);
  const pending=useRef<{capturedAt:number;rows:Map<string,Point>}|null>(null);
  const running=useRef(new Set<Animation>());

  function snapshotRows(){
    const root=rootRef.current;
    if(!root||!motionAllowed()){pending.current=null;return;}
    const points=new Map(visibleRows(root).map(({id,rect})=>[id,{x:rect.left,y:rect.top}]));
    // On rapid repeated reorder, take the current rendered location before
    // cancelling the old transform, so the new move starts where the row was.
    for(const animation of running.current)animation.cancel();
    running.current.clear();
    pending.current={capturedAt:performance.now(),rows:points};
  }

  useLayoutEffect(()=>{
    const root=rootRef.current, snapshot=pending.current;pending.current=null;
    if(!root||!snapshot||!motionAllowed()||performance.now()-snapshot.capturedAt>500)return;
    const tokens=getComputedStyle(root);
    const raw=tokens.getPropertyValue('--motion-state').trim();
    const duration=Math.min(260,Math.max(120,Number.parseFloat(raw)*(raw.endsWith('ms')?1:1000)||200));
    const easing=tokens.getPropertyValue('--motion-ease').trim()||'cubic-bezier(.2,.8,.2,1)';
    let animated=0;
    for(const {node,id,rect} of visibleRows(root)){
      const before=snapshot.rows.get(id);if(!before||typeof node.animate!=='function')continue;
      const x=before.x-rect.left,y=before.y-rect.top,dist=Math.hypot(x,y);
      if(dist<2||dist>170)continue;
      const animation=node.animate([{transform:`translate(${x}px,${y}px)`},{transform:'translate(0,0)'}],{duration,easing});
      running.current.add(animation);
      const forget=()=>running.current.delete(animation);
      animation.onfinish=forget;animation.oncancel=forget;
      if(++animated>=12)break;
    }
  },[modules]);

  useEffect(()=>{
    const active=running.current;
    const media=window.matchMedia(preference);
    const cancelWhenHidden=()=>{if(media.matches||document.hidden){for(const a of active)a.cancel();active.clear();}};
    media.addEventListener('change',cancelWhenHidden);
    document.addEventListener('visibilitychange',cancelWhenHidden);
    return()=>{
      media.removeEventListener('change',cancelWhenHidden);
      document.removeEventListener('visibilitychange',cancelWhenHidden);
      for(const a of active)a.cancel();
      active.clear();
    };
  },[]);

  return {rootRef,snapshotRows};
}
