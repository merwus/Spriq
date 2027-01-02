import {watchStudyKeys} from '../services/privateStudyKey.ts';
import '../learningTools.css';
import { StudyPlaybook } from '../components/StudyPlaybook';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useVisibleNow } from '../components/useVisibleNow';
import { isReducedMotion } from '../services/motionPreference';
import {
  Camera,
  Download,
  FileText,
  Layers,
  Mic,
  Pin,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { NotesCheatSheetPrint } from '../components/notes/NotesCheatSheetPrint';
import { NotesFlashcardsView } from '../components/notes/NotesFlashcardsView';
import { NotesGeneratorModal } from '../components/notes/NotesGeneratorModal';
import {
  extractFlashcardsFromNote,
  STARTER_NOTES,
  loadFlashcards, noteKeys, mergeNoteEdits,
  loadNotes,
  saveFlashcards,
  saveNotes,
  type NoteFlashcard,
  type NoteSourceKind,
  type StudyNote,
} from '../services/notesStore';

interface NotesPageProps {
  learnerScope?:string;
  initialTab?:NotesTab;
  onActivity: () => void;
  onToast?: (msg: string) => void;
}

type NotesTab = 'notes' | 'cards' | 'print';

function SourceBadge({ kind }: { kind: NoteSourceKind }) {
  if (kind === 'image') return <span className="badge badge-info"><Camera size={11} /> Фото</span>;
  if (kind === 'audio') return <span className="badge badge-warning"><Mic size={11} /> Аудио</span>;
  if (kind === 'document') return <span className="badge"><FileText size={11} /> Документ</span>;
  if (kind === 'video') return <span className="badge badge-accent"><Video size={11} /> Видео</span>;
  return <span className="badge"><FileText size={11} /> Текст</span>;
}

export function NotesPage({ onActivity, onToast, learnerScope='guest', initialTab='notes' }: NotesPageProps) {
  const [notes, setNotes] = useState<StudyNote[]>(() => loadNotes(learnerScope));
  const [cards, setCards] = useState<NoteFlashcard[]>(() => loadFlashcards(learnerScope));
  const [tab, setTab] = useState<NotesTab>(initialTab);
  const [selectedId, setSelectedId] = useState<string>(() => loadNotes(learnerScope)[0]?.id ?? '');
  const [query, setQuery] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [genOpen, setGenOpen] = useState(false);
  const [now] = useVisibleNow();
  const editorRef = useRef<HTMLDivElement>(null);

  function revealEditorOnMobile() {
    if (!document.hidden && window.matchMedia('(max-width: 760px)').matches) {
      window.requestAnimationFrame(() => editorRef.current?.scrollIntoView({ block: 'start', behavior: document.hidden || isReducedMotion() ? 'instant' : 'smooth' }));
    }
  }

  const previousNotes=useRef(notes),previousCards=useRef(cards);
  useEffect(()=>watchStudyKeys(learnerScope,noteKeys(learnerScope),()=>{
    const n=loadNotes(learnerScope),c=loadFlashcards(learnerScope);
    previousNotes.current=n;previousCards.current=c;setNotes(n);setCards(c);
  }),[learnerScope]);
  useEffect(()=>{
    if(previousNotes.current===notes)return;
    try{const merged=mergeNoteEdits(previousNotes.current,notes,loadNotes(learnerScope));
      saveNotes(merged,learnerScope);previousNotes.current=merged;setNotes(merged);}
    catch{onToast?.('Конспект не сохранён на устройстве. Скопируйте текст перед выходом.');}
  },[notes,learnerScope,onToast]);
  useEffect(()=>{
    if(previousCards.current===cards)return;
    try{const stored=window.localStorage.getItem(noteKeys(learnerScope)[1])===null?previousCards.current:loadFlashcards(learnerScope);
      const merged=mergeNoteEdits(previousCards.current,cards,stored);
      saveFlashcards(merged,learnerScope);previousCards.current=merged;setCards(merged);}
    catch{onToast?.('Карточки не сохранены. Проверьте свободное место браузера.');}
  },[cards,learnerScope,onToast]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.subject.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) || n.tags.some((tag) => tag.toLowerCase().includes(q)),
      );
  }, [notes, query]);

  const activeNote = filtered.find((n) => n.id === selectedId) ?? filtered[0] ?? null;
  const dueCount = cards.filter((c) => c.dueAt <= now).length;

  function createEmptyNote() {
    const n: StudyNote = {
      id: 'note_'+crypto.randomUUID(),
      title: 'Новый конспект',
      subject: 'Общее',
      tags: [],
      sourceKind: 'text',
      pinned: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      content: '# Новый конспект\n\n## Определения\n- **Термин** — короткое объяснение\n\n## Основные тезисы\n- Запишите ключевые мысли лекции',
    };
    setNotes((prev) => [n, ...prev]);
    setQuery('');
    setSelectedId(n.id);
    setEditMode(true);
    setTab('notes');
    revealEditorOnMobile();
    onActivity();
  }

  function updateActiveNote(patch: Partial<StudyNote>) {
    if (!activeNote) return;
    setNotes((prev) =>
      prev.map((n) =>
        n.id === activeNote.id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n,
      ),
    );
  }

  function handleAutoCards() {
    if (!activeNote) return;
    const generated = extractFlashcardsFromNote(activeNote);
    if (generated.length === 0) {
      onToast?.('Не удалось выделить определения — добавьте пары «термин — описание»');
      return;
    }
    const existingFronts = new Set(cards.filter((c) => c.noteId === activeNote.id).map((c) => c.front.toLowerCase()));
    const fresh = generated.filter((g) => !existingFronts.has(g.front.toLowerCase()));
    setCards((prev) => {const seen=new Set(prev.filter(c=>c.noteId===activeNote.id).map(c=>c.front.toLowerCase()));return [...fresh.filter(c=>!seen.has(c.front.toLowerCase())),...prev];});
    onActivity();
    onToast?.(`Создано карточек повторения: ${fresh.length}`);
  }

  function handleDownloadMd() {
    if (!activeNote) return;
    const blob = new Blob([activeNote.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNote.title.replace(/[^\wа-яё-]+/gi, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="tools-page notes-page" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header no-print" style={{ marginBottom: 0 }}>
        <div>
          <span className="tools-eyebrow">Личная библиотека</span>
          <h1 className="page-title">Конспекты</h1>
          <p className="page-subtitle">
            Конспекты из текста, файла или записи. Повторяйте материал по карточкам и печатайте шпаргалки.
          </p>
        </div>
        <div className="tools-header-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={createEmptyNote}>
            <Plus size={14} /> Пустой конспект
          </button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={STARTER_NOTES.every((sample) => notes.some((n) => n.id === sample.id))} onClick={() => { setNotes((prev) => [...prev, ...STARTER_NOTES.filter((sample) => !prev.some((n) => n.id === sample.id))]); setQuery(''); setTab('notes'); onToast?.('Учебные примеры добавлены'); }}><FileText size={14} /> Учебные примеры</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setGenOpen(true)}>
            <Sparkles size={14} /> Из материала
          </button>
        </div>
      </div>

      {/* Рабочие вкладки */}
      <div className="segmented no-print notes-tabs" role="group" aria-label="Разделы конспектов" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
        <button type="button" className={`segmented-btn ${tab === 'notes' ? 'active' : ''}`} aria-pressed={tab === 'notes'} onClick={() => setTab('notes')}>
          <FileText size={13} /> Конспекты ({notes.length})
        </button>
        <button type="button" className={`segmented-btn ${tab === 'cards' ? 'active' : ''}`} aria-pressed={tab === 'cards'} onClick={() => setTab('cards')}>
          <Layers size={13} /> Карточки ({dueCount > 0 ? `${dueCount} к повтору` : cards.length})
        </button>
        <button type="button" className={`segmented-btn ${tab === 'print' ? 'active' : ''}`} aria-pressed={tab === 'print'} onClick={() => setTab('print')}>
          <Printer size={13} /> Печать шпаргалок
        </button>
      </div>

      {tab === 'cards' && (
        <NotesFlashcardsView
          cards={cards}
          onChangeCards={setCards}
          onReviewed={onActivity}
          onToast={onToast}
        />
      )}

      {tab === 'print' && <NotesCheatSheetPrint notes={notes} cards={cards} />}

      {tab === 'notes' && (
        <div className="notes-workspace">
          {/* Список конспектов */}
          <div className="card notes-list" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12 }}>
            <div className="tools-list-heading"><strong>Ваши конспекты</strong><span className="badge tabular">{filtered.length}</span></div>
            <div style={{ position: 'relative' }}>
              <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: 11 }} />
              <input
                className="input"
                style={{ paddingLeft: 34, height: 42 }}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setEditMode(false); }}
                aria-label="Поиск по названию, предмету, тексту и тегам"
                placeholder="Поиск конспекта…"
              />
            </div>

            <div className="notes-list-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 520, overflowY: 'auto' }}>
              {filtered.length === 0 && <p className="notes-empty">{query.trim() ? 'Ничего не найдено. Попробуйте другой запрос.' : 'У вас пока нет конспектов.'}</p>}
              {filtered.map((n) => {
                const active = activeNote?.id === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    className="notes-list-item"
                    aria-pressed={active}
                    onClick={() => { setSelectedId(n.id); setEditMode(false); revealEditorOnMobile(); }}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${active ? 'var(--accent-border)' : 'var(--border)'}`,
                      background: active ? 'var(--accent-soft)' : 'var(--surface)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 13.5, overflowWrap: 'anywhere', whiteSpace: 'normal', lineHeight: 1.35 }}>
                        {n.pinned ? '📌 ' : ''}{n.title}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--text-muted)' }}>
                      <span>{n.subject}</span>
                      <SourceBadge kind={n.sourceKind} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Просмотр и редактор */}
          {activeNote ? (
            <div ref={editorRef} className="card notes-editor" tabIndex={-1} aria-label="Выбранный конспект" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="notes-editor-heading">
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 }}>
                  {editMode ? (
                    <input
                      className="input"
                      aria-label="Название конспекта"
                      style={{ fontWeight: 700, fontSize: 16 }}
                      value={activeNote.title}
                      onChange={(e) => updateActiveNote({ title: e.target.value })}
                    />
                  ) : (
                    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{activeNote.title}</h2>
                  )}
                </div>

                <div className="notes-toolbar" role="group" aria-label="Действия с выбранным конспектом">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditMode((m) => !m)}>
                    {editMode ? 'Просмотр' : 'Редактировать'}
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleAutoCards}>
                    <Layers size={13} /> Создать карточки
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateActiveNote({ pinned: !activeNote.pinned })} title={activeNote.pinned ? 'Открепить' : 'Закрепить'} aria-label={activeNote.pinned ? 'Открепить конспект' : 'Закрепить конспект'} aria-pressed={activeNote.pinned}>
                    <Pin size={14} color={activeNote.pinned ? 'var(--accent)' : undefined} />
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleDownloadMd} title="Скачать .md" aria-label="Скачать конспект в Markdown">
                    <Download size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    title="Удалить"
                    aria-label="Удалить конспект"
                    onClick={() => {
                      if (!window.confirm(`Удалить «${activeNote.title}»? Карточки останутся в колоде.`)) return;
                      const next = notes.filter((x) => x.id !== activeNote.id);
                      setNotes(next);
                      setSelectedId(next[0]?.id ?? '');
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <SourceBadge kind={activeNote.sourceKind} />
                {editMode ? <label className="note-subject-label">Предмет <input className="input" value={activeNote.subject} onChange={(e) => updateActiveNote({ subject: e.target.value })} /></label> : <span className="badge">{activeNote.subject}</span>}
                {activeNote.sourceName && <span className="badge mono">{activeNote.sourceName}</span>}
              </div>

              {editMode ? (
                <textarea
                  className="textarea mono"
                  aria-label="Содержание конспекта"
                  style={{ minHeight: 360, fontSize: 13.5, lineHeight: 1.6 }}
                  value={activeNote.content}
                  onChange={(e) => updateActiveNote({ content: e.target.value })}
                />
              ) : (
                <div key={activeNote.id} className="notes-reading tools-panel-enter" style={{ fontSize: 14.5, lineHeight: 1.7, color: 'var(--text)' }}>
                  {activeNote.content.split('\n').map((raw, idx) => {
                    const ln = raw.trim();
                    if (!ln) return <div key={idx} style={{ height: 6 }} />;
                    if (ln.startsWith('# ')) return <h3 key={idx} style={{ margin: '10px 0 4px', fontSize: 18 }}>{ln.slice(2)}</h3>;
                    if (ln.startsWith('## ')) return <h4 key={idx} style={{ margin: '12px 0 4px', fontSize: 15.5, color: 'var(--accent)' }}>{ln.slice(3)}</h4>;
                    if (ln.startsWith('### ')) return <h5 key={idx} style={{ margin: '8px 0 2px', fontSize: 14 }}>{ln.slice(4)}</h5>;
                    if (ln.startsWith('> ')) return <div key={idx} className="card-subtle" style={{ padding: '6px 10px', fontSize: 12.5, marginBottom: 4 }}>{ln.slice(2)}</div>;
                    return (
                      <div key={idx} style={{ paddingLeft: ln.startsWith('- ') ? 12 : 0 }}>
                        {ln.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((tok, ti) => {
                          if (tok.startsWith('**') && tok.endsWith('**')) return <strong key={ti}>{tok.slice(2, -2)}</strong>;
                          if (tok.startsWith('`') && tok.endsWith('`')) {
                            return (
                              <code key={ti} className="mono" style={{ fontSize: '0.9em', padding: '1px 5px', borderRadius: 4, background: 'var(--surface-subtle)' }}>
                                {tok.slice(1, -1)}
                              </code>
                            );
                          }
                          return <span key={ti}>{tok}</span>;
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="card tools-empty" style={{ textAlign: 'center', padding: 36 }}>
              <div className="icon-box icon-box-accent"><FileText size={24}/></div>
              {query.trim() ? 'По этому запросу нет конспектов.' : 'Начните с нового конспекта или добавьте готовые учебные примеры.'}
              {!query.trim() && <div style={{ marginTop: 16 }}><button type="button" className="btn btn-primary" onClick={createEmptyNote}>Создать конспект</button></div>}
            </div>
          )}
        </div>
      )}

      {tab === 'notes' && <StudyPlaybook courseId="notes" />}

      {genOpen && <NotesGeneratorModal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        onToast={onToast}
        onGenerated={(res, subject, customPrompt) => {
          const newNote: StudyNote = {
            id: 'note_'+crypto.randomUUID(),
            title: res.title,
            subject: subject || 'Общее',
            tags: [res.sourceKind],
            content: res.markdown,
            sourceKind: res.sourceKind,
            sourceName: res.sourceName,
            customPrompt: customPrompt || undefined,
            pinned: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          setNotes((prev) => [newNote, ...prev]);
          setQuery('');
          setSelectedId(newNote.id);
          setEditMode(false);
          setTab('notes');
          revealEditorOnMobile();
          if (res.cards.length > 0) {
            const linked = res.cards.map((c) => ({ ...c, noteId: newNote.id }));
            setCards((prev) => [...linked, ...prev]);
          }
          onActivity();
          onToast?.(`Конспект готов! Автокарточек: ${res.cards.length}`);
        }}
      />}
    </div>
  );
}
