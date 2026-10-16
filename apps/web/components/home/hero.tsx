import Image from 'next/image';
import Link from 'next/link';

import { CyclingWord } from '@/components/home/cycling-word';
import { LiveTicker } from '@/components/home/live-ticker';
import { Magnetic } from '@/components/motion/magnetic';
import { Container } from '@/components/section';
import { profile } from '@/lib/profile';
import { site } from '@/lib/site';

const NOUNS = ['web platforms', 'payment flows', 'secure APIs', 'AI features', 'dashboards'];

/**
 * Kinetic hero, always dark (the `dark` class scopes the dark palette to this block): live
 * ticker, headline whose noun cycles, portrait filling the background, and the two paths.
 */
export function Hero() {
  return (
    <div className="dark bg-background text-foreground">
      <LiveTicker />
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-y-0 right-0 -z-10 w-full sm:w-[55%]">
          <Image
            src={profile.photo}
            alt=""
            fill
            preload
            fetchPriority="high"
            // Shown at 45% opacity in greyscale behind the text: a lighter file looks the same.
            quality={55}
            sizes="(min-width: 640px) 55vw, 100vw"
            className="object-cover object-[50%_15%] opacity-45 grayscale sm:opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/60 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />
        </div>

        <Container className="flex min-h-[calc(100svh-6.25rem)] flex-col justify-center py-14 sm:py-16">
          <p className="font-mono text-xs text-muted-foreground uppercase">
            {profile.fullName} / {site.role} / Antipolo City, PH
          </p>
          <h1 className="mt-6 max-w-5xl font-display text-[1.65rem] leading-[1.1] font-extrabold tracking-tight sm:text-6xl lg:text-[4.25rem]">
            <span className="sr-only">{site.headline}</span>
            <span aria-hidden>
              I build <span className="whitespace-nowrap">production-grade</span>{' '}
              <CyclingWord
                words={NOUNS}
                className="col-start-1 row-start-1 whitespace-nowrap text-brand"
              />
              <br />
              from requirements to deployment.
            </span>
          </h1>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-8">
            <p className="max-w-md text-muted-foreground text-pretty">{site.heroIntro}</p>
            <div className="flex flex-wrap gap-4">
              <Magnetic>
                <Link
                  href="/projects"
                  className="grid size-32 place-items-center rounded-full border border-foreground/30 p-4 text-center text-sm font-semibold transition-colors hover:bg-foreground hover:text-background"
                  data-testid="path-hiring"
                >
                  <span>
                    Hiring?
                    <br />
                    See how I engineer
                  </span>
                </Link>
              </Magnetic>
              <Magnetic>
                <Link
                  href="/contact?topic=project"
                  className="grid size-32 place-items-center rounded-full bg-primary p-4 text-center text-sm font-semibold text-primary-foreground shadow-[0_0_40px_-6px] shadow-primary"
                  data-testid="path-project"
                >
                  <span>
                    Have a project?
                    <br />
                    Let&apos;s scope it
                  </span>
                </Link>
              </Magnetic>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
