'use client';

import { PaymentTimeline, PublicOrder } from '@jasdev/contracts';
import { ArrowLeft, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';

import { RecentOrders } from '@/components/lab/recent-orders';
import { RequestConsole } from '@/components/lab/request-console';
import { useRequestLog } from '@/components/lab/use-request-log';
import { Button } from '@/components/ui/button';
import { endpoints } from '@/lib/lab/endpoints';

type Timeline = ReturnType<typeof PaymentTimeline.parse>;
const POLL_MS = 1_000;
const MAX_POLLS = 20;

/** Polls the webhook timeline after checkout until the order leaves "pending". */
export function PaymentTimelineView({ sessionId }: { sessionId: string | null }) {
  const log = useRequestLog();
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [orders, setOrders] = useState<z.infer<typeof PublicOrder>[] | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const { send } = log;

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    void (async () => {
      for (let i = 0; i < MAX_POLLS && !cancelled; i++) {
        const res = await send(
          'GET',
          `${endpoints.gateway}/lab/payments/timeline/${encodeURIComponent(sessionId)}`,
        );
        const parsed = PaymentTimeline.safeParse(res.body);
        if (parsed.success) {
          setTimeline(parsed.data);
          if (parsed.data.status !== 'pending') break;
        }
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
      if (cancelled) return;
      const res = await send('GET', `${endpoints.gateway}/payments/orders/recent?limit=5`);
      const parsed = z.array(PublicOrder).safeParse(res.body);
      setOrders(parsed.success ? parsed.data : []);
      setGaveUp(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, send]);

  const status = timeline?.status ?? 'pending';

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-6">
        <div
          className="flex items-center gap-3"
          role="status"
          aria-live="polite"
          data-testid="payment-status"
        >
          {status === 'paid' && <CheckCircle2 aria-hidden className="size-8 text-success" />}
          {status === 'failed' && <XCircle aria-hidden className="size-8 text-destructive" />}
          {status === 'pending' && (
            <CircleDashed aria-hidden className="size-8 animate-spin text-muted-foreground" />
          )}
          <div>
            <p className="text-xl font-semibold capitalize">{status}</p>
            <p className="text-sm text-muted-foreground">
              {status === 'pending'
                ? gaveUp
                  ? 'No webhook arrived yet. It may still be on its way.'
                  : 'Waiting for the signed webhook…'
                : status === 'paid'
                  ? 'checkout.session.completed was verified and applied.'
                  : 'payment_intent.payment_failed was verified and applied.'}
            </p>
          </div>
        </div>

        <section aria-labelledby="timeline-heading">
          <h2
            id="timeline-heading"
            className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Webhook timeline
          </h2>
          <ol className="mt-3 border-l pl-5" data-testid="webhook-timeline">
            <li className="relative pb-4">
              <span
                aria-hidden
                className="absolute -left-[26px] top-1 size-2.5 rounded-full bg-muted-foreground"
              />
              <p className="text-sm font-medium">Checkout session created</p>
              <p className="font-mono text-xs text-muted-foreground">{sessionId}</p>
            </li>
            <AnimatePresence initial={false}>
              {timeline?.events.map((e) => (
                <motion.li
                  key={e.stripeEventId}
                  className="relative pb-4"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <span
                    aria-hidden
                    className="absolute -left-[26px] top-1 size-2.5 rounded-full bg-primary"
                  />
                  <p className="font-mono text-sm font-medium">{e.type}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {e.stripeEventId} · {new Date(e.receivedAt).toLocaleTimeString()}
                  </p>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </section>

        <section aria-labelledby="orders-heading">
          <h2
            id="orders-heading"
            className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Recent orders
          </h2>
          <RecentOrders orders={orders} />
        </section>

        <Button asChild variant="outline" className="self-start">
          <Link href="/lab#payments">
            <ArrowLeft aria-hidden /> Back to the Lab
          </Link>
        </Button>
      </div>
      <RequestConsole entries={log.entries} onClear={log.clear} />
    </div>
  );
}
