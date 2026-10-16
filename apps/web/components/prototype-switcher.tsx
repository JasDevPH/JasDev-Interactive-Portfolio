'use client';

/**
 * PROTOTYPE (branch prototype/home-redesign): floating bar to flip between home page variants
 * via `?variant=`. Hidden on production deployments.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';

export type PrototypeVariant = { key: string; name: string };

export function PrototypeSwitcher({
  variants,
  current,
}: {
  variants: PrototypeVariant[];
  current: string;
}) {
  const router = useRouter();
  const index = Math.max(
    0,
    variants.findIndex((v) => v.key === current),
  );

  const go = useCallback(
    (step: number) => {
      const next = variants[(index + step + variants.length) % variants.length];
      if (!next) return;
      router.replace(next.key === 'current' ? '/' : `/?variant=${next.key}`, { scroll: false });
    },
    [index, router, variants],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, [contenteditable="true"]')) return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  if (process.env.NEXT_PUBLIC_VERCEL_ENV === 'production') return null;
  const v = variants[index];

  return (
    <div className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/20 bg-neutral-950/90 p-1 text-white shadow-2xl backdrop-blur">
      <button
        type="button"
        onClick={() => go(-1)}
        aria-label="Previous variant"
        className="grid size-9 place-items-center rounded-full hover:bg-white/15"
      >
        <ChevronLeft className="size-4" />
      </button>
      <span className="px-2 text-center font-mono text-xs whitespace-nowrap">
        <span className="hidden text-white/50 sm:inline">PROTOTYPE · </span>
        {v?.key === 'current' ? 'Current site' : `${v?.key} (${v?.name})`}
        <span className="text-white/50">
          {' '}
          · {index + 1}/{variants.length}
        </span>
      </span>
      <button
        type="button"
        onClick={() => go(1)}
        aria-label="Next variant"
        className="grid size-9 place-items-center rounded-full hover:bg-white/15"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}
