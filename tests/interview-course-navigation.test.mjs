import test from 'node:test';
import assert from 'node:assert/strict';
import {COURSE_INTERVIEWS,readInterviewCourseVisit} from '../src/services/interviewCourseNavigation.ts';
const position={langId:'cpp',langSubTab:'learn',selectedTopicId:'cpp_topic',topicTab:'practice',practiceKind:'standalone',viewingPetProject:false,choosingPetProject:false};
const visit={position,scope:'guest',pending:true};
const read=value=>{
 const previous=globalThis.window;
 try {globalThis.window={history:{state:value?{spriqCourseInterview:value}:null}};return readInterviewCourseVisit();}
 finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
};
test('all seven programming courses refer to different language interview banks',()=>{
 const ids=['python','sql','typescript','go','rust','cpp','java'];
 assert.deepEqual(Object.keys(COURSE_INTERVIEWS).sort(),[...ids].sort());
 for(const id of ids)assert.equal(COURSE_INTERVIEWS[id].specialization,'it_'+id);
});
test('session history restores only well-formed course positions, including C++ and exact editor mode',()=>{
 assert.deepEqual(read(visit),visit);
 assert.equal(read(null),null);
 for(const positionPatch of [{langId:'__proto__'},{langId:['cpp']},{topicTab:'draft'},{selectedTopicId:123},{practiceKind:null},{selectedTopicId:'a'.repeat(257)}])
   assert.equal(read({...visit,position:{...position,...positionPatch}}),null);
 assert.equal(read({...visit,pending:1}),null);
});
