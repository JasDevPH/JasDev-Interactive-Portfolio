# ADR 0001 — Monorepo with pnpm workspaces + polyglot services

- **Status:** Accepted
- **Date:** 2026-10-10

## Context

The portfolio is made of two TypeScript frontends (Next.js, Vite), one TypeScript service
(Express gateway), a Python service (FastAPI catalog), a Go service (engine), and a shared
contracts package. These parts change together: a contract change touches the gateway, the
services, and both frontends. That is easiest to review and test atomically in one repo.

## Decision

- One Git repository laid out as `apps/`, `services/`, `packages/`, `infra/`, `docs/`.
- **pnpm workspaces** for the JS/TS packages. One lockfile, strict dependency isolation,
  and `workspace:` links for `packages/contracts`.
- **uv** (Python) and **Go modules** each manage their own service; neither is part of the
  pnpm graph. Root scripts use `pnpm -r --if-present` and the Makefile for cross-language entry points
  (`make up`, `make test`, `make lint`, ...).
- Shared tooling at the root: ESLint flat config, Prettier, `tsconfig.base.json` (strict).
  Each workspace extends these instead of redefining them.
- Versions are pinned (`save-exact`, committed lockfiles); Node is pinned to 24 LTS
  (`.nvmrc`, `engines`, `engine-strict`).

## Alternatives considered

- **Polyrepo:** cross-cutting contract changes would mean several PRs kept in sync. Too much
  overhead for one developer.
- **Nx / Turborepo:** task caching and graph-aware runs are useful at scale, but they add
  config and concepts that this repo doesn't need yet. We can add Turborepo later without
  changing the layout.
- **npm / yarn workspaces:** pnpm is faster, uses less disk, and blocks phantom dependencies.

## Consequences

- One `make` / `pnpm` command runs checks across every language.
- Contributors need Node 24, pnpm 10, Docker, and later uv and Go installed locally.
- CI has to set up all three toolchains (Phase 11).
