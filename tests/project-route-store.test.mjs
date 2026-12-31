import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getProjectRouteVersion, getRouteState, saveRouteMilestone, getRouteMilestoneStarter, getRouteMilestoneState,
  assembleRouteWorkspace, validateProjectRouteBackup, PROJECT_ROUTE_STORE_PREFIX,
} from '../src/services/projectRouteStore.ts';
import { buildFullBackup, restoreFullBackup, clearAllSpriqStorage } from '../src/services/backup.ts';

const checkpoint = (id,path,extra={})=>({
  id,title:'Stage '+id,topicIds:['topic_'+id],path,prompt:'Implement one verified behavior',
  starter:'starter '+id,reference:'REFERENCE_DO_NOT_EXPORT '+id,
  hints:['Hint'],acceptance:['Check actual behavior'],expectedOutput:'OK',...extra,
});
const fixturePlan=(overrides={})=>({
  projectId:'fixture_route',langId:'python',title:'Fixture MVP',summary:'Cumulative actual files',
  features:['A verified behavior'],outcome:'Runnable actual code',mode:'workspace',
  milestones:[checkpoint('a','main.py'),checkpoint('b','main.py'),checkpoint('c','helpers.py'),checkpoint('d','main.py')],
  entryPath:'main.py',supportFiles:[{path:'README.md',code:'Infrastructure only'}],
  runCommands:['python main.py'],extensions:['Optional UI'],...overrides,
});
const scope=(projectId='fixture_route',learnerScope='guest')=>({projectId,learnerScope});
const storageKey=owner=>PROJECT_ROUTE_STORE_PREFIX+':'+encodeURIComponent(owner);
function memory(initial={}){
  const values=new Map(Object.entries(initial)),events=[];
  let blocked=false;
  globalThis.window={localStorage:{
    get length(){return values.size;},key:i=>Array.from(values.keys())[i]??null,
    getItem:k=>values.get(k)??null,
    setItem:(k,v)=>{if(blocked)throw new DOMException('fixture quota','QuotaExceededError');values.set(k,String(v));},
    removeItem:k=>values.delete(k),
  },dispatchEvent:e=>events.push(e)};
  return {values,events,block:()=>{blocked=true;},unblock:()=>{blocked=false;}};
}
function userFiles(state){return state.files.filter(f=>f.origin==='user');}
function codeAt(state,path){return state.files.find(f=>f.path===path)?.code;}

test('route state starts empty; stage save sequential actual code and same-path cumulative revisions',()=>{
  const mem=memory();const p=fixturePlan(),s=scope();
  let state=getRouteState(p,s);
  assert.equal(state.completedCount,0);assert.equal(state.reviewedCount,0);assert.equal(state.nextIndex,0);
  assert.deepEqual(userFiles(state),[]);assert.deepEqual(state.files,[{path:'README.md',code:'Infrastructure only',origin:'support'}]);
  assert.equal(getRouteMilestoneStarter(p,s,0),'starter a');
  assert.equal(getRouteMilestoneState(p,s,1).blocked,true);
  assert.throws(()=>saveRouteMilestone(p,s,1,'bad order','executed'),/предыдущие/);
  state=saveRouteMilestone(p,s,0,'my a\n','manual',{expectedRevision:0});
  assert.equal(state.reviewedCount,1);assert.equal(state.completedCount,0);
  assert.equal(state.activeSnapshots[0].verification,'manual');assert.equal(state.nextIndex,1);
  assert.equal(getRouteMilestoneStarter(p,s,1),'my a\n');
  assert.equal(assembleRouteWorkspace(p,s,-1).length,1);
  state=saveRouteMilestone(p,s,1,'my b\n','executed',{expectedRevision:1});
  assert.equal(state.reviewedCount,2);assert.equal(state.completedCount,1);
  assert.equal(state.history.length,2);
  assert.equal(codeAt(state,'main.py'),'my b\n');
  assert.equal(assembleRouteWorkspace(p,s,0).find(f=>f.path==='main.py').code,'my a\n');
  state=saveRouteMilestone(p,s,2,'my helper\n','executed',{expectedRevision:2});
  assert.equal(getRouteMilestoneStarter(p,s,3),'my b\n');
  state=saveRouteMilestone(p,s,3,'my final\n','type-checked',{assisted:true,expectedRevision:3});
  assert.equal(state.reviewedCount,4);assert.equal(state.completedCount,3);
  assert.equal(state.nextIndex,4);assert.equal(state.history.length,4);
  assert.equal(codeAt(state,'main.py'),'my final\n');
  assert.equal(codeAt(state,'helpers.py'),'my helper\n');
  assert.equal(userFiles(state).length,2);
  assert.equal(userFiles(state).find(f=>f.path==='main.py').assisted,true);
  assert.deepEqual(state.activeSnapshots[3].prerequisiteRevisions,[1,2,3]);
  assert.ok(state.files.every(f=>!f.code.includes('REFERENCE_DO_NOT_EXPORT')));
  assert.equal(getRouteState(p,s).history[0].code,'my a\n');
  assert.equal(mem.events.length,4);assert.equal(mem.events.at(-1).detail.projectId,p.projectId);
});

