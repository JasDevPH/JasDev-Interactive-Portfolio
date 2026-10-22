import { ArrowUpRight, Download, Mail } from 'lucide-react';
import Link from 'next/link';

import { StatusDot } from '@/components/status-dot';
import { profile } from '@/lib/profile';
import { nav, site } from '@/lib/site';

const external = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** Name + positioning, links, contact, socials, résumé, and the live status dot. */
export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-lg font-bold tracking-tight">
            {profile.fullName}
            <span className="text-brand">.</span>
          </p>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground text-pretty">{site.headline}</p>
          <StatusDot className="mt-6 text-muted-foreground" />
        </div>

        <nav aria-label="Footer">
          <p className="font-mono text-xs text-muted-foreground">SITE</p>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {[...nav, { href: '/contact', label: 'Contact' }].map((item) => (
              <li key={item.href}>
                <Link className="hover:text-brand" href={item.href}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="font-mono text-xs text-muted-foreground">ELSEWHERE</p>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            <li>
              <a
                className="inline-flex items-center gap-1.5 hover:text-brand"
                href={site.links.email}
              >
                <Mail aria-hidden className="size-3.5" /> {profile.email}
              </a>
            </li>
            <li>
              <a
                className="inline-flex items-center gap-1 hover:text-brand"
                href={site.links.github}
                {...external}
              >
                GitHub <ArrowUpRight aria-hidden className="size-3.5" />
              </a>
            </li>
            <li>
              <a
                className="inline-flex items-center gap-1 hover:text-brand"
                href={site.links.linkedin}
                {...external}
              >
                LinkedIn <ArrowUpRight aria-hidden className="size-3.5" />
              </a>
            </li>
            <li>
              <a
                className="inline-flex items-center gap-1 hover:text-brand"
                href={site.links.onlinejobs}
                {...external}
              >
                OnlineJobs.ph <ArrowUpRight aria-hidden className="size-3.5" />
              </a>
            </li>
            <li>
              <a
                className="inline-flex items-center gap-1.5 hover:text-brand"
                href={site.links.resume}
                download="Resume_Jay_Arnon_Sinahunon.pdf"
              >
                <Download aria-hidden className="size-3.5" /> Résumé (PDF)
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6">
          © {new Date().getFullYear()} {profile.fullName}. Built with Next.js, Express, FastAPI and
          Go.
        </p>
      </div>
    </footer>
  );
}
