// Actual bundled UI + Uvicorn, isolated synthetic accounts, disposable browser.
// npm run build; set SPRIQ_PYTHON, SPRIQ_BROWSER, SPRIQ_TEST_OPENSSL if needed.
// No external requests used for testing, and no global certificate store changes.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createHash,X509Certificate} from 'node:crypto';
import {once} from 'node:events';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=path.resolve(process.env.SPRIQ_TEST_DIST||path.join(root,'dist'));
const localPython=path.join(root,'backend',process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python');
const python=process.env.SPRIQ_PYTHON||(existsSync(localPython)?localPython:'python3');
const edge=process.env.SPRIQ_BROWSER||(process.platform==='win32'?path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'):'chromium');
const bundledSSL=process.platform==='win32'?path.join(process.env.ProgramFiles,'Git/usr/bin/openssl.exe'):'openssl';
const openssl=process.env.SPRIQ_TEST_OPENSSL||(existsSync(bundledSSL)?bundledSSL:'openssl');
const fixtureServer=String.raw`
import os,sys,pathlib,socket
from unittest.mock import patch
sock=socket.socket();sock.bind(("127.0.0.1",0));sock.listen()
root=pathlib.Path(sys.argv[1]);tmp=pathlib.Path(sys.argv[2])
mode=sys.argv[3];origin=("https" if mode=="production" else "http")+"://127.0.0.1:"+str(sock.getsockname()[1])
store=tmp/("data-"+mode);assert store.is_dir() and not list(store.iterdir())
os.environ.update(SPRIQ_DATA_DIR=str(store),SPRIQ_ENV=mode,SPRIQ_PUBLIC_ORIGIN=origin)
sys.path.insert(0,str(root/"backend"))
import scheduler
with patch.object(scheduler,"start_background_scheduler",lambda:None):
    import main
from fastapi.staticfiles import StaticFiles
main.app.mount("/",StaticFiles(directory=sys.argv[4],html=True),name="fixture-app")
import uvicorn
tls=dict(ssl_keyfile=str(tmp/"key.pem"),ssl_certfile=str(tmp/"cert.pem")) if mode=="production" else {}
cfg=uvicorn.Config(main.app,proxy_headers=False,log_level="error",access_log=False,ws="none",**tls)
print(origin,flush=True)
uvicorn.Server(cfg).run(sockets=[sock])
`;
const box=await fs.mkdtemp(path.join(tmpdir(),'spriq-release-ui-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label,ms=16000){const limit=Date.now()+ms;while(Date.now()<limit){const v=await f();if(v)return v;await sleep(70);}throw new Error('timeout: '+label);}
async function stop(child){if(!child||child.exitCode!==null||child.signalCode)return;const done=once(child,'exit').catch(()=>{});child.kill();await Promise.race([done,sleep(1500)]);}
async function reloadPage(tab){
 await tab.ev('window.__spriqOldDocument=true');
 await tab.send('Page.reload',{ignoreCache:true});
 await wait(()=>tab.ev('!window.__spriqOldDocument&&document.readyState==="complete"').catch(()=>false),'new navigation document');
}
async function openPage(base,url){
 const page=await(await fetch(base+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();
 const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
 const q=new Map();let seq=0;ws.addEventListener('message',e=>{const out=JSON.parse(e.data);const req=q.get(out.id);if(req){q.delete(out.id);out.error?req.no(Error(out.error.message)):req.ok(out.result);}});
 const send=(method,params={})=>new Promise((ok,no)=>{const id=++seq;q.set(id,{ok,no});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const click=async(selector,part='')=>wait(()=>ev('(()=>{const b=[...document.querySelectorAll('+JSON.stringify(selector)+')].find(x=>x.getClientRects().length&&!x.disabled&&x.textContent.includes('+JSON.stringify(part)+'));if(b)b.click();return !!b})()'),selector+' '+part);
 const fill=async(selector,val)=>wait(()=>ev('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e||e.disabled)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,'+JSON.stringify(val)+');e.dispatchEvent(new Event("input",{bubbles:true}));return true;})()'),selector);
 return {send,ev,click,fill,close:()=>ws.close()};
}
let running,browser,current;const tabs=[],checks={};
try{
 await fs.access(path.join(dist,'index.html'));
 execFileSync(openssl,['req','-x509','-newkey','rsa:2048','-sha256','-nodes','-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',path.join(box,'key.pem'),'-out',path.join(box,'cert.pem')],{windowsHide:true,stdio:'ignore'});
 const cert=new X509Certificate(await fs.readFile(path.join(box,'cert.pem')));
 const allowed=createHash('sha256').update(cert.publicKey.export({format:'der',type:'spki'})).digest('base64');
 for(const mode of ['production','development']){
  await fs.mkdir(path.join(box,'data-'+mode));
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('SPRIQ_')&&k!=='FORWARDED_ALLOW_IPS'));env.PYTHONIOENCODING='utf-8';
  running=spawn(python,['-u','-c',fixtureServer,root,box,mode,dist],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';running.stdout.on('data',v=>stdout+=v.toString());running.stderr.on('data',v=>stderr=(stderr+v.toString()).slice(-900));
  const origin=await wait(()=>{if(running.exitCode!==null)throw Error('fixture server exited '+stderr);return stdout.match(/^https?:\/\/127\.0\.0\.1:\d+/m)?.[0];},'fixture server origin');
  const profile=path.join(box,'browser-'+mode);
  // Trust only this ephemeral fixture certificate in this isolated browser.
  browser=spawn(edge,['--headless','--disable-gpu','--disable-background-networking','--disable-extensions','--no-default-browser-check','--no-first-run','--disable-sync','--disable-quic','--no-proxy-server','--ignore-certificate-errors-spki-list='+allowed,'--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
  const port=await wait(async()=>{try{return (await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];}catch{return false;}},'private browser');
  const base='http://127.0.0.1:'+port, tab=await openPage(base,'about:blank');tabs.push(tab);current=tab;
  const a=checks[mode]=[];const check=(b,msg)=>{assert.ok(b,msg);a.push(msg)};
  const pwd='only-test-pass-2027';
  await tab.send('Page.enable');await tab.send('Page.navigate',{url:origin+'/#/profile'});
  await tab.click('button','Войти / Регистрация');await tab.click('.auth-panel .segmented-btn','Регистрация');
  await tab.fill('#spriq-username','FixtureAlpha');await tab.fill('#spriq-email','alpha@example.invalid');
  await tab.fill('#spriq-password',pwd);await tab.fill('#spriq-password-confirm',pwd);await tab.click('.auth-panel button[type=submit]');
  const identity=()=>tab.ev('document.querySelector(".profile-identity-editor input")?.value');
  await wait(async()=>await identity()==='FixtureAlpha','successful UI registration: '+mode);
  check(true,'real registration form established account A');
  const account=()=>tab.ev('Number(sessionStorage.getItem("spriq_auth_account_hint_v1"))');
  const first=await account();check(Number.isInteger(first)&&first>0,'non-secret account binding');
  const prod=mode==='production', key=prod?'__Host-spriq_session':'spriq_session';
  const jar=(await tab.send('Network.getCookies',{urls:[origin]})).cookies;
  const c=jar.find(x=>x.name===key);check(c?.httpOnly&&c.path==='/'&&c.sameSite==='Lax'&&(!prod||c.secure),'browser accepted expected HttpOnly cookie');
  check(await tab.ev('document.cookie.indexOf("spriq_session")===-1'),'credential hidden from document.cookie');
  check(await tab.ev('Boolean(sessionStorage.getItem("spriq_auth_token_hint_v1"))')===!prod,'no hosted bearer; legacy local flow preserved');
  await reloadPage(tab);await wait(async()=>await identity()==='FixtureAlpha','account A reload');
  check(await account()===first,'account A persisted across reload');
  // A second tab performs a real registration; its cookie is shared with A.
  // Read only booleans / synthetic IDs back, never return the credential.
  const second=await openPage(base,origin+'/healthz');tabs.push(second);
  await wait(()=>second.ev('location.origin==='+JSON.stringify(origin)),'second same origin tab');
  const swap=await second.ev('(async()=>{const r=await fetch("/api/auth/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"FixtureBeta",email:"beta@example.invalid",password:'+JSON.stringify(pwd)+'})});const b=await r.json();return {status:r.status,id:b.user?.id,hasToken:!!b.token}})()');
  check(swap.status===200&&swap.id!==first&&swap.hasToken===!prod,'real account B receives correct login response shape');
  await tab.send('Page.bringToFront');
  await tab.fill('.profile-identity-editor input','MustNotApply');await tab.click('.profile-identity-editor button','Сохранить профиль');
  await wait(()=>tab.ev('!!document.querySelector("#spriq-identifier")'),'cross-tab account lock');
  check(await tab.ev('sessionStorage.getItem("spriq_auth_tab_conflicted_v1")==="1"&&!sessionStorage.getItem("spriq_auth_token_hint_v1")'),'old tab rejected and locked before a wrong-account update');
  check(await second.ev('(async()=>{const r=await fetch("/api/auth/me");return (await r.json()).user?.username})()')==='FixtureBeta','account B untouched');
  await reloadPage(tab);await wait(()=>tab.ev('!!document.querySelector("#spriq-identifier")'),'still locked after reload');
  check(await tab.ev('sessionStorage.getItem("spriq_auth_tab_conflicted_v1")==="1"'),'reload cannot silently adopt B');
  check(await tab.ev('document.querySelectorAll(".auth-panel").length===1&&document.querySelectorAll("#spriq-identifier").length===1'),'one live dialog when reauth and toast appear together');
  await tab.fill('#spriq-identifier','FixtureAlpha');await tab.fill('#spriq-password',pwd);await tab.click('.auth-panel button[type=submit]');
  await wait(async()=>await identity()==='FixtureAlpha','explicit sign-in after collision');
  check(await account()===first,'real login form recovered original account A');
  await tab.click('button','Выйти из аккаунта');await wait(()=>tab.ev('!sessionStorage.getItem("spriq_auth_account_hint_v1")'),'logout cleared binding');
  check(!(await tab.send('Network.getCookies',{urls:[origin]})).cookies.some(x=>x.name===key),'real logout removed browser cookie');
  for(const t of tabs.splice(0))t.close();await stop(browser);browser=null;await stop(running);running=null;
 }
 console.log(JSON.stringify({ok:true,checks},null,2));
}catch(error){const state=await current?.ev('({account:sessionStorage.getItem("spriq_auth_account_hint_v1"),locked:sessionStorage.getItem("spriq_auth_tab_conflicted_v1"),dialog:document.querySelector(".auth-panel [role=alert]")?.textContent,dialogOpen:!!document.querySelector("#spriq-identifier"),fieldState:[...document.querySelectorAll(".auth-panel input")].map(e=>[e.id,e.value.length,e.validity.valid]),panelText:document.querySelector(".auth-panel")?.innerText?.slice(-460),visibility:document.visibilityState,display:document.querySelector(".profile-identity-editor input")?.value,hash:location.hash,identity:document.querySelector(".profile-chip")?.textContent,apiCalls:performance.getEntriesByType("resource").filter(x=>x.name.includes("/api/")).slice(-8).map(x=>[new URL(x.name).pathname,x.responseStatus])})').catch(()=>undefined);console.error(JSON.stringify({ok:false,checks,state,error:String(error.message)},null,2));process.exitCode=1;}
finally{for(const t of tabs)t.close();await stop(browser);await stop(running);const actual=await fs.realpath(box),parent=await fs.realpath(tmpdir());if(path.dirname(actual)===parent&&path.basename(actual).startsWith('spriq-release-ui-'))await fs.rm(actual,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
