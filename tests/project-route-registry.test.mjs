import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,ctx,next){try{return next(specifier,ctx);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',ctx);throw e;}}});
const {PROJECT_ROUTES,getProjectRoute,getProjectRoutesForLanguage,getProjectRouteMilestoneForTopic,validateProjectRoutePlan,getCustomProjectRoute}=await import('../src/data/projectRoutes/index.ts');
const {PROGRAMMING_LANGUAGES}=await import('../src/data/programmingCurriculum.ts');
const {PET_PROJECTS_CATALOG,isTopicOptionalForProject}=await import('../src/data/petProjectsCatalog.ts');
const {getProjectRouteVersion,getRouteState,saveRouteMilestone,assembleRouteWorkspace}=await import('../src/services/projectRouteStore.ts');

const stable={
 python:['py_dag_orchestrator','py_fastapi_market','py_quant_analytics','py_celery_hub','py_qa_platform'],
 sql:['sql_edtech_dwh','sql_ecom_clickhouse','sql_fintech_fraud','sql_airflow_dbt','sql_saas_mrr'],
 typescript:['ts_kanban_workspace','ts_saas_lms','ts_micro_crm','ts_design_studio','ts_api_gateway'],
 go:['go_health_mesh','go_grpc_orders','go_api_gateway','go_log_aggregator','go_notify_hub'],
 rust:['rust_search_engine','rust_axum_proxy','rust_cli_analyzer','rust_event_store','rust_telemetry'],
 cpp:['cpp_hft_leaderboard','cpp_opengl_engine','cpp_asio_server','cpp_cmake_bench','cpp_physics_gtest'],
 java:['java_spring_lms','java_kafka_billing','java_hibernate_booking','java_fraud_stream','java_junit_platform'],
};
test('exact canonical 35 project IDs; catalog promises actual cumulative MVP rather than old unsupported architecture',()=>{
  assert.equal(PROJECT_ROUTES.length,35);
  assert.equal(new Set(PROJECT_ROUTES.map(p=>p.projectId)).size,35);
  for(const lang of PROGRAMMING_LANGUAGES){
    const routes=getProjectRoutesForLanguage(lang.id), catalog=PET_PROJECTS_CATALOG[lang.id];
    assert.deepEqual(routes.map(p=>p.projectId).sort(),[...stable[lang.id]].sort(),lang.id);
    assert.deepEqual(catalog.map(p=>p.id),stable[lang.id],lang.id);
    for(const entry of catalog){
      const plan=getProjectRoute(lang.id,entry.id);
      assert.ok(plan,entry.id);
      assert.equal(getProjectRoute(entry.id),plan);
      assert.equal(getProjectRoute(lang.id,'custom_pet_unknown'),null);
      assert.equal(entry.title,plan.title);assert.equal(entry.summary,plan.summary);assert.equal(entry.outcome,plan.outcome);
      assert.deepEqual(entry.features,plan.features);
      assert.equal(entry.route.milestoneCount,plan.milestones.length);
      assert.equal(entry.route.entryPath,plan.entryPath);
      assert.deepEqual(entry.route.extensions,plan.extensions);
      assert.deepEqual(validateProjectRoutePlan(plan),[],entry.id);
    }
  }
});

test('each of 35 routes explicitly maps each real core topic to a milestone or an optional extension',()=>{
  let mappedCount=0, extensionCount=0, stageCount=0;
  for(const lang of PROGRAMMING_LANGUAGES){
    const core=new Set(lang.topics.map(t=>t.id));
    for(const plan of getProjectRoutesForLanguage(lang.id)){
      const mapped=new Set(plan.milestones.flatMap(m=>m.topicIds));
      const extensions=plan.topicExtensions??{};
      stageCount+=plan.milestones.length;mappedCount+=mapped.size;extensionCount+=Object.keys(extensions).length;
      assert.ok(plan.milestones.length>=4,plan.projectId);
      for(const id of mapped)assert.ok(core.has(id),plan.projectId+' unknown mapped '+id);
      for(const [id,detail] of Object.entries(extensions)){assert.ok(core.has(id),plan.projectId+' unknown extension '+id);assert.ok(detail.trim().length>=12,plan.projectId+' extension too vague '+id);}
      for(const t of lang.topics){
        assert.ok(mapped.has(t.id)||Object.hasOwn(extensions,t.id),plan.projectId+' missing topic '+t.id);
        const found=getProjectRouteMilestoneForTopic(plan,t.id);
        if(mapped.has(t.id))assert.ok(found?.milestone.topicIds.includes(t.id));
        else assert.equal(found,null);
        const option=PET_PROJECTS_CATALOG[lang.id].find(p=>p.id===plan.projectId);
        assert.equal(isTopicOptionalForProject(t,option),!mapped.has(t.id),plan.projectId+' optional '+t.id);
      }
    }
  }
  assert.ok(stageCount>=140);
  console.log('Canonical route coverage:',{stageCount,mappedCount,extensionCount});
});

test('every canonical plan materializes only fixture learner snapshots in exact paths, version deterministic, no references',()=>{
  const versions=new Set();
  for(const plan of PROJECT_ROUTES){
    // one independent fixture localStorage per plan; never touch actual project data
    const map=new Map();
    globalThis.window={localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},dispatchEvent:()=>true};
    const scope={learnerScope:'account:fixture',projectId:plan.projectId};
    const version=getProjectRouteVersion(plan);
    assert.match(version,/^r1-[a-f0-9]{16}$/);
    assert.equal(getProjectRouteVersion(structuredClone(plan)),version);versions.add(version);
    const initial=getRouteState(plan,scope);
    assert.equal(initial.reviewedCount,0);assert.equal(initial.completedCount,0);assert.equal(initial.storageError,undefined);
    assert.ok(initial.files.every(f=>f.origin==='support'));
    let state=initial;
    const expected=new Map();
    for(let i=0;i<plan.milestones.length;i++){
      const text='SYNTHETIC LEARNER SNAPSHOT '+plan.projectId+' '+i;
      state=saveRouteMilestone(plan,scope,i,text,'manual',{expectedRevision:state.revision});
      expected.set(plan.milestones[i].path,text);
      assert.equal(state.reviewedCount,i+1);assert.equal(state.completedCount,0);
      assert.equal(getRouteState(plan,scope).storageError,undefined);
    }
    const files=assembleRouteWorkspace(plan,scope);
    const actual=files.filter(f=>f.origin==='user');
    assert.equal(actual.length,expected.size,plan.projectId);
    for(const file of actual)assert.equal(file.code,expected.get(file.path),plan.projectId);
    assert.ok(actual.some(f=>f.path===plan.entryPath)||(plan.supportFiles??[]).some(f=>f.path===plan.entryPath));
    if(plan.mode==='sql-script')assert.deepEqual(actual.map(f=>f.path),plan.milestones.map(m=>m.path));
    assert.equal(state.history.length,plan.milestones.length);
  }
  assert.equal(versions.size,35);
});

test('an explicitly selected base template gets independent custom project identity, honest metadata and versioned history',()=>{
  const base=getProjectRoute('python',stable.python[0]);
  const preset={isCustom:true,id:'custom_pet_python_fixture',langId:'python',title:'Own idea',baseRouteId:base.projectId};
  assert.equal(getCustomProjectRoute({...preset,baseRouteId:undefined}),null);
  assert.equal(getCustomProjectRoute({...preset,baseRouteId:stable.go[0]}),null);
  const own=getCustomProjectRoute(preset), ownScope={learnerScope:'guest',projectId:preset.id};
  assert.equal(own.projectId,preset.id);assert.equal(own.baseTemplateId,base.projectId);
  assert.notEqual(getProjectRouteVersion(own),getProjectRouteVersion(base));
  assert.equal(getProjectRouteVersion(getCustomProjectRoute({...preset,title:'Rename'})),getProjectRouteVersion(own));
  assert.ok(own.summary.includes('не ко всем пожеланиям'));
  const storage=new Map();globalThis.window={localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},dispatchEvent:()=>true};
  saveRouteMilestone(base,{learnerScope:'guest',projectId:base.projectId},0,'base fixture','manual');
  saveRouteMilestone(own,ownScope,0,'custom fixture','manual');
  assert.equal(getRouteState(own,ownScope).activeSnapshots[0].code,'custom fixture');
  assert.equal(getRouteState(base,{learnerScope:'guest',projectId:base.projectId}).activeSnapshots[0].code,'base fixture');
  const changed=getCustomProjectRoute({...preset,baseRouteId:stable.python[1]});
  assert.notEqual(getProjectRouteVersion(changed),getProjectRouteVersion(own));
  const state=getRouteState(changed,ownScope);
  assert.equal(state.reviewedCount,0);assert.equal(state.history[0].code,'custom fixture');
});
