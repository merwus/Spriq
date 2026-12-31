import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const local=(name)=>fs.readFile(new URL('../'+name,import.meta.url));
test('Brand master geometry, flat badge palette and currentColor match favicon',async()=>{
 const svg=String(await local('public/favicon.svg')),tsx=String(await local('src/components/BrandMark.tsx'));
 const master=[...svg.matchAll(/<path d="([^"]+)"/g)].map(m=>m[1]);assert.equal(master.length,2);
 for(const d of master)assert.ok(tsx.includes('d="'+d+'"'));
 for(const color of ['#075b59','#f5fffb','#5ee4c5'])assert.ok(svg.includes(color)&&tsx.includes(color));
 assert.match(tsx,/currentColor/);assert.doesNotMatch(svg,/linearGradient|radialGradient/);
});
test('PWA, Apple and social PNG icons have their prescribed dimensions',async()=>{
 const dimensions={'icon-192.png':[192,192],'icon-512.png':[512,512],'icon-maskable-512.png':[512,512],'apple-touch-icon.png':[180,180],'social-card.png':[1200,630]};
 for(const [name,[width,height]] of Object.entries(dimensions)){
   const png=await local('public/'+name);assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),width,name);assert.equal(png.readUInt32BE(20),height,name);
 }
 const html=String(await local('index.html'));assert.match(html,/apple-touch-icon\.png/);assert.match(html,/social-card\.png/);assert.doesNotMatch(html,/fonts\.googleapis\.com/);
});
