'use server';

import { ContactRequest } from '@jasdev/contracts';
import { headers } from 'next/headers';

type Field = 'topic' | 'name' | 'email' | 'message';
const FIELDS: readonly Field[] = ['topic', 'name', 'email', 'message'];

export type ContactState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  fieldErrors?: Partial<Record<Field, string>>;
  values?: { topic: string; name: string; email: string; message: string };
};

/** First public hop of X-Forwarded-For (set by Vercel / the local Next server). */
async function visitorIp(): Promise<string | undefined> {
  const h = await headers();
  const first = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || undefined;
  return first?.replace(/^::ffff:/, '');
}

/**
 * Server Action: validates with the shared zod schema, then forwards to the gateway, which
 * rate-limits per visitor and stores the message. The visitor IP is forwarded with the
 * server-only WEB_SERVICE_KEY so the gateway can trust it.
 */
export async function submitContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  const raw = {
    topic: String(form.get('topic') ?? ''),
    name: String(form.get('name') ?? ''),
    email: String(form.get('email') ?? ''),
    message: String(form.get('message') ?? ''),
    website: String(form.get('website') ?? ''),
  };
  const values = { topic: raw.topic, name: raw.name, email: raw.email, message: raw.message };

  const parsed = ContactRequest.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: ContactState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const key = FIELDS.find((f) => f === issue.path[0]);
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { status: 'error', message: 'Please fix the highlighted fields.', fieldErrors, values };
  }

  const gateway = (process.env.WEB_GATEWAY_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
  const headersOut: Record<string, string> = { 'Content-Type': 'application/json' };
  const key = process.env.WEB_SERVICE_KEY;
  const ip = await visitorIp();
  if (key && ip) {
    headersOut['X-Web-Key'] = key;
    headersOut['X-Client-Ip'] = ip;
  }
  // Turnstile token from the widget's hidden field; the gateway redeems it.
  const human = String(form.get('cf-turnstile-response') ?? '').slice(0, 2048);
  if (human) headersOut['X-Turnstile-Token'] = human;

  try {
    const res = await fetch(`${gateway}/contact`, {
      method: 'POST',
      headers: headersOut,
      body: JSON.stringify(parsed.data),
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status === 202) {
      return {
        status: 'success',
        message:
          "Thanks! Your message is on its way. A confirmation is coming to your inbox, and I'll reply soon.",
      };
    }
    if (res.status === 429) {
      return {
        status: 'error',
        message: 'Too many messages from your network. Please try again later.',
        values,
      };
    }
    if (res.status === 403) {
      return {
        status: 'error',
        message: "We couldn't verify you're human. Please wait a moment and send again.",
        values,
      };
    }
    if (res.status === 400) {
      return {
        status: 'error',
        message: 'Some details look invalid. Please check and try again.',
        values,
      };
    }
    return {
      status: 'error',
      message: 'Something went wrong on our side. Please try again later.',
      values,
    };
  } catch {
    return {
      status: 'error',
      message: 'The contact service is unreachable. Please try again later.',
      values,
    };
  }
}
