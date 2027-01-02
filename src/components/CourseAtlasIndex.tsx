import { memo, useId, useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, Check, ChevronDown, List, Navigation2, RotateCcw } from 'lucide-react';
import { CLOUD_DOMAINS, type CloudDomainNode, type CloudSubDomain } from '../data/programKeywords';
import { collectDomainSections } from '../services/voronoiCloudEngine';
import { ATLAS_TONES } from './courseAtlasVisuals';

interface Props {
  domain?: CloudDomainNode;
  theme?: string;
  isDark: boolean;
  tapToOpen: boolean;
  demand: Record<string, number>;
  selectedCategory: string;
  selectedSubId: string | null;
  selectedKeyword: string | null;
  canReset: boolean;
  resultCount: number;
  canShowResults: boolean;
  onShowResults: () => void;
  onReset: () => void;
  onCategory: (category: string) => void;
  onSub: (category: string, sub: CloudSubDomain | null) => void;
  onKeyword: (keyword: string | null, category?: string) => void;
}

export const AtlasIndex = memo(function AtlasIndex({
  domain, theme, isDark, tapToOpen, demand, selectedCategory, selectedSubId, selectedKeyword, canReset, resultCount, canShowResults, onShowResults, onReset, onCategory, onSub, onKeyword,
}: Props) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => {
    const ordered = CLOUD_DOMAINS.map(d => ({ domain: d, value: Math.max(100, Math.round(demand[d.category] ?? d.demand3m)) }))
      .sort((a,b) => b.value-a.value || a.domain.category.localeCompare(b.domain.category,'ru'));
    const total = ordered.reduce((sum,r) => sum + r.value, 0) || 1;
    return ordered.map((r,i) => ({...r, index: String(i+1).padStart(2,'0'), share: Math.round(r.value/total*100)}));
  }, [demand]);
  const current = rows.find(row=>row.domain===domain);
  const active = CLOUD_DOMAINS.find(d=>d.category===selectedCategory);
  const sections = useMemo(() => active ? collectDomainSections(active.category, demand[active.category] ?? active.demand3m, false) : [], [active, demand]);
  const activeSub = active?.subdomains.find(s=>s.id===selectedSubId);
  const categoryOnly = selectedCategory===domain?.category && !selectedSubId && !selectedKeyword;
  const Icon = domain ? ATLAS_TONES[domain.category].icon : Navigation2;
  const ink = domain ? ATLAS_TONES[domain.category] : null;
  const selectedTopic = domain===active ? activeSub?.label ?? selectedKeyword : undefined;
  const tagDomain = activeSub ?? active;
  return (
    <footer className="atlas-index">
      <div className="atlas-readout">
        <span className="atlas-readout-icon" aria-hidden="true" style={ink ? {background: isDark ? ink.fillDark : ink.fillLight, color: isDark ? ink.textDark : ink.textLight} : undefined}><Icon size={20} strokeWidth={1.6} /></span>
        <div className="atlas-detail">
          <strong>{domain ? domain.category : 'Как читать карту'}</strong>
          <span>{current ? `${current.share}% спроса${theme || selectedTopic ? ' · ' + (theme || selectedTopic) : ' · выберите тему внутри области'}`
            : tapToOpen ? 'Коснитесь области, затем темы. Или выберите направление из списка.' : 'Наведите на область, чтобы увидеть темы. Нажмите на тему для отбора программ.'}</span>
        </div>
        <div className="atlas-index-tools">
          {canReset && <button type="button" className="atlas-control atlas-reset" aria-label="Сброс фильтров" title="Сброс фильтров" onClick={onReset}><RotateCcw size={14} /></button>}
          {domain && <button type="button" className="atlas-control atlas-filter" onClick={()=>onCategory(categoryOnly ? 'Все' : domain.category)} aria-pressed={categoryOnly}>
            {categoryOnly ? <Check size={14} /> : <ArrowRight size={14} />} {categoryOnly ? 'Выбрано' : 'Выбрать целиком'}
          </button>}
          <button type="button" className="atlas-control atlas-index-toggle" aria-expanded={open} aria-controls={panelId} onClick={()=>setOpen(!open)}>
            <List size={15} /> Список <ChevronDown size={13} className={open ? 'atlas-chevron is-open' : 'atlas-chevron'} />
          </button>
        </div>
        {canShowResults && <button className="atlas-control atlas-results" type="button" onClick={onShowResults}>
          <span>К результатам <span className="atlas-result-count">{resultCount}</span></span><ArrowDown size={15} aria-hidden="true"/>
        </button>}
      </div>
      <div id={panelId} hidden={!open} className="atlas-directory">
        <p className="atlas-eyebrow">Указатель направлений</p>
        <div className="atlas-rows">
          {rows.map(({ domain: d, share, index }) => {
            const tone = ATLAS_TONES[d.category];
            const selected = selectedCategory===d.category;
            return <button key={d.category} type="button" className="atlas-row" aria-pressed={selected}
              onClick={()=>onCategory(selected && !selectedSubId && !selectedKeyword ? 'Все' : d.category)}>
              <span className="atlas-code" aria-hidden="true" style={{ background:isDark ? tone.fillDark : tone.fillLight, color:isDark ? tone.textDark : tone.textLight }}>{index}</span>
              <span>{d.category}</span><small>{share}%</small>
            </button>;
          })}
        </div>
        {active && <div className="atlas-themes">
          <p className="atlas-eyebrow">Темы · {active.category}</p>
          <div className="atlas-tags">{sections.map((entry,i)=>{
            const chosen = entry.kind==='sub' ? selectedSubId===entry.subObj?.id : !selectedSubId && selectedKeyword?.toLowerCase()===entry.keyword;
            return <button type="button" key={entry.id} className="atlas-tag" aria-pressed={chosen}
              onClick={()=>entry.subObj ? onSub(active.category,chosen ? null : entry.subObj) : onKeyword(chosen ? null : entry.keyword ?? null,active.category)}>
              <span className="atlas-tag-code" aria-hidden="true">Т{i+1}</span> {entry.fullLabel}
            </button>;
          })}</div>
          {tagDomain && <div className="atlas-tags">{tagDomain.keywords.slice(0,5).map(kw=><button type="button" key={kw} className="atlas-tag atlas-keyword" aria-pressed={selectedKeyword?.toLowerCase()===kw.toLowerCase()} onClick={()=>onKeyword(selectedKeyword?.toLowerCase()===kw.toLowerCase() ? null : kw,active.category)}>#{kw}</button>)}</div>}
        </div>}
      </div>
    </footer>
  );
});
