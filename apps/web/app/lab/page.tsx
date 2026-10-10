import { Clock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Container } from '@/components/section';
import { Badge } from '@/components/ui/badge';
import { skills } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Lab',
  description: 'Live demos of payments, auth, rate limiting, caching and polyglot services.',
  alternates: { canonical: '/lab' },
};

/** Placeholder until the interactive panels land (Phase 9). Anchors match the skill tiles. */
export default function LabPage() {
  return (
    <Container className="py-14 sm:py-20">
      <header className="max-w-2xl">
        <p className="text-sm font-medium text-primary">Lab</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Live skill demos</h1>
        <p className="mt-3 text-muted-foreground">
          Interactive panels that call the real gateway, catalog and engine services, with a live
          request console. The backends are running; the interactive panels are being built.
        </p>
      </header>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {skills.map((s) => (
          <li key={s.id} id={s.id} className="scroll-mt-24 rounded-xl border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{s.title}</h2>
              <Badge variant="outline">
                <Clock aria-hidden className="size-3" /> Coming soon
              </Badge>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{s.blurb}</p>
          </li>
        ))}
      </ul>
      <p className="mt-10 text-sm text-muted-foreground">
        Meanwhile, browse the{' '}
        <Link className="text-primary underline-offset-4 hover:underline" href="/projects">
          projects
        </Link>
        .
      </p>
    </Container>
  );
}
