import { useEffect, useRef, useState } from 'react';
import './languages/languageWorkspace.css';
import {
  Eye,
  EyeOff,
  Mic,
  MicOff,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import type { EnglishDialogue } from '../data/englishDialogues';
import {
  isSpeechRecognitionAvailable,
  recognizeEnglishOnce,
  scoreSpeechSimilarity,
  speakEnglish,
  stopEnglishSpeech,
} from '../data/englishTypes';

interface EnglishDialoguesLabProps {
  dialogues: EnglishDialogue[];
  accent: 'en-US' | 'en-GB';
  onSpeakingReward: (xp: number) => void;
  onToast?: (msg: string) => void;
}

export function EnglishDialoguesLab({
  dialogues,
  accent,
  onSpeakingReward,
  onToast,
}: EnglishDialoguesLabProps) {
  const [selectedId, setSelectedId] = useState(dialogues[0]?.id ?? '');
  const [hideEnglish, setHideEnglish] = useState(false);
  const [hideRu, setHideRu] = useState(false);
  const [slow, setSlow] = useState(false);
  const [playingLineIdx, setPlayingLineIdx] = useState<number | null>(null);
  const [listeningLineIdx, setListeningLineIdx] = useState<number | null>(null);
  const [shadowScores, setShadowScores] = useState<Record<string, number>>({});
  const stopSeqRef = useRef(false);
  const stopRecRef = useRef<(() => void) | null>(null);

  const dialogue: EnglishDialogue =
    dialogues.find((d) => d.id === selectedId) ?? dialogues[0];

  useEffect(() => {
    return () => {
      stopSeqRef.current = true;
      stopEnglishSpeech();
      stopRecRef.current?.();
    };
  }, []);

  if(!dialogue)return <div className="lang-empty">На этой ступени нет диалогов.</div>;

  function playLine(idx: number) {
    stopSeqRef.current = true;
    setPlayingLineIdx(idx);
    const ok = speakEnglish(dialogue.lines[idx].en, slow ? 0.72 : 1, accent, () => {
      setPlayingLineIdx((cur) => (cur === idx ? null : cur));
    });
    if (!ok) {
      setPlayingLineIdx(null);
      onToast?.('Синтезатор речи недоступен в этом браузере');
    }
  }

  function playFullDialogue() {
    if (playingLineIdx !== null) {
      stopSeqRef.current = true;
      stopEnglishSpeech();
      setPlayingLineIdx(null);
      return;
    }
    stopSeqRef.current = false;
    const step = (idx: number) => {
      if (stopSeqRef.current || idx >= dialogue.lines.length) {
        setPlayingLineIdx(null);
        return;
      }
      setPlayingLineIdx(idx);
      const ok = speakEnglish(dialogue.lines[idx].en, slow ? 0.72 : 1, accent, () => {
        window.setTimeout(() => step(idx + 1), 320);
      });
      if (!ok) {
        setPlayingLineIdx(null);
        onToast?.('Синтезатор речи недоступен в этом браузере');
      }
    };
    step(0);
  }

  function handleShadowLine(idx: number) {
    const key = `${dialogue.id}_${idx}`;
    if (listeningLineIdx === idx) {
      stopRecRef.current?.();
      setListeningLineIdx(null);
      return;
    }
    if (!isSpeechRecognitionAvailable()) {
      onToast?.('Распознавание речи в этом браузере недоступно. Прослушайте образец, скройте английский и повторите сами. Оценка не ставится.');
      return;
    }
    stopEnglishSpeech();
    setListeningLineIdx(idx);
    stopRecRef.current = recognizeEnglishOnce(
      accent,
      (transcript) => {
        setListeningLineIdx(null);
        const score = Math.round(scoreSpeechSimilarity(transcript, dialogue.lines[idx].en) * 100);
        setShadowScores((prev) => ({ ...prev, [key]: score }));
        if (score >= 60) {
          onSpeakingReward(5);
          onToast?.(`Отлично! Совпадение: ${score}% (+5 XP)`);
        } else {
          onToast?.(`Распознано: «${transcript}» (${score}%). Попробуйте чуть медленнее.`);
        }
      },
      (err) => {
        setListeningLineIdx(null);
        onToast?.(err);
      },
    );
  }

  return (
    <div className="lang-lab">
      <div className="lang-section-intro"><h2>Диалоги и речь</h2><p>Выберите ситуацию. Сначала послушайте реплики, затем скройте перевод и повторите их сами.</p></div>
      <div className="lang-index" role="group" aria-label="Выбор диалога">
        {dialogues.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`btn btn-sm ${d.id === dialogue.id ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={d.id===dialogue.id}
            onClick={() => {
              stopSeqRef.current = true;
              stopEnglishSpeech();
              setPlayingLineIdx(null);
              stopRecRef.current?.();
              setListeningLineIdx(null);
              setSelectedId(d.id);
            }}
          >
            <span className="mono">{d.cefr}</span> {d.title}
          </button>
        ))}
      </div>

      {/* Карточка диалога */}
      <div className="card lang-content-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="badge lang-level mono">{dialogue.cefr}</span>
              <h3 style={{margin:0}}>{dialogue.title}</h3>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{dialogue.situation}</div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={playFullDialogue}>
              {playingLineIdx !== null ? <Square size={13} /> : <Play size={13} fill="currentColor" />}
              {playingLineIdx !== null ? 'Остановить' : 'Весь диалог'}
            </button>
            <button type="button" className={`btn btn-sm ${slow ? 'btn-primary' : 'btn-secondary'}`} aria-label="Медленный темп озвучки" aria-pressed={slow} onClick={() => setSlow((s) => !s)}>
              {slow ? '0.72×' : '1.0×'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" aria-label={hideEnglish?'Показать английский текст':'Скрыть английский текст'} aria-pressed={hideEnglish} onClick={() => setHideEnglish((h) => !h)}>
              {hideEnglish ? <Eye size={13} /> : <EyeOff size={13} />} EN
            </button>
            <button type="button" className="btn btn-secondary btn-sm" aria-label={hideRu?'Показать перевод':'Скрыть перевод'} aria-pressed={hideRu} onClick={() => setHideRu((h) => !h)}>
              {hideRu ? <Eye size={13} /> : <EyeOff size={13} />} RU
            </button>
          </div>
        </div>

        <div className="card-subtle lang-glossary">
          <strong>Ключевые обороты:</strong>
          {dialogue.keyPhrases.map((kp) => (
            <span key={kp.en} className="badge">{kp.en} — {kp.ru}</span>
          ))}
        </div>

        {/* Реплики */}
        <div className="lang-dialogue-list">
          {dialogue.lines.map((line, idx) => {
            const active = playingLineIdx === idx;
            const recActive = listeningLineIdx === idx;
            const score = shadowScores[`${dialogue.id}_${idx}`];
            const alignRight = line.speaker === 'B';
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: alignRight ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  className="card-subtle lang-dialogue-turn" data-speaker={line.speaker} data-active={active}
                  style={{
                    width: '100%',
                    maxWidth: 620,
                    borderColor: active ? 'var(--accent)' : undefined,
                    background: active ? 'var(--accent-soft)' : undefined,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="lang-role">{line.name}</span>
                    <div className="lang-control-row">
                      {score !== undefined && (
                        <span className={`badge mono ${score >= 60 ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: 10.5 }}>
                          {score}%
                        </span>
                      )}
                      <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '4px 7px' }} onClick={() => playLine(idx)}>
                        <Volume2 size={14} /> Слушать
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${recActive ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ padding: '4px 8px', fontSize: 11.5 }}
                        onClick={() => handleShadowLine(idx)}
                      >
                        {recActive ? <MicOff size={13} /> : <Mic size={13} />}
                        {recActive ? 'Слушаю…' : 'Повторить'}
                      </button>
                    </div>
                  </div>
                  <div className="lang-reply" lang={hideEnglish?'ru':'en'}>
                    {hideEnglish ? '• • • (нажмите «EN», чтобы открыть текст)' : line.en}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {hideRu ? '• • • (нажмите «RU», чтобы открыть перевод)' : line.ru}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
