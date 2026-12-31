/**
 * Bounded, shader-free displacement of the immutable Voronoi presentation paths.
 * The actual Voronoi topology, input demand, share labels and filtering never change.
 * All coordinates use the map's own viewBox units.
 */
export interface WaterPoint {x:number;y:number}
type WaterBounds={minX:number;minY:number;maxX:number;maxY:number};
type Command={cmd:'M'|'Q'|'L';points:WaterPoint[]}|{cmd:'Z';points:[]};
export interface PreparedWaterPath {base:string;commands:Command[];bounds:WaterBounds;pointCount:number}
export interface WaterHover extends WaterPoint {at:number;strength:number;dx:number;dy:number}
export interface WaterWave extends WaterPoint {at:number;click:boolean;strength:number}
export interface WaterField {
  width:number;height:number;now:number;hover:WaterHover|null;waves:readonly WaterWave[];
}
export const WATER_HOVER_LIFETIME=440;
export const WATER_MOVE_WAVE_LIFETIME=430;
export const WATER_CLICK_WAVE_LIFETIME=640;
export const WATER_MAX_WAVES=4;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const point=(x:number,y:number):WaterPoint=>({x,y});
const smooth=(t:number)=>{const u=clamp(t,0,1);return u*u*(3-2*u);};

/** Densify long straight segments only once, keeping the zero-displacement shape
 * mathematically identical. A wave can then bend the middle of a long boundary,
 * instead of just pulling distant corners. The idle d string remains byte-exact. */
export function prepareWaterPath(base:string,maxSegment=32):PreparedWaterPath|null {
  const tokens=base.match(/[MLQZ]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi)??[];
  const residue=base.replace(/[MLQZ]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi,'').replace(/[\s,]/g,'');
  if(residue||!tokens.length||tokens.length>2000)return null;
  const segmentLength=clamp(maxSegment,12,100);
  const commands:Command[]=[];
  let i=0,previous:WaterPoint|null=null;
  const read=():WaterPoint|null=>{
    if(i+1>=tokens.length)return null;
    const x=Number(tokens[i++]),y=Number(tokens[i++]);
    return Number.isFinite(x)&&Number.isFinite(y)?point(x,y):null;
  };
  while(i<tokens.length){
    const c=tokens[i++];
    if(c==='Z'){commands.push({cmd:'Z',points:[]});continue;}
    if(c==='M'){
      const end=read();if(!end)return null;
      commands.push({cmd:'M',points:[end]});previous=end;
    }else if(c==='Q'){
      const control=read(),end=read();if(!control||!end||!previous)return null;
      commands.push({cmd:'Q',points:[control,end]});previous=end;
    }else if(c==='L'){
      const end=read();if(!end||!previous)return null;
      const start=previous, count=Math.max(1,Math.min(64,Math.ceil(Math.hypot(end.x-start.x,end.y-start.y)/segmentLength)));
      if(count===1)commands.push({cmd:'L',points:[end]});
      else {
        for(let n=1;n<=count;n++){
          const a=(n-.5)/count,b=n/count;
          commands.push({cmd:'Q',points:[point(start.x+(end.x-start.x)*a,start.y+(end.y-start.y)*a),point(start.x+(end.x-start.x)*b,start.y+(end.y-start.y)*b)]});
        }
      }
      previous=end;
    }else return null; // Only the engine's absolute M/L/Q/Z paths are expected.
  }
  const points=commands.flatMap(c=>c.points);
  if(!points.length)return null;
  return {base,commands,pointCount:points.length,bounds:{
    minX:Math.min(...points.map(p=>p.x)),minY:Math.min(...points.map(p=>p.y)),
    maxX:Math.max(...points.map(p=>p.x)),maxY:Math.max(...points.map(p=>p.y)),
  }};
}

