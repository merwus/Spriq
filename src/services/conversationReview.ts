import {TALK_CARDS,correction,type TalkCard} from '../data/conversationCards.ts';
import {privateStudyKey} from './privateStudyKey.ts';

export const phraseLanguage=(locale:string)=>locale.toLowerCase().split('-')[0];
export const DAY=86_400_000;
export interface ReviewExample {quote:string;card:TalkCard;better:string}
export function reviewExamples(locale:string,confirmed:readonly string[]):ReviewExample[]{
  const cards=TALK_CARDS.filter(c=>c.language===phraseLanguage(locale)),items:ReviewExample[]=[];
  // Exact sentence, not a match in quoted explanations or in surrounding unrelated text.
  for(const turn of confirmed.slice(-8)){
    for(const sentence of turn.normalize('NFC').split(/[.!?。！？\n]+/u)){
      const quote=sentence.trim();if(!quote||quote.length>120)continue;
      for(const card of cards){
        if(!card.pattern.test(quote)||items.some(x=>x.card.id===card.id))continue;
        items.push({quote,card,better:correction(card,quote)});
      }
    }
  }
  return items.sort((a,b)=>Number(b.card.error)-Number(a.card.error)).slice(0,3);
}

export interface PhraseRecord {v:1;cardId:string;dueAt:number;round:number;attempts:number;lastAt:number}
export const phraseKey=(scope:string,id:string)=>privateStudyKey(scope,'speaking-practice',id);
const positiveInt=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
function parse(raw:string,id:string):PhraseRecord{
  const x:PhraseRecord=JSON.parse(raw);
  if(!x||x.v!==1||x.cardId!==id||!positiveInt(x.dueAt)||!positiveInt(x.round)||!positiveInt(x.attempts)||!positiveInt(x.lastAt))throw Error('Не удалось прочитать сохранённое повторение.');
  return x;
}
export function phraseQueue(scope:string,locale:string,storage:Pick<Storage,'getItem'>=localStorage):PhraseRecord[]{
  return TALK_CARDS.filter(c=>c.language===phraseLanguage(locale)).flatMap(c=>{
    const v=storage.getItem(phraseKey(scope,c.id));return v?[parse(v,c.id)]:[];
  }).sort((a,b)=>a.dueAt-b.dueAt);
}
export function savePhrase(scope:string,id:string,storage:Storage=localStorage,now=Date.now()):PhraseRecord{
  if(!TALK_CARDS.some(c=>c.id===id))throw Error('Неизвестный материал.');
  const key=phraseKey(scope,id),previous=storage.getItem(key);if(previous)return parse(previous,id);
  const rec:PhraseRecord={v:1,cardId:id,dueAt:now,round:0,attempts:0,lastAt:0};
  storage.setItem(key,JSON.stringify(rec));return rec;
}
export function answerMatches(input:string,keys:string):boolean{
  const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/’/g,"'").replace(/\s+/gu,' ').replace(/[.!?。！？]+$/gu,'');
  return !!norm(input)&&keys.split('|').some(k=>norm(k)===norm(input));
}
export function checkPhrase(scope:string,record:PhraseRecord,input:string,storage:Storage=localStorage,now=Date.now()){
  const key=phraseKey(scope,record.cardId),raw=storage.getItem(key);
  if(!raw)throw Error('Карточка уже удалена.');
  const fresh=parse(raw,record.cardId);
  if(fresh.attempts!==record.attempts||fresh.lastAt!==record.lastAt)throw Error('Повторение изменилось в другом окне. Обновите список.');
  const card=TALK_CARDS.find(x=>x.id===record.cardId)!;
  const pair=card.practice[fresh.round%card.practice.length],correct=answerMatches(input,pair[1]);
  // New situations after successful *scheduled* checks, not multiple clicks today.
  const scheduled=now>=fresh.dueAt;
  const round=fresh.round+(correct&&scheduled?1:0);
  const dueAt=correct?(scheduled?now+DAY*([1,3,7][Math.min(2,fresh.round)]):fresh.dueAt):now+DAY;
  storage.setItem(key,JSON.stringify({...fresh,round,attempts:fresh.attempts+1,dueAt,lastAt:now}));
  return {correct,key:pair[1].split('|')[0],dueAt};
}

export function hasDuePhrase(scope:string,locale:string){try{return phraseQueue(scope,locale).some(r=>r.dueAt<=Date.now());}catch{return false;}}
