import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCustomVacancy,buildVacancyPlan } from '../src/services/interviewAnalyzer.ts';
import { buildRoadmapCandidates } from '../src/services/interviewRoadmap.ts';
import { isAiRefusalError } from '../src/services/aiRefusal.ts';
const title='Data Analyst';
const source='Python, pandas, NumPy, SQL и ETL. Power BI, Tableau и продуктовые метрики. ML необязательно.';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const fixture=()=>{const base=buildVacancyPlan(title,source),c=buildRoadmapCandidates(base)[0],text='Python, pandas, NumPy, SQL и ETL.',evidence={excerpt:text,start:0,end:Array.from(text).length};return {engine:'local-rules',aiEngine:'local-ai',aiModel:'Qwen3.5-4B',aiRoadmapMethod:'evidence-linked',aiRoadmapCoverage:'full',aiRoadmap:[{stageId:c.id,courseIndex:c.courses.length?1:0,questionIndex:c.questions.length?1:0,...evidence}],aiFocuses:[{...evidence,kind:'knowledge'}]};};
async function usingFetch(handler,run){const original=globalThis.fetch;globalThis.fetch=handler;try{return await run();}finally{globalThis.fetch=original;}}
test('recognized data analyst stack with optional ML kept out of the mandatory checklist',()=>{const p=buildVacancyPlan(title,source);for(const skill of ['pandas','NumPy','Power BI','Tableau','ETL и качество данных','Продуктовые метрики','Машинное обучение (ML)'])assert.ok(p.skills.includes(skill),skill);assert.deepEqual(p.optionalSkills,['Машинное обучение (ML)']);assert.ok(p.checklist.some(x=>x.startsWith('По желанию')&&x.includes('ML')));assert.ok(!p.checklist.some(x=>x.startsWith('Повторить')&&x.includes('ML')));assert.ok(!buildVacancyPlan(title,'Python и SQL для аналитики').skills.includes('Машинное обучение (ML)'));});
test('Qwen answer is awaited and validates catalogue, exact evidence, and optional source focus',async()=>{let complete;const phases=[];await usingFetch(()=>new Promise(resolve=>complete=resolve),async()=>{const response=analyzeCustomVacancy(title,source,undefined,p=>phases.push(p));assert.deepEqual(phases,['model']);const data=fixture();const text='ML необязательно.';const start=Array.from(source).length-Array.from(text).length;data.aiFocuses.push({excerpt:text,start,end:start+Array.from(text).length,kind:'knowledge'});complete(json(data));const result=await response;assert.deepEqual(phases,['model','validation']);assert.equal(result.aiEngine,'local-ai');assert.equal(result.aiRoadmapMethod,'evidence-linked');assert.equal(result.aiFocuses[1].kind,'optional');assert.ok(result.aiRoadmap.length);});});
test('a policy refusal throws instead of yielding a local-rule bypass',async()=>{await usingFetch(async()=>json({detail:{code:'ai_refused',reason:'unsafe',message:'private'}},422),async()=>{await assert.rejects(analyzeCustomVacancy(title,source),e=>isAiRefusalError(e)&&e.reason==='unsafe');});});
test('network and unconfirmed server failures do not allow fallback; guarded unavailability does',async()=>{for(const fetcher of [async()=>{throw new TypeError('network')},async()=>json({},503),async()=>json({})])await usingFetch(fetcher,async()=>assert.equal((await analyzeCustomVacancy(title,source)).aiCanUseRuleFallback,false));await usingFetch(async()=>json({engine:'local-rules',aiReason:'Qwen занят'}),async()=>assert.equal((await analyzeCustomVacancy(title,source)).aiCanUseRuleFallback,true));});
test('invented catalogue index or wrong excerpt never becomes a Qwen roadmap',async()=>{for(const mutation of [data=>data.aiRoadmap[0].courseIndex=99,data=>data.aiRoadmap[0].excerpt='forged']){const data=fixture();mutation(data);await usingFetch(async()=>json(data),async()=>{const result=await analyzeCustomVacancy(title,source);assert.equal(result.aiEngine,undefined);assert.equal(result.aiFailureKind,'unverified');assert.equal(result.aiCanUseRuleFallback,true);});}});
test('cancelled analysis rejects instead of publishing a delayed plan',async()=>{let resolve;const controller=new AbortController();await usingFetch(()=>new Promise(r=>resolve=r),async()=>{const promise=analyzeCustomVacancy(title,source,controller.signal);controller.abort();resolve(json(fixture()));await assert.rejects(promise,e=>e.name==='AbortError');});});

test('confirmed busy/verifying capacity explains the wait without inventing Qwen output',async()=>{
  for(const [state,reason] of [['busy',/другой запрос/],['verifying',/проверяет файлы модели/]]){
    await usingFetch(async()=>Response.json({engine:'local-rules'},{headers:{'X-SPRIQ-AI-Capacity':state}}),async()=>{
      const plan=await analyzeCustomVacancy(title,source);
      assert.equal(plan.aiEngine,undefined);assert.equal(plan.aiCanUseRuleFallback,true);assert.match(plan.aiReason,reason);
    });
  }
});
