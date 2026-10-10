# ADR 0003: Simulated Stripe mode for the payments showcase

- **Status:** Accepted
- **Date:** 2026-10-10

## Context

The build plan assumed real Stripe Checkout in test mode, for local use and for the production Lab.
The project owner can't open a Stripe account: signup isn't available to them. They do have a
**Webhook Relay** account. Without a Stripe account, the Phase 9 Lab checkout and the Phase 12
production payment couldn't run at all.

## Decision

Add `PAYMENTS_MODE` with two values:

- **`simulated` (default):** the gateway creates sessions locally (`cs_test_sim…`) and serves a
  test checkout page labelled "no real payment". Its **Pay** and **Decline** buttons build
  Stripe-format events (`checkout.session.completed`, `payment_intent.payment_failed`), sign them
  with Stripe's own algorithm (`stripe.webhooks.generateTestHeaderString`, using a self-generated
  `whsec_…` secret), and POST them to `SIMULATED_WEBHOOK_URL`. That is normally the Webhook Relay
  input URL, which forwards back to `/webhooks/stripe`. **Resend** replays the identical event id
  to demonstrate idempotency.
- **`stripe`:** the original real Stripe Checkout integration, enabled by adding an `sk_test_` key.

Everything after the webhook arrives is shared: raw-body signature verification, event-id
storage with `ON CONFLICT DO NOTHING`, and the order state machine. Only the event's origin
differs, so the security properties shown in the Lab are real in both modes.

Guardrails:

- Live keys are refused in **every** mode.
- When `SIMULATED_WEBHOOK_URL` is empty, delivery goes to loopback. The target is never taken from request headers, so there's no SSRF.
- The simulated routes aren't mounted in `stripe` mode.
- `GET /payments/tiers` exposes the mode, so the UI can always show a "Simulated" badge.

## Alternatives considered

- **Switch to PayMongo** (a Philippines provider): real hosted checkout, but it means rewriting the
  provider and webhook verification, and test-key availability without business verification
  was unconfirmed.
- **Webhook simulator script only:** covers local testing, but leaves the Lab checkout and the
  production payment permanently blocked.

## Consequences

- The production Lab demonstrates the full payment and webhook flow without anyone needing a payment account.
- The checkout page itself is the gateway's, not Stripe's. That's disclosed on the page and in the UI.
- Anyone can "pay" a simulated order. That's acceptable because no money or goods are involved, and the checkout rate limit and the Phase 13 Turnstile still apply.
- Switching to real Stripe later is a configuration change: set `PAYMENTS_MODE=stripe`, a key and the endpoint secret.
