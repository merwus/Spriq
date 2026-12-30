import { useId } from 'react';

interface BrandMarkProps {
  size?: number;
  /**
   * 'badge' (по умолчанию) — фирменный знак в скруглённом градиентном квадрате.
   * 'mark' — только чистый геометрический знак S (без фона) для светлых/тёмных поверхностей.
   */
  variant?: 'badge' | 'mark';
}

/**
 * Минималистичный логотип Spriq:
 * два 180°-симметричных геометрических витка образуют лаконичную букву «S»
 * с чистым диагональным просветом, передающим импульс спринта и ясность мышления.
 */
export function BrandMark({ size = 32, variant = 'badge' }: BrandMarkProps) {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `spriqBg_${uid}`;
  const sheenGradId = `spriqSheen_${uid}`;
  const lowerGradId = `spriqLower_${uid}`;

  if (variant === 'mark') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <defs>
          <linearGradient id={lowerGradId} x1="18" y1="32" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0E7490" />
            <stop offset="100%" stopColor="#0B5D6B" />
          </linearGradient>
        </defs>
        <path
          d="M44 17.5H27.5C21.4 17.5 17.5 20.5 17.5 24.4C17.5 27.6 20.4 29.4 26.8 30.2"
          stroke="currentColor"
          strokeWidth="6.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M20 46.5H36.5C42.6 46.5 46.5 43.5 46.5 39.6C46.5 36.4 43.6 34.6 37.2 33.8"
          stroke={`url(#${lowerGradId})`}
          strokeWidth="6.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id={bgGradId} x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0B5D6B" />
          <stop offset="52%" stopColor="#0E7490" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <radialGradient id={sheenGradId} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(16 12) rotate(42) scale(46)">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={lowerGradId} x1="18" y1="32" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5EEAD4" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>

      {/* Фирменная основа */}
      <rect width="64" height="64" rx="16" fill={`url(#${bgGradId})`} />
      <rect width="64" height="64" rx="16" fill={`url(#${sheenGradId})`} />
      <rect
        x="0.9"
        y="0.9"
        width="62.2"
        height="62.2"
        rx="15.1"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.2"
      />

      {/* Верхний виток «S» — ясность и фокус */}
      <path
        d="M44 17.5H27.5C21.4 17.5 17.5 20.5 17.5 24.4C17.5 27.6 20.4 29.4 26.8 30.2"
        stroke="#FFFFFF"
        strokeWidth="6.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Нижний виток «S» — 180°-симметричный импульс спринта */}
      <path
        d="M20 46.5H36.5C42.6 46.5 46.5 43.5 46.5 39.6C46.5 36.4 43.6 34.6 37.2 33.8"
        stroke={`url(#${lowerGradId})`}
        strokeWidth="6.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
