import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Code2,
  FolderKanban,
  LayoutDashboard,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import { ALL_CS_LESSONS } from '../data/cs/csHubCatalog';
import { EDUCATIONAL_KEYWORDS } from '../data/programKeywords';
import { PROGRAMMING_LANGUAGES } from '../data/programmingCurriculum';
import type { LearningSectionId } from '../services/resumeTracker';
import type { RouteId } from '../types';

export interface CommandPaletteTarget {
  route: RouteId;
  learningSection?: LearningSectionId;
  langId?: string;
  topicId?: string;
  csLessonId?: string;
}

interface CommandItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  keywords: string[];
  icon: React.ReactNode;
  target: CommandPaletteTarget;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSelect: (target: CommandPaletteTarget) => void;
}

export function CommandPalette({ open, onClose, onSelect }: CommandPaletteProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      { id: 'nav_overview', group: 'Разделы', title: 'Обзор', subtitle: 'Главная, сетка активности и продолжение', keywords: EDUCATIONAL_KEYWORDS.overview, icon: <LayoutDashboard size={15} />, target: { route: 'overview' } },
      { id: 'nav_learning', group: 'Разделы', title: 'Обучение', subtitle: 'ЕГЭ, ОГЭ, программирование и языки', keywords: EDUCATIONAL_KEYWORDS.learning, icon: <BookOpen size={15} />, target: { route: 'learning' } },
      { id: 'nav_ege', group: 'Разделы', title: 'ЕГЭ', subtitle: '12 предметов, по 100 вариантов', keywords: EDUCATIONAL_KEYWORDS.ege, icon: <BookOpen size={15} />, target: { route: 'learning', learningSection: 'ege' } },
      { id: 'nav_oge', group: 'Разделы', title: 'ОГЭ', subtitle: '10 предметов 9 класса', keywords: EDUCATIONAL_KEYWORDS.oge, icon: <BookOpen size={15} />, target: { route: 'learning', learningSection: 'oge' } },
      { id: 'nav_english', group: 'Разделы', title: 'Английский язык (A0 → C2)', subtitle: 'Языки • 8 501 слово, SM-2, диалоги и озвучка', keywords: EDUCATIONAL_KEYWORDS.languages, icon: <BookOpen size={15} />, target: { route: 'learning', learningSection: 'languages' } },
      { id: 'nav_defense', group: 'Разделы', title: 'Спринт-защита', subtitle: 'Разбор отчёта и тест комиссии', keywords: EDUCATIONAL_KEYWORDS.defense, icon: <ShieldCheck size={15} />, target: { route: 'defense' } },
      { id: 'nav_spriki', group: 'Разделы', title: 'Сприки и мини-игры', subtitle: 'Математика, логика, судоку, шахматы, морской бой', keywords: EDUCATIONAL_KEYWORDS.spriki, icon: <Calculator size={15} />, target: { route: 'spriki' } },
      { id: 'nav_courses', group: 'Разделы', title: 'Пользовательские программы', subtitle: 'Карта облаков, конструктор курсов, карточки и код', keywords: EDUCATIONAL_KEYWORDS.custom_courses, icon: <FolderKanban size={15} />, target: { route: 'custom_courses' } },
      { id: 'nav_profile', group: 'Разделы', title: 'Профиль и бэкап', subtitle: 'Аккаунт, SM-2, экспорт и сброс', keywords: EDUCATIONAL_KEYWORDS.profile, icon: <User size={15} />, target: { route: 'profile' } },
    ];

    for (const lang of PROGRAMMING_LANGUAGES) {
      const langKws = EDUCATIONAL_KEYWORDS.programmingLangs[lang.id] ?? [];
      base.push({
        id: `lang_${lang.id}`,
        group: 'Языки',
        title: lang.name,
        subtitle: `${lang.topics.length} тем • ${lang.tagline}`,
        keywords: langKws,
        icon: <Code2 size={15} />,
        target: { route: 'learning', learningSection: 'code', langId: lang.id },
      });
      for (const t of lang.topics) {
        base.push({
          id: `t_${t.id}`,
          group: lang.name,
          title: t.title,
          subtitle: `${lang.name} • ${t.level}${t.masteryGroup ? ` • ${t.masteryGroup}` : ''}`,
          keywords: [...langKws.slice(0, 4), t.level.toLowerCase(), ...(t.masteryGroup ? [t.masteryGroup.toLowerCase()] : [])],
          icon: <Code2 size={14} />,
          target: { route: 'learning', learningSection: 'code', langId: lang.id, topicId: t.id },
        });
      }
    }

    for (const l of ALL_CS_LESSONS) {
      const prefix = l.id.startsWith('cs_prin_')
        ? 'principles'
        : l.id.startsWith('cs_pat_')
          ? 'patterns'
          : l.id.startsWith('cs_sd_')
            ? 'system_design'
            : l.id.startsWith('cs_eng_')
              ? 'engineering'
              : 'algorithms';
      base.push({
        id: `cs_${l.id}`,
        group: 'Инженерия и CS',
        title: l.title,
        subtitle: `${l.group} • ${l.level}`,
        keywords: EDUCATIONAL_KEYWORDS.csGroups[prefix] ?? [],
        icon: <BookOpen size={14} />,
        target: { route: 'learning', learningSection: 'code', csLessonId: l.id },
      });
    }

    return base;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.subtitle.toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q) ||
          i.keywords.some((kw) => kw.toLowerCase().includes(q)),
      )
      .slice(0, 18);
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  function pick(item: CommandItem) {
    onSelect(item.target);
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Быстрый поиск"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.48)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '10vh 16px 20px',
        zIndex: 130,
      }}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 600,
          padding: 0,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <Search size={17} color="var(--text-muted)" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[activeIdx]) {
                pick(filtered[activeIdx]);
              }
            }}
            placeholder="Поиск по названию, теме или ключевым словам (Python, SM-2, графы, ФИПИ…)"
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: 15,
            }}
          />
          <span className="badge mono" style={{ fontSize: 10 }}>ESC</span>
        </div>

        <div style={{ maxHeight: 380, overflowY: 'auto', padding: 6 }}>
          {filtered.map((item, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => pick(item)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  width: '100%',
                  padding: '9px 12px',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  {item.icon}
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title}
                    </span>
                    <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {item.subtitle}
                    </span>
                  </span>
                </span>
                <span className="badge" style={{ fontSize: 10, flexShrink: 0 }}>{item.group}</span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
              Ничего не найдено по запросу «{query}».
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
