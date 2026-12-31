const ID=/^[A-Za-z0-9_-]{1,80}$/;
export function linkedCourseId(hash:string):string|null {
  const match=hash.match(/^#\/?custom_courses\?(.*)$/);
  if(!match)return null;
  const id=new URLSearchParams(match[1]).get('course');
  return id&&ID.test(id)?id:null;
}
export function courseLink(href:string,id:string):string {
  if(!ID.test(id))throw new Error('Некорректный ID программы.');
  const url=new URL(href);
  url.search='';
  url.hash='#/custom_courses?'+new URLSearchParams({course:id});
  return url.href;
}
export async function copyCourseLink(id:string,onCopied:()=>void):Promise<void> {
  const href=courseLink(window.location.href,id);
  try {
    await navigator.clipboard.writeText(href);onCopied();
  } catch {
    window.prompt('Скопируйте ссылку на опубликованную программу:',href);
  }
}
