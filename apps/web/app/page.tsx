import { ArrowRight, FlaskConical } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { BentoGrid } from '@/components/bento-grid';
import { ExperienceTimeline } from '@/components/experience-timeline';
import { ProcessTimeline } from '@/components/process-timeline';
import { ProjectCard } from '@/components/project-card';
import { Container, SectionHeading } from '@/components/section';
import { Button } from '@/components/ui/button';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import { avoidEmptyPrerender, getProjects } from '@/lib/catalog';
import { awards, experience, profile } from '@/lib/profile';
import { processStages, site, skills } from '@/lib/site';

import { name as nameD, VariantD } from './_prototype-home/variant-d';
import { name as nameE, VariantE } from './_prototype-home/variant-e';
import { name as nameF, VariantF } from './_prototype-home/variant-f';

export const revalidate = 60;

// PROTOTYPE (branch prototype/home-redesign): three redesign variants on this route, picked
// with ?variant=D|E|F (A-C were rejected); no param shows the current home page. See docs/redesign-brief.md.
const VARIANTS = { D: VariantD, E: VariantE, F: VariantF } as const;
const SWITCHER = [
  { key: 'current', name: 'Current site' },
  { key: 'D', name: nameD },
  { key: 'E', name: nameE },
  { key: 'F', name: nameF },
];
const FEATURED_SLUGS = ['black-fox-inspection', 'payroll-attendance-system', 'cortex-path'];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { data: projects, ok } = await getProjects();
  if (!ok) await avoidEmptyPrerender();
  const featured = projects.filter((p) => p.featured).slice(0, 4);

  const requested = (await searchParams).variant;
  const key = typeof requested === 'string' ? requested.toUpperCase() : '';
  if (key in VARIANTS) {
    const Variant = VARIANTS[key as keyof typeof VARIANTS];
    return (
      <>
        <Variant
          featured={FEATURED_SLUGS.flatMap((s) => projects.filter((p) => p.slug === s))}
          projectCount={projects.length}
          skills={skills}
          stages={processStages}
          experience={experience}
          awards={awards}
          photo={profile.photo}
          name={profile.fullName}
          email={profile.email}
        />
        <PrototypeSwitcher variants={SWITCHER} current={key} />
      </>
    );
  }

  return (
    <>
      <PrototypeSwitcher variants={SWITCHER} current="current" />
      <section className="relative overflow-hidden border-b">
        <div
          aria-hidden
          className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
        />
        <Container className="relative grid items-center gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-16">
          <div className="lg:order-2">
            <div className="relative w-40 sm:w-48 lg:w-80">
              <div
                aria-hidden
                className="absolute -inset-3 rounded-[2rem] bg-primary/15 blur-2xl lg:-inset-6"
              />
              <Image
                src={profile.photo}
                alt={`Portrait of ${profile.fullName}`}
                width={800}
                height={1000}
                priority
                sizes="(min-width: 1024px) 320px, (min-width: 640px) 192px, 160px"
                className="relative aspect-4/5 w-full rounded-3xl border-4 border-background object-cover shadow-xl ring-1 ring-border"
              />
            </div>
          </div>
          <div className="lg:order-1">
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-success" aria-hidden />
              Live backends in TypeScript, Python and Go
            </p>
            <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
              Hi, I&apos;m {site.author}. I build{' '}
              <span className="text-primary">production-grade</span> web platforms.
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-muted-foreground text-pretty">
              {site.tagline}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/projects">
                  View projects <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/lab">
                  <FlaskConical aria-hidden /> Try the Lab
                </Link>
              </Button>
            </div>
          </div>
        </Container>
      </section>

      <section aria-labelledby="skills-heading" className="py-20">
        <Container>
          <SectionHeading
            id="skills-heading"
            eyebrow="Skills, proven live"
            title="Every tile is a working demo"
            description="Not a list of logos: each skill links to a Lab panel that calls a real, deployed backend."
          />
          <div className="mt-10">
            <BentoGrid tiles={skills} />
          </div>
        </Container>
      </section>

      <section aria-labelledby="featured-heading" className="border-t bg-muted/40 py-20">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              id="featured-heading"
              eyebrow="Selected work"
              title="Featured projects"
            />
            <Button asChild variant="ghost">
              <Link href="/projects">
                All projects <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          {featured.length > 0 ? (
            <ul className="mt-10 grid gap-4 sm:grid-cols-2">
              {featured.map((p) => (
                <li key={p.id}>
                  <ProjectCard project={p} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-10 rounded-xl border border-dashed p-8 text-center text-muted-foreground">
              Projects are loading from the catalog service. Check back in a moment.
            </p>
          )}
        </Container>
      </section>

      <section aria-labelledby="experience-heading" className="border-t py-20">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              id="experience-heading"
              eyebrow="Experience"
              title="Where I have shipped"
              description="An internship building a multi-tenant HRIS with AI features, freelance work for an engineering firm, and a capstone front end."
            />
            <Button asChild variant="ghost">
              <Link href="/about#experience">
                Full experience <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          <div className="mt-10 max-w-3xl">
            <ExperienceTimeline items={experience} compact />
          </div>
        </Container>
      </section>

      <section aria-labelledby="process-heading" className="border-t bg-muted/40 py-20">
        <Container>
          <SectionHeading
            id="process-heading"
            eyebrow="How I work"
            title="From requirements to production"
            description="Eight stages, from the first conversation to a monitored release, with security built into every stage instead of added at the end."
          />
          <div className="mt-10">
            <ProcessTimeline stages={processStages} />
          </div>
          <p className="mt-6 text-xs text-muted-foreground">
            Stages modeled on ISO/IEC/IEEE 12207 and the NIST Secure Software Development Framework.
          </p>
        </Container>
      </section>

      <section aria-labelledby="cta-heading" className="border-t py-20">
        <Container>
          <div className="relative overflow-hidden rounded-2xl border bg-card p-8 sm:p-12">
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-24 -right-24 size-72 rounded-full bg-primary/15 blur-3xl"
            />
            <h2
              id="cta-heading"
              className="relative text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              Have a project in mind?
            </h2>
            <p className="relative mt-3 max-w-xl text-muted-foreground">
              I&apos;m open to full-stack roles and freelance work. Tell me what you are building.
            </p>
            <Button asChild size="lg" className="relative mt-6">
              <Link href="/contact">
                Get in touch <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        </Container>
      </section>
    </>
  );
}
