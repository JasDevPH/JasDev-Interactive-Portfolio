import type { Project } from '@jasdev/contracts';

import { categoryLabel } from '@/components/project-card';
import { awards, experience, profile, skillGroups } from '@/lib/profile';
import { homeFeatured, processStages, site, skills } from '@/lib/site';

/**
 * llms.txt (https://llmstxt.org): a Markdown summary of the site for AI assistants. One H1,
 * a blockquote summary, then sections of links with one-line descriptions. Built from the
 * same data as the pages, so it stays current as projects are added.
 */
export function buildLlmsTxt(projects: Project[], baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  const url = (path: string) => `${base}${path}`;
  const featured = homeFeatured.flatMap((slug) => projects.filter((p) => p.slug === slug));
  const others = projects.filter((p) => !featured.includes(p));
  const project = (p: Project) =>
    `- [${p.title}](${url(`/projects/${p.slug}`)}): ${p.summary} (${categoryLabel[p.category]}, ${p.year}; ${p.role}; stack: ${p.stack.join(', ')})`;

  const lines = [
    `# ${profile.fullName}`,
    '',
    `> ${site.description} Available for full-stack roles and freelance projects.`,
    '',
    `${profile.fullName} (also known as ${site.alternateName}) is a ${site.role.toLowerCase()} based in ${profile.location}. ${site.headline} ${profile.summary.join(' ')}`,
    '',
    '## Case studies',
    '',
    ...featured.map(project),
    ...(others.length > 0 ? ['', '### More projects', '', ...others.map(project)] : []),
    '',
    '## Experience',
    '',
    ...experience.map((e) => `- ${e.role}, ${e.company} (${e.type}, ${e.period}): ${e.headline}`),
    '',
    '## Education',
    '',
    `- ${profile.education.degree}, ${profile.education.school} (${profile.education.period}). Specialization: ${profile.education.specialization}. Thesis: ${profile.education.thesis}.`,
    '',
    '## Awards',
    '',
    ...awards.map((a) => `- ${a.title}: ${a.event} (${a.date})`),
    '',
    '## Skills',
    '',
    ...skillGroups.map((g) => `- ${g.label}: ${g.items.join(', ')}`),
    '',
    '## How I work',
    '',
    ...processStages.map((s, i) => `${i + 1}. ${s.title}: ${s.summary}`),
    '',
    '## Live demos',
    '',
    `The [Lab](${url('/lab')}) runs live demos against real, deployed backends in TypeScript, Python and Go:`,
    '',
    ...skills.map((s) => `- [${s.title}](${url(s.href)}): ${s.blurb}`),
    '',
    '## Pages',
    '',
    `- [Home](${url('/')}): overview, selected work and the delivery process`,
    `- [Work](${url('/projects')}): every case study, filterable by stack and category`,
    `- [About](${url('/about')}): background, experience, awards, education and skills`,
    `- [Contact](${url('/contact')}): project inquiries and job opportunities; a personal reply within 1–2 business days`,
    '',
    '## Contact',
    '',
    `- Email: ${profile.email}`,
    `- Contact form: ${url('/contact')}`,
    `- Résumé (PDF): ${url(site.links.resume)}`,
    `- GitHub: ${site.links.github}`,
    `- LinkedIn: ${site.links.linkedin}`,
    `- OnlineJobs.ph (freelance hiring): ${site.links.onlinejobs}`,
    '',
  ];
  return lines.join('\n');
}
