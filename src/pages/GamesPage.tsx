import '../learningTools.css';
import { useEffect, useState } from 'react';
import { Crosshair, Crown } from 'lucide-react';
import { BattleshipGame } from '../components/BattleshipGame';
import { ChessGame } from '../components/ChessGame';

interface GamesPageProps {
  gamesWon: number;
  gamesPlayed: number;
  onGameEnd: (won: boolean) => void;
}

const ACTIVE_GAME_KEY = 'spriq_games_active_v1';

function loadActiveGame(): 'chess' | 'battleship' | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_GAME_KEY);
    if (raw === 'chess' || raw === 'battleship') return raw;
  } catch {
    // ignore
  }
  return null;
}

export function GamesPage({ gamesWon, gamesPlayed, onGameEnd }: GamesPageProps) {
  const [game, setGame] = useState<'chess' | 'battleship' | null>(() => loadActiveGame());

  useEffect(() => {
    try {
      if (game === null) window.localStorage.removeItem(ACTIVE_GAME_KEY);
      else window.localStorage.setItem(ACTIVE_GAME_KEY, game);
    } catch {
      // ignore
    }
  }, [game]);

  return (
    <div className="tools-page games-page">
      <div className="page-header">
        <div>
          <span className="tools-eyebrow">Стратегия и логика</span>
          <h1 className="page-title">Интеллектуальные мини-игры</h1>
          <p className="page-subtitle">
            Выберите игру: полноценные шахматы по правилам FIDE или морской бой с ручной
            расстановкой флота и тактическим ботом. Прогресс сохраняется автоматически при смене вкладок.
          </p>
        </div>
        <span className="badge tabular">
          Побед: {gamesWon} / {gamesPlayed}
        </span>
      </div>

      {!game && (
        <div className="grid-2">
          <button
            type="button"
            className="card card-interactive tools-entry-card games-entry-card"
            onClick={() => setGame('chess')}
          >
            <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
              <Crown size={22} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Шахматы</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Квадратная доска, векторные фигуры, плавные анимации ходов, превращение пешек и
              история партии по правилам FIDE.
            </div>
          </button>

          <button
            type="button"
            className="card card-interactive tools-entry-card games-entry-card"
            onClick={() => setGame('battleship')}
          >
            <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
              <Crosshair size={22} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Морской бой</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Ручная расстановка кораблей с поворотом и предпросмотром, кнопка случайной генерации,
              поэтапная анимация залпов и умный бот.
            </div>
          </button>
        </div>
      )}

      {game && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 16,
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${game === 'chess' ? 'active' : ''}`}
                onClick={() => setGame('chess')}
              >
                <Crown size={14} /> Шахматы
              </button>
              <button
                type="button"
                className={`segmented-btn ${game === 'battleship' ? 'active' : ''}`}
                onClick={() => setGame('battleship')}
              >
                <Crosshair size={14} /> Морской бой
              </button>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGame(null)}>
              Все игры
            </button>
          </div>

          {game === 'chess' ? (
            <ChessGame onGameEnd={onGameEnd} />
          ) : (
            <BattleshipGame onGameEnd={onGameEnd} />
          )}
        </div>
      )}
    </div>
  );
}
