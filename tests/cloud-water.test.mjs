import test from 'node:test';
import assert from 'node:assert/strict';
import { createFluidVoronoiState, stepFluidVoronoi, applyWaterImpulse } from '../src/services/voronoiCloudEngine.ts';
import { CLOUD_DOMAINS } from '../src/data/programKeywords.ts';

function valid(layout) {
 assert.equal(layout.cells.length,CLOUD_DOMAINS.length);
 assert.equal(new Set(layout.cells.map(c=>c.category)).size,CLOUD_DOMAINS.length);
 for(const cell of layout.cells){
  assert.ok(cell.polygon.length>=3,cell.category+' is visible');
  assert.ok(cell.actualAreaRatio>0,cell.category+' keeps a positive share');
  assert.ok(!/NaN|Infinity|undefined/.test(cell.softPath),cell.category+' finite geometry');
  for(const p of cell.polygon)assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=-.1&&p.y>=-.1&&p.x<=layout.width+.1&&p.y<=layout.height+.1);
 }
}
test('original rest geometry and demand are deterministic in both orientations',()=>{
 for(const orientation of ['portrait','landscape']){
  const a=createFluidVoronoiState({},orientation),b=createFluidVoronoiState({},orientation);
  const x=stepFluidVoronoi(a,.016,0,null,true).layout,y=stepFluidVoronoi(b,.016,0,null,true).layout;
  valid(x);assert.deepEqual(x,y);assert.ok(x.cells.every(c=>c.subCells.length===0));
  assert.equal(x.cells.reduce((n,c)=>n+c.demand,0),x.totalDemand);
 }
});
test('all 18 real direction/orientation combinations enlarge and reveal their original subcategories',()=>{
 for(const orientation of ['portrait','landscape']){
  for(const domain of CLOUD_DOMAINS){
   const state=createFluidVoronoiState({},orientation);
   const layout=stepFluidVoronoi(state,.016,0,null,true).layout;
   const before=layout.cells.find(c=>c.category===domain.category);
   for(let i=0;i<70;i++){
    const current=stepFluidVoronoi(state,.016,i*.016,domain.category,false,true).layout;
    valid(current);
    assert.ok(current.cells.every(c=>c.category===domain.category||!c.subCells.length));
   }
   const final=stepFluidVoronoi(state,.016,0,domain.category,true).layout;
   valid(final);
   const focused=final.cells.find(c=>c.category===domain.category);
   assert.ok(focused.actualAreaRatio>before.actualAreaRatio*1.10,domain.category+' enlarges');
   assert.ok(focused.subCells.length>=domain.subdomains.length,domain.category+' actual drilldown');
   assert.equal(focused.demand,before.demand);
   assert.equal(focused.sharePct,before.sharePct);
   assert.ok(focused.subCells.every(c=>c.polygon.length>=3&&!/NaN|Infinity|undefined/.test(c.softPath)&&c.labelFont>0));
  }
 }
});
test('coalesced spring budget preserves the original steady geometry and wave response',()=>{
 for(const orientation of ['portrait','landscape']){
  const a=createFluidVoronoiState({},orientation),b=createFluidVoronoiState({},orientation),domain=a.nodes[0].category;
  const x=a.width*.5,y=a.height*.5;
  let optimized,original;
  for(let i=0;i<75;i++){
   if(i%3===0){applyWaterImpulse(a,x+i*.4,y,40,-20);applyWaterImpulse(b,x+i*.4,y,40,-20);}
   optimized=stepFluidVoronoi(a,.016,i*.016,domain,false,true).layout;
   original=stepFluidVoronoi(b,.016,i*.016,domain,false).layout;
   valid(optimized);
  }
  assert.equal(optimized.totalDemand,original.totalDemand);
  for(const c of optimized.cells){
   const old=original.cells.find(x=>x.category===c.category);
   assert.equal(c.demand,old.demand);
   assert.ok(Math.abs(c.actualAreaRatio-old.actualAreaRatio)<.035,'same area within 3.5 percentage points '+c.category);
  }
  const exact=stepFluidVoronoi(a,.016,0,domain,true).layout,reference=stepFluidVoronoi(b,.016,0,domain,true).layout;
  for(const c of exact.cells)assert.ok(Math.abs(c.actualAreaRatio-reference.cells.find(x=>x.category===c.category).actualAreaRatio)<.02);
 }
});
test('click wakes elastic motion without unbounded site amplitudes',()=>{
 const state=createFluidVoronoiState({},'landscape');
 const base=stepFluidVoronoi(state,.016,0,null,true).layout;
 for(let i=0;i<20;i++)applyWaterImpulse(state,state.width*.5,state.height*.5,160,-160);
 const live=stepFluidVoronoi(state,.016,.3,null,false,true).layout;
 valid(live);
 assert.notDeepEqual(base.cells.map(c=>c.softPath),live.cells.map(c=>c.softPath));
 assert.ok(state.nodes.every(n=>Math.abs(n.wakeX)<=28&&Math.abs(n.wakeY)<=22&&n.bubbleAmp<=8.4));
});
