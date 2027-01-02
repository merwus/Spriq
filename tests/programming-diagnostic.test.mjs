import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s)){try{return n(s+'.ts',c)}catch{return n(s+'/index.ts',c)}}throw e}}});
const {PROG_DIAGNOSTICS,DIAGNOSTIC_SOURCES}=await import('../src/data/programmingDiagnostics.ts');
const {DIAGNOSTIC_VERSION,DIAGNOSTIC_QUESTION_IDS,DIAGNOSTIC_GOAL_IDS}=await import('../src/data/programmingDiagnosticIdentity.ts');
const {DIAGNOSTIC_GOALS,diagnosticReport}=await import('../src/data/programmingDiagnosticPlan.ts');
const {PROGRAMMING_LANGUAGES}=await import('../src/data/programmingCurriculum.ts');
const {getProjectRoute}=await import('../src/data/projectRoutes/index.ts');
const store=await import('../src/services/programmingDiagnosticStore.ts');
const {scopeForKey}=await import('../src/services/privateStudyKey.ts');
const {buildFullBackup,restoreFullBackup,clearAllSpriqStorage}=await import('../src/services/backup.ts');

// Separately derived answer sheet, in question order: calculations, language
// semantics and control flow. Does not read the generated correctIndex.
const solved={
  python:['24 ₽','3 2','medium','12','739','[2, 5, 8]','4 1','[4, 7]','assert average([]) == 0','bad, затем done','При следующем next(g)','Использовать with open(...) as f: и обработку внутри блока'],
  sql:['9','1','5','1, 3','2','14','(A,1), (B,2)','A','NULL','none','2','0'],
  typescript:['Ошибка типов: string нельзя присвоить number','0','durations.push(25)','point = ["east", 7]','0','scale(4)','Проверить структуру и тип каждого нужного поля перед чтением','{ age: 20 }','offline','id и email','9','A C B'],
  go:['4','4','8','6','9','0 false','2 4','5','Проверить err != nil до использования value','1','0 false','Чтение Done завершается; работа должна сама учитывать отмену'],
  rust:['let mut n = 3;','2','12','6','4','Ошибка компиляции: s перемещена','Да, выведет 5','7','None','read вернёт исходную ошибку вместо вычисления n+1','6','2'],
  cpp:['2','12','2','7','2 5','0 1','5','8','q владеет числом 6, p пуст','15','Время жизни local закончилось, разыменование недопустимо','7'],
  java:['2','blue','12','a.length - 1','UnsupportedOperationException','0','2','5','2','guest','bad, затем done','false, затем true']
};

