// Real SQLite WASM tests for all five same-ID authored SQL pet-project routes.
// No production data. Each run starts a new independent database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import initSqlJs from 'sql.js';
registerHooks({resolve(specifier,ctx,next){try{return next(specifier,ctx)}catch(error){if(error.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',ctx);throw error;}}});
const {SQL_PROJECT_ROUTES}=await import('../src/data/projectRoutes/sql.ts');
const {PROGRAMMING_LANGUAGES}=await import('../src/data/programmingCurriculum.ts');
const SQL=await initSqlJs();
const ids=PROGRAMMING_LANGUAGES.find(l=>l.id==='sql').topics.map(t=>t.id).sort();
const expectedReports={
 sql_edtech_dwh:[
  ['2026-01','2026-01',2,2,100],['2026-01','2026-02',2,1,50],['2026-01','2026-03',2,0,0],
  ['2026-02','2026-02',2,2,100],['2026-02','2026-03',2,0,0]],
 sql_ecom_clickhouse:[
  ['search','A',2,2,2,1,50,2800,1400],['search','B',2,2,2,2,100,3600,1800],
  ['social','A',1,1,0,0,0,0,0],['social','B',1,1,1,1,100,3200,3200]],
 sql_fintech_fraud:[[3,1,5,14000,1,1,1,4],[11,4,57,11000,1,0,0,2]],
 sql_airflow_dbt:[[1,'2026-04-01',3,2,1,0,66.7,'review',2],[2,'2026-04-02',3,2,0,1,66.7,'review',3],[3,'2026-04-04',4,4,0,0,100,'ok',4]],
 sql_saas_mrr:[
  ['2026-01',0,4000,0,0,0,0,4000,1,3,1333.3,null],
  ['2026-02',4000,1000,0,1000,-1000,-1000,4000,1,3,1333.3,33.3],
  ['2026-03',4000,1000,1000,1000,0,-1000,6000,1,4,1500,33.3]],
};
function exec(sql){
  const db=new SQL.Database();
  try{
    // Match the existing runner's unrelated generic exercise seed presence.
    db.run('CREATE TABLE attempts(id INTEGER PRIMARY KEY,user_id INTEGER,module TEXT,score INTEGER);');
    let last=null,budget=0;
    for(const stmt of db.iterateStatements(sql)){
      const columns=stmt.getColumnNames(),values=[],typed=[];
      budget+=columns.reduce((s,n)=>s+n.length*2+6,0);
      while(stmt.step()){
        if(!columns.length)continue;
        const row=stmt.get(null,{useBigInt:true});
        values.push(row.map(v=>typeof v==='bigint'?Number(v):v));
        typed.push(row.map(v=>typeof v==='bigint'?['integer',v.toString()]:v===null?['null']:typeof v==='number'?['real',String(v)]:['text',v]));
        budget+=row.reduce((s,v)=>s+String(v).length+3,0);
      }
      if(columns.length)last={columns,values,typed};
    }
    return {last,budget};
  }finally{db.close();}
}
function same(actual,expected){try{
 const a=exec(actual).last,b=exec(expected).last;
 return !!a&&!!b&&a.columns.length===b.columns.length&&JSON.stringify(a.typed)===JSON.stringify(b.typed);
}catch{return false;}}
const prefix=(plan,n)=>plan.milestones.slice(0,n).map(m=>m.reference).join('\n;\n');
test('all five original SQL pet project IDs and complete unique topic coverage',()=>{
 assert.deepEqual(SQL_PROJECT_ROUTES.map(p=>p.projectId),Object.keys(expectedReports));
 for(const p of SQL_PROJECT_ROUTES){
   assert.equal(p.langId,'sql');assert.equal(p.mode,'sql-script');assert.equal(p.milestones.length,8);
   assert.deepEqual(p.milestones.flatMap(m=>m.topicIds).concat(Object.keys(p.topicExtensions??{})).sort(),ids,p.projectId);
   assert.equal(new Set(p.milestones.map(m=>m.id)).size,8);
   assert.equal(new Set(p.milestones.map(m=>m.path)).size,8);
   assert.equal(p.entryPath,p.milestones.at(-1).path);
   assert.ok(p.topicExtensions?.sql_isolation?.includes('SQLite'));
   for(const m of p.milestones){
     assert.equal(m.hints.length,3);assert.ok(m.prompt.length>60);assert.ok(m.acceptance.length>=3);
     assert.ok(m.starter.trim().startsWith('--'));assert.ok(!m.starter.includes(m.reference));
     assert.ok(m.sqlCheck?.startsWith('SELECT'));assert.ok(m.sqlExpected?.includes(m.reference));
   }
 }
});
for(const p of SQL_PROJECT_ROUTES){
 test(p.projectId+': every cumulative reference and state proof works in SQLite',()=>{
   for(const [i,m] of p.milestones.entries()){
     const source=prefix(p,i+1)+'\n;\n'+m.sqlCheck,actual=exec(source),trusted=exec(m.sqlExpected);
     assert.ok(actual.last?.columns.length&&actual.last?.values.length,m.id);
     assert.deepEqual(actual.last.typed,trusted.last.typed,m.id);
     assert.ok(actual.budget<16000,m.id+' output budget '+actual.budget);
     assert.ok(trusted.budget<16000,m.id+' reference output budget '+trusted.budget);
     assert.equal(same(prefix(p,i)+'\n;\n'+m.starter+'\n;\n'+m.sqlCheck,m.sqlExpected),false,m.id+' missing current stage');
     if(i>0)assert.equal(same(prefix(p,i+1).replace(p.milestones[0].reference,'-- omitted schema')+'\n;\n'+m.sqlCheck,m.sqlExpected),false,m.id+' missing previous stage');
   }
 });
 test(p.projectId+': a fake successful SELECT cannot replace a real correction',()=>{
   const correction=p.milestones[2];
   assert.equal(same(prefix(p,2)+'\nSELECT 1;\n'+correction.sqlCheck,correction.sqlExpected),false);
   const report=p.milestones.at(-1);
   assert.equal(same(prefix(p,7)+'\nSELECT 1;\n'+report.sqlCheck,report.sqlExpected),false);
 });
 test(p.projectId+': complete project produces independent known real report',()=>{
   const {last,budget}=exec(prefix(p,8));assert.ok(budget<16000);
   assert.deepEqual(last.values,expectedReports[p.projectId]);
 });
}

test('SaaS completeness keeps genuine missing snapshots separate from churn',()=>{
 const p=SQL_PROJECT_ROUTES.find(p=>p.projectId==='sql_saas_mrr');
 assert.deepEqual(exec(prefix(p,8)+'\nSELECT * FROM sa_missing ORDER BY customer_id,month;').last.values,[[6,'2026-02'],[6,'2026-03']]);
 assert.deepEqual(exec(prefix(p,8)+'\nSELECT * FROM sa_month_quality ORDER BY month;').last.values,[['2026-01',3,0],['2026-02',4,1],['2026-03',5,1],['2026-04',0,0]]);
});

// Reports must depend on the actual prior data, never on a pre-rendered result.
test('changing valid upstream data changes every downstream final report',()=>{
 const patches={
  sql_edtech_dwh:[["(3,1,11,'2026-02-05','complete',85)","(3,1,11,'2026-02-05','start',NULL)"],["(9,1,10,'2026-02-10','complete',95)","(9,1,10,'2026-02-10','start',NULL)"]],
  sql_ecom_clickhouse:[["(10,4,'2026-03-02','order',3200)","(10,4,'2026-03-02','order',3300)"]],
  sql_fintech_fraud:[["(3,1,5,14000,'US','approved')","(3,1,5,8000,'US','approved')"]],
  sql_airflow_dbt:[["(3,1,'C3','2026-04-01','Chris',NULL,'basic')","(3,1,'C3','2026-04-01','Chris','chris@example.test','basic')"]],
  sql_saas_mrr:[["(2,2,'2026-01',2,'active',2000)","(2,2,'2026-01',2,'active',2100)"]],
 };
 for(const p of SQL_PROJECT_ROUTES){
  let script=prefix(p,8);
  for(const [from,to] of patches[p.projectId]){assert.ok(script.includes(from));script=script.replace(from,to);}
  assert.notDeepEqual(exec(script).last.values,expectedReports[p.projectId],p.projectId+' final report must consume actual inputs');
 }
});
