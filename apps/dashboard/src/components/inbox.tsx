import {
  CONTACT_TOPIC_LABELS,
  type ContactTopic,
  type InboxFolder,
  type InboxMessage,
  type InboxThread,
} from '@jasdev/contracts';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Inbox as InboxIcon,
  Loader2,
  Mail,
  MailOpen,
  Send,
} from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';

import { Loading, QueryError } from '@/components/page';
import { Badge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label, Textarea } from '@/components/ui/input';
import { ApiRequestError } from '@/lib/auth';
import { useInboxThread, useInboxThreads, useReplyToThread, useUpdateThread } from '@/lib/queries';
import { useMode } from '@/lib/session';
import { cn } from '@/lib/utils';

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return '';
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (Math.abs(minutes) < 60) return rtf.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, 'hour');
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) return rtf.format(days, 'day');
  return new Date(iso).toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

/** Splits "new text" from the quoted history mail clients append below a reply. */
export function splitQuoted(text: string): { body: string; quoted: string } {
  const lines = text.split('\n');
  const start = lines.findIndex(
    (l, i) =>
      /^On .+wrote:\s*$/.test(l.trim()) ||
      (l.startsWith('>') && lines.slice(i).every((x) => x.startsWith('>') || !x.trim())),
  );
  if (start <= 0) return { body: text.trim(), quoted: '' };
  return { body: lines.slice(0, start).join('\n').trim(), quoted: lines.slice(start).join('\n') };
}

const displayName = (p: { name: string; email: string }) => p.name || p.email;

const TOPIC_TONE: Record<ContactTopic, Tone> = {
  project: 'primary',
  job: 'success',
  other: 'neutral',
};

/** What the contact-form message was about, so the inbox sorts at a glance. */
export function TopicBadge({ topic }: { topic: ContactTopic | null }) {
  if (!topic) return null;
  return (
    <Badge tone={TOPIC_TONE[topic]} data-testid="topic-badge">
      {CONTACT_TOPIC_LABELS[topic]}
    </Badge>
  );
}

