import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFullBackup, restoreFullBackup, clearAllSpriqStorage } from '../src/services/backup.ts';
import { LANGUAGE_WRITING_DRAFT_LIMIT, languageWritingDraftKey, readLanguageWritingDraft, writeLanguageWritingDraft } from '../src/services/languageWritingDraft.ts';

function storage(){
  const data=new Map();
  return {get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>void data.set(k,v),removeItem:k=>void data.delete(k)};
}
test('writing drafts are isolated by account, language and prompt, but not accent',()=>{
 const s=storage(),key=languageWritingDraftKey('account:1','en-GB','task');
 assert.equal(key,languageWritingDraftKey('account:1','EN_us','task'));
 assert.notEqual(key,languageWritingDraftKey('guest','en-GB','task'));
 assert.notEqual(key,languageWritingDraftKey('account:2','en-GB','task'));
 assert.notEqual(key,languageWritingDraftKey('account:1','de-DE','task'));
 assert.notEqual(key,languageWritingDraftKey('account:1','en-GB','other'));
 assert.equal(writeLanguageWritingDraft(key,'My own response.',s),true);
 assert.deepEqual(readLanguageWritingDraft(key,s),{text:'My own response.',persisted:true});
 assert.equal(readLanguageWritingDraft(languageWritingDraftKey('account:2','en-GB','task'),s).text,'');
 assert.equal(readLanguageWritingDraft(languageWritingDraftKey('account:1','de-DE','task'),s).text,'');
 assert.equal(writeLanguageWritingDraft(key,'',s),true);
 assert.deepEqual(readLanguageWritingDraft(key,s),{text:'',persisted:true});
});
test('storage denial/limit is reported without falsely saving or overwriting draft',()=>{
 const denied={getItem(){throw new Error('Denied');},setItem(){throw new Error('Quota');},removeItem(){throw new Error('Denied');}};
 assert.deepEqual(readLanguageWritingDraft('k',denied),{text:'',persisted:false});
 assert.equal(writeLanguageWritingDraft('k','draft',denied),false);
 assert.equal(writeLanguageWritingDraft('k','',denied),false);
 const s=storage();writeLanguageWritingDraft('k','previous',s);
 assert.equal(writeLanguageWritingDraft('k','x'.repeat(LANGUAGE_WRITING_DRAFT_LIMIT+1),s),false);
 assert.equal(readLanguageWritingDraft('k',s).text,'previous');
});


test('backup, restore and reset include only the selected account’s language drafts',t=>{
 const old=globalThis.window,s=storage();globalThis.window={localStorage:s};
 t.after(()=>old===undefined?delete globalThis.window:globalThis.window=old);
 const a=languageWritingDraftKey('account:7','en-GB','task');
 const b=languageWritingDraftKey('account:70','en-GB','task');
 const g=languageWritingDraftKey('guest','en-GB','task');
 writeLanguageWritingDraft(a,'Own',s);writeLanguageWritingDraft(b,'Other',s);writeLanguageWritingDraft(g,'Guest',s);
 assert.deepEqual(buildFullBackup(7).entries,{[a]:'Own'});
 assert.deepEqual(buildFullBackup().entries,{[g]:'Guest'});
 const backup=entries=>JSON.stringify({app:'Spriq',version:2,entries});
 assert.equal(restoreFullBackup(backup({[a]:'Updated',[b]:'Wrong account',[g]:'Wrong guest'}),7),1);
 assert.equal(s.getItem(a),'Updated');assert.equal(s.getItem(b),'Other');assert.equal(s.getItem(g),'Guest');
 assert.throws(()=>restoreFullBackup(backup({[a]:'x'.repeat(LANGUAGE_WRITING_DRAFT_LIMIT+1)}),7));
 assert.equal(s.getItem(a),'Updated');
 assert.equal(clearAllSpriqStorage(7),1);
 assert.equal(s.getItem(a),null);assert.equal(s.getItem(b),'Other');assert.equal(s.getItem(g),'Guest');
});
