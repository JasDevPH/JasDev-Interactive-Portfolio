import {
  ContactTopic,
  InboxFolder,
  InboxReplyRequest,
  InboxThreadPatch,
  type InboxMessage,
  type InboxThread,
  type InboxThreadDetail,
} from '@jasdev/contracts';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { Router, type RequestHandler } from 'express';
import type { Logger } from 'pino';
import { z } from 'zod';

import type { EmailConfig } from '../config/env.ts';
import type { Db } from '../db/client.ts';
import { contactMessages } from '../db/schema.ts';
import {
  EmailProviderError,
  parseAddress,
  type ResendClient,
  type ResendThread,
  type ResendThreadEmail,
} from '../email/resend.ts';
import { replyBody } from '../email/templates.ts';
import { HttpError } from '../lib/errors.ts';

/** Rows written before topics existed (or edited by hand) read as "other". */
const asTopic = (v: string): ContactTopic => ContactTopic.catch('other').parse(v);

const ThreadId = z.string().regex(/^[A-Za-z0-9-]{1,100}$/);
const FOLDERS = ['inbox', 'sent', 'archive', 'spam', 'trash'] as const;

const iso = (s: string | null | undefined) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/** Strip quoted history so the dashboard shows what was actually written in this message. */
function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|blockquote|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Dashboard inbox: a thin, admin-only view over the contact@ Resend Inbox. Threads that only
 * hold the automatic confirmation sit in Resend's "sent" folder until the visitor answers, so
 * the dashboard's Inbox merges "inbox" and "sent".
 */
