# Leave Tracker

**A mini HRIS built for correctness.** Employees file leave requests; managers approve or reject
them. Behind a simple UI sit idempotent writes, row-level locking, an audit trail, a
backend-for-frontend that keeps the token out of the browser, concurrency tests and CI.

|        |                                                                   |
| ------ | ----------------------------------------------------------------- |
| Live   | https://web-production-6729c.up.railway.app                       |
| Type   | Full-stack web app, 2026                                          |
| Role   | Full-stack developer                                              |
| Source | `C:\Users\JAY\leave-tracker` (Go `backend/`, Next.js `frontend/`) |

## The problem

Leave tracking looks simple until two managers click approve at the same moment, a flaky network
retries a request, or a balance is deducted twice. Most small HR tools ignore these races and
hand the session token to browser JavaScript.

## What it does

- **Employees:** see their balance (a ring showing days left, pending and available), file a
  request (weekends are skipped, the balance updates live), filter their history and cancel
  pending requests.
- **Managers:** a first-in, first-out approval queue that shows each request's effect on the
  employee's balance; approve, or reject with a required note. The queue refreshes every 30
  seconds.
- **Accounts:** sign-up as employee, or as manager with a sign-up code; JWT sessions that are
  revoked server-side on logout.
- **Audit trail:** every state change (created, cancelled, approved, rejected) is recorded.

## Tech stack

| Layer           | Technology                                                             | Why                                                           |
| --------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| API             | Go, chi router                                                         | Small, fast, explicit HTTP handling                           |
| Database access | pgx, PostgreSQL 16                                                     | Real transactions, row locks and keyset pagination            |
| Migrations      | golang-migrate (4 migrations)                                          | Versioned schema; run before each deploy                      |
| Auth            | JWT (golang-jwt), bcrypt, revocable sessions table                     | Short-lived tokens that logout can actually end               |
| Frontend        | Next.js 16, React 19, TypeScript (strict)                              | App Router with a server layer for the BFF                    |
| UI              | Tailwind CSS 4, shadcn/ui (Radix), Sonner, Lucide                      | Accessible components and toasts                              |
| Data and forms  | TanStack Query, React Hook Form, Zod                                   | Cached server state, validated forms                          |
| Tests           | Go unit and integration tests (race detector), Vitest, Playwright      | Prove behaviour, including under concurrency                  |
| CI              | GitHub Actions: go vet, govulncheck, tests, npm audit, lint, typecheck | Every push checked                                            |
| Hosting         | Docker, Railway (private networking, pre-deploy migrations)            | API not exposed publicly; schema migrated before each release |

## How it is built

```
Browser (no token, ever) --> Next.js server (:3000) --> Go API (private network)
  /login            -> route handler -> POST /api/v1/auth/login -> sets httpOnly lt_session cookie
  TanStack Query    -> /api/backend/... (allow-listed proxy, Origin check) -> Bearer token -> Go
  Server components -> lib/server/api.ts reads the cookie -> Go
```

- **Backend-for-frontend:** the JWT lives in an httpOnly cookie that only the Next.js server
  reads, so an XSS bug cannot steal it. The browser only talks to its own origin, so the Go API
  needs no CORS. The proxy only forwards known endpoints, GET/POST, with numeric ids.
- **Idempotency:** creating a request requires an `Idempotency-Key`; replays return the same
  request.
- **Locking:** create, cancel, approve and reject lock the rows they change with
  `FOR NO KEY UPDATE` in a consistent order, which prevents double deductions and deadlocks.
- **Pagination:** keyset (cursor) pagination backed by a dedicated index.

### Proven by the concurrency tests

| Scenario                                                  | Result                                                    |
| --------------------------------------------------------- | --------------------------------------------------------- |
| 10 creates with the same Idempotency-Key                  | exactly 1 row and 1 event; all 10 callers get the same id |
| 4 five-day requests against a 15-day balance              | exactly 3 succeed; never more than 15 days reserved       |
| 5 approvals of one request                                | exactly 1 succeeds; balance deducted once                 |
| 30 rounds of create and approve in parallel               | 0 deadlocks                                               |
| 20 rounds of two managers approving each other's requests | 0 deadlocks                                               |

## Screenshots

Sign-in and sign-up are from the live site. The signed-in screens were captured from the app
**running locally on fictional demo data** (a separate local database with made-up employees and
requests), so the live system was not touched.

| Desktop                                                                                      | Phone                                                                                                         |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![Employee dashboard](../../../apps/web/public/projects/leave-tracker/dashboard.jpg)         | ![Dashboard on a phone](../../../apps/web/public/projects/leave-tracker/dashboard-mobile.jpg)                 |
| ![Manager approval queue](../../../apps/web/public/projects/leave-tracker/manager-queue.jpg) | ![Approval queue on a phone](../../../apps/web/public/projects/leave-tracker/manager-queue-mobile.jpg)        |
| ![Manager dashboard](../../../apps/web/public/projects/leave-tracker/manager-dashboard.jpg)  | ![Manager dashboard on a phone](../../../apps/web/public/projects/leave-tracker/manager-dashboard-mobile.jpg) |
| ![Sign-in (live)](../../../apps/web/public/projects/leave-tracker/login.jpg)                 | ![Sign-in on a phone (live)](../../../apps/web/public/projects/leave-tracker/login-mobile.jpg)                |
| ![Create account (live)](../../../apps/web/public/projects/leave-tracker/register.jpg)       | ![Create account on a phone (live)](../../../apps/web/public/projects/leave-tracker/register-mobile.jpg)      |

Full-page captures: [dashboard](dashboard-full.jpg), [approval queue](manager-queue-full.jpg),
[manager dashboard](manager-dashboard-full.jpg),
[sign-in](login-full.jpg), [create account](register-full.jpg).
