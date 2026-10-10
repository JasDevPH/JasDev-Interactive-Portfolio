import { Award, Download, GraduationCap } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Container } from '@/components/section';
import { Button } from '@/components/ui/button';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'About',
  description: `About ${site.author}, ${site.role}.`,
  alternates: { canonical: '/about' },
};

// PLACEHOLDER: Jay to replace with real achievements.
const achievements = [
  {
    icon: Award,
    title: 'DOST hackathon',
    detail: 'PLACEHOLDER: built a TRL assessment tool with the team.',
  },
  {
    icon: GraduationCap,
    title: 'IT student',
    detail: 'PLACEHOLDER: program, school and expected graduation.',
  },
  {
    icon: Award,
    title: 'Internship, Creciendo',
    detail: 'PLACEHOLDER: shipped a multi-tenant HRIS.',
  },
];

export default function AboutPage() {
  return (
    <Container className="py-14 sm:py-20">
      <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="text-sm font-medium text-primary">About</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
            Hi, I&apos;m {site.author}.
          </h1>
          {/* PLACEHOLDER bio: Jay to replace. */}
          <div className="mt-6 flex flex-col gap-4 text-pretty leading-relaxed text-muted-foreground">
            <p>
              PLACEHOLDER: I&apos;m an IT student and full-stack developer who likes building
              systems end to end, from the database schema to the last pixel of the interface.
            </p>
            <p>
              PLACEHOLDER: I&apos;ve worked on construction ERPs, HR and payroll systems, AI SaaS
              products and client websites. I care about security, performance and code that the
              next developer can read.
            </p>
            <p>
              This site is itself a portfolio piece: the{' '}
              <Link className="text-primary underline-offset-4 hover:underline" href="/lab">
                Lab
              </Link>{' '}
              runs live demos against real services written in TypeScript, Python and Go.
            </p>
          </div>
          <Button asChild size="lg" className="mt-8">
            <a href="/resume.pdf" download>
              <Download aria-hidden /> Download résumé (PDF)
            </a>
          </Button>
        </div>

        <section aria-labelledby="achievements-heading">
          <h2
            id="achievements-heading"
            className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Highlights
          </h2>
          <ul className="mt-4 flex flex-col gap-3">
            {achievements.map((a) => (
              <li key={a.title} className="flex gap-4 rounded-xl border bg-card p-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <a.icon aria-hidden className="size-4" />
                </span>
                <span>
                  <span className="block font-medium">{a.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{a.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Container>
  );
}
