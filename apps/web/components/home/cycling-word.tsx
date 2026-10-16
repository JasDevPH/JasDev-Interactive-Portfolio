'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

/** Rotates through `words` every 2.2 s with a slide; shows only the first under reduced motion. */
export function CyclingWord({
  words,
  className,
}: {
  words: readonly string[];
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce || words.length < 2) return;
    const id = setInterval(() => setI((n) => (n + 1) % words.length), 2200);
    return () => clearInterval(id);
  }, [reduce, words.length]);
  const word = words[reduce ? 0 : i] ?? '';
  return (
    <span className="relative inline-grid overflow-hidden align-bottom">
      {/* Both words share one grid cell (col-start-1 row-start-1), so no layout measuring is needed. */}
      <AnimatePresence initial={false}>
        <motion.span
          key={word}
          className={className}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '-100%' }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          {word}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
