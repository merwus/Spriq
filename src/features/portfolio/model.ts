import { productFingerprint, productSnapshot, type ProductBuild } from '../../services/projectProduct';
import { triggerDownloadZip } from '../../services/projectZipExport';
import type { AssembledProjectFile } from '../../services/projectFilesStore';
import { csvPreview } from './csv';
import { getAuthHeaders, observeAuthSessionResponse } from '../../services/authApi';

export type Preview = {kind:'image'|'table'|'text'|'json';content?:string;columns?:string[];rows?:string[][];clipped?:boolean};
export type Evidence = {label:string; kind:'run'|'compile'|'executed'|'type-checked'; outcome:'passed'|'finished'|'warning';at:string;digest:string};
export type CheckInput = {label:string; kind:'executed'|'type-checked';at:string;code:string};
export type Snapshot = {project:string; title:string;note:string;sourceDigest:string;preview:Preview;evidence:Evidence[]};
export type Item = {id:string;version:number;project:string;title:string;made:string;digest:string;expiry:string|null;comments:number};
export type Detail = {version:number;made:string;digest:string;payload:Snapshot;feedback?:{text:string;made:string}[];expiry?:string|null};
export type SnapshotInput = {
  project:string;title:string;files:AssembledProjectFile[];html:string|null;result:ProductBuild|null;
  checks?:CheckInput[];width:number;
};

export const date = (value:string)=>new Date(value).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
const hash = async (value:string) => {
  const digest=await productFingerprint(value);
  if(!digest)throw Error('Для снимков требуется HTTPS или localhost.');
  return digest;
};

async function capture(html:string,width:number):Promise<Preview>{
  // The input is the already-sanitized, resource-free project preview. Only pixels
  // leave the browser. The temporary frame may be measured but cannot run scripts.
  const {default:html2canvas}=await import('html2canvas');
  const frame=document.createElement('iframe');
  frame.title='Подготовка снимка'; frame.setAttribute('aria-hidden','true');
  frame.tabIndex=-1; frame.setAttribute('sandbox','allow-same-origin'); frame.referrerPolicy='no-referrer';
  Object.assign(frame.style,{position:'fixed',left:'-12000px',top:'0',width:width+'px',height:'600px',border:'0',pointerEvents:'none'});
  let timer:number|undefined;
  try {
    await new Promise<void>((resolve,reject)=>{
      timer=window.setTimeout(()=>reject(Error('Не удалось подготовить изображение. Попробуйте ещё раз.')),6000);
      frame.onload=()=>resolve();
      frame.srcdoc=html; document.body.appendChild(frame);
    });
    const doc=frame.contentDocument;
    if(!doc?.documentElement)throw Error('Статическое представление не готово.');
    const total=Math.max(doc.documentElement.scrollHeight,doc.body.scrollHeight);
    const height=Math.min(1200,Math.max(120,total));
    const canvas=await html2canvas(doc.documentElement,{scale:1,width,height,windowWidth:width,windowHeight:600,
      allowTaint:false,useCORS:false,logging:false,imageTimeout:3000,backgroundColor:'#ffffff',removeContainer:true});
    const content=canvas.toDataURL('image/png').split(',')[1];
    if(!content||content.length>400000)throw Error('Снимок слишком большой. Попробуйте мобильный вид или сократите демонстрацию.');
    return {kind:'image',content,clipped:total>height};
  }finally{clearTimeout(timer);frame.remove();}
}

