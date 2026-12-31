import { useState } from 'react';
import { Printer } from 'lucide-react';
import type { NoteFlashcard, StudyNote } from '../../services/notesStore';

interface NotesCheatSheetPrintProps {
  notes: StudyNote[];
  cards: NoteFlashcard[];
}

export function NotesCheatSheetPrint({ notes, cards }: NotesCheatSheetPrintProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => notes.slice(0, 2).map((n) => n.id));
  const [columns, setColumns] = useState<1 | 2 | 3>(2);
  const [fontSize, setFontSize] = useState<number>(11);
  const [includeCards, setIncludeCards] = useState(true);

  const chosen = notes.filter((n) => selectedIds.includes(n.id));
  const chosenCards = cards.filter((c) => c.noteId && selectedIds.includes(c.noteId));

  function toggleNote(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <div className="tools-panel-enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Панель настроек печати (скрывается при печати!) */}
      <div className="card no-print" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 15.5 }}>Студия печати шпаргалок</strong>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Выберите конспекты, настройте плотность вёрстки и нажмите «Печать / Сохранить PDF».
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={chosen.length === 0}
            onClick={() => window.print()}
          >
            <Printer size={15} /> Печать / PDF
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Колонки:</span>
          {([1, 2, 3] as const).map((c) => (
            <button
              key={c}
              type="button"
              className={`btn btn-sm ${columns === c ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setColumns(c)}
            >
              {c}
            </button>
          ))}
          <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>Шрифт:</span>
          {[9.5, 11, 13].map((sz) => (
            <button
              key={sz}
              type="button"
              className={`btn btn-sm ${fontSize === sz ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setFontSize(sz)}
            >
              {sz === 9.5 ? 'Компакт' : sz === 11 ? 'Стандарт' : 'Крупный'}
            </button>
          ))}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, marginLeft: 8 }}>
            <input type="checkbox" checked={includeCards} onChange={(e) => setIncludeCards(e.target.checked)} />
            Добавить карточки в конец
          </label>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {notes.map((n) => {
            const on = selectedIds.includes(n.id);
            return (
              <button
                key={n.id}
                type="button"
                className={`btn btn-sm ${on ? 'btn-ink' : 'btn-secondary'}`}
                aria-pressed={on} onClick={() => toggleNote(n.id)}
              >
                {on ? '✓ ' : ''}{n.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Лист предпросмотра и печати A4 */}
      <div
        className="print-sheet card"
        style={{
          background: '#ffffff',
          color: '#0f172a',
          padding: '22px 24px',
          columnCount: columns,
          columnGap: 20,
          fontSize,
          lineHeight: 1.48,
        }}
      >
        {chosen.length === 0 ? (
          <div style={{ color: '#64748b' }}>Выберите хотя бы один конспект выше.</div>
        ) : (
          <>
            {chosen.map((n) => (
              <article key={n.id} style={{ breakInside: 'avoid', marginBottom: 14 }}>
                <div style={{ fontSize: fontSize + 2.5, fontWeight: 800, borderBottom: '1.5px solid #0f172a', paddingBottom: 3, marginBottom: 6 }}>
                  {n.title}
                </div>
                <pre
                  style={{
                    margin: 0,
                    fontFamily: 'inherit',
                    whiteSpace: 'pre-wrap',
                    fontSize,
                  }}
                >
                  {n.content.replace(/^#\s+.+\n*/m, '')}
                </pre>
              </article>
            ))}

            {includeCards && chosenCards.length > 0 && (
              <article style={{ breakInside: 'avoid', marginTop: 12, paddingTop: 8, borderTop: '1px dashed #94a3b8' }}>
                <div style={{ fontSize: fontSize + 1.5, fontWeight: 800, marginBottom: 6 }}>
                  Карточки быстрой проверки
                </div>
                <ul style={{ margin: 0, paddingLeft: 16 }}>
                  {chosenCards.map((c) => (
                    <li key={c.id} style={{ marginBottom: 3 }}>
                      <strong>{c.front}</strong> — {c.back}
                    </li>
                  ))}
                </ul>
              </article>
            )}
          </>
        )}
      </div>
    </div>
  );
}
