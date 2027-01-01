// Authored reference implementations and convincing wrong alternatives.
// This file is test-only; no source is imported into the UI.
export const extraFiles={
 it_python_project_shipping:{
  'billing/rates.py':'def shipping(total, remote):\n    return (0 if total >= 5000 else 350)+(200 if remote else 0)',
 },
 it_python_project_delivery:{
  'delivery/policy.py':"def can_send(row):\n    return row['status']=='pending' and row['consent'] is True",
  'delivery/queue.py':"from .policy import can_send\ndef pending_ids(rows):\n    return list(dict.fromkeys(r['id'] for r in rows if can_send(r)))",
 },
 it_python_project_stock:{
  'inventory/rules.py':"def next_stock(stock, op, qty):\n    if op=='supply': return (stock+qty,True)\n    if op=='reserve' and qty<=stock: return (stock-qty,True)\n    return (stock,False)",
  'inventory/service.py':"from .rules import next_stock\ndef replay(initial,events):\n    stock,refused,seen=initial,0,set()\n    for key,op,qty in events:\n        if key in seen: continue\n        seen.add(key)\n        stock,accepted=next_stock(stock,op,qty)\n        refused+=not accepted\n    return stock,refused",
 },
 it_javascript_project_search:{
  'catalog/search.js':"export function search(items,term,limit){const q=term.trim().toLowerCase();return q?items.filter(s=>s.trim().toLowerCase().startsWith(q)).slice(0,limit):[]}",
 },
 it_javascript_project_retry:{
  'lib/recovery.js':"export function isRetryable(error){return error!==null&&typeof error==='object'&&error.code==='TEMP'}",
  'lib/retry.js':"import {isRetryable} from './recovery.js';export async function retry(operation,maxAttempts){for(let i=1;i<=maxAttempts;i++){try{return await operation()}catch(e){if(i===maxAttempts||!isRetryable(e))throw e}}}",
 },
 it_javascript_project_inflight:{
  'data/key.js':"export function requestKey(user,resource){return JSON.stringify([user,resource])}",
  'data/inflight.js':"import {requestKey} from './key.js';export function createLoader(fetcher){const pending=new Map();return (user,resource)=>{const k=requestKey(user,resource);if(pending.has(k))return pending.get(k);const p=Promise.resolve().then(()=>fetcher(user,resource)).finally(()=>pending.delete(k));pending.set(k,p);return p}}",
 },
 it_typescript_project_status:{
  'src/format.ts':"import type {Order} from './order';export function formatStatus(order:Order):string{switch(order.status){case 'paid':return 'Оплачен: '+order.amount;case 'waiting':return 'Ожидание';case 'failed':return 'Ошибка: '+order.reason;}}",
 },
 it_typescript_project_decode:{
  'src/validation.ts':"import type {Item} from './model';export function isItem(value:unknown):value is Item{if(value===null||typeof value!=='object')return false;const v=value as Record<string,unknown>;return typeof v.id==='number'&&Number.isInteger(v.id)&&v.id>0&&typeof v.name==='string'&&v.name.trim().length>0&&typeof v.active==='boolean'}",
  'src/service.ts':"import {isItem} from './validation';export function activeNames(values:readonly unknown[]):string[]{return values.filter(isItem).filter(x=>x.active).map(x=>x.name.trim())}",
 },
 it_typescript_project_requests:{
  'src/reducer.ts':"import type {State,Action} from './model';export function reduce(state:State,action:Action):State{if(action.type==='start')return {kind:'loading',id:action.id};if(state.kind!=='loading'||action.id!==state.id)return state;return action.type==='done'?{kind:'ready',value:action.value}:{kind:'failed',message:action.message}}",
  'src/history.ts':"import type {State,Action} from './model';import {reduce} from './reducer';export function replay(actions:readonly Action[]):State{return actions.reduce<State>(reduce,{kind:'idle'})}",
 },
};
// A realistic bug in one authored module. The printed sample alone stays correct
// wherever practical; assertions still reject the invalid boundary behavior.
export const bugs={
 it_python_project_shipping:{'billing/rates.py':'def shipping(total, remote):\n    return 200 if remote else 350'},
 it_python_project_delivery:{'delivery/queue.py':"from .policy import can_send\ndef pending_ids(rows):\n    return sorted(set(r['id'] for r in rows if can_send(r)))"},
 it_python_project_stock:{'inventory/service.py':"from .rules import next_stock\ndef replay(initial,events):\n    stock,refused,seen=initial,0,set()\n    for key,op,qty in events:\n        if key in seen: continue\n        stock,accepted=next_stock(stock,op,qty)\n        if accepted: seen.add(key)\n        refused+=not accepted\n    return stock,refused"},
 it_javascript_project_search:{'catalog/search.js':"export function search(items,term,limit){const q=term.trim().toLowerCase();return items.filter(s=>s.toLowerCase().includes(q)).slice(0,limit)}"},
 it_javascript_project_retry:{'lib/retry.js':"import {isRetryable} from './recovery.js';export async function retry(operation,maxAttempts){for(let i=1;i<=maxAttempts;i++){try{return await operation()}catch(e){if(i===maxAttempts)throw e}}}"},
 it_javascript_project_inflight:{'data/inflight.js':"import {requestKey} from './key.js';export function createLoader(fetcher){const pending=new Map();return (user,resource)=>{const k=requestKey(user,resource);if(pending.has(k))return pending.get(k);const p=Promise.resolve().then(()=>fetcher(user,resource));pending.set(k,p);return p}}"},
 it_typescript_project_status:{'src/format.ts':"import type {Order} from './order';export function formatStatus(order:Order):string{switch(order.status){case 'paid':return 'Оплачен: '+(order.amount||120);case 'waiting':return 'Ожидание';case 'failed':return 'Ошибка: '+order.reason;}}"},
 it_typescript_project_decode:{'src/validation.ts':"import type {Item} from './model';export function isItem(value:unknown):value is Item{return !!value&&typeof value==='object'}"},
 it_typescript_project_requests:{'src/reducer.ts':"import type {State,Action} from './model';export function reduce(state:State,action:Action):State{if(action.type==='start')return {kind:'loading',id:action.id};if(state.kind!=='loading'||state.id!==action.id)return {...state};return action.type==='done'?{kind:'ready',value:action.value}:{kind:'failed',message:action.message}}"},
};
export function buildFiles(question, wrong=false){
 return [...question.workspace.starterFiles,...Object.entries({...extraFiles[question.id],...(wrong?bugs[question.id]:{})}).map(([path,code])=>({path,code}))];
}
