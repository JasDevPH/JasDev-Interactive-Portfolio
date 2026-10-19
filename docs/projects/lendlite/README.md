# LendLite

**A mini digital lending platform built to fintech standards.** Customers apply for a personal
loan, upload documents and track their application; an admin reviews it, approves or declines it,
and approval generates the repayment schedule. Behind a friendly UI sit integer-cent money, an
audited status machine, atomic approvals, idempotent submits, private document storage, tests
against a real database and CI-gated deployment.

|        |                                                                                                                                                     |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live   | https://web-production-a5b6c.up.railway.app                                                                                                         |
| Source | https://github.com/JasDevPH/lendlite (public) · local copy `C:\Users\JAY\Downloads\LendLite`                                                        |
| Type   | Full-stack web app, 2026                                                                                                                            |
| Role   | Full-stack developer                                                                                                                                |
| Demo   | Customer `customer@lendlite.dev` / `Customer1234` · Admin `admin@lendlite.dev` / `Admin1234` (published in the project README; demo data is shared) |

## The problem

Lending software fails in the details: floating-point money that drifts by a cent, two reviewers
approving the same loan at once, a flaky mobile connection that submits an application twice, or
identity documents left on a public URL. A demo-grade CRUD app ignores all of these.

## What it does

- **Visitors:** a landing page with a live repayment calculator (amount, term and example rate
  sliders showing the monthly payment, total interest and total repayable).
- **Customers:** register and sign in, then apply through a four-step wizard (state kept in the
  URL, draft saved from step 1). Upload the ID and payslip (and optionally a bank statement) by
  drag and drop, submit, and follow a progress timeline. Approved loans show the rate, monthly
  payment and the full repayment schedule, exportable as CSV.
- **Admins:** a review queue with pipeline stats (a colour-blind-safe status bar) and filters by
  status and amount in the URL. Each application shows an affordability snapshot (income,
  expenses and the repayment range across 5–25%), the applicant's details and documents.
  Approve with a rate (with a live repayment preview) or decline with a reason; every change
  appears in an audit timeline.
- **Every data page** has loading, empty and error states.

## Tech stack

| Layer      | Technology                                                              | Why                                                                  |
| ---------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Language   | TypeScript (strict) in both apps                                        | One language and type system end to end                              |
| Frontend   | Next.js 16 (App Router), React 19, Tailwind CSS 4                       | Fast pages, URL-driven state, a standalone build for Docker          |
| API        | Node.js 20, Express 4, layered routes → controllers → services          | Business rules in one place, thin HTTP layer                         |
| Data       | PostgreSQL, Prisma ORM, one raw SQL query via `$queryRaw`               | Transactions and typed queries; a parameterized `GROUP BY` for stats |
| Validation | Zod on every body, query and params; env validated at boot              | Bad input and bad config fail fast with clear errors                 |
| Auth       | JWT (HS256, 1 h), bcrypt (cost 12), role checks                         | Customer and admin areas kept apart                                  |
| Files      | Multer → Cloudinary (private) in production, local disk in dev          | Pluggable storage behind one interface                               |
| Security   | helmet, CORS allow-list, express-rate-limit (login 5/min per IP)        | Standard hardening, per real client IP behind Railway's proxy        |
| Logging    | pino (JSON in production)                                               | Structured logs                                                      |
| Tests      | Jest + Supertest against a real Postgres (89 tests)                     | Unit and integration tests on the real database engine               |
| Delivery   | Docker (multi-stage, non-root), Docker Compose, GitHub Actions, Railway | One-command local setup; deploys only after CI passes                |

## How it is built

```
Browser --> web (Next.js standalone, Railway)
   \------> api (Express + Prisma, Railway) --> PostgreSQL (private network only)
                                            \-> Cloudinary (private documents, signed links)
GitHub Actions: API, web and Compose jobs green --> Railway deploys
```

- **Money as integer cents, rates as basis points:** 12.50% is stored as `1250`, so no amount is
  ever off by a floating-point fraction.
