import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier, ctx, next) {
  try { return next(specifier, ctx); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', ctx);
    throw error;
  }
}});
const { PROGRAMMING_LANGUAGES } = await import('../src/data/programmingCurriculum.ts');
const { LANG_ADDONS } = await import('../src/data/langAddonsCatalog.ts');
const { PET_PROJECTS_CATALOG, getSavedPetProjectId, saveSelectedPetProjectId, getActivePetProject, getLegacyOrphanPetProject } = await import('../src/data/petProjectsCatalog.ts');
const { createNewCustomPresetDraft, getCustomPresetsForLang, saveCustomPreset, deleteCustomPreset, getArchivedCustomPresetsForLang, restoreCustomPreset, getGoalCompletion, validateCustomPreset, buildGoalPracticePrompt, buildGoalCodeSnippet } = await import('../src/services/customPetProjectsStore.ts');
const { sendPetProjectChatTurn, refreshCustomPreset } = await import('../src/services/petProjectChat.ts');
const { saveProjectFile, getProjectFile, getLanguageFiles, getPreviousWorkingFile, assembleProjectFiles, getTopicFilename, getWorkspaceFiles, saveWorkspaceFile, removeWorkspaceFile } = await import('../src/services/projectFilesStore.ts');
const { getProjectRootSlug, buildProjectTree, resolveProjectTopicPaths } = await import('../src/data/petProjectTrees.ts');
const { buildZipBlob } = await import('../src/services/projectZipExport.ts');
const { reserveProjectPath } = await import('../src/services/projectPaths.ts');
const { validateProjectBackupValue } = await import('../src/services/projectBackupValidation.ts');

const python = PROGRAMMING_LANGUAGES.find(l=>l.id==='python');
const topic = python.topics[0], later = python.topics[2], fixture = (code='print("legacy")') => ({
  langId:'python', topicId:topic.id, filename:'old/app/config.py', code, updatedAt:'2026-01-01T00:00:00Z', lineCount:1,charCount:code.length,
});
const scope = (projectId, learnerScope='guest')=>({projectId,learnerScope});
const first = PET_PROJECTS_CATALOG.python[0].id, second = PET_PROJECTS_CATALOG.python[1].id;
const key = (prefix, owner='guest')=>prefix+':'+encodeURIComponent(owner);
function memory(initial={}) {
  const values = new Map(Object.entries(initial)), eventLog=[];
  let blocked=false;
  globalThis.window = {
    localStorage: { getItem:k=>values.get(k)??null, setItem:(k,v)=>{if(blocked)throw new DOMException('quota','QuotaExceededError');values.set(k,String(v));}, removeItem:k=>values.delete(k) },
    dispatchEvent:e=>eventLog.push(e),
  };
  return {values,eventLog,block:()=>{blocked=true;}};
}
function ready(title='Подсчёт расходов') {
  return refreshCustomPreset({
    ...createNewCustomPresetDraft(python,0), title,
    spec: { problem:'Учитывать покупки и рассчитывать месячный итог', targetUsers:'Для себя', interfaceType:'CLI', dataStorage:'Файлы CSV', architecture:'Сервис и хранилище отдельно', constraints:'Тесты пустого ввода', theoryFocus:[],fileBlueprints:[],codeGuidelines:'' },
  },python);
}

