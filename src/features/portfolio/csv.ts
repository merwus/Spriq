/** A small, bounded CSV display reader. Ambiguous/malformed output remains literal CLI text. */
export function csvPreview(text:string):{columns:string[];rows:string[][];clipped:boolean}|null {
  if(text.length>64000||!/[\r\n]/.test(text))return null;
  let parsed:string[][]|null=null;
  for(const delim of [',',';','\t']){
    const rows:string[][]=[];let row:string[]=[],field='',quoted=false,closed=false,ok=true;
    const finish=()=>{row.push(field);field='';closed=false;};
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){
        if(c==='"'&&text[i+1]==='"'){field+='"';i++;}
        else if(c==='"'){quoted=false;closed=true;}else field+=c;
      }else if(c===delim){finish();}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;finish();rows.push(row);row=[];}
      else if(c==='"'&&!field&&!closed)quoted=true;
      else if(c==='"'||closed){ok=false;break;}else field+=c;
    }
    if(!ok||quoted)continue;
    if(field||closed||row.length){finish();rows.push(row);}
    if(rows.length<2||rows[0].length<2||rows[0].length>64)continue;
    const header=rows[0];
    if(header.some(s=>!s.trim())||!header.some(s=>/\p{L}/u.test(s))||new Set(header).size!==header.length||!rows.every(r=>r.length===header.length))continue;
    if(parsed)return null;
    parsed=rows;
  }
  if(!parsed)return null;
  const [header,...data]=parsed;
  return {columns:header.slice(0,12).map(v=>v.slice(0,180)),rows:data.slice(0,50).map(r=>r.slice(0,12).map(v=>v.slice(0,600))),
    clipped:header.length>12||data.length>50||header.some(v=>v.length>180)||data.some(r=>r.some(v=>v.length>600))};
}