- **Status machine with an audit trail:** `DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED | REJECTED`.
  Submitting needs an ID and a payslip, approval needs a rate of 5–25%, and declining needs a
  reason of at least 10 characters. Invalid moves return `409 INVALID_STATUS_TRANSITION`, and
  every transition writes an audit row.
- **Atomic approvals:** the status change, every repayment row and the audit entry commit in one
  transaction. A conditional update means two admins deciding at the same time cannot both win.
- **Idempotent submit:** an `Idempotency-Key` header makes a retried submit return the original
  result; reusing a key on a different application returns `409`.
- **Amortization as a pure function:** the last instalment absorbs rounding, so the final balance
  is exactly `$0.00`, and the engine is unit-tested in isolation.
- **Private documents:** files are `authenticated` on Cloudinary (plain URLs return 401). The API
  checks ownership, fetches with a 60-second signed link and streams the bytes. Uploads are
  checked by MIME type, extension and magic bytes, and stored under random names.
- **No ID probing:** another user's application returns `404`, not `403`, so IDs reveal nothing.

### Delivery

| Check              | What runs                                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| API job            | Typecheck, 89 tests against a Postgres service container, build, `npm audit` (production)                                         |
| Web job            | Lint, typecheck, `next build`, `npm audit`                                                                                        |
| Compose smoke test | `docker compose up --build` on a clean runner: seed ran, demo logins work, an upload survives an API restart, the web app renders |
| Deploy             | Railway waits for CI; a new version takes traffic only after its health check passes, and migrations run at container start       |

### Trade-offs the project states openly

- The JWT is kept in memory plus `localStorage`, which is simple for a demo but readable by an
  injected script. The README names the production fix: an `httpOnly`, `Secure`, `SameSite`
  cookie with CSRF protection (the approach used in [Leave Tracker](../leave-tracker/README.md)).
- Next steps listed: refresh tokens, ESLint on the API, Playwright in CI, email notifications via
  a job queue, and one Postgres major version everywhere.

## Screenshots

Captured from the **live site** with `apps/web/scripts/capture-projects.mjs`. The signed-in
screens use the demo accounts the project publishes for visitors, **read-only**: pages were only
viewed, nothing was submitted, approved or declined. The application shown is the shared demo
data (fictional applicant "Casey Customer").

| Desktop                                                                                          | Phone                                                                                            |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| ![Landing page with calculator](../../../apps/web/public/projects/lendlite/landing.jpg)          | ![Landing page on a phone](../../../apps/web/public/projects/lendlite/landing-mobile.jpg)        |
| ![Approved loan and repayment schedule](../../../apps/web/public/projects/lendlite/schedule.jpg) | ![Repayment schedule on a phone](../../../apps/web/public/projects/lendlite/schedule-mobile.jpg) |
| ![Admin application review](../../../apps/web/public/projects/lendlite/admin-review.jpg)         | ![Admin review on a phone](../../../apps/web/public/projects/lendlite/admin-review-mobile.jpg)   |
| ![Admin review queue](../../../apps/web/public/projects/lendlite/admin-queue.jpg)                | ![Review queue on a phone](../../../apps/web/public/projects/lendlite/admin-queue-mobile.jpg)    |
| ![Customer dashboard](../../../apps/web/public/projects/lendlite/dashboard.jpg)                  | ![Dashboard on a phone](../../../apps/web/public/projects/lendlite/dashboard-mobile.jpg)         |
| ![Loan application wizard](../../../apps/web/public/projects/lendlite/apply.jpg)                 | ![Application wizard on a phone](../../../apps/web/public/projects/lendlite/apply-mobile.jpg)    |
| ![Sign-in](../../../apps/web/public/projects/lendlite/login.jpg)                                 | ![Sign-in on a phone](../../../apps/web/public/projects/lendlite/login-mobile.jpg)               |

Full-page captures: [landing](landing-full.jpg), [repayment schedule](schedule-full.jpg),
[admin review](admin-review-full.jpg), [review queue](admin-queue-full.jpg),
[dashboard](dashboard-full.jpg), [application wizard](apply-full.jpg), [sign-in](login-full.jpg).