test('legacy v1 file stays with frozen guest goal; different goals and accounts do not inherit',()=>{
  const legacy=JSON.stringify({['python::'+topic.id]:fixture()});
  const oldChoice=JSON.stringify({python:first});
  const m=memory({spriq_saved_project_files_v1:legacy,spriq_selected_pet_project_v1:oldChoice});
  assert.equal(getSavedPetProjectId('python'),first);
  assert.equal(getProjectFile('python',topic.id,scope(first)).verification,'legacy');
  assert.equal(getProjectFile('python',topic.id,scope(second)),null);
  assert.equal(getProjectFile('python',topic.id,scope(first,'account:17')),null);
  saveSelectedPetProjectId('python',second);
  assert.equal(getSavedPetProjectId('python'),second);
  saveProjectFile(python,topic,0,'print("second")',scope(second),{verification:'executed'});
  saveProjectFile(python,topic,0,'print("private 17")',scope(first,'account:17'),{verification:'manual',assisted:true});
  saveProjectFile(python,topic,0,'print("private 18")',scope(first,'account:18'),{verification:'type-checked'});
  assert.equal(getProjectFile('python',topic.id,scope(first)).code,fixture().code);
  assert.equal(getProjectFile('python',topic.id,scope(second)).code,'print("second")');
  assert.equal(getProjectFile('python',topic.id,scope(first,'account:17')).assisted,true);
  assert.equal(getProjectFile('python',topic.id,scope(first,'account:18')).code,'print("private 18")');
  assert.equal(getProjectFile('python',topic.id,scope(first,'account:18')).verification,'type-checked');
  assert.equal(m.values.get('spriq_saved_project_files_v1'),legacy);
  assert.equal(m.values.get('spriq_selected_pet_project_v1'),oldChoice);
  assert.equal(m.eventLog[0].detail.projectId,second);
});

test('legacy with no selection accessible only via explicit guest default',()=>{
  memory({spriq_saved_project_files_v1:JSON.stringify({['python::'+topic.id]:fixture()})});
  assert.equal(getProjectFile('python',topic.id,scope('default:python')).code,fixture().code);
  assert.equal(getProjectFile('python',topic.id,scope(first)),null);
  saveSelectedPetProjectId('python','default:python');
  assert.equal(getSavedPetProjectId('python'),'default:python');
  assert.equal(getActivePetProject(python),null);
});

test('orphaned old custom ID is recoverable only in guest scope without merging into a new goal',()=>{
  const orphan='custom_pet_python_123456789';
  memory({spriq_saved_project_files_v1:JSON.stringify({['python::'+topic.id]:fixture()}),spriq_selected_pet_project_v1:JSON.stringify({python:orphan})});
  assert.equal(getLegacyOrphanPetProject(python).id,orphan);
  assert.equal(getLegacyOrphanPetProject(python,'account:17'),null);
  assert.equal(getActivePetProject(python).id,orphan);
  saveSelectedPetProjectId('python',second);
  assert.equal(getProjectFile('python',topic.id,scope(second)),null);
  saveSelectedPetProjectId('python',orphan);
  assert.equal(getProjectFile('python',topic.id,scope(orphan)).code,fixture().code);
  assert.throws(()=>saveSelectedPetProjectId('python',orphan,'account:17'),/существующую/);
});

test('guest and two account goal selections and archives remain isolated; stable ID and files restore',()=>{
  const old=ready('Старая цель'), oldRaw=JSON.stringify({python:[old]});
  const m=memory({spriq_custom_pet_projects_v1:oldRaw});
  const guest=ready('Другая цель'), account=ready('Личная цель');
  assert.equal(getCustomPresetsForLang('python').length,1);
  assert.equal(getCustomPresetsForLang('python','account:1').length,0);
  saveCustomPreset(guest);saveCustomPreset(account,'account:1');
  saveSelectedPetProjectId('python',guest.id);
  saveSelectedPetProjectId('python',account.id,'account:1');
  assert.equal(getSavedPetProjectId('python','account:2'),null);
  assert.throws(()=>saveSelectedPetProjectId('python',account.id),/существующую/);
  saveProjectFile(python,topic,0,'my fixture',scope(guest.id));
  const filename=getTopicFilename(python,topic,0,scope(guest.id));
  saveCustomPreset(refreshCustomPreset({...guest,title:'Переименованная цель'},python));
  assert.equal(getTopicFilename({...python,petProject:{...python.petProject,title:'Новое имя'}},topic,0,scope(guest.id)),filename);
  assert.throws(()=>saveCustomPreset(ready()),/двух/);
  deleteCustomPreset('python',guest.id);
  assert.equal(getArchivedCustomPresetsForLang('python')[0].id,guest.id);
  assert.equal(getArchivedCustomPresetsForLang('python','account:1').length,0);
  assert.equal(getProjectFile('python',topic.id,scope(guest.id)).code,'my fixture');
  const newGoal=ready('Независимый проект');
  saveCustomPreset(newGoal);
  assert.notEqual(newGoal.id,guest.id);
  assert.equal(getProjectFile('python',topic.id,scope(newGoal.id)),null);
  assert.throws(()=>restoreCustomPreset('python',guest.id),/Освободите/);
  deleteCustomPreset('python',newGoal.id);restoreCustomPreset('python',guest.id);
  assert.ok(getCustomPresetsForLang('python').some(p=>p.id===guest.id && p.title==='Переименованная цель'));
  assert.equal(getProjectFile('python',topic.id,scope(guest.id)).code,'my fixture');
  assert.equal(m.values.get('spriq_custom_pet_projects_v1'),oldRaw);
});

