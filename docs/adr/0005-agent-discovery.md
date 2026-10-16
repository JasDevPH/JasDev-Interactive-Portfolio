# ADR 0005: llms.txt and an ARD manifest for AI assistants and agents

- **Status:** Accepted
- **Date:** 2026-10-16

## Context

More visitors now reach a portfolio through AI assistants (ChatGPT, Claude, Perplexity) and
agents rather than a search results page. Lighthouse 13.5 added two unscored "Agentic Browsing"
audits for this:

- **llms.txt** (llmstxt.org): a Markdown summary of the site for language models.
- **Agentic Resource Discovery (ARD)**: a JSON manifest listing resources an agent can use.
  The spec is a draft. It moved the manifest from `/.well-known/ai-catalog.json` to
  `/.well-known/ard.json`, and Lighthouse checks both locations.

The site has one resource an agent can genuinely use: the catalog's read-only JSON API, which
serves the same project data as the Work pages.

## Decision

- **`/llms.txt`** is a route handler that builds Markdown from the same data as the pages: the
  catalog projects (featured ones first), plus experience, education, awards, skills, the delivery
  process, the Lab demos and contact links. It revalidates hourly, so new projects show up without
  anyone editing the file. It publishes only the email address and city, never a phone number or
  street address.
- **`/.well-known/ard.json`** lists one entry: the projects API
  (`urn:air:jayarnonsinahunon.site:api:projects`), typed `application/vnd.oai.openapi+json` and
  pointing at **`/openapi/projects.json`**. That OpenAPI 3.1 file describes only the three public
  GET endpoints and marks them `security: []` (no auth). `llms.txt` is linked as the host's
  `documentationUrl` rather than listed as an entry, because `text/markdown` is not an ARD
  discovery type and would add a warning.
- **`/.well-known/ai-catalog.json`** serves the same manifest at the legacy location.
- Both manifests and the OpenAPI file send `Access-Control-Allow-Origin: *` (validators fetch
  cross-origin) and are cached for a day.
- **Verification:** the manifest is checked with Lighthouse's own ARD conformance tester (no
  errors or warnings) and the OpenAPI file with Redocly. Unit tests enforce the URN pattern, the
  rule that an entry has exactly one of `url`/`data`, 2–5 representative queries, and that the
  advertised capabilities match the OpenAPI operation ids.

## Alternatives considered

- **Skip ARD until the spec settles.** This was the first recommendation. It was reversed at the
  owner's request, and the result is low-risk: one honest entry for a real API.
- **List llms.txt as an ARD entry.** Rejected because of the media-type warning.
- **Expose FastAPI's generated `/openapi.json` in production.** Rejected: it would also describe
  admin endpoints, and production keeps the docs off. A hand-written file limited to the public
  reads is smaller and safer.
- **An `Agentmap:` line in robots.txt.** Not added: Lighthouse's robots.txt audit currently
  reports it as an unknown directive.

## Consequences

- When the catalog API changes, `lib/ard.ts` must change with it. A unit test ties the
  advertised capabilities to the operation ids, but not to the real FastAPI routes.
- If ARD changes its schema, `lib/ard.ts` and its tests need an update; the Lighthouse audit will
  show it.
