// Bewegte Vorschau einer Animation: ein kleines Kärtchen, das die Bewegung in Dauerschleife zeigt
import { useEffect, useMemo, useRef } from 'react';
import { previewLength, sampleAnimation, type Animation } from '../../library/userLibCore';

export function AnimPreview({ anim, size = 44, label = 'A' }: { anim: Animation; size?: number; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = useMemo(() => JSON.stringify(anim), [anim]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const frames = sampleAnimation(anim, 36).map((f) => ({
      transform: `translate(${(f.dx * size * 1.6).toFixed(2)}px, ${(f.dy * size * 1.6).toFixed(2)}px) rotate(${f.r.toFixed(1)}deg) scale(${Math.max(0, f.s).toFixed(3)})`,
      opacity: Math.max(0, Math.min(1, f.o)),
    }));
    const a = el.animate(frames, { duration: previewLength(anim) * 1000, iterations: Infinity, easing: 'linear' });
    return () => a.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size]);
  return (
    <div className="relative overflow-hidden rounded-lg bg-ink-900 grid place-items-center" style={{ width: size * 1.6, height: size }} data-testid="anim-preview">
      <div ref={ref} className="rounded-md bg-accent text-accent-fg font-bold grid place-items-center text-xs" style={{ width: size * 0.5, height: size * 0.5 }}>{label}</div>
    </div>
  );
}
