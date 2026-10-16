import type { ContactTopic } from '@jasdev/contracts';
import type { Logger } from 'pino';

import type { EmailConfig } from '../config/env.ts';
import type { ResendClient } from './resend.ts';
import { autoReply, newInquiry, newReply } from './templates.ts';

export type Inquiry = {
  id: string;
  topic: ContactTopic;
  name: string;
  email: string;
  message: string;
};

/**
 * Emails around the contact form. Failures are logged, never thrown: the message is already
 * stored, and the visitor must not see an error because an email provider hiccuped.
 */
export function createContactMailer({
  resend,
  email,
  logger,
}: {
  resend: ResendClient;
  email: EmailConfig;
  logger: Logger;
}) {
  const inboxUrl = `${email.dashboardUrl}/inbox`;
  const from = `Portfolio inbox <${email.inboxAddress}>`;

  function report(results: PromiseSettledResult<unknown>[], labels: string[], ctx: object) {
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        logger.error({ ...ctx, err: (r.reason as Error).message }, `${labels[i]} email failed`);
      }
    });
  }

  return {
    /** Confirmation to the visitor (starts the inbox thread) + heads-up to the owner. */
    async inquiryReceived(inquiry: Inquiry): Promise<void> {
      const jobs: Promise<unknown>[] = [
        resend.sendFromInbox(
          email.inboxId,
          { to: [inquiry.email], ...autoReply(inquiry) },
          `contact-auto-reply-${inquiry.id}`,
        ),
      ];
      const labels = ['auto-reply'];
      if (email.notifyTo) {
        jobs.push(
          resend.sendEmail(
            { from, to: [email.notifyTo], ...newInquiry({ ...inquiry, inboxUrl }) },
            `contact-notify-${inquiry.id}`,
          ),
        );
        labels.push('owner notification');
      }
      report(await Promise.allSettled(jobs), labels, { contactId: inquiry.id });
    },

    /** Heads-up to the owner when a new email lands in the inbox. */
    async replyReceived(reply: {
      emailId: string;
      threadId: string;
      from: string;
      subject: string;
    }): Promise<void> {
      if (!email.notifyTo) return;
      const threadUrl = `${inboxUrl}?thread=${encodeURIComponent(reply.threadId)}`;
      const results = await Promise.allSettled([
        resend.sendEmail(
          { from, to: [email.notifyTo], ...newReply({ ...reply, inboxUrl: threadUrl }) },
          `inbox-notify-${reply.emailId}`,
        ),
      ]);
      report(results, ['reply notification'], { emailId: reply.emailId });
    },
  };
}
export type ContactMailer = ReturnType<typeof createContactMailer>;
