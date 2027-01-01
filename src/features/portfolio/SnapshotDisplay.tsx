import { date, evidenceLabel, type Snapshot } from './model';
import './portfolio.css';

export function SnapshotDisplay({data}:{data:Snapshot}){
  const p=data.preview;
  return <div className="portfolio-display">
    {p.kind==='image'?<img alt={'Статический вид проекта «'+data.title+'»'} src={'data:image/png;base64,'+p.content}/>:
      p.kind==='table'?<div className="portfolio-scroll" tabIndex={0} role="region" aria-label="Данные продукта"><table><thead><tr>{p.columns?.map((c,i)=><th key={i}>{c}</th>)}</tr></thead>
        <tbody>{p.rows?.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>:
        <pre aria-label={p.kind==='json'?'Результат JSON':'Вывод программы'}>{p.content}</pre>}
    {p.clipped&&<small>Показан ограниченный фрагмент результата.</small>}
    {data.note&&<p>{data.note}</p>}
    <details><summary>Сведения о версии и проверках ({data.evidence.length})</summary>
      <p>SHA-256 сохранённых файлов: <code>{data.sourceDigest}</code></p>
      <p>Сведения из рабочей области автора. Запуск программы и проверка типов не заменяют интеграционное тестирование.</p>
      {!data.evidence.length?<p>Для этой версии не зафиксированы автоматические проверки.</p>:
        <ul>{data.evidence.map((e,i)=><li key={i}><strong>{evidenceLabel(e.kind)}: {e.label}</strong> · {e.outcome==='passed'?'пройдена':e.outcome==='warning'?'с предупреждениями':'завершён'} · {date(e.at)}
          <br/><code title="SHA-256 проверяемой версии">{e.digest}</code></li>)}</ul>}
    </details>
  </div>;
}