test('same-code verification upgrade preserves downstream; real earlier edit invalidates all descendants but retains history',()=>{
  memory();const p=fixturePlan(),s=scope();
  saveRouteMilestone(p,s,0,'a','manual');saveRouteMilestone(p,s,1,'b','executed');
  saveRouteMilestone(p,s,2,'helper','executed');let state=saveRouteMilestone(p,s,3,'final','executed');
  const same=saveRouteMilestone(p,s,3,'final','executed');
  assert.equal(same.revision,state.revision,'identical repeat creates no revision');
  state=saveRouteMilestone(p,s,0,'a','executed',{expectedRevision:4});
  assert.equal(state.revision,5);assert.equal(state.completedCount,4);assert.equal(state.nextIndex,4);
  assert.equal(codeAt(state,'main.py'),'final');assert.equal(state.activeSnapshots[0].revision,5);
  assert.equal(state.activeSnapshots[1].prerequisiteRevisions[0],1,'historical check provenance not rewritten');
  assert.equal(getRouteState(p,s).completedCount,4,'same-code prerequisite chain remains valid after reload');
  state=saveRouteMilestone(p,s,1,'edited b','executed',{expectedRevision:5});
  assert.equal(state.reviewedCount,2);assert.equal(state.completedCount,2);assert.equal(state.nextIndex,2);
  assert.deepEqual(state.staleMilestoneIds,['c','d']);
  assert.equal(state.history.length,6);assert.equal(state.history[3].code,'final');
  assert.equal(codeAt(state,'main.py'),'edited b');assert.equal(codeAt(state,'helpers.py'),undefined);
  assert.equal(getRouteMilestoneStarter(p,s,2),'starter c','stale code not silently materialized');
  assert.equal(getRouteMilestoneState(p,s,2).latestHistorical.code,'helper');
  assert.equal(getRouteMilestoneState(p,s,3).blocked,true);
  assert.throws(()=>saveRouteMilestone(p,s,3,'stale final','executed'),/предыдущие/);
  state=saveRouteMilestone(p,s,2,'new helper','executed');
  state=saveRouteMilestone(p,s,3,'new final','executed');
  assert.equal(state.completedCount,4);assert.deepEqual(state.staleMilestoneIds,[]);
  assert.equal(state.history.length,8);assert.equal(codeAt(state,'main.py'),'new final');
});

test('scope, version and optimistic checks protect alternate projects and accounts; old version history remains',()=>{
  const m=memory({spriq_saved_project_files_v1:'{"fixture":"generic preserved"}'});const p=fixturePlan(),s=scope();
  const a=scope(p.projectId,'account:17'),b=scope(p.projectId,'account:18'),other=fixturePlan({projectId:'other_route'});
  saveRouteMilestone(p,s,0,'guest','executed');
  saveRouteMilestone(p,a,0,'account 17','executed');saveRouteMilestone(other,scope(other.projectId,'account:17'),0,'another project','manual');
  assert.equal(getRouteState(p,b).reviewedCount,0);
  assert.equal(codeAt(getRouteState(p,a),'main.py'),'account 17');
  assert.equal(codeAt(getRouteState(p,s),'main.py'),'guest');
  assert.equal(codeAt(getRouteState(other,scope(other.projectId,'account:17')),'main.py'),'another project');
  assert.throws(()=>getRouteState(p,scope(other.projectId)),/не соответствует/);
  assert.throws(()=>saveRouteMilestone(p,a,0,'overwrite','executed',{expectedRevision:0}),/изменился/);
  assert.equal(codeAt(getRouteState(p,a),'main.py'),'account 17');
  const changed=fixturePlan({milestones:[checkpoint('a','main.py',{expectedOutput:'NEW'}),...p.milestones.slice(1)]});
  assert.notEqual(getProjectRouteVersion(p),getProjectRouteVersion(changed));
  const dynamic=fixturePlan(),originalVersion=getProjectRouteVersion(dynamic);dynamic.milestones[0].expectedOutput='mutated';assert.notEqual(getProjectRouteVersion(dynamic),originalVersion);
  assert.equal(getProjectRouteVersion({...p,title:'Cosmetic rename'}),getProjectRouteVersion(p));
  let state=getRouteState(changed,a);
  assert.equal(state.versionChanged,true);assert.equal(state.reviewedCount,0);assert.equal(state.revision,1);
  assert.equal(state.history[0].code,'account 17');assert.equal(userFiles(state).length,0);
  state=saveRouteMilestone(changed,a,0,'new contract','manual',{expectedRevision:1});
  assert.equal(state.versionChanged,false);assert.equal(state.reviewedCount,1);assert.equal(state.completedCount,0);
  assert.equal(state.history.length,2);assert.equal(state.history[0].code,'account 17');
  assert.equal(m.values.get('spriq_saved_project_files_v1'),'{"fixture":"generic preserved"}');
});

