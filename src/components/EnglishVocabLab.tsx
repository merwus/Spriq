import {useVisibleNow} from './useVisibleNow';
import { useEffect, useMemo, useState } from 'react';
import './languages/languageWorkspace.css';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Loader2,
  Mic,
  X,
  Search,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { CEFR_ORDER } from '../data/englishCourseData';
import { stopEnglishSpeech, type CefrLevel, type EnglishVocabItem } from '../data/englishTypes';
import { useDialogFocus } from './useDialogFocus';
import { EnglishSpeechStatus } from './EnglishSpeechStatus';
import { useEnglishPlayback } from './useEnglishPlayback';
import { PronunciationPractice } from './languages/PronunciationPractice';
import {
  formatNextIntervalLabel,
  getEnglishSrsSummary,
  isWordDue,
  type WordSrsMap,
} from '../services/englishSrs';
import { loadVocabLevel, type VocabManifest } from '../services/englishVocabLoader';
import type { ReviewQuality } from '../types';

const PAGE_SIZE = 36;

type StatusFilter = 'all' | 'new' | 'due' | 'learning' | 'mastered' | 'leech';

interface EnglishVocabLabProps {
  manifest: VocabManifest;
  initialLevel: CefrLevel;
  suspended?: boolean;
  srsMap: WordSrsMap;
  learnedIds: string[];
  accent: 'en-US' | 'en-GB';
  onSpeak: (text: string, rate?: number) => void;
  onGradeWord: (item: EnglishVocabItem, quality: ReviewQuality) => void;
  onToggleLearned: (wordId: string) => void;
  onStartDynamicSession: (kind: 'new_words' | 'srs_review' | 'level_sprint', cefr: CefrLevel, items: EnglishVocabItem[]) => void;
}

