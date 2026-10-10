import type { Metadata } from 'next';

import { PaymentTimelineView } from '@/components/lab/payment-timeline';
import { Container } from '@/components/section';

export const metadata: Metadata = {
  title: 'Payment result',
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const SESSION_RE = /^cs_test_[A-Za-z0-9]{1,255}$/;

export default async function PaymentSuccessPage({ searchParams }: Props) {
  const raw = (await searchParams).session_id;
  const value = Array.isArray(raw) ? raw[0] : raw;
  const sessionId = value && SESSION_RE.test(value) ? value : null;

  return (
    <Container className="py-14 sm:py-20">
      <p className="text-sm font-medium text-primary">Lab · Payments</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Payment result</h1>
      <div className="mt-8">
        {sessionId ? (
          <PaymentTimelineView sessionId={sessionId} />
        ) : (
          <p className="text-muted-foreground">Missing or invalid checkout session.</p>
        )}
      </div>
    </Container>
  );
}