test('SQL materializes ordered actual scripts independent of missing stages, never generates reference or seed answers',()=>{
  memory();const p=fixturePlan({
    projectId:'fixture_sql',langId:'sql',mode:'sql-script',entryPath:'03_report.sql',
    milestones:[checkpoint('schema','01_schema.sql'),checkpoint('seed','02_seed.sql'),checkpoint('report','03_report.sql')],
    supportFiles:[{path:'README.md',code:'Run scripts in order'}],
  }),s=scope(p.projectId);
  saveRouteMilestone(p,s,0,'CREATE TABLE actual(n INTEGER);','executed');
  assert.equal(getRouteMilestoneStarter(p,s,1),'starter seed');
  saveRouteMilestone(p,s,1,'INSERT INTO actual VALUES (7);','executed');
  const state=saveRouteMilestone(p,s,2,'SELECT n FROM actual;','executed');
  assert.deepEqual(state.files.map(f=>f.path),['README.md','01_schema.sql','02_seed.sql','03_report.sql']);
  assert.deepEqual(assembleRouteWorkspace(p,s,1).map(f=>f.path),['README.md','01_schema.sql','02_seed.sql']);
  assert.equal(state.completedCount,3);assert.equal(state.reviewedCount,3);
});

test('storage quota/corrupt chains are surfaced and never overwrite data; backup strictly scoped and validated',()=>{
  const m=memory();const p=fixturePlan(),s=scope(),a=scope(p.projectId,'account:17'),b=scope(p.projectId,'account:18');
  saveRouteMilestone(p,s,0,'guest','executed');saveRouteMilestone(p,a,0,'private 17','executed');
  saveRouteMilestone(p,b,0,'private 18','manual');
  const guest=storageKey('guest'), k17=storageKey('account:17'), k18=storageKey('account:18');
  const old=m.values.get(k17);
  m.block();assert.throws(()=>saveRouteMilestone(p,a,1,'new','executed'),/не сохранены/);
  assert.equal(m.values.get(k17),old);m.unblock();
  assert.ok(Object.hasOwn(buildFullBackup().entries,guest));
  assert.ok(!Object.hasOwn(buildFullBackup().entries,k17));
  const exported=buildFullBackup(17);
  assert.ok(Object.hasOwn(exported.entries,k17));assert.ok(!Object.hasOwn(exported.entries,k18));assert.ok(!Object.hasOwn(exported.entries,guest));
  const invalid=JSON.parse(old);Object.values(invalid)[0].activeRevisions=[99];
  assert.equal(validateProjectRouteBackup(invalid),false);
  assert.throws(()=>restoreFullBackup(JSON.stringify({...exported,entries:{[k17]:JSON.stringify(invalid)}}),17),/Некорректная структура/);
  assert.equal(m.values.get(k17),old);
  m.values.set(k17,JSON.stringify(invalid));
  assert.ok(getRouteState(p,a).storageError);
  assert.throws(()=>assembleRouteWorkspace(p,a),/повреждено/);
  assert.throws(()=>saveRouteMilestone(p,a,0,'overwrite','executed'),/повреждено/);
  const count=restoreFullBackup(JSON.stringify(exported),17);
  assert.equal(count,1);assert.equal(codeAt(getRouteState(p,a),'main.py'),'private 17');
  assert.equal(clearAllSpriqStorage(17),1);
  assert.ok(!m.values.has(k17));assert.ok(m.values.has(guest));assert.ok(m.values.has(k18));
});
