'use client';

import { CheckoutSessionResponse, PaymentsConfig, PublicOrder } from '@jasdev/contracts';
import { ArrowRight, CreditCard, Info, Loader2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';

import { CheckoutModal, type CheckoutOutcome } from '@/components/lab/checkout-modal';
import { LabPanel } from '@/components/lab/panel';
import { RecentOrders } from '@/components/lab/recent-orders';
import { RequestConsole } from '@/components/lab/request-console';
import { useRequestLog } from '@/components/lab/use-request-log';
import { humanHeader, TurnstileSlot, useTurnstile } from '@/components/turnstile';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { endpoints } from '@/lib/lab/endpoints';
import { cn } from '@/lib/utils';

type Config = ReturnType<typeof PaymentsConfig.parse>;

export function PaymentsPanel() {
  const log = useRequestLog();
  const [config, setConfig] = useState<Config | null>(null);
  const [tier, setTier] = useState('coffee');
  const [orders, setOrders] = useState<z.infer<typeof PublicOrder>[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  // Simulated mode checks out in an in-page modal instead of leaving the site.
  const [session, setSession] = useState<{ id: string; url: string } | null>(null);
  const [lastSession, setLastSession] = useState<string | null>(null);
  const human = useTurnstile('checkout');
  const { send } = log;

  const loadOrders = useCallback(async () => {
    const res = await send('GET', `${endpoints.gateway}/payments/orders/recent?limit=5`);
    const parsed = z.array(PublicOrder).safeParse(res.body);
    setOrders(parsed.success ? parsed.data : []);
  }, [send]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await send('GET', `${endpoints.gateway}/payments/tiers`);
      const parsed = PaymentsConfig.safeParse(res.body);
      if (!cancelled && parsed.success) setConfig(parsed.data);
      if (!cancelled) await loadOrders();
    })();
    return () => {
      cancelled = true;
    };
  }, [send, loadOrders]);

  async function checkout() {
    setBusy(true);
    setMessage('');
    // Server-priced: only the tier id is sent. The key makes retries return the same session.
    const res = await send('POST', `${endpoints.gateway}/payments/checkout-session`, {
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
        ...humanHeader(await human.getToken()),
      },
      body: JSON.stringify({ tier }),
    });
    const parsed = CheckoutSessionResponse.safeParse(res.body);
    if (parsed.success && config?.mode === 'simulated') {
      setSession({ id: parsed.data.sessionId, url: parsed.data.url });
      return;
    }
    if (parsed.success) {
      setMessage('Redirecting to checkout…');
      window.location.assign(parsed.data.url);
      return;
    }
    setMessage(
      res.status === 429
        ? 'Checkout rate limit reached; try again later.'
        : res.status === 403
          ? 'Human verification failed; please try again.'
          : 'Checkout failed (see console).',
    );
    setBusy(false);
  }

  function closeCheckout(outcome: CheckoutOutcome | 'cancelled') {
    setLastSession(outcome === 'cancelled' ? null : (session?.id ?? null));
    setSession(null);
    setBusy(false);
    setMessage(
      {
        paid: 'Payment successful. The signed webhook marked the order paid.',
        failed: 'Payment declined. The signed webhook marked the order failed.',
        pending: 'Payment submitted. The webhook is still on its way.',
        cancelled: 'Checkout cancelled. No payment was made.',
      }[outcome],
    );
    void loadOrders();
  }

  const simulated = config?.mode === 'simulated';
  const selectedTier = config?.tiers.find((t) => t.id === tier);

  return (
    <LabPanel
      id="payments"
      eyebrow="Stripe test mode · signed webhooks · idempotency"
      title="Payments"
      description={
        <p>
          Pick a tier and check out. Prices live on the server (a client-sent amount is rejected),
          the webhook is verified against its raw-body signature, and duplicate deliveries are
          ignored. You come back to an animated timeline of the webhook events.
        </p>
      }
      console={<RequestConsole entries={log.entries} onClear={log.clear} />}
    >
      <div className="flex flex-col gap-4">
        {config && (
          <div className="flex items-center gap-2 text-xs">
            <Badge variant={simulated ? 'outline' : 'solid'} data-testid="payments-mode">
              {simulated ? 'Simulated Stripe · no real payment' : 'Stripe test mode'}
            </Badge>
          </div>
        )}
        <fieldset>
          <legend className="text-sm font-medium">Choose a tier</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tier">
            {(config?.tiers ?? []).map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={tier === t.id}
                onClick={() => setTier(t.id)}
                data-testid={`tier-${t.id}`}
                className={cn(
                  'rounded-xl border p-3 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  tier === t.id
                    ? 'border-primary bg-accent'
                    : 'bg-background hover:border-primary/40',
                )}
              >
                <span className="block text-sm font-medium">{t.name}</span>
                <span className="mt-1 block font-mono text-lg font-semibold">
                  ${(t.amountCents / 100).toFixed(2)}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
        <Button
          onClick={checkout}
          disabled={busy || !config}
          className="self-start"
          data-testid="checkout"
        >
          {busy ? <Loader2 aria-hidden className="animate-spin" /> : <CreditCard aria-hidden />}
          Checkout
        </Button>
        <TurnstileSlot slot={human.container} />
        <p
          className="flex items-start gap-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground"
          data-testid="test-card-hint"
        >
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0 text-brand" />
          <span>
            Test card <strong className="font-mono text-foreground">4242 4242 4242 4242</strong>,
            any future expiry, any CVC. Use <span className="font-mono">4000 0000 0000 0002</span>{' '}
            to see a declined payment.
          </span>
        </p>
        {message && (
          <p role="status" className="text-sm text-muted-foreground" data-testid="payments-message">
            {message}{' '}
            {lastSession && (
              <Link
                href={`/lab/payments/success?session_id=${encodeURIComponent(lastSession)}`}
                className="inline-flex items-center gap-1 font-medium text-brand underline-offset-4 hover:underline"
              >
                View webhook timeline <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            )}
          </p>
        )}
        {session && selectedTier && (
          <CheckoutModal
            sessionId={session.id}
            checkoutUrl={session.url}
            tier={selectedTier}
            send={send}
            onClose={closeCheckout}
          />
        )}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium">Recent orders (anonymized)</h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={loadOrders}
              aria-label="Refresh recent orders"
            >
              <RefreshCw aria-hidden />
            </Button>
          </div>
          <RecentOrders orders={orders} />
        </div>
      </div>
    </LabPanel>
  );
}
