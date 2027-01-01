import type { InterviewCodeQ } from '../data/interviewCatalog.ts';
export type InterviewWorkspaceSpec={id:string;lang:string;workspace?:InterviewCodeQ['workspace']};

export interface InterviewWorkspaceDocument { path:string;code:string }
export interface InterviewWorkspaceState { files:InterviewWorkspaceDocument[];folders:string[];activePath:string|null }
export const INTERVIEW_FILE_LIMIT=24;
export const INTERVIEW_FOLDER_LIMIT=32;
export const INTERVIEW_FILE_CHARS=32000;
export const INTERVIEW_PROJECT_CHARS=160000;
export const parentPath=(path:string)=>path.includes('/')?path.slice(0,path.lastIndexOf('/')):'';
export const baseName=(path:string)=>path.slice(path.lastIndexOf('/')+1);
const record=(x:unknown):x is Record<string,unknown>=>Boolean(x&&typeof x==='object'&&!Array.isArray(x));
export function validInterviewPath(path:unknown):path is string {
  return typeof path==='string'&&path.length>0&&path.length<=120&&path.split('/').length<=8&&
    path.split('/').every(part=>/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}$/.test(part)&&!part.endsWith('.')&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));
}
export function workspaceDirectories(state:Pick<InterviewWorkspaceState,'files'|'folders'>):string[] {
  const dirs=new Set<string>();
  for(const p of [...state.folders,...state.files.map(f=>parentPath(f.path))]){
    let path=p;while(path){dirs.add(path);path=parentPath(path);}
  }
  return [...dirs].sort();
}
export function validateInterviewWorkspace(value:unknown):InterviewWorkspaceState|null {
  if(!record(value)||!Array.isArray(value.files)||!Array.isArray(value.folders)||value.files.length>INTERVIEW_FILE_LIMIT||value.folders.length>INTERVIEW_FOLDER_LIMIT)return null;
  const files:InterviewWorkspaceDocument[]=[],folders:string[]=[];
  let chars=0; const paths=new Map<string,string>();
  for(const f of value.files){
    if(!record(f)||!validInterviewPath(f.path)||typeof f.code!=='string'||f.code.length>INTERVIEW_FILE_CHARS)return null;
    chars+=f.code.length;if(chars>INTERVIEW_PROJECT_CHARS||paths.has(f.path.toLowerCase()))return null;
    files.push({path:f.path,code:f.code});paths.set(f.path.toLowerCase(),f.path);
  }
  const explicit=new Set<string>();
  for(const path of value.folders){
    if(!validInterviewPath(path)||explicit.has(path.toLowerCase()))return null;
    explicit.add(path.toLowerCase());folders.push(path);
  }
  const dirs=workspaceDirectories({files,folders});
  if(dirs.length>INTERVIEW_FOLDER_LIMIT)return null;
  const allDirs=new Set<string>();
  for(const dir of dirs){
    const lower=dir.toLowerCase();if(paths.has(lower)||allDirs.has(lower))return null;allDirs.add(lower);
  }
  const activePath=typeof value.activePath==='string'&&files.some(f=>f.path===value.activePath)?value.activePath:files[0]?.path??null;
  return {files,folders:dirs,activePath};
}
/** Start with authored files only. Missing required paths are intentional tasks. */
export function initialInterviewWorkspace(q:Pick<InterviewWorkspaceSpec,'workspace'>):InterviewWorkspaceState {
  return validateInterviewWorkspace({files:q.workspace?.starterFiles??[],folders:[],activePath:q.workspace?.entryPath??null})??{files:[],folders:[],activePath:null};
}
export function missingInterviewPaths(q:Pick<InterviewWorkspaceSpec,'workspace'>,state:InterviewWorkspaceState):string[] {
  if(!q.workspace)return [];
  return [...new Set([q.workspace.entryPath,...q.workspace.requiredPaths])].filter(path=>!state.files.some(f=>f.path===path));
}
export function interviewWorkspaceComplete(q:Pick<InterviewWorkspaceSpec,'workspace'>,state:InterviewWorkspaceState):boolean {
  return Boolean(q.workspace&&validateInterviewWorkspace(state)&&validInterviewPath(q.workspace.entryPath)&&
    q.workspace.requiredPaths.every(validInterviewPath)&&missingInterviewPaths(q,state).length===0);
}
export function interviewWorkspaceSampleRunnable(q:InterviewWorkspaceSpec,state:InterviewWorkspaceState):boolean {
  return Boolean(q.workspace&&['javascript','typescript','python'].includes(q.lang)&&validateInterviewWorkspace(state)&&validInterviewPath(q.workspace.entryPath)&&state.files.some(f=>f.path===q.workspace?.entryPath));
}
export function interviewWorkspaceRunnable(q:InterviewWorkspaceSpec,state:InterviewWorkspaceState):boolean {
  return ['javascript','typescript','python'].includes(q.lang)&&interviewWorkspaceComplete(q,state);
}
export function createInterviewPath(state:InterviewWorkspaceState,path:string,directory=false):InterviewWorkspaceState|null {
  if(!validInterviewPath(path)||state.files.some(f=>f.path.toLowerCase()===path.toLowerCase())||workspaceDirectories(state).some(d=>d.toLowerCase()===path.toLowerCase()))return null;
  return validateInterviewWorkspace(directory?{...state,folders:[...state.folders,path]}:{...state,files:[...state.files,{path,code:''}],activePath:path});
}
export function removeInterviewPath(state:InterviewWorkspaceState,path:string):InterviewWorkspaceState {
  const inside=(p:string)=>p===path||p.startsWith(path+'/'), files=state.files.filter(f=>!inside(f.path)),folders=state.folders.filter(f=>!inside(f));
  return {...state,files,folders,activePath:state.activePath&&inside(state.activePath)?files[0]?.path??null:state.activePath};
}
export function renameInterviewPath(state:InterviewWorkspaceState,from:string,to:string):InterviewWorkspaceState|null {
  if(!validInterviewPath(to)||from===to||to.startsWith(from+'/'))return null;
  const file=state.files.some(f=>f.path===from),folder=workspaceDirectories(state).includes(from);
  if(!file&&!folder)return null;
  if(state.files.some(f=>f.path!==from&&f.path.toLowerCase()===to.toLowerCase())||workspaceDirectories(state).some(d=>d!==from&&d.toLowerCase()===to.toLowerCase()))return null;
  const replace=(p:string)=>p===from||p.startsWith(from+'/')?to+p.slice(from.length):p;
  return validateInterviewWorkspace({files:state.files.map(f=>({...f,path:replace(f.path)})),
    folders:state.folders.map(replace),activePath:state.activePath?replace(state.activePath):null});
}
export function editInterviewFile(state:InterviewWorkspaceState,path:string,code:string):{state:InterviewWorkspaceState;truncated:boolean} {
  const other=state.files.reduce((sum,f)=>sum+(f.path!==path?f.code.length:0),0), text=code.slice(0,Math.max(0,Math.min(INTERVIEW_FILE_CHARS,INTERVIEW_PROJECT_CHARS-other)));
  return {state:{...state,files:state.files.map(f=>f.path===path?{...f,code:text}:f)},truncated:text.length!==code.length};
}
