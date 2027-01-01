/** Only deliberately selected learning documents belong in account sync; never credentials, recordings or derived executable output. */
export const PRIVATE_PREFIX = 'spriq_private_v1:';
export const PRIVATE_META = 'spriq_private_sync_meta_v1:';
export const PRIVATE_EDITED = 'spriq:private-study-edited';
export const PRIVATE_REMOTE = 'spriq:private-study-remote';
export const PRIVATE_KINDS = ['attempt','plan','skill','practice-event','review','speaking-practice','digital-progress','notes','flashcards','language'] as const;
const kinds = new Set<string>(PRIVATE_KINDS);
export function privateStudyKey(scope: string, kind: string, id: string): string {
  if (!/^(guest|account:[1-9]\d*)$/.test(scope) || !kinds.has(kind) || !id || id.length > 240 || /[\u0000-\u001f]/u.test(id)) throw Error('Некорректный ключ учебного материала.');
  return PRIVATE_PREFIX + JSON.stringify([scope,kind,id]);
}
export function privateStudyKeys(storage: Pick<Storage,'length'|'key'>, scope: string, kind: string): string[] {
  const keys:string[]=[];
  for(let i=0;i<storage.length;i++) {
    const k=storage.key(i); if (!k?.startsWith(PRIVATE_PREFIX)) continue;
    try {const [s,t,id]=JSON.parse(k.slice(PRIVATE_PREFIX.length)); if(s===scope&&t===kind&&privateStudyKey(s,t,id)===k)keys.push(k);}catch{/* unrecognized record */}
  }
  return keys;
}
export function scopeForKey(key:string):string|null {
  try {
    if(key.startsWith(PRIVATE_PREFIX)){
      const [scope,kind,id]=JSON.parse(key.slice(PRIVATE_PREFIX.length));return privateStudyKey(scope,kind,id)===key?scope:null;
    }
    const p=['spriq_exam_v3:','spriq_language_writing_draft_v1:'].find(x=>key.startsWith(x));
    if(p){const a=JSON.parse(key.slice(p.length)); if(!Array.isArray(a)||a.length!==3||!a.every(x=>typeof x==='string'&&x.length>0&&x.length<=240))return null;
      if(p==='spriq_exam_v3:'&&(!['ege','oge'].includes(a[1])||!(/^(mock|practice):[a-z0-9_]+$|^topics$/).test(a[2])))return null;
      return a[0];
    }
    const scopedMap=['spriq_code_srs_v2:', 'spriq_saved_project_files_v2:', 'spriq_custom_pet_projects_v2:', 'spriq_selected_pet_project_v2:', 'spriq_project_route_v1:', 'spriq_lang_addons_v2:'].find(x=>key.startsWith(x));
    if(scopedMap)return decodeURIComponent(key.slice(scopedMap.length));
    const draft=['spriq_code_draft_v2:', 'spriq_code_mode_v2:'].find(x=>key.startsWith(x));if(draft&&key.length<640){const [s,...rest]=key.slice(draft.length).split(':');return rest.length?decodeURIComponent(s):null;}
  }catch{/* malformed / non-SPRIQ keys are never transferred */}
  return null;
}
export const isImmutableStudyKey=(key:string)=>{try{return key.startsWith(PRIVATE_PREFIX)&&['attempt','practice-event'].includes(JSON.parse(key.slice(PRIVATE_PREFIX.length))[1]);}catch{return false;}};
export function legacyOnlyKey(k:string){return ['spriq_study_notes_v1','spriq_note_flashcards_v1','spriq_en_srs_v1','spriq_en_readings_v1','spriq_en_writings_v1','spriq_english_progress_v1','spriq_en_progress_v1'].includes(k)||/^spriq_lang_(srs|prog)_[a-z]{2}_v1$/.test(k);}
export function accountOrLegacy(scope:string, legacy:string, kind:string, id:string) {return scope==='guest'?legacy:privateStudyKey(scope,kind,id);}
/** Canonical guest files are not ownership evidence; a signed-in learner always starts in a separate namespace. */
export function watchStudyKeys(scope:string,keys:string[],refresh:()=>void):()=>void{
  const match=(e:Event)=>{const d=(e as CustomEvent<{scope:string;keys:string[]}>).detail;if(d?.scope===scope&&d.keys.some(k=>keys.includes(k)))refresh();};
  const storage=(e:StorageEvent)=>{if(e.key&&keys.includes(e.key))refresh();};
  window.addEventListener(PRIVATE_REMOTE,match);window.addEventListener('storage',storage);
  return ()=>{window.removeEventListener(PRIVATE_REMOTE,match);window.removeEventListener('storage',storage);};
}
export function editedStudy(){if(typeof window!=='undefined'&&typeof window.dispatchEvent==='function')window.dispatchEvent(new Event(PRIVATE_EDITED));}
