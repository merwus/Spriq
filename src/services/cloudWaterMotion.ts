import type { VoronoiMapLayout } from './voronoiCloudEngine';
import {
  deformWaterPath,hoverEnvelope,isWaterActive,prepareWaterPath,rippleRadius,waterOffset,waterRadius,waveProgress,
  WATER_MAX_WAVES,type WaterPoint,type WaterHover,type WaterWave,type WaterField,
} from './cloudWaterGeometry';

interface PointerSample {clientX:number;clientY:number;at:number}
const attr=(element:Element|null|undefined,name:string,value:string)=>{
  if(element&&element.getAttribute(name)!==value)element.setAttribute(name,value);
};
const unattr=(element:Element|null|undefined,name:string)=>{if(element?.hasAttribute(name))element.removeAttribute(name);};
const fmt=(n:number)=>n.toFixed(2);
const FRAME_FLOOR_MS=1000/45;

/** Event-driven SVG surface. One coalescing RAF while input/settling is live.
 * There is no state update or Voronoi solve in a frame; all geometry was supplied
 * by the stable React render before this surface was mounted. */
export function mountCloudWaterMotion(svg:SVGSVGElement,layout:VoronoiMapLayout):()=>void {
  const shapeNodes=[...svg.querySelectorAll<SVGPathElement>('[data-water-path]')];
  const textNodes=[...svg.querySelectorAll<SVGTextElement>('[data-water-label]')];
  const paths=layout.cells.map((cell,index)=>({
    base:cell.softPath,prepared:prepareWaterPath(cell.softPath),path:shapeNodes[index],
    label:textNodes[index],anchor:{x:cell.titleX,y:cell.titleY},
  }));
  const sheen=svg.querySelector<SVGCircleElement>('[data-water-sheen]');
  const ripples=[...svg.querySelectorAll<SVGGElement>('[data-water-ripple]')];
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const fine=window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
  let visible=typeof IntersectionObserver==='undefined';
  let raf:number|null=null,lastRender=0,hover:WaterHover|null=null,previous:WaterHover|null=null;
  let waves:WaterWave[]=[],pendingMove:PointerSample|null=null,pendingClick:PointerSample|null=null;
  let lastWave:WaterPoint|null=null,lastWaveAt=-Infinity;
  let disposed=false;

  function restore(){
    for(const entry of paths){attr(entry.path,'d',entry.base);unattr(entry.label,'transform');}
    attr(sheen,'opacity','0');
    for(const ring of ripples)attr(ring,'opacity','0');
    attr(svg,'data-water-active','false');
  }
  function stop(){
    if(raf!==null){cancelAnimationFrame(raf);raf=null;}
    pendingMove=null;pendingClick=null;hover=null;previous=null;waves=[];lastWave=null;lastWaveAt=-Infinity;lastRender=0;
    restore();
  }
  const enabled=()=>!disposed&&visible&&!document.hidden&&!reduced.matches&&fine.matches;
  const sample=(e:PointerEvent):PointerSample=>({clientX:e.clientX,clientY:e.clientY,at:performance.now()});
  const accepts=(e:PointerEvent)=>e.pointerType!=='touch'&&enabled();

  function convert(input:PointerSample):WaterPoint|null{
    const rect=svg.getBoundingClientRect();
    const scale=Math.min(rect.width/layout.width,rect.height/layout.height);
    if(!(scale>0))return null;
    const x=(input.clientX-rect.left-(rect.width-layout.width*scale)*.5)/scale;
    const y=(input.clientY-rect.top-(rect.height-layout.height*scale)*.5)/scale;
    if(x<0||y<0||x>layout.width||y>layout.height)return null;
    return {x,y};
  }
  function addWave(p:WaterPoint,at:number,click:boolean,strength:number) {
    waves=[...waves.slice(-(WATER_MAX_WAVES-1)),{...p,at,click,strength}];
    lastWave=p;lastWaveAt=at;
  }
  function consumeMotion(input:PointerSample) {
    const p=convert(input);if(!p)return;
    const diffX=previous?p.x-previous.x:0,diffY=previous?p.y-previous.y:0;
    const distance=Math.hypot(diffX,diffY);
    // Browser event coalescing may repeat identical positions. Never sustain
    // motion when nothing actually moved.
    if(previous&&distance<.45)return;
    const speed=previous?distance/Math.max(8,input.at-previous.at):0;
    const strength=Math.min(1.25,.58+speed*.23);
    const length=Math.max(1,distance);
    hover={...p,at:input.at,strength,dx:diffX/length,dy:diffY/length};
    previous=hover;
    if(!lastWave||input.at-lastWaveAt>=68&&Math.hypot(p.x-lastWave.x,p.y-lastWave.y)>=11)addWave(p,input.at,false,strength);
  }
  function consumeClick(input:PointerSample){
    const p=convert(input);if(!p)return;
    hover={...p,at:input.at,strength:1.15,dx:0,dy:0};
    previous=hover;
    addWave(p,input.at,true,1.22);
  }
  function paint(field:WaterField){
    for(const entry of paths){
      if(entry.prepared)attr(entry.path,'d',deformWaterPath(entry.prepared,field));
      const delta=waterOffset(entry.anchor,field);
      if(Math.hypot(delta.x,delta.y)<.13)unattr(entry.label,'transform');
      else attr(entry.label,'transform','translate('+fmt(delta.x*.56)+' '+fmt(delta.y*.56)+')');
    }
    const pressure=hoverEnvelope(field.hover,field.now);
    if(field.hover&&pressure>.002){
      attr(sheen,'transform','translate('+fmt(field.hover.x)+' '+fmt(field.hover.y)+') scale('+fmt(waterRadius(field.width,field.height)*.67)+')');
      attr(sheen,'opacity',fmt(.84*pressure));
    }else attr(sheen,'opacity','0');
    for(let i=0;i<ripples.length;i++){
      const ring=ripples[i],wave=field.waves[i];
      if(!wave){attr(ring,'opacity','0');continue;}
      const progress=waveProgress(wave,field.now);
      const radius=rippleRadius(wave,field.now,field.width,field.height);
      attr(ring,'transform','translate('+fmt(wave.x)+' '+fmt(wave.y)+') scale('+fmt(radius)+')');
      attr(ring,'opacity',fmt((wave.click?.88:.46)*(1-progress)**1.35));
    }
  }
  function schedule(){
    if(raf===null&&enabled())raf=requestAnimationFrame(frame);
  }
  function frame(now:number){
    raf=null;
    if(!enabled()){stop();return;}
    if(lastRender&&now-lastRender<FRAME_FLOOR_MS){schedule();return;}
    lastRender=now;
    // At most the latest move and the most recent click are consumed in one frame.
    if(pendingMove){const input=pendingMove;pendingMove=null;consumeMotion(input);}
    if(pendingClick){const input=pendingClick;pendingClick=null;consumeClick(input);}
    waves=waves.filter(w=>waveProgress(w,now)<1);
    const field:WaterField={width:layout.width,height:layout.height,now,hover,waves};
    if(!isWaterActive(field)){stop();return;}
    attr(svg,'data-water-active','true');
    paint(field);
    schedule();
  }
  function pointerMove(e:PointerEvent){if(accepts(e)){pendingMove=sample(e);schedule();}}
  function pointerDown(e:PointerEvent){if(e.button===0&&accepts(e)){pendingClick=sample(e);schedule();}}
  function pointerLeave(){
    pendingMove=null;
    if(hover){
      // Start returning the pressure field promptly; already travelling rings
      // complete their finite fade instead of snapping.
      hover={...hover,at:Math.min(hover.at,performance.now()-65)};
    }
    previous=null;
    if(hover||waves.length)schedule();else stop();
  }
  function conditionsChanged(){if(!enabled())stop();}
  const observer=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
    const entry=entries.find(x=>x.target===svg);
    if(entry){visible=entry.isIntersecting;conditionsChanged();}
  },{threshold:0}):null;
  observer?.observe(svg);
  reduced.addEventListener('change',conditionsChanged);
  fine.addEventListener('change',conditionsChanged);
  document.addEventListener('visibilitychange',conditionsChanged);
  svg.addEventListener('pointermove',pointerMove,{passive:true});
  svg.addEventListener('pointerdown',pointerDown,{passive:true});
  svg.addEventListener('pointerleave',pointerLeave,{passive:true});
  svg.addEventListener('pointercancel',stop,{passive:true});
  restore();
  return ()=>{
    disposed=true;stop();observer?.disconnect();
    reduced.removeEventListener('change',conditionsChanged);fine.removeEventListener('change',conditionsChanged);
    document.removeEventListener('visibilitychange',conditionsChanged);
    svg.removeEventListener('pointermove',pointerMove);svg.removeEventListener('pointerdown',pointerDown);
    svg.removeEventListener('pointerleave',pointerLeave);svg.removeEventListener('pointercancel',stop);
  };
}
