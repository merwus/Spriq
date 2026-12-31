import {getRouteState,saveRouteMilestone,getRouteMilestoneStarter,assembleRouteWorkspace} from '../src/services/projectRouteStore.ts';
import {buildFullBackup,restoreFullBackup,clearAllSpriqStorage} from '../src/services/backup.ts';
import {buildZipBlob} from '../src/services/projectZipExport.ts';

const stage=(id,path)=>({id,title:'Stage '+id,topicIds:['topic_'+id],path,prompt:'Implement',starter:'STARTER '+id,reference:'REFERENCE_DO_NOT_EXPORT '+id,hints:['Hint'],acceptance:['Check'],expectedOutput:'OK'});
const plan={projectId:'route_fixture',langId:'python',mode:'workspace',title:'Fixture project',summary:'Test actual persistence',features:['Stage revisions'],outcome:'Actual files',milestones:[stage('one','main.py'),stage('two','main.py'),stage('three','helpers.py')],entryPath:'main.py',supportFiles:[{path:'README.md',code:'Infrastructure'}],runCommands:['python main.py'],extensions:['Optional UI']};
const scope={learnerScope:'account:17',projectId:plan.projectId};
const guest={learnerScope:'guest',projectId:plan.projectId};
const other={learnerScope:'account:18',projectId:plan.projectId};
const checks=[];
const assert=(condition,message)=>{if(!condition)throw Error(message);};
try{
  if(!sessionStorage.getItem('stage_fixture_written')){
    const init=getRouteState(plan,scope);assert(init.reviewedCount===0&&init.files.every(f=>f.origin==='support'),'new route has fake files');
    saveRouteMilestone(plan,scope,0,'print("первый")\n','manual',{expectedRevision:0});
    saveRouteMilestone(plan,scope,1,'print("второй")\n','executed',{expectedRevision:1});
    saveRouteMilestone(plan,scope,2,'HELPER = 42\n','executed',{expectedRevision:2});
    saveRouteMilestone(plan,guest,0,'guest data','manual');
    sessionStorage.setItem('stage_fixture_written','1');
    document.location.reload();
  }else{
    let state=getRouteState(plan,scope);
    assert(state.revision===3&&state.reviewedCount===3&&state.completedCount===2,'reload lost real snapshots');
    assert(state.history[0].code==='print("первый")\n'&&state.files.find(f=>f.path==='main.py').code==='print("второй")\n','reload changed source bytes');
    assert(getRouteState(plan,guest).activeSnapshots[0].code==='guest data'&&getRouteState(plan,other).reviewedCount===0,'scope leakage');
    checks.push('real browser reload persists cumulative source bytes, history, manual/auto counts and isolated scopes');
    let rejected=false;try{saveRouteMilestone(plan,scope,0,'old check','executed',{expectedRevision:1});}catch{rejected=true;}assert(rejected,'stale CAS accepted');
    state=saveRouteMilestone(plan,scope,0,'print("первый")\n','executed',{expectedRevision:3});
    assert(state.completedCount===3&&state.reviewedCount===3,'same-code upgrade broke dependency');
    state=saveRouteMilestone(plan,scope,1,'print("новая версия")\n','executed',{expectedRevision:4});
    assert(state.reviewedCount===2&&state.staleMilestoneIds.includes('three')&&state.history.some(s=>s.code==='HELPER = 42\n'),'dependent snapshot not retained stale');
    assert(!state.files.find(f=>f.path==='helpers.py')&&getRouteMilestoneStarter(plan,scope,2)==='STARTER three','stale code materialized');
    checks.push('actual revision CAS, same-code verification upgrade, and earlier code change invalidate dependent source only');
    const actual=assembleRouteWorkspace(plan,scope);
    const zip=buildZipBlob(actual.map(f=>({path:'fixture_route/'+f.path,content:f.code})));
    const binary=await zip.text();assert(binary.includes('новая версия')&&!binary.includes('REFERENCE_DO_NOT_EXPORT')&&!binary.includes('HELPER = 42'),'ZIP mixed reference or stale source');
    const backup=buildFullBackup(17);
    assert(Object.keys(backup.entries).length===1&&!Object.values(backup.entries).join('').includes('guest data'),'backup included guest');
    assert(clearAllSpriqStorage(17)===1&&getRouteState(plan,scope).reviewedCount===0,'scoped reset failed');
    restoreFullBackup(JSON.stringify(backup),17);
    assert(getRouteState(plan,scope).revision===5&&getRouteState(plan,guest).reviewedCount===1,'scoped restore failed');
    checks.push('browser ZIP actual active bytes only, scoped backup restore and reset preserve other profile');
    await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true,checks})});
  }
}catch(error){await fetch('/__result',{method:'POST',body:JSON.stringify({ok:false,checks,error:String(error)})});}
