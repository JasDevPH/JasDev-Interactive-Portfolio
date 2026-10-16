# Portfolio redesign brief

Decisions from the grill-me interview (2026-10-16). Each line is settled unless marked open.

## Foundations

| #   | Decision         | Answer                                                                                            |
| --- | ---------------- | ------------------------------------------------------------------------------------------------- |
| Q1  | Primary audience | Recruiters and freelance clients, equally                                                         |
| Q2  | Scope            | Visual + structure: new look, pages and sections reorganized, existing content kept and tightened |
| Q3  | One main action  | Get in touch (contact form); résumé download is secondary                                         |
| Q4  | Constraints      | Keep Next.js 16 + Tailwind 4 and every existing URL (`/projects/[slug]`, `/lab#…`)                |

Out of scope: the dashboard app.

## Direction

| #   | Decision         | Answer                                                                                                                                                             |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q5  | Two audiences    | One story, two paths: one positioning line; the hero splits into "Hiring? See how I engineer" and "Have a project? Let's scope it"                                 |
| Q6  | Visual direction | Technical editorial: editorial layout and type, with sparing technical details (mono labels, live service status, real numbers); move away from uniform card grids |
| Q7  | Theme            | Follow the system setting; dark and light each get a full design pass                                                                                              |
| Q8  | Order of work    | Header + footer → Home → Projects and case studies → About → Contact → Lab (reskin, not rebuild); deploy each page when done                                       |
| Q9  | Motion           | Restrained: subtle entrances, hover/focus feedback, one signature moment, full reduced-motion support                                                              |

## Home page and design system

| #   | Decision         | Answer                                                                                                                                                                                                                                                                                  |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q10 | Positioning line | "I build production-grade web platforms, from requirements to deployment."                                                                                                                                                                                                              |
| Q11 | Home order       | Hero (line, two paths, portrait, live status strip of the three backends) → Selected work (3 large, results-first case studies) → Lab teaser (replaces the 7-tile skills grid) → How I work (editorial numbered list) → Experience + awards strip → Contact CTA with reply-time promise |
| Q12 | Typography       | Add a display face for headlines; Geist for body, Geist Mono for technical labels. Exact face chosen in the prototypes                                                                                                                                                                  |
| Q13 | Color            | Mostly neutral plus one signature accent, chosen in the prototypes (indigo shown as one option)                                                                                                                                                                                         |
| Q14 | Portrait         | Stays in the hero, integrated into the layout (e.g. the status strip runs past it), not a framed card; larger and more personal on About                                                                                                                                                |
| Q15 | Validation       | Three very different home prototypes on a throwaway route, switchable from a floating bar; pick or mix before the real rebuild. Settles Q12 and Q13                                                                                                                                     |

## Other pages and delivery

| #   | Decision                | Answer                                                                                                                                                                                                                                                          |
| --- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q16 | Header                  | Name (home link) · Work · Lab · About · "Get in touch" button (main action) · theme toggle. "Work" keeps the `/projects` URL; on mobile "Get in touch" is the last, most prominent menu item                                                                    |
| Q17 | Projects + case studies | Top: the three best case studies, large (matching Home); below: the full list with the stack filter. Every case study: context → problem → approach and architecture → result (with numbers) → stack → gallery                                                  |
| Q18 | About                   | Large portrait + personal intro (who, what you enjoy, Antipolo) → experience timeline → awards → education → skills as a compact grouped list → résumé download + "Get in touch"                                                                                |
| Q19 | Contact                 | Add a required "What's this about?" choice (Project inquiry / Job opportunity / Something else), shown in the owner notification subject and the dashboard Inbox; the page states what happens next (confirmation now, personal reply within 1–2 business days) |
| Q20 | Prototypes              | Throwaway git branch deployed as a Vercel preview (not production, noindex); `phase-12-deploy` and production untouched until a direction is chosen                                                                                                             |
| Q21 | Featured case studies   | Black Fox Inspection, JEG Payroll & Attendance, CortexPath; Leave Tracker stays in the full list                                                                                                                                                                |
| Q22 | Footer                  | Name + positioning line · Work, Lab, About, Contact · email · GitHub, LinkedIn · résumé · "All systems operational" dot (same live status as the hero) · "Source on GitHub" link for the site                                                                   |
| Q23 | About intro             | Drafted from the résumé and current copy                                                                                                                                                                                                                        |
| Q24 | Site source link        | The repo stays private: the footer links the GitHub profile (https://github.com/JasDevPH) instead of a "Source on GitHub" link                                                                                                                                  |
| Q25 | LinkedIn                | https://www.linkedin.com/in/jay-arnon-sinahunon-418031278/ (footer, About, Contact)                                                                                                                                                                             |
| Q26 | Personal details        | None: the About intro is a professional background only (overrides "what you enjoy" in Q18)                                                                                                                                                                     |

## Prototype outcome

- Round 1 (A Editorial, B Blueprint, C Swiss bold): rejected on overall feel, hero layout, fonts and colors.
- Round 2 went interactive / immersive: D Constellation, E Aurora, F Kinetic.
- **Chosen: F Kinetic**, which overrides Q6 (visual direction), Q12 (typography), Q13 (color) and Q9 (motion):
  - Unbounded display type, Geist body.
  - Bright blue accent `#1f7bff` (`#0b5ed7` for text on light backgrounds, white text on blue) on near-black.
  - Live ticker and a headline whose noun cycles.
  - Custom cursor.
  - Selected work as a pinned row that scrolls sideways, ending in a "View all projects" card.
  - Hover-expanding Lab rows.
  - Sticky step counter for How I work.
  - Scrolling "LET'S BUILD IT" banner.
- Source: `apps/web/app/_prototype-home/variant-f.tsx` on `prototype/home-redesign` (`79dcd67`).

## Backups (to pull UI back if needed)

| What                        | Git (GitHub)                                                                                                | Vercel (sign-in required)                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Live UI before the redesign | branch `backup/live-ui-2026-10-16`, tag `ui-backup/live-2026-10-16` (`c7c3fb8`)                             | https://jasdev-live-backup.vercel.app (production build `jasdev-79mbmqxcl`) |
| Prototype D Constellation   | branch `backup/design-constellation`, tag `ui-backup/constellation-2026-10-16` (`79dcd67`, `variant-d.tsx`) | https://jasdev-constellation-backup.vercel.app/?variant=D                   |

To restore a file from a backup: `git checkout ui-backup/live-2026-10-16 -- <path>`.

## Status

Shipped to production on 2026-10-16, in the Q8 order:

| Part                        | Commit               |
| --------------------------- | -------------------- |
| Theme, header, footer, home | `331f0a8`, `d5162eb` |
| Work page and case studies  | `1a9f731`            |
| About                       | `c1f4a46`            |
| Contact (topic end to end)  | `b95f7cd`            |
| Lab reskin                  | `3a89ebd`            |

Open follow-ups: re-measure Lighthouse after the heavier hero and motion; the `prototype/home-redesign` branch stays as the throwaway source of the prototypes.
