import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGE_WRITING_DRAFT_LIMIT, languageWritingDraftKey, readLanguageWritingDraft, writeLanguageWritingDraft } from '../src/services/languageWritingDraft.ts';

function storage(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>void data.set(k,v),removeItem:k=>void data.delete(k)};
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