export function previewRun(result:ProductBuild):Preview{
  const table=result.sqlTable;
  if(table?.columns.length){
    const headers=table.columns.slice(0,12);
    const rows=table.rows.slice(0,50);
    return {kind:'table',columns:headers.map(c=>String(c).slice(0,180)),rows:rows.map(row=>headers.map((_,i)=>String(row[i]??'NULL').slice(0,600))),
      clipped:table.columns.length>12||table.rows.length>50||headers.some(c=>String(c).length>180)||rows.some(row=>row.some(v=>String(v).length>600))};
  }
  const content=result.stdout.slice(0,16000);
  if(!content.trim())throw Error('У программы нет видимого вывода для снимка.');
  if(content.length===result.stdout.length&&/^\s*[[{]/.test(content)){
    try{JSON.parse(content);return {kind:'json',content};}catch{/* plain output */}
  }
  const csv=csvPreview(result.stdout);if(csv)return {kind:'table',...csv};
  return {kind:'text',content,clipped:result.stdout.length>content.length};
}
export async function makeSnapshot(input:SnapshotInput):Promise<Snapshot>{
  const {html,result}=input;
  if(!html&&(!result||result.action!=='run'||!['ok','warn'].includes(result.status)))throw Error('Сначала покажите сохранённый интерфейс или запустите проект.');
  const sourceDigest=await hash(productSnapshot(input.files));
  const evidence:Evidence[]=[];
  // Current route stages only. Manual approval is not reported as a successful test.
  for(const entry of (input.checks??[]).slice(-38)){
    evidence.push({kind:entry.kind,label:entry.label.slice(0,180),at:entry.at,digest:await hash(entry.code),outcome:'passed'});
  }
  if(result && /^[0-9a-f]{64}$/.test(result.fingerprint) && ['ok','compiled','warn'].includes(result.status)){
    evidence.push({kind:result.action,label:result.engine.slice(0,180),at:result.timestamp,digest:result.fingerprint,
      outcome:result.status==='warn'?'warning':'finished'});
  }
  return {project:input.project,title:input.title.slice(0,128),note:'',sourceDigest,evidence,
    preview:html?await capture(html,Math.max(320,Math.min(960,input.width))):previewRun(result!)};
}

export const evidenceLabel = (k:Evidence['kind']) => ({run:'Запуск',compile:'Компиляция',executed:'Учебный тест', 'type-checked':'Проверка типов'})[k];

export function exportSnapshot(data:Snapshot,version?:number){
  const readme=['# '+data.title,'',version?'Снимок портфолио · версия '+version:'Предпросмотр снимка портфолио',
    data.note,'','Контрольная сумма сохранённого состава проекта (SHA-256): '+data.sourceDigest,
    'Демонстрация содержит только выбранный результат. Исходники проекта и учётные данные не включены.',
    data.preview.clipped?'Показан ограниченный фрагмент результата.':'',
    '', '## Свидетельства из рабочей области автора (не независимая аттестация)',
    ...(data.evidence.length?data.evidence.map(e=>'- '+evidenceLabel(e.kind)+': '+e.label+' · '+e.outcome+' · '+e.at+' · '+e.digest):['Нет подтверждённых проверок.'])].join('\n');
  const p=data.preview;
  const entries=[{path:'README.md',content:readme}];
  if(p.kind==='image'){
    // Pixel-only, no author-supplied markup. Offline HTML is just a PNG viewer.
    if(!/^[A-Za-z0-9+/]+=*$/.test(p.content??''))throw Error('Повреждено изображение.');
    entries.push({path:'preview.html',content:'<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:"><title>SPRIQ</title><img alt="Статический снимок проекта" src="data:image/png;base64,'+p.content+'">'});
  }else if(p.kind==='table')entries.push({path:'table.json',content:JSON.stringify({columns:p.columns,rows:p.rows},null,2)});
  else entries.push({path:p.kind==='json'?'output.json':'output.txt',content:p.content??''});
  entries.push({path:'evidence.json',content:JSON.stringify({sourceDigest:data.sourceDigest, checks:data.evidence},null,2)});
  triggerDownloadZip('spriq-portfolio'+(version?'-v'+version:'')+'.zip',entries);
}

export async function api<T>(path:string,method='GET',body?:unknown,signal?:AbortSignal,anonymous=false):Promise<T>{
  const response=await fetch('/api/portfolio/'+path,{method,headers:{...(anonymous?{}:getAuthHeaders()),...(body?{'Content-Type':'application/json'}:{})},
    credentials:anonymous?'omit':'include',cache:'no-store',referrerPolicy:'no-referrer',
    body:body?JSON.stringify(body):undefined,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)});
  if(!anonymous)await observeAuthSessionResponse(response);
  if(!response.ok){
    const message=(await response.json().catch(()=>({}))).detail;
    throw Error(typeof message==='string'?message:'Не удалось получить подтверждение от сервера.');
  }
  return await response.json() as T;
}
export function shareUrl(token:string){ const url=new URL(location.pathname,location.origin);url.searchParams.set('view','portfolio');url.hash=token;return url.toString(); }
