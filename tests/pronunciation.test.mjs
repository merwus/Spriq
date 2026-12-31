import test from 'node:test';
import assert from 'node:assert/strict';
import {
  baseSpeechLocale, pronunciationTokens, comparePronunciation, assessPronunciation, emptyPracticeResult,
} from '../src/services/pronunciationFeedback.ts';
import { resampleMono, encodePcm16Wav, PRONUNCIATION_SAMPLE_RATE } from '../src/services/pronunciationRecorder.ts';

function speech(transcript, confidence=.9, wordConfidence=.9){
 return {transcript,confidence,words:transcript.split(/\s+/).filter(Boolean).map(text=>({text,start:0,end:.3,confidence:wordConfidence})),engine:'vosk',locale:'en-US'};
}
test('recognition normalization keeps diacritics and lexical differences, Chinese spacing and punctuation are harmless',()=>{
 assert.equal(baseSpeechLocale('en-GB'),'en');assert.equal(baseSpeechLocale('zh_CN'),'zh');assert.equal(baseSpeechLocale('ja-JP'),null);
 assert.deepEqual(pronunciationTokens('HÉLÈNE !','fr-FR'),['hélène']);
 assert.equal(comparePronunciation('Das ist sehr schön.','DAS IST SEHR SCHÖN','de-DE').exact,true);
 assert.equal(comparePronunciation('Das ist schön','das ist schon','de-DE').exact,false);
 assert.equal(comparePronunciation('sí, mañana','si mañana','es-ES').exact,false);
 assert.equal(comparePronunciation('café','cafe','fr-FR').exact,false);
 assert.equal(comparePronunciation('café','cafe\u0301','fr-FR').exact,true);
 assert.equal(comparePronunciation('Straße','Strasse','de-DE').exact,false);
 assert.equal(comparePronunciation('we\'re','were','en-US').exact,false);
 assert.equal(comparePronunciation('你好，世界','你 好 世 界','zh-CN').exact,true);
 assert.equal(comparePronunciation('你好，世界','你 好 世 戒','zh-CN').exact,false);
});
test('ordered LCS identifies omitted and extra words/repetitions without false match',()=>{
 const diff=comparePronunciation('we go home now','we go to school now','en-GB');
 assert.deepEqual(diff.matched,['we','go','now']);assert.deepEqual(diff.missing,['home']);assert.deepEqual(diff.extra,['to','school']);assert.equal(diff.exact,false);
 assert.equal(comparePronunciation('go go now','go now','en').exact,false);
 assert.equal(comparePronunciation('one two','two one','en').exact,false);
 assert.equal(comparePronunciation('','anything','en').exact,false);
});
test('only exact and sufficiently confident recognition earns matched; no speech/skip do not',()=>{
 const target='Good morning';
 assert.equal(assessPronunciation(target,'en-US',speech('good morning')).outcome,'matched');
 assert.equal(assessPronunciation(target,'en-US',speech('good evening')).outcome,'different');
 assert.equal(assessPronunciation(target,'en-US',speech('good morning',.71)).outcome,'uncertain');
 assert.equal(assessPronunciation(target,'en-US',speech('good morning',.9,.59)).outcome,'uncertain');
 assert.equal(assessPronunciation(target,'en-US',speech('good morning',null)).outcome,'uncertain');
 assert.equal(assessPronunciation(target,'en-US',{...speech('good morning'),words:[]}).outcome,'uncertain');
 assert.equal(assessPronunciation(target,'en-US',speech('')).outcome,'no-speech');
 const chinese=assessPronunciation('你好','zh-CN',{...speech('你 好'),locale:'zh-CN'});
 assert.equal(chinese.outcome,'matched');assert.equal(chinese.locale,'zh-CN');
 assert.equal(emptyPracticeResult(target,'en-US','skipped','manual-skip').outcome,'skipped');
});
test('mono resampler produces 16kHz lengths, preserves DC and filters alternating high frequency',()=>{
 assert.equal(PRONUNCIATION_SAMPLE_RATE,16000);
 const dc=new Float32Array(48000).fill(.25),down=resampleMono(dc,48000);
 assert.equal(down.length,16000);assert.ok(down.every(v=>Math.abs(v-.25)<1e-6));
 const alternating=Float32Array.from({length:32000},(_,i)=>i%2?1:-1);
 assert.ok(resampleMono(alternating,32000).every(x=>Math.abs(x)<1e-6));
 assert.equal(resampleMono(new Float32Array(44100),44100).length,16000);
 assert.equal(resampleMono(new Float32Array(8000),8000).length,16000);
});
test('WAV has RIFF PCM signed-16 mono header and correctly clips invalid/overflow input',()=>{
 const raw=encodePcm16Wav(new Float32Array([-2,-1,-.5,0,.5,1,2,NaN])),v=new DataView(raw),str=(o,l)=>String.fromCharCode(...new Uint8Array(raw,o,l));
 assert.equal(str(0,4),'RIFF');assert.equal(str(8,4),'WAVE');assert.equal(str(12,4),'fmt ');assert.equal(str(36,4),'data');
 assert.equal(v.getUint32(4,true),raw.byteLength-8);assert.equal(v.getUint16(20,true),1);assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(24,true),16000);assert.equal(v.getUint32(28,true),32000);assert.equal(v.getUint16(32,true),2);assert.equal(v.getUint16(34,true),16);
 assert.equal(v.getUint32(40,true),16);
 assert.deepEqual(Array.from({length:8},(_,i)=>v.getInt16(44+i*2,true)),[-32768,-32768,-16384,0,16384,32767,32767,0]);
});