for(const language of PROGRAMMING_LANGUAGES){
  const lang=language.id, questions=PROG_DIAGNOSTICS[lang], ids=new Set(language.topics.map(t=>t.id));
  test(lang+': 12 original distinct questions, manually solved key, exact topic/goal/plan',()=>{
    assert.equal(questions.length,12);assert.equal(new Set(questions.map(q=>q.id)).size,12);
    assert.deepEqual(questions.map(q=>q.id),DIAGNOSTIC_QUESTION_IDS[lang]);
    assert.deepEqual(DIAGNOSTIC_GOALS[lang].map(g=>g.id),DIAGNOSTIC_GOAL_IDS[lang]);
    assert.equal(new Set(questions.map(q=>q.prompt+' '+q.code)).size,12);
    assert.equal(questions.filter(q=>q.code).length>=9,true);
    const counts=new Map();
    questions.forEach((q,i)=>{
      assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);
      assert.ok(ids.has(q.topicId),q.topicId+' exact course link');
      assert.ok(q.explanation.length>=35);
      assert.equal(q.options[q.correctIndex],solved[lang][i],q.id+' independent key');
      counts.set(q.correctIndex,(counts.get(q.correctIndex)??0)+1);
    });
    assert.deepEqual([...counts.values()],[3,3,3,3]);
    const exact=Object.fromEntries(questions.map((q,i)=>[q.id,q.options.indexOf(solved[lang][i])]));
    const all=diagnosticReport(lang,exact,'explore');
    assert.equal(all.score,12);assert.equal(all.area.length,3);assert.ok(all.area.every(g=>g.correct===4&&g.total===4));
    assert.equal(all.recs.length,3);assert.ok(all.recs.every(r=>!r.missed&&ids.has(r.topicId)));
    const wrong={...exact,[questions[0].id]:-1,[questions[4].id]:(questions[4].correctIndex+1)%4,[questions[8].id]:(questions[8].correctIndex+1)%4};
    const report=diagnosticReport(lang,wrong,'explore');
    assert.equal(report.score,9);assert.deepEqual(report.recs.map(r=>r.topicId),[questions[0].topicId,questions[4].topicId,questions[8].topicId]);
    assert.ok(report.recs.every(r=>r.missed&&ids.has(r.topicId)));
    assert.ok(report.recs[0].reason.includes('пока не знаете'));
    for(const g of DIAGNOSTIC_GOALS[lang]){
      const project=diagnosticReport(lang,exact,g.id).project;
      assert.equal(project.id,g.projectId);assert.equal(project.title,getProjectRoute(lang,g.projectId).title);
      assert.ok(project.stageCount>=5);assert.ok(project.reason.length>20);
    }
    assert.ok(DIAGNOSTIC_SOURCES[lang].every(src=>src.url.startsWith('https://')));
  });
}
class MemoryStorage{
  items=new Map();
  get length(){return this.items.size;}
  key(i){return [...this.items.keys()][i]??null;}
  setItem(k,v){this.items.set(k,String(v));}
  getItem(k){return this.items.get(k)??null;}
  removeItem(k){this.items.delete(k);}
}
function start(storage,scope,lang='python'){
  const snapshot=store.readDiagnostic(storage,scope,lang);
  const attempt={...snapshot.attempt,started:true,answers:{[PROG_DIAGNOSTICS[lang][0].id]:-1},current:1};
  return store.writeDiagnostic(storage,scope,lang,snapshot,attempt);
}
test('versioned per-language per-learner record resumes exact choice, conflict safe reset',()=>{
  const storage=new MemoryStorage();
  const first=start(storage,'account:7');
  assert.deepEqual(store.readDiagnostic(storage,'account:7','python').attempt,first.attempt);
  for(const [scope,lang] of [['account:70','python'],['guest','python'],['account:7','java']]){
    assert.deepEqual(store.readDiagnostic(storage,scope,lang).attempt,store.newDiagnosticAttempt());
  }
  const key=store.diagnosticKey('account:7','python');
  assert.deepEqual(store.diagnosticKeyParts(key),{scope:'account:7',lang:'python',version:DIAGNOSTIC_VERSION});
  assert.equal(scopeForKey(key),null,'device-only diagnostic is not uploaded');
  const next=store.writeDiagnostic(storage,'account:7','python',first,{...first.attempt,goal:'automation'});
  assert.throws(()=>store.writeDiagnostic(storage,'account:7','python',first,{...first.attempt,goal:'data'}),/другой вкладке/);
  assert.deepEqual(store.readDiagnostic(storage,'account:7','python').attempt,next.attempt);
  start(storage,'guest');
  start(storage,'account:7','java');
  assert.deepEqual(store.resetDiagnostic(storage,'account:7','python').attempt,store.newDiagnosticAttempt());
  assert.equal(store.readDiagnostic(storage,'guest','python').attempt.current,1);
  assert.equal(store.readDiagnostic(storage,'account:7','java').attempt.current,1);
});
test('tampered, incomplete and foreign version data never appears as a score or overwrites prior bytes',()=>{
  const storage=new MemoryStorage(),scope='account:7',lang='python',key=store.diagnosticKey(scope,lang);
  const a=store.newDiagnosticAttempt();
  for(const value of [
    {...a,finished:true}, {...a,started:true,finished:true,answers:{py_vars:0}},
    {...a,started:true,answers:{java_vars:0}}, {...a,started:true,answers:{py_vars:5}},
    {...a,started:true,current:5,answers:{py_vars:0}}, {...a,version:'old'},
    {...a,goal:'invented'}, {...a,extra:'untrusted'},
  ])assert.equal(store.parseDiagnosticAttempt(lang,JSON.stringify(value)),null);
  storage.setItem(key,'corrupt original');
  assert.throws(()=>store.readDiagnostic(storage,scope,lang),/Исходная запись/);
  assert.throws(()=>store.writeDiagnostic(storage,scope,lang,{attempt:a,raw:null},a));
  assert.equal(storage.getItem(key),'corrupt original');
});
test('backup, restore, reset never export/include another account, guest or malformed diagnostic key',t=>{
  const storage=new MemoryStorage();const original=globalThis.window;
  globalThis.window={localStorage:storage};t.after(()=>original?globalThis.window=original:delete globalThis.window);
  const own=start(storage,'account:7'),other=start(storage,'account:70'),guest=start(storage,'guest');
  const ownKey=store.diagnosticKey('account:7','python'),otherKey=store.diagnosticKey('account:70','python'),guestKey=store.diagnosticKey('guest','python');
  const malformed=store.CODE_DIAGNOSTIC_PREFIX+'not-json';storage.setItem(malformed,'not a valid key');
  assert.deepEqual(Object.keys(buildFullBackup(7).entries),[ownKey]);
  assert.deepEqual(Object.keys(buildFullBackup().entries),[guestKey]);
  const payload=entries=>JSON.stringify({app:'Spriq',version:2,entries});
  assert.equal(restoreFullBackup(payload({[ownKey]:own.raw,[otherKey]:other.raw,[guestKey]:guest.raw}),7),1);
  assert.throws(()=>restoreFullBackup(payload({[ownKey]:'bad'}),7));assert.equal(storage.getItem(ownKey),own.raw);
  assert.equal(clearAllSpriqStorage(7),1);assert.equal(storage.getItem(otherKey),other.raw);assert.equal(storage.getItem(guestKey),guest.raw);
});

