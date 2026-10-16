'use client';

import { CONTACT_TOPIC_LABELS, CONTACT_TOPICS, type ContactTopic } from '@jasdev/contracts';
import { Briefcase, CheckCircle2, Lightbulb, Loader2, MessageCircle, Send } from 'lucide-react';
import { useActionState, useEffect } from 'react';

import { submitContact, type ContactState } from '@/app/contact/actions';
import { TurnstileSlot, useTurnstile } from '@/components/turnstile';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const initial: ContactState = { status: 'idle' };

const TOPIC_META: Record<ContactTopic, { icon: typeof Briefcase; hint: string }> = {
  project: { icon: Lightbulb, hint: 'A site, app or system to build' },
  job: { icon: Briefcase, hint: 'A full-time or contract role' },
  other: { icon: MessageCircle, hint: 'Questions, feedback, a hello' },
};

function FieldError({ id, error }: { id: string; error?: string | undefined }) {
  if (!error) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {error}
    </p>
  );
}

export function ContactForm({ defaultTopic }: { defaultTopic?: ContactTopic | undefined }) {
  const [state, action, pending] = useActionState(submitContact, initial);
  const errors = state.fieldErrors ?? {};
  const chosen = state.values?.topic ?? defaultTopic ?? '';
  // The widget writes its token to a hidden cf-turnstile-response field in this form.
  const human = useTurnstile('contact', { responseField: true });
  const { reset } = human;
  // Tokens are single-use: a fresh one after every attempt.
  useEffect(() => {
    if (state.status === 'error') reset();
  }, [state, reset]);

  if (state.status === 'success') {
    return (
      <div
        role="status"
        className="flex flex-col items-start gap-3 rounded-2xl border bg-card p-8"
        data-testid="contact-success"
      >
        <CheckCircle2 aria-hidden className="size-8 text-success" />
        <p className="text-lg font-semibold">Message sent</p>
        <p className="text-muted-foreground">{state.message}</p>
      </div>
    );
  }

  return (
    <form
      action={action}
      noValidate
      className="flex flex-col gap-6 rounded-2xl border bg-card p-6 sm:p-8"
    >
      <fieldset
        aria-invalid={Boolean(errors.topic)}
        aria-describedby={errors.topic ? 'topic-error' : undefined}
      >
        <legend className="text-sm font-medium">What&apos;s this about?</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {CONTACT_TOPICS.map((t) => {
            const { icon: Icon, hint } = TOPIC_META[t];
            return (
              <label key={t} className="relative block cursor-pointer">
                <input
                  type="radio"
                  name="topic"
                  value={t}
                  required
                  defaultChecked={chosen === t}
                  className="peer sr-only"
                  data-testid={`topic-${t}`}
                />
                <span
                  className={cn(
                    'flex h-full flex-col gap-1 rounded-xl border p-4 transition-colors',
                    'peer-checked:border-primary peer-checked:bg-accent peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50',
                    'hover:border-primary/50',
                  )}
                >
                  <Icon aria-hidden className="size-5 text-brand" />
                  <span className="font-semibold">{CONTACT_TOPIC_LABELS[t]}</span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </span>
              </label>
            );
          })}
        </div>
        <FieldError id="topic-error" error={errors.topic} />
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            name="name"
            autoComplete="name"
            required
            maxLength={100}
            defaultValue={state.values?.name}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'name-error' : undefined}
          />
          <FieldError id="name-error" error={errors.name} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            defaultValue={state.values?.email}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-error' : undefined}
          />
          <FieldError id="email-error" error={errors.email} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="message">Message</Label>
        <Textarea
          id="message"
          name="message"
          required
          minLength={10}
          maxLength={2000}
          rows={6}
          defaultValue={state.values?.message}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? 'message-error' : undefined}
        />
        <FieldError id="message-error" error={errors.message} />
      </div>

      {/* Honeypot: hidden from people and assistive tech; bots fill it and get silently dropped. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <TurnstileSlot slot={human.container} />

      {state.status === 'error' && state.message && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {state.message}
        </p>
      )}

      <Button type="submit" size="lg" disabled={pending} className="self-start rounded-full">
        {pending ? <Loader2 aria-hidden className="animate-spin" /> : <Send aria-hidden />}
        {pending ? 'Sending…' : 'Send message'}
      </Button>
    </form>
  );
}
