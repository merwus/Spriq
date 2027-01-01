import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useVisibleNow } from '../useVisibleNow';
import { Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  exportCardsToTsv,
  gradeFlashcardSm2,
  makeFlashcard,
  type NoteFlashcard,
} from '../../services/notesStore';

interface NotesFlashcardsViewProps {
  cards: NoteFlashcard[];
  onChangeCards: (next: NoteFlashcard[]) => void;
  onReviewed: () => void;
  onToast?: (msg: string) => void;
}

export function NotesFlashcardsView({
  cards,
  onChangeCards,
  onReviewed,
  onToast,
}: NotesFlashcardsViewProps) {
  const [session, setSession] = useState<string[] | null>(null);
  const [now] = useVisibleNow();
  const [reviewed,setReviewed]=useState<string[]>([]);
  const graded=useRef(new Set<string>());
  const [revealedId,setRevealedId]=useState<string|null>(null);
  const face=useRef<HTMLButtonElement>(null);
  const [frontInput, setFrontInput] = useState('');
  const [backInput, setBackInput] = useState('');

  const dueCards = cards.filter((c) => c.dueAt <= now);
  const byId=new Map(cards.map(card=>[card.id,card]));
  const remaining=session?.filter(id=>!reviewed.includes(id)&&byId.has(id))??[];
  const currentCard=byId.get(remaining[0]);
  const flipped=Boolean(currentCard&&revealedId===currentCard.id);
  const idx=reviewed.length;
  const skipped=(session?.length??0)-idx-remaining.length;
  useLayoutEffect(()=>{if(currentCard)face.current?.focus({preventScroll:true});},[currentCard?.id]);
  function grade(q:1|2|3|4){
    if(!currentCard||!flipped||graded.current.has(currentCard.id))return;
    graded.current.add(currentCard.id);
    onChangeCards(cards.map(c=>c.id===currentCard.id?gradeFlashcardSm2(c,q):c));
    onReviewed();setRevealedId(null);setReviewed(ids=>[...ids,currentCard.id]);
  }

  useEffect(() => {
    if (!session || !currentCard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable=true]'))) return;
      if (e.code === 'Space' && !(e.target instanceof Element && e.target.closest('button'))) {
        e.preventDefault();
        setRevealedId(id=>id===currentCard.id?null:currentCard.id);
      } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
        const q = Number(e.key) as 1 | 2 | 3 | 4;
        grade(q);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, flipped, currentCard, cards, onChangeCards, onReviewed]);

  function handleExportTsv() {
    const tsv = exportCardsToTsv(cards);
    const blob = new Blob([tsv], { type: 'text/tab-separated-values;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spriq_notes_flashcards.tsv';
    a.click();
    URL.revokeObjectURL(url);
    onToast?.('Колода экспортирована в TSV');
  }

  function handleAddManual() {
    if (!frontInput.trim() || !backInput.trim()) return;
    onChangeCards([makeFlashcard(frontInput, backInput, null, 'Своя карточка'), ...cards]);
    setFrontInput('');
    setBackInput('');
    onToast?.('Карточка добавлена');
  }

  if (session && !currentCard) {
    return <section className="card tools-feedback" aria-live="polite"><h2>Повторение завершено</h2><p>Проверено карточек: {idx} из {session.length}. {skipped>0&&('Недоступных карточек пропущено: '+skipped+'. ')}Следующие даты проверенных карточек обновлены.</p><button className="btn btn-primary" onClick={() => setSession(null)}>Вернуться к колоде</button></section>;
  }

  if (session && currentCard) {
    return (
      <div className="tools-flashcard-session" style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setSession(null); setRevealedId(null); }}>
            ← К списку карточек
          </button>
          <span className="badge mono">
            Проверено: {idx} · Осталось: {remaining.length}
          </span>
        </div>

        <button
          type="button"
          ref={face}
          aria-pressed={flipped}
          className="card tools-flashcard-face"
          style={{
            minHeight: 240,
            padding: '28px 24px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            gap: 14,
            cursor: 'pointer',
          }}
          onClick={()=>setRevealedId(id=>id===currentCard.id?null:currentCard.id)}
        >
          <span className="badge">{currentCard.subject}</span>
          <div key={currentCard.id} className="tools-reveal" style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.5 }}>{currentCard.front}</div>
          {flipped ? (
            <div
              className="card-subtle tools-reveal"
              style={{ width: '100%', fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.6 }}
            >
              {currentCard.back}
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Нажмите на карточку или Space, чтобы увидеть ответ
            </div>
          )}
        </button>

        {flipped ? (
          <div className="tools-flashcard-grades" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
            {([['1 · Снова', 1], ['2 · Трудно', 2], ['3 · Хорошо', 3], ['4 · Легко', 4]] as const).map(([lbl, q]) => (
              <button
                key={lbl}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  grade(q);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        ) : (
          <button type="button" className="btn btn-primary" onClick={()=>setRevealedId(currentCard.id)}>
            Показать ответ
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="tools-panel-enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <strong style={{ fontSize: 15.5 }}>Колода карточек повторения (SM-2)</strong>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Всего: {cards.length} • К повтору сегодня: {dueCards.length}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={cards.length === 0} onClick={handleExportTsv}>
            <Download size={13} /> Экспорт TSV
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={cards.length === 0}
            onClick={() => { const due = cards.filter((c) => c.dueAt <= Date.now()); setSession((due.length ? due : cards).map((c) => c.id)); graded.current=new Set();setReviewed([]);setRevealedId(null); }}
          >
            <RotateCcw size={13} /> {dueCards.length > 0 ? `Повторить (${dueCards.length})` : 'Тренировать все'}
          </button>
        </div>
      </div>

      {/* Ручное добавление карточки */}
      <div className="card-subtle" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="input" style={{ flex: '1 1 200px' }} aria-label="Вопрос или термин новой карточки" value={frontInput} onChange={(e) => setFrontInput(e.target.value)} placeholder="Вопрос / термин…" />
        <input className="input" style={{ flex: '1 1 220px' }} aria-label="Ответ или формула новой карточки" value={backInput} onChange={(e) => setBackInput(e.target.value)} placeholder="Ответ / формула…" />
        <button type="button" className="btn btn-secondary btn-sm" disabled={!frontInput.trim() || !backInput.trim()} onClick={handleAddManual}>
          <Plus size={14} /> Добавить
        </button>
      </div>

      {/* Список карточек */}
      <div className="tools-flashcard-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
        {cards.length === 0 && <div className="card tools-empty"><strong>Пока нет карточек</strong><span>Создайте их из конспекта или добавьте вопрос и ответ выше.</span></div>}
        {cards.map((c) => (
          <div key={c.id} className="card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
              <strong style={{ fontSize: 13.5, lineHeight: 1.4 }}>{c.front}</strong>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: 3 }}
                aria-label="Удалить карточку"
                onClick={() => { if (window.confirm(`Удалить карточку «${c.front}»?`)) onChangeCards(cards.filter((x) => x.id !== c.id)); }}
              >
                <Trash2 size={13} />
              </button>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{c.back}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 'auto' }}>
              {c.subject} • интервал: {c.intervalDays} дн.
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
