'use client';

import type { Project } from '@jasdev/contracts';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import Image from 'next/image';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

/**
 * Screenshots of a project (16:10 desktop captures, see scripts/capture-projects.mjs).
 * The first one spans the full width. Clicking one opens a viewer (native <dialog>: focus is
 * trapped, Escape closes, focus returns to the thumbnail) with previous/next arrows, arrow keys
 * and swipe, so every screenshot can be browsed without leaving the page. Fixed aspect boxes
 * keep layout shift at zero, and only the first thumbnail is eagerly loaded.
 */
export function ProjectGallery({ images }: { images: Project['images'] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const swipeStart = useRef<number | null>(null);
  const count = images.length;

  const show = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);
  const close = useCallback(() => dialog.current?.close(), []);

  // Open the dialog when an index is set; lock the page scroll while it is open.
  useEffect(() => {
    const d = dialog.current;
    if (index === null || !d) return;
    if (!d.open) d.showModal();
    document.documentElement.style.overflow = 'hidden';
  }, [index]);

  function onKeyDown(e: KeyboardEvent) {
    if (index === null) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      show(index + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      show(index - 1);
    }
  }

  function onPointerDown(e: PointerEvent) {
    swipeStart.current = e.pointerType === 'mouse' ? null : e.clientX;
  }
  function onPointerUp(e: PointerEvent) {
    if (swipeStart.current === null || index === null) return;
    const dx = e.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
  }

  if (count === 0) return null;
  const current = index === null ? null : images[index];

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2" aria-label="Screenshots">
        {images.map((img, i) => (
          <li key={img.src} className={i === 0 ? 'sm:col-span-2' : undefined}>
            <figure className="m-0">
              <a
                href={img.src}
                onClick={(e) => {
                  e.preventDefault();
                  show(i);
                }}
                aria-label={`View larger: ${img.alt}`}
                aria-haspopup="dialog"
                data-testid="gallery-thumb"
                className="group block cursor-zoom-in overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="relative block aspect-[16/10]">
                  <Image
                    src={img.src}
                    alt={img.alt}
                    fill
                    sizes={
                      i === 0
                        ? '(min-width: 1024px) 48rem, 100vw'
                        : '(min-width: 640px) 24rem, 100vw'
                    }
                    className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.015]"
                    preload={i === 0}
                  />
                </span>
              </a>
              <figcaption className="mt-2 text-sm text-muted-foreground">{img.alt}</figcaption>
            </figure>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label="Screenshot viewer"
        data-testid="gallery-viewer"
        onClose={() => {
          setIndex(null);
          document.documentElement.style.overflow = '';
        }}
        onKeyDown={onKeyDown}
        // A click on the backdrop (the dialog itself, outside the content) closes it.
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#09090b] p-0 text-white backdrop:bg-black open:flex open:flex-col"
      >
        {current && index !== null && (
          <>
            <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
              <p className="text-sm text-white/80 tabular-nums" aria-live="polite">
                {index + 1} / {count}
              </p>
              <button
                type="button"
                onClick={close}
                aria-label="Close viewer"
                data-testid="gallery-close"
                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
              >
                <X aria-hidden className="size-4" />
                Close
              </button>
            </div>

            <div
              className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-20"
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onClick={(e) => {
                if (e.target === e.currentTarget) close();
              }}
            >
              <div className="relative h-full w-full max-w-6xl">
                <Image
                  key={current.src}
                  src={current.src}
                  alt={current.alt}
                  fill
                  sizes="(min-width: 1280px) 72rem, 100vw"
                  className="object-contain"
                />
              </div>

              {count > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => show(index - 1)}
                    aria-label="Previous screenshot"
                    data-testid="gallery-prev"
                    className="absolute top-1/2 left-2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/75 ring-1 ring-white/40 backdrop-blur-sm transition-colors hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-white sm:left-6 sm:size-12"
                  >
                    <ChevronLeft aria-hidden className="size-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => show(index + 1)}
                    aria-label="Next screenshot"
                    data-testid="gallery-next"
                    className="absolute top-1/2 right-2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/75 ring-1 ring-white/40 backdrop-blur-sm transition-colors hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-white sm:right-6 sm:size-12"
                  >
                    <ChevronRight aria-hidden className="size-6" />
                  </button>
                </>
              )}
            </div>

            <p className="px-4 py-4 text-center text-sm text-white/80 sm:px-6">{current.alt}</p>
          </>
        )}
      </dialog>
    </>
  );
}