test('quota/corruption failures never report saved or overwrite existing data',()=>{
  const m=memory();
  saveProjectFile(python,topic,0,'before',scope(first));
  saveCustomPreset(ready());
  const before=m.values.get(key('spriq_saved_project_files_v2'));
  m.block();
  assert.throws(()=>saveProjectFile(python,topic,0,'after',scope(first)),/не сохранены/);
  assert.equal(m.values.get(key('spriq_saved_project_files_v2')),before);
  assert.throws(()=>saveCustomPreset(ready()),/не сохранены/);
  const old='{"broken":true}';
  const corrupt=memory({[key('spriq_saved_project_files_v2')]:old,[key('spriq_custom_pet_projects_v2')]:'[]'});
  assert.throws(()=>saveProjectFile(python,topic,0,'after',scope(first)),/повреждено/);
  assert.throws(()=>saveCustomPreset(ready()),/прочитать/);
  assert.equal(corrupt.values.get(key('spriq_saved_project_files_v2')),old);
  assert.throws(()=>saveProjectFile(python,topic,0,'x',scope('../path')),/идентификатор/);
});

test('onboarding asks exactly five fields, does not misclassify first message, explicit corrections refresh derived plan',async()=>{
  memory();
  let draft=createNewCustomPresetDraft(python,0);
  assert.equal(getGoalCompletion(draft.spec).completed,0);
  assert.ok(validateCustomPreset(draft).length>=5);
  const answers=['Создать REST API учёта расходов с отчётом по CSV','Для себя','CLI в терминале','SQLite','Один сценарий с тестами ошибок'];
  for(let i=0;i<answers.length;i++){
    const turn=await sendPetProjectChatTurn(draft,python,answers[i]);draft=turn.updatedPreset;
    assert.equal(turn.completedQuestions,i+1);
    assert.equal(turn.readyToSave,i===4);
    assert.equal(turn.totalQuestions,5);
    assert.equal(turn.engine,'local-architect');
    if(i===0){assert.equal(draft.spec.interfaceType,'');assert.equal(draft.spec.dataStorage,'');assert.equal(draft.spec.targetUsers,'');}
  }
  assert.equal(draft.spec.interfaceType,answers[2]);assert.equal(draft.spec.dataStorage,answers[3]);
  const id=draft.id;
  const revision=await sendPetProjectChatTurn(draft,python,'Данные: Без хранения данных');
  assert.equal(revision.updatedPreset.id,id);
  assert.equal(revision.updatedPreset.spec.dataStorage,'Без хранения данных');
  assert.ok(!revision.updatedPreset.spec.fileBlueprints.some(bp=>bp.path.endsWith('/storage.py')));
  assert.ok(revision.updatedPreset.spec.fileBlueprints.every(bp=>bp.starterSnippet.includes('TODO')));
  assert.ok(revision.updatedPreset.spec.fileBlueprints.every(bp=>bp.starterSnippet.includes('расходов')));
  const blank=await sendPetProjectChatTurn(createNewCustomPresetDraft(python,0),python,'не знаю');
  assert.equal(blank.readyToSave,false);assert.equal(blank.completedQuestions,0);
  await assert.rejects(sendPetProjectChatTurn(revision.updatedPreset,python,'Данные: '+ 'я'.repeat(801)),/800/);
  const full={...revision.updatedPreset,messages:Array.from({length:79},(_,i)=>({...revision.updatedPreset.messages[0],id:'fixture'+i}))};
  await assert.rejects(sendPetProjectChatTurn(full,python,'Данные: JSON'),/История сохранена/);
  assert.equal(full.messages.length,79);
  const rename=await sendPetProjectChatTurn(revision.updatedPreset,python,'Название: Личный бюджет');
  assert.equal(rename.updatedPreset.title,'Личный бюджет');
  assert.notEqual(buildGoalPracticePrompt(draft,'Условия if').task,buildGoalPracticePrompt(draft,'Циклы for').task);
  assert.ok(buildGoalCodeSnippet(draft,'python','Функции').split('\n').every(line=>line.startsWith('# ')));
});

