import type { LearningSectionId } from '../services/resumeTracker';

/** Compact illustrations live inside the actual navigation buttons. No state,
 * timers, event listeners, canvas or frame-by-frame React updates are needed. */
export function LearningTrackArtwork({ track }: { track: LearningSectionId }) {
  return (
    <svg className="learning-track-art" viewBox="0 0 100 60" width="100" height="60"
      aria-hidden="true" focusable="false" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="96" height="56" rx="16" className="track-art-field"/>
      <path d="M12 43V15h28M88 17v28H60" className="track-art-guide"/>
      {track === 'ege' && <>
        <g className="track-art-main">
          <rect x="28" y="8" width="40" height="44" rx="6" className="track-art-paper"/>
          <path d="M36 17h21M36 25h18M36 33h14M36 41h17" className="track-art-line"/>
          <path d="M60 8v9h8" className="track-art-line"/>
        </g>
        <g className="track-art-detail">
          <circle cx="72" cy="39" r="13" className="track-art-accent"/>
          <path d="m66 39 4 4 8-9" className="track-art-inverse"/>
        </g>
      </>}
      {track === 'oge' && <>
        <g className="track-art-main">
          <path d="M23 45 45 14l28 31Z" className="track-art-paper"/>
          <path d="M23 45h22V14M45 37h8v8" className="track-art-line"/>
          <circle cx="45" cy="14" r="3" className="track-art-accent"/>
          <circle cx="23" cy="45" r="3" className="track-art-accent"/>
        </g>
        <g className="track-art-detail">
          <path d="M62 45a11 11 0 0 1 4-9M74 25h11M79.5 19.5v11" className="track-art-emphasis"/>
          <circle cx="73" cy="45" r="3" className="track-art-accent"/>
        </g>
      </>}
      {track === 'code' && <>
        <g className="track-art-main">
          <rect x="17" y="11" width="66" height="40" rx="7" className="track-art-paper"/>
          <path d="M17 21h66M24 16h1M30 16h1M36 16h1" className="track-art-line"/>
          <path d="m38 29-8 6 8 6M59 29l8 6-8 6M46 43l5-16" className="track-art-emphasis"/>
        </g>
        <g className="track-art-detail">
          <circle cx="80" cy="43" r="11" className="track-art-accent"/>
          <path d="m75 43 3 3 6-7" className="track-art-inverse"/>
        </g>
      </>}
      {track === 'languages' && <>
        <g className="track-art-main">
          <path d="M25 12h38a8 8 0 0 1 8 8v9a8 8 0 0 1-8 8H38l-12 9v-9h-1a8 8 0 0 1-8-8v-9a8 8 0 0 1 8-8Z" className="track-art-paper"/>
          <path d="M27 21h28M27 28h17" className="track-art-line"/>
        </g>
        <g className="track-art-detail">
          <path d="M57 30h19a8 8 0 0 1 8 8v5a8 8 0 0 1-8 8h-2v6l-9-6h-8a8 8 0 0 1-8-8v-5a8 8 0 0 1 8-8Z" className="track-art-accent"/>
          <path d="M59 40h1M66 40h1M73 40h1" className="track-art-inverse"/>
        </g>
      </>}
      {track === 'digital' && <>
        <g className="track-art-main">
          <rect x="15" y="9" width="56" height="42" rx="6" className="track-art-paper"/>
          <path d="M15 20h56M15 30h37M15 40h37M33 20v31M51 20v31" className="track-art-line"/>
        </g>
        <g className="track-art-detail">
          <rect x="52" y="22" width="34" height="32" rx="6" className="track-art-accent"/>
          <path d="M59 46v-6m10 6V35m10 11V29" className="track-art-inverse"/>
        </g>
      </>}
    </svg>
  );
}