export function InboxView({
  folder,
  threadId,
  onSelect,
  onFolder,
}: {
  folder: InboxFolder;
  threadId: string | undefined;
  onSelect: (id: string | undefined) => void;
  onFolder: (folder: InboxFolder) => void;
}) {
  const threads = useInboxThreads(folder);

  return (
    <div className="grid min-h-[32rem] overflow-hidden rounded-xl border bg-card md:grid-cols-[22rem_1fr]">
      <section
        aria-label="Conversations"
        className={cn(
          'flex min-w-0 flex-col border-b md:border-r md:border-b-0',
          threadId && 'max-md:hidden',
        )}
      >
        <div role="tablist" aria-label="Folder" className="flex gap-1 border-b p-2">
          {(['inbox', 'archive'] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={folder === f}
              onClick={() => onFolder(f)}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm capitalize outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                folder === f
                  ? 'bg-accent font-medium text-accent-foreground'
                  : 'text-muted-foreground hover:bg-accent/60',
              )}
            >
              {f === 'inbox' ? (
                <InboxIcon className="size-4" aria-hidden />
              ) : (
                <Archive className="size-4" aria-hidden />
              )}
              {f}
            </button>
          ))}
        </div>
        {threads.isPending ? (
          <Loading label="conversations" />
        ) : threads.isError ? (
          <div className="p-3">
            <QueryError error={threads.error} />
          </div>
        ) : threads.data.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {folder === 'inbox' ? 'No conversations yet.' : 'Nothing archived.'}
          </p>
        ) : (
          <ul className="flex-1 divide-y overflow-y-auto" data-testid="thread-list">
            {threads.data.map((t) => (
              <li key={t.id}>
                <ThreadRow thread={t} active={t.id === threadId} onSelect={() => onSelect(t.id)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Conversation" className={cn('min-w-0', !threadId && 'max-md:hidden')}>
        {threadId ? (
          <ThreadView key={threadId} id={threadId} onBack={() => onSelect(undefined)} />
        ) : (
          <div className="grid h-full place-items-center p-10 text-center text-sm text-muted-foreground">
            <div>
              <Mail className="mx-auto mb-2 size-8 opacity-50" aria-hidden />
              Select a conversation to read and reply.
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function ThreadRow({
  thread,
  active,
  onSelect,
}: {
  thread: InboxThread;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      data-testid="thread-row"
      className={cn(
        'flex w-full flex-col gap-0.5 px-4 py-3 text-left outline-none hover:bg-accent/50 focus-visible:bg-accent/60',
        active && 'bg-accent',
      )}
    >
      <span className="flex items-center gap-2">
        {thread.unread && (
          <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />
        )}
        <span className={cn('min-w-0 flex-1 truncate text-sm', thread.unread && 'font-semibold')}>
          {displayName(thread.counterpart)}
        </span>
        <time
          className="shrink-0 text-xs text-muted-foreground"
          dateTime={thread.lastActivityAt ?? undefined}
        >
          {timeAgo(thread.lastActivityAt)}
        </time>
      </span>
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          {thread.subject || '(no subject)'}
        </span>
        <TopicBadge topic={thread.topic} />
        {thread.awaitingReply && <Badge tone="warning">New inquiry</Badge>}
        {thread.messageCount > 1 && (
          <span className="text-xs text-muted-foreground">{thread.messageCount}</span>
        )}
      </span>
    </button>
  );
}

function ThreadView({ id, onBack }: { id: string; onBack: () => void }) {
  const detail = useInboxThread(id);
  const update = useUpdateThread();

  if (detail.isPending) return <Loading label="conversation" />;
  if (detail.isError) {
    return (
      <div className="p-4">
        <QueryError error={detail.error} />
      </div>
    );
  }
  const { thread, messages, inquiries } = detail.data;
  const archived = thread.folder === 'archive';

  return (
    <div className="flex h-full flex-col" data-testid="thread-view">
      <header className="flex flex-wrap items-start gap-3 border-b p-4">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={onBack}
          aria-label="Back to conversations"
        >
          <ArrowLeft aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{displayName(thread.counterpart)}</h2>
          <p className="truncate text-sm text-muted-foreground">
            {thread.counterpart.email} · {thread.subject || '(no subject)'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={update.isPending}
            onClick={() => update.mutate({ id, patch: { read: false } }, { onSuccess: onBack })}
          >
            <MailOpen aria-hidden /> Mark unread
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={update.isPending}
            onClick={() =>
              update.mutate(
                { id, patch: { folder: archived ? 'inbox' : 'archive' } },
                { onSuccess: onBack },
              )
            }
          >
            {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
            {archived ? 'Move to inbox' : 'Archive'}
          </Button>
        </div>
        {update.isError && (
          <p role="alert" className="w-full text-sm text-destructive">
            {errorText(update.error)}
          </p>
        )}
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {inquiries.length > 0 && (
          <div
            className="rounded-lg border border-primary/20 bg-primary/5 p-4"
            data-testid="inquiry"
          >
            <p className="mb-2 text-xs font-medium tracking-wide text-primary uppercase">
              Contact form {inquiries.length > 1 ? `messages (${inquiries.length})` : 'message'}
            </p>
            <ul className="space-y-3">
              {[...inquiries].reverse().map((q) => (
                <li key={q.id}>
                  <p className="text-sm whitespace-pre-wrap">{q.message}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <TopicBadge topic={q.topic} />
                    {q.name} · {timeAgo(q.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m, i) => (
          <MessageBubble
            key={m.id}
            message={m}
            automatic={
              i === 0 &&
              thread.subject !== '' &&
              m.direction === 'outbound' &&
              m.subject === 'Thanks for reaching out'
            }
          />
        ))}
      </div>

      <ReplyBox id={id} to={thread.counterpart.email} />
    </div>
  );
}

function MessageBubble({ message, automatic }: { message: InboxMessage; automatic: boolean }) {
  const [showQuoted, setShowQuoted] = useState(false);
  const { body, quoted } = splitQuoted(message.text);
  const outbound = message.direction === 'outbound';
  return (
    <article
      className={cn(
        'max-w-[85%] rounded-lg border p-3',
        outbound ? 'ml-auto bg-accent/60' : 'bg-background',
      )}
      data-testid="message"
      data-direction={message.direction}
    >
      <header className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {outbound ? 'You' : displayName(message.from)}
        </span>
        {automatic && <Badge>Automatic confirmation</Badge>}
        <time dateTime={message.sentAt ?? undefined}>{timeAgo(message.sentAt)}</time>
      </header>
      <p className="text-sm whitespace-pre-wrap">{body || '(empty message)'}</p>
      {quoted && (
        <>
          <button
            type="button"
            className="mt-2 text-xs text-muted-foreground underline-offset-2 hover:underline"
            aria-expanded={showQuoted}
            onClick={() => setShowQuoted((s) => !s)}
          >
            {showQuoted ? 'Hide quoted text' : 'Show quoted text'}
          </button>
          {showQuoted && (
            <p className="mt-2 border-l-2 pl-3 text-xs whitespace-pre-wrap text-muted-foreground">
              {quoted}
            </p>
          )}
        </>
      )}
    </article>
  );
}

function errorText(error: unknown): string {
  return error instanceof ApiRequestError ? error.message : 'Something went wrong. Try again.';
}

function ReplyBox({ id, to }: { id: string; to: string }) {
  const mode = useMode();
  const reply = useReplyToThread(id);
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const demo = mode !== 'admin';

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!text.trim() || reply.isPending || demo) return;
    setSent(false);
    reply.mutate(text, {
      onSuccess: () => {
        setText('');
        setSent(true);
      },
    });
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
  }

  return (
    <form onSubmit={submit} className="border-t p-4" aria-label="Reply">
      <Label htmlFor="reply" className="sr-only">
        Reply to {to}
      </Label>
      <Textarea
        id="reply"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setSent(false);
        }}
        onKeyDown={onKeyDown}
        rows={4}
        maxLength={10_000}
        disabled={demo}
        placeholder={demo ? 'Replying is disabled in demo mode.' : `Reply to ${to}…`}
        data-testid="reply-text"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" role="status">
          {reply.isError ? (
            <span className="text-destructive">{errorText(reply.error)}</span>
          ) : sent ? (
            <span className="text-success">Reply sent from the inbox address.</span>
          ) : demo ? (
            'Sample conversations: nothing is sent in demo mode.'
          ) : (
            'Ctrl + Enter to send. Sent from contact@, in this thread.'
          )}
        </p>
        <Button
          type="submit"
          disabled={demo || !text.trim() || reply.isPending}
          data-testid="reply-send"
        >
          {reply.isPending ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <Send aria-hidden />
          )}
          Send reply
        </Button>
      </div>
    </form>
  );
}
