// Independent executable answers for the catalog contract; these never enter the learner bundle.
export const solutions = {
  it_python_unique:'def unique_ids(ids):\n    return list(dict.fromkeys(ids))',
  it_python_runs:'from itertools import groupby\ndef pack_runs(values):\n    return [(v, sum(1 for _ in group)) for v,group in groupby(values)]',
  it_python_merge:'def merged_slots(slots):\n    out=[]\n    for a,b in sorted(slots):\n        if out and a<=out[-1][1]: out[-1]=(out[-1][0],max(out[-1][1],b))\n        else: out.append((a,b))\n    return out',
  'it_javascript_count-tags':'function countTag(tags,target){return tags.filter(x=>x.trim().toLowerCase()===target.trim().toLowerCase()).length}',
  it_javascript_group:'function groupByTeam(rows){const m=new Map;for(const {team,id} of rows){if(!m.has(team))m.set(team,[]);m.get(team).push(id)}return m}',
  it_javascript_consecutive:'function longestStreak(ids){const s=new Set(ids);let best=0;for(const n of s){if(s.has(n-1))continue;let x=n;while(s.has(x))x++;best=Math.max(best,x-n)}return best}',
  it_typescript_label:'function label(value:string|null):string {return value?.trim() || "—"}',
  'it_typescript_sum-events':'type Entry={kind:"credit";amount:number}|{kind:"debit";amount:number}|{kind:"note";text:string}; function net(events: readonly Entry[]):number{return events.reduce((s,e)=>e.kind==="credit"?s+e.amount:e.kind==="debit"?s-e.amount:s,0)}',
  'it_typescript_select-latest':'type Revision={id:number;rev:number;text:string}; function latest(rows: readonly Revision[]): Revision[]{const m=new Map<number,Revision>();for(const r of rows){const old=m.get(r.id);if(!old||r.rev>old.rev)m.set(r.id,r)}return Array.from(m.values()).sort((a,b)=>a.id-b.id)}',
  it_sql_passed:'SELECT user_id,SUM(CASE WHEN score>=85 THEN 1 ELSE 0 END) FROM attempts GROUP BY user_id HAVING MAX(score)>=85 ORDER BY user_id',
  it_sql_latest:'SELECT a.user_id,a.module,a.score FROM attempts a WHERE NOT EXISTS(SELECT 1 FROM attempts b WHERE a.user_id=b.user_id AND a.module=b.module AND b.id>a.id) ORDER BY a.user_id,a.module',
  it_sql_improvement:'WITH t AS(SELECT a.*,(SELECT b.score FROM attempts b WHERE b.user_id=a.user_id AND b.module=a.module AND b.id<a.id ORDER BY b.id DESC LIMIT 1) prev FROM attempts a) SELECT id,user_id,score-prev FROM t WHERE score>prev ORDER BY id',
};

// Plausible but incomplete answers: each should be rejected on a specific edge, not just syntax.
export const counterexamples = {
 it_python_unique:'def unique_ids(ids): return sorted(set(ids))',
 it_python_runs:'from collections import Counter\ndef pack_runs(values): return list(Counter(values).items())',
 it_python_merge:'def merged_slots(slots): return sorted(set(slots))',
 'it_javascript_count-tags':'function countTag(tags,target){return tags.filter(x=>x===target).length}',
 it_javascript_group:'function groupByTeam(rows){return new Map(rows.map(x=>[x.team,[x.id]]))}',
 it_javascript_consecutive:'function longestStreak(ids){return new Set(ids).size}',
 it_typescript_label:'function label(value:string|null):string{return value===null?"—":value.trim()}',
 'it_typescript_sum-events':'type Entry={kind:"credit";amount:number}|{kind:"debit";amount:number}|{kind:"note";text:string}; function net(events: readonly Entry[]):number{return events.reduce((s,e)=>e.kind==="note"?s:s+e.amount,0)}',
 'it_typescript_select-latest':'type Revision={id:number;rev:number;text:string}; function latest(rows: readonly Revision[]):Revision[]{return Array.from(new Map(rows.map(r=>[r.id,r])).values()).sort((a,b)=>a.id-b.id)}',
 it_sql_passed:'SELECT user_id,COUNT(*) FROM attempts WHERE score>85 GROUP BY user_id ORDER BY user_id',
 it_sql_latest:'SELECT user_id,module,MAX(score) FROM attempts GROUP BY user_id,module ORDER BY user_id,module',
 it_sql_improvement:'WITH t AS(SELECT *, LAG(score) OVER(PARTITION BY user_id ORDER BY id) prev FROM attempts) SELECT id,user_id,score-prev FROM t WHERE score>prev ORDER BY id',
};
