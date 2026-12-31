/** Validate model-linked source excerpts against the actual unchanged learner-provided text.
 * Backend evidence uses Unicode code-point offsets (Python); use Array.from rather than UTF-16 indices.
 */
export interface StudyEvidence {
  excerpt:string;
  start:number;
  end:number;
  sourceLocation:string;
}
export function asRecord(value:unknown):Record<string,unknown>|null{
  return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
}
export function studyText(value:unknown,max=500):string{
  return typeof value==='string'?Array.from(value.trim()).slice(0,max).join(''):'';
}
export function verifiedStudyEvidence(value:unknown,source:string):StudyEvidence|null{
  const data=asRecord(value);
  if(!data||typeof data.excerpt!=='string'||!data.excerpt.trim()||typeof data.start!=='number'||typeof data.end!=='number'||
    !Number.isSafeInteger(data.start)||!Number.isSafeInteger(data.end)||data.start<0||data.end<=data.start)return null;
  const points=Array.from(source);
  if(data.end>points.length||data.end-data.start>1000||points.slice(data.start,data.end).join('')!==data.excerpt)return null;
  const line=points.slice(0,data.start).join('').split('\n').length;
  return {excerpt:data.excerpt,start:data.start,end:data.end,sourceLocation:'Строка '+line+', символы '+(data.start+1)+'–'+data.end};
}
