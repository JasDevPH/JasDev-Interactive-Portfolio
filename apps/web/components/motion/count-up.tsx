'use client';

import { animate, useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';

/** Plain integers like "104" count up once on screen; anything else ("5k+", "99.9%") is shown as-is. */
export function isCountable(value: string): boolean {
  return /^\d+$/.test(value.trim());
}

/**
 * The animation writes the number straight into the DOM node, so counting does not re-render
 * React on every frame. The server renders the final value; it resets to 0 just before
 * counting starts, so people without JavaScript (and crawlers) always see the real number.
 */
export function CountUp({ value, className }: { value: string; className?: string }) {
  const wrap = useRef<HTMLSpanElement>(null);
  const shown = useRef<HTMLSpanElement>(null);
  const inView = useInView(wrap, { once: true });
  const reduce = useReducedMotion();
  const countable = isCountable(value) && !reduce;

  useEffect(() => {
    const node = shown.current;
    if (!countable || !inView || !node) return;
    const controls = animate(0, Number(value), {
      duration: 1.2,
      ease: 'easeOut',
      onUpdate: (v) => {
        node.textContent = String(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [countable, inView, value]);

  return (
    <span ref={wrap} className={className}>
      {/* Screen readers get the final value, not the animation. */}
      <span ref={shown} aria-hidden>
        {value}
      </span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