export function EnglishVocabLab({
  manifest,
  initialLevel,
  suspended=false,
  srsMap,
  learnedIds,
  accent,
  onSpeak,
  onGradeWord,
  onToggleLearned,
  onStartDynamicSession,
}: EnglishVocabLabProps) {
  const [level, setLevel] = useState<CefrLevel>(initialLevel);
  const [items, setItems] = useState<EnglishVocabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt,setLoadAttempt]=useState(0);
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [page, setPage] = useState(0);
  const [flashcardMode, setFlashcardMode] = useState(false);
  const [cardIdx, setCardIdx] = useState(0);
  const [revealedId,setRevealedId]=useState<string|null>(null);
  const [cursorId,setCursorId]=useState<string|null>(null);
  const [practiceItem,setPracticeItem]=useState<EnglishVocabItem|null>(null);
  const [practiceMode,setPracticeMode]=useState<'word'|'example'>('word');
  const [practiceBusy,setPracticeBusy]=useState(false);
  const playback=useEnglishPlayback();
  function closePractice(){stopEnglishSpeech();setPracticeItem(null);setPracticeBusy(false);}
  const practiceDialog=useDialogFocus(Boolean(practiceItem)&&!suspended,closePractice);
  function openPractice(item:EnglishVocabItem,trigger:HTMLButtonElement){
    // Use the opener as the return point even in browsers that do not focus
    // buttons automatically on pointer activation.
    trigger.focus({preventScroll:true});
    stopEnglishSpeech();
    setPracticeBusy(false);setPracticeMode('word');setPracticeItem(item);
  }
  useEffect(()=>()=>stopEnglishSpeech(),[]);

  // Лёгкий debounce поиска для мгновенного отклика на 1 000–2 000 словах
  useEffect(() => {
    const t = window.setTimeout(() => {
      setQuery(queryInput.trim().toLowerCase());
      setPage(0);
      setCardIdx(0);setCursorId(null);setRevealedId(null);
    }, 150);
    return () => window.clearTimeout(t);
  }, [queryInput]);

  useEffect(() => {
    let active = true;
    loadVocabLevel(level)
      .then((data) => {
        if (!active) return;
        setItems(data);
        setPage(0);
        setCardIdx(0);setCursorId(null);setRevealedId(null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Не удалось загрузить словарь уровня. Проверьте соединение или обновите страницу.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [level,loadAttempt]);

  const [now]=useVisibleNow();const day=new Date(now).toISOString().slice(0,10);
  const learnedSet = useMemo(() => new Set(learnedIds), [learnedIds]);
  const srsSummary = useMemo(() => getEnglishSrsSummary(srsMap, level), [srsMap, level,day]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (posFilter !== 'ALL' && item.partOfSpeech !== posFilter) return false;
      const rec = srsMap[item.id];
      const isLearned = learnedSet.has(item.id) || rec?.status === 'mastered';

      if (statusFilter === 'new' && (rec || learnedSet.has(item.id))) return false;
      if (statusFilter === 'due' && !isWordDue(rec)) return false;
      if (statusFilter === 'learning' && rec?.status !== 'learning' && rec?.status !== 'review') return false;
      if (statusFilter === 'mastered' && !isLearned) return false;
      if (statusFilter === 'leech' && (rec?.lapses ?? 0) < 2) return false;

      if (!query) return true;
      return (
        item.word.toLowerCase().includes(query) ||
        item.translation.toLowerCase().includes(query) ||
        item.example.toLowerCase().includes(query)
      );
    });
  }, [items, posFilter, statusFilter, query, srsMap, learnedSet,day]);
  const cursorIndex=cursorId?filtered.findIndex(w=>w.id===cursorId):-1;
  const safeIdx=cursorIndex>=0?cursorIndex:cardIdx%Math.max(1,filtered.length);
  const cardFlipped=Boolean(filtered[safeIdx]&&revealedId===filtered[safeIdx].id);
  function nextCard(){setRevealedId(null);const next=(safeIdx+1)%Math.max(1,filtered.length);setCardIdx(next);setCursorId(filtered[next]?.id??null);}

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  // Горячие клавиши в тренажёре SRS-карточек (Space — переворот, 1–4 — оценка, A — озвучка)
  useEffect(() => {
    if(suspended||practiceItem||!flashcardMode||filtered.length===0)return;
    function onKey(e: KeyboardEvent) {
      if(e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||(e.target instanceof Element&&e.target.closest('input,textarea,select,a,summary,[contenteditable=true]')))return;
      const button=e.target instanceof Element?e.target.closest('button'):null;
      if(button&&!button.classList.contains('lang-vocab-face'))return;
      const item = filtered[safeIdx];
      if (!item) return;
      if (e.key === ' ') {
        if(button)return; // native button Space handles the card, don't flip twice
        e.preventDefault();
        setRevealedId(id=>id===item.id?null:item.id);
      } else if (e.key.toLowerCase() === 'a' || e.key.toLowerCase() === 'ф') {
        onSpeak(item.word);
      } else if (cardFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        const map: ReviewQuality[] = ['again', 'hard', 'good', 'easy'];
        nextCard();onGradeWord(item,map[Number(e.key)-1]);
      } else if (e.key === 'ArrowRight') {
        nextCard();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flashcardMode,filtered,safeIdx,cardFlipped,onSpeak,onGradeWord,statusFilter,practiceItem,suspended]);

  const levelMeta = manifest.levels[level];

  return (
    <div className="lang-vocab">
      <div className="lang-section-intro"><span className="lang-kicker">Слова в контексте</span><h2>Словарь и повторение</h2><p>Выберите уровень, найдите нужные слова или начните тренировку. Оценивайте карточки, чтобы планировать следующие повторения.</p></div>
      <div className="card lang-vocab-overview" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '14px 18px' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="badge badge-accent mono">Всего слов: {manifest.total.toLocaleString('ru-RU')}</span>
          <span className="badge badge-warning tabular"><Flame size={12} /> К повтору (SRS): {srsSummary.due}</span>
          <span className="badge badge-success tabular">Освоено: {srsSummary.mastered}</span>
          {srsSummary.leeches > 0 && (
            <span className="badge tabular" style={{ color: 'var(--danger)' }}>Трудных: {srsSummary.leeches}</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${srsSummary.due > 0 ? 'btn-secondary' : 'btn-primary'}`}
            disabled={loading || items.length === 0}
            onClick={() => onStartDynamicSession('new_words', level, items)}
          >
            <Sparkles size={13} /> Учить новые ({level})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${srsSummary.due > 0 ? 'btn-primary' : 'btn-secondary'}`}
            style={srsSummary.due === 0 ? { opacity: 0.72 } : undefined}
            disabled={loading || items.length === 0 || !srsSummary.due}
            onClick={() => onStartDynamicSession('srs_review', level, items)}
            title={
              srsSummary.due > 0
                ? `Повторить ${srsSummary.due} карточек по алгоритму SM-2`
                : 'Сейчас карточек к повтору нет — можно пройти внеплановый повтор'
            }
          >
            <Zap size={13} /> Повтор SRS ({srsSummary.due} к повтору)
          </button>
        </div>
      </div>

      {/* Выбор ступени CEFR с реальным количеством слов */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {CEFR_ORDER.map((lvl) => (
          <button
            key={lvl}
            type="button"
            className={`btn btn-sm mono ${level === lvl ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={level===lvl}
            onClick={() => { if (lvl !== level) { setLoading(true); setLoadError(null); setLevel(lvl); } }}
          >
            {lvl} <span style={{ opacity: 0.78, fontSize: 11 }}>{manifest.levels[lvl]?.count ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Панель поиска и фильтров */}
      <div className="lang-filterbar" style={{justifyContent:'space-between'}}>
        <div className="lang-control-row" style={{flex:'1 1 360px'}}>
          <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 280 }}>
            <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: 11 }} />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              aria-label="Поиск по английскому словарю" value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={`Поиск среди ${levelMeta?.count ?? 0} слов ${level}…`}
            />
          </div>

          <select
            className="input"
            style={{ width: 'auto', minWidth: 162, height: 38, whiteSpace: 'nowrap' }}
            aria-label="Статус изучения" value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilter);
              setPage(0);
              setCardIdx(0);setCursorId(null);setRevealedId(null);
            }}
          >
            <option value="all">Все статусы</option>
            <option value="new">Новые</option>
            <option value="due">К повтору (SRS)</option>
            <option value="learning">В изучении</option>
            <option value="mastered">Освоенные</option>
            <option value="leech">Сложные (ошибки)</option>
          </select>

          <select
            className="input"
            style={{ width: 'auto', minWidth: 170, height: 38, whiteSpace: 'nowrap' }}
            aria-label="Часть речи" value={posFilter}
            onChange={(e) => {
              setPosFilter(e.target.value);
              setPage(0);
              setCardIdx(0);setCursorId(null);setRevealedId(null);
            }}
          >
            <option value="ALL">Все части речи</option>
            <option value="n.">Сущ. (n.)</option>
            <option value="v.">Глаг. (v.)</option>
            <option value="adj.">Прил. (adj.)</option>
            <option value="adv.">Нареч. (adv.)</option>
            <option value="prep.">Предл. (prep.)</option>
          </select>
        </div>

        <button
          type="button"
          className={`btn btn-sm ${flashcardMode ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={flashcardMode}
          onClick={() => {
            setFlashcardMode((m) => !m);
            setRevealedId(null);
            setCardIdx(0);setCursorId(null);setRevealedId(null);
          }}
        >
          {flashcardMode ? 'К списку слов' : 'Карточки SM-2'}
        </button>
      </div>

      {loading ? (
        <div className="card lang-empty" role="status">
          <Loader2 size={18} className="spin" /> Загрузка словаря {level}…
        </div>
      ) : loadError ? (
        <div className="lang-empty" role="alert"><p>{loadError}</p><button className="btn btn-primary" type="button" onClick={()=>{setLoading(true);setLoadError(null);setLoadAttempt(n=>n+1)}}>Повторить загрузку</button></div>
      ) : filtered.length === 0 ? (
        <div className="lang-empty" role="status"><p>По текущим фильтрам слов не найдено. Сбросьте поиск или выберите другой статус.</p><button className="btn btn-secondary" type="button" onClick={()=>{setQueryInput('');setQuery('');setStatusFilter('all');setPosFilter('ALL');setPage(0);setCardIdx(0);setCursorId(null);setRevealedId(null);setRevealedId(null);}}>Сбросить фильтры</button></div>
      ) : flashcardMode ? (() => {
        const item = filtered[safeIdx];
        const rec = srsMap[item.id];
        return (
          <div className="lang-vocab-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button
              type="button"
              className="card lang-vocab-face" aria-pressed={cardFlipped} aria-label={cardFlipped?'Показать английское слово':'Показать перевод: '+item.word}
              onClick={() => setRevealedId(id=>id===item.id?null:item.id)}
              style={{
                minHeight: 250,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                textAlign: 'center',
                cursor: 'pointer',
                padding: 32,
              }}
            >
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                <span className="badge mono">{item.cefr} • {item.partOfSpeech}</span>
                {item.verbForms && <span className="badge badge-info mono">V2/V3: {item.verbForms}</span>}
                {rec && <span className="badge">{rec.status === 'mastered' ? 'Освоено' : `Интервал: ${rec.interval} дн.`}</span>}
              </div>

              <div key={item.id+':'+String(cardFlipped)} className="lang-word-title" lang={cardFlipped?'ru':'en'}>
                {cardFlipped ? item.translation : item.word}
              </div>

              {!cardFlipped && item.transcription && (
                <div className="mono" style={{ fontSize: 14.5, color: 'var(--text-muted)' }}>
                  {item.transcription}
                </div>
              )}

              {cardFlipped && item.example && (
                <div className="lang-vocab-reveal" style={{ fontSize: 14, color: 'var(--text-secondary)', maxWidth: 440, marginTop: 6, lineHeight: 1.55 }}>
                  <div lang="en">«{item.example}»</div>
                  {item.exampleRu && <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>{item.exampleRu}</div>}
                </div>
              )}

              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 8 }}>
                Нажмите карточку, чтобы {cardFlipped?'вернуться к слову':'увидеть перевод'} · {safeIdx + 1}/{filtered.length}
              </div>
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSpeak(item.word)}>
                <Volume2 size={14} /> Слово
              </button>
              {item.example && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSpeak(item.example, 0.9)}>
                  <Volume2 size={14} /> Пример
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={event=>openPractice(item,event.currentTarget)} aria-label={'Тренировать произношение: '+item.word}><Mic size={14}/> Произношение</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={nextCard}>
                Пропустить <ChevronRight size={14} />
              </button>
            </div>

            {cardFlipped && (
              <div className="lang-review-grid">
                {(
                  [
                    ['again', '1. Снова', 'var(--danger)'],
                    ['hard', '2. Сложно', 'var(--warning)'],
                    ['good', '3. Хорошо', 'var(--accent)'],
                    ['easy', '4. Легко', 'var(--success)'],
                  ] as Array<[ReviewQuality, string, string]>
                ).map(([q, label, color]) => (
                  <button
                    key={q}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flexDirection: 'column', padding: '10px 6px', borderColor: color, gap: 2 }}
                    onClick={() => {
                      nextCard();onGradeWord(item,q);
                    }}
                  >
                    <strong style={{ color, fontSize: 12.5 }}>{label}</strong>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {formatNextIntervalLabel(rec, q)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })() : (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, color: 'var(--text-muted)', flexWrap: 'wrap', gap: 8 }}>
            <span>
              Уровень <strong>{level}</strong>: показано {pageItems.length} из {filtered.length} (с примерами в выборке: {filtered.filter(item => item.example).length})
            </span>
            <span>Страница {safePage + 1} / {totalPages}</span>
          </div>

          <div key={level+':'+statusFilter+':'+posFilter+':'+safePage} className="lang-vocab-grid">
            {pageItems.map((item) => {
              const rec = srsMap[item.id];
              const isLearned = learnedSet.has(item.id) || rec?.status === 'mastered';
              const due = isWordDue(rec);
              return (
                <div
                  key={item.id}
                  className="card lang-word-card"
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                    borderColor: due ? 'var(--warning-border)' : isLearned ? 'var(--success-border)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong lang="en" className="lang-word-title">{item.word}</strong>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.transcription}</span>
                      </div>
                      <div style={{ fontSize: 13.5, color: 'var(--accent)', fontWeight: 600 }}>
                        {item.translation}{' '}
                        <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: 11 }}>({item.partOfSpeech})</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ padding: 5 }} onClick={() => onSpeak(item.word)} aria-label="Озвучить">
                        <Volume2 size={14} />
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${isLearned ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ padding: 5 }}
                        onClick={() => onToggleLearned(item.id)}
                        aria-pressed={isLearned} aria-label={isLearned ? 'Снять отметку' : 'Отметить выученным'}
                      >
                        <Check size={13} />
                      </button>
                    </div>
                  </div>
                  {item.verbForms && (
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--info)' }}>
                      Формы: {item.verbForms}
                    </div>
                  )}
                  {item.example && (
                    <><div className="lang-example" lang="en">{item.example}</div>{item.exampleRu&&<div>{item.exampleRu}</div>}</>
                  )}
                  <button type="button" className="btn btn-secondary btn-sm" onClick={event=>openPractice(item,event.currentTarget)}
                    style={{alignSelf:'flex-start',whiteSpace:'normal',maxWidth:'100%',marginTop:4}}
                    aria-label={'Тренировать произношение: '+item.word}><Mic size={14}/> Произношение</button>
                  {rec && (
                    <div style={{ fontSize: 10.5, color: due ? 'var(--warning)' : 'var(--text-muted)' }}>
                      {due ? 'Повторить сегодня' : `След. повтор: ${rec.dueDate}`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="lang-pagination">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft size={14} /> Назад
              </button>
              <span className="badge mono">{safePage + 1} / {totalPages}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={safePage + 1 >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              >
                Вперёд <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      )}
      {practiceItem&&!suspended&&<div className="lang-modal" onClick={closePractice}
        style={{position:'fixed',inset:0,zIndex:1800,display:'flex',justifyContent:'center',alignItems:'center',padding:12,background:'rgba(15,23,42,.53)',overflowY:'auto'}}>
        <div ref={practiceDialog} role="dialog" aria-modal="true" tabIndex={-1}
          aria-label={'Практика речи: '+practiceItem.word} className="card lang-modal-panel"
          onClick={event=>event.stopPropagation()}
          style={{width:'100%',maxWidth:620,maxHeight:'85dvh',overflowY:'auto',display:'grid',gap:12,minWidth:0}}>
          <header style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:8}}>
            <div style={{minWidth:0}}>
              <span className="badge badge-accent">Практика речи</span>
              <h3 lang="en" style={{margin:'6px 0 2px',overflowWrap:'anywhere'}}>{practiceItem.word}</h3>
              <span style={{fontSize:13,color:'var(--text-secondary)'}}>{practiceItem.translation}</span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={closePractice} aria-label="Закрыть практику речи"><X size={18}/></button>
          </header>
          {practiceItem.example&&<div role="group" aria-label="Материал для произношения" style={{display:'flex',gap:7,flexWrap:'wrap'}}>
            <button type="button" className={'btn btn-sm '+(practiceMode==='word'?'btn-primary':'btn-secondary')}
              disabled={practiceBusy} aria-pressed={practiceMode==='word'} onClick={()=>{stopEnglishSpeech();setPracticeMode('word');}}>Слово</button>
            <button type="button" className={'btn btn-sm '+(practiceMode==='example'?'btn-primary':'btn-secondary')}
              disabled={practiceBusy} aria-pressed={practiceMode==='example'} onClick={()=>{stopEnglishSpeech();setPracticeMode('example');}}>Фраза из примера</button>
          </div>}
          <EnglishSpeechStatus accent={accent} compact/>
          <PronunciationPractice key={practiceItem.id+':'+practiceMode+':'+accent}
            target={practiceMode==='example'?practiceItem.example:practiceItem.word} locale={accent}
            onPlayModel={rate=>onSpeak(practiceMode==='example'?practiceItem.example:practiceItem.word,rate??1)}
            onStopModel={stopEnglishSpeech} modelPlaying={playback.busy} onBusyChange={setPracticeBusy}/>
          <p style={{margin:0,fontSize:12.5,lineHeight:1.55,color:'var(--text-secondary)'}}>
            Практика проверяет совпадение слов, а не знание перевода или качество произношения. Она не меняет отметку «Выучено» и расписание SM-2; оцените знание отдельно на карточке.
          </p>
        </div>
      </div>}
    </div>
  );
}
