interface BrandMarkProps {
  size?: number;
  /** Badge — фирменный фон; mark — одноцветная версия, наследует currentColor. */
  variant?: 'badge' | 'mark';
}

/** Два штриха S и просвет корешка: маршрут чтения от первой страницы к следующей. */
export function BrandMark({ size = 32, variant = 'badge' }: BrandMarkProps) {
  const badge=variant==='badge';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false" style={{ flexShrink:0, display:'block' }}>
      {badge&&<rect width="64" height="64" rx="14" fill="#075b59"/>}
      <path d="M49 14H28C19.2 14 13 19.8 13 27.1C13 33 16.9 37 23 39.2L29 41.3V33.3L25.4 32C22.1 30.9 21 29.3 21 26.8C21 23.2 23.7 21 28 21H45L49 14Z" fill={badge?'#f5fffb':'currentColor'}/>
      <path d="M15 50H36C44.8 50 51 44.2 51 36.9C51 31 47.1 27 41 24.8L35 22.7V30.7L38.6 32C41.9 33.1 43 34.7 43 37.2C43 40.8 40.3 43 36 43H19L15 50Z" fill={badge?'#5ee4c5':'currentColor'}/>
    </svg>
  );
}
