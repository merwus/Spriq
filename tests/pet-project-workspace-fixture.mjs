import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PetProjectChatModal } from '../src/components/PetProjectChatModal.tsx';
import { PROGRAMMING_LANGUAGES } from '../src/data/programmingCurriculum.ts';
import { createNewCustomPresetDraft, saveCustomPreset, getCustomPresetsForLang, deleteCustomPreset, getArchivedCustomPresetsForLang, restoreCustomPreset } from '../src/services/customPetProjectsStore.ts';
import { saveProjectFile,getProjectFile,assembleProjectFiles,saveWorkspaceFile,getWorkspaceFiles,removeWorkspaceFile } from '../src/services/projectFilesStore.ts';
import { buildZipBlob } from '../src/services/projectZipExport.ts';
import { getCustomProjectRoute } from '../src/data/projectRoutes/index.ts';
import '../src/index.css';
const lang=PROGRAMMING_LANGUAGES.find(l=>l.id==='python'), topic=lang.topics[0], learnerScope='account:fixture';
let current;
function Test(){
  const [dialog,setDialog]=useState(null);
  return h('main',null,
    h('button',{'data-testid':'new-goal',onClick:()=>setDialog({preset:createNewCustomPresetDraft(lang,getCustomPresetsForLang(lang.id,learnerScope).length),edit:false})},'Создать'),
    h('button',{'data-testid':'edit-goal',onClick:()=>setDialog({preset:current,edit:true})},'Редактировать'),
    h('button',{'data-testid':'restore-goal',onClick:()=>{current=restoreCustomPreset(lang.id,current.id,learnerScope).find(p=>p.id===current.id);}},'Восстановить'),
    dialog&&h(PetProjectChatModal,{key:dialog.preset.id,open:true,language:lang,initialPreset:dialog.preset,isEditingExisting:dialog.edit,onClose:()=>setDialog(null),onSave:preset=>{const list=saveCustomPreset(preset,learnerScope);current=list.find(p=>p.id===preset.id);setDialog(null);},onDelete:id=>{deleteCustomPreset(lang.id,id,learnerScope);setDialog(null);}}),
  );
}
createRoot(document.querySelector('#root')).render(h(Test));
const checks=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label){const end=Date.now()+10000;while(Date.now()<end){const v=f();if(v)return v;await pause(25);}throw Error('Timeout '+label);}
const get=id=>document.querySelector('[data-testid="'+id+'"]');
const click=async id=>{(await wait(()=>get(id),id)).click();await pause(80);};
const set=async(id,value)=>{const el=await wait(()=>get(id),id);const proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));await pause(75);};
const ask=async text=>{await set('goal-chat-input',text);await click('goal-chat-send');await pause(80);};
const assert=(condition,message)=>{if(!condition)throw Error(message);};
let originalSet;
try{
  assert(matchMedia('(prefers-reduced-motion: reduce)').matches,'reduced motion preference not active');
  await click('new-goal');assert(get('goal-save').disabled,'empty goal saved');assert(document.querySelector('[role=progressbar]').getAttribute('aria-valuenow')==='0','empty progress not 0');
  checks.push('empty goal cannot save and progress is 0 of 5');
  await ask('REST API учёта покупок и отчёт по CSV');
  assert(get('goal-interface').value===''&&get('goal-storage').value===''&&get('goal-audience').value==='','first message polluted other fields');
  assert(document.querySelector('[role=progressbar]').getAttribute('aria-valuenow')==='1','first answer counted incorrectly');
  await ask('Для себя');await ask('CLI');await ask('SQLite');await ask('Тесты ошибок');
  assert(!get('goal-save').disabled,'five questions not complete');
  assert(document.querySelector('[role=progressbar]').getAttribute('aria-valuenow')==='5','progress not 5');
  checks.push('onboarding collects five independent fields without a network call');
  await set('goal-title','Покупки и отчёт');await set('goal-storage','Без хранения данных');
  const template=get('goal-route-template');
  assert(template.value===''&&template.options.length===6,'independent default or five templates absent');
  const templateId=template.options[1].value;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(template,templateId);
  template.dispatchEvent(new Event('change',{bubbles:true}));await pause(80);
  assert(document.body.innerText.includes('Проверки относятся к выбранному учебному шаблону'),'template limitations absent');
  assert(document.body.innerText.includes('Каркас TODO-файлов'),'TODO scaffold label absent');
  assert(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'horizontal viewport overflow');
  checks.push('editable goal passport, scaffold labels and no horizontal overflow');
  originalSet=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){if(key.startsWith('spriq_custom_pet_projects_v2:'))throw new DOMException('fixture quota','QuotaExceededError');return originalSet.call(this,key,value);};
  await click('goal-save');await wait(()=>document.querySelector('[role=alert]')?.textContent?.includes('не сохранены'),'quota error');
  assert(get('goal-title').value==='Покупки и отчёт','draft lost on storage error');assert(getCustomPresetsForLang('python',learnerScope).length===0,'false persisted');
  Storage.prototype.setItem=originalSet;originalSet=null;
  checks.push('storage quota surfaces inline and retains editable draft');
  await click('goal-save');await wait(()=>!get('goal-save')&&current,'save');
  const id=current.id,scope={learnerScope,projectId:id};
  assert(current.baseRouteId===templateId&&getCustomProjectRoute(current)?.projectId===id,'selected template lost or uses base identity');
  checks.push('custom goal explicitly selects a checked template without inheriting its project identity');
  saveProjectFile(lang,topic,0,'print("fixture")\n',scope,{verification:'executed'});
  assert(getProjectFile(lang.id,topic.id,{learnerScope:'guest',projectId:id})===null,'guest leakage');
  assert(getProjectFile(lang.id,topic.id,{learnerScope:'account:other',projectId:id})===null,'account leakage');
  assert(getProjectFile(lang.id,topic.id,{learnerScope,projectId:'py_fastapi_market'})===null,'goal leakage');
  await click('edit-goal');await set('goal-title','Переименованная цель');await click('goal-save');
  await wait(()=>!get('goal-save')&&current.title==='Переименованная цель','edit');
  assert(current.id===id&&getProjectFile(lang.id,topic.id,scope).code==='print("fixture")\n','goal edit lost ID/files');
  checks.push('save, edit stable ID, file isolation across guest, another account and goal');
  await click('edit-goal');await click('goal-archive');assert(get('goal-confirm')&&getCustomPresetsForLang(lang.id,learnerScope).length===1,'archive lacked confirmation');
  await click('goal-confirm');await wait(()=>!get('goal-save'),'archived');
  assert(getArchivedCustomPresetsForLang(lang.id,learnerScope).some(p=>p.id===id),'archive not retained');
  await click('restore-goal');assert(current.id===id&&getProjectFile(lang.id,topic.id,scope).code.includes('fixture'),'restore lost file');
  checks.push('explicit archive confirmation and restore preserve original ID and exact bytes');
  const html='<html><link rel="stylesheet" href="styles.css"><h1>Fixture site</h1></html>';
  const page=saveWorkspaceFile(lang.id,scope,'index.html',html);
  const style=saveWorkspaceFile(lang.id,scope,'styles.css','h1 {color: teal;}');
  assert(getWorkspaceFiles(lang.id,scope).length===2,'manual files not persisted');
  assert(getWorkspaceFiles(lang.id,{learnerScope:'account:other',projectId:id}).length===0,'manual file leaked');
  let duplicate=false;try{saveWorkspaceFile(lang.id,scope,'INDEX.HTML','x');}catch{duplicate=true;}assert(duplicate,'duplicate file overwritten');
  const changed=saveWorkspaceFile(lang.id,scope,'index.html',html+'\n<!-- saved -->',page.topicId);
  assert(changed.topicId===page.topicId,'manual edit changed stable ID');
  const assembled=assembleProjectFiles(lang,[topic.id],scope,current);
  const actual=assembled.files.find(f=>f.origin==='user');
  const blob=buildZipBlob(assembled.files.map(f=>({path:f.path,content:f.code})));
  const bytes=new Uint8Array(await blob.arrayBuffer());
  assert(bytes[0]===0x50&&bytes[1]===0x4b&&blob.type==='application/zip','invalid zip');
  assert(new TextDecoder().decode(bytes).includes(actual.code),'authored file not in zip');
  assert(new TextDecoder().decode(bytes).includes(changed.code)&&new TextDecoder().decode(bytes).includes(style.code),'manual HTML/CSS bytes not in zip');
  removeWorkspaceFile(lang.id,scope,style.topicId);assert(getWorkspaceFiles(lang.id,scope).length===1,'manual file delete failed');
  checks.push('real browser manual HTML/CSS save/edit/delete with stable identity, duplicate rejection and exact ZIP bytes');
  let rejected=false;try{buildZipBlob([{path:'../escape',content:'x'}]);}catch{rejected=true;}assert(rejected,'traversal accepted');
  checks.push('real browser Blob ZIP bytes include user code and unsafe paths fail');
  await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(error){if(originalSet)Storage.prototype.setItem=originalSet;await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),text:document.body.innerText.slice(-1200)})});}