test('all 35 built-in project paths and 406 core/addon topics are unique and safe',()=>{
  let projectCount=0,topicCount=0;
  for(const lang of PROGRAMMING_LANGUAGES){
    const topics=[...lang.topics,...LANG_ADDONS.filter(a=>a.langId===lang.id).flatMap(a=>a.topics)];
    topicCount+=topics.length;
    for(const preset of PET_PROJECTS_CATALOG[lang.id]){
      projectCount++;
      const paths=resolveProjectTopicPaths(lang.id,topics,preset.title,preset.id), names=new Set();
      const basePaths=resolveProjectTopicPaths(lang.id,lang.topics,preset.title,preset.id);
      for(const [id,path] of basePaths)assert.equal(paths.get(id),path,'addon changed baseline path '+id);
      assert.equal(paths.size,topics.length,preset.id);
      for(const path of paths.values()){
        assert.ok(path.startsWith(getProjectRootSlug(lang.id,preset.title,preset.id)+'/'));
        reserveProjectPath(path,names);
      }
      const tree=buildProjectTree(lang.id,topics,preset.title,preset.id);
      const flatten=nodes=>nodes.flatMap(n=>[n,...flatten(n.children??[])]);
      const rows=flatten(tree).filter(n=>n.topicIndex!==undefined);
      assert.equal(rows.length,topics.length,preset.id);
    }
  }
  assert.equal(projectCount,35);assert.equal(topicCount,406);
});

test('assembly contains authored bytes, honest gaps and retained add-on files, not course completion or answer injection',()=>{
  memory();
  const custom=ready(),s=scope(custom.id), other=scope(second);
  const lesson={...python,petProject:custom};
  assert.equal(assembleProjectFiles(lesson,[topic.id],s).files.length,0);
  const raw='print("мой ответ")\n';
  saveProjectFile(lesson,later,2,raw,s,{verification:'executed',assisted:false});
  assert.equal(getPreviousWorkingFile(lesson,3,s).code,raw);
  assert.equal(getPreviousWorkingFile(lesson,3,other),null);
  const addon=LANG_ADDONS.find(a=>a.langId==='python').topics[0];
  const expanded={...lesson,topics:[...lesson.topics,addon]};
  saveProjectFile(expanded,addon,expanded.topics.length-1,'retained bytes',s,{verification:'manual'});
  const assembled=assembleProjectFiles(lesson,lesson.topics.map(t=>t.id),s,custom);
  assert.equal(assembled.lastCompletedIndex,2);
  assert.equal(assembled.files.filter(f=>f.origin==='user').length,2);
  assert.equal(assembled.files.find(f=>f.topicIndex===2).code,raw);
  assert.equal(assembled.files.find(f=>f.code==='retained bytes').topicIndex,-1);
  assert.ok(assembled.files.some(f=>f.origin==='generated'&&f.path.includes('/scaffold/')));
  for(const f of assembled.files.filter(f=>f.origin==='generated'&&f.topicIndex>=0)){
    assert.ok(f.code.includes('заготовка'));
    assert.notEqual(f.code,lesson.topics[f.topicIndex].solutionCode);
  }
  assert.equal(assembleProjectFiles(lesson,[later.id],other).files.length,0);
  assert.equal(Object.keys(getLanguageFiles(lesson.id,s)).length,2);
});

