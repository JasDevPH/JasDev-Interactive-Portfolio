# Local Stripe webhooks with Webhook Relay

Stripe has to reach the gateway's `POST /webhooks/stripe` endpoint. Locally that endpoint is
`http://localhost:4000`, which Stripe can't reach, so **Webhook Relay** gives you a public URL
and forwards each delivery to your machine. It keeps the method, headers and raw body intact,
so the gateway still verifies the `Stripe-Signature` against the exact bytes Stripe signed.

> **Test mode only.** The gateway refuses to start with an `sk_live_…`/`rk_live_…` key.

## 1. Stripe test keys

1. Stripe Dashboard → toggle **Test mode** → **Developers → API keys**.
2. Copy the **Secret key** (`sk_test_…`) into `.env` as `STRIPE_SECRET_KEY`.

## 2. Forward webhooks (pick one)

### Option A: CLI (gateway running locally or in Docker on :4000)

```sh
relay login                      # or: export RELAY_KEY=... RELAY_SECRET=...
relay forward -b stripe-portfolio http://localhost:4000/webhooks/stripe
```

The command prints a public input URL like `https://my.webhookrelay.com/v1/webhooks/<id>`.

### Option B: Docker agent (no CLI; `stripe` compose profile)

1. In <https://my.webhookrelay.com/tokens>, create an access token. Put the key and secret in
   `.env` as `RELAY_KEY` / `RELAY_SECRET` (and `RELAY_BUCKET=stripe-portfolio`).
2. In <https://my.webhookrelay.com/buckets>, create bucket `stripe-portfolio` and add an
   **internal output** with destination `http://gateway:4000/webhooks/stripe`.
3. Start everything:
   ```sh
   docker compose -f infra/docker-compose.yml --env-file .env --profile gateway --profile stripe up -d --build
   ```
4. Copy the bucket's public **input URL** from the dashboard.

## 3. Register the endpoint in Stripe

1. Stripe Dashboard (test mode) → **Developers → Webhooks → Add endpoint**.
2. Endpoint URL: the Webhook Relay input URL from step 2.
3. Events: `checkout.session.completed` and `payment_intent.payment_failed`.
4. Open the endpoint → **Signing secret** → reveal → copy `whsec_…` into `.env` as
   `STRIPE_WEBHOOK_SECRET`.
5. Restart the gateway so it picks up the new env (`make gateway`, or restart `pnpm --filter gateway dev`).

## 4. Pay and verify

```sh
curl -s -X POST http://localhost:4000/payments/checkout-session \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $(node -e "console.log(crypto.randomUUID())")" \
  -d '{"tier":"coffee"}'
```

Open the returned `url`. Pay with card **4242 4242 4242 4242**, any future expiry, any CVC and any postcode. Then check:

| Check                          | Where                                                             |
| ------------------------------ | ----------------------------------------------------------------- |
| The delivery shows up          | Webhook Relay dashboard → bucket → logs                           |
| `signature verified` is logged | `docker logs -f jasdev-gateway-1` (or the `pnpm dev` terminal)    |
| The order appears              | `curl -s http://localhost:4000/payments/orders/recent`            |
| The timeline shows the event   | `curl -s http://localhost:4000/lab/payments/timeline/<sessionId>` |

**Idempotency:** in Stripe, open the event and click **Resend**. The gateway answers
`{"received":true,"duplicate":true}` and logs `duplicate stripe event ignored`. The order
isn't changed a second time.

**Failure path (optional):** pay with **4000 0000 0000 0002** (card declined). The
`payment_intent.payment_failed` event marks a pending order `failed`. A paid order is never
downgraded.

## Troubleshooting

- **400 `Invalid Stripe signature`:** `STRIPE_WEBHOOK_SECRET` doesn't match the endpoint's signing secret, or the gateway wasn't restarted after you changed it.
- **503 on checkout:** `STRIPE_SECRET_KEY` is missing or invalid (the placeholder `sk_test_replace_me` gives this), or Stripe is unreachable.
- **Nothing arrives:** check the bucket output destination (`http://gateway:4000/...` for the Docker agent, `http://localhost:4000/...` for the CLI) and that the agent container is running.
