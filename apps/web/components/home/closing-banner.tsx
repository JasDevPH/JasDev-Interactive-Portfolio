import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { Magnetic } from '@/components/motion/magnetic';
import { Container } from '@/components/section';
import { site } from '@/lib/site';

/**
 * Full-bleed call to action with a scrolling "Let's build it" strip (prototype F). `resume`
 * adds the résumé download next to the button (About page).
 */
export function ClosingBanner({ resume = false }: { resume?: boolean }) {
  return (
    <section
      aria-labelledby="cta-heading"
      className="overflow-hidden bg-primary py-20 text-primary-foreground"
    >
      <h2 id="cta-heading" className="sr-only">
        Let&apos;s build it
      </h2>
      <div
        aria-hidden
        className="flex w-max animate-[ticker_25s_linear_infinite] gap-12 font-display text-4xl font-extrabold whitespace-nowrap motion-reduce:animate-none sm:text-7xl md:text-8xl"
      >
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i}>LET&apos;S BUILD IT ✦</span>
        ))}
      </div>
      <Container className="mt-12 flex flex-wrap items-center justify-between gap-6">
        <p className="max-w-md font-medium">
          Confirmation right away. A personal reply within 1–2 business days.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {resume && (
            <a
              href={site.links.resume}
              download="Resume_Jay_Arnon_Sinahunon.pdf"
              className="font-semibold underline-offset-4 hover:underline"
            >
              Download résumé
            </a>
          )}
          <Magnetic>
            <Link
              href="/contact"
              className="inline-flex h-14 items-center gap-2 rounded-full bg-white px-9 text-lg font-semibold text-primary"
            >
              Get in touch <ArrowRight aria-hidden className="size-5" />
            </Link>
          </Magnetic>
        </div>
      </Container>
    </section>
  );
}
