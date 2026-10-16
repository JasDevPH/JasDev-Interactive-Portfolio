import { CONTACT_TOPIC_LABELS, type ContactTopic } from '@jasdev/contracts';

import type { Message } from './resend.ts';

/**
 * Email templates for the contact flow. Every template returns HTML and a plain-text part;
 * all visitor-supplied text is escaped. Inline styles only (email clients ignore <style>).
 */

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

/** Escaped text with paragraphs and line breaks preserved. */
export function textToHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

const quote = (text: string) =>
  `<blockquote style="margin:16px 0;padding:10px 14px;border-left:3px solid #6366f1;background:#f5f5ff;color:#374151">${textToHtml(text)}</blockquote>`;

function layout(body: string): string {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f7f9;font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#111827">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:28px">${body}</div>
</body></html>`;
}

const button = (href: string, label: string) =>
  `<p style="margin:22px 0 4px"><a href="${escapeHtml(href)}" style="display:inline-block;background:#6366f1;color:#fff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px">${escapeHtml(label)}</a></p>`;

const indent = (text: string) =>
  text
    .trim()
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n');

/** Sent to the visitor from the inbox; it starts the conversation thread. */
export function autoReply({ name, message }: { name: string; message: string }): Message {
  const first = name.trim().split(/\s+/)[0] || 'there';
  return {
    subject: 'Thanks for reaching out',
    html: layout(`<p style="margin:0 0 14px">Hi ${escapeHtml(first)},</p>
<p style="margin:0 0 14px">Thanks for your message. I read every inquiry myself and usually reply within one to two business days. You can answer this email if there is anything you would like to add.</p>
<p style="margin:0 0 4px;color:#6b7280;font-size:13px">Your message:</p>${quote(message)}
<p style="margin:16px 0 0">Jay Arnon Sinahunon<br><span style="color:#6b7280">Full-stack developer · jayarnonsinahunon.site</span></p>`),
    text: `Hi ${first},

Thanks for your message. I read every inquiry myself and usually reply within one to two business days. You can answer this email if there is anything you would like to add.

Your message:
${indent(message)}

Jay Arnon Sinahunon
Full-stack developer · jayarnonsinahunon.site`,
  };
}

/** Sent to the site owner for every new contact-form message. */
/** Owner notification subject: the topic up front so the inbox sorts at a glance. */
export function inquirySubject(topic: ContactTopic, name: string): string {
  return {
    project: `New project inquiry from ${name}`,
    job: `New job opportunity from ${name}`,
    other: `New message from ${name}`,
  }[topic];
}

export function newInquiry({
  topic,
  name,
  email,
  message,
  inboxUrl,
}: {
  topic: ContactTopic;
  name: string;
  email: string;
  message: string;
  inboxUrl: string;
}): Message {
  return {
    subject: inquirySubject(topic, name),
    html: layout(`<p style="margin:0 0 4px;color:#6b7280;font-size:13px">${escapeHtml(CONTACT_TOPIC_LABELS[topic])} Â· contact form</p>
<p style="margin:0 0 14px;font-size:17px;font-weight:600">${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p>${quote(message)}
<p style="margin:0;color:#6b7280;font-size:13px">An automatic confirmation was sent to the visitor. Reply from the dashboard so the conversation stays in one thread.</p>${button(inboxUrl, 'Reply in the dashboard')}`),
    text: `${CONTACT_TOPIC_LABELS[topic]} Â· contact form

${name} <${email}>

${indent(message)}

An automatic confirmation was sent to the visitor. Reply from the dashboard so the conversation stays in one thread:
${inboxUrl}`,
  };
}

/** Sent to the site owner when someone writes to the inbox (e.g. a visitor's reply). */
export function newReply({
  from,
  subject,
  inboxUrl,
}: {
  from: string;
  subject: string;
  inboxUrl: string;
}): Message {
  return {
    subject: `New reply from ${from}`,
    html: layout(`<p style="margin:0 0 4px;color:#6b7280;font-size:13px">New email in your portfolio inbox</p>
<p style="margin:0 0 6px;font-size:17px;font-weight:600">${escapeHtml(from)}</p>
<p style="margin:0;color:#374151">${escapeHtml(subject || '(no subject)')}</p>${button(inboxUrl, 'Open the inbox')}`),
    text: `New email in your portfolio inbox

From: ${from}
Subject: ${subject || '(no subject)'}

Open the inbox: ${inboxUrl}`,
  };
}

/** Body of a reply written in the dashboard. */
export function replyBody(text: string): Pick<Message, 'html' | 'text'> {
  return {
    html: `<div style="font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#111827">${textToHtml(text)}</div>`,
    text: text.trim(),
  };
}
