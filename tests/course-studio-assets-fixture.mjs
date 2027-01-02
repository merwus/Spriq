import {createElement as h,useLayoutEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CourseStudioEditor} from '../src/components/courses/CourseStudioEditor.tsx';
import {createCourseDraft,createCourseModule,createCourseStep} from '../src/services/courseBuilder.ts';
import '../src/index.css';
const initial=createCourseDraft('fixture');
const first=createCourseStep('media'), second=createCourseStep('resource');
first.title='First source';second.title='Other resource';
initial.modules=[{...createCourseModule('One'),steps:[first]},{...createCourseModule('Two'),steps:[second]}];
let current;
function Test(){const [course,setCourse]=useState(initial);useLayoutEffect(()=>{current=course;},[course]);return h(CourseStudioEditor,{course,onChange:setCourse,onPreview:()=>{},canUploadAssets:true});}
createRoot(document.querySelector('#root')).render(h(Test));
const checks=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,label){let until=Date.now()+10000;while(Date.now()<until){let v=f();if(v)return v;await pause(30);}throw Error('Timeout '+label);}
const button=(id,label)=>[...document.querySelectorAll('button[data-testid="'+id+'"]')].find(x=>x.textContent.includes(label));
const click=async (id,label)=>{(await wait(()=>button(id,label),id+' '+label)).click();await pause(30);};
const send=()=>{const el=document.querySelector('input[type=file]');if(!el)throw Error('Picker absent');const transfer=new DataTransfer();transfer.items.add(new File(['fixture media bytes'],'fixture.png',{type:'image/png'}));el.files=transfer.files;el.dispatchEvent(new Event('change',{bubbles:true}));};
const setTitle=v=>{const el=document.querySelector('[data-testid=step-title]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));};
try{
 await click('module-row','One');await click('step-row','First source');
 send();
 await click('module-row','Two');await click('step-row','Other resource');setTitle('Changed while uploading');
 await wait(()=>current.modules[0].steps[0].mediaUrl?.startsWith('/api/course-assets/'),'old step attached');
 if(current.modules[1].steps[0].resourceUrl||current.modules[1].steps[0].title!=='Changed while uploading')throw Error('New step overwritten');
 checks.push('Upload targets original step and preserves concurrent edits on another step');
 await click('module-row','One');await click('step-row','First source');send();
 const row=document.querySelector('[data-testid=delete-step]').closest('.studio-row-extras');row.querySelector('summary').click();
 (await wait(()=>document.querySelector('[data-testid=delete-step]'),'delete source')).click();
 await pause(750);
 if(current.modules[0].steps.some(s=>s.id===first.id))throw Error('Deleted step resurrected');
 checks.push('Completed upload cannot recreate a deleted step');
 await click('module-row','Two');await click('step-row','Changed while uploading');
 (await wait(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Выбрать из файлов курса')),'asset list')).click();
 (await wait(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('fixture.pdf')),'existing asset')).click();
 await wait(()=>current.modules[1].steps[0].resourceUrl?.endsWith('b'.repeat(32)),'resource attached');
 checks.push('Previously uploaded course file can be selected');
 await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});
}catch(error){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error),text:document.body.innerText.slice(-1200)})});}
