import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
registerHooks({resolve(specifier, ctx, next){
  try { return next(specifier,ctx); } catch(error) {
    if(error.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier)) {
      try { return next(specifier+'.ts',ctx); } catch { return next(specifier+'/index.ts',ctx); }
    }
    throw error;
  }
}});
const {PROGRAMMING_LANGUAGES}=await import('../src/data/programmingCurriculum.ts');
const {PET_PROJECTS_CATALOG}=await import('../src/data/petProjectsCatalog.ts');
const {getProjectRoute}=await import('../src/data/projectRoutes/index.ts');
const {safeProjectPath}=await import('../src/services/projectPaths.ts');
const all=PROGRAMMING_LANGUAGES.flatMap(lang=>PET_PROJECTS_CATALOG[lang.id].map(option=>({lang,option,plan:getProjectRoute(lang.id,option.id)})));

test('all 35 original project selections resolve to distinct complete route plans',()=>{
  assert.equal(all.length,35);
  assert.equal(new Set(all.map(({option})=>option.id)).size,35);
  const titles=new Set();
  for(const {lang,option,plan} of all){
    const label=option.id;
    assert.ok(plan,label+' missing plan');
    assert.equal(plan.projectId,option.id,label);
    assert.equal(plan.langId,lang.id,label);
    assert.ok(plan.title.trim().length>4&&plan.summary.trim().length>20&&plan.outcome.trim().length>10,label);
    assert.ok(!titles.has(plan.title),label+' duplicate product title');titles.add(plan.title);
    assert.ok(plan.features.length>=3,label+' too few features');
    assert.ok(plan.milestones.length>=5,label+' too few milestones');
    assert.ok(plan.runCommands.length>0&&plan.runCommands.every(c=>c.trim()),label+' no local run instructions');
    assert.ok(plan.extensions.length>=1,label+' no scope for extension');
    assert.equal(plan.mode,lang.id==='sql'?'sql-script':'workspace',label);
  }
});

test('every core theory topic links to project practice or an explicit optional implementation',()=>{
  for(const {lang,option,plan} of all){
    const label=option.id;
    const known=new Set(lang.topics.map(t=>t.id));
    const mapped=new Set(plan.milestones.flatMap(stage=>stage.topicIds));
    const optional=Object.entries(plan.topicExtensions??{});
    for(const id of mapped) assert.ok(known.has(id),label+' unknown topic '+id);
    for(const [id,prompt] of optional){
      assert.ok(known.has(id),label+' unknown optional topic '+id);
      assert.ok(typeof prompt==='string'&&prompt.trim().length>=15,label+' missing extension instructions '+id);
    }
    const missing=[...known].filter(id=>!mapped.has(id)&&!Object.hasOwn(plan.topicExtensions??{},id));
    assert.deepEqual(missing, [],label+' missing topic integration');
  }
});

test('every milestone offers a non-solved starter, actual test or output contract, and safe runnable path',()=>{
  for(const {option,plan} of all){
    const paths=new Set();const stageIds=new Set();
    for(const file of plan.supportFiles??[]){
      assert.equal(safeProjectPath(file.path),file.path,option.id+' support path');
      assert.ok(!paths.has(file.path),option.id+' duplicate support path');paths.add(file.path);
      assert.ok(file.code.length>0);
    }
    for(const stage of plan.milestones){
      const label=option.id+':'+stage.id;
      assert.match(stage.id,/^[A-Za-z0-9][A-Za-z0-9:_-]{0,100}$/);
      assert.ok(!stageIds.has(stage.id),label+' duplicate stage');stageIds.add(stage.id);
      assert.equal(safeProjectPath(stage.path),stage.path,label+' unsafe path');
      assert.ok(!(plan.supportFiles??[]).some(f=>f.path===stage.path),label+' support collides with learner source');
      assert.ok(stage.title.trim().length>3&&stage.prompt.trim().length>25,label+' inadequate prompt');
      assert.ok(stage.starter.trim()&&stage.reference.trim()&&stage.reference!==stage.starter,label+' prefilled reference');
      assert.ok(stage.hints.length>=1&&stage.acceptance.length>=1,label+' missing guidance/acceptance');
      assert.ok(stage.testCode?.trim()||stage.expectedOutput!==undefined||stage.inputCases?.length||stage.sqlExpected?.trim(),label+' missing test');
      if(plan.mode==='sql-script')assert.ok(stage.sqlCheck?.trim()&&stage.sqlExpected?.trim(),label+' SQL missing independent check');
      for(const fixture of stage.inputCases??[])assert.equal(typeof fixture.expectedOutput,'string',label+' invalid fixture');
      paths.add(stage.path);
      if(stage.checkEntryPath)assert.ok(paths.has(stage.checkEntryPath),label+' missing entry file');
    }
    assert.ok(paths.has(plan.entryPath),option.id+' final entry missing');
    assert.equal(safeProjectPath(plan.entryPath),plan.entryPath,option.id+' unsafe entry');
    if(plan.mode==='sql-script')assert.equal(new Set(plan.milestones.map(m=>m.path)).size,plan.milestones.length,option.id+' overwritten SQL sequence');
  }
});
