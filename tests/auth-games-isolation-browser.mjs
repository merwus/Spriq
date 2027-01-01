// Actual localhost app, entirely synthetic API and fresh disposable browser profile.
import {spawn} from 'node:child_process';import fs from 'node:fs/promises';import {tmpdir} from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
const origin=process.env.SPRIQ_URL??'http://localhost:5173';
const browser=process.env.SPRIQ_BROWSER??(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'):'chromium');
const dir=await fs.mkdtemp(path.join(tmpdir(),'spriq-auth-games-'));
let edge,ws;const errors=[],checks=[];const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=20000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await f();if(v)return v;}catch{}await sleep(50);}throw Error('Timeout: '+label);}
const check=(v,label)=>{assert.ok(v,label);checks.push(label);};
function installFixture(){
 const sk='fixture-auth-games-seed';
 const chess=(pgn,reported=false)=>JSON.stringify({pgn,playerColor:'w',reported,lastMove:null});
 const g=chess('1. e4');const a=chess('1. f3 e5 2. g4 Qh4# 0-1',true);const b=chess('1. d4 d5');
 if(!sessionStorage.getItem(sk)){
  sessionStorage.setItem(sk,'yes');sessionStorage.setItem('fixture-auth-game-account','11');sessionStorage.setItem('spriq_auth_token_hint_v1','test-a');
  localStorage.setItem('spriq_chess_state_v1',g);localStorage.setItem('spriq_games_active_v1','chess');localStorage.setItem('spriq_spriki_section_v1','games');
  for(const [id,pgn]of [[11,a],[22,b]]){const scope=encodeURIComponent('account:'+id);localStorage.setItem('spriq_chess_state_v1:'+scope,pgn);localStorage.setItem('spriq_games_active_v1:'+scope,'chess');localStorage.setItem('spriq_spriki_section_v2:'+scope,'games');}
  localStorage.setItem('spriq_battleship_state_v1:account%3A11','{"phase":"battle","enemyState":{},"playerMarks":[[]]}');
 }
 const original=globalThis.fetch.bind(globalThis);const calls=[];globalThis.__fixtureCalls=calls;
 const user=id=>({id,username:id===11?'FixtureAlpha':'FixtureBeta',email:'fixture@example.invalid',isPro:false,role:'user',avatarColor:'#0f766e',createdAt:'2026-01-01'});
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
 globalThis.fetch=async(input,init={})=>{const u=new URL(typeof input==='string'?input:input.url,location.href);if(!u.pathname.startsWith('/api/'))return original(input,init);
  const id=Number(sessionStorage.getItem('fixture-auth-game-account'))||11;const method=init.method??'GET',headers=new Headers(init.headers);calls.push({path:u.pathname,method,account:headers.get('X-SPRIQ-Account')});
  if(u.pathname==='/api/auth/me'){await new Promise(r=>setTimeout(r,1400));return json({authenticated:true,user:user(id)});}
  if(u.pathname==='/api/auth/login'){sessionStorage.setItem('fixture-auth-game-account','22');return json({user:user(22),token:'test-b'});}
  if(u.pathname==='/api/auth/profile'){sessionStorage.setItem('fixture-auth-game-account','22');return json({detail:'Сессия аккаунта изменилась в другой вкладке. Войдите в аккаунт снова.'},409);}
  if(u.pathname==='/api/user/progress')return method==='PUT'?json({updatedAt:'2'}):json({userId:id,progress:{state:{mathSolved:0,theme:'light'},updatedAt:'1'}});
  if(u.pathname==='/api/health')return json({ok:true});
  return json({},503);
 };
}
try{
 edge=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--disable-extensions','--no-first-run','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore',windowsHide:true});
 const port=await wait(async()=>(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'debug port');const target=await wait(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'isolated page');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true});});let id=0;const cmd=new Map();ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(cmd.has(r.id)){const {ok,no}=cmd.get(r.id);cmd.delete(r.id);r.error?no(Error(JSON.stringify(r.error))):ok(r.result);}if(r.method==='Runtime.exceptionThrown')errors.push(r.params.exceptionDetails?.exception?.description??r.params.exceptionDetails?.text);});
 const send=(method,params={})=>new Promise((ok,no)=>{const n=++id;cmd.set(n,{ok,no});ws.send(JSON.stringify({id:n,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const has=text=>ev('document.body?.innerText.includes('+JSON.stringify(text)+')');const exists=s=>ev('!!document.querySelector('+JSON.stringify(s)+')');
 const click=async (selector,txt='')=>{await wait(()=>ev('(()=>{const e=[...document.querySelectorAll('+JSON.stringify(selector)+')].find(x=>x.getClientRects().length&&!x.disabled&&x.textContent.includes('+JSON.stringify(txt)+'));if(!e)return false;e.click();return true;})()'),selector+' '+txt);};
 const fill=async (selector,text)=>{await wait(()=>exists(selector),selector);await ev('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,'+JSON.stringify(text)+');e.dispatchEvent(new Event("input",{bubbles:true}));})()');};
 await send('Page.enable');await send('Runtime.enable');await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+installFixture.toString()+')();'});await send('Emulation.setDeviceMetricsOverride',{width:1280,height:840,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:origin+'/#/spriki'});
 await wait(()=>has('Мат. Победа бота.'),'account A saved terminal game');check(await ev('[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Отменить").disabled'),'finished chess cannot undo and score twice');check(await ev('document.querySelector('+JSON.stringify('[aria-label="Клетка e2"]')+').getAttribute("aria-description").length>0'),'chess labels convey occupancy');
 await click('button','Все игры');await click('button.card-interactive','Морской бой');await wait(()=>has('Случайная расстановка'),'corrupt battleship falls back to safe setup');await click('button','Случайная расстановка');await wait(()=>ev('JSON.parse(localStorage.getItem("spriq_battleship_state_v1:account%3A11")).playerShips.length===10'),'complete fleet');check(await ev('JSON.parse(localStorage.getItem("spriq_chess_state_v1")).pgn==="1. e4"'),'guest bot remains paused during delayed account hydration');
 await click('button[aria-label="Профиль и настройки"]');await fill('.profile-identity-editor input','FixtureRenamed');await click('.profile-identity-editor button','Сохранить профиль');await wait(()=>exists('#spriq-identifier'),'session collision prompts login');check(await ev('sessionStorage.getItem("spriq_auth_tab_conflicted_v1")==="1"&&!sessionStorage.getItem("spriq_auth_token_hint_v1")'),'old bearer cleared and tab locked');check(await ev('__fixtureCalls.some(x=>x.path==="/api/auth/profile"&&x.account==="11")'),'profile write bound to intended account');
 await send('Page.reload',{ignoreCache:true});await wait(()=>exists('#spriq-identifier'),'locked reload prompts login');check(await ev('!__fixtureCalls.some(x=>x.path==="/api/auth/me")'),'reload cannot adopt replacement shared cookie');
 await fill('#spriq-identifier','synthetic-beta');await fill('#spriq-password','synthetic-password');await click('button[type=submit]','Войти');await wait(()=>has('FixtureBeta'),'explicit login B');await send('Page.navigate',{url:origin+'/#/spriki'});await wait(()=>exists('.chess-game'),'account B game resumes');check(await ev('JSON.parse(localStorage.getItem("spriq_chess_state_v1:account%3A22")).pgn.includes("d4")&&JSON.parse(localStorage.getItem("spriq_chess_state_v1:account%3A11")).pgn.includes("Qh4#")'),'accounts retain own distinct rounds');
 for(const width of [320,390,1280]){await send('Emulation.setDeviceMetricsOverride',{width,height:840,deviceScaleFactor:1,mobile:false});await sleep(180);check(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'game fits '+width);}
 check(errors.length===0,'no uncaught page exceptions');console.log(JSON.stringify({ok:true,checks:checks.length,labels:checks},null,2));
}catch(e){console.error(JSON.stringify({ok:false,checks,error:String(e),errors},null,2));process.exitCode=1;}
finally{ws?.close();if(edge&&edge.exitCode===null)edge.kill();const actual=await fs.realpath(dir),base=await fs.realpath(tmpdir());if(path.dirname(actual)===base&&path.basename(actual).startsWith('spriq-auth-games-'))await fs.rm(actual,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
