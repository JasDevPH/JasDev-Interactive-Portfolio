/**
 * Site-wide content. Résumé details (experience, education, awards) live in lib/profile.ts.
 */
export const site = {
  /** Brand used in titles and social previews (redesign: the name leads). */
  name: 'Jay Arnon Sinahunon',
  /** Earlier brand, kept as an alternate name so both are recognised. */
  alternateName: 'JasDev',
  role: 'Full-stack developer',
  /** Default meta description (about 155 characters). */
  description:
    'Jay Arnon Sinahunon (JasDev), full-stack developer in Antipolo City, Philippines, building production-grade web platforms from requirements to deployment.',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  /** Home hero intro (prototype F copy). */
  heroIntro:
    'Full-stack developer in Antipolo City, Philippines. I turn business requirements into secure, scalable systems: TypeScript, Python and Go services, Postgres and MongoDB, deployed and monitored.',
  /** Home page headline (redesign brief Q10). */
  headline: 'I build production-grade web platforms, from requirements to deployment.',
  links: {
    github: 'https://github.com/JasDevPH',
    linkedin: 'https://www.linkedin.com/in/jay-arnon-sinahunon-418031278/',
    /** Freelance hiring profile. */
    onlinejobs: 'https://www.onlinejobs.ph/jobseekers/info/4671344',
    email: 'mailto:jaysinahunon41@gmail.com',
    resume: '/resume.pdf',
  },
} as const;

/**
 * Case studies shown large on the home page and at the top of Work, in order (redesign brief
 * Q21; Leave Tracker replaced Black Fox Inspection on 2026-10-16; LendLite added first on
 * 2026-10-19).
 */
export const homeFeatured = [
  'lendlite',
  'leave-tracker',
  'payroll-attendance-system',
  'cortex-path',
] as const;

/** Main navigation. Contact is the header's call-to-action button, not a link here. */
export const nav = [
  { href: '/projects', label: 'Work' },
  { href: '/lab', label: 'Lab' },
  { href: '/about', label: 'About' },
] as const;

export type SkillTile = {
  id: string;
  title: string;
  blurb: string;
  stack: string[];
  href: string;
  size: 'lg' | 'md' | 'sm';
  /** Optional mini flow drawn in large tiles. */
  flow?: string[];
};

/** Bento grid tiles. Each links to the Lab demo that proves the skill live. */
export const skills: SkillTile[] = [
  {
    id: 'payments',
    title: 'Payments & webhooks',
    blurb: 'Server-priced checkout, signed webhooks, idempotent event processing.',
    stack: ['Stripe', 'Express', 'Postgres'],
    href: '/lab#payments',
    size: 'lg',
    flow: ['Checkout', 'Signed webhook', 'Order paid'],
  },
  {
    id: 'auth',
    title: 'Auth & security',
    blurb: 'argon2id, short-lived JWTs, rotating refresh tokens with theft detection.',
    stack: ['jose', 'argon2', 'Redis'],
    href: '/lab#auth',
    size: 'md',
  },
  {
    id: 'polyglot',
    title: 'Polyglot services',
    blurb: 'The same contract in TypeScript, Python and Go, raced live.',
    stack: ['Express', 'FastAPI', 'Go'],
    href: '/lab#polyglot',
    size: 'md',
  },
  {
    id: 'rate-limit',
    title: 'Rate limiting',
    blurb: 'Redis sliding windows with standard RateLimit headers.',
    stack: ['Redis', 'Lua'],
    href: '/lab#rate-limit',
    size: 'sm',
  },
  {
    id: 'cache',
    title: 'Caching',
    blurb: 'Cache-aside with instant invalidation. See HIT vs MISS latency.',
    stack: ['Redis', 'MongoDB'],
    href: '/lab#cache',
    size: 'sm',
  },
  {
    id: 'data',
    title: 'Data stores',
    blurb: 'Postgres, MongoDB and Redis, each where it fits best.',
    stack: ['Postgres', 'MongoDB', 'Redis'],
    href: '/lab#data',
    size: 'sm',
  },
  {
    id: 'frontend',
    title: 'Frontend craft',
    blurb: 'Next.js App Router, typed APIs, accessible and fast by default.',
    stack: ['Next.js', 'TypeScript', 'Tailwind'],
    href: '/lab#frontend',
    size: 'sm',
  },
];

/**
 * Delivery process shown on the home page. Stages are modeled on the ISO/IEC/IEEE 12207
 * life-cycle processes, with security throughout (NIST SSDF, OWASP ASVS).
 */
export type ProcessStage = {
  id: string;
  title: string;
  summary: string;
  deliverables: string[];
};

export const processStages: ProcessStage[] = [
  {
    id: 'discovery',
    title: 'Discovery & Requirements Analysis',
    summary:
      'Stakeholder interviews and a review of the business process turn goals into measurable requirements, user stories and acceptance criteria.',
    deliverables: ['Requirements spec', 'User stories', 'Acceptance criteria'],
  },
  {
    id: 'planning',
    title: 'Technology Assessment & Planning',
    summary:
      'Frameworks, services and hosting are weighed against the requirements, budget, risk and long-term maintenance before the stack is chosen.',
    deliverables: ['Stack decision record', 'Risk register'],
  },
  {
    id: 'architecture',
    title: 'Solution Architecture',
    summary:
      'Design for scale and change before writing code: service boundaries, data model, API contracts, caching strategy and a threat model.',
    deliverables: ['Architecture diagram', 'API spec (OpenAPI)', 'Threat model'],
  },
  {
    id: 'proposal',
    title: 'Proposal & Estimation',
    summary:
      'A development proposal with scope, milestones, timeline, cost and explicit out-of-scope items, agreed before work begins.',
    deliverables: ['Statement of work', 'Milestone plan'],
  },
  {
    id: 'development',
    title: 'Iterative Development',
    summary:
      'Short iterations that ship working increments, with code review and automated CI checks on every change and regular demos.',
    deliverables: ['Working increments', 'CI pipeline'],
  },
  {
    id: 'testing',
    title: 'Quality Assurance & Testing',
    summary:
      'Unit, integration and end-to-end tests, accessibility and performance checks, then user acceptance testing.',
    deliverables: ['Automated test suite', 'UAT sign-off'],
  },
  {
    id: 'security',
    title: 'Security & Performance Validation',
    summary:
      'A security review against OWASP ASVS, dependency audits, penetration testing, and load and stress tests to find limits before users do.',
    deliverables: ['Security report', 'Load-test results'],
  },
  {
    id: 'deployment',
    title: 'Deployment & Handover',
    summary:
      'Automated, repeatable releases with infrastructure as code, monitoring and rollback, plus documentation and handover.',
    deliverables: ['Production release', 'Runbook & docs'],
  },
];
