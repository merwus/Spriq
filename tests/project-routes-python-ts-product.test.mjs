// Real CLI execution using altered data fixtures for each shipped project.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import ts from 'typescript-browser';
import {PYTHON_PROJECT_ROUTES as PY} from '../src/data/projectRoutes/python.ts';
import {TYPESCRIPT_PROJECT_ROUTES as TS} from '../src/data/projectRoutes/typescript.ts';
const bundled=path.resolve('backend','.speech-venv','Scripts','python.exe');
const python=process.env.SPRIQ_PYTHON||(fs.existsSync(bundled)?bundled:'python');
const pythonAvailable=spawnSync(python,['--version'],{windowsHide:true,encoding:'utf8'}).status===0;
const pythonCases={
 py_dag_orchestrator:{valid:{'tasks.txt':'first|2|\ncustom|7|first\n'},invalid:{'tasks.txt':'a|1|b\nb|1|a\n'},marker:'<td>custom</td><td>2</td><td>9</td>'},
 py_fastapi_market:{valid:{'catalog.txt':'x|Custom|105|2\n','order.txt':'x|2\n'},invalid:{'order.txt':'x|99\n'},marker:'1.89'},
 py_quant_analytics:{valid:{'prices.csv':'date,symbol,close_cents\n2025-01-01,Z,100\n2025-01-02,Z,120\n2025-01-03,Z,132\n'},invalid:{'prices.csv':'date,symbol,close_cents\n2025-02-31,Z,100\n'},marker:'<td>Z</td><td>10.00%</td>'},
 py_celery_hub:{valid:{'events.txt':'custom|email|3|retry\nbad|push|1|fail\n'},invalid:{'events.txt':'x|email|4|ok\n'},marker:'<td>custom</td><td>ok</td><td>2</td><td>2</td>'},
 py_qa_platform:{valid:{'contracts.txt':'custom|GET|/ok|200|n\n','responses.jsonl':'{"id":"custom","status":200,"body":{"n":0},"ms":3}\n'},invalid:{'contracts.txt':'bad|GET|/x|600|n\n'},marker:'Passed: 1 | Failed: 0'},
};
const tsCases={
 ts_kanban_workspace:{data:{tasks:[{id:'fresh',title:'Custom review',status:'doing',estimate:7}]},marker:'doing — 1 задач, 7 баллов'},
 ts_saas_lms:{data:{lessons:[{id:'fresh',course:'SQL',title:'Joins',pass:80}],commands:[{type:'submit',role:'student',id:'fresh',score:85}]},marker:'SQL — 1/1'},
 ts_micro_crm:{data:{deals:[{id:'fresh',contact:'Custom',stage:'qualified',amount:15000,probability:20}]},marker:'Взвешенная сумма: 30.00'},
 ts_design_studio:{data:{tokens:[{id:'custom',role:'text',hex:'#bbbbbb'},{id:'canvas',role:'background',hex:'#ffffff'}]},marker:'FAIL'},
 ts_api_gateway:{data:{routes:[{prefix:'/x',method:'GET',service:'custom'}],quota:3,commands:[{type:'request',value:{id:'r',tenant:'t1',path:'/x',method:'GET',cost:2}}]},marker:'t1 · 2/3'},
};
function withTemp(fn){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'spriq-route-product-'));
 try{fn(root);}finally{const actual=fs.realpathSync(root),parent=fs.realpathSync(os.tmpdir());if(path.dirname(actual)===parent&&path.basename(actual).startsWith('spriq-route-product-'))fs.rmSync(actual,{recursive:true,force:true});}
}
function save(root,name,value){const p=path.join(root,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,value,'utf8');}
for(const plan of PY)test(plan.projectId+' CLI uses edited files, rejects invalid input',{skip:!pythonAvailable},()=>withTemp(root=>{
 const c=pythonCases[plan.projectId];
 for(const f of plan.supportFiles??[])save(root,f.path,f.code);
 for(const m of plan.milestones)save(root,m.path,m.reference);
 for(const [name,value] of Object.entries(c.valid))save(root,name,value);
 const r=spawnSync(python,['-B','main.py'],{cwd:root,windowsHide:true,encoding:'utf8',timeout:15000});
 assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/^<!doctype html>/);
 assert.ok(fs.readFileSync(path.join(root,'report.html'),'utf8').includes(c.marker),c.marker);
 for(const [name,value] of Object.entries(c.invalid))save(root,name,value);
 const bad=spawnSync(python,['-B','main.py'],{cwd:root,windowsHide:true,encoding:'utf8',timeout:15000});
 assert.notEqual(bad.status,0);
}));
for(const plan of TS)test(plan.projectId+' CLI renders changed JSON and rejects invalid input',()=>withTemp(root=>{
 const c=tsCases[plan.projectId];
 for(const m of plan.milestones){
  const out=ts.transpileModule(m.reference,{fileName:m.path,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  save(root,'dist/'+m.path.replace(/^src\//,'').replace(/\.ts$/,'.js'),out);
 }
 save(root,'data.json',JSON.stringify(c.data));
 save(root,'run.cjs','const fs=require("node:fs");console.log(require("./dist/main.js").renderFromJson(fs.readFileSync(process.argv[2],"utf8")));');
 const r=spawnSync(process.execPath,['run.cjs','data.json'],{cwd:root,encoding:'utf8',windowsHide:true,timeout:10000});
 assert.equal(r.status,0,r.stderr);assert.ok(r.stdout.includes(c.marker),c.marker);assert.match(r.stdout,/^<!doctype html>/);
 save(root,'data.json','{"malformed":true}');
 const bad=spawnSync(process.execPath,['run.cjs','data.json'],{cwd:root,encoding:'utf8',windowsHide:true,timeout:10000});
 assert.notEqual(bad.status,0);
}));
