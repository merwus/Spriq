import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVoronoiCloudMap } from '../src/services/voronoiCloudEngine.ts';
import { prepareWaterPath,deformWaterPath,waterOffset,hoverEnvelope,waveProgress,isWaterActive,WATER_HOVER_LIFETIME,WATER_CLICK_WAVE_LIFETIME } from '../src/services/cloudWaterGeometry.ts';

const base='M 30.0 30.0 L 300.0 30.0 Q 315.0 30.0 315.0 45.0 L 315.0 190.0 L 30.0 190.0 L 30.0 30.0 Z';
const prepared=prepareWaterPath(base);
const idle={width:400,height:220,now:1000,hover:null,waves:[]};
test('long boundaries can bend locally and settle to byte-exact previous geometry',()=>{
 assert.ok(prepared);
 assert.ok(prepared.commands.length>6);
 assert.equal(deformWaterPath(prepared,idle),base);
 const field={...idle,hover:{x:165,y:45,at:990,strength:1.15,dx:1,dy:0}};
 const d=deformWaterPath(prepared,field);
 assert.notEqual(d,base);
 assert.match(d,/Q /);
 const far=prepareWaterPath('M 390 205 L 395 205 L 395 210 L 390 210 Z');
 assert.equal(deformWaterPath(far,field),far.base);
 const late={...field,now:field.hover.at+WATER_HOVER_LIFETIME+1};
 assert.equal(hoverEnvelope(late.hover,late.now),0);
 assert.equal(isWaterActive(late),false);
 assert.equal(deformWaterPath(prepared,late),base);
});
test('click creates a finite travelling crest with deterministic, bounded displacement',()=>{
 const field={...idle,hover:null,waves:[{x:160,y:80,at:900,click:true,strength:1}]};
 const active=waterOffset({x:200,y:90},field);
 assert.ok(Math.hypot(active.x,active.y)>.05);
 assert.ok(Math.hypot(active.x,active.y)<=25);
 assert.deepEqual(waterOffset({x:200,y:90},field),active);
 assert.deepEqual(waterOffset({x:0,y:90},field),{x:0,y:0});
 assert.deepEqual(waterOffset({x:150,y:0},field),{x:0,y:0});
 const expired={...field,now:field.waves[0].at+WATER_CLICK_WAVE_LIFETIME+1};
 assert.equal(waveProgress(expired.waves[0],expired.now),1);
 assert.equal(deformWaterPath(prepared,expired),base);
});
test('both real map orientations use bounded perturbations without changing demand or topology model',()=>{
 for(const orientation of ['portrait','landscape']){
  const layout=buildVoronoiCloudMap({},orientation,false);
  const immutable=JSON.stringify(layout);
  const field={width:layout.width,height:layout.height,now:1000,
    hover:{x:layout.width*.5,y:layout.height*.47,at:994,strength:1.2,dx:.7,dy:.5},
    waves:[{x:layout.width*.45,y:layout.height*.43,at:920,click:true,strength:1.2}]};
  const paths=layout.cells.map(c=>prepareWaterPath(c.softPath));
  assert.ok(paths.every(Boolean));
  assert.ok(paths.reduce((total,p)=>total+p.pointCount,0)<1000,'Bounded number of control points per frame');
  assert.ok(paths.some(p=>deformWaterPath(p,field)!==p.base));
  for(const p of paths){
   const d=deformWaterPath(p,field);
   assert.ok(d.length<10000);
   assert.ok(!/NaN|Infinity|undefined/.test(d));
   const coords=(d.match(/-?\d+(?:\.\d+)?/g)||[]).map(Number);
   for(let i=0;i<coords.length;i+=2){
    assert.ok(coords[i]>=0&&coords[i]<=layout.width+.1);
    assert.ok(coords[i+1]>=0&&coords[i+1]<=layout.height+.1);
   }
   assert.equal(deformWaterPath(p,{...field,now:2000}),p.base);
  }
  assert.equal(JSON.stringify(layout),immutable);
 }
 assert.equal(prepareWaterPath('M 0 0 H 100 Z'),null);
});
