import { Award, Download, GraduationCap, Mail, MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ExperienceTimeline } from '@/components/experience-timeline';
import { Container } from '@/components/section';
import { Button } from '@/components/ui/button';
import { awards, experience, profile, skillGroups } from '@/lib/profile';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'About',
  description: `${profile.fullName}, ${site.role.toLowerCase()} from ${profile.location}: experience, education, awards and skills.`,
  alternates: { canonical: '/about' },
};

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 border-t pt-10">
      <h2
        id={`${id}-heading`}
        className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
      >
        {title}
      </h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  const { education } = profile;
  return (
    <Container className="py-14 sm:py-20">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-center">
        <header>
          <p className="text-sm font-medium text-primary">About</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
            Hi, I&apos;m {profile.fullName}.
          </h1>
          <div className="mt-6 flex flex-col gap-4 text-pretty leading-relaxed text-muted-foreground">
            {profile.summary.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <p>
              This site is itself a portfolio piece: the{' '}
              <Link className="text-primary underline-offset-4 hover:underline" href="/lab">
                Lab
              </Link>{' '}
              runs live demos against real services written in TypeScript, Python and Go, and the{' '}
              <Link className="text-primary underline-offset-4 hover:underline" href="/projects">
                projects
              </Link>{' '}
              page documents the systems I have shipped.
            </p>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <MapPin aria-hidden className="size-4 text-primary" />
              {profile.location}
            </li>
            <li className="flex items-center gap-2">
              <Mail aria-hidden className="size-4 text-primary" />
              <a
                className="underline-offset-4 hover:text-foreground hover:underline"
                href={`mailto:${profile.email}`}
              >
                {profile.email}
              </a>
            </li>
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <a href="/resume.pdf" download="Resume_Jay_Arnon_Sinahunon.pdf">
                <Download aria-hidden /> Download résumé (PDF)
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/contact">Get in touch</Link>
            </Button>
          </div>
        </header>

        <aside className="flex flex-col gap-4" aria-label="Education">
          <Image
            src={profile.photo}
            alt={`Portrait of ${profile.fullName}`}
            width={800}
            height={1000}
            priority
            sizes="(min-width: 1024px) 420px, (min-width: 640px) 384px, 100vw"
            className="aspect-4/5 w-full max-w-sm self-center rounded-xl border object-cover shadow-sm lg:max-w-none"
          />
          <div className="flex gap-4 rounded-xl border bg-card p-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
              <GraduationCap aria-hidden className="size-5" />
            </span>
            <div>
              <p className="font-medium">{education.degree}</p>
              <p className="text-sm text-muted-foreground">
                {education.school} · {education.period}
              </p>
              <p className="mt-3 text-sm">
                <span className="text-muted-foreground">Specialization: </span>
                {education.specialization}
              </p>
              <p className="mt-1 text-sm text-pretty">
                <span className="text-muted-foreground">Thesis: </span>
                {education.thesis}
              </p>
            </div>
          </div>
        </aside>
      </div>

      <div className="mt-14 flex flex-col gap-12">
        <Section id="experience" title="Experience">
          <ExperienceTimeline items={experience} />
        </Section>

        <Section id="awards" title="Awards & achievements">
          <ul className="grid gap-3 sm:grid-cols-2">
            {awards.map((a) => (
              <li
                key={`${a.title}-${a.event}`}
                className="flex gap-4 rounded-xl border bg-card p-4"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <Award aria-hidden className="size-4" />
                </span>
                <span>
                  <span className="block font-medium">{a.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {a.event} · {a.date}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="skills" title="Technical skills">
          <dl className="grid gap-5 sm:grid-cols-2">
            {skillGroups.map((g) => (
              <div key={g.label}>
                <dt className="text-sm font-medium">{g.label}</dt>
                <dd className="mt-2 flex flex-wrap gap-1.5">
                  {g.items.map((s) => (
                    <span
                      key={s}
                      className="rounded-md bg-secondary px-2 py-0.5 font-mono text-xs text-secondary-foreground"
                    >
                      {s}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      </div>
    </Container>
  );
}
