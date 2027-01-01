/** Alternate interview fixtures contain data only, not executable learner SQL.
 * A case replaces the fixed attempts dataset, which already has its schema.
 * Canonical SQL is reconstructed after validation, not concatenated verbatim.
 */
export interface SqlSandboxCase { name:string;seed:string }
export const SQL_CASE_LIMIT=4;
const MAX_ROWS=100, MAX_SEED_LENGTH=8192;
const DELETE=/^\s*DELETE\s+FROM\s+attempts\s*;\s*/i;
const INSERT=/^INSERT\s+INTO\s+attempts\s*\(\s*id\s*,\s*user_id\s*,\s*module\s*,\s*score\s*\)\s+VALUES\s*/i;
const ROW=/^\(\s*(-?\d{1,10})\s*,\s*(-?\d{1,10})\s*,\s*'([a-zA-Z0-9_-]{1,32})'\s*,\s*(-?\d{1,10})\s*\)\s*/;
const INTEGER_MIN=-2147483648,INTEGER_MAX=2147483647;
export function canonicalSqlCaseSeed(seed:unknown):string|null {
  if(typeof seed!=='string'||seed.length>MAX_SEED_LENGTH||!DELETE.test(seed))return null;
  let rest=seed.replace(DELETE,'');
  if(!rest)return 'DELETE FROM attempts;';
  if(!INSERT.test(rest))return null;
  rest=rest.replace(INSERT,'');
  const ids=new Set<number>(), rows:string[]=[];
  for(;;){
    const row=ROW.exec(rest);if(!row||rows.length>=MAX_ROWS)return null;
    const id=Number(row[1]), user=Number(row[2]), score=Number(row[4]);
    if([id,user,score].some(n=>!Number.isInteger(n)||n<INTEGER_MIN||n>INTEGER_MAX)||ids.has(id))return null;
    ids.add(id);rows.push(`(${id},${user},'${row[3]}',${score})`);
    rest=rest.slice(row[0].length);
    if(/^;\s*$/.test(rest))break;
    if(!/^,\s*/.test(rest))return null;
    rest=rest.replace(/^,\s*/,'');
  }
  return 'DELETE FROM attempts; INSERT INTO attempts (id,user_id,module,score) VALUES '+rows.join(',')+';';
}
export function normalizeSqlCases(cases:unknown):SqlSandboxCase[]|null {
  if(!Array.isArray(cases)||!cases.length||cases.length>SQL_CASE_LIMIT)return null;
  const normalized:SqlSandboxCase[]=[],names=new Set(['Основной набор']),seeds=new Set<string>();
  for(const item of cases) {
    if(!item||typeof item!=='object'||typeof item.name!=='string'||!item.name.trim()||item.name.length>120)return null;
    const name=item.name.trim(),seed=canonicalSqlCaseSeed(item.seed);
    if(seed===null||seeds.has(seed)||names.has(name))return null;
    seeds.add(seed);names.add(name);normalized.push({name,seed});
  }
  return normalized;
}
