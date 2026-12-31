import test from 'node:test';
import assert from 'node:assert/strict';
import {COURSE_TEMPLATES,createCourseFromTemplate,templateSummary,inspectTemplate} from '../src/data/courseTemplates.ts';
import {validateCourse, exportCourseJson, parseCourseImport} from '../src/services/courseBuilder.ts';

function ids(c){return [c.id,...c.modules.flatMap(m=>[m.id,...m.steps.flatMap(s=>[s.id,...(s.questions??[]).map(q=>q.id)])])];}
test('eight independent, publication-valid templates use diverse teaching designs, tasks and checks',()=>{
  assert.equal(COURSE_TEMPLATES.length,8);
  assert.equal(new Set(COURSE_TEMPLATES.map(t=>t.id)).size,8);
  let steps=0,modules=0;
  const patterns=new Set(), types=new Set();
  for(const t of COURSE_TEMPLATES){
    assert.ok(t.authorTips.length>=3&&t.teachingApproach.length>70,t.id);
    const c=createCourseFromTemplate(t.id,'Test author');
    assert.deepEqual(validateCourse(c),[],t.id);
    assert.ok(c.objectives.length>=2&&c.audience.trim()&&c.prerequisites.length,t.id);
    assert.ok(inspectTemplate(t).every(x=>x.ready),t.id);
    const summary=templateSummary(t);
    assert.ok(summary.checks>=1&&summary.openWork>=1,t.id);
    assert.equal(c.estimatedMinutes,summary.minutes);
    assert.ok(c.modules.every(m=>m.goal?.trim()));
    const stepList=c.modules.flatMap(m=>m.steps);
    const pattern=c.modules.map(m=>m.steps.map(s=>s.type).join(',')).join('|');
    assert.ok(!patterns.has(pattern),'Distinct sequence: '+t.id);patterns.add(pattern);
    for(const s of stepList){
      types.add(s.type);assert.ok(s.title.trim()&&s.body.trim().length>20,s.title);
      if(s.type==='assignment'){assert.ok(s.rubric.length>=2&&s.sampleAnswer.length>35,s.title);}
      if(s.type==='assessment'){assert.ok(s.questions.length>=3&&s.questions.every(q=>q.explanation?.trim()),s.title);}
      if(s.type==='quiz'){assert.ok(s.explanation?.trim()&&s.options[s.correctIndex],s.title);}
    }
    assert.equal(c.visibility,'private');assert.equal(c.status,'draft');assert.equal(c.learnersCount,0);
    assert.equal(c.hasPublishedVersion,undefined);assert.equal(c.author,'Test author');
    assert.equal(c.isUserCreated,true);
    modules+=summary.modules;steps+=summary.steps;
  }
  assert.equal(modules,23);assert.equal(steps,60);assert.ok(types.size>=10);
  assert.ok(templateSummary(COURSE_TEMPLATES.find(t=>t.id==='micro')).minutes<=15);
});
test('fresh drafts, repeated copies and imported exports have independent nested IDs',()=>{
  const seen=new Set(), baseline=JSON.stringify(COURSE_TEMPLATES);
  for(const t of COURSE_TEMPLATES){
    const first=createCourseFromTemplate(t.id,'A'), second=createCourseFromTemplate(t.id,'B');
    const imported=parseCourseImport(exportCourseJson(first),'C')[0];
    for(const c of [first,second,imported]){
      assert.deepEqual(validateCourse(c),[],t.id);
      for(const id of ids(c)){assert.match(id,/^(course|module|step|q)_[\w-]+$/);assert.ok(!seen.has(id),id);seen.add(id);}
    }
    const originalSecond=second.modules[0].steps[0].title;
    first.modules[0].steps[0].title='Changed in first';
    first.objectives.push('Different outcome');
    first.keywords.push('local keyword');
    if(first.modules[0].steps[0].questions)first.modules[0].steps[0].questions[0].prompt='Changed question';
    assert.equal(second.modules[0].steps[0].title,originalSecond);
  }
  assert.equal(JSON.stringify(COURSE_TEMPLATES),baseline);
  assert.throws(()=>createCourseFromTemplate('not-a-template','A'),/Неизвестный/);
});
test('author changes are incorporated without publishing; quality guidance reports missing inputs',()=>{
 const t=COURSE_TEMPLATES[0];
 const edit={title:'  Учебный клуб  ',description:'  Описание для ученика ',audience:'Новички',objectives:[' Спросить о месте ',' '],moduleGoals:[' Уточнить маршрут ',...t.modules.slice(1).map(m=>m.goal)]};
 const c=createCourseFromTemplate(t.id,'Учитель',edit);
 assert.equal(c.title,'Учебный клуб');
 assert.equal(c.description,'Описание для ученика');
 assert.deepEqual(c.objectives,['Спросить о месте']);
 assert.equal(c.modules[0].goal,'Уточнить маршрут');
 assert.equal(c.modules[0].steps.length,t.modules[0].steps.length);
 assert.equal(c.status,'draft'); assert.equal(c.visibility,'private');
 const missing=inspectTemplate(t,{title:'',objectives:[],moduleGoals:['',...t.modules.slice(1).map(m=>m.goal)]});
 assert.equal(missing.find(x=>x.id==='audience').ready,false);
 assert.equal(missing.find(x=>x.id==='goals').ready,false);
 assert.equal(missing.find(x=>x.id==='feedback').ready,true);
});
