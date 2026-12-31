import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCourseDraft,createCourseModule,createAssessmentQuestion,
  validateCourse,duplicateCourse,duplicateCourseStep,duplicateCourseModule,moveCourseSteps,
  moveItem,parseCourseImport,exportCourseJson,isCourseUrl
} from '../src/services/courseBuilder.ts';
const asset='/api/course-assets/'+ 'ab'.repeat(16);
const types=['theory','quiz','short_answer','flashcards','matching','ordering','fill_blank','checklist','code','media','resource','assignment','assessment'];
function readyCourse(){
  const c=createCourseDraft('fixture');
  c.title='Проверка всех блоков';c.description='Курс демонстрирует способы проверки знаний.';c.audience='Начинающие';c.objectives=['Решать упражнения'];c.keywords=['проверка'];c.estimatedMinutes=90;
  c.modules=[createCourseModule('Введение',types),createCourseModule('Повторение',['theory'])];
  for(const s of c.modules.flatMap(m=>m.steps)){
    s.title='Шаг '+s.type;s.body='Содержательный учебный текст';s.hint='Подсказка';s.explanation='Разбор';s.estimatedMinutes=5;
    switch(s.type){
      case 'theory':s.keyPoints=['Тезис'];break;
      case 'quiz':s.options=['A','B'];s.correctIndex=1;s.correctIndices=[1];break;
      case 'short_answer':s.acceptedAnswers=['42'];break;
      case 'flashcards':case 'matching':s.pairs=[{left:'А',right:'X'},{left:'Б',right:'Y'}];break;
      case 'ordering':s.orderedItems=['Первое','Второе'];break;
      case 'fill_blank':s.blankTemplate='Результат {{42}}.';break;
      case 'checklist':s.checklistItems=['Шаг'];break;
      case 'code':s.lang='javascript';s.expectedOutput='';break;
      case 'media':s.mediaKind='image';s.mediaUrl=asset;s.mediaAlt='Пример диаграммы';break;
      case 'resource':s.resourceUrl='https://example.org/a.pdf';s.resourceLabel='Материал';break;
      case 'assignment':s.rubric=['Обоснование'];s.sampleAnswer='Образец решения';break;
      case 'assessment':s.passPercent=75;s.questions=[{...createAssessmentQuestion(),prompt:'Выберите один',options:['A','B'],correctIndices:[0],explanation:'A'},{...createAssessmentQuestion(),kind:'multi',prompt:'Выберите два',options:['A','B','C'],correctIndices:[0,1],explanation:'A и B'},{...createAssessmentQuestion(),kind:'short',prompt:'Введите ответ',options:[],correctIndices:[],acceptedAnswers:['42'],explanation:'42'}];break;
    }
  }
  return c;
}
const allIds=c=>[c.id,...c.modules.flatMap(m=>[m.id,...m.steps.flatMap(s=>[s.id,...(s.questions??[]).map(q=>q.id)])])];
const errors=c=>validateCourse(c).filter(i=>i.severity==='error');

test('New drafts contain unique stable IDs and never start published',()=>{
 const c=createCourseDraft('Alice'),d=createCourseDraft('Alice','workshop');
 assert.equal(c.status,'draft');assert.equal(c.visibility,'private');
 assert.equal(d.status,'draft');assert.ok(new Set([...allIds(c),...allIds(d)]).size===allIds(c).length+allIds(d).length);
 assert.ok(errors(c).length>0,'empty draft must not publish');
});

test('All 13 block types and three assessment types satisfy publication checks',()=>{
 const c=readyCourse();assert.equal(new Set(c.modules[0].steps.map(s=>s.type)).size,13);
 assert.deepEqual(errors(c),[]);
 const s=c.modules[0].steps.find(x=>x.type==='code');
 s.lang='sql';s.sqlSolution='SELECT 1';assert.deepEqual(errors(c),[]);
 s.sqlSolution='';assert.ok(errors(c).some(x=>x.path.endsWith('sqlSolution')));
});

