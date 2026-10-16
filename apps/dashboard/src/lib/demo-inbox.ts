import type { InboxFolder, InboxThread, InboxThreadDetail } from '@jasdev/contracts';

/**
 * Sample conversations for demo mode. Demo visitors must never see real inquiries, so the
 * inbox in demo mode is entirely fictional (example.com addresses) and read-only.
 */

const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
const ME = { name: 'Jay Arnon Sinahunon', email: 'contact@example.com' };

const details: InboxThreadDetail[] = [
  {
    thread: {
      id: 'demo-1',
      subject: 'Re: Thanks for reaching out',
      counterpart: { name: 'Maria Santos', email: 'maria@example.com' },
      messageCount: 3,
      unread: true,
      awaitingReply: false,
      folder: 'inbox',
      lastActivityAt: at(2),
      topic: 'project',
    },
    inquiries: [
      {
        id: '00000000-0000-4000-8000-000000000001',
        topic: 'project',
        name: 'Maria Santos',
        message:
          'Hi Jay! We run a small resort in Batangas and need an online booking system with payment verification. Is that something you take on?',
        createdAt: at(30),
      },
    ],
    messages: [
      {
        id: 'demo-1-a',
        direction: 'outbound',
        from: ME,
        to: ['maria@example.com'],
        subject: 'Thanks for reaching out',
        text: 'Hi Maria,\n\nThanks for your message. I read every inquiry myself and usually reply within one to two business days.',
        html: null,
        sentAt: at(30),
      },
      {
        id: 'demo-1-b',
        direction: 'outbound',
        from: ME,
        to: ['maria@example.com'],
        subject: 'Re: Thanks for reaching out',
        text: 'Hi Maria,\n\nYes, that is right up my alley: my capstone was a resort booking system with payment verification. Could you share how many rooms you have and how guests pay today?',
        html: null,
        sentAt: at(26),
      },
      {
        id: 'demo-1-c',
        direction: 'inbound',
        from: { name: 'Maria Santos', email: 'maria@example.com' },
        to: ['contact@example.com'],
        subject: 'Re: Thanks for reaching out',
        text: 'We have 14 rooms and guests pay by bank transfer, then send a screenshot. Would a call on Thursday work?',
        html: null,
        sentAt: at(2),
      },
    ],
  },
  {
    thread: {
      id: 'demo-2',
      subject: 'Thanks for reaching out',
      counterpart: { name: 'Daniel Cruz', email: 'daniel@example.com' },
      messageCount: 1,
      unread: false,
      awaitingReply: true,
      folder: 'sent',
      lastActivityAt: at(5),
      topic: 'job',
    },
    inquiries: [
      {
        id: '00000000-0000-4000-8000-000000000002',
        topic: 'job',
        name: 'Daniel Cruz',
        message:
          'Hello, I am hiring a full-stack developer (Next.js + Postgres) for a six-month contract. Are you open to remote work?',
        createdAt: at(5),
      },
    ],
    messages: [
      {
        id: 'demo-2-a',
        direction: 'outbound',
        from: ME,
        to: ['daniel@example.com'],
        subject: 'Thanks for reaching out',
        text: 'Hi Daniel,\n\nThanks for your message. I read every inquiry myself and usually reply within one to two business days.',
        html: null,
        sentAt: at(5),
      },
    ],
  },
  {
    thread: {
      id: 'demo-3',
      subject: 'Re: Thanks for reaching out',
      counterpart: { name: 'Lea Reyes', email: 'lea@example.com' },
      messageCount: 2,
      unread: false,
      awaitingReply: false,
      folder: 'archive',
      lastActivityAt: at(240),
      topic: 'other',
    },
    inquiries: [
      {
        id: '00000000-0000-4000-8000-000000000003',
        topic: 'other',
        name: 'Lea Reyes',
        message: 'Loved the Lab page. How did you build the polyglot race?',
        createdAt: at(250),
      },
    ],
    messages: [
      {
        id: 'demo-3-a',
        direction: 'outbound',
        from: ME,
        to: ['lea@example.com'],
        subject: 'Re: Thanks for reaching out',
        text: 'Hi Lea,\n\nThanks! The same prime count runs in TypeScript, Python and Go services, and the page races their responses. The write-up is on the projects page.',
        html: null,
        sentAt: at(240),
      },
    ],
  },
];

export function demoThreads(folder: InboxFolder): InboxThread[] {
  return details
    .map((d) => d.thread)
    .filter((t) => (folder === 'archive' ? t.folder === 'archive' : t.folder !== 'archive'));
}

export function demoThread(id: string): InboxThreadDetail | undefined {
  return details.find((d) => d.thread.id === id);
}
