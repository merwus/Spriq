// Isolated Edge playback through the actual Spriq wrapper and HTMLAudioElement.
// Set SPRIQ_SPEECH_PYTHON to a Python with FastAPI/Uvicorn to exercise the real local router (no user DB).
// Without it, a small PCM WAV fixture is served. Never calls any external speech service.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'spriq-speech-browser-'));
const profile=path.join(dir,'profile');await fs.mkdir(profile);
const realSpeech=Boolean(process.env.SPRIQ_SPEECH_PYTHON);
let backend,backendPort,server,edge,ws;
let synthCount=0,statusCount=0;
function fixtureWav(){
  const n=16000*2;const buffer=Buffer.alloc(44+n*2);
  buffer.write('RIFF',0);buffer.writeUInt32LE(buffer.length-8,4);buffer.write('WAVE',8);buffer.write('fmt ',12);
  buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(16000,24);buffer.writeUInt32LE(32000,28);buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);buffer.write('data',36);buffer.writeUInt32LE(n*2,40);
  return buffer;
}
const pcm=process.env.SPRIQ_SPEECH_TEST_WAV?await fs.readFile(process.env.SPRIQ_SPEECH_TEST_WAV):fixtureWav();
const voice=(locale,name)=>({available:true,voice:name,locale,model:'fixture-'+locale,engine:'piper'});
const fixtureStatus={tts:{'en-US':voice('en-US','English US'),'en-GB':voice('en-GB','English GB'),'de-AT':voice('de-DE','German'),'de-DE':voice('de-DE','German')},asr:{},maxTextChars:500,maxRecordingSeconds:15};
const html=`<!doctype html><meta charset="utf-8"><title>Spriq local speech check</title>
<button id="english">Listen English</button><button id="german">Listen German</button><button id="stop">Stop</button>
<script type="module">
import {speakEnglish,stopEnglishSpeech} from '/src/services/englishSpeech.ts';
import {speakLangText} from '/src/services/multiLangSpeech.ts';
import {subscribeSpeechPlayback,getSpeechPlaybackState} from '/src/services/speechPlayback.ts';
window.results={ended:0,errors:[],history:[],urls:[],revoked:[]};
subscribeSpeechPlayback(()=>results.history.push({...getSpeechPlaybackState()}));
const make=URL.createObjectURL.bind(URL),free=URL.revokeObjectURL.bind(URL);
URL.createObjectURL=blob=>{const url=make(blob);results.urls.push(url);return url;};
URL.revokeObjectURL=url=>{results.revoked.push(url);free(url);};
const done=()=>results.ended++,fail=error=>results.errors.push(error);
document.querySelector('#english').onclick=()=>speakEnglish('I would like a cup of tea.',1,'en-GB',done,fail);
document.querySelector('#german').onclick=()=>speakLangText('Guten Tag! Wie geht es Ihnen?','de-AT',.9,done,fail);
document.querySelector('#stop').onclick=stopEnglishSpeech;
window.getPlayer=getSpeechPlaybackState;window.ready=true;
</script>`;
try{
 if(realSpeech){
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));backendPort=probe.address().port;await new Promise(r=>probe.close(r));
  const startup='import sys; sys.path.insert(0,sys.argv[1]); from fastapi import FastAPI; from speech_routes import router; import uvicorn; app=FastAPI();app.include_router(router);uvicorn.run(app,host="127.0.0.1",port=int(sys.argv[2]),log_level="error")';
  backend=spawn(process.env.SPRIQ_SPEECH_PYTHON,['-B','-c',startup,path.join(root,'backend'),String(backendPort)],{windowsHide:true,stdio:'ignore',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
  let ready=false;
  for(let i=0;i<100;i++){try{const res=await fetch('http://127.0.0.1:'+backendPort+'/api/speech/status');if(res.ok){const s=await res.json();assert.equal(s.tts['en-GB'].available,true);assert.equal(s.tts['de-AT'].available,true);ready=true;break;}}catch{}await sleep(150);}
  assert.ok(ready,'isolated local speech router and verified voice models available');
 }
 server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',hmr:false},plugins:[{name:'speech-fixture',configureServer(v){v.middlewares.use(async(req,res,next)=>{
  if(req.url==='/__speech_test'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return;}
  if(!req.url?.startsWith('/api/speech/'))return next();
  if(req.url.includes('/status'))statusCount++;
  if(req.url.includes('/synthesize'))synthCount++;
  if(realSpeech){
   const upstream=http.request({hostname:'127.0.0.1',port:backendPort,path:req.url,method:req.method,headers:req.headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
   upstream.on('error',()=>{if(!res.headersSent)res.writeHead(503);res.end();});req.pipe(upstream);res.on('close',()=>{if(!res.writableEnded)upstream.destroy();});return;
  }
  if(req.url.includes('/status')){res.setHeader('content-type','application/json');res.end(JSON.stringify(fixtureStatus));return;}
  if(req.url.includes('/synthesize')){
    let input='';for await(const chunk of req)input+=chunk;
    const value=JSON.parse(input);const returned=fixtureStatus.tts[value.locale];
    if(!returned){res.writeHead(422);res.end();return;}
    res.writeHead(200,{'content-type':'audio/wav','X-Speech-Engine':'piper','X-Speech-Locale':returned.locale,'X-Speech-Voice':returned.voice});res.end(pcm);return;
  }
  res.writeHead(404);res.end();
 });}}]});await server.listen(0);
 const url='http://127.0.0.1:'+server.httpServer.address().port+'/__speech_test';
 edge=spawn(browser,['--headless','--mute-audio','--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
 let port;
 for(let i=0;i<100;i++){try{port=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];break;}catch{}await sleep(100);}
 assert.ok(port,'temporary Edge CDP');
 const page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let seq=0;const pending=new Map();ws.addEventListener('message',e=>{const msg=JSON.parse(e.data);if(msg.id&&pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id);}});
 async function call(method,params={}){const id=++seq;const out=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});if(out.error)throw Error(method+' '+out.error.message);return out.result;}
 async function evaluate(expression,userGesture=false){const output=await call('Runtime.evaluate',{expression,userGesture,returnByValue:true,awaitPromise:true});if(output.exceptionDetails)throw Error(output.exceptionDetails.exception?.description??output.exceptionDetails.text);return output.result.value;}
 async function wait(expr,label,timeout=60_000){const end=Date.now()+timeout;while(Date.now()<end){try{if(await evaluate(expr))return}catch{}await sleep(25);}throw Error(label+' '+JSON.stringify(await evaluate('window.results??null')));}
 const click=id=>evaluate('document.getElementById('+JSON.stringify(id)+').click()',true);
 await call('Page.navigate',{url});
 await wait('window.ready===true','module ready');
 await click('english');await click('english');
 await wait('results.ended===1','English playback ended');
 let report=await evaluate('results');
 assert.deepEqual(report.errors,[]);assert.ok(report.history.some(s=>s.phase==='playing'&&s.locale==='en-GB'&&s.source==='piper'));
 assert.equal(synthCount,1,'deduplicate loading/replay requests');assert.equal(report.urls.length,1);assert.deepEqual(report.revoked,report.urls);
 await click('english');await wait('results.ended===2','cached replay ended');
 assert.equal(synthCount,1,'cached WAV used');
 await click('german');await wait('results.ended===3','Austrian selection playback ended');
 report=await evaluate('results');assert.deepEqual(report.errors,[]);assert.ok(report.history.some(s=>s.phase==='playing'&&s.requestedLocale==='de-AT'&&s.locale==='de-DE'&&s.source==='piper'));
 assert.equal(synthCount,2,'two unique local requests');assert.deepEqual(report.revoked,report.urls);
 await click('german');await wait('getPlayer().phase==="playing"','cached German replay started');
 await click('stop');await wait('getPlayer().phase==="idle"','stop');
 await sleep(2300);
 report=await evaluate('results');assert.equal(report.ended,3,'cancel does not complete');assert.deepEqual(report.errors,[]);assert.deepEqual(report.revoked,report.urls);
 console.log(JSON.stringify({ok:true,mode:realSpeech?'real local FastAPI + Piper':'local WAV fixture',httpStatusReads:statusCount,httpSynthRequests:synthCount,actualVoices:report.history.filter(x=>x.phase==='playing').map(x=>({requested:x.requestedLocale,actual:x.locale,engine:x.source,voice:x.voice})),ended:report.ended,revoked:report.revoked.length},null,2));
}finally{
 if(ws)ws.close();if(edge)edge.kill();if(server)await server.close();if(backend)backend.kill();
 const real=await fs.realpath(dir),tmp=await fs.realpath(os.tmpdir());
 if(path.dirname(real)===tmp&&path.basename(real).startsWith('spriq-speech-browser-'))await fs.rm(real,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
