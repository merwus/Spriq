import test from 'node:test';
import assert from 'node:assert/strict';
import {csvPreview} from '../src/features/portfolio/csv.ts';
test('Selected CSV output becomes real rows, including quoted separators and CRLF',()=>{
  assert.deepEqual(csvPreview('Товар;Заметка\r\nЧай;"утро; вечер"\r\nКофе;"1 ""порция"""\r\n'),{
    columns:['Товар','Заметка'],rows:[['Чай','утро; вечер'],['Кофе','1 "порция"']],clipped:false});
  assert.equal(csvPreview('done\n42'),null);
  assert.equal(csvPreview('a,b\n1,2,3'),null);
  assert.equal(csvPreview('a,b\n"1,2'),null);
  const clipped=csvPreview('a,b\n'+Array.from({length:51},(_,i)=>'x,'+i).join('\n'));
  assert.equal(clipped.clipped,true);assert.equal(clipped.rows.length,50);
});
