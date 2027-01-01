import test from 'node:test';
import assert from 'node:assert/strict';
import { createInterviewPath,removeInterviewPath,renameInterviewPath,editInterviewFile,initialInterviewWorkspace,validateInterviewWorkspace,validInterviewPath,
 interviewWorkspaceRunnable,interviewWorkspaceSampleRunnable,missingInterviewPaths,INTERVIEW_FILE_LIMIT,INTERVIEW_FILE_CHARS } from '../src/services/interviewWorkspace.ts';
import { assessAnswer,readyToSubmit,makeInterviewDraft,readInterviewDraft,saveInterviewDraft } from '../src/services/interviewSession.ts';
const q={id:'project',type:'code',lang:'javascript',starterCode:'',workspace:{entryPath:'main.js',starterFiles:[{path:'main.js',code:"import './src/math.js';"}],requiredPaths:['src/math.js']}};
test('virtual path grammar rejects traversal, absolute paths and ambiguous directory/file aliases',()=>{
 for(const bad of ['','../secret','src/../main.js','C:/secret','/tmp/file','src\\x.js','src//x.js','src/.','src/file.','NUL.js','a'.repeat(121)])assert.equal(validInterviewPath(bad),false,bad);
 for(const good of ['main.js','src/math.js','src/MyClass.java','src/deep/module_test.py'])assert.ok(validInterviewPath(good));
 const s=initialInterviewWorkspace(q);
 assert.equal(createInterviewPath(s,'MAIN.js'),null);assert.equal(createInterviewPath(s,'main.js/file.js'),null);
 assert.equal(validateInterviewWorkspace({files:[{path:'src/x.js',code:''},{path:'Src/y.js',code:''}],folders:[],activePath:null}),null);
});
test('create, select, rename, delete folders and nested files retain actual code and enforce required paths',()=>{
 let s=initialInterviewWorkspace(q);assert.deepEqual(missingInterviewPaths(q,s),['src/math.js']);assert.equal(readyToSubmit(q,{workspace:s}),false);assert.equal(interviewWorkspaceSampleRunnable(q,s),true);assert.equal(interviewWorkspaceSampleRunnable(q,removeInterviewPath(s,'main.js')),false);
 s=createInterviewPath(s,'src',true);s=createInterviewPath(s,'src/math.js');assert.equal(s.activePath,'src/math.js');assert.ok(interviewWorkspaceRunnable(q,s));
 s=editInterviewFile(s,'src/math.js','export const add=(a,b)=>a+b;').state;
 s=renameInterviewPath(s,'src','lib');assert.equal(s.files.find(f=>f.path==='lib/math.js').code,'export const add=(a,b)=>a+b;');assert.ok(!interviewWorkspaceRunnable(q,s));
 assert.equal(renameInterviewPath(s,'lib','lib/nested'),null);s=renameInterviewPath(s,'lib','src');assert.ok(interviewWorkspaceRunnable(q,s));
 s=removeInterviewPath(s,'src/math.js');assert.ok(s.folders.includes('src'));assert.ok(!interviewWorkspaceRunnable(q,s));
 s=removeInterviewPath(s,'src');assert.deepEqual(s.folders,[]);assert.ok(!s.files.some(f=>f.path.startsWith('src/')));
});
test('file count and content limits are explicit and preserve usable bounded files',()=>{
 let s=initialInterviewWorkspace(q);for(let i=1;i<INTERVIEW_FILE_LIMIT;i++)s=createInterviewPath(s,'f'+i+'.js');
 assert.equal(createInterviewPath(s,'overflow.js'),null);
 const edited=editInterviewFile(s,'main.js','a'.repeat(INTERVIEW_FILE_CHARS+9));assert.ok(edited.truncated);assert.equal(edited.state.files[0].code.length,INTERVIEW_FILE_CHARS);assert.ok(validateInterviewWorkspace(edited.state));
});
test('workspace draft restores active path, folders and code only for owning scope; damaged paths cannot restore a verdict',()=>{
 const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const track={id:'t',title:'Проект',questions:[q]},d=makeInterviewDraft(track,'mock');
 const w=createInterviewPath(createInterviewPath(initialInterviewWorkspace(q),'src',true),'src/math.js');d.answers.project={workspace:editInterviewFile(w,'src/math.js','private code').state,verdict:'correct'};
 assert.ok(saveInterviewDraft('account:7','round',d));assert.equal(readInterviewDraft('account:70','round',track,'mock'),null);
 const restored=readInterviewDraft('account:7','round',track,'mock').answers.project;assert.equal(restored.workspace.activePath,'src/math.js');assert.equal(restored.workspace.files[1].code,'private code');assert.equal(restored.verdict,'correct');
 d.answers.project.workspace.files[1].path='../private';assert.ok(saveInterviewDraft('account:7','round',d));assert.equal(readInterviewDraft('account:7','round',track,'mock').answers.project.verdict,undefined);
 delete globalThis.localStorage;
});
test('native manually written code always uses self-assessment, never runtime correctness',()=>{
 const open={id:'native',type:'open',manualCode:{lang:'go',starterCode:'package main'}};
 assert.equal(readyToSubmit(open,{}),true);assert.equal(assessAnswer(open,{text:'package main\nfunc main() {}'}),'manual');
 const nativeProject={...open,manualCode:{lang:'go',starterCode:'',workspace:q.workspace}};const w=createInterviewPath(initialInterviewWorkspace(q),'src/math.js');
 assert.equal(interviewWorkspaceRunnable({...q,lang:'go'},w),false);assert.equal(assessAnswer(nativeProject,{workspace:w}),'manual');
});
