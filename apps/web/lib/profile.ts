/**
 * Jay's résumé content (source: public/resume.pdf, October 2026 version), used by the About, Home and
 * Contact pages. Only the email and city are published; the phone and street address stay off
 * the pages.
 */
export const profile = {
  fullName: 'Jay Arnon Sinahunon',
  location: 'Antipolo City, Philippines',
  email: 'jaysinahunon41@gmail.com',
  /** 4:5 head-to-chest studio portrait (800×1000), cropped from the original 1080×1512. */
  photo: '/portrait.jpg',
  summary: [
    'Full-stack developer experienced in building scalable web and mobile applications with modern frameworks like Next.js, React and TypeScript.',
    'Skilled in architecting efficient back-end infrastructure, implementing database optimizations, and integrating AI-driven solutions to deliver high-impact, user-centered platforms.',
  ],
  education: {
    degree: 'BS Information Technology',
    school: 'STI College Ortigas-Cainta',
    period: '2022 – 2026',
    specialization: 'Application Development',
    thesis:
      'Online Resort Booking, Reservation, and Monitoring System with Payment Verification and AI Integration',
  },
} as const;

export type Experience = {
  id: string;
  role: string;
  company: string;
  type: 'Internship' | 'Freelance' | 'Capstone project';
  period: string;
  /** One line for compact lists (home page). */
  headline: string;
  points: { title?: string; text: string }[];
  stack: string[];
};

/** Newest first. */
export const experience: Experience[] = [
  {
    id: 'creciendo',
    role: 'Full-Stack Developer Intern',
    company: 'Creciendo Philippines Inc.',
    type: 'Internship',
    period: 'Jan 2026 – Jun 2026',
    headline:
      'Multi-tenant SaaS HR platform: Xendit and AWS onboarding, query optimization, a RAG AI mediator and AI analytics.',
    points: [
      {
        title: 'Multi-tenant SaaS HR platform',
        text: 'Engineered a multi-tenant HR platform with Next.js, React, Zustand, Express.js and MongoDB: a streamlined, secure architecture for employee onboarding and data management.',
      },
      {
        title: 'Database performance',
        text: 'Implemented strategic indexing and query optimization on high-traffic collections, significantly cutting API response times and overall loading latency.',
      },
      {
        title: 'Payments and cloud pipelines',
        text: 'Integrated secure payment onboarding with Xendit alongside AWS S3 storage and SES email pipelines, for seamless digital transactions and automated cloud file delivery.',
      },
      {
        title: 'Automated offboarding',
        text: 'Streamlined offboarding with centralized clearance workflows and custom PDF generation (react-pdf), delivering clearance documents automatically and without errors.',
      },
      {
        title: 'RAG-powered AI mediation and chat',
        text: 'Developed a multi-party dispute-resolution chat with a custom retrieval-augmented generation (RAG) AI mediator, "Jin Bot", for context-aware payroll explanations and instant answers through a persistent help center.',
      },
      {
        title: 'AI-driven analytics dashboard',
        text: 'Designed a multi-filter analytics portal with real-time data visualization and a backend-driven AI insights panel that generates workforce retention, diversity and compliance narratives.',
      },
    ],
    stack: [
      'Next.js 16',
      'React 19',
      'Zustand',
      'Express.js',
      'MongoDB',
      'Xendit',
      'AWS S3',
      'AWS SES',
      'react-pdf',
      'RAG',
    ],
  },
  {
    id: 'basepoint',
    role: 'Freelance Web Developer',
    company: 'Basepoint Engineering',
    type: 'Freelance',
    period: 'Nov 2025 – Aug 2026',
    headline:
      'Custom CMS integrated with Webflow, Prisma on Neon Postgres, Stripe payments with Lemon Squeezy as backup.',
    points: [
      {
        text: 'Built a custom content management system integrated with Webflow using React, TypeScript, Next.js, Tailwind CSS and Redux for state management.',
      },
      {
        text: 'Architected a scalable back end with Prisma ORM and PostgreSQL (Neon) for efficient data modeling.',
      },
      {
        text: 'Integrated Stripe as the primary payment gateway, with Lemon Squeezy as a backup, for secure digital product transactions.',
      },
    ],
    stack: [
      'Next.js',
      'React',
      'TypeScript',
      'Tailwind CSS',
      'Redux',
      'Prisma',
      'PostgreSQL (Neon)',
      'Webflow',
      'Stripe',
      'Lemon Squeezy',
    ],
  },
  {
    id: 'curvera',
    role: 'Frontend Developer',
    company: 'Curvera Resthouse',
    type: 'Capstone project',
    period: 'Aug 2025 – Nov 2025',
    headline: 'React front end built from high-fidelity designs, responsive and cross-browser.',
    points: [
      {
        text: 'Built and maintained the front-end application with React.js, turning high-fidelity UI/UX designs into clean, reusable, responsive components.',
      },
      {
        text: 'Ensured cross-browser compatibility and optimized page performance and layout responsiveness.',
      },
    ],
    stack: ['React.js', 'JavaScript', 'CSS'],
  },
];

