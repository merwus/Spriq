import { lazy,Suspense,useEffect,useId,useRef,useState } from 'react';
import { ChevronDown,ChevronRight,FileCode2,Folder,FolderPlus,FilePlus2,Pencil,PanelLeft,Trash2 } from 'lucide-react';
import { baseName, parentPath, createInterviewPath, editInterviewFile, initialInterviewWorkspace, missingInterviewPaths,
  removeInterviewPath, renameInterviewPath, workspaceDirectories, INTERVIEW_FILE_LIMIT, INTERVIEW_FOLDER_LIMIT,
  type InterviewWorkspaceState,type InterviewWorkspaceSpec } from '../../services/interviewWorkspace';
import './InterviewWorkspace.css';
const Editor=lazy(()=>import('../CodeEditor').then(m=>({default:m.CodeEditor})));
type Operation='file'|'folder'|'rename'|'delete';
export function InterviewWorkspace({q,state,update,locked,onRun,manual=false}:{q:InterviewWorkspaceSpec;state?:InterviewWorkspaceState;update:(x:InterviewWorkspaceState)=>void;locked:boolean;onRun:()=>void;manual?:boolean}) {
  const value=state??initialInterviewWorkspace(q);
  const folders=workspaceDirectories(value);
  const filesPanelId=useId();
  const [filesOpen,setFilesOpen]=useState(()=>!window.matchMedia('(max-width:620px)').matches);
  const filesToggle=useRef<HTMLButtonElement>(null);
  const [picked,setPicked]=useState<string|null>(()=>value.activePath);
  const [readPath,setReadPath]=useState<string|null>(()=>value.activePath);
  const [collapsed,setCollapsed]=useState<string[]>([]);
  const [op,setOp]=useState<Operation|null>(null),[path,setPath]=useState(''),[notice,setNotice]=useState('');
  const [editorRevision,setEditorRevision]=useState(0);
  const formInput=useRef<HTMLInputElement>(null),newFileButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(op&&op!=='delete')formInput.current?.focus();},[op]);
  useEffect(()=>{if(locked){setOp(null);setReadPath(value.activePath);}},[locked,value.activePath]);
  const activeFile=value.files.find(f=>f.path===(locked?readPath:value.activePath))??value.files[0];
  const missing=missingInterviewPaths(q,value), pickedFolder=Boolean(picked&&folders.includes(picked));
  const selectFile=(p:string)=>{setPicked(p);setReadPath(p);if(!locked)update({...value,activePath:p});};
  function begin(next:Operation){
    const folder=pickedFolder?picked!:picked?parentPath(picked):'';
    setNotice('');setOp(next);setPath(next==='rename'?picked??'':folder?folder+'/':'');
  }
  function close(){setOp(null);setPath('');newFileButton.current?.focus();}
  function commit(){
    if(locked||!op)return;
    const name=path.trim();
    const next=op==='delete'&&picked?removeInterviewPath(value,picked):op==='rename'&&picked?renameInterviewPath(value,picked,name):
      op==='file'||op==='folder'?createInterviewPath(value,name,op==='folder'):null;
    if(!next){setNotice('Путь занят или недопустим. Используйте относительный путь из букв, цифр, _, -, точки и /; проверьте лимиты.');return;}
    setNotice(op==='rename'?'Путь изменён. При необходимости исправьте относительные импорты.':'');
    if(op==='delete')setPicked(next.activePath);
    else {setPicked(name);setCollapsed(c=>c.filter(f=>!name.startsWith(f+'/')&&f!==name));}
    setReadPath(next.activePath);update(next);close();
  }
  function tree(parent:string){
    const dirs=folders.filter(f=>parentPath(f)===parent);
    const files=value.files.filter(f=>parentPath(f.path)===parent).sort((a,b)=>a.path.localeCompare(b.path));
    return <ul className="ivw-tree-list">{dirs.map(dir=>{
      const shut=collapsed.includes(dir);
      return <li key={'dir:'+dir}><button type="button" className={'ivw-tree-row'+(picked===dir?' selected':'')} aria-label={'Папка '+dir} aria-expanded={!shut} onClick={()=>{setPicked(dir);setCollapsed(prev=>prev.includes(dir)?prev.filter(x=>x!==dir):[...prev,dir]);}}>{shut?<ChevronRight size={13}/>:<ChevronDown size={13}/>}<Folder size={15}/><span>{baseName(dir)}</span></button>{!shut&&tree(dir)}</li>;})}
      {files.map(file=><li key={file.path}><button type="button" className={'ivw-tree-row'+(activeFile?.path===file.path?' active':'')} aria-label={'Файл '+file.path} aria-current={activeFile?.path===file.path?'true':undefined} onClick={()=>selectFile(file.path)}><FileCode2 size={15}/><span>{baseName(file.path)}</span>{q.workspace?.entryPath===file.path&&<small>вход</small>}</button></li>)}</ul>;
  }
  const changeCode=(code:string)=>{
    if(!activeFile||locked)return;
    const next=editInterviewFile(value,activeFile.path,code);update(next.state);
    if(next.truncated){setNotice('Достигнут лимит текста файла или проекта. Лишний текст не сохранён.');setEditorRevision(n=>n+1);}
  };
  const pathLang=activeFile?.path.endsWith('.ts')||activeFile?.path.endsWith('.tsx')?'typescript':activeFile?.path.endsWith('.py')?'python':activeFile?.path.endsWith('.js')?'javascript':q.lang;
  return <section className="ivw-workspace" aria-label="Учебная среда разработки">
    <div className="ivw-meta"><div><strong>Проект</strong> <span>· {q.lang}</span></div>
      <button ref={filesToggle} type="button" className="btn btn-ghost btn-sm ivw-files-toggle" aria-expanded={filesOpen} aria-controls={filesPanelId} onClick={()=>setFilesOpen(open=>!open)}><PanelLeft size={16}/> <span>Файлы</span><small>{value.files.length}/{INTERVIEW_FILE_LIMIT}</small>{filesOpen?<ChevronDown size={14}/>:<ChevronRight size={14}/>}</button>
    </div>
    <div className={'ivw-body'+(filesOpen?'':' ivw-files-closed')}>
      <aside id={filesPanelId} className="ivw-sidebar" hidden={!filesOpen} aria-label="Файлы проекта" onKeyDown={event=>{
        if(event.key==='Escape'&&!op&&!event.defaultPrevented){event.preventDefault();setFilesOpen(false);filesToggle.current?.focus();}
      }}>
        {!locked&&<div className="ivw-toolbar"><button ref={newFileButton} type="button" className="btn btn-ghost btn-sm" aria-label="Новый файл" onClick={()=>begin('file')} disabled={value.files.length>=INTERVIEW_FILE_LIMIT}><FilePlus2 size={15}/>Файл</button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Новая папка" onClick={()=>begin('folder')} disabled={folders.length>=INTERVIEW_FOLDER_LIMIT}><FolderPlus size={15}/>Папка</button></div>}
        {op&&op!=='delete'&&<form className="ivw-form" onSubmit={e=>{e.preventDefault();commit();}}><label>{op==='rename'?'Новый путь':op==='folder'?'Путь папки':'Путь файла'}<input ref={formInput} className="input mono" value={path} maxLength={120} placeholder={op==='folder'?'src/utils':'src/utils.js'} onChange={e=>setPath(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close();}}}/></label>
          <div className="ivw-toolbar"><button type="submit" className="btn btn-primary btn-sm"> {op==='rename'?'Сохранить':'Создать'}</button><button type="button" className="btn btn-secondary btn-sm" onClick={close}>Отмена</button></div>{notice&&<p role="status">{notice}</p>}</form>}
        {tree('')}
        {!folders.length&&!value.files.length&&<p className="iv-muted">Пока нет файлов.</p>}
        {!locked&&picked&&(value.files.some(f=>f.path===picked)||pickedFolder)&&<div className="ivw-picked"><small>{picked}</small><div className="ivw-toolbar"><button type="button" className="btn btn-ghost btn-sm" aria-label={'Переименовать '+picked} onClick={()=>begin('rename')}><Pencil size={14}/></button><button type="button" className="btn btn-ghost btn-sm" aria-label={'Удалить '+picked} onClick={()=>begin('delete')}><Trash2 size={14}/></button></div></div>}
        {op==='delete'&&<div className="ivw-form" role="group" aria-label="Подтверждение удаления"><p>Удалить «{picked}»{pickedFolder?' и всё содержимое папки':''}? Код в этих файлах будет потерян.</p><div className="ivw-toolbar"><button type="button" className="btn btn-secondary btn-sm" onClick={commit}>Удалить</button><button type="button" className="btn btn-ghost btn-sm" onClick={close}>Отмена</button></div></div>}
      </aside>
      <div className="ivw-main">
        <div className="ivw-file-head mono">{activeFile?activeFile.path:'Откройте или создайте файл'}</div>
        {activeFile?locked?<pre tabIndex={0} aria-label={'Код '+activeFile.path}>{activeFile.code||' '}</pre>:<Suspense fallback={<p role="status">Открываем редактор…</p>}><Editor key={editorRevision} documentKey={q.id+'/'+activeFile.path} lang={pathLang} value={activeFile.code} onChange={changeCode} minHeight={226} onRun={manual?undefined:onRun}/></Suspense>:<p className="ivw-empty iv-muted">Создайте файл с относительным путём, например src/main.js.</p>}
      </div>
    </div>
    <div className="ivw-check"><small>Точка входа: <code>{q.workspace?.entryPath}</code>. Папки и файлы виртуальные, на вашем устройстве не создаются.</small>
      {missing.length>0?<p role="status">{manual?'Для самопроверки создайте:':'Для зачёта создайте:'} {missing.map(x=><code key={x}>{x} </code>)}</p>:<small>{manual?'Файлы готовы для самопроверки. Компиляция этого языка здесь не выполняется.':'Готово к запуску с текущими файлами. Ctrl/⌘ + Enter — пробный запуск без оценки.'}</small>}
      {notice&&!op&&<p role="status">{notice}</p>}</div>
  </section>;
}
