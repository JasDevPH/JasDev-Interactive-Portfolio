'use client';

import { motion, useReducedMotion, useSpring } from 'motion/react';
import { useEffect, useState } from 'react';

/**
 * Accent dot that trails the mouse and grows over links. Purely decorative: the system cursor
 * stays visible, it never shows for touch, and it is off under reduced motion.
 */
export function CursorDot() {
  const reduce = useReducedMotion();
  const x = useSpring(-100, { stiffness: 500, damping: 40 });
  const y = useSpring(-100, { stiffness: 500, damping: 40 });
  const [big, setBig] = useState(false);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (reduce || !window.matchMedia('(pointer: fine)').matches) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      setEnabled(true);
      x.set(e.clientX);
      y.set(e.clientY);
      setBig(Boolean((e.target as Element | null)?.closest?.('a, button')));
    };
    const leave = () => setEnabled(false);
    window.addEventListener('pointermove', move);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [reduce, x, y]);

  // While the dot is showing it stands in for the system cursor (see .has-cursor-dot in CSS).
  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add('has-cursor-dot');
    return () => document.documentElement.classList.remove('has-cursor-dot');
  }, [enabled]);

  if (reduce || !enabled) return null;
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-[90] rounded-full bg-primary/80 ring-2 ring-white/30"
      style={{ x, y, translateX: '-50%', translateY: '-50%' }}
      animate={{ width: big ? 56 : 14, height: big ? 56 : 14 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
    />
  );
}
