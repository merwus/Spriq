// Quiet, static section illustrations. Learning progress belongs to real learner data,
// never to a decorative timer or simulated activity counter.
const FOCUS_ITEMS = ['Знания', 'Практика', 'Повторение'];
export function OverviewPulseDemo() {
  return (
    <div className="ambient-strip motion-illustration" aria-hidden="true"
      style={{maxWidth:440,width:'100%',padding:'12px 14px',display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}>
      <svg viewBox="0 0 64 42" width="64" height="42" fill="none" style={{flexShrink:0}}>
        <rect x="1" y="1" width="62" height="40" rx="8" fill="var(--accent-soft)" stroke="var(--border)" />
        {Array.from({length:5},(_,i)=><rect key={i} x={9+i*10} y={28-i*4} width="6" height={6+i*4} rx="2" fill="var(--accent)" opacity={0.28+i*0.18}/>)}
        <path d="M11 18 23 14 33 16 45 9 53 7" stroke="var(--accent)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"/>
      </svg>
      <div style={{flex:1,minWidth:160}}>
        <strong style={{fontSize:13.5}}>Учёба в своём темпе</strong>
        <div style={{display:'flex',flexWrap:'wrap',gap:5,marginTop:5}}>
          {FOCUS_ITEMS.map(item=><span className="badge" key={item}>{item}</span>)}
        </div>
      </div>
    </div>
  );
}

const SINC_PATH_D=Array.from({length:65},(_,i)=>{
  const u=i/64, t=(u-0.5)*Math.PI*4.2;
  const sinc=Math.abs(t)<0.001?1:Math.sin(t)/t;
  return (i===0?'M':'L')+' '+(4+u*116).toFixed(1)+' '+(24-sinc*18).toFixed(1);
}).join(' ');

export function SprikiMathDemo() {
  return (
    <div className="ambient-strip motion-illustration" aria-hidden="true"
      style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:14,flexWrap:'wrap',padding:'10px 16px',marginBottom:14}}>
      <svg viewBox="0 0 124 40" width="124" height="40" fill="none" style={{flexShrink:0}}>
        <line x1="2" y1="24" x2="122" y2="24" stroke="var(--border-strong)" strokeWidth="1"/>
        <line x1="62" y1="2" x2="62" y2="37" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="2 3"/>
        <path d={SINC_PATH_D} stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round"/>
        <circle cx="62" cy="6" r="3" fill="var(--accent)" stroke="var(--surface)" strokeWidth="1.4"/>
      </svg>
      <div style={{display:'flex',alignItems:'center',gap:8,flex:'1 1 155px',minWidth:0,flexWrap:'wrap'}}>
        <span className="badge badge-accent">Анализ</span><strong className="mono" style={{fontSize:14}}>lim sin(3x)/x = 3</strong>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,8px)',gap:3,flexShrink:0}}>
        {Array.from({length:16},(_,i)=><span key={i} style={{width:8,height:8,borderRadius:2,background:[0,6,15,9].includes(i)?'var(--accent)':'var(--surface-subtle)',border:'1px solid var(--border)'}}/>)}
      </div>
    </div>
  );
}

const COURSE_BLOCKS = ['Теория', 'Тест', 'Код', 'Карточки', 'Практика'];

export function CoursesBuilderDemo() {
  return (
    <div className="ambient-strip motion-illustration" aria-hidden="true"
      style={{padding:'12px 14px',display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}>
      <div style={{display:'flex',gap:7,alignItems:'center',flexWrap:'wrap'}}>
        {COURSE_BLOCKS.map((label,i)=><span key={label} className={i===0?'badge badge-accent':'badge'}>{label}</span>)}
      </div>
      <strong style={{fontSize:11.5,color:'var(--text-secondary)'}}>Соберите свой маршрут</strong>
    </div>
  );
}
