import test from 'node:test';
import assert from 'node:assert/strict';
import {getSubjectsForExam,getVariantSummaries,getExamSpecification} from '../src/data/examCatalog.ts';
test('every subject has verified distinct external practice portals and official specification separate from authored variants',()=>{
  for(const exam of ['ege','oge']) for(const subject of getSubjectsForExam(exam)){
    const links=subject.sources;
    const hosts=new Set(links.map(s=>new URL(s.url).hostname));
    assert.ok(hosts.size>=3,exam+':'+subject.id);
    assert.ok(links.some(s=>s.url===getExamSpecification(exam,subject.id).sourceUrl));
    assert.ok(links.some(s=>s.url.includes('fipi.ru/'+exam+'/otkrytyy-bank-zadaniy-'+exam)));
    assert.ok(links.some(s=>s.url.includes('umschool.one/promotions/probnik-'+exam)));
    assert.ok(links.some(s=>s.url.includes('foxford.ru/catalog/trial-exams')));
    assert.equal(new Set(links.map(s=>s.url)).size,links.length);
    assert.ok(links.every(s=>s.url.startsWith('https://')));
    assert.ok(getVariantSummaries(exam,subject.id).every(v=>v.sourceName==='Авторские задания Spriq'&&v.year===2027));
  }
});
