/** Trusted synthetic postconditions for SQL exercises that change database state.
 * A matching visible SELECT alone is insufficient for mutations and DDL.
 */
const seedState = "SELECT 'attempts',CAST(id AS TEXT),CAST(user_id AS TEXT),module,CAST(score AS TEXT) FROM attempts";
const tableInfo=(name:string)=>"SELECT 'schema',name,UPPER(type),CAST(\"notnull\" AS TEXT),CAST(pk AS TEXT) FROM pragma_table_info('"+name+"')";
const uniqueCols=(name:string)=>"SELECT 'unique',ii.name,CAST(ii.seqno AS TEXT),NULL,NULL FROM pragma_index_list('"+name+"') il JOIN pragma_index_info(il.name) ii WHERE il.\"unique\"=1 AND il.partial=0";
const pack=(queries:string[])=>queries.join('\nUNION ALL\n')+'\nORDER BY 1,2,3,4,5;';
export interface SqlStateContract { postcondition:string; compareVisibleRows:boolean }
export const SQL_STATE_CONTRACTS: Record<string,SqlStateContract> = {
  sql_dml_safe_v2:{compareVisibleRows:true,postcondition:pack([seedState])},
  sql_schema_constraints_v2:{compareVisibleRows:true,postcondition:pack([seedState,tableInfo('lessons'),uniqueCols('lessons'),"SELECT 'lessons',CAST(id AS TEXT),title,NULL,NULL FROM lessons"])},
  sql_indexes:{compareVisibleRows:false,postcondition:pack([seedState,"SELECT 'index',name,CAST(\"unique\" AS TEXT),origin,CAST(partial AS TEXT) FROM pragma_index_list('attempts') WHERE name='idx_attempts_user_score'","SELECT 'column',name,CAST(seqno AS TEXT),CAST(cid AS TEXT),NULL FROM pragma_index_info('idx_attempts_user_score')"])},
  sql_normalization:{compareVisibleRows:false,postcondition:`INSERT OR IGNORE INTO students(id,email,age) VALUES(9001,'valid@example.test',10);
INSERT OR IGNORE INTO students(id,email,age) VALUES(9002,'valid@example.test',20);
INSERT OR IGNORE INTO students(id,email,age) VALUES(9003,'young@example.test',9);
INSERT OR IGNORE INTO students(id,email,age) VALUES(9004,NULL,20);
INSERT OR IGNORE INTO students(id,email,age) VALUES(9005,'adult@example.test',21);
`+pack([seedState,tableInfo('students'),uniqueCols('students'),"SELECT 'students',CAST(id AS TEXT),email,CAST(age AS TEXT),NULL FROM students"])},
  sql_views_triggers:{compareVisibleRows:false,postcondition:`INSERT INTO attempts(id,user_id,module,score) VALUES(9001,999,'sql',96),(9002,999,'sql',40),(9003,999,'math',100);
`+pack([seedState,"SELECT 'object',type,name,NULL,NULL FROM sqlite_schema WHERE name='top_sql'","SELECT 'view',CAST(user_id AS TEXT),CAST(score AS TEXT),NULL,NULL FROM top_sql"])},
  sql_transactions:{compareVisibleRows:true,postcondition:pack([seedState])},
};
function maskedSql(source:string):string {
  // Strings and comments cannot masquerade as top-level ORDER BY or statements.
  return source.replace(/--[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|\x60(?:\x60\x60|[^\x60])*\x60|\[[^\]]*\]/g,match=>' '.repeat(match.length));
}
export function hasTopLevelOrderBy(source:string):boolean {
  const clean=maskedSql(source);
  let depth=0, top='';
  for(const char of clean){if(char==='('){depth++;top+=' ';}else if(char===')'){depth=Math.max(0,depth-1);top+=' ';}else top+=depth===0?char:' ';}
  // Respect ordering only in the final top-level row-producing statement.
  const statements=top.split(';').map(x=>x.trim()).filter(Boolean);
  return /\bORDER\s+BY\b/i.test(statements.at(-1)??'');
}
export function sqlRequiredContext(topicId:string,source:string):string|undefined {
  const clean=maskedSql(source);
  if(topicId==='sql_transactions'&&(!/\bBEGIN\b[\s\S]*\bSELECT\b[\s\S]*\b(COMMIT|END)\b/i.test(clean)))return 'Тема требует явно открыть транзакцию BEGIN и завершить её COMMIT после запроса.';
  if(topicId==='sql_isolation'&&!/(?:--[^\r\n]*\bSERIALIZABLE\b|\/\*[\s\S]*?\bSERIALIZABLE\b[\s\S]*?\*\/)/i.test(source))return 'Добавьте требуемый в условии комментарий об уровне SERIALIZABLE.';
}
export function appendSqlPostcondition(source:string,postcondition:string):string {return source+'\n;\n'+postcondition;}
