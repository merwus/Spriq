import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERVIEW_TRACKS, IT_INTERVIEW_SPECIALIZATIONS, ALL_INTERVIEW_QUESTIONS } from '../src/data/interviewCatalog.ts';
import { INTERVIEW_COURSE_INDEX } from '../src/data/interviewCourseIndex.ts';
import { buildVacancyPlan, analyzeCustomVacancy } from '../src/services/interviewAnalyzer.ts';
import { buildInterviewRoadmap, buildRoadmapCandidates, matchPublishedInterviewCourses } from '../src/services/interviewRoadmap.ts';
const all=[...INTERVIEW_TRACKS,...IT_INTERVIEW_SPECIALIZATIONS];
test('14 distinct role and language paths have substantive ordered curricula, real materials and verified targets',()=>{
  assert.equal(all.length,14);
  assert.equal(ALL_INTERVIEW_QUESTIONS.length,411);
  assert.equal(new Set(ALL_INTERVIEW_QUESTIONS.map(q=>q.id)).size,411);
  assert.equal(new Set(ALL_INTERVIEW_QUESTIONS.map(q=>q.prompt.trim())).size,411);
  const knownIds=new Set(ALL_INTERVIEW_QUESTIONS.map(q=>q.id));
  const stageIds=new Set();
  for(const t of all){
    const stages=buildInterviewRoadmap(t);
    assert.ok(stages.length>=5&&stages.length<=15,t.id);
    assert.ok(stages.some(s=>s.recommendations.length>0),t.id);
    for(const s of stages){
      assert.ok(!stageIds.has(s.id));stageIds.add(s.id);
      assert.ok(s.knowledge.length>=2&&s.practice.length>40&&s.check.length>35,s.id);
      assert.ok(s.relatedQuestions.every(q=>knownIds.has(q.id)&&t.questions.some(x=>x.id===q.id)),s.id);
      assert.ok(s.recommendations.length||s.externalResources?.length||s.relatedQuestions.length,s.id);
      for(const r of s.externalResources??[])assert.equal(new URL(r.url).protocol,"https:",s.id);
      for(const r of s.recommendations){
        const {target}=r;
        assert.ok(r.title.length>2&&r.description.length>5,s.id);
        if(target.kind==='custom') assert.ok(INTERVIEW_COURSE_INDEX.custom.some(c=>c.id===target.courseId),target.courseId);
        else if(target.topicId) assert.ok(INTERVIEW_COURSE_INDEX.languages.some(l=>l.id===target.languageId&&l.topics.some(x=>x.id===target.topicId)),target.topicId);
        else if(target.csSection) assert.ok(INTERVIEW_COURSE_INDEX.cs.some(c=>c.id===target.csSection),target.csSection);
        else if(target.digitalCourse) assert.ok(INTERVIEW_COURSE_INDEX.digital.some(c=>c.id===target.digitalCourse),target.digitalCourse);
      }
    }
  }
  assert.ok(stageIds.size>=70);
});
test('vacancy uses role and explicit language, not mere substrings; SQL and multiple matching language banks supported',()=>{
  const js=buildVacancyPlan('Junior JavaScript Developer','JavaScript, React, тестирование, HTML и CSS.');
  assert.ok(js.matchedTrackIds.includes('it_javascript'));
  assert.ok(!js.matchedTrackIds.includes('it_java')&&!js.skills.includes('Java'));
  assert.ok(js.assembledTrack.questions.some(q=>q.id.startsWith('it_javascript_')));
  const ts=buildVacancyPlan('Junior TypeScript Developer','TypeScript, React и UI.');
  assert.ok(ts.matchedTrackIds.includes('it_typescript')&&!ts.matchedTrackIds.includes('it_javascript'));
  const java=buildVacancyPlan('Senior Java Backend','Java, Spring Boot, PostgreSQL, Docker.');
  assert.equal(java.matchedTrackIds[0],'it_java');assert.ok(java.matchedTrackIds.includes('it_sql'));
  assert.ok(java.assembledTrack.questions.every(q=>q.type!=='code'||q.lang==='sql'));
  const analyst=buildVacancyPlan('Аналитик данных','SQL и статистика. Excel и A/B-тестирование.');
  assert.equal(analyst.matchedTrackIds[0],'data_analytics'); assert.ok(analyst.matchedTrackIds.includes('it_sql'));
  const finance=buildVacancyPlan('Финансовый аналитик','Excel, финансовый анализ, бюджет. Go to market planning.');
  assert.equal(finance.matchedTrackIds[0],'finance_marketing');assert.ok(!finance.skills.includes('Go'));
  const fallback=buildVacancyPlan('Новая роль','Обязанности пока не уточнялись');
  assert.deepEqual(fallback.matchedTrackIds,['behavioral_general']);
  assert.ok(fallback.assembledTrack.questions.length>3);
  assert.ok(js.assembledTrack.questions.every(q=>q.id==='bh_3'||q.level==='Junior'),js.assembledTrack.questions.map(q=>q.id+':'+q.level).join(','));
  assert.equal(new Set(js.assembledTrack.questions.map(q=>q.id)).size,js.assembledTrack.questions.length);
  assert.deepEqual(buildVacancyPlan('Junior JavaScript Developer','JavaScript, React, тестирование, HTML и CSS.'),js);
});
test('personal roadmap assembles existing roles and courses, prioritizing primary title and explicit English requirement',()=>{
  const p=buildVacancyPlan('Middle Python developer','Python, async/await, REST API, SQL, английский B2 для встреч.');
  const stages=buildInterviewRoadmap(p.assembledTrack,p);
  assert.ok(stages.length<=12&&stages.length>=5);
  assert.ok(stages.some(s=>s.trackId==='it_python')&&stages.some(s=>s.id==='it_sql:1'));
  assert.ok(p.skills.includes('Асинхронность и конкурентность')&&stages.some(s=>s.id==='it_python:4'));
  assert.ok(stages.some(s=>s.id==='custom:business-english'&&s.recommendations.some(r=>r.target.courseId==='cc_eng_sprint_a2')));
  const candidates=buildRoadmapCandidates(p);
  assert.equal(candidates.length,stages.length);
  assert.ok(candidates.every(c=>c.id.length<=120&&c.title.length<=120&&c.focus.length<=170&&c.courses.length<=2&&c.questions.length<=2));
});
test('analyst curriculum moves from data foundations to real SQL, Python, statistics, and output; ML is conditional',()=>{
  const role=all.find(t=>t.id==='data_analytics');
  const path=buildInterviewRoadmap(role);
  assert.ok(path.length>=8);
  assert.ok(path.some(s=>s.title.includes('Python')&&s.recommendations.some(r=>r.target.languageId==='python')));
  assert.ok(path.some(s=>s.title.includes('SQL')&&s.recommendations.some(r=>r.target.courseId==='cc_sql_dwh')));
  assert.ok(path.some(s=>/статистик/i.test(s.title)));
  assert.ok(path.some(s=>/pandas/i.test(s.title)&&s.externalResources.length>0));
  const ml=path.find(s=>/ML/.test(s.title));assert.ok(ml&&ml.tier==='role-specific'&&ml.externalResources.length>0);
  const base=buildVacancyPlan('Аналитик данных','SQL, Python, статистика, Excel.');
  const without=buildInterviewRoadmap(base.assembledTrack,base);
  assert.ok(!without.some(s=>s.id===ml.id));
  assert.ok(without.every(s=>s.trackId==='data_analytics'));
  const extra=buildVacancyPlan('Data Analyst','SQL, Python, статистика. ML будет плюсом.');
  const withML=buildInterviewRoadmap(extra.assembledTrack,extra);
  assert.ok(withML.some(s=>s.id===ml.id&&s.optionalInVacancy&&s.tier==='role-specific'));
  const varied=buildVacancyPlan('Data Analyst','SQL, Python, статистика, Power BI. Машинное обучение будет плюсом. Английский B2.');
  const complete=buildInterviewRoadmap(varied.assembledTrack,varied);
  assert.ok(complete.some(s=>s.id===ml.id&&s.optionalInVacancy));
  assert.ok(complete.some(s=>/Power BI/.test(s.title)));
  assert.ok(complete.some(s=>s.id==='custom:business-english'));
  assert.equal(complete.length,buildRoadmapCandidates(varied).length);
  assert.ok(complete.length<=12);
  const design=buildVacancyPlan('UX-дизайнер','Дизайн интерфейсов, английский будет плюсом, прототипы в Figma');
  assert.ok(buildInterviewRoadmap(design.assembledTrack,design).some(s=>s.id==='custom:business-english'&&s.tier==='role-specific'&&s.optionalInVacancy));
});
test('model priorities must match actual stage, course/question indexes and unchanged vacancy excerpt; no invented scoring',async()=>{
  const title='Junior Python разработчик', description='Требуется Python и SQL. Нужны тесты.';
  const base=buildVacancyPlan(title,description);
  const candidates=buildRoadmapCandidates(base);
  const candidate=candidates.find(c=>c.courses.length&&c.questions.length);
  const fixture={excerpt:'Требуется Python и SQL.',start:0,end:Array.from('Требуется Python и SQL.').length,sourceLocation:'fixture'};
  const orig=globalThis.fetch;
  try{
    globalThis.fetch=async (url,opts)=>{
      assert.equal(url,'/api/interview/analyze');const body=JSON.parse(opts.body);
      assert.deepEqual(body.roadmapCandidates,candidates);
      assert.ok(!JSON.stringify(body).includes('localStorage'));
      return new Response(JSON.stringify({engine:'local-rules',aiEngine:'local-ai',aiModel:'qa-qwen',aiRoadmapCoverage:'full',aiRoadmap:[
        {...fixture,stageId:candidate.id,courseIndex:1,questionIndex:1},
        {...fixture,stageId:'made-up-course',courseIndex:1,questionIndex:1},
        {...fixture,stageId:candidate.id,courseIndex:2,questionIndex:2},
        {...fixture,stageId:candidates.find(c=>c.id!==candidate.id).id,courseIndex:999,questionIndex:1},
        {...fixture,excerpt:'FAKE',stageId:candidates.find(c=>c.id!==candidate.id).id,courseIndex:0,questionIndex:0},
      ]}),{status:200,headers:{'Content-Type':'application/json'}});
    };
    const plan=await analyzeCustomVacancy(title,description);
    assert.equal(plan.aiEngine,'local-ai');assert.equal(plan.aiRoadmap.length,1);assert.equal(plan.aiRoadmap[0].stageId,candidate.id);
    assert.deepEqual(plan.assembledTrack,base.assembledTrack);assert.deepEqual(plan.skills,base.skills);
    globalThis.fetch=async()=>new Response(null,{status:503});
    const fallback=await analyzeCustomVacancy(title,description);
    assert.deepEqual(fallback.assembledTrack,base.assembledTrack);assert.equal(fallback.aiEngine,undefined);
    assert.ok(fallback.aiReason);
  }finally{globalThis.fetch=orig;}
});
test('published catalog recommendation excludes drafts, private programs and unrelated items',()=>{
  const role=INTERVIEW_TRACKS.find(t=>t.id==='data_analytics'),stages=buildInterviewRoadmap(role);
  const c={title:'SQL JOIN и NULL: качество данных',description:'SQL выборка, данные, ключи, JOIN и NULL, сверка итогов',keywords:['SQL','данные','JOIN']};
  const items=matchPublishedInterviewCourses([
    {...c,id:'published',status:'published',visibility:'public'},
    {...c,id:'private',status:'published',visibility:'private'},
    {...c,id:'draft',status:'draft',visibility:'public'},
    {id:'irrelevant',title:'Средневековая живопись',description:'История изобразительного искусства',status:'published',visibility:'public'},
  ],stages);
  assert.deepEqual(items.map(c=>c.target.courseId),['published']);
});
