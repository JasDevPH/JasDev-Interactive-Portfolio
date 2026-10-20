# Projects

Write-ups of the real projects shown on the portfolio's `/projects` page. Each one covers what
the project is, the problem it solves, its features, the full tech stack and why each piece is
there, how it is built, its limitations, and screenshots.

| Project                                                                  | What it is                                               | Stack highlights                                                          | Live                                            |
| ------------------------------------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------- |
| [LendLite](lendlite/README.md)                                           | Mini digital lending platform built to fintech standards | Next.js 16, Express, PostgreSQL, Prisma, Cloudinary, Jest, GitHub Actions | https://web-production-a5b6c.up.railway.app     |
| [CortexPath](cortex-path/README.md)                                      | AI codebase-intelligence platform (web + mobile)         | Next.js 16, Groq, Transformers.js, pgvector, React Flow, Expo             | https://cortex-path.up.railway.app              |
| [JEG Ventures Payroll & Attendance](payroll-attendance-system/README.md) | Payroll and attendance for a multi-brand kiosk business  | Next.js 15, PostgreSQL, Prisma, Redux Toolkit, jsPDF, ExcelJS             | https://jeg-ventures-corporation.vercel.app     |
| [JEG Employee & Kiosk Apps](jeg-mobile-apps/README.md)                   | Mobile attendance badge and branch kiosk scanner for JEG | React Native, Expo SDK 54, expo-camera, expo-crypto, expo-secure-store    | Internal apps (no public demo)                  |
| [Leave Tracker](leave-tracker/README.md)                                 | Mini HRIS built for correctness                          | Go, chi, pgx, PostgreSQL, Next.js 16 BFF, Playwright, GitHub Actions      | https://web-production-6729c.up.railway.app     |
| [Black Fox Inspection](black-fox-inspection/README.md)                   | Marketing site for a lift-equipment inspection company   | Next.js 16, React 19, Tailwind CSS 4, Vercel                              | https://black-fox-inspection-staging.vercel.app |

## Where the content lives

- **Catalog entries** (what the website renders): `services/catalog/seed/projects.json`, generated
  by `services/catalog/seed/new-projects.mjs` and loaded with `make seed` (local) or
  `scripts/prod.sh seed` (production). Both upsert by slug.
- **Screenshots shown on the site:** `apps/web/public/projects/<slug>/` (1440x900 desktop and
  390x844 phone captures).
- **Full-page captures:** next to each write-up in this folder.

## Refreshing the screenshots

Public pages come straight from the live sites:

```bash
cd apps/web
node scripts/capture-projects.mjs              # all projects
node scripts/capture-projects.mjs leave-tracker   # one project
```

The script also regenerates `apps/web/lib/phone-shots.ts`, the list of screenshots that have a phone
capture; the screenshot viewer shows those on phones (run `node scripts/phone-shots.mjs` after
adding screenshots by hand).

No accounts are created on the live apps. The JEG mobile apps have no public demo, so their screens come from web builds of copies of the
apps running on fictional data with every API call answered locally (see their write-up). The signed-in screens of JEG Payroll and Leave
Tracker were captured once from local runs on fictional demo data, as described in their
write-ups. LendLite publishes demo accounts, so its signed-in screens are captured from the live
site with those accounts, read-only (pages are viewed, nothing is submitted).
