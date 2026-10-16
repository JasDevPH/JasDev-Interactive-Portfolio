'use client';

import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';

import type { SkillTile } from '@/lib/site';
import { cn } from '@/lib/utils';

/** One row per live Lab demo; hovering or focusing a row opens its description. */
export function LabRows({ demos }: { demos: SkillTile[] }) {
  const [open, setOpen] = useState(demos[0]?.id ?? '');
  return (
    <ul className="mt-10 border-t">
      {demos.map((d, i) => {
        const isOpen = open === d.id;
        return (
          <li key={d.id} className="border-b" onMouseEnter={() => setOpen(d.id)}>
            <Link
              href={d.href}
              onFocus={() => setOpen(d.id)}
              className="block py-5 outline-none focus-visible:bg-secondary/60"
              data-testid="lab-row"
            >
              <span className="flex items-center gap-6">
                <span className="font-mono text-xs text-muted-foreground">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span
                  className={cn(
                    'flex-1 font-display text-xl font-bold transition-colors sm:text-3xl',
                    isOpen && 'text-primary',
                  )}
                >
                  {d.title}
                </span>
                <ArrowRight
                  aria-hidden
                  className={cn('size-6 transition-transform', isOpen && '-rotate-45 text-primary')}
                />
              </span>
              <motion.span
                className="block overflow-hidden pl-12"
                initial={false}
                animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }}
                transition={{ duration: 0.3 }}
              >
                <span className="block pt-3 text-muted-foreground">{d.blurb}</span>
                <span className="mt-2 block font-mono text-xs text-muted-foreground">
                  {d.stack.join(' · ')}
                </span>
              </motion.span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
