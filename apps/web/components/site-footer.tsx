import Link from 'next/link';

import { site } from '@/lib/site';

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          © {new Date().getFullYear()} {site.author} ({site.name}). Built with Next.js, Express,
          FastAPI and Go.
        </p>
        <ul className="flex gap-4">
          <li>
            <a
              className="hover:text-foreground"
              href={site.links.github}
              rel="noopener noreferrer"
              target="_blank"
            >
              GitHub
            </a>
          </li>
          <li>
            <Link className="hover:text-foreground" href="/contact">
              Contact
            </Link>
          </li>
          <li>
            <Link className="hover:text-foreground" href="/lab">
              Lab
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
