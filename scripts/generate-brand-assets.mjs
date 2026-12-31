// Generate deterministic icon variants from the same SVG source, in a disposable local browser.
import http from 'node:http';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),pub=path.join(root,'public');
const favicon=await fs.readFile(path.join(pub,'favicon.svg'),'utf8');
const maskable=favicon.replace(' rx="14"','');
const dim={'icon-192.png':[192,192],'icon-512.png':[512,512],'icon-maskable-512.png':[512,512],'apple-touch-icon.png':[180,180],'social-card.png':[1200,630]};
const html=`<!doctype html><meta charset="utf-8"><title>Spriq brand outputs</title><script type=module>
const fg='#f5fffb',mint='#5ee4c5',ink='#075b59',canvasColor='#f7f8f4';
const load=url=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=url;});
const logo=await load('/logo.svg'),square=await load('/mask.svg');
// Verify distinct light and mint components survive the real browser's 16px rasterization.
const tiny=document.createElement('canvas');tiny.width=tiny.height=16;const small=tiny.getContext('2d');small.drawImage(logo,0,0,16,16);const pixels=small.getImageData(0,0,16,16).data;
function near(r,g,b){let n=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]>=240&&Math.hypot(pixels[i]-r,pixels[i+1]-g,pixels[i+2]-b)<65)n++;}return n;}
const paperPixels=near(245,255,251),mintPixels=near(94,228,197);if(paperPixels<10||mintPixels<10)throw Error('16px logo loses a stroke');
await fetch('/tiny?paper='+paperPixels+'&mint='+mintPixels,{method:'POST'});
async function raster(name,w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));const png=await new Promise(r=>c.toBlob(r,'image/png'));const response=await fetch('/output?name='+encodeURIComponent(name),{method:'POST',body:png});if(!response.ok)throw Error('output '+name);}
for(const n of [192,512])await raster('icon-'+n+'.png',n,n,ctx=>ctx.drawImage(logo,0,0,n,n));
await raster('icon-maskable-512.png',512,512,c=>c.drawImage(square,0,0,512,512));
await raster('apple-touch-icon.png',180,180,c=>c.drawImage(square,0,0,180,180));
await raster('social-card.png',1200,630,c=>{
 c.fillStyle=canvasColor;c.fillRect(0,0,1200,630);
 c.fillStyle=ink;c.beginPath();c.roundRect(44,44,1112,542,36);c.fill();
 c.strokeStyle='rgba(245,255,251,.23)';c.lineWidth=2;
 c.beginPath();c.moveTo(816,116);c.lineTo(1083,116);c.lineTo(1083,306);c.lineTo(979,306);c.stroke();
 c.beginPath();c.moveTo(1083,306);c.lineTo(1083,491);c.lineTo(842,491);c.stroke();
 c.fillStyle=mint;c.beginPath();c.arc(1083,306,6,0,2*Math.PI);c.fill();
 c.drawImage(logo,858,177,200,200);
 c.fillStyle=mint;c.font='600 24px "Segoe UI",sans-serif';c.fillText('ОБРАЗОВАТЕЛЬНАЯ ПЛАТФОРМА',100,141);
 c.fillStyle=fg;c.font='700 92px "Segoe UI",sans-serif';c.fillText('Spriq',96,257);
 c.font='600 48px "Segoe UI",sans-serif';c.fillText('Учитесь по ясному',100,346);c.fillText('маршруту',100,408);
 c.fillStyle=mint;c.font='400 25px "Segoe UI",sans-serif';c.fillText('Спринты · Практика · Собственные программы',100,493);
});
await fetch('/done',{method:'POST'});
</script>`;
let done;const finish=new Promise(resolve=>{done=resolve;});
const outputs=new Set();
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1');
    if(url.pathname==='/logo.svg'||url.pathname==='/mask.svg'){res.setHeader('content-type','image/svg+xml');res.end(url.pathname==='/logo.svg'?favicon:maskable);return;}
    if(url.pathname==='/output'&&req.method==='POST'){
      const name=url.searchParams.get('name');assert.ok(Object.hasOwn(dim,name));const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const data=Buffer.concat(chunks);assert.equal(data.readUInt32BE(16),dim[name][0]);assert.equal(data.readUInt32BE(20),dim[name][1]);
      await fs.writeFile(path.join(pub,name),data);outputs.add(name);res.end('ok');return;
    }
    if(url.pathname==='/tiny'){console.log('16px raster:',url.searchParams.get('paper'),'paper pixels,',url.searchParams.get('mint'),'mint pixels');res.end('ok');return;}
    if(url.pathname==='/done'){done(true);res.end('ok');return;}
    res.setHeader('content-type','text/html; charset=utf-8');res.end(html);
  }catch(error){console.error(error);res.statusCode=500;res.end('error');done(false);}
});
const profile=await fs.mkdtemp(path.join(tmpdir(),'spriq-brand-raster-'));
let edge,timer;
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port],{stdio:'ignore',windowsHide:true});
 edge.on('error',()=>done(false));timer=setTimeout(()=>done(false),20000);
 assert.equal(await finish,true);assert.equal(outputs.size,Object.keys(dim).length);
 console.log('Generated:',[...outputs].join(', '));
}finally{
 clearTimeout(timer);if(edge&&edge.exitCode===null)edge.kill();server.close();
 const p=await fs.realpath(profile),base=await fs.realpath(tmpdir());if(path.dirname(p)===base&&path.basename(p).startsWith('spriq-brand-raster-'))await fs.rm(p,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
