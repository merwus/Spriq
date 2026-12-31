import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import initSqlJs from 'sql.js';

// Vite resolves extensionless TypeScript imports. Match that resolution for this isolated test process.
registerHooks({resolve(specifier,ctx,next){try{return next(specifier,ctx)}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',ctx);throw e;}}});
const { PROGRAMMING_LANGUAGES, TOTAL_PROG_TOPICS }=await import('../src/data/programmingCurriculum.ts');
const { CORE_WORKSHOPS, MASTERY_CASES }=await import('../src/data/programming-workshops/index.ts');
const { ADDON_LABS, ADDON_CASES }=await import('../src/data/programming-workshops/addons.ts');
const { LANG_ADDONS }=await import('../src/data/langAddonsCatalog.ts');

test('every one of 226 built-in language topics has authored theory or mastery case',()=>{
  assert.equal(PROGRAMMING_LANGUAGES.length,7);
  assert.equal(TOTAL_PROG_TOPICS,226);
  assert.equal(Object.keys(CORE_WORKSHOPS).length,128);
  assert.equal(Object.keys(MASTERY_CASES).length,98);
  const ids=new Set();
  for(const lang of PROGRAMMING_LANGUAGES){
    assert.ok(lang.topics.length>=31);
    for(const topic of lang.topics){
      assert.ok(!ids.has(topic.id),topic.id);
      ids.add(topic.id);
      const lesson=CORE_WORKSHOPS[topic.id], advanced=MASTERY_CASES[topic.id];
      assert.ok(Boolean(lesson)!==Boolean(advanced),topic.id);
      if(lesson) for(const [k,v] of Object.entries(lesson)) assert.ok(v.trim().length>0,topic.id+' '+k);
      if(advanced){assert.ok(topic.deepDive?.interviewQA.length,topic.id);assert.ok(advanced.challenge.length>30&&advanced.answer.length>35,topic.id);}
    }
  }
  assert.equal(ids.size,226);
});
test('all 180 extension topics use concrete framework cases; generated filler is absent',()=>{
  assert.equal(LANG_ADDONS.length,30);
  assert.equal(Object.keys(ADDON_LABS).length,108);
  assert.equal(Object.keys(ADDON_CASES).length,72);
  for(const addon of LANG_ADDONS){
    assert.equal(addon.topics.length,6,addon.id);
    for(const topic of addon.topics){
      const lab=ADDON_LABS[topic.id],info=ADDON_CASES[topic.id];
      assert.ok(Boolean(lab)!==Boolean(info),topic.id);
      if(lab){ assert.ok(topic.title.includes(lab.title));assert.equal(topic.taskPrompt,lab.challenge);assert.equal(topic.solutionCode,''); }
      const c=lab??info;assert.ok(c.challenge.length>25&&c.answer.length>35,topic.id);
      assert.ok(!topic.theory.includes('Любая промышленная интеграция'),topic.id);
    }
  }
});
test('SQL workshop examples execute on genuine isolated SQLite databases',async()=>{
  const SQL=await initSqlJs();
  const expected={
    sql_select:[[1,60],[2,40]],sql_where:[[2]],sql_and_or:[[2],[3]],sql_in:[[70],[80]],sql_like:[['sql_1'],['sql_2']],sql_order:[[1]],
    sql_distinct:[['a'],['b']],sql_agg:[[3,2,12,6]],sql_groupby:[['go',13],['sql',10]],sql_having:[['go',2]],
    sql_case:[[null,'none'],[59,'retry'],[60,'pass'],[90,'pass']],sql_subquery:[[11]],sql_cte:[['go']],
    sql_window:[[1,1],[2,2],[3,1]],sql_rank:[[10,1,1],[10,1,1],[8,3,2]],sql_sum_over:[[1,4],[2,11],[3,9]],
    sql_schema_constraints_v2:[[1,80]],sql_dml_safe_v2:[[1,4],[2,8]],
  };
  for(const [id,rows] of Object.entries(expected)){
    const db=new SQL.Database();
    try {assert.deepEqual(db.exec(CORE_WORKSHOPS[id].example).at(-1).values,rows,id);}
    finally{db.close();}
  }
});
test('Python workshop examples and added function contracts execute on Python',t=>{
  const python=process.env.SPRIQ_PYTHON||'python';
  if(spawnSync(python,['--version'],{encoding:'utf8'}).status!==0){t.skip('Set SPRIQ_PYTHON to a local Python 3 interpreter');return;}
  const examples={
    py_vars:'Итого: 375 руб.',py_input:'7 int',py_cond:"['ошибка', 'детский', 'взрослый']",py_for:'12',py_while:'3',
    py_strings:'code 42',py_lists:'[2, 4] [2, 4, 6]',py_comp:'[9, 25]',py_tuples:'E42 [80, 95] list',
    py_sets:"['sql']",py_dict:'2 0',py_funcs:'40.0',py_lambda:"[('a', 9), ('c', 9), ('b', 4)]",py_except:'12 None',
    py_files:'11 True',py_gen:'7 [9] []',py_oop:'True',py_async:'17',py_arithmetic_fundamentals_v2:'2 1 -3 2',py_unit_tests_v2:'OK',
  };
  for(const [id,out] of Object.entries(examples)){
    const run=spawnSync(python,['-B','-c',CORE_WORKSHOPS[id].example],{encoding:'utf8',env:{...process.env,PYTHONIOENCODING:'utf-8'},timeout:3000});
    assert.equal(run.status,0,id+' '+run.stderr);assert.equal(run.stdout.trim(),out,id);
  }
  for(const topic of PROGRAMMING_LANGUAGES.find(l=>l.id==='python').topics.filter(t=>t.testCode)){
    const run=spawnSync(python,['-B','-c',topic.solutionCode+'\n'+topic.testCode],{encoding:'utf8',timeout:3000});assert.equal(run.status,0,topic.id+' '+run.stderr);
  }
});
test('TypeScript workshop examples emit the intended results',async()=>{
  const expected={ts_primitives:'30',ts_arrays:'1,3,5',ts_tuples:'A 7',ts_types:'false',ts_readonly:'1',ts_union:'4.0 hi',ts_funcs:'2 0',ts_narrow:'1 2',ts_generics:'b 2',ts_partial:'{"name":"Ana","level":2}',ts_pick:'{"id":"A"}',ts_record:'готова',ts_discriminated:'нет данных',ts_async:'16',ts_guard:'true false',ts_const:'new',ts_nullish_runtime_v2:'0 10',ts_runtime_json_v2:'0'};
  for(const [id,want] of Object.entries(expected)){
    const output=[];
    const code=stripTypeScriptTypes(CORE_WORKSHOPS[id].example,{mode:'strip'});
    vm.runInNewContext(code,{console:{log:(...args)=>output.push(args.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' '))}},{timeout:2000});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(output.join('\n'),want,id);
  }
});
