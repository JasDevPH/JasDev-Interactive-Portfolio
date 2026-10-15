// One-off: writes the four documented real projects into seed/projects.json (replacing the JEG
// placeholder) and features them instead of the placeholder entries. Run from services/catalog:
//   node seed/new-projects.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('./projects.json', import.meta.url);
const img = (slug, name, alt) => ({ src: `/projects/${slug}/${name}.jpg`, alt });

const projects = [
  {
    title: 'CortexPath',
    slug: 'cortex-path',
    summary:
      'AI codebase-intelligence platform: point it at a local project and it ingests every file, writes plain-English logic summaries, maps the dependency graph with a "blast radius" view, and lets you chat with the whole codebase through retrieval-augmented generation.',
    role: 'Full-stack developer',
    stack: [
      'Next.js 16',
      'React 19',
      'TypeScript',
      'Vercel AI SDK',
      'Groq',
      'Transformers.js',
      'PostgreSQL',
      'pgvector',
      'Prisma',
      'Better Auth',
      'React Flow',
      'TanStack Query',
      'Tailwind CSS 4',
      'shadcn/ui',
      'Expo',
      'React Native',
      'Railway',
    ],
    category: 'ai',
    highlights: [
      'Folder ingestion in the browser, processed server-side in batches with live progress; ts-morph extracts imports and exports for every file.',
      'Logic Summaries: per-file AI breakdown of purpose, exports, security notes and architectural role, cached after the first run.',
      'Enhancement Studio generates ready-to-paste prompts for five goals: security fix, optimization, system design, blast radius and mentor challenge.',
      'Interactive architecture map (React Flow + dagre layout): click a file and every dependent animates red to show the impact of a change.',
      'RAG chat with multiple sessions: embeddings are computed locally with Transformers.js (all-MiniLM-L6-v2) and searched with pgvector, no paid embedding API.',
      'Model fallback chain on Groq (Qwen 3.8 27B, then GPT-OSS 120B and 20B) with per-user daily quotas tracked in Postgres.',
      'Companion mobile app built with Expo Router, React Native and NativeWind.',
    ],
    metrics: [
      { label: 'Commits', value: '83' },
      { label: 'AI models in fallback chain', value: '3' },
      { label: 'Embedding dimensions', value: '384' },
      { label: 'Apps', value: 'Web + mobile' },
    ],
    links: { live: 'https://cortex-path.up.railway.app' },
    images: [
      img(
        'cortex-path',
        'landing',
        'CortexPath landing page with the live architecture-map preview',
      ),
      img('cortex-path', 'auth', 'Unified sign-in and sign-up page (Better Auth)'),
    ],
    featured: true,
    year: 2026,
    problem:
      'Joining an unfamiliar codebase means hours of reading files just to learn what talks to what. Generic AI chat tools have no memory of the project, hallucinate file names, and give no picture of how a change ripples through the system.',
    solution:
      'CortexPath turns a local folder into a searchable knowledge base. Each file is parsed for its imports and exports, summarized by an LLM, and embedded locally into pgvector. A dependency graph shows the blast radius of any file, and a chat assistant answers questions with retrieval over the ingested code, so answers cite the real project instead of guessing. Per-user quotas and a model fallback chain keep it usable on a free AI tier.',
    architecture: [
      {
        layer: 'Web',
        tech: ['Next.js 16', 'React 19', 'React Flow', 'TanStack Query', 'Tailwind CSS 4'],
      },
      { layer: 'Mobile', tech: ['Expo', 'React Native', 'NativeWind'] },
      { layer: 'API', tech: ['Next.js route handlers', 'Better Auth', 'ts-morph'] },
      { layer: 'AI', tech: ['Vercel AI SDK', 'Groq', 'Transformers.js'] },
      { layer: 'Data', tech: ['PostgreSQL', 'pgvector', 'Prisma'] },
      { layer: 'Hosting', tech: ['Railway'] },
    ],
  },
  {
    title: 'Black Fox Inspection',
    slug: 'black-fox-inspection',
    summary:
      'Marketing website for a Canadian lift-equipment inspection company: services for cranes, aerial lifts, telehandlers and oilfield equipment, the CSA/ASME/ANSI codes they inspect to, a project gallery, and a three-step "book an inspection" flow.',
    role: 'Front-end developer',
    stack: [
      'Next.js 16',
      'React 19',
      'TypeScript',
      'Tailwind CSS 4',
      'Prisma',
      'Lucide',
      'Vercel',
      'Speed Insights',
    ],
    category: 'client',
    highlights: [
      'Five pages (home, services, about, gallery, contact) built from the client’s design files into reusable, responsive sections.',
      'Equipment carousel covering mobile cranes, scissor lifts, telehandlers, truck-mounted aerial units, overhead cranes and more.',
      'Standards section listing the codes inspections follow: CSA B167, CSA B354, CSA Z150, CSA W59, ASME B30 and ANSI B56.',
      'Three-step booking modal (contact info, equipment, schedule), reachable from every page through a shared React context.',
      'First-visit promo pop-up offering new customers 10% off, shown once per session.',
      'Optimized WebP imagery and Vercel Speed Insights for real-user performance data.',
    ],
    metrics: [
      { label: 'Pages', value: '5' },
      { label: 'Commits', value: '35' },
      { label: 'Inspection standards shown', value: '9' },
    ],
    links: { live: 'https://black-fox-inspection-staging.vercel.app' },
    images: [
      img('black-fox-inspection', 'home', 'Home page hero: "We certify lift equipment"'),
      img('black-fox-inspection', 'services', 'Services: core and specialty inspection offerings'),
      img('black-fox-inspection', 'booking', 'Three-step "Book an inspection" modal'),
      img('black-fox-inspection', 'about', 'About page: how the team works'),
      img('black-fox-inspection', 'gallery', 'Gallery of inspection work'),
      img('black-fox-inspection', 'contact', 'Contact page'),
    ],
    featured: true,
    year: 2026,
    problem:
      'An inspection company competing for contracts with construction and oilfield operators needed a site that looks as credible as their certifications: clear services per equipment type, the standards they work to, and a fast way for site managers to request an inspection.',
    solution:
      'A Next.js 16 site built section by section from the client’s designs, with the booking flow one click away on every page. The booking and promo forms are front-end only in this staging release; the next step, already planned, is a Prisma-backed lead-capture API with server-side validation and unique discount codes.',
    architecture: [
      { layer: 'UI', tech: ['React 19', 'Tailwind CSS 4', 'Lucide'] },
      { layer: 'App', tech: ['Next.js 16 App Router', 'TypeScript'] },
      { layer: 'Data (planned)', tech: ['Prisma'] },
      { layer: 'Hosting', tech: ['Vercel', 'Speed Insights'] },
    ],
  },
  {
    title: 'JEG Ventures Payroll & Attendance System',
    slug: 'payroll-attendance-system',
    summary:
      'Payroll and attendance platform for JEG Ventures Corporation, a multi-brand food-kiosk business in the Philippines: QR kiosk and mobile time-in with device binding, shift and salary templates, leave and cash advances, payroll cycles with Philippine statutory deductions, PDF payslips and 13th-month pay.',
    role: 'Full-stack developer',
    stack: [
      'Next.js 15',
      'React 19',
      'TypeScript',
      'PostgreSQL',
      'Prisma',
      'Redux Toolkit',
      'TanStack Query',
      'JWT',
      'bcrypt',
      'jsPDF',
      'ExcelJS',
      'react-window',
      'Tailwind CSS 4',
      'Vercel',
    ],
    category: 'enterprise',
    highlights: [
      'Four roles with their own views: employee, store manager, HR and CEO.',
      'Multi-branch setup (main office plus each brand) with shift templates, salary templates and full salary history.',
      'Attendance from a QR kiosk or the mobile app, with device binding so an account can only clock in from its registered device.',
      'Payroll cycles that pull attendance, holidays (regular and special), incentives and deductions, then finalize and export.',
      'Philippine statutory deductions from a rates table: SSS, PhilHealth, Pag-IBIG and withholding tax.',
      'Cash advances, salary loans, emergency loans and shortages tracked and deducted over payroll cycles.',
      'Leave requests, attendance regularization requests and an audit log of sensitive actions.',
      'PDF payslips (jsPDF), Excel exports (ExcelJS) and 13th-month pay computation.',
      'Virtualized tables (react-window) and Vercel functions pinned to Singapore next to the database, which fixed intermittent timeouts.',
    ],
    metrics: [
      { label: 'Commits', value: '104' },
      { label: 'Data models', value: '19' },
      { label: 'User roles', value: '4' },
      { label: 'Statutory deductions', value: '4' },
    ],
    links: { live: 'https://jeg-ventures-corporation.vercel.app' },
    images: [
      img(
        'payroll-attendance-system',
        'dashboard',
        'CEO dashboard: headcount, attendance today and monthly payroll (local demo data)',
      ),
      img(
        'payroll-attendance-system',
        'payroll',
        'Payroll cycles with totals, status, payslips and export (local demo data)',
      ),
      img(
        'payroll-attendance-system',
        'attendance',
        'Attendance log across branches: time-ins, breaks and time-outs (local demo data)',
      ),
      img(
        'payroll-attendance-system',
        'employees',
        'Employee directory with branch, position and employment type (local demo data)',
      ),
      img(
        'payroll-attendance-system',
        'leaves',
        'Leave management with status counts and filters (local demo data)',
      ),
      img(
        'payroll-attendance-system',
        'holidays',
        'Philippine regular and special holidays calendar (local demo data)',
      ),
      img(
        'payroll-attendance-system',
        'thirteenth-month',
        '13th-month pay computation (local demo data)',
      ),
      img(
        'payroll-attendance-system',
        'admin',
        'Admin settings: branches, templates and statutory rates (local demo data)',
      ),
      img('payroll-attendance-system', 'login', 'Sign-in with employee ID or email (live site)'),
    ],
    featured: true,
    year: 2025,
    problem:
      'JEG Ventures runs several food-kiosk brands across branches with hourly, daily and part-time staff. Attendance lived on paper and spreadsheets, payroll took days of manual computation, and statutory deductions, cash advances and holiday pay were easy to get wrong.',
    solution:
      'One web app for the whole cycle: staff clock in at a branch QR kiosk or on their bound phone, managers handle leave and corrections, and HR runs payroll cycles that combine attendance, holiday rules, incentives, loans and SSS/PhilHealth/Pag-IBIG/tax deductions into finalized payslips, exportable as PDF and Excel.',
    architecture: [
      { layer: 'UI', tech: ['React 19', 'Tailwind CSS 4', 'react-window'] },
      { layer: 'State', tech: ['Redux Toolkit', 'TanStack Query'] },
      { layer: 'API', tech: ['Next.js 15 route handlers', 'JWT', 'bcrypt'] },
      { layer: 'Documents', tech: ['jsPDF', 'ExcelJS'] },
      { layer: 'Data', tech: ['PostgreSQL', 'Prisma'] },
      { layer: 'Hosting', tech: ['Vercel (Singapore)'] },
    ],
  },
  {
    title: 'Leave Tracker',
    slug: 'leave-tracker',
    summary:
      'Mini HRIS where employees file leave and managers approve it, built for correctness: a Go API with idempotent requests, row-level locking and an audit trail, a Next.js backend-for-frontend that keeps the JWT out of the browser, concurrency tests, and CI.',
    role: 'Full-stack developer',
    stack: [
      'Go',
      'chi',
      'pgx',
      'PostgreSQL',
      'golang-migrate',
      'JWT',
      'Next.js 16',
      'React 19',
      'TypeScript',
      'Tailwind CSS 4',
      'shadcn/ui',
      'TanStack Query',
      'React Hook Form',
      'Zod',
      'Vitest',
      'Playwright',
      'Docker',
      'GitHub Actions',
      'Railway',
    ],
    category: 'enterprise',
    highlights: [
      'Backend-for-frontend: the JWT lives in an httpOnly cookie read only by the Next.js server; the browser never sees it and the Go API needs no CORS.',
      'Allow-listed proxy route with an Origin check on top of SameSite=Lax, and revocable server-side sessions so logout really ends the token.',
      'Idempotency keys on leave creation: ten concurrent retries create exactly one request and one event.',
      'Approvals lock rows with FOR NO KEY UPDATE, so balances are never double-deducted and concurrent cross-approvals produce zero deadlocks.',
      'Every change (created, cancelled, approved, rejected) is written to an events table in the same transaction.',
      'Keyset pagination, weekday-only day counting, overlap detection and per-IP rate limiting.',
      'CI runs go vet, govulncheck, race-detector unit and integration tests, npm audit, lint, typecheck and tests.',
      'Deployed on Railway with Docker, private networking and pre-deploy migrations.',
    ],
    metrics: [
      { label: 'Deadlocks in concurrency tests', value: '0' },
      { label: 'Duplicate requests on 10 retries', value: '0' },
      { label: 'Database migrations', value: '4' },
      { label: 'Test layers', value: 'Unit, integration, e2e' },
    ],
    links: { live: 'https://web-production-6729c.up.railway.app' },
    images: [
      img(
        'leave-tracker',
        'dashboard',
        'Employee dashboard: balance ring, pending days and request history (local demo data)',
      ),
      img(
        'leave-tracker',
        'manager-queue',
        'Manager approval queue, oldest first, with balance impact (local demo data)',
      ),
      img('leave-tracker', 'login', 'Sign-in page (live site)'),
      img(
        'leave-tracker',
        'register',
        'Account creation with employee or manager role (live site)',
      ),
    ],
    featured: true,
    year: 2026,
    problem:
      'Leave tracking looks simple until two managers click approve at the same time, a flaky network retries a request, or a balance gets deducted twice. Most small HR tools ignore these races and leak tokens to the browser.',
    solution:
      'A Go API that treats every write as a transaction: idempotency keys de-duplicate retries, row locks serialize approvals, and an events table records who did what. A Next.js backend-for-frontend holds the session in an httpOnly cookie and proxies an allow-list of endpoints. Concurrency tests prove the guarantees, and CI checks them on every push.',
    architecture: [
      { layer: 'Frontend', tech: ['Next.js 16', 'React 19', 'shadcn/ui', 'TanStack Query', 'Zod'] },
      { layer: 'BFF', tech: ['Next.js route handlers', 'httpOnly session cookie'] },
      { layer: 'API', tech: ['Go', 'chi', 'JWT', 'rate limiting'] },
      { layer: 'Data', tech: ['PostgreSQL', 'pgx', 'golang-migrate'] },
      {
        layer: 'Quality',
        tech: ['Go race tests', 'Vitest', 'Playwright', 'GitHub Actions', 'govulncheck'],
      },
      { layer: 'Hosting', tech: ['Docker', 'Railway'] },
    ],
  },
];

const all = JSON.parse(readFileSync(FILE, 'utf8'));
const bySlug = new Map(all.map((p) => [p.slug, p]));
for (const p of projects) bySlug.set(p.slug, p);
// Real projects take the featured slots; the remaining placeholder entries step back.
const real = new Set(projects.map((p) => p.slug));
for (const p of bySlug.values()) if (!real.has(p.slug)) p.featured = false;
writeFileSync(FILE, `${JSON.stringify([...bySlug.values()], null, 2)}\n`);
console.log(`projects.json: ${bySlug.size} projects (${projects.length} written)`);
