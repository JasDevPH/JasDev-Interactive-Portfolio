import { z } from 'zod';

export const PROJECT_CATEGORIES = [
  'web',
  'saas',
  'mobile',
  'ai',
  'enterprise',
  'tooling',
  'client',
] as const;
export const ProjectCategory = z.enum(PROJECT_CATEGORIES);
export type ProjectCategory = z.infer<typeof ProjectCategory>;

export const Slug = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be lowercase kebab-case');

const webUrl = z.url({ protocol: /^https?$/ });

export const ProjectMetric = z.strictObject({
  label: z.string().min(1).max(60),
  value: z.string().min(1).max(60),
});

export const ProjectLinks = z.strictObject({
  live: webUrl.optional(),
  repo: webUrl.optional(),
  caseStudy: webUrl.optional(),
});

export const ProjectImage = z.strictObject({
  src: z.string().min(1).max(500),
  alt: z.string().min(1).max(200),
});

/** One layer of a case-study architecture diagram, e.g. { layer: "API", tech: ["FastAPI"] }. */
export const ArchitectureLayer = z.strictObject({
  layer: z.string().min(1).max(40),
  tech: z.array(z.string().min(1).max(40)).min(1).max(10),
});
export type ArchitectureLayer = z.infer<typeof ArchitectureLayer>;

/** Optional case-study fields (omitted, never null, when absent). */
const CaseStudy = {
  problem: z.string().min(1).max(1000).optional(),
  solution: z.string().min(1).max(1000).optional(),
  architecture: z.array(ArchitectureLayer).min(1).max(6).optional(),
};

/** Optional keys of Project (everything else is always present in responses). */
export const PROJECT_OPTIONAL_KEYS = ['problem', 'solution', 'architecture'] as const;

/** Fields an admin may write when creating a project. */
export const ProjectInput = z.strictObject({
  title: z.string().min(1).max(120),
  slug: Slug,
  summary: z.string().min(1).max(500),
  role: z.string().min(1).max(120),
  stack: z.array(z.string().min(1).max(40)).min(1).max(30),
  category: ProjectCategory,
  highlights: z.array(z.string().min(1).max(300)).max(20).default([]),
  metrics: z.array(ProjectMetric).max(12).default([]),
  links: ProjectLinks.default({}),
  images: z.array(ProjectImage).max(20).default([]),
  featured: z.boolean().default(false),
  year: z.number().int().min(2000).max(2100),
  ...CaseStudy,
});
export type ProjectInput = z.input<typeof ProjectInput>;

/** Admin partial update. The slug is immutable; at least one field must change. */
export const ProjectPatch = z
  .strictObject({
    title: ProjectInput.shape.title,
    summary: ProjectInput.shape.summary,
    role: ProjectInput.shape.role,
    stack: ProjectInput.shape.stack,
    category: ProjectInput.shape.category,
    highlights: z.array(z.string().min(1).max(300)).max(20),
    metrics: z.array(ProjectMetric).max(12),
    links: ProjectLinks,
    images: z.array(ProjectImage).max(20),
    featured: z.boolean(),
    year: ProjectInput.shape.year,
    problem: z.string().min(1).max(1000),
    solution: z.string().min(1).max(1000),
    architecture: z.array(ArchitectureLayer).min(1).max(6),
  })
  .partial()
  .refine((p) => Object.keys(p).length > 0, 'patch must change at least one field');
export type ProjectPatch = z.input<typeof ProjectPatch>;

/** Project as returned by the catalog service. */
export const Project = z.strictObject({
  ...ProjectInput.shape,
  id: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Project = z.output<typeof Project>;

/** Query for `GET /projects`. Values arrive as strings. */
export const ProjectListQuery = z.strictObject({
  stack: z.string().min(1).max(40).optional(),
  category: ProjectCategory.optional(),
  q: z.string().trim().min(1).max(100).optional(),
  cursor: z.string().min(1).max(200).optional(),
  limit: z
    .string()
    .regex(/^\d{1,3}$/, 'limit must be an integer')
    .transform(Number)
    .pipe(z.number().int().min(1).max(50))
    .optional(),
});
export type ProjectListQuery = z.output<typeof ProjectListQuery>;

export const ProjectList = z.strictObject({
  items: z.array(Project),
  nextCursor: z.string().nullable(),
});
export type ProjectList = z.output<typeof ProjectList>;

export const StackCount = z.strictObject({
  stack: z.string().min(1),
  count: z.number().int().min(0),
});
export type StackCount = z.infer<typeof StackCount>;
