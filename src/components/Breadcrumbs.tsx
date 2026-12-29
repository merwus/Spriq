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
    <nav
      aria-label="Навигационная цепочка"
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 4,
        fontSize: 12.5,
        color: 'var(--text-muted)',
        marginBottom: 12,
      }}
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.label}_${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {idx > 0 && <ChevronRight size={13} color="var(--text-muted)" />}
            {item.onClick && !isLast ? (
              <button
                type="button"
                onClick={item.onClick}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: '2px 4px',
                  borderRadius: 4,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                {item.label}
              </button>
            ) : (
              <span
                style={{
                  fontWeight: isLast ? 600 : 500,
                  color: isLast ? 'var(--text)' : 'var(--text-secondary)',
                  padding: '2px 2px',
                }}
              >
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
