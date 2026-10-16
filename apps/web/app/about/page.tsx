import { Award, Download, GraduationCap, Mail, MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ExperienceTimeline } from '@/components/experience-timeline';
import { ClosingBanner } from '@/components/home/closing-banner';
import { Reveal } from '@/components/motion/reveal';
import { Container } from '@/components/section';
import { Button } from '@/components/ui/button';
import { awards, experience, profile, skillGroups } from '@/lib/profile';
import { pageMetadata } from '@/lib/seo';
import { site } from '@/lib/site';

export const metadata: Metadata = pageMetadata({
  title: 'About',
  description:
    'Jay Arnon Sinahunon, full-stack developer in Antipolo City, Philippines: experience at Creciendo and Basepoint Engineering, awards, education and skills.',
  path: '/about',
  type: 'profile',
});

function Section({
  id,
  n,
  title,
  children,
}: {
  id: string;
  n: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 border-t py-16">
      <Container>
        <div className="grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <div>
            <p className="font-mono text-xs text-brand">{n}</p>
            <h2 id={`${id}-heading`} className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {title}
            </h2>
          </div>
          <div className="min-w-0">{children}</div>
        </div>
      </Container>
    </section>
  );
}

/**
 * About (redesign brief Q18, Q26): large portrait with a professional background, then
 * experience, awards, education, compact skills, and the résumé and contact call to action.
 */
export default function AboutPage() {
  const { education } = profile;
  return (
    <>
      <header className="dark bg-background text-foreground">
        <Container className="grid gap-12 py-16 sm:py-20 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <p className="font-mono text-xs text-muted-foreground">ABOUT</p>
            <h1 className="mt-4 font-display text-5xl font-extrabold tracking-tight sm:text-7xl">
              Hi, I&apos;m Jay<span className="text-brand">.</span>
            </h1>
            <div className="mt-8 flex max-w-2xl flex-col gap-4 text-lg leading-relaxed text-muted-foreground text-pretty">
              <p>
                I&apos;m <span className="text-foreground">{profile.fullName}</span>, a full-stack
                developer based in {profile.location}, finishing a {education.degree} at{' '}
                {education.school} with a specialization in {education.specialization.toLowerCase()}
                .
              </p>
              <p>
                Over the past year I have taken systems from requirements to production: a
                multi-tenant HR platform with Xendit onboarding and a RAG-powered AI mediator during
                my internship at Creciendo Philippines, a Webflow-integrated CMS with Stripe
                payments for Basepoint Engineering, and a payroll and attendance platform for JEG
                Ventures.
              </p>
              <p>
                I work across the stack, from Next.js and React interfaces to TypeScript, Python and
                Go services on PostgreSQL and MongoDB, and I care about the parts users never see:
                security, tests and clean deploys. This site is one example: the{' '}
                <Link
                  className="text-brand underline decoration-brand/50 underline-offset-4 hover:decoration-brand"
                  href="/lab"
                >
                  Lab
                </Link>{' '}
                runs live demos against real services.
              </p>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <MapPin aria-hidden className="size-4 text-brand" />
                {profile.location}
              </li>
              <li className="flex items-center gap-2">
                <Mail aria-hidden className="size-4 text-brand" />
                <a
                  className="underline-offset-4 hover:text-foreground hover:underline"
                  href={site.links.email}
                >
                  {profile.email}
                </a>
              </li>
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="rounded-full">
                <a href={site.links.resume} download="Resume_Jay_Arnon_Sinahunon.pdf">
                  <Download aria-hidden /> Download résumé (PDF)
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full">
                <Link href="/contact">Get in touch</Link>
              </Button>
            </div>
          </div>
          <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div aria-hidden className="absolute -inset-4 rounded-4xl bg-primary/25 blur-3xl" />
            <Image
              src={profile.photo}
              alt={`Portrait of ${profile.fullName}`}
              width={800}
              height={1000}
              preload
              fetchPriority="high"
              sizes="(min-width: 1024px) 30rem, (min-width: 640px) 28rem, 100vw"
              className="relative aspect-4/5 w-full rounded-3xl border object-cover"
            />
            <figcaption className="mt-3 font-mono text-xs text-muted-foreground">
              {profile.fullName.toUpperCase()} · {site.role.toUpperCase()}
            </figcaption>
          </figure>
        </Container>
      </header>

      <Section id="experience" n="01" title="Experience">
        <ExperienceTimeline items={experience} />
      </Section>

      <Section id="awards" n="02" title="Awards">
        <ul className="grid gap-3 sm:grid-cols-2">
          {awards.map((a, i) => (
            <li key={`${a.title}-${a.event}`}>
              <Reveal delay={i * 0.04} className="h-full">
                <div className="flex h-full gap-4 rounded-2xl border p-5">
                  <Award aria-hidden className="mt-1 size-5 shrink-0 text-brand" />
                  <div>
                    <p className="font-display text-lg font-bold">{a.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {a.event} · {a.date}
                    </p>
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="education" n="03" title="Education">
        <div className="flex gap-4 rounded-2xl border p-6">
          <GraduationCap aria-hidden className="mt-1 size-6 shrink-0 text-brand" />
          <div>
            <p className="font-display text-xl font-bold">{education.degree}</p>
            <p className="text-muted-foreground">
              {education.school} · {education.period}
            </p>
            <dl className="mt-4 grid gap-3 text-sm">
              <div>
                <dt className="font-mono text-xs text-muted-foreground uppercase">
                  Specialization
                </dt>
                <dd className="mt-0.5">{education.specialization}</dd>
              </div>
              <div>
                <dt className="font-mono text-xs text-muted-foreground uppercase">Thesis</dt>
                <dd className="mt-0.5 text-pretty">{education.thesis}</dd>
              </div>
            </dl>
          </div>
        </div>
      </Section>

      <Section id="skills" n="04" title="Skills">
        <dl className="divide-y border-y" data-testid="skills">
          {skillGroups.map((g) => (
            <div key={g.label} className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-mono text-xs text-muted-foreground uppercase sm:pt-0.5">
                {g.label}
              </dt>
              <dd className="text-sm leading-relaxed">{g.items.join(' · ')}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <ClosingBanner resume />
    </>
  );
}
