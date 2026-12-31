import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVoronoiCloudMap } from '../src/services/voronoiCloudEngine.ts';
import { CLOUD_DOMAINS } from '../src/data/programKeywords.ts';

test('lean category geometry exactly preserves legacy demand and paths without computing drilldown polygons',()=>{
  const inputs=Object.fromEntries(CLOUD_DOMAINS.map((d,i)=>[d.category,100*(i+1)]));
  for(const orientation of ['portrait','landscape']){
    const legacy=buildVoronoiCloudMap(inputs,orientation);
    const lean=buildVoronoiCloudMap(inputs,orientation,false);
    assert.equal(lean.totalDemand,legacy.totalDemand);
    assert.equal(lean.width,legacy.width);
    assert.equal(lean.height,legacy.height);
    assert.equal(lean.cells.length,CLOUD_DOMAINS.length);
    assert.deepEqual(lean.cells.map(({subCells,...cell})=>cell),legacy.cells.map(({subCells,...cell})=>cell));
    assert.ok(lean.cells.every(c=>c.subCells.length===0));
    assert.ok(legacy.cells.some(c=>c.subCells.length>0));
  }
});
