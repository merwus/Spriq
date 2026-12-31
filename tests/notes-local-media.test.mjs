import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNotesDictationStatus,parseNotesDictationTranscript,transcribeNotesDictation} from '../src/services/notesDictation.ts';
import {parseNotesMediaStatus,noteFileIssue,supportsNotesMediaLanguage,extractNoteMediaText,notesEngineLabel,NOTES_MEDIA_MAX_BYTES} from '../src/services/notesMediaApi.ts';

const status={
 transcription:{available:true,engine:'faster-whisper',model:'whisper-small',localOnly:true,
  formats:['wav','mp3','mp4','webm'],supportedLocales:['auto','ru-RU','en-US','de-DE'],maxBytes:NOTES_MEDIA_MAX_BYTES,maxDurationSeconds:600},
 ocr:{available:true,engine:'tesseract',model:null,localOnly:true,formats:['png','jpg'],supportedLocales:['rus','eng'],maxBytes:NOTES_MEDIA_MAX_BYTES,maxPixels:20_000_000},
};
const wave=new Blob([new Uint8Array(100)],{type:'audio/wav'});
const mockFetch=async(fn,action)=>{
 const original=globalThis.fetch;
 globalThis.fetch=fn;
 try{return await action();}finally{globalThis.fetch=original;}
};
test('notes status admits only local confirmed models; audio/video limits and language are accurate',()=>{
 const valid=parseNotesMediaStatus(status);
 assert.equal(valid.transcription.available,true);
 assert.equal(valid.transcription.maxDurationSeconds,600);
 assert.equal(supportsNotesMediaLanguage(valid.transcription,'ru'),true);
 assert.equal(supportsNotesMediaLanguage(valid.transcription,'en'),true);
 assert.equal(supportsNotesMediaLanguage(valid.transcription,'auto'),true);
 assert.equal(supportsNotesMediaLanguage(valid.transcription,'de'),true);
 assert.equal(parseNotesMediaStatus({...status,transcription:{...status.transcription,available:false,reason:'model_not_installed'}}).transcription.reason,'Локальная модель ещё не установлена.');
 assert.equal(parseNotesMediaStatus({...status,transcription:{...status.transcription,localOnly:false}}).transcription.available,false);
 assert.equal(parseNotesMediaStatus({...status,transcription:{...status.transcription,engine:'cloud'}}).transcription.available,false);
 assert.equal(noteFileIssue(new File([wave],'sample.wav'),'audio',valid),null);
 assert.ok(noteFileIssue(new File([wave],'sample.mp4'),'audio',valid));
 assert.ok(noteFileIssue(new File([],'empty.wav'),'audio',valid));
 assert.equal(notesEngineLabel('local-rules'),'Локальные правила (не ИИ)');
});
test('notes dictation RU/EN status and transcript require actual Vosk and matching base locale',()=>{
 const d=parseNotesDictationStatus({asr:{ru:{available:true,engine:'vosk',model:'vosk-ru'},en:{available:false,engine:'vosk'}},maxRecordingSeconds:20});
 assert.equal(d.maxRecordingSeconds,15);
 assert.equal(d.models['ru-RU'].available,true);
 assert.equal(d.models['en-US'].available,false);
 assert.equal(parseNotesDictationStatus({asr:{ru:{available:true,engine:'external'}},maxRecordingSeconds:10}).models['ru-RU'].available,false);
 const text={engine:'vosk',locale:'ru-RU',transcript:'Локальный текст',words:[],confidence:.93};
 assert.deepEqual(parseNotesDictationTranscript(text,'ru-RU'),{engine:'vosk',locale:'ru-RU',transcript:'Локальный текст',confidence:.93});
 assert.throws(()=>parseNotesDictationTranscript({...text,engine:'fake'},'ru-RU'));
 assert.throws(()=>parseNotesDictationTranscript(text,'en-US'));
});
test('dictation sends WAV only to same-origin Vosk, cancelled request does not send audio',async()=>{
 const result=await mockFetch(async(url,options)=>{
   assert.equal(url,'/api/speech/transcribe?locale=ru');assert.equal(options.method,'POST');
   assert.equal(options.headers['Content-Type'],'audio/wav');assert.equal(options.body,wave);assert.equal(options.credentials,'same-origin');
   return Response.json({engine:'vosk',locale:'ru-RU',transcript:'Проверка',words:[],confidence:.9});
 },()=>transcribeNotesDictation('ru-RU',wave));
 assert.equal(result.transcript,'Проверка');
 const controller=new AbortController();controller.abort();
 await mockFetch(()=>{throw Error('must not fetch')},()=>assert.rejects(transcribeNotesDictation('ru-RU',wave,controller.signal),{name:'AbortError'}));
});
test('file extraction sends chosen language and extraction-only flag, not existing transcript or fake generated note',async()=>{
 const file=new File([wave],'lesson.wav');
 const result=await mockFetch(async(url,options)=>{
   assert.equal(url,'/api/notes/from-media');assert.equal(options.method,'POST');
   assert.equal(options.body.get('language'),'ru');
   assert.equal(options.body.get('transcribeOnly'),'true');
   assert.equal(options.body.get('transcript'),'');
   assert.equal(options.body.get('file').name,'lesson.wav');
   return Response.json({title:'Лекция',engine:'faster-whisper',sourceKind:'audio',sourceName:'lesson.wav',model:'whisper-small',extractedText:'Реальная расшифровка',markdown:'',cards:[],warnings:[],durationSeconds:8});
 },()=>extractNoteMediaText({file,sourceKind:'audio',language:'ru'}));
 assert.equal(result.extractedText,'Реальная расшифровка');
 assert.equal(result.engine,'faster-whisper');assert.equal(result.durationSeconds,8);
 await mockFetch(async()=>Response.json({engine:'local-rules',sourceKind:'audio',extractedText:'fake'}),()=>assert.rejects(extractNoteMediaText({file,sourceKind:'audio',language:'en'}),/подтверждённую расшифровку/));
 await mockFetch(async()=>Response.json({detail:{message:'Модель не установлена'}},{status:503}),()=>assert.rejects(extractNoteMediaText({file,sourceKind:'audio',language:'auto'}),/Модель не установлена/));
});
