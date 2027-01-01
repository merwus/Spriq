/** The model chooses an index; content and checks always come from the verified course. */
export function tutorExcerpts(parts:readonly string[]):string[] {
  return [...new Set(parts.flatMap(part=>part.split(/(?<=[.!?…])\s+(?=[А-ЯЁA-Z«])|\n+/u)).map(s=>s.trim()).filter(Boolean))].slice(0,8);
}
export function localExcerpt(parts:readonly string[],input:string):number {
  const tokens=new Set(input.toLocaleLowerCase('ru').match(/[\p{L}\p{N}]+/gu)?.filter(s=>s.length>2));
  let best=0,score=0;
  parts.forEach((s,i)=>{const n=[...new Set(s.toLocaleLowerCase('ru').match(/[\p{L}\p{N}]+/gu))].filter(t=>tokens.has(t)).length;if(n>score){best=i;score=n;}});
  return best;
}
export async function selectTutorExcerpt(title:string,prompt:string,input:string,parts:readonly string[],signal:AbortSignal){
  const fallback={index:localExcerpt(parts,input),engine:'course' as const};
  if(!parts.length||parts.length>5||parts.some(s=>s.length>420)||title.length>150||prompt.length>1000||input.length>400)return fallback;
  try {
    const res=await fetch('/api/learning/tutor',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),headers:{'Content-Type':'application/json'},body:JSON.stringify({title,prompt,answer:input,excerpts:parts})});
    if(!res.ok)return fallback;
    const value=await res.json() as {engine?:string;index?:number};
    return value.engine==='local-ai'&&Number.isInteger(value.index)&&value.index!>=0&&value.index!<parts.length?
      {engine:'local-ai' as const,index:value.index!}:fallback;
  }catch{if(signal.aborted)throw signal.reason;return fallback;}
}