export function hoverEnvelope(hover:WaterHover|null,now:number) {
  return hover?1-smooth((now-hover.at-45)/(WATER_HOVER_LIFETIME-45)):0;
}
export function waveProgress(wave:WaterWave,now:number) {
  return clamp((now-wave.at)/(wave.click?WATER_CLICK_WAVE_LIFETIME:WATER_MOVE_WAVE_LIFETIME),0,1);
}
export function waterRadius(width:number,height:number) {
  return clamp(Math.min(width,height)*.58,115,230);
}
export function rippleRadius(wave:WaterWave,now:number,width:number,height:number) {
  const progress=waveProgress(wave,now);
  return 9+waterRadius(width,height)*(wave.click?1.12:.76)*progress;
}
export function isWaterActive(field:WaterField):boolean {
  return hoverEnvelope(field.hover,field.now)>.001||field.waves.some(w=>waveProgress(w,field.now)<1);
}
function distanceToBounds(p:WaterPoint,b:WaterBounds) {
  return Math.hypot(Math.max(b.minX-p.x,0,p.x-b.maxX),Math.max(b.minY-p.y,0,p.y-b.maxY));
}
function nearPath(prepared:PreparedWaterPath,field:WaterField):boolean {
  const radius=waterRadius(field.width,field.height);
  if(field.hover&&hoverEnvelope(field.hover,field.now)>.001&&distanceToBounds(field.hover,prepared.bounds)<radius)return true;
  return field.waves.some(w=>waveProgress(w,field.now)<1&&distanceToBounds(w,prepared.bounds)<rippleRadius(w,field.now,field.width,field.height)+48);
}

/** A continuous, bounded pressure field shared by all cells. Nearby vertices
 * follow the exact same function (no per-cell phase), preventing tearing. Outer
 * margins are pinned so an impulse cannot leak beyond the map frame. */
export function waterOffset(p:WaterPoint,field:WaterField):WaterPoint {
  const radius=waterRadius(field.width,field.height);
  let x=0,y=0;
  if(field.hover){
    const mouse=field.hover,dx=p.x-mouse.x,dy=p.y-mouse.y;
    const d=Math.hypot(dx,dy),u=d/radius;
    if(u<1){
      const shape=(1-u*u)**2;
      const power=clamp(mouse.strength,.1,1.3)*hoverEnvelope(mouse,field.now)*shape;
      const norm=Math.max(16,d);
      // A soft push away from the contact and a smaller drag in its movement direction.
      x+=power*(24*dx/norm+10*mouse.dx);
      y+=power*(24*dy/norm+10*mouse.dy);
    }
  }
  for(let i=Math.max(0,field.waves.length-WATER_MAX_WAVES);i<field.waves.length;i++){
    const wave=field.waves[i],progress=waveProgress(wave,field.now);
    if(progress>=1)continue;
    const dx=p.x-wave.x,dy=p.y-wave.y,d=Math.hypot(dx,dy);
    const front=rippleRadius(wave,field.now,field.width,field.height);
    const band=(d-front)/(wave.click?44:36);
    if(Math.abs(band)>=1)continue;
    const envelope=(1-progress)**1.5;
    // A broad crest/trough travelling outwards, not a rigid translation.
    const ridge=(1-band*band)**2*Math.cos(band*Math.PI);
    const amp=(wave.click?19:10)*clamp(wave.strength,.1,1.25)*envelope*ridge;
    x+=dx/Math.max(14,d)*amp;y+=dy/Math.max(14,d)*amp;
  }
  const edge=smooth(Math.min(p.x,p.y,field.width-p.x,field.height-p.y)/19);
  const length=Math.hypot(x,y),cap=25;
  const scale=edge*(length>cap?cap/length:1);
  return point(x*scale,y*scale);
}
export function deformWaterPath(prepared:PreparedWaterPath,field:WaterField):string {
  if(!isWaterActive(field)||!nearPath(prepared,field))return prepared.base;
  let changed=false;
  const output=prepared.commands.map(c=>{
    if(c.cmd==='Z')return 'Z';
    const coords=c.points.map(p=>{
      const delta=waterOffset(p,field);
      if(Math.abs(delta.x)>=.06||Math.abs(delta.y)>=.06)changed=true;
      return clamp(p.x+delta.x,0,field.width).toFixed(1)+' '+clamp(p.y+delta.y,0,field.height).toFixed(1);
    }).join(' ');
    return c.cmd+' '+coords;
  }).join(' ');
  return changed?output:prepared.base;
}
