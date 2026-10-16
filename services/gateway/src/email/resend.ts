import { z } from 'zod';

/**
 * Minimal Resend REST client: only the calls the contact flow and the dashboard inbox use.
 * Plain fetch keeps the gateway free of another SDK, and tests point `apiUrl` at a fake.
 */

export class EmailProviderError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'EmailProviderError';
    this.status = status;
  }
}

export const ResendThread = z.object({
  id: z.string(),
  subject: z.string().nullable().optional(),
  from: z.string().nullable().optional(),
  to: z.array(z.string()).default([]),
  email_count: z.number().int().default(0),
  read: z.boolean().default(true),
  received_at: z.string().nullable().optional(),
  folder: z.string(),
});
export type ResendThread = z.infer<typeof ResendThread>;

export const ResendThreadEmail = z.object({
  id: z.string(),
  direction: z.enum(['inbound', 'outbound']),
  from: z.string().nullable().optional(),
  to: z.array(z.string()).default([]),
  subject: z.string().nullable().optional(),
  html: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
  received_at: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
});
export type ResendThreadEmail = z.infer<typeof ResendThreadEmail>;

const List = <T extends z.ZodType>(item: T) =>
  z.object({ data: z.array(item), has_more: z.boolean().default(false) });
const WithId = z.object({ id: z.string() });

export type Message = { subject: string; html: string; text: string };

export function createResendClient({ apiKey, apiUrl }: { apiKey: string; apiUrl: string }) {
  async function call<T>(
    schema: z.ZodType<T>,
    method: string,
    path: string,
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${apiUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      throw new EmailProviderError(0, `Resend unreachable: ${(err as Error).message}`);
    }
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const message =
        (json as { message?: unknown } | null)?.message ?? `Resend answered ${res.status}`;
      throw new EmailProviderError(res.status, String(message));
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new EmailProviderError(502, 'Unexpected response from Resend');
    return parsed.data;
  }

  const inbox = (id: string) => `/inboxes/${encodeURIComponent(id)}`;
  const thread = (inboxId: string, threadId: string) =>
    `${inbox(inboxId)}/threads/${encodeURIComponent(threadId)}`;

  return {
    /** Plain transactional email (owner notifications). */
    sendEmail: (
      msg: Message & { from: string; to: string[]; replyTo?: string },
      idempotencyKey?: string,
    ) =>
      call(
        WithId,
        'POST',
        '/emails',
        {
          from: msg.from,
          to: msg.to,
          subject: msg.subject,
          html: msg.html,
          text: msg.text,
          ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
        },
        idempotencyKey,
      ),

    /** Draft + send from the inbox address, so the conversation becomes an inbox thread. */
    async sendFromInbox(
      inboxId: string,
      msg: Partial<Message> & {
        to: string[];
        threadId?: string;
        replyToEmailId?: string;
      },
      idempotencyKey?: string,
    ) {
      const draft = await call(WithId, 'POST', `${inbox(inboxId)}/drafts`, {
        to: msg.to,
        ...(msg.subject ? { subject: msg.subject } : {}),
        ...(msg.html ? { html: msg.html } : {}),
        ...(msg.text ? { text: msg.text } : {}),
        ...(msg.threadId ? { thread_id: msg.threadId } : {}),
        ...(msg.replyToEmailId ? { reply_to_email_id: msg.replyToEmailId } : {}),
      });
      return call(
        WithId,
        'POST',
        `${inbox(inboxId)}/drafts/${encodeURIComponent(draft.id)}/send`,
        undefined,
        idempotencyKey,
      );
    },

    /** Threads in any of `folders` (Resend takes them comma-separated). */
    listThreads: (inboxId: string, folders: string[], limit = 50) =>
      call(
        List(ResendThread),
        'GET',
        `${inbox(inboxId)}/threads?folders=${folders.map(encodeURIComponent).join(',')}&limit=${limit}`,
      ),

    getThread: (inboxId: string, threadId: string) =>
      call(ResendThread, 'GET', thread(inboxId, threadId)),

    listThreadEmails: (inboxId: string, threadId: string) =>
      call(List(ResendThreadEmail), 'GET', `${thread(inboxId, threadId)}/emails`),

    updateThread: (
      inboxId: string,
      threadId: string,
      patch: { read?: boolean | undefined; folder?: string | undefined },
    ) => call(z.object({ id: z.string() }), 'PATCH', thread(inboxId, threadId), patch),
  };
}
export type ResendClient = ReturnType<typeof createResendClient>;

/** "Ada Lovelace <ada@example.org>" -> { name: "Ada Lovelace", email: "ada@example.org" }. */
export function parseAddress(raw: string | null | undefined): { name: string; email: string } {
  const value = (raw ?? '').trim();
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(value);
  if (m) return { name: m[1]?.trim() ?? '', email: (m[2] ?? '').trim().toLowerCase() };
  return { name: '', email: value.toLowerCase() };
}
