import { Mail, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';

import { ContactForm } from '@/components/contact-form';
import { Container } from '@/components/section';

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
          Open to full-stack roles, freelance projects and collaborations. I usually reply within a
          couple of days.
        </p>
        <ul className="mt-8 flex flex-col gap-4 text-sm text-muted-foreground">
          <li className="flex gap-3">
            <Mail aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
            Messages are stored securely and only read by me.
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
