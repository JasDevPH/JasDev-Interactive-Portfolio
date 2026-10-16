import { ClosingBanner } from '@/components/home/closing-banner';
import { CursorDot } from '@/components/home/cursor-dot';
import { Hero } from '@/components/home/hero';
import { LabRows } from '@/components/home/lab-rows';
import { ProcessSteps } from '@/components/home/process-steps';
import { SelectedWork } from '@/components/home/selected-work';
import { Reveal } from '@/components/motion/reveal';
import { Container } from '@/components/section';
import { avoidEmptyPrerender, getProjects } from '@/lib/catalog';
import { awards, experience } from '@/lib/profile';
import { homeFeatured, processStages, skills } from '@/lib/site';

export const revalidate = 60;

/**
 * Home (Kinetic redesign, docs/redesign-brief.md): hero → selected work → Lab → how I work →
 * track record → call to action.
 */
export default async function HomePage() {
  const { data: projects, ok } = await getProjects();
  if (!ok) await avoidEmptyPrerender();
  // The brief's three case studies in order; fall back to any featured ones if renamed.
  const chosen = homeFeatured.flatMap((slug) => projects.filter((p) => p.slug === slug));
  const featured = chosen.length > 0 ? chosen : projects.filter((p) => p.featured).slice(0, 3);

  return (
    <>
      <CursorDot />
      <Hero />

      {featured.length > 0 ? (
        <SelectedWork projects={featured} total={projects.length} />
      ) : (
        <section className="dark bg-background py-20 text-foreground">
          <Container>
            <h2 className="font-display text-3xl font-extrabold">Selected work</h2>
            <p className="mt-6 rounded-xl border border-dashed p-8 text-center text-muted-foreground">
              Projects are loading from the catalog service. Check back in a moment.
            </p>
          </Container>
        </section>
      )}

      <section aria-labelledby="lab-heading" className="py-24">
        <Container>
          <Reveal>
            <h2 id="lab-heading" className="font-display text-3xl font-extrabold sm:text-5xl">
              Try it live<span className="text-primary">.</span>
            </h2>
            <p className="mt-3 max-w-xl text-muted-foreground">
              Every demo calls a real, deployed backend and shows each request in a live console.
            </p>
          </Reveal>
          <LabRows demos={skills} />
        </Container>
      </section>

      <section aria-labelledby="process-heading" className="border-t py-24">
        <Container>
          <ProcessSteps stages={processStages} />
        </Container>
      </section>

      <section aria-labelledby="record-heading" className="border-t py-24">
        <Container>
          <h2 id="record-heading" className="font-display text-3xl font-extrabold sm:text-5xl">
            Track record
          </h2>
          <ul className="mt-10 divide-y border-y">
            {experience.map((e) => (
              <li key={e.id} className="grid gap-2 py-6 md:grid-cols-[12rem_1fr_1.2fr] md:gap-8">
                <span className="font-mono text-xs text-muted-foreground">{e.period}</span>
                <span className="font-display font-bold">
                  {e.role}
                  <span className="block font-sans text-sm font-normal text-muted-foreground">
                    {e.company}
                  </span>
                </span>
                <span className="text-sm text-muted-foreground">{e.headline}</span>
              </li>
            ))}
          </ul>
          <ul className="mt-10 flex flex-wrap gap-3" aria-label="Awards">
            {awards.map((a) => (
              <li key={`${a.title}-${a.event}`} className="rounded-full border px-4 py-2 text-sm">
                <span className="font-semibold">{a.title}</span>
                <span className="text-muted-foreground"> · {a.event}</span>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <ClosingBanner />
    </>
  );
}