test('Copies of steps and modules preserve content but never duplicate IDs; moving preserves the original IDs',()=>{
 const c=readyCourse(),m=c.modules[0],s=m.steps.at(-1),copy=duplicateCourseStep(s);
 assert.notEqual(copy.id,s.id);assert.notEqual(copy.questions[0].id,s.questions[0].id);assert.deepEqual(copy.questions[0].options,s.questions[0].options);
 const cm=duplicateCourseModule(m);assert.notEqual(cm.id,m.id);assert.ok(cm.steps.every((x,i)=>x.id!==m.steps[i].id));
 const moved=moveCourseSteps(c,m.id,c.modules[1].id,[m.steps[2].id,m.steps[0].id]);
 assert.deepEqual(moved.modules[1].steps.slice(1).map(x=>x.id),[m.steps[0].id,m.steps[2].id]);
 assert.deepEqual(new Set(allIds(moved)),new Set(allIds(c)));
 assert.equal(c.modules[0].steps.length,13);
 assert.deepEqual(moveItem(['a','b','c'],0,2),['b','c','a']);
 assert.deepEqual(moveItem(['a','b'],-1,2),['a','b']);
});

test('Course copy/export/import clear ownership, draft publication metadata and cross-course file references',()=>{
 const original={...readyCourse(),authorUserId:8,isServerBacked:true,revision:7,publishedRevision:6,publishedAt:'2026-01-01',publishedVisibility:'public',hasPublishedVersion:true,status:'published',visibility:'public',learnersCount:124};
 const copy=duplicateCourse(original,'New');
 assert.equal(copy.author,'New');assert.equal(copy.status,'draft');assert.equal(copy.visibility,'private');assert.equal(copy.learnersCount,0);
 for(const key of ['authorUserId','isServerBacked','revision','publishedRevision','publishedAt','publishedVisibility','hasPublishedVersion'])assert.ok(!(key in copy));
 assert.equal(copy.modules[0].steps.find(s=>s.type==='media').mediaUrl,'');
 assert.equal(original.modules[0].steps.find(s=>s.type==='media').mediaUrl,asset);
 const imported=parseCourseImport(exportCourseJson(original),'Imported')[0];
 assert.equal(imported.author,'Imported');assert.equal(imported.status,'draft');assert.equal(imported.visibility,'private');
 assert.ok(allIds(imported).every(id=>!allIds(original).includes(id)));
 assert.equal(imported.modules[0].steps.find(s=>s.type==='resource').resourceUrl,'https://example.org/a.pdf');
 assert.equal(imported.modules[0].steps.length,13);
});

test('Unsafe URL and malformed import rejected; incomplete drafts allowed for recovery',()=>{
 for(const bad of ['javascript:alert(1)','http://example.org','data:text/html,test','https://user:pass@example.org','//example.org','/api/course-assets/evil','https://exam ple.org','https://example.org\\a','https:///example.org',asset+'?x=1'])assert.equal(isCourseUrl(bad),false,bad);
 assert.equal(isCourseUrl(asset),true);assert.equal(isCourseUrl('https://example.org/doc'),true);
 assert.throws(()=>parseCourseImport('{"schemaVersion":2,"course":{}}','a'),/версия/i);
 assert.throws(()=>parseCourseImport(JSON.stringify({title:5,modules:[]}),'a'),/Название/);
 assert.throws(()=>parseCourseImport(JSON.stringify({title:'Ok',modules:[{title:'M',steps:[{title:'S',type:'unknown',body:'text'}]}]}),'a'),/Тип шага/);
 const c=readyCourse();c.modules[0].steps.find(s=>s.type==='media').mediaUrl='javascript:alert(1)';assert.throws(()=>parseCourseImport(JSON.stringify(c),'a'),/URL/);
 const incomplete=createCourseDraft('a');assert.ok(errors(parseCourseImport(JSON.stringify(incomplete),'b')[0]).length);
});

test('Publication errors point to invalid answers, duplicate question IDs, empty blanks and bad media',()=>{
 const c=readyCourse(),get=t=>c.modules[0].steps.find(s=>s.type===t);
 get('quiz').options=['A','A'];get('quiz').correctIndex=4;
 get('fill_blank').blankTemplate='X {{   }}';
 get('media').mediaAlt='';
 get('assessment').questions[1].id=get('assessment').questions[0].id;
 get('assessment').questions[2].options=['stale'];
 const e=errors(c);for(const field of ['options','correctIndices','blankTemplate','mediaAlt','.id'])assert.ok(e.some(x=>x.path.endsWith(field)),field);
 assert.ok(e.some(x=>x.message.includes('не должен содержать')));
 assert.ok(e.every(x=>x.moduleId&&x.stepId),'all issues navigable');
});
