import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERVIEW_INDUSTRY_ROADMAPS } from '../src/data/interviewIndustryRoadmaps.ts';
import { INTERVIEW_DYNAMIC_ROADMAPS } from '../src/data/interviewDynamicRoadmaps.ts';
import { INTERVIEW_NATIVE_ROADMAPS } from '../src/data/interviewNativeRoadmaps.ts';
import { INTERVIEW_COURSE_INDEX } from '../src/data/interviewCourseIndex.ts';
import { INTERVIEW_TRACKS, IT_INTERVIEW_SPECIALIZATIONS } from '../src/data/interviewCatalog.ts';

const curriculum = {...INTERVIEW_INDUSTRY_ROADMAPS,...INTERVIEW_DYNAMIC_ROADMAPS,...INTERVIEW_NATIVE_ROADMAPS};
const tracks = [...INTERVIEW_TRACKS,...IT_INTERVIEW_SPECIALIZATIONS];
const allowedHosts = new Set([
  'support.microsoft.com','www.itl.nist.gov','pandas.pydata.org','numpy.org',
  'www.microsoft.com','learn.microsoft.com','scikit-learn.org','www.sec.gov',
  'support.google.com','scrumguides.org','www.w3.org','www.gov.uk','www.opm.gov',
  'docs.python.org','fastapi.tiangolo.com','www.postgresql.org','www.typescriptlang.org',
  'react.dev','developer.mozilla.org','nodejs.org','go.dev','doc.rust-lang.org',
  'isocpp.github.io','cmake.org','dev.java','spring.io',
]);

test('curricula specify a learning result and applied exercise, not only interview rehearsal', () => {
  assert.deepEqual(Object.keys(curriculum).sort(),tracks.map(t=>t.id).sort());
  assert.equal(Object.values(curriculum).flat().length,90);
  for(const [role,steps] of Object.entries(curriculum)){
    assert.ok(steps.length>=5 && steps.length<=10, role);
    assert.ok(steps[0].tier==='core',role);
    assert.ok(steps.some(s=>s.tier==='core' && /итогов|проект|пробное интервью/i.test(s.title)),role);
    for(const s of steps){
      assert.ok(s.knowledge.length>=3,role+': '+s.title);
      assert.ok(s.outcome?.length>=20 && s.practice.length>=70 && s.check.length>=50,role+': '+s.title);
      assert.ok(['core','role-specific','advanced'].includes(s.tier),s.title);
      if(s.tier!=='core') assert.ok(s.skillTriggers?.length>0,s.title);
    }
  }
});

test('every seed learning link resolves against catalog independently of service recommendation cap', () => {
  const languageByTopic=new Map(INTERVIEW_COURSE_INDEX.languages.flatMap(l=>l.topics.map(t=>[t.id,l.id])));
  const trackLang={it_python:'python',it_sql:'sql',it_typescript:'typescript',it_javascript:'typescript',it_go:'go',it_rust:'rust',it_cpp:'cpp',it_java:'java'};
  const customs = new Set(INTERVIEW_COURSE_INDEX.custom.map(c=>c.id));
  const cs=new Set(INTERVIEW_COURSE_INDEX.cs.map(c=>c.id));
  const digital=new Set(INTERVIEW_COURSE_INDEX.digital.map(c=>c.id));
  for(const [role,steps] of Object.entries(curriculum))for(const s of steps){
    for(const id of s.topicIds??[]){
      assert.ok(languageByTopic.has(id),id);
      if(trackLang[role]) assert.equal(languageByTopic.get(id),trackLang[role],id);
    }
    for(const id of s.courseIds??[])assert.ok(customs.has(id),id);
    for(const id of s.csSections??[])assert.ok(cs.has(id),id);
    for(const id of s.digitalCourses??[])assert.ok(digital.has(id),id);
    for(const r of s.externalResources??[]){
      const url=new URL(r.url);
      assert.equal(url.protocol,'https:');assert.ok(allowedHosts.has(url.hostname),url.hostname);
      assert.ok(r.title.length>=9,s.title);
    }
  }
});

test('analyst has sequential acquisition of SQL, statistics and Python, with project before optional BI and ML', () => {
  const stages=curriculum.data_analytics;
  const titles=stages.map(s=>s.title);
  assert.ok(titles[0].includes('Таблицы'));
  assert.ok(titles[1].includes('SQL') && titles[2].includes('SQL'));
  const statistics=titles.findIndex(t=>t.includes('статистика'));
  const python=titles.findIndex(t=>t.startsWith('Python'));
  const pandas=titles.findIndex(t=>t.includes('pandas'));
  const experiment=titles.findIndex(t=>t.includes('A/B'));
  const project=titles.findIndex(t=>t.startsWith('Итоговый проект'));
  assert.ok(statistics>=0&&python>statistics&&pandas>python&&experiment>pandas&&project>experiment);
  assert.equal(stages[project].tier,'core');
  assert.equal(stages[pandas].tier,'core');
  assert.equal(stages[pandas].topicIds,undefined,'library tutorial is not a native Python curriculum topic');
  const ml=stages.find(s=>s.title.includes('ML'));
  const bi=stages.find(s=>s.title.startsWith('BI:'));
  assert.equal(ml.tier,'role-specific');assert.equal(bi.tier,'role-specific');
  assert.ok(ml.skillTriggers.includes('Машинное обучение (ML)'));
  assert.ok(ml.externalResources.some(r=>r.url.startsWith('https://scikit-learn.org/')));
  assert.ok(bi.externalResources.some(r=>r.url.includes('learn.microsoft.com')));
});
