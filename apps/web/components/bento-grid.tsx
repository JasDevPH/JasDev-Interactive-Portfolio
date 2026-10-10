'use client';

import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CreditCard,
  Database,
  Gauge,
  Layers,
  ShieldCheck,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';

import type { SkillTile } from '@/lib/site';
import { cn } from '@/lib/utils';

const icons: Record<string, LucideIcon> = {
  payments: CreditCard,
  auth: ShieldCheck,
  polyglot: Boxes,
  'rate-limit': Gauge,
  cache: Zap,
  data: Database,
  frontend: Layers,
};

const spans: Record<SkillTile['size'], string> = {
  lg: 'sm:col-span-2 sm:row-span-2',
  md: 'sm:col-span-2 lg:col-span-2',
  sm: 'sm:col-span-1',
};

export function BentoGrid({ tiles }: { tiles: SkillTile[] }) {
  return (
    <ul className="grid auto-rows-[minmax(10rem,auto)] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map((tile, i) => {
        const Icon = icons[tile.id] ?? Layers;
        const large = tile.size === 'lg';
        return (
          <motion.li
            key={tile.id}
            className={spans[tile.size]}
            // Only a slide: tiles are never invisible (no-JS, crawlers, screenshots, LCP).
            initial={{ y: 12 }}
            whileInView={{ y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.4, delay: i * 0.05, ease: 'easeOut' }}
          >
            <Link
              href={tile.href}
              data-testid="skill-tile"
              className={cn(
                'group relative flex h-full flex-col justify-between overflow-hidden rounded-xl border bg-card p-5 transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none',
                large && 'p-7',
              )}
            >
              {large && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-primary/10 blur-3xl transition-opacity group-hover:opacity-80"
                />
              )}
              <div className="relative flex items-start justify-between">
                <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <Icon aria-hidden className="size-5" />
                </span>
                <ArrowUpRight
                  aria-hidden
                  className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                />
              </div>
              {tile.flow && (
                <ol aria-hidden className="relative mt-8 flex flex-wrap items-center gap-2 text-xs">
                  {tile.flow.map((step, idx) => (
                    <li key={step} className="flex items-center gap-2">
                      <span className="rounded-full border bg-background px-3 py-1 font-medium shadow-xs">
                        <span className="mr-1.5 inline-block size-1.5 rounded-full bg-success align-middle" />
                        {step}
                      </span>
                      {idx < (tile.flow?.length ?? 0) - 1 && (
                        <ArrowRight className="size-3.5 text-primary" />
                      )}
                    </li>
                  ))}
                </ol>
              )}
              <div className="relative mt-6">
                <h3 className={cn('font-semibold tracking-tight', large && 'text-xl')}>
                  {tile.title}
                </h3>
                <p
                  className={cn(
                    'mt-1.5 text-sm text-muted-foreground',
                    large && 'max-w-sm text-base',
                  )}
                >
                  {tile.blurb}
                </p>
                <p className="mt-4 flex flex-wrap gap-1.5">
                  {tile.stack.map((s) => (
                    <span
                      key={s}
                      className="rounded-md border px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                    >
                      {s}
                    </span>
                  ))}
                </p>
              </div>
              <span className="sr-only">Open the {tile.title} demo in the Lab</span>
            </Link>
          </motion.li>
        );
      })}
    </ul>
  );
}
