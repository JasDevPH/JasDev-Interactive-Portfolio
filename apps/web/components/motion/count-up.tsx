'use client';

import { animate, useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

/** Plain integers like "104" count up once on screen; anything else ("5k+", "99.9%") is shown as-is. */
export function isCountable(value: string): boolean {
  return /^\d+$/.test(value.trim());
}

export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const countable = isCountable(value) && !reduce;
  const [shown, setShown] = useState(countable ? '0' : value);

  useEffect(() => {
    if (!countable || !inView) return;
    const controls = animate(0, Number(value), {
      duration: 1.2,
      ease: 'easeOut',
      onUpdate: (v) => setShown(String(Math.round(v))),
    });
    return () => controls.stop();
  }, [countable, inView, value]);

  return (
    <span ref={ref} className={className}>
      {/* Screen readers get the final value, not the animation. */}
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
