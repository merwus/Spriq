import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalSqlCaseSeed, normalizeSqlCases, SQL_CASE_LIMIT } from '../src/services/sqlInterviewFixture.ts';

const sample="DELETE FROM attempts; INSERT INTO attempts (id,user_id,module,score) VALUES (2,1,'ege',84),(1,3,'math',0);";
test('alternate SQL fixtures use canonical replacement of bounded, literal data',()=>{
 assert.equal(canonicalSqlCaseSeed(sample),sample);
 assert.equal(canonicalSqlCaseSeed(' delete FROM attempts ;  '),'DELETE FROM attempts;');
 assert.equal(canonicalSqlCaseSeed(" DELETE FROM ATTEMPTS; INSERT INTO ATTEMPTS ( id, user_id, module, score ) VALUES (01,2,'sql',100);"),"DELETE FROM attempts; INSERT INTO attempts (id,user_id,module,score) VALUES (1,2,'sql',100);");
 assert.equal(canonicalSqlCaseSeed("DELETE FROM attempts; INSERT INTO attempts (id,user_id,module,score) VALUES (-2147483648,2147483647,'m_1-2',-3);"),"DELETE FROM attempts; INSERT INTO attempts (id,user_id,module,score) VALUES (-2147483648,2147483647,'m_1-2',-3);");
});
test('data grammar rejects DDL, expressions, other tables, escaped SQL, duplicate IDs and oversized seeds',()=>{
 const prefix='DELETE FROM attempts; INSERT INTO attempts (id,user_id,module,score) VALUES ';
 for(const seed of [
   '',null,42,'CREATE TABLE attempts(id INT);','DELETE FROM attempts WHERE id=1;',
   'DELETE FROM users;','DELETE FROM attempts; ATTACH DATABASE "x" AS p;',
   "INSERT INTO attempts (id,user_id,module,score) VALUES (1,2,'sql',0);",
   prefix+"(1,2,'sql',1+2);",prefix+"(1,2,'sql',NULL);",prefix+"(1,2,'s''q',10);",
   prefix+"(1,2,'sql',10); DROP TABLE attempts;",
   prefix+"(1,2,'sql',10),(1,3,'sql',90);",prefix+"(2147483648,2,'sql',10);",
   prefix+"(1,2,'sql',10);-- comment",
   prefix+Array.from({length:101},(_,i)=>`(${i},1,'sql',50)`).join(',')+';',
   ' '.repeat(9000)+'DELETE FROM attempts;',
 ])assert.equal(canonicalSqlCaseSeed(seed),null,String(seed));
});
test('duplicate scenarios, unnamed and excessive inputs and malformed alternate sets cannot be scored',()=>{
 const empty={name:'Пустая таблица',seed:'DELETE FROM attempts;'};
 assert.equal(normalizeSqlCases([empty,{name:'Два ответа',seed:sample}])?.length,2);
 for(const a of [null,[],[empty,empty],[empty,{...empty,name:'copy'}],[{...empty,name:'Основной набор'}],[{...empty,name:' '}],[{name:'bad',seed:'ATTACH'}],Array.from({length:SQL_CASE_LIMIT+1},(_,i)=>({...empty,name:String(i)}))])assert.equal(normalizeSqlCases(a),null);
});