export function adminInboxRouter({
  db,
  logger,
  adminOnly,
  resend,
  email,
}: {
  db: Db;
  logger: Logger;
  adminOnly: RequestHandler[];
  resend: ResendClient | undefined;
  email: EmailConfig | undefined;
}): Router {
  const router = Router();
  router.use('/admin/inbox', ...adminOnly);

  function provider(): { resend: ResendClient; email: EmailConfig } {
    if (!resend || !email) throw new HttpError('SERVICE_UNAVAILABLE', 'Email is not configured');
    return { resend, email };
  }

  async function upstream<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (err) {
      if (err instanceof EmailProviderError) {
        if (err.status === 404) throw new HttpError('NOT_FOUND', 'No such conversation');
        logger.error({ status: err.status, err: err.message }, 'resend inbox call failed');
        throw new HttpError('SERVICE_UNAVAILABLE', 'Email provider unavailable');
      }
      throw err;
    }
  }

  function toThread(t: ResendThread, inboxAddress: string): InboxThread {
    const from = parseAddress(t.from);
    const counterpart =
      from.email && from.email !== inboxAddress
        ? from
        : (t.to.map(parseAddress).find((p) => p.email !== inboxAddress) ?? from);
    const folder = (FOLDERS as readonly string[]).includes(t.folder)
      ? (t.folder as InboxThread['folder'])
      : 'inbox';
    return {
      id: t.id,
      subject: t.subject ?? '',
      counterpart,
      messageCount: t.email_count,
      unread: !t.read,
      awaitingReply: folder === 'sent' && t.email_count <= 1,
      folder,
      lastActivityAt: iso(t.received_at),
      topic: null,
    };
  }

  function toMessage(e: ResendThreadEmail): InboxMessage {
    return {
      id: e.id,
      direction: e.direction,
      from: parseAddress(e.from),
      to: e.to,
      subject: e.subject ?? '',
      text: e.text?.trim() || (e.html ? htmlToText(e.html) : ''),
      html: e.html ?? null,
      sentAt: iso(e.received_at ?? e.created_at),
    };
  }

  router.get('/admin/inbox', async (req, res) => {
    const { resend, email } = provider();
    const folder = InboxFolder.catch('inbox').parse(req.query.folder);
    const folders = folder === 'inbox' ? ['inbox', 'sent'] : ['archive'];
    const list = await upstream(() => resend.listThreads(email.inboxId, folders));
    const threads = list.data
      .map((t) => toThread(t, email.inboxAddress))
      .sort((a, b) => (b.lastActivityAt ?? '').localeCompare(a.lastActivityAt ?? ''));
    await fromInquiries(threads);
    res.setHeader('Cache-Control', 'no-store');
    res.json(threads);
  });

  /**
   * Enrich threads from the visitor's latest contact-form message: the topic (Project inquiry,
   * Job opportunity, Something else) and, for threads we started with the bare address, the
   * name they typed.
   */
  async function fromInquiries(threads: InboxThread[]): Promise<void> {
    const emails = [...new Set(threads.map((t) => t.counterpart.email).filter(Boolean))];
    if (emails.length === 0) return;
    const rows = await db
      .select({
        email: contactMessages.email,
        name: contactMessages.name,
        topic: contactMessages.topic,
      })
      .from(contactMessages)
      .where(inArray(sql`lower(${contactMessages.email})`, emails))
      .orderBy(desc(contactMessages.createdAt));
    const latest = new Map<string, { name: string; topic: string }>();
    for (const r of rows) {
      const key = r.email.toLowerCase();
      if (!latest.has(key)) latest.set(key, r);
    }
    for (const t of threads) {
      const hit = latest.get(t.counterpart.email);
      if (!hit) continue;
      if (!t.counterpart.name) t.counterpart.name = hit.name;
      t.topic = asTopic(hit.topic);
    }
  }

  const sentAt = (e: ResendThreadEmail) => e.received_at ?? e.created_at ?? '';

  /**
   * One thread with its emails, oldest first. "Retrieve thread" only carries subject, folder
   * and read state, so the participants, count and last activity come from the emails.
   */
  async function loadThread(resend: ResendClient, email: EmailConfig, id: string) {
    const [raw, list] = await upstream(() =>
      Promise.all([
        resend.getThread(email.inboxId, id),
        resend.listThreadEmails(email.inboxId, id),
      ]),
    );
    const emails = [...list.data].sort((a, b) => sentAt(a).localeCompare(sentAt(b)));
    const first = emails[0];
    const last = emails.at(-1);
    const summary: ResendThread = {
      ...raw,
      from: first?.from ?? raw.from ?? null,
      to: first?.to ?? raw.to,
      email_count: emails.length,
      received_at: last ? sentAt(last) || null : (raw.received_at ?? null),
    };
    return { summary, emails };
  }

  router.get('/admin/inbox/:threadId', async (req, res) => {
    const { resend, email } = provider();
    const id = ThreadId.safeParse(req.params.threadId);
    if (!id.success) throw new HttpError('VALIDATION_ERROR', 'threadId: invalid');
    const { summary, emails } = await loadThread(resend, email, id.data);
    // Opening a conversation marks it read, like any mail client.
    if (!summary.read) {
      await upstream(() => resend.updateThread(email.inboxId, id.data, { read: true }));
      summary.read = true;
    }
    const thread = toThread(summary, email.inboxAddress);
    const rows = thread.counterpart.email
      ? await db
          .select()
          .from(contactMessages)
          .where(eq(sql`lower(${contactMessages.email})`, thread.counterpart.email))
          .orderBy(desc(contactMessages.createdAt))
          .limit(10)
      : [];
    if (rows[0]) {
      if (!thread.counterpart.name) thread.counterpart.name = rows[0].name;
      thread.topic = asTopic(rows[0].topic);
    }
    const body: InboxThreadDetail = {
      thread,
      messages: emails.map(toMessage),
      inquiries: rows.map((r) => ({
        id: r.id,
        topic: asTopic(r.topic),
        name: r.name,
        message: r.message,
        createdAt: r.createdAt.toISOString(),
      })),
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json(body);
  });

  router.post('/admin/inbox/:threadId/reply', async (req, res) => {
    const { resend, email } = provider();
    const id = ThreadId.safeParse(req.params.threadId);
    if (!id.success) throw new HttpError('VALIDATION_ERROR', 'threadId: invalid');
    const parsed = InboxReplyRequest.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError('VALIDATION_ERROR', `text: ${parsed.error.issues[0]?.message}`);
    }
    const { summary, emails } = await loadThread(resend, email, id.data);
    const thread = toThread(summary, email.inboxAddress);
    if (!thread.counterpart.email || thread.counterpart.email === email.inboxAddress) {
      throw new HttpError('VALIDATION_ERROR', 'This conversation has no recipient to reply to');
    }
    const latest = emails.at(-1);
    // Recipient set explicitly: replying to our own confirmation must reach the visitor.
    const sent = await upstream(() =>
      resend.sendFromInbox(email.inboxId, {
        to: [thread.counterpart.email],
        threadId: id.data,
        ...(latest ? { replyToEmailId: latest.id } : {}),
        subject: /^re:/i.test(thread.subject) ? thread.subject : `Re: ${thread.subject}`,
        ...replyBody(parsed.data.text),
      }),
    );
    logger.info({ threadId: id.data }, 'inbox reply sent');
    res.status(201).json({ id: sent.id });
  });

  router.patch('/admin/inbox/:threadId', async (req, res) => {
    const { resend, email } = provider();
    const id = ThreadId.safeParse(req.params.threadId);
    if (!id.success) throw new HttpError('VALIDATION_ERROR', 'threadId: invalid');
    const patch = InboxThreadPatch.safeParse(req.body);
    if (!patch.success) {
      throw new HttpError('VALIDATION_ERROR', patch.error.issues[0]?.message ?? 'invalid body');
    }
    await upstream(() => resend.updateThread(email.inboxId, id.data, patch.data));
    res.status(204).end();
  });

  return router;
}