test('manual HTML/CSS workspace isolates goals and accounts, supports stable edit/rename/delete, exports exact bytes',async()=>{
  const m=memory(), s=scope(first,'account:17'), other=scope(second,'account:17');
  const html='<html><link rel="stylesheet" href="styles.css"><h1>Мой сайт</h1></html>', css='h1 { color: teal; }';
  const page=saveWorkspaceFile('python',s,'index.html',html), style=saveWorkspaceFile('python',s,'styles.css',css);
  assert.notEqual(page.topicId,style.topicId);
  assert.equal(page.workspacePath,'index.html');
  assert.ok(page.filename.endsWith('/workspace/index.html'));
  assert.equal(getWorkspaceFiles('python',s).length,2);
  assert.equal(getWorkspaceFiles('python',other).length,0);
  assert.equal(getWorkspaceFiles('python',scope(first,'account:18')).length,0);
  assert.equal(getWorkspaceFiles('python',scope(first)).length,0);
  assert.throws(()=>saveWorkspaceFile('python',s,'INDEX.HTML','overwritten'),/Повторяющийся/);
  assert.throws(()=>saveWorkspaceFile('python',s,'index.html','overwritten'),/Повторяющийся/);
  assert.throws(()=>saveWorkspaceFile('python',s,'index.html/new.css','escape'),/директорией/);
  for(const path of ['../page.html','C:/page.html','/page.html','x.js.exe','image.svg','folder/NUL.txt','a\\b.css']) assert.throws(()=>saveWorkspaceFile('python',s,path,'x'));
  assert.throws(()=>saveWorkspaceFile('python',other,'index.html','x',page.topicId),/не найден/);
  const updated=saveWorkspaceFile('python',s,'index.html',html+'\n<!-- local -->',page.topicId);
  assert.equal(updated.topicId,page.topicId);assert.ok(updated.code.includes('local'));
  const renamed=saveWorkspaceFile('python',s,'styles/main.css',css,style.topicId);
  assert.equal(renamed.topicId,style.topicId);assert.equal(getWorkspaceFiles('python',s).find(f=>f.topicId===style.topicId).workspacePath,'styles/main.css');
  assert.throws(()=>saveWorkspaceFile('python',s,'index.html',css,style.topicId),/Повторяющийся/);
  const assembled=assembleProjectFiles(python,[topic.id],s);
  assert.equal(assembled.lastCompletedIndex,-1,'manual file does not solve topic');
  assert.equal(assembled.files.length,2);
  assert.equal(assembled.files.find(f=>f.workspaceId===page.topicId).code,updated.code);
  assert.ok(assembled.files.every(f=>f.origin==='user'&&f.verification==='manual'&&f.topicIndex===-1));
  assert.equal(assembled.files.find(f=>f.workspaceId===style.topicId).path,renamed.filename);
  assert.ok((await buildZipBlob(assembled.files.map(f=>({path:f.path,content:f.code}))).text()).includes('Мой сайт'));
  assert.throws(()=>removeWorkspaceFile('python',other,page.topicId),/не найден/);
  saveProjectFile(python,topic,0,'lesson',s);
  assert.throws(()=>removeWorkspaceFile('python',s,topic.id),/не найден/);
  const stored=JSON.parse(m.values.get(key('spriq_saved_project_files_v2','account:17')));
  assert.ok(validateProjectBackupValue('spriq_saved_project_files_v2',stored));
  const clone={...page,topicId:'manual:'+'ab'.repeat(16)};
  stored[JSON.stringify(['python',first,clone.topicId])]=clone;
  assert.equal(validateProjectBackupValue('spriq_saved_project_files_v2',stored),false,'duplicate workspace path accepted in backup');
  removeWorkspaceFile('python',s,page.topicId);
  assert.equal(getWorkspaceFiles('python',s).length,1);
  assert.equal(getProjectFile('python',topic.id,s).code,'lesson');
  m.block();assert.throws(()=>removeWorkspaceFile('python',s,style.topicId),/не сохранены/);
  assert.equal(getWorkspaceFiles('python',s).length,1);
});

