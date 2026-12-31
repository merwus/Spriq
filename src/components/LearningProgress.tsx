import type { ComponentPropsWithoutRef } from 'react';

interface LearningProgressProps extends Omit<ComponentPropsWithoutRef<'progress'>, 'max' | 'value'> {
  max: number;
  value: number;
}

/** The native progress remains the accessible source of truth; only the
 * decorative fill interpolates with a compositor-friendly transform. */
export function LearningProgress({ max, value, style, className, ...props }: LearningProgressProps) {
  const ratio = Number.isFinite(value) && max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className={`learning-progress${className ? ` ${className}` : ''}`} style={style}>
      <progress {...props} max={max} value={value} />
      <span className="learning-progress-track" aria-hidden="true"><span className="learning-progress-fill" style={{ transform: `scaleX(${ratio})` }} /></span>
    </div>
  );
}
