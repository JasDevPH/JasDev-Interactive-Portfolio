/**
 * Agentic Resource Discovery (https://agenticresourcediscovery.org/spec/): a JSON manifest at
 * /.well-known/ard.json listing what AI agents can use on this domain. The one real resource
 * is the public, read-only projects API, described by an OpenAPI document served next to it.
 * llms.txt is linked as the host's documentation rather than listed as an entry, because
 * Markdown is not an ARD discovery type.
 */

const OPENAPI_TYPE = 'application/vnd.oai.openapi+json';
const CATEGORIES = ['web', 'saas', 'mobile', 'ai', 'enterprise', 'tooling', 'client'];

const trim = (u: string) => u.replace(/\/+$/, '');

export function buildArdManifest(siteUrl: string) {
  const base = trim(siteUrl);
  const domain = new URL(base).hostname;
  return {
    specVersion: '1.0',
    host: {
      displayName: 'Jay Arnon Sinahunon · Full-stack developer portfolio',
      identifier: domain,
      documentationUrl: `${base}/llms.txt`,
    },
    entries: [
      {
        identifier: `urn:air:${domain}:api:projects`,
        displayName: 'Portfolio projects API',
        type: OPENAPI_TYPE,
        mediaType: OPENAPI_TYPE,
        url: `${base}/openapi/projects.json`,
        description:
          "Read-only JSON API for Jay Arnon Sinahunon's case studies: search and filter projects by tech stack, category or keyword, and fetch one project's problem, solution, architecture, highlights and links.",
        representativeQueries: [
          'What projects has Jay Arnon Sinahunon built with Go?',
          'Show case studies from this full-stack developer that use Next.js and PostgreSQL',
          "What was the architecture of Jay's payroll and attendance system?",
          'Which technologies does Jay Arnon Sinahunon use most often?',
        ],
        capabilities: ['searchProjects', 'getProject', 'listStacks'],
        tags: ['portfolio', 'case-studies', 'full-stack', 'read-only'],
      },
    ],
  };
}

/** JSON for agents and validators on other origins: CORS open, cached for a day. */
export function publicJson(body: unknown): Response {
  return Response.json(body, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
    },
  });
}

/** OpenAPI 3.1 description of the catalog service's public GET endpoints. */
export function buildProjectsOpenApi(catalogUrl: string, siteUrl: string) {
  const error = { $ref: '#/components/responses/Error' };
  return {
    openapi: '3.1.0',
    info: {
      title: 'Portfolio projects API',
      version: '1.0.0',
      summary: "Read-only access to Jay Arnon Sinahunon's portfolio case studies.",
      description: `The same data that powers ${trim(siteUrl)}/projects. No authentication; responses are cached.`,
      contact: { name: 'Jay Arnon Sinahunon', url: `${trim(siteUrl)}/contact` },
    },
    servers: [{ url: trim(catalogUrl) }],
    // Public: no authentication on any operation.
    security: [],
    paths: {
      '/projects': {
        get: {
          operationId: 'searchProjects',
          summary: 'Search and filter projects, newest first',
          parameters: [
            {
              name: 'q',
              in: 'query',
              description: 'Keyword search over title, summary, highlights and stack.',
              schema: { type: 'string', minLength: 1, maxLength: 100 },
            },
            {
              name: 'stack',
              in: 'query',
              description: 'Exact technology name, as returned by /stacks (e.g. "Go").',
              schema: { type: 'string', minLength: 1, maxLength: 40 },
            },
            {
              name: 'category',
              in: 'query',
              schema: { type: 'string', enum: CATEGORIES },
            },
            {
              name: 'limit',
              in: 'query',
              schema: { type: 'integer', minimum: 1, maximum: 50, default: 12 },
            },
            {
              name: 'cursor',
              in: 'query',
              description: 'The nextCursor value from the previous page.',
              schema: { type: 'string', maxLength: 200 },
            },
          ],
          responses: {
            '200': {
              description: 'A page of projects.',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ProjectList' } },
              },
            },
            '400': error,
          },
        },
      },
      '/projects/{slug}': {
        get: {
          operationId: 'getProject',
          summary: 'One project, with the full case study',
          parameters: [
            {
              name: 'slug',
              in: 'path',
              required: true,
              schema: { type: 'string', pattern: '^[a-z0-9-]+$' },
              example: 'leave-tracker',
            },
          ],
          responses: {
            '200': {
              description: 'The project.',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/Project' } },
              },
            },
            '404': error,
          },
        },
      },
      '/stacks': {
        get: {
          operationId: 'listStacks',
          summary: 'Every technology used, with how many projects use it',
          responses: {
            '200': {
              description: 'Technologies, most used first.',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['stack', 'count'],
                      properties: { stack: { type: 'string' }, count: { type: 'integer' } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        Project: {
          type: 'object',
          required: ['id', 'title', 'slug', 'summary', 'role', 'stack', 'category', 'year'],
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            slug: { type: 'string' },
            summary: { type: 'string' },
            role: { type: 'string' },
            stack: { type: 'array', items: { type: 'string' } },
            category: { type: 'string', enum: CATEGORIES },
            year: { type: 'integer' },
            featured: { type: 'boolean' },
            problem: { type: 'string' },
            solution: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
            architecture: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  layer: { type: 'string' },
                  tech: { type: 'array', items: { type: 'string' } },
                },
              },
            },
            metrics: {
              type: 'array',
              items: {
                type: 'object',
                properties: { label: { type: 'string' }, value: { type: 'string' } },
              },
            },
            links: {
              type: 'object',
              additionalProperties: { type: 'string', format: 'uri' },
            },
            images: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  src: { type: 'string', description: `Path relative to ${trim(siteUrl)}.` },
                  alt: { type: 'string' },
                },
              },
            },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        ProjectList: {
          type: 'object',
          required: ['items', 'nextCursor'],
          properties: {
            items: { type: 'array', items: { $ref: '#/components/schemas/Project' } },
            nextCursor: { type: ['string', 'null'] },
          },
        },
      },
      responses: {
        Error: {
          description: 'Validation error or unknown project.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: {
                    type: 'object',
                    properties: {
                      code: { type: 'string' },
                      message: { type: 'string' },
                      requestId: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}
