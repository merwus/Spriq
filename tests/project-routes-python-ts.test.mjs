// Trusted built-in reference fixtures only. Do not execute real learner files.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import ts from 'typescript-browser';
import {PYTHON_PROJECT_ROUTES} from '../src/data/projectRoutes/python.ts';
import {TYPESCRIPT_PROJECT_ROUTES} from '../src/data/projectRoutes/typescript.ts';
const all=[...PYTHON_PROJECT_ROUTES,...TYPESCRIPT_PROJECT_ROUTES];
const bundledPython=path.resolve('backend','.speech-venv','Scripts','python.exe');
const py=process.env.SPRIQ_PYTHON||(fs.existsSync(bundledPython)?bundledPython:'python');
const withTemp=(fn)=>{
 let root=fs.mkdtempSync(path.join(os.tmpdir(),'spriq-route-reference-'));
 try{return fn(root);}finally{
 const absolute=fs.realpathSync(root),parent=fs.realpathSync(os.tmpdir());
 if(path.dirname(absolute)===parent&&path.basename(absolute).startsWith('spriq-route-reference-'))fs.rmSync(absolute,{recursive:true,force:true});
 }
};
function put(root,file,code){
 const p=path.join(root,file);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,code,'utf8');
}
function namedTests(code){return [...code.matchAll(/\bfunction\s+(test_[A-Za-z0-9_]+)\s*\(/g)].map(m=>m[1]);}
const pythonHarness=String.raw`
import sys, runpy, inspect, asyncio, pathlib, os
entry=sys.argv[1]
testfile=sys.argv[2]
ns=runpy.run_path(entry,run_name="__main__")
source=pathlib.Path(testfile).read_text(encoding="utf-8")
exec(compile(source,testfile,"exec"),ns)
names=[n for n in ns if n.startswith("test_") and callable(ns[n])]
assert names, "no test functions"
for name in names:
    result=ns[name]()
    if inspect.isawaitable(result):
        asyncio.run(result)
`;
function runPython(plan,index,wrong=false,missing=false){
 return withTemp(root=>{
  for(const f of plan.supportFiles??[])put(root,f.path,f.code);
  for(let n=0;n<=index;n++){
   if(missing&&n===0)continue;
   const m=plan.milestones[n];put(root,m.path,wrong&&n===index?m.starter:m.reference);
  }
  const m=plan.milestones[index];
  put(root,'__spriq_fixture.py',pythonHarness);put(root,'__spriq_tests.txt',m.testCode);
  return spawnSync(py,['-B','__spriq_fixture.py',m.checkEntryPath??m.path,'__spriq_tests.txt'],{cwd:root,encoding:'utf8',timeout:15000,windowsHide:true,maxBuffer:2**20});
 });
}
function runTS(plan,index,wrong=false,missing=false){
 return withTemp(root=>{
  const compiledRoot=path.join(root,'dist'), m=plan.milestones[index];
  for(const f of plan.supportFiles??[])put(root,f.path,f.code);
  for(let n=0;n<=index;n++){
   if(missing&&n===0)continue;
   const file=plan.milestones[n];
   let source=wrong&&n===index?file.starter:file.reference;
   if(n===index){
     const names=namedTests(m.testCode);
     assert.ok(names.length>0, m.id);
     source+='\n'+m.testCode+'\n;globalThis.__spriqTests=['+names.join(',')+'];';
   }
   const emitted=ts.transpileModule(source,{fileName:file.path,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
   const errors=emitted.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error)??[];
   if(errors.length)return {status:1,stderr:errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n')).join('\n'),stdout:''};
   put(compiledRoot,file.path.replace(/^src\//,'').replace(/\.ts$/,'.js'),emitted.outputText);
  }
  const script=`const assert=require("node:assert/strict");global.assert=assert;global.input=()=>{throw Error("No fixture stdin");};require(process.argv[2]);(async()=>{if(!Array.isArray(global.__spriqTests)||!global.__spriqTests.length)throw Error("no tests");for(const fn of global.__spriqTests)await fn();})().catch(err=>{console.error(err);process.exitCode=1;});`;
  put(root,'fixture.cjs',script);
  return spawnSync(process.execPath,['fixture.cjs',path.join(compiledRoot,(m.checkEntryPath??m.path).replace(/^src\//,'').replace(/\.ts$/,'.js'))],{cwd:root,encoding:'utf8',timeout:10000,windowsHide:true,maxBuffer:2**20});
 });
}
test('10 distinct Python/TypeScript plans with 60 cumulative modules, stable topic maps and runnable entry points',()=>{
 assert.equal(all.length,10);
 assert.equal(new Set(all.map(p=>p.projectId)).size,10);
 for(const p of all){
  assert.equal(p.milestones.length,6,p.projectId);
  assert.equal(new Set(p.milestones.map(m=>m.path)).size,6,p.projectId);
  assert.equal(p.milestones.at(-1).path,p.entryPath);
  const topics=p.milestones.flatMap(m=>m.topicIds);
  assert.equal(new Set(topics).size,topics.length,p.projectId);
  assert.ok(p.supportFiles?.length);
  for(const m of p.milestones){
   assert.ok(m.starter.includes('TODO'),m.id);assert.notEqual(m.starter,m.reference,m.id);
   assert.ok(m.testCode?.includes('test_')&&m.hints.length&&m.acceptance.length,m.id);
  }
 }
});
const pyAvailable=spawnSync(py,['--version'],{windowsHide:true,encoding:'utf8'}).status===0;
for(const plan of all){
 test(plan.projectId+' complete local reference route and rejects unfinished/missing workspace', {skip:plan.langId==='python'&&!pyAvailable},()=>{
  const runner=plan.langId==='python'?runPython:runTS;
  for(let i=0;i<plan.milestones.length;i++){
   const m=plan.milestones[i],passed=runner(plan,i);
   assert.equal(passed.status,0,m.id+'\n'+passed.stderr+'\n'+passed.stdout.slice(0,200));
   const wrong=runner(plan,i,true);
   assert.notEqual(wrong.status,0,m.id+' starter must not pass');
  }
  const last=plan.milestones.length-1, missing=runner(plan,last,false,true);
  assert.notEqual(missing.status,0,'Missing previous module must not pass');
 });
 if(plan.langId==='typescript')test(plan.projectId+' strict compiler, local input-driven HTML',()=>withTemp(root=>{
  for(const f of plan.supportFiles??[])put(root,f.path,f.code);
  for(const m of plan.milestones)put(root,m.path,m.reference);
  const out=path.join(root,'dist');
  const program=ts.createProgram(plan.milestones.map(m=>path.join(root,m.path)),{
   target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,moduleResolution:ts.ModuleResolutionKind.Node10,
   strict:true,skipLibCheck:true,types:[],outDir:out,rootDir:path.join(root,'src'),noEmitOnError:true,
  });
  const errors=ts.getPreEmitDiagnostics(program).filter(d=>d.category===ts.DiagnosticCategory.Error);
  assert.deepEqual(errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n')),[],plan.projectId);
  assert.equal(program.emit().emitSkipped,false);
  const cli=`const fs=require("node:fs");const app=require("./dist/main.js");const raw=fs.readFileSync(process.argv[2],"utf8");console.log(app.renderFromJson(raw));`;
  put(root,'run.cjs',cli);
  const result=spawnSync(process.execPath,['run.cjs','data.json'],{cwd:root,encoding:'utf8',timeout:10000,windowsHide:true});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/^<!doctype html>/);assert.match(result.stdout,/type="search"/);
  put(root,'invalid.json','not a valid json');
  const bad=spawnSync(process.execPath,['run.cjs','invalid.json'],{cwd:root,encoding:'utf8',timeout:10000,windowsHide:true});
  assert.notEqual(bad.status,0);
 }));
}
