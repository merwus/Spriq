import { useEffect, useState } from 'react';

/** Calendar/review clocks refresh from wall time, never from accumulated ticks.
 * The screen has nothing to refresh when the tab is hidden. */
export function useVisibleNow(intervalMs=60_000) {
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    let timer:number|undefined;
    const stop=()=>{if(timer!==undefined)window.clearInterval(timer);timer=undefined;};
    const restart=(refresh:boolean)=>{
      stop();
      if(document.hidden)return;
      if(refresh)setNow(Date.now());
      timer=window.setInterval(()=>{if(!document.hidden)setNow(Date.now());},intervalMs);
    };
    const sync=()=>restart(true);
    restart(false);
    document.addEventListener('visibilitychange',sync);
    return ()=>{stop();document.removeEventListener('visibilitychange',sync);};
  },[intervalMs]);
  return [now,setNow] as const;
}