export const awards = [
  { title: 'Service Award', event: 'STI Service Award in Academic', date: 'Jul 2026' },
  {
    title: 'Champion',
    event: 'Tagisan ng Talino: Codefest, Cluster and Local Levels',
    date: 'Mar & Apr 2025',
  },
  { title: 'Champion', event: 'ICT Week: App Development Hackathon', date: 'Nov 2024' },
  { title: 'Top 4 Finalist', event: 'CodeKada Online Hackathon', date: 'May 2026' },
  { title: '8th Place', event: '1st Cainta Research Congress', date: 'Mar 2026' },
  { title: 'Finalist', event: 'Tagisan ng Talino: Codefest, National Level', date: 'May 2025' },
  { title: 'Finalist', event: 'KMC Hackathon', date: 'Oct 2024' },
] as const;

/** Résumé skills plus the stack used across this portfolio and the documented projects. */
export const skillGroups = [
  {
    label: 'Frontend',
    items: [
      'Next.js',
      'React.js',
      'TypeScript',
      'JavaScript',
      'Tailwind CSS',
      'Vite',
      'Zustand',
      'TanStack Query',
      'TanStack Router',
      'TanStack Table',
      'Redux',
      'Zod',
      'HTML/CSS',
    ],
  },
  {
    label: 'Backend & databases',
    items: [
      'Node.js',
      'Express.js',
      'Python',
      'FastAPI',
      'Go',
      'Prisma ORM',
      'Drizzle ORM',
      'PostgreSQL (Neon)',
      'MongoDB',
      'Redis',
      'Microservices architecture',
    ],
  },
  {
    label: 'AI',
    items: ['RAG', 'Vercel AI SDK', 'Groq', 'pgvector', 'Transformers.js'],
  },
  {
    label: 'Mobile & UI/UX',
    items: ['React Native', 'Expo', 'Android Studio (Java)', 'Figma', 'Webflow'],
  },
  {
    label: 'APIs & integrations',
    items: ['Stripe', 'Lemon Squeezy', 'Xendit', 'RESTful APIs', 'OpenAPI', 'Webhooks', 'JWT'],
  },
  {
    label: 'Testing & quality',
    items: ['Vitest', 'Playwright', 'pytest', 'Go testing', 'ESLint', 'Lighthouse'],
  },
  {
    label: 'DevOps & cloud',
    items: [
      'Docker',
      'GitHub Actions',
      'Railway',
      'Vercel',
      'MongoDB Atlas',
      'Upstash',
      'AWS (S3, SES)',
      'Huawei Cloud',
      'CI/CD',
    ],
  },
  { label: 'Core', items: ['OOP', 'C#', 'eNSP network simulation'] },
] as const;
