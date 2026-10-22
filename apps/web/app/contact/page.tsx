import { ContactTopic } from '@jasdev/contracts';
import { ArrowUpRight, Mail, MapPin } from 'lucide-react';
import type { Metadata } from 'next';

import { ContactForm } from '@/components/contact-form';
import { Container } from '@/components/section';
import { profile } from '@/lib/profile';
import { pageMetadata } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata: Metadata = pageMetadata({
  title: 'Contact',
  description:
    'Contact Jay Arnon Sinahunon about a project, a full-stack role or anything else. Confirmation right away, a personal reply within 1–2 business days.',
  path: '/contact',
});

const NEXT_STEPS = [
  ['Right away', 'A confirmation lands in your inbox from contact@jayarnonsinahunon.site.'],
  ['Within 1–2 business days', 'A personal reply from me, in the same email thread.'],
  ['Then', 'For projects: a short call to scope requirements, followed by a written proposal.'],
] as const;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Contact (redesign brief Q19): topic choice, what happens next, and direct details. */
export default async function ContactPage({ searchParams }: Props) {
  // Links like "Let's scope it" open the form with a topic chosen: /contact?topic=project
  const raw = (await searchParams).topic;
  const topic = ContactTopic.safeParse(Array.isArray(raw) ? raw[0] : raw);

  return (
    <>
      <header className="dark bg-background text-foreground">
        <Container className="py-16 sm:py-20">
          <p className="font-mono text-xs text-muted-foreground">CONTACT</p>
          <h1 className="mt-4 font-display text-5xl font-extrabold tracking-tight sm:text-7xl">
            Let&apos;s talk<span className="text-brand">.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted-foreground text-pretty">
            Have a project to build, a role to fill, or a question? Tell me a little about it and
            I&apos;ll get back to you personally.
          </p>
        </Container>
      </header>

      <Container className="grid gap-12 py-16 lg:grid-cols-[1fr_1.5fr]">
        {/* The form comes first on phones; side by side, the details sit on the left. */}
        <aside className="order-2 flex flex-col gap-10 lg:order-1">
          <section aria-labelledby="next-heading">
            <h2 id="next-heading" className="font-display text-xl font-bold">
              What happens next
            </h2>
            <ol className="mt-5 flex flex-col gap-5 border-l pl-6">
              {NEXT_STEPS.map(([when, what], i) => (
                <li key={when} className="relative">
                  <span
                    aria-hidden
                    className="absolute top-0.5 -left-[2.1rem] grid size-5 place-items-center rounded-full bg-primary font-mono text-[10px] text-primary-foreground"
                  >
                    {i + 1}
                  </span>
                  <p className="font-mono text-xs text-muted-foreground uppercase">{when}</p>
                  <p className="mt-1 text-sm text-pretty">{what}</p>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="direct-heading">
            <h2 id="direct-heading" className="font-display text-xl font-bold">
              Prefer email?
            </h2>
            <ul className="mt-4 flex flex-col gap-3 text-sm" aria-label="Contact details">
              <li className="flex items-center gap-3">
                <Mail aria-hidden className="size-4 shrink-0 text-brand" />
                <a
                  className="font-medium underline-offset-4 hover:text-brand hover:underline"
                  href={site.links.email}
                >
                  {profile.email}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <MapPin aria-hidden className="size-4 shrink-0 text-brand" />
                {profile.location}
              </li>
              <li className="flex gap-4 pt-2">
                <a
                  className="inline-flex items-center gap-1 underline-offset-4 hover:text-brand hover:underline"
                  href={site.links.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  LinkedIn <ArrowUpRight aria-hidden className="size-3.5" />
                </a>
                <a
                  className="inline-flex items-center gap-1 underline-offset-4 hover:text-brand hover:underline"
                  href={site.links.github}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub <ArrowUpRight aria-hidden className="size-3.5" />
                </a>
              </li>
              <li className="text-muted-foreground">
                Hiring me as a freelancer? I&apos;m also on{' '}
                <a
                  className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:text-brand hover:underline"
                  href={site.links.onlinejobs}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OnlineJobs.ph <ArrowUpRight aria-hidden className="size-3.5" />
                </a>
              </li>
            </ul>
            <p className="mt-6 text-xs text-muted-foreground">
              Messages are stored securely and read only by me. The form is protected by validation,
              a honeypot and per-visitor rate limiting.
            </p>
          </section>
        </aside>

        <div className="order-1 lg:order-2">
          <ContactForm defaultTopic={topic.success ? topic.data : undefined} />
        </div>
      </Container>
    </>
  );
}
