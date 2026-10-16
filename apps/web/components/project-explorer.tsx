'use client';

import type { Project, StackCount } from '@jasdev/contracts';
import { Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';

import { categoryLabel, ProjectCard } from '@/components/project-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type ExplorerFilters = { stack: string | null; category: string | null; q: string };
type Props = { projects: Project[]; stacks: StackCount[]; initial: ExplorerFilters };

function matches(p: Project, stack: string | null, category: string | null, q: string): boolean {
  if (stack && !p.stack.includes(stack)) return false;
  if (category && p.category !== category) return false;
  if (q) {
    const haystack = [p.title, p.summary, p.role, ...p.stack, ...p.highlights]
      .join(' ')
      .toLowerCase();
    return q
      .toLowerCase()
      .split(/\s+/)
      .every((term) => haystack.includes(term));
  }
  return true;
}

/**
 * Filters are read on the server (the page's searchParams), so the first HTML is already
 * filtered: no loading placeholder, no layout shift, and shared links work without JS.
 * Changes then filter instantly on the client and are mirrored into the URL with
 * history.replaceState (no server round-trip per keystroke).
 */
export function ProjectExplorer({ projects, stacks, initial }: Props) {
  const [stack, setStack] = useState(initial.stack);
  const [category, setCategory] = useState(initial.category);
  const [q, setQ] = useState(initial.q);

  const categories = useMemo(
    () => [...new Set(projects.map((p) => p.category))].sort(),
    [projects],
  );
  const topStacks = stacks.slice(0, 12);
  const visible = projects.filter((p) => matches(p, stack, category, q.trim()));
  const anyFilter = Boolean(stack || category || q.trim());

  function update(next: Partial<Record<'stack' | 'category' | 'q', string | null>>) {
    if ('stack' in next) setStack(next.stack ?? null);
    if ('category' in next) setCategory(next.category ?? null);
    const sp = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    const qs = sp.toString();
    window.history.replaceState(
      null,
      '',
      qs ? `${window.location.pathname}?${qs}` : window.location.pathname,
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search projects"
            placeholder="Search by name, tech or keyword…"
            className="pl-9"
            value={q}
            data-testid="project-search"
            onChange={(e) => {
              setQ(e.target.value);
              update({ q: e.target.value.trim() || null });
            }}
          />
        </div>

        <fieldset>
          <legend className="mb-2 font-mono text-xs text-muted-foreground uppercase">
            Category
          </legend>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <FilterChip
                key={c}
                active={category === c}
                onClick={() => update({ category: category === c ? null : c })}
              >
                {categoryLabel[c]}
              </FilterChip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-mono text-xs text-muted-foreground uppercase">
            Tech stack
          </legend>
          <div className="flex flex-wrap gap-2">
            {topStacks.map((s) => (
              <FilterChip
                key={s.stack}
                active={stack === s.stack}
                testId="stack-chip"
                onClick={() => update({ stack: stack === s.stack ? null : s.stack })}
              >
                {s.stack}
                <span className="text-[10px] opacity-70">{s.count}</span>
              </FilterChip>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4">
        <p
          className="font-mono text-xs text-muted-foreground uppercase"
          aria-live="polite"
          data-testid="result-count"
        >
          {visible.length} {visible.length === 1 ? 'project' : 'projects'}
          {anyFilter && ' match your filters'}
        </p>
        {anyFilter && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ('');
              update({ stack: null, category: null, q: null });
            }}
          >
            <X aria-hidden /> Clear filters
          </Button>
        )}
      </div>

      <motion.ul layout className="mt-6 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence mode="popLayout" initial={false}>
          {visible.map((p) => (
            <motion.li
              key={p.id}
              layout
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              <ProjectCard project={p} headingLevel="h2" />
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>

      {visible.length === 0 && (
        <p className="mt-4 rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          {projects.length === 0
            ? 'The catalog service is unavailable right now. Please try again shortly.'
            : 'No projects match these filters.'}
        </p>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
