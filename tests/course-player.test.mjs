import test from 'node:test';
import assert from 'node:assert/strict';
import {
 safeCourseUrl, validAssessment, answerText, passThreshold, questionKind, questionAnswered, correctResponse, gradeAssessment,
 assignmentDraftKey, assessmentDraftKey, assessmentRevision,
} from '../src/services/coursePlayer.ts';

test('safe links are absolute HTTPS or exact authorized same-origin asset paths',()=>{
 const asset='/api/course-assets/'+'1234567890abcdef'.repeat(2);
 assert.equal(safeCourseUrl(asset),asset);
 assert.equal(safeCourseUrl(' https://example.org/a.pdf#page=2 '),'https://example.org/a.pdf#page=2');
 for(const bad of ['','//example.org/file','/private','/api/auth/me','http://example.org','javascript:alert(1)','data:text/html,test','blob:https://example.org/id','file:///c:/test','https:example.org','https://user:pass@example.org/test','https://user@example.org','https://example.org\\@evil.org','https://exam\nple.org',asset+'?x=1',asset+'/other',asset+'#x',asset.toUpperCase(),'/api/course-assets/01234567-0123-0123-0123-0123456789ab','/api/course-assets/../auth/me',undefined,{}]) assert.equal(safeCourseUrl(bad),null,String(bad));
});
const questions=[
 {id:'q1',kind:'single',prompt:'Сколько будет 2+3?',options:['4','5','6'],correctIndices:[1],explanation:'2+3=5.'},
 {id:'q2',kind:'multi',prompt:'Отметьте чётные числа.',options:['2','3','4'],correctIndices:[0,2],explanation:'2 и 4 делятся на 2.'},
 {id:'q3',kind:'short',prompt:'Назовите столицу Франции.',options:[],correctIndices:[],acceptedAnswers:['Париж'],explanation:'Столица — Париж.'}
];
test('three formats are validated and invalid keys do not accidentally pass',()=>{
 assert.ok(validAssessment(questions));
 assert.equal(questionKind({...questions[1],kind:undefined}),'multi');
 const invalid=[
   [], [questions[0],questions[0]],[{...questions[0],correctIndices:[0,1]}],[{...questions[0],correctIndices:[3]}],
   [{...questions[1],correctIndices:[0,0]}],[{...questions[0],options:['а','А']}],[{...questions[2],acceptedAnswers:[' ']}],
   [null],[{...questions[1],kind:'other'}]
 ];
 for(const value of invalid)assert.equal(validAssessment(value),false);
 assert.equal(passThreshold(undefined),70);assert.equal(passThreshold(0),null);assert.equal(passThreshold(101),null);assert.equal(passThreshold(NaN),null);
});
test('single/multi/short grade only when all questions answered, without rounded pass thresholds',()=>{
 const answers={q1:[1],q2:[2,0],q3:'  ПАРИЖ   '};
 assert.equal(gradeAssessment(questions,{q1:[1]},70),null);
 assert.deepEqual(gradeAssessment(questions,answers,100),{correct:3,total:3,percent:100,passed:true});
 assert.equal(correctResponse(questions[1],[0]),false);assert.equal(correctResponse(questions[1],[0,1,2]),false);
 assert.equal(questionAnswered(questions[0],[1,1]),false);assert.equal(questionAnswered(questions[0],[1,2]),false);
 const partial={...answers,q2:[0]};
 assert.equal(gradeAssessment(questions,partial,66.67).passed,false);
 assert.equal(gradeAssessment(questions,partial,66.66).passed,true);
 assert.equal(answerText('  Два   слова '),'два слова');assert.notEqual(answerText('мёд'),answerText('мед'));
 assert.equal(correctResponse(questions[2],'Париж<script>'),false);
});
test('draft keys scope course, account, step, and attempt revisions independently',()=>{
 assert.notEqual(assignmentDraftKey('a','s','account:1'),assignmentDraftKey('a','s','account:2'));
 assert.notEqual(assessmentDraftKey('a','s','guest'),assessmentDraftKey('b','s','guest'));
 assert.notEqual(assignmentDraftKey('a','s','guest'),assessmentDraftKey('a','s','guest'));
 assert.deepEqual(JSON.parse(assignmentDraftKey('c','s','account:8').split(':').slice(1).join(':')),['account:8','c','s']);
 assert.notEqual(assessmentRevision(questions),assessmentRevision([{...questions[0],prompt:'другой вопрос'},...questions.slice(1)]));
 assert.equal(assessmentRevision(questions),assessmentRevision([{...questions[0],correctIndices:[2]},...questions.slice(1)]));
});
