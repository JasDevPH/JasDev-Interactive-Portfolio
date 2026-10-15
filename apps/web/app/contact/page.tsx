import { FolderGit2, Mail, MapPin, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';

import { ContactForm } from '@/components/contact-form';
import { Container } from '@/components/section';
import { profile } from '@/lib/profile';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Get in touch about full-stack roles, freelance work or collaboration.',
  alternates: { canonical: '/contact' },
};

export default function ContactPage() {
  return (
    <Container className="grid gap-12 py-14 sm:py-20 lg:grid-cols-[1fr_1.4fr]">
      <header>
        <p className="text-sm font-medium text-primary">Contact</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Let&apos;s talk</h1>
        <p className="mt-4 text-muted-foreground">
          Open to full-stack roles, freelance projects and collaborations. Email me directly or use
          the form; I usually reply within a couple of days.
        </p>
        <ul className="mt-8 flex flex-col gap-3 text-sm" aria-label="Contact details">
          <li className="flex items-center gap-3">
            <Mail aria-hidden className="size-4 shrink-0 text-primary" />
            <a
              className="font-medium underline-offset-4 hover:text-primary hover:underline"
              href={`mailto:${profile.email}`}
            >
              {profile.email}
            </a>
          </li>
          <li className="flex items-center gap-3">
            <MapPin aria-hidden className="size-4 shrink-0 text-primary" />
            {profile.location}
          </li>
          <li className="flex items-center gap-3">
            <FolderGit2 aria-hidden className="size-4 shrink-0 text-primary" />
            <a
              className="underline-offset-4 hover:text-primary hover:underline"
              href={site.links.github}
              target="_blank"
              rel="noopener noreferrer"
            >
              github.com/JasDevPH
            </a>
          </li>
        </ul>
        <ul className="mt-8 flex flex-col gap-4 text-sm text-muted-foreground">
          <li className="flex gap-3">
            <Mail aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
            Messages sent with the form are stored securely and only read by me.
          </li>
          <li className="flex gap-3">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
            Protected by validation, a honeypot and per-visitor rate limiting in the API gateway.
          </li>
        </ul>
      </header>
      <ContactForm />
    </Container>
  );
}