test('ZIP validates paths and collisions, preserves UTF-8 bytes and correct CRC through independent central/local parsing',async()=>{
  const enc=new TextEncoder(),dec=new TextDecoder();
  const entries=[{path:'project/README.md',content:'Тест\n'},{path:'project/данные/пример.py',content:'print("😀")\n'}];
  const bytes=new Uint8Array(await buildZipBlob(entries).arrayBuffer()), view=new DataView(bytes.buffer);
  let pos=0;
  function crc32(data){let crc=-1;for(const byte of data){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^-1)>>>0;}
  for(const expected of entries){
    assert.equal(view.getUint32(pos,true),0x04034b50);
    const len=view.getUint16(pos+26,true),size=view.getUint32(pos+18,true);
    assert.equal(view.getUint16(pos+6,true),0x800);
    assert.equal(dec.decode(bytes.subarray(pos+30,pos+30+len)),expected.path);
    const raw=bytes.subarray(pos+30+len,pos+30+len+size);
    assert.deepEqual(raw,enc.encode(expected.content));
    assert.equal(view.getUint32(pos+14,true),crc32(raw));
    pos+=30+len+size;
  }
  assert.equal(view.getUint32(pos,true),0x02014b50);
  assert.equal(view.getUint32(bytes.length-22,true),0x06054b50);
  assert.equal(view.getUint16(bytes.length-12,true),entries.length);
  for(const path of ['../evil','project/../evil','/root','C:/drive','x\\..\\evil','a//b','a/CON.txt','a/b.','a/file:stream','a/NUL','a/./b']) assert.throws(()=>buildZipBlob([{path,content:'x'}]));
  for(const pair of [['a/X','a/x'],['a/file','a/file/inner'],['a/e\u0301','a/é']]) assert.throws(()=>buildZipBlob(pair.map(path=>({path,content:'x'}))));
  assert.throws(()=>buildZipBlob([]));
});

test('backup v2 decoders reject cross-key identity and malformed archives before restore',()=>{
  const m=memory(),custom=ready();
  saveCustomPreset(custom);
  saveProjectFile(python,topic,0,'fixture',scope(custom.id));
  saveSelectedPetProjectId('python',custom.id);
  for(const p of ['spriq_saved_project_files_v2','spriq_custom_pet_projects_v2','spriq_selected_pet_project_v2']){
    assert.ok(validateProjectBackupValue(p,JSON.parse(m.values.get(key(p)))));
  }
  const map=JSON.parse(m.values.get(key('spriq_saved_project_files_v2'))),record=Object.values(map)[0];
  assert.equal(validateProjectBackupValue('spriq_saved_project_files_v2',{'forged':record}),false);
  assert.equal(validateProjectBackupValue('spriq_custom_pet_projects_v2',{active:{python:[custom]},archived:{python:[custom]}}),false);
  assert.equal(validateProjectBackupValue('spriq_selected_pet_project_v2',{python:'../unsafe'}),false);
});
