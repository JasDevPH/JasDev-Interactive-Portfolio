# Black Fox Inspection

**Marketing website for a Canadian lift-equipment inspection company.** It presents their
inspection services per equipment type, the standards they inspect to, their work and team, and
a three-step "book an inspection" flow.

|                |                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| Live (staging) | https://black-fox-inspection-staging.vercel.app                                                       |
| Type           | Client work, 2026                                                                                     |
| Role           | Front-end developer                                                                                   |
| Source         | `C:\Users\JAY\Downloads\blackfox-assest\web` (35 commits); design files and image assets alongside it |

## The problem

An inspection company competing for contracts with construction and oilfield operators needs a
site that looks as credible as its certifications. Site managers want to see quickly which
equipment is covered, which codes the inspections follow, and how to book one.

## What it does

- **Home:** hero ("We certify lift equipment"), four value props (we come to you, CGSB-certified
  inspectors, next-day service, digital asset management), the equipment carousel, the codes
  section, a promotion banner and contact section.
- **Equipment carousel:** mobile cranes, scissor lifts, elevated platforms, telehandlers, fork
  lifts, truck-mounted aerial units, overhead cranes, lifting equipment and new construction.
- **Standards:** CSA B167, CSA B354.2, CSA B354.4, CSA Z150, CSA W59, CSA/ASME, ASME B30,
  ASME B30.20 and ANSI B56.
- **Services, About, Gallery and Contact pages**, each built from the client's designs.
- **Booking modal:** three steps (contact info, equipment, schedule), opened from any page
  through a shared React context.
- **Promo pop-up:** offers new customers 10% off, shown once per session.

## Tech stack

| Layer          | Technology                                    | Why                                                        |
| -------------- | --------------------------------------------- | ---------------------------------------------------------- |
| Framework      | Next.js 16 (App Router), React 19, TypeScript | Static-first pages, fast on Vercel                         |
| Styling        | Tailwind CSS 4                                | Matches the design files precisely                         |
| Icons          | Lucide                                        | Consistent line icons                                      |
| Images         | Optimized WebP assets                         | Heavy equipment photography without slow pages             |
| Data (planned) | Prisma                                        | Lead capture and booking requests (schema stub only today) |
| Hosting        | Vercel, Speed Insights                        | Previews per change, real-user performance data            |

## How it is built

- Pages live in `src/app/{about,contact,gallery,services}` with the home page at `src/app/page.tsx`.
- Each page is composed from section components (`Hero`, `EquipmentCarousel`, `CodesSection`,
  `FieldSection`, `PromotionBanner`, `ContactSection`, `Footer`, and per-page sections under
  `components/about`, `components/services`, `components/gallery`, `components/contact`).
- `BookingModalContext` lets any "Book an inspection" button, in the navbar, hero or footer,
  open the same modal.

## Notes and limitations

- This is the **staging** deployment.
- The booking modal and promo pop-up are front-end only in this release: nothing is saved yet,
  and the discount code is a fixed value. The plan (`PROMO_POPUP_TODO.md`) is a Prisma-backed
  API route with server-side validation, de-duplicated leads, unique discount codes and
  redemption tracking.

## Screenshots

Captured from the live staging site with Playwright (`apps/web/scripts/capture-projects.mjs`).

| Desktop                                                                              | Phone                                                                                                  |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| ![Home](../../../apps/web/public/projects/black-fox-inspection/home.jpg)             | ![Home on a phone](../../../apps/web/public/projects/black-fox-inspection/home-mobile.jpg)             |
| ![Services](../../../apps/web/public/projects/black-fox-inspection/services.jpg)     | ![Services on a phone](../../../apps/web/public/projects/black-fox-inspection/services-mobile.jpg)     |
| ![Booking modal](../../../apps/web/public/projects/black-fox-inspection/booking.jpg) | ![Booking modal on a phone](../../../apps/web/public/projects/black-fox-inspection/booking-mobile.jpg) |
| ![About](../../../apps/web/public/projects/black-fox-inspection/about.jpg)           | ![About on a phone](../../../apps/web/public/projects/black-fox-inspection/about-mobile.jpg)           |
| ![Gallery](../../../apps/web/public/projects/black-fox-inspection/gallery.jpg)       | ![Gallery on a phone](../../../apps/web/public/projects/black-fox-inspection/gallery-mobile.jpg)       |
| ![Contact](../../../apps/web/public/projects/black-fox-inspection/contact.jpg)       | ![Contact on a phone](../../../apps/web/public/projects/black-fox-inspection/contact-mobile.jpg)       |

Full-page captures: [home](home-full.jpg), [services](services-full.jpg), [about](about-full.jpg),
[gallery](gallery-full.jpg), [contact](contact-full.jpg), [booking](booking-full.jpg).
