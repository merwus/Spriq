import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="Навигационная цепочка" className="breadcrumbs">
      <ol>
        {items.map((item,idx)=>{
          const current=idx===items.length-1;
          return <li key={`${item.label}_${idx}`}>
            {idx>0&&<ChevronRight size={14} aria-hidden="true"/>}
            {item.onClick&&!current?<button type="button" onClick={item.onClick}>{item.label}</button>:<span aria-current={current?'page':undefined}>{item.label}</span>}
          </li>;
        })}
      </ol>
    </nav>
  );
}
