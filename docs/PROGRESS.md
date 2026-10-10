# Progress Log

Checkpoint log maintained by Claude Code. Newest checkpoint at the bottom.
Format follows section 3 of `docs/BUILD_PLAN.md`.

| Phase | Name                          | Status                                  | Branch             |
| ----- | ----------------------------- | --------------------------------------- | ------------------ |
| 0     | Repo scaffold & conventions   | ✅ Checkpoint posted, awaiting approval | `phase-0-scaffold` |
| 1     | Local infrastructure (Docker) | ⏳ Not started                          | —                  |

---

## ✅ CHECKPOINT 0 — Repo scaffold & conventions

Branch: phase-0-scaffold Commit: see `git log` (first commit on the branch)

### Built

- pnpm workspace: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `pnpm-lock.yaml`
- Conventions: `.gitignore`, `.gitattributes`, `.editorconfig`, `.nvmrc` (24)
- Lint/format/TS: `eslint.config.mjs`, `prettier.config.mjs`, `.prettierignore`, `tsconfig.base.json`, `tsconfig.json`
- `Makefile` (up, down, logs, test, lint, typecheck, fmt, help)
- `.env.example` (all vars stubbed with placeholders)
- Docs: `docs/PROGRESS.md`, `docs/adr/0001-monorepo.md`

### Tests run

- `pnpm install --frozen-lockfile` → OK
- `pnpm lint` → exit 0 (2 files, 0 errors)
- `pnpm typecheck` → exit 0 (2 files checked)
- `pnpm fmt:check` → exit 0
- `make lint typecheck test up` → exit 0

### Issues / decisions / deviations

- Default branch is `master` (the plan says `main`). Kept `master` at the user's request.
- Node upgraded from 20.16 to 24.20.0 LTS via winget, and GNU Make installed via winget (ezwinports.make).
- TypeScript is pinned to 6.0.3, not the latest 7.0.2, because typescript-eslint 8.71.1 needs `typescript <6.1.0`.
- Added `.gitattributes` (LF line endings) so Windows checkouts match `.editorconfig`/Prettier.
