import type { Project } from '@jasdev/contracts';
import Image from 'next/image';

/**
 * Screenshots of a project (16:10 desktop captures, see scripts/capture-projects.mjs).
 * The first one spans the full width; each opens at full size in a new tab. Fixed aspect boxes
 * keep layout shift at zero, and only the first image is eagerly loaded.
 */
export function ProjectGallery({ images }: { images: Project['images'] }) {
  if (images.length === 0) return null;
  return (
    <ul className="grid gap-4 sm:grid-cols-2" aria-label="Screenshots">
      {images.map((img, i) => (
        <li key={img.src} className={i === 0 ? 'sm:col-span-2' : undefined}>
          <figure className="m-0">
            <a
              href={img.src}
              target="_blank"
              rel="noopener noreferrer"
              className="group block overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <span className="relative block aspect-[16/10]">
                <Image
                  src={img.src}
                  alt={img.alt}
                  fill
                  sizes={
                    i === 0 ? '(min-width: 1024px) 48rem, 100vw' : '(min-width: 640px) 24rem, 100vw'
                  }
                  className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.015]"
                  priority={i === 0}
                />
              </span>
            </a>
            <figcaption className="mt-2 text-sm text-muted-foreground">{img.alt}</figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
