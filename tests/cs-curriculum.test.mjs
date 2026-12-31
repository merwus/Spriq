import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CS_LESSONS, CS_HUB_SECTIONS, getLessonsForSection } from '../src/data/cs/csHubCatalog.ts';
import { acceptsCsAnswer } from '../src/data/cs/csEnrich.ts';
import { courseGuides } from '../src/data/cs/courseGuides.ts';

const originalBySection = {
  "algorithms": [
    "cs_algo_bigo",
    "cs_algo_arrays_window",
    "cs_algo_hashing",
    "cs_algo_stack_queue",
    "cs_algo_lru",
    "cs_algo_bsearch",
    "cs_algo_sorting",
    "cs_algo_trees",
    "cs_algo_graphs",
    "cs_algo_shortest",
    "cs_algo_dp"
  ],
  "principles": [
    "cs_prin_oop",
    "cs_prin_solid",
    "cs_prin_dry_kiss",
    "cs_prin_fp",
    "cs_prin_clean_code"
  ],
  "patterns": [
    "cs_pat_creational",
    "cs_pat_structural",
    "cs_pat_behavioral",
    "cs_pat_arch_styles",
    "cs_pat_cqrs_es"
  ],
  "system_design": [
    "cs_sd_network",
    "cs_sd_storage",
    "cs_sd_distributed",
    "cs_sd_observability"
  ],
  "engineering": [
    "cs_eng_git",
    "cs_eng_testing",
    "cs_eng_security",
    "cs_eng_linux_devops"
  ]
};
test('CS: original IDs and order remain; each section ends with one authored project', () => {
  assert.equal(ALL_CS_LESSONS.length,34);
  assert.equal(new Set(ALL_CS_LESSONS.map(x=>x.id)).size,34);
  for(const section of CS_HUB_SECTIONS){
    const lessons=getLessonsForSection(section.id);
    assert.deepEqual(lessons.slice(0,-1).map(l=>l.id),originalBySection[section.id]);
    assert.ok(lessons.every(l=>l.section===section.id));
    const guide=courseGuides[section.id];assert.ok(guide.before&&guide.method&&new URL(guide.url).protocol==='https:');
    assert.equal(lessons.filter(l=>l.project).length,1);
    const p=lessons.at(-1).project;
    assert.ok(p.brief.length>=80 && p.example.length>=100 && p.rubric.length===3);
  }
});
test('CS: every chapter has distinct worked reasoning, drill, answer with feedback, and sound answer choices',()=>{
  const questions=new Set(),cases=new Set();
  for(const l of ALL_CS_LESSONS){
    const w=l.workshop; assert.equal(w.id,l.id);
    assert.ok(w.goal.length>35&&w.scenario.length>65&&w.walkthrough.length>90,l.id);
    assert.ok(l.extension.prompt.length>45&&l.extension.solution.length>70,l.id);
    assert.ok(!cases.has(w.scenario));cases.add(w.scenario);
    assert.ok(w.drill.prompt&&w.drill.hint&&w.drill.solution&&w.drill.accepted.length,l.id);
    for(const a of w.drill.accepted) assert.ok(acceptsCsAnswer(w.drill,'  '+a.toUpperCase()+' '),l.id);
    for(const a of ['', ' ', 'ответ не совпадает', w.drill.accepted[0]+'?']) assert.equal(acceptsCsAnswer(w.drill,a),false,l.id);
    assert.ok(l.quiz.length>=2,l.id);
    for(const q of l.quiz){
      assert.ok(!questions.has(q.prompt),q.prompt);questions.add(q.prompt);
      assert.ok(q.options.length>=3&&new Set(q.options).size===q.options.length&&q.options[q.correctIndex]&&Number.isInteger(q.correctIndex)&&q.explanation,l.id);
    }
    assert.ok(l.references.length);
  }
});
test('CS: independent recomputation of selected numeric and ordering answers',()=>{
 const answers={
 cs_algo_bigo:[1,2,4,8].reduce((a,b)=>a+b), cs_algo_arrays_window:[3,-2,8,-4,1].slice(1,4).reduce((a,b)=>a+b),
 cs_algo_hashing:Math.max(...Array.from({length:5},(_,i)=>[2,7,12,4,9].filter(n=>n%5===i).length)),
 cs_algo_sorting:[['A',3],['B',1],['C',3],['D',2]].sort((a,b)=>a[1]-b[1]).map(x=>x[0]).join(''),
 cs_algo_trees:[...Number(13).toString(2)].filter(x=>x==='1').length,cs_algo_project:Math.max(3+2,4)+5,
 cs_prin_dry_kiss:80-80/10,cs_pat_creational:3*3-3,cs_pat_cqrs_es:new Set([41,42,41,43,42]).size,
 cs_sd_project:8000/100-67,cs_sd_observability:40000/1000-17,cs_eng_project:24/3};
 for(const [id,expected] of Object.entries(answers))assert.ok(acceptsCsAnswer(ALL_CS_LESSONS.find(x=>x.id===id).workshop.drill,String(expected)),id);
});
