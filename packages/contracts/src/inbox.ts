import { z } from 'zod';

import { ContactTopic } from './contact.ts';

/** Dashboard inbox (`/admin/inbox`): conversations in the contact@ Resend Inbox. */

export const InboxFolder = z.enum(['inbox', 'archive']);
export type InboxFolder = z.infer<typeof InboxFolder>;

export const InboxPerson = z.strictObject({
  name: z.string(),
  email: z.string(),
});
export type InboxPerson = z.infer<typeof InboxPerson>;

export const InboxThread = z.strictObject({
  id: z.string().min(1),
  subject: z.string(),
  /** The other side of the conversation (the visitor), never the inbox address itself. */
  counterpart: InboxPerson,
  messageCount: z.number().int().nonnegative(),
  unread: z.boolean(),
  /** Only the automatic confirmation went out so far: nobody has answered the visitor yet. */
  awaitingReply: z.boolean(),
  folder: z.enum(['inbox', 'sent', 'archive', 'spam', 'trash']),
  lastActivityAt: z.iso.datetime().nullable(),
  /** Topic of the latest contact-form message from this address; null for plain emails. */
  topic: ContactTopic.nullable(),
});
export type InboxThread = z.infer<typeof InboxThread>;

export const InboxMessage = z.strictObject({
  id: z.string().min(1),
  direction: z.enum(['inbound', 'outbound']),
  from: InboxPerson,
  to: z.array(z.string()),
  subject: z.string(),
  text: z.string(),
  /** Raw HTML as received. Render it sandboxed (e.g. an iframe without scripts), never inline. */
  html: z.string().nullable(),
  sentAt: z.iso.datetime().nullable(),
});
export type InboxMessage = z.infer<typeof InboxMessage>;

/** A contact-form submission from the same address, stored by the gateway. */
export const InboxInquiry = z.strictObject({
  id: z.uuid(),
  topic: ContactTopic,
  name: z.string(),
  message: z.string(),
  createdAt: z.iso.datetime(),
});
export type InboxInquiry = z.infer<typeof InboxInquiry>;

export const InboxThreadDetail = z.strictObject({
  thread: InboxThread,
  messages: z.array(InboxMessage),
  inquiries: z.array(InboxInquiry),
});
export type InboxThreadDetail = z.infer<typeof InboxThreadDetail>;

export const InboxReplyRequest = z.strictObject({
  text: z.string().trim().min(1, 'write a reply first').max(10_000),
});
export type InboxReplyRequest = z.infer<typeof InboxReplyRequest>;

export const InboxReplyResponse = z.strictObject({ id: z.string().min(1) });
export type InboxReplyResponse = z.infer<typeof InboxReplyResponse>;

export const InboxThreadPatch = z
  .strictObject({
    folder: InboxFolder.optional(),
    read: z.boolean().optional(),
  })
  .refine((p) => p.folder !== undefined || p.read !== undefined, 'nothing to update');
export type InboxThreadPatch = z.infer<typeof InboxThreadPatch>;
