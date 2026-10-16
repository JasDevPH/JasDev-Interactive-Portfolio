'use client';

import { PaymentTimeline, SimulatedCheckoutResult } from '@jasdev/contracts';
import { Check, CreditCard, Loader2, Lock, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import type { LabResponse } from '@/lib/lab/request-log';
import { Button } from '@/components/ui/button';
import { endpoints } from '@/lib/lab/endpoints';
import { cn } from '@/lib/utils';

type Send = (method: string, url: string, init?: RequestInit) => Promise<LabResponse>;
export type CheckoutOutcome = 'paid' | 'failed' | 'pending';

type Phase =
  | { kind: 'review' }
  | { kind: 'processing'; card: 'paid' | 'declined' }
  | { kind: 'result'; status: CheckoutOutcome; detail: string };

const AUTO_CLOSE_S = 3;
/** A real gateway takes a moment; an instant answer reads as fake. */
const MIN_PROCESSING_MS = 1_400;
const POLL_MS = 700;
const MAX_POLLS = 10;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * In-page checkout for simulated Stripe mode. The buttons hit the gateway's real endpoint,
 * which signs and delivers the webhook; the modal then reports what the webhook did to the
 * order and closes itself after a short countdown.
 */
export function CheckoutModal({
  sessionId,
  checkoutUrl,
  tier,
  send,
  onClose,
}: {
  sessionId: string;
  checkoutUrl: string;
  tier: { name: string; description: string; amountCents: number; currency: string };
  send: Send;
  onClose: (outcome: CheckoutOutcome | 'cancelled') => void;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: 'review' });
  const [secondsLeft, setSecondsLeft] = useState(AUTO_CLOSE_S);
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);

  const amount = `$${(tier.amountCents / 100).toFixed(2)}`;
  const busy = phase.kind === 'processing';
  const timelineHref = `/lab/payments/success?session_id=${encodeURIComponent(sessionId)}`;

  function close() {
    if (busy) return;
    onClose(phase.kind === 'result' ? phase.status : 'cancelled');
  }

  // Lock page scroll, move focus into the dialog, Escape closes (except mid-payment).
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Result countdown (secondsLeft starts at AUTO_CLOSE_S and only ticks here): the modal
  // closes on its own so nobody gets stuck on it.
  useEffect(() => {
    if (phase.kind !== 'result') return;
    dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const id = setInterval(() => setSecondsLeft((s) => s - 1), 1_000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase.kind === 'result' && secondsLeft <= 0) onClose(phase.status);
  }, [phase, secondsLeft, onClose]);

  async function pay(card: 'paid' | 'declined') {
    setPhase({ kind: 'processing', card });
    const [res] = await Promise.all([
      send('POST', `${checkoutUrl}/complete`, {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ outcome: card }).toString(),
      }),
      sleep(MIN_PROCESSING_MS),
    ]);
    const parsed = SimulatedCheckoutResult.safeParse(res.body);
    if (!parsed.success) {
      setPhase({
        kind: 'result',
        status: 'failed',
        detail: 'The payment service could not be reached. No charge was made.',
      });
      return;
    }

    // Through Webhook Relay the webhook lands a moment later: wait for it like Stripe.js would.
    let status: CheckoutOutcome = parsed.data.status;
    for (let i = 0; status === 'pending' && i < MAX_POLLS; i++) {
      await sleep(POLL_MS);
      const t = await send(
        'GET',
        `${endpoints.gateway}/lab/payments/timeline/${encodeURIComponent(sessionId)}`,
      );
      const timeline = PaymentTimeline.safeParse(t.body);
      if (timeline.success) status = timeline.data.status;
    }

    setPhase({
      kind: 'result',
      status,
      detail:
        status === 'paid'
          ? `${amount} paid with the card ending 4242.`
          : status === 'failed'
            ? 'Your card ending 0002 was declined. No charge was made.'
            : 'The signed webhook is still on its way. Check the timeline for the final status.',
    });
  }

  const scale = reduceMotion ? {} : { scale: 0.96 };

  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/25 p-4 backdrop-blur-[3px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      data-testid="checkout-modal"
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-title"
        aria-busy={busy}
        initial={{ opacity: 0, y: 12, ...scale }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }}
        className="relative w-full max-w-md overflow-hidden rounded-2xl border bg-card/95 shadow-2xl"
      >
        <AnimatePresence mode="wait" initial={false}>
          {phase.kind === 'result' ? (
            <Result
              key="result"
              status={phase.status}
              detail={phase.detail}
              secondsLeft={secondsLeft}
              timelineHref={timelineHref}
              reduceMotion={!!reduceMotion}
              onClose={close}
            />
          ) : (
            <motion.div
              key="review"
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="p-6 sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                  TEST MODE · NO REAL PAYMENT
                </span>
                <button
                  type="button"
                  onClick={close}
                  disabled={busy}
                  aria-label="Cancel checkout"
                  className="-m-1 rounded-md p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-40"
                >
                  <X aria-hidden className="size-5" />
                </button>
              </div>
              <h2 id="checkout-title" className="mt-4 text-lg font-semibold">
                {tier.name}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{tier.description}</p>
              <p className="mt-5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tracking-tight">{amount}</span>
                <span className="text-sm font-medium text-muted-foreground">
                  {tier.currency.toUpperCase()}
                </span>
              </p>

              <div className="mt-6 flex flex-col gap-2.5">
                <Button
                  size="lg"
                  className="w-full"
                  disabled={busy}
                  onClick={() => pay('paid')}
                  data-autofocus
                  data-testid="sim-pay"
                >
                  {busy && phase.card === 'paid' ? (
                    <Loader2 aria-hidden className="animate-spin" />
                  ) : (
                    <CreditCard aria-hidden />
                  )}
                  {busy && phase.card === 'paid' ? 'Processing…' : `Pay ${amount} with •••• 4242`}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={() => pay('declined')}
                  data-testid="sim-decline"
                >
                  {busy && phase.card === 'declined' ? (
                    <Loader2 aria-hidden className="animate-spin" />
                  ) : (
                    <CreditCard aria-hidden />
                  )}
                  {busy && phase.card === 'declined'
                    ? 'Processing…'
                    : 'Try the declined card •••• 0002'}
                </Button>
              </div>

              <p
                className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"
                role="status"
                aria-live="polite"
              >
                <Lock aria-hidden className="size-3" />
                {busy
                  ? 'Authorizing with the payment gateway…'
                  : 'Simulated Stripe · signed webhook, verified server-side'}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
        {busy && (
          <motion.div
            aria-hidden
            className="absolute inset-x-0 top-0 h-0.5 origin-left bg-primary"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 0.9 }}
            transition={{ duration: MIN_PROCESSING_MS / 1000, ease: 'easeOut' }}
          />
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

function Result({
  status,
  detail,
  secondsLeft,
  timelineHref,
  reduceMotion,
  onClose,
}: {
  status: CheckoutOutcome;
  detail: string;
  secondsLeft: number;
  timelineHref: string;
  reduceMotion: boolean;
  onClose: () => void;
}) {
  const title =
    status === 'paid'
      ? 'Payment successful'
      : status === 'failed'
        ? 'Payment declined'
        : 'Payment processing';
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="flex flex-col items-center p-7 text-center"
      data-testid="checkout-result"
      data-status={status}
    >
      <motion.span
        initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', duration: 0.5, bounce: 0.45 }}
        className={cn(
          'grid size-16 place-items-center rounded-full',
          status === 'paid' && 'bg-success/15 text-success',
          status === 'failed' && 'bg-destructive/15 text-destructive',
          status === 'pending' && 'bg-secondary text-muted-foreground',
        )}
      >
        {status === 'paid' && <Check aria-hidden className="size-8" strokeWidth={3} />}
        {status === 'failed' && <X aria-hidden className="size-8" strokeWidth={3} />}
        {status === 'pending' && <Loader2 aria-hidden className="size-8 animate-spin" />}
      </motion.span>
      <h2 id="checkout-title" className="mt-4 text-xl font-semibold" role="status">
        {title}
      </h2>
      <p className="mt-1.5 max-w-xs text-sm text-muted-foreground text-pretty">{detail}</p>

      <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row">
        <Button asChild variant="outline" className="w-full sm:w-auto sm:flex-1">
          <Link href={timelineHref}>View webhook timeline</Link>
        </Button>
        <Button
          className="w-full sm:w-auto sm:flex-1"
          onClick={onClose}
          data-autofocus
          data-testid="checkout-close"
        >
          Close ({Math.max(secondsLeft, 0)}s)
        </Button>
      </div>

      <div aria-hidden className="mt-5 h-1 w-full overflow-hidden rounded-full bg-secondary">
        <motion.div
          className={cn(
            'h-full origin-left',
            status === 'paid'
              ? 'bg-success'
              : status === 'failed'
                ? 'bg-destructive'
                : 'bg-primary',
          )}
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: AUTO_CLOSE_S, ease: 'linear' }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Closing automatically in {Math.max(secondsLeft, 0)}s
      </p>
    </motion.div>
  );
}
