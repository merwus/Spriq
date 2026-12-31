import { useId } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';

export function Field({label,value,onChange,testId,area=false,placeholder,maxLength=20000,rows=3}:{label:string;value:string;onChange:(value:string)=>void;testId?:string;area?:boolean;placeholder?:string;maxLength?:number;rows?:number}) {
  const id=useId();
  return <label className="studio-field" htmlFor={id}><span>{label}</span>{area?
    <textarea id={id} data-testid={testId} className="input" value={value} onChange={e=>onChange(e.currentTarget.value)} rows={rows} maxLength={maxLength} placeholder={placeholder}/>:
    <input id={id} data-testid={testId} className="input" value={value} onChange={e=>onChange(e.currentTarget.value)} maxLength={maxLength} placeholder={placeholder}/>}</label>;
}
export function Lines({label,values,onChange,testId,placeholder}:{label:string;values:string[];onChange:(values:string[])=>void;testId?:string;placeholder?:string}){
  return <Field label={label+' (по одному на строку)'} area rows={4} value={values.join('\n')} onChange={v=>onChange(v===''?[]:v.split('\n').slice(0,100))} testId={testId} placeholder={placeholder}/>;
}
export function SelectField({label,value,onChange,options,testId}:{label:string;value:string;onChange:(value:string)=>void;options:{value:string;label:string}[];testId?:string}){
  const id=useId();
  return <label className="studio-field" htmlFor={id}><span>{label}</span><select id={id} data-testid={testId} className="input" value={value} onChange={e=>onChange(e.currentTarget.value)}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}
export function NumberField({label,value,onChange,min,max,testId}:{label:string;value:number|undefined;onChange:(value:number|undefined)=>void;min:number;max:number;testId?:string}){
  const id=useId();
  return <label className="studio-field" htmlFor={id}><span>{label}</span><input id={id} data-testid={testId} className="input" type="number" step={1} min={min} max={max} value={value??''} onChange={e=>onChange(e.currentTarget.value===''?undefined:Number(e.currentTarget.value))}/></label>
}
export function IconButton({label,testId,disabled,onClick,children}:{label:string;testId?:string;disabled?:boolean;onClick:()=>void;children:React.ReactNode}){
  return <button type="button" className="btn btn-secondary btn-sm studio-icon" aria-label={label} title={label} data-testid={testId} disabled={disabled} onClick={onClick}>{children}</button>;
}
export function OptionEditor({options,indices,multi,onChange,prefix='',testSuffix=''}:{options:string[];indices:number[];multi:boolean;onChange:(options:string[],indices:number[])=>void;prefix?:string;testSuffix?:string}){
  const move=(from:number,to:number)=>{
    const rows=[...options];[rows[from],rows[to]]=[rows[to],rows[from]];
    onChange(rows,indices.map(v=>v===from?to:v===to?from:v));
  };
  return <div className="studio-field"><strong>Варианты ответа</strong><small>Отметьте {multi?'все верные варианты':'один верный вариант'}. Перестановка сохраняет отметку правильного ответа.</small>
    {options.map((option,i)=><div className="studio-option-row" key={i}>
      <input type={multi?'checkbox':'radio'} name={prefix+testSuffix+'correct-choice'} aria-label={'Верный ответ '+(i+1)} data-testid={prefix+'correct-'+testSuffix+i} checked={indices.includes(i)} onChange={()=>onChange(options,multi?(indices.includes(i)?indices.filter(v=>v!==i):[...indices,i]):[i])}/>
      <input className="input" aria-label={'Вариант '+(i+1)} data-testid={prefix+'option-'+testSuffix+i} value={option} maxLength={1000} onChange={e=>{const next=[...options];next[i]=e.currentTarget.value;onChange(next,indices);}}/>
      <div className="studio-mini-actions">
        <IconButton label="Вариант выше" disabled={i===0} onClick={()=>move(i,i-1)}><ArrowUp size={14}/></IconButton>
        <IconButton label="Вариант ниже" disabled={i===options.length-1} onClick={()=>move(i,i+1)}><ArrowDown size={14}/></IconButton>
        <IconButton label={'Удалить вариант '+(i+1)} disabled={options.length<=2} onClick={()=>onChange(options.filter((_,idx)=>idx!==i),indices.filter(v=>v!==i).map(v=>v>i?v-1:v))}><Trash2 size={14}/></IconButton>
      </div>
    </div>)}
    <button className="btn btn-secondary btn-sm" type="button" disabled={options.length>=20} onClick={()=>onChange([...options,''],indices)}><Plus size={14}/> Вариант</button>
  </div>;
}
