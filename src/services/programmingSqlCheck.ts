import type { ProgTopic } from '../data/programmingCurriculum';
import { SQL_STATE_CONTRACTS, appendSqlPostcondition, hasTopLevelOrderBy, sqlRequiredContext } from '../data/programmingSqlContracts';
import { runSqlTask, type SqlRunResult } from './sqlRunner';

/** Every query runs against its own fresh synthetic database in the SQL worker. */
export async function checkProgrammingSql(code:string,topic:ProgTopic,signal?:AbortSignal):Promise<SqlRunResult> {
  const state=SQL_STATE_CONTRACTS[topic.id];
  let visible:SqlRunResult|undefined;
  if (!state || state.compareVisibleRows) {
    visible=await runSqlTask(code,topic.solutionCode,hasTopLevelOrderBy(topic.solutionCode),{signal});
    if(!visible.ok || visible.matchesExpected!==true)return visible;
    const context=sqlRequiredContext(topic.id,code);
    if(context)return {...visible,matchesExpected:false,verificationNote:context};
  }
  if(!state)return visible!;
  const verified=await runSqlTask(appendSqlPostcondition(code,state.postcondition),appendSqlPostcondition(topic.solutionCode,state.postcondition),true,{signal});
  if(verified.verification!=='executed'||verified.referenceError)return {...(visible??verified),verification:verified.verification,matchesExpected:undefined,referenceError:verified.referenceError,verificationNote:verified.error||verified.referenceError||'Проверка состояния базы недоступна.'};
  if(!verified.ok||verified.matchesExpected!==true)return {...(visible??verified),matchesExpected:false,verificationNote:'Состояние базы или ограничения отличаются от эталона. '+(verified.error??'Сверьте все изменённые строки, индексы и схему.')};
  return {...(visible??verified),matchesExpected:true,verificationNote:'Проверены '+(visible?'и строки выборки, и ':'')+'фактические изменения учебной базы и её ограничения.'};
}
