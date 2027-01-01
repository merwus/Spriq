import type { CustomCourse } from '../data/customCoursesCatalog';
import { getAuthHeaders, observeAuthSessionResponse } from './authApi';

export type CourseScope = 'public' | 'mine' | 'accessible';
export type CourseVisibility = 'public' | 'private';
export type ServerCourse = CustomCourse & {
  status: 'draft' | 'published';
  visibility: CourseVisibility;
  revision: number;
  publishedRevision: number | null;
  publishedAt: string | null;
  publishedVisibility: CourseVisibility | null;
  hasPublishedVersion: boolean;
  authorUserId: number | null;
  isServerBacked: true;
  createdAt: string;
  ratingAvg: number | null;
  ratingCount: number;
  commentsCount: number;
};
export interface CourseVersion {
  revision: number;
  createdAt: string;
  action: 'legacy_import' | 'create' | 'save' | 'publish' | 'withdraw' | 'rollback';
  status: 'draft' | 'published';
  visibility: CourseVisibility;
  title: string;
}
function errorMessage(status:number, detail:unknown):string {
  if(typeof detail==='string'&&detail)return detail;
  if(detail&&typeof detail==='object'&&'message' in detail&&typeof detail.message==='string'){
    const path='path' in detail&&typeof detail.path==='string'?detail.path+': ':'';
    return path+detail.message;
  }
  if(Array.isArray(detail))return 'Проверьте поля программы и повторите попытку.';
  return status===0?'Нет связи с сервером. Черновик можно сохранить локально.':
    status===401?'Войдите в аккаунт.':
      status===403?'Недостаточно прав для этой программы.':
        status===409?'Версия программы изменилась.':
          status===413?'Размер программы превышает лимит 1 МиБ.':
            'Не удалось обработать программу на сервере.';
}
export class CourseApiError extends Error {
  readonly status:number;
  readonly detail:unknown;
  constructor(status:number,detail:unknown=null){
    super(errorMessage(status,detail));
    this.name='CourseApiError';
    this.status=status;
    this.detail=detail;
  }
  get currentRevision():number|null{
    const d=this.detail;
    return d&&typeof d==='object'&&'currentRevision' in d&&typeof d.currentRevision==='number'?d.currentRevision:null;
  }
}

async function request(path:string, method='GET', payload?:unknown,signal?:AbortSignal):Promise<unknown>{
  let response:Response;
  try{
    response=await fetch(path,{method,credentials:'include',cache:'no-store',
      headers:{...getAuthHeaders(),...(payload===undefined?{}:{'Content-Type':'application/json'})},
      body:payload===undefined?undefined:JSON.stringify(payload),
      signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
  }catch{throw new CourseApiError(0);}
  await observeAuthSessionResponse(response);
  let data:unknown;
  try{data=await response.json();}catch{throw new CourseApiError(response.ok?502:response.status);}
  if(!response.ok)throw new CourseApiError(response.status,data&&typeof data==='object'&&'detail' in data?data.detail:data);
  return data;
}
function serverCourse(raw:unknown):ServerCourse{
  if(!raw||typeof raw!=='object'||!('id' in raw)||typeof raw.id!=='string'||
    !('title' in raw)||typeof raw.title!=='string'||!('modules' in raw)||!Array.isArray(raw.modules)||
    !('revision' in raw)||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<1||
    !('status' in raw)||(raw.status!=='draft'&&raw.status!=='published')||
    !('visibility' in raw)||(raw.visibility!=='private'&&raw.visibility!=='public')||
    (raw.status==='draft'&&raw.visibility!=='private'))throw new CourseApiError(502,'Сервер вернул неполную или некорректную программу.');
  return raw as ServerCourse;
}
function courseResult(data:unknown):ServerCourse{
  if(!data||typeof data!=='object'||!('course' in data))throw new CourseApiError(502,'Сохранение программы не подтверждено.');
  return serverCourse(data.course);
}
const endpoint=(id:string)=>'/api/courses/'+encodeURIComponent(id);

export async function fetchCourses(scope:CourseScope='public',q?:string, signal?:AbortSignal):Promise<ServerCourse[]>{
  const params=new URLSearchParams({scope});
  if(q?.trim())params.set('q',q.trim());
  const data=await request('/api/courses?'+params,'GET',undefined,signal);
  if(!data||typeof data!=='object'||!('courses' in data)||!Array.isArray(data.courses))throw new CourseApiError(502,'Сервер не вернул список программ.');
  return data.courses.map(serverCourse);
}
export async function fetchCourse(id:string,signal?:AbortSignal):Promise<ServerCourse>{
  return courseResult(await request(endpoint(id),'GET',undefined,signal));
}
export async function saveCourseDraft(course:CustomCourse,expectedRevision=course.revision??0):Promise<ServerCourse>{
  const payload={id:course.id,title:course.title,description:course.description,category:course.category,
    level:course.level,accent:course.accent,keywords:course.keywords??[],modules:course.modules,
    objectives:course.objectives,prerequisites:course.prerequisites,audience:course.audience,
    estimatedMinutes:course.estimatedMinutes,expectedRevision};
  return courseResult(await request('/api/courses','POST',payload));
}
export async function publishCourse(id:string,expectedRevision:number,visibility:CourseVisibility='public'):Promise<ServerCourse>{
  return courseResult(await request(endpoint(id)+'/publish','POST',{expectedRevision,visibility}));
}
export async function withdrawCourse(id:string,expectedRevision:number):Promise<ServerCourse>{
  return courseResult(await request(endpoint(id)+'/withdraw','POST',{expectedRevision}));
}
export async function deleteCourse(id:string,expectedRevision:number):Promise<boolean>{
  const data=await request(endpoint(id)+'?'+new URLSearchParams({expectedRevision:String(expectedRevision)}),'DELETE');
  if(!data||typeof data!=='object'||!('ok' in data)||data.ok!==true)throw new CourseApiError(502,'Удаление не подтверждено.');
  return true;
}
export async function fetchCourseHistory(id:string,signal?:AbortSignal):Promise<CourseVersion[]>{
  const data=await request(endpoint(id)+'/history','GET',undefined,signal);
  if(!data||typeof data!=='object'||!('versions' in data)||!Array.isArray(data.versions))throw new CourseApiError(502,'История версий не получена.');
  return data.versions as CourseVersion[];
}
export async function rollbackCourse(id:string,expectedRevision:number,targetRevision:number):Promise<ServerCourse>{
  return courseResult(await request(endpoint(id)+'/rollback','POST',{expectedRevision,targetRevision}));
}
