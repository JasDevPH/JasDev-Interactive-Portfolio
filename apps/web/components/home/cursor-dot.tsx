'use client';

import { motion, useReducedMotion, useSpring } from 'motion/react';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

/** Canvas used once per hovered element to normalise any CSS colour (rgb, oklab, color()…). */
let probe: CanvasRenderingContext2D | null = null;

/** True when the nearest solid background under `el` is the site's blue (buttons, banners). */
export function isOnBlue(el: Element | null): boolean {
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!probe) return false;
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor;
    if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') continue;
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = bg;
    probe.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
    if (a < 128) continue; // faint tints do not count as the surface
    return b > 180 && b - r > 90 && b - g > 40;
  }
  return false;
}

/**
 * Accent dot that trails the mouse and grows over links (prototype F). On the home page it
 * stands in for the system cursor on desktop; it turns white over the blue buttons and banners
 * so it stays visible. It never shows for touch or reduced motion.
 */
export function CursorDot() {
  const reduce = useReducedMotion();
  const x = useSpring(-100, { stiffness: 500, damping: 40 });
  const y = useSpring(-100, { stiffness: 500, damping: 40 });
  const [big, setBig] = useState(false);
  const [onBlue, setOnBlue] = useState(false);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (reduce || !window.matchMedia('(pointer: fine)').matches) return;
    let last: Element | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      setEnabled(true);
      x.set(e.clientX);
      y.set(e.clientY);
      const target = e.target as Element | null;
      // Colour lookups only when the hovered element changes, not on every pixel of movement.
      if (target === last) return;
      last = target;
      setBig(Boolean(target?.closest?.('a, button')));
      setOnBlue(isOnBlue(target));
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
      data-testid="cursor-dot"
      data-on-blue={onBlue}
      className={cn(
        'pointer-events-none fixed top-0 left-0 z-[90] rounded-full ring-2 transition-colors duration-200',
        // Over blue: white with a blue border so it stays visible; when enlarged over a button
        // it is a white-edged ring (inside the blue border) so the label stays readable.
        onBlue
          ? big
            ? 'border-2 border-white bg-white/20 ring-primary'
            : 'bg-white ring-primary'
          : 'bg-primary/80 ring-white/30',
      )}
      style={{ x, y, translateX: '-50%', translateY: '-50%' }}
      animate={{ width: big ? 56 : 14, height: big ? 56 : 14 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
    />
  );
}
