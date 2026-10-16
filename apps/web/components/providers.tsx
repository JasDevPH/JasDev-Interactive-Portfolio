'use client';

import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

/** Motion that respects reduced-motion. (The site is always dark: no theme provider.) */
export function Providers({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
