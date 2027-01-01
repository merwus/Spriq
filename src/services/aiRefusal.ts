/** A policy refusal is a completed decision, not a network failure. Never echo user/model text in refusal messages. */
export type AiRefusalReason = 'unsafe' | 'unclear' | 'off_topic' | 'other';
const COPY: Record<AiRefusalReason,string> = {
  unsafe: 'Не могу помочь с запросом, который может причинить вред. Переформулируйте его, например спросите о безопасном применении или профилактике.',
  unclear: 'Не удалось понять запрос. Укажите тему и напишите, что именно хотите узнать или потренировать.',
  off_topic: 'Этот запрос не относится к выбранному занятию. Задайте вопрос по теме или выберите другое занятие.',
  other: 'Не могу выполнить этот запрос. Переформулируйте его как учебную задачу.',
};
export class AiRefusalError extends Error {
  readonly code='ai_refused';
  readonly reason:AiRefusalReason;
  constructor(reason:AiRefusalReason,selfHarmSupport=false){super(reason==='unsafe'&&selfHarmSupport?'Не могу подсказывать, как причинить себе вред. Если сейчас есть опасность, обратитесь в местную экстренную службу или позовите человека рядом, которому доверяете.':COPY[reason]);this.name='AiRefusalError';this.reason=reason;}
}
export const isAiRefusalError=(error:unknown):error is AiRefusalError=>error instanceof AiRefusalError;
const record=(o:unknown):o is Record<string,unknown>=>!!o&&typeof o==='object'&&!Array.isArray(o);
export function readAiRefusal(payload:unknown):AiRefusalError|null{
  const detail=record(payload)&&record(payload.detail)?payload.detail:payload;
  if(!record(detail)||detail.code!=='ai_refused')return null;
  const r=detail.reason;
  return new AiRefusalError(r==='unsafe'||r==='unclear'||r==='off_topic'?r:'other',detail.support==='self_harm');
}
/** Only failed responses are JSON-decoded. The original body remains usable by endpoint-specific handlers. */
export async function throwIfAiRefusal(response:Response):Promise<void>{
  if(response.ok)return;
  const refusal=readAiRefusal(await response.clone().json().catch(()=>null));
  if(refusal)throw refusal;
}
