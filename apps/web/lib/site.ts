/**
 * Site-wide content. Résumé details (experience, education, awards) live in lib/profile.ts.
 */
export const site = {
  name: 'JasDev',
  author: 'Jay',
  role: 'Full-stack developer',
  tagline:
    'From secure APIs and payments to polished, fast interfaces, with a live Lab that proves every skill against real backends.',
  description:
    'Portfolio and live Lab of Jay Arnon Sinahunon (JasDev), a full-stack developer from Antipolo City, Philippines, working with Next.js, TypeScript, Python, Go, Postgres, MongoDB and Redis.',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  links: {
    github: 'https://github.com/JasDevPH',
    email: 'mailto:jaysinahunon41@gmail.com',
  },
} as const;

export const nav = [
  { href: '/', label: 'Home' },
  { href: '/projects', label: 'Projects' },
  { href: '/lab', label: 'Lab' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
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
