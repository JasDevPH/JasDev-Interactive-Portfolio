import express, { Router } from 'express';
import type { Logger } from 'pino';
import { z } from 'zod';

import type { EmailConfig } from '../config/env.ts';
import type { ContactMailer } from '../email/contactMail.ts';
import { parseAddress } from '../email/resend.ts';
import { verifySvix } from '../email/webhookSignature.ts';
import { HttpError } from '../lib/errors.ts';

const Received = z.object({
  type: z.literal('inbox.email.received'),
  data: z.object({
    inbox_id: z.string(),
    thread_id: z.string(),
    email_id: z.string(),
    email: z
      .object({
        direction: z.enum(['inbound', 'outbound']),
        from: z.string(),
        subject: z.string().nullable().optional(),
      })
      .optional(),
  }),
});

/**
 * Resend webhook (`inbox.email.received`): tells the owner when someone writes to the inbox,
 * typically a visitor answering in a thread. Raw body, mounted before the JSON parser: the
 * Svix signature covers the exact bytes. Other events and other inboxes are acknowledged and
 * ignored.
 */
export function resendWebhookRouter({
  email,
  mailer,
  logger,
}: {
  email: EmailConfig;
  mailer: ContactMailer;
  logger: Logger;
}): Router {
  const router = Router();

  router.post(
    '/webhooks/resend',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req, res) => {
      if (!email.webhookSecret)
        throw new HttpError('SERVICE_UNAVAILABLE', 'Webhook not configured');
      const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
      const ok = verifySvix(
        email.webhookSecret,
        {
          id: req.get('svix-id'),
          timestamp: req.get('svix-timestamp'),
          signature: req.get('svix-signature'),
        },
        raw,
      );
      if (!ok) throw new HttpError('UNAUTHORIZED', 'Invalid webhook signature');

      const event = Received.safeParse(JSON.parse(raw));
      if (event.success && event.data.data.inbox_id === email.inboxId) {
        const { email_id, thread_id, email: msg } = event.data.data;
        const sender = parseAddress(msg?.from);
        // Never announce our own outgoing mail (no notification loops).
        if (msg?.direction === 'inbound' && sender.email && sender.email !== email.inboxAddress) {
          await mailer.replyReceived({
            emailId: email_id,
            threadId: thread_id,
            from: sender.name ? `${sender.name} <${sender.email}>` : sender.email,
            subject: msg.subject ?? '',
          });
          logger.info({ emailId: email_id }, 'inbox email announced');
        }
      }
      res.json({ received: true });
    },
  );

  return router;
}
