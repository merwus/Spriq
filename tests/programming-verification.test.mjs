import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import initSqlJs from 'sql.js';
import ts from 'typescript-browser';
registerHooks({resolve(specifier,ctx,next){try{return next(specifier,ctx)}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',ctx);throw e;}}});
const { PROGRAMMING_LANGUAGES }=await import('../src/data/programmingCurriculum.ts');
const { getProgrammingVerification }=await import('../src/data/programmingVerification.ts');
const { SQL_STATE_CONTRACTS,appendSqlPostcondition,hasTopLevelOrderBy,sqlRequiredContext }=await import('../src/data/programmingSqlContracts.ts');
const { buildPracticeModeVariant }=await import('../src/data/programmingPracticeModes.ts');
const draft=await import('../src/services/codeDraftStore.ts');
const srs=await import('../src/services/codeSrs.ts');
const addons=await import('../src/data/langAddonsCatalog.ts');
const languages=Object.fromEntries(PROGRAMMING_LANGUAGES.map(l=>[l.id,l]));
const topic=(lang,id)=>languages[lang].topics.find(t=>t.id===id);
const scratch=fn=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spriq-verification-'));
  try{return fn(dir)}finally{const resolved=path.resolve(dir);assert.equal(path.dirname(resolved),path.resolve(os.tmpdir()));assert.ok(path.basename(resolved).startsWith('spriq-verification-'));fs.rmSync(resolved,{recursive:true,force:true});}
};
test('all built-in Python/TypeScript lessons have explicit executable/type/manual contracts',()=>{
 for(const lang of ['python','typescript'])for(const t of languages[lang].topics){
   const spec=getProgrammingVerification(t.id);assert.ok(t.testCode||spec,t.id);
   assert.ok(t.testCode||spec.testCode||spec.typeTestCode||spec.manualReason,t.id);
 }
 for(const lang of PROGRAMMING_LANGUAGES)for(const t of lang.topics){
   const debug=buildPracticeModeVariant(lang.id,t,lang.petProject.title,'debug');assert.notEqual(debug.starterCode.trim(),t.solutionCode.trim(),t.id);
 }
});
const python=process.env.SPRIQ_PYTHON||'python';
const pythonHarness=`import asyncio, inspect, json, pathlib
source=pathlib.Path("main.py").resolve()
ns={"__name__":"__main__","__file__":str(source)}
exec(compile(source.read_text(encoding="utf-8"),str(source),"exec"),ns)
exec(pathlib.Path("checks.py").read_text(encoding="utf-8"),ns)
for name,fn in list(ns.items()):
    if name.startswith("test_") and callable(fn):
        result=fn()
        if inspect.isawaitable(result): asyncio.run(result)
`;
function runPython(t,code=t.solutionCode){
 return scratch(dir=>{
   const spec=getProgrammingVerification(t.id)??{};
   for(const f of spec.files??[])fs.writeFileSync(path.join(dir,f.path),f.code,'utf8');
   fs.writeFileSync(path.join(dir,'main.py'),(spec.setup?spec.setup+'\n':'')+code,'utf8');
   fs.writeFileSync(path.join(dir,'checks.py'),t.testCode||spec.testCode||'','utf8');
   fs.writeFileSync(path.join(dir,'harness.py'),pythonHarness,'utf8');
   return spawnSync(python,['-B','harness.py'],{cwd:dir,env:{...process.env,PYTHONIOENCODING:'utf-8'},encoding:'utf8',timeout:5000});
 });
}
test('every executable Python reference passes the authored contract in local CPython',t=>{
 if(spawnSync(python,['--version'],{encoding:'utf8'}).status!==0){t.skip('Set SPRIQ_PYTHON to a local Python 3 interpreter');return;}
 let count=0;
 for(const p of languages.python.topics){
   const spec=getProgrammingVerification(p.id);if(spec?.manualReason)continue;
   const result=runPython(p);assert.equal(result.status,0,p.id+' '+result.stderr);
   if(spec?.expectedOutput!==undefined)assert.equal(result.stdout.replace(/\r\n/g,'\n').trimEnd(),spec.expectedOutput,p.id);
   count++;
 }
 assert.equal(count,33);
 for(const [id,bad] of [['py_vars','print("Python 2026")'],['py_cond','def is_adult(age): return True'],['py_funcs','def greet(name="guest"): return "Привет, гость"'],['py_descriptors','class Account:\n def __init__(self,val):self.balance=val'],['py_lists','nums=[1,2,3]']]){
   const result=runPython(topic('python',id),bad);assert.notEqual(result.status,0,id+' should fail');
 }
});
function typeDiagnostics(t,code=t.solutionCode){
 const spec=getProgrammingVerification(t.id)??{};
 if(!spec.typeTestCode)return [];
 return scratch(dir=>{
   const entry=spec.typeEntryPath??'main.ts';
   const source=(spec.setup?spec.setup+'\n':'')+code;
   const files=[{path:entry,code:spec.separateTypeProbe?source:source+'\n'+spec.typeTestCode},...(spec.files??[]),...(spec.separateTypeProbe?[{path:'probe.ts',code:spec.typeTestCode}]:[])];
   for(const file of files)fs.writeFileSync(path.join(dir,file.path),file.code,'utf8');
   const p=ts.createProgram(files.map(f=>path.join(dir,f.path)),{strict:true,noEmit:true,skipLibCheck:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler,moduleDetection:ts.ModuleDetectionKind.Force,types:[],lib:['lib.es2022.d.ts','lib.webworker.d.ts']});
   return ts.getPreEmitDiagnostics(p).filter(x=>x.category===ts.DiagnosticCategory.Error).map(x=>ts.flattenDiagnosticMessageText(x.messageText,'\n'));
 });
}
async function runTs(t,code=t.solutionCode){
 const spec=getProgrammingVerification(t.id)??{};
 if(!spec.testCode)return;
 const source=(spec.setup?spec.setup+'\n':'')+code+'\n'+spec.testCode;
 const emitted=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
 assert.equal(emitted.diagnostics?.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,t.id);
 const tasks=[];const module={exports:{}};
 vm.runInNewContext(emitted.outputText,{module,exports:module.exports,console:{log(){},warn(){},error(){}},assert:(v,msg)=>assert.ok(v,msg),test:(name,fn)=>tasks.push([name,fn])},{timeout:2000});
 assert.ok(tasks.length,t.id);
 for(const [,fn] of tasks)await fn();
}
test('every TypeScript reference type contract or runtime test actually passes',async()=>{
 let typeCount=0,runtimeCount=0,manualCount=0;
 for(const t of languages.typescript.topics){
   const spec=getProgrammingVerification(t.id);
   if(spec.manualReason){manualCount++;continue;}
   if(spec.typeTestCode){assert.deepEqual(typeDiagnostics(t),[],t.id);typeCount++;}
   if(spec.testCode){await runTs(t);runtimeCount++;}
 }
 assert.equal(typeCount,31);assert.equal(runtimeCount,19);assert.equal(manualCount,1);
 for(const [id,bad] of [['ts_readonly','interface Config { port:number }'],['ts_union','type Role="student"|"mentor"|"admin"|"other"'],['ts_mapped_types','type Nullable<T>=T;'],['ts_generic_constraints','function getProp(obj:any,key:any):any{return obj[key]}']])assert.ok(typeDiagnostics(topic('typescript',id),bad).length>0,id+' rejected');
 await assert.rejects(runTs(topic('typescript','ts_funcs'),'function sum(a:number,b:number){return a-b}'));
});
const seed=`CREATE TABLE attempts(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,module TEXT NOT NULL,score INTEGER NOT NULL);
INSERT INTO attempts VALUES(1,101,'math',85),(2,101,'sql',92),(3,101,'ege',74),(4,101,'math',90),(5,102,'sql',60),(6,102,'math',82),(7,102,'ege',68),(8,103,'sql',95),(9,103,'math',88),(10,103,'ege',91),(11,103,'sql',79);`;
test('all SQL references execute and state contracts detect false visible success',async()=>{
 const SQL=await initSqlJs();
 const run=sql=>{const db=new SQL.Database();try{db.run(seed);return db.exec(sql).at(-1)?.values??[];}finally{db.close();}};
 for(const p of languages.sql.topics){
   run(p.solutionCode);const state=SQL_STATE_CONTRACTS[p.id];if(state)assert.ok(run(appendSqlPostcondition(p.solutionCode,state.postcondition)).length>0,p.id);
 }
 const dml=topic('sql','sql_dml_safe_v2'), bad="SELECT 5 AS id,75 AS score UNION ALL SELECT 6,82 ORDER BY id;";
 assert.deepEqual(run(bad),run(dml.solutionCode));assert.notDeepEqual(run(appendSqlPostcondition(bad,SQL_STATE_CONTRACTS[dml.id].postcondition)),run(appendSqlPostcondition(dml.solutionCode,SQL_STATE_CONTRACTS[dml.id].postcondition)));
 const normalization=topic('sql','sql_normalization');const missing='CREATE TABLE students(id INTEGER PRIMARY KEY,email TEXT,age INTEGER);';
 assert.notDeepEqual(run(appendSqlPostcondition(missing,SQL_STATE_CONTRACTS[normalization.id].postcondition)),run(appendSqlPostcondition(normalization.solutionCode,SQL_STATE_CONTRACTS[normalization.id].postcondition)));
 const index=topic('sql','sql_indexes');assert.notDeepEqual(run(appendSqlPostcondition('CREATE INDEX idx_attempts_user_score ON attempts(score,user_id);',SQL_STATE_CONTRACTS[index.id].postcondition)),run(appendSqlPostcondition(index.solutionCode,SQL_STATE_CONTRACTS[index.id].postcondition)));
 assert.equal(hasTopLevelOrderBy(topic('sql','sql_order').solutionCode),true);
 assert.equal(hasTopLevelOrderBy(topic('sql','sql_window').solutionCode),false);
 assert.equal(hasTopLevelOrderBy("SELECT 'ORDER BY'"),false);
 assert.ok(sqlRequiredContext('sql_transactions','SELECT * FROM attempts WHERE id=1;'));
 assert.ok(!sqlRequiredContext('sql_transactions',topic('sql','sql_transactions').solutionCode));
});
test('drafts isolate goals, users and practice modes; storage failure retains in-tab copy',()=>{
 const map=new Map();let fail=false;
 globalThis.window={localStorage:{getItem:key=>map.get(key)??null,setItem:(key,value)=>{if(fail)throw Error('quota');map.set(key,String(value));}}};
 const id={learnerScope:'guest',projectId:'goalA',langId:'python',topicId:'py_vars'};
 draft.saveCodeDraft(id,'build',draft.createCodeDraft(''));
 draft.saveCodeDraft(id,'debug',{...draft.createCodeDraft('debug text'),revealedSolution:true});
 assert.equal(draft.readCodeDraft(id,'build').code,'');
 assert.equal(draft.readCodeDraft(id,'debug').code,'debug text');
 assert.equal(draft.readCodeDraft({...id,projectId:'goalB'},'build'),null);
 assert.equal(draft.readCodeDraft({...id,learnerScope:'account:7'},'build'),null);
 draft.saveCodeMode(id,'debug');assert.equal(draft.readCodeMode(id),'debug');assert.equal(draft.readCodeMode({...id,projectId:'goalB'}),'build');
 fail=true;assert.throws(()=>draft.saveCodeDraft(id,'build',draft.createCodeDraft('unsaved')),/quota/);
 assert.equal(draft.readCodeDraft(id,'build').code,'unsaved');assert.ok(draft.isCodeDraftInMemoryOnly(id,'build'));
 fail=false;draft.saveCodeDraft(id,'build',draft.createCodeDraft('recovered'));assert.equal(draft.isCodeDraftInMemoryOnly(id,'build'),false);
 const corrupt={...id,topicId:'topicCorrupt'};map.set(draft.codeDraftKey(corrupt,'build'),'malformed');
 assert.throws(()=>draft.saveCodeDraft(corrupt,'build',draft.createCodeDraft('safe new copy')));assert.equal(map.get(draft.codeDraftKey(corrupt,'build')),'malformed');
});
test('code review intervals and selected add-ons do not cross accounts',()=>{
 const map=new Map();
 globalThis.window={localStorage:{getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value))}};
 const first=srs.gradeCodeTopicSrs('python','py_vars',4,false,'account:1');
 const repeat=srs.gradeCodeTopicSrs('python','py_vars',4,false,'account:1');assert.equal(first.reps,repeat.reps);assert.equal(first.dueAt,repeat.dueAt);
 assert.equal(srs.getCodeSrsSummary('python','account:2').tracked,0);assert.equal(srs.getCodeSrsSummary('python','guest').tracked,0);
 const addon=addons.getAddonsForLanguage('python').find(a=>a.parentId);
 const selected=addons.toggleAddonId('python',addon.id,'account:1');assert.ok(selected.includes(addon.id)&&selected.includes(addon.parentId));
 assert.deepEqual(addons.getSelectedAddonIds('python','account:2'),[]);assert.deepEqual(addons.getSelectedAddonIds('python','guest'),[]);
 assert.ok(!addons.toggleAddonId('python',addon.parentId,'account:1').includes(addon.id));
});
