# Progress Log

Checkpoint log maintained by Claude Code. Newest checkpoint at the bottom.
Format follows section 3 of `docs/BUILD_PLAN.md`.

| Phase | Name                          | Status                                  | Branch             |
| ----- | ----------------------------- | --------------------------------------- | ------------------ |
| 0     | Repo scaffold & conventions   | ✅ Approved, merged into `master`       | `phase-0-scaffold` |
| 1     | Local infrastructure (Docker) | ✅ Checkpoint posted, awaiting approval | `phase-1-infra`    |
| 2     | Shared contracts              | ⏳ Not started                          | —                  |

---

## ✅ CHECKPOINT 0 — Repo scaffold & conventions

Branch: phase-0-scaffold Commit: d5b835e (merged into master as 23d8bfe)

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

---

## ✅ CHECKPOINT 1 — Local infrastructure (Docker)

Branch: phase-1-infra Commit: see `git log` (first commit on the branch)

### Built

- `infra/docker-compose.yml`: postgres:16.15-alpine, mongo:7.0.43, redis:7.4.11-alpine (requirepass, AOF everysec). Healthchecks, named volumes, ports on 127.0.0.1, `no-new-privileges`, required env interpolation.
- `infra/postgres/init/001_roles.sql`: least-privilege `APP_DB_USER` role. Credentials come from env via psql `\getenv`.
- `scripts/check-infra.sh`: waits until healthy, pings all three datastores, checks Redis auth, and checks the app role's privileges.
- `Makefile`: new `env`, `ps`, `check-infra` targets. `up` now runs `docker compose up -d --wait`, and `test` now also runs the infra checks.

### Tests run

- `make up` → exit 0. `docker compose ps` shows postgres, mongo and redis **(healthy)** on 127.0.0.1.
- `scripts/check-infra.sh` → 10/10 PASS, exit 0. Includes pg_isready, mongo ok=1, redis PONG and NOAUTH, app role connects, and `CREATE DATABASE` is denied.
- Negative test: Redis stopped → check-infra exits 1. Redis restarted → exits 0.
- `make test`, `make lint typecheck`, `pnpm fmt:check` → exit 0.
- Each container's PID 1 runs non-root: postgres uid 70, mongodb uid 999, redis uid 999.

### Issues / decisions / deviations

- The app role gets `USAGE, CREATE` on schema `public` so Drizzle migrations can run in Phase 3. A separate migrator role could be split out later.
- `make up` creates `.env` from `.env.example` when it's missing. `.env` is git-ignored.
- Fixed during testing: Redis ran as root because an `sh -c` wrapper bypassed the entrypoint's privilege drop. It now runs `redis-server` directly.
- Fixed during testing: on Windows, make calls the script as `bash scripts/check-infra.sh`. The shebang path broke on the spaces in the repo path.
- The init SQL runs only on first boot of the `pg_data` volume. If you change the app role credentials, run `docker compose ... down -v` first.