test('all twelve SQL situations independently confirmed in the same SQLite WASM library as learning',async()=>{
  const {default:initSqlJs}=await import('sql.js');
  const SQL=await initSqlJs(),db=new SQL.Database();
  try{
    const questions=PROG_DIAGNOSTICS.sql;
    const run=i=>db.exec(questions[i].code)[0].values;
    assert.deepEqual(run(0),[[9]]);
    assert.deepEqual(run(1),[[1]]);
    assert.deepEqual(run(2),[[5]]);
    assert.deepEqual(run(3),[[1],[3]]);
    assert.equal(run(4).length,2);
    assert.deepEqual(run(5),[[14]]);
    assert.deepEqual(run(6),[['A',1],['B',2]]);
    assert.deepEqual(run(7),[['A']]);
    assert.deepEqual(run(8),[[1,40],[2,null]]);
    assert.deepEqual(run(9),[['none']]);
    assert.deepEqual(db.exec("WITH t(score) AS (VALUES(90),(90),(70)) SELECT score,DENSE_RANK() OVER(ORDER BY score DESC) FROM t ORDER BY score DESC;")[0].values,[[90,1],[90,1],[70,2]]);
    db.run('CREATE TABLE orders(id INTEGER);');assert.deepEqual(run(11),[[0]]);
  }finally{db.close();}
});
test('TypeScript reading: actual compiler and bounded synthetic runtime agree with the diagnostic',async()=>{
  const {default:ts}=await import('typescript-browser');
  const vm=await import('node:vm');
  const questions=PROG_DIAGNOSTICS.typescript;
  const compile=(source)=>{
    const filename='/spriq-diagnostic-fixture.ts';
    const options={noEmit:true,strict:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,skipLibCheck:true};
    const host=ts.createCompilerHost(options);
    const get=host.getSourceFile.bind(host);
    host.getSourceFile=(name,...args)=>name===filename?ts.createSourceFile(name,'export {};\n'+source,options.target,true):get(name,...args);
    return ts.getPreEmitDiagnostics(ts.createProgram([filename],options,host)).filter(d=>d.file?.fileName===filename).map(d=>d.code);
  };
  assert.ok(compile(questions[0].code).includes(2322));
  assert.ok(compile(questions[2].code).includes(2345));
  assert.deepEqual(compile(questions[2].code.replace('push("25")','push(25)')),[]);
  assert.deepEqual(compile(questions[3].code+'\npoint=["east",7];'),[]);
  assert.ok(compile(questions[3].code+'\npoint=[7,"east"];').length>=1);
  assert.ok(compile('const input="{}";\n'+questions[6].code+'\nraw.name;').length>=1);
  assert.deepEqual(compile(questions[7].code+'\nconst x:Draft={age:20};'),[]);
  assert.ok(compile(questions[7].code+'\nconst x:Draft={age:"20"};').length>=1);
  assert.deepEqual(compile(questions[9].code+'\nconst x:PublicInfo={id:1,email:"x"};'),[]);
  assert.ok(compile(questions[9].code+'\nconst x:PublicInfo={id:1,email:"x",token:"t"};').length>=1);
  async function run(source){
    const text=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText,logs=[];
    // Only the explicit authored snippets and fixed synthetic inputs below;
    // not learner code or imported external files.
    vm.runInNewContext(text,{console:{log:(...xs)=>logs.push(xs.join(' '))}},{timeout:100});
    await new Promise(resolve=>setImmediate(resolve));
    return logs;
  }
  assert.deepEqual(await run(questions[1].code+'\nconsole.log(total);'),['0']);
  assert.deepEqual(await run(questions[4].code),['0']);
  assert.deepEqual(await run(questions[5].code+'\nconsole.log(scale(4));'),['12']);
  assert.deepEqual(await run(questions[8].code),['offline']);
  assert.deepEqual(await run(questions[10].code+'\ngetValue().then(console.log);'),['9']);
  assert.deepEqual(await run(questions[11].code),['A','C','B']);
});
