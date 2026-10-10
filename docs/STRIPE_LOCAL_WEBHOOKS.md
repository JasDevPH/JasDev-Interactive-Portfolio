# Payments: local webhooks with Webhook Relay

The gateway's payments showcase runs in one of two modes (`PAYMENTS_MODE` in `.env`):

| Mode                  | Needs                                   | Checkout page                                               | Webhooks                                                                         |
| --------------------- | --------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `simulated` (default) | Only a Webhook Relay account (optional) | Served by the gateway, clearly labelled **no real payment** | Stripe-format events, **signed exactly like Stripe**, sent through Webhook Relay |
| `stripe`              | A Stripe account (test mode)            | Real Stripe Checkout                                        | Sent by Stripe through Webhook Relay                                             |

In both modes the **same** `POST /webhooks/stripe` code verifies the signature against the raw
body, stores the event id, and ignores duplicates. Only the event's source differs.

> **Test mode only.** The gateway refuses to start with an `sk_live_…`/`rk_live_…` key, in every mode.

---

## A. Simulated mode with Webhook Relay (no Stripe account)

### 1. Signing secret

Without a Stripe dashboard, you generate the webhook signing secret yourself:

```sh
node -e "console.log('whsec_'+require('crypto').randomBytes(24).toString('base64url'))"
```

Put it in `.env` as `STRIPE_WEBHOOK_SECRET`, and set `PAYMENTS_MODE=simulated`. `STRIPE_SECRET_KEY` stays empty.

### 2. Start Webhook Relay forwarding to the gateway

Install the CLI once (Windows PowerShell; see webhookrelay.com/docs/installation/cli for macOS/Linux):

```powershell
iwr https://my.webhookrelay.com/webhookrelay/downloads/install-cli.ps1 -useb | iex
```

Create a **standalone token** (key + secret) at <https://my.webhookrelay.com/tokens>. The `sk-whrm-…`
"API Key" on the dashboard home page is a different credential and does not work with `relay login`.

```sh
relay login -k <token-key> -s <token-secret>
relay forward --bucket stripe-portfolio http://localhost:4000/webhooks/stripe
```

It prints `Listening on https://<id>.hooks.webhookrelay.com`. Copy that URL into `.env` as
`SIMULATED_WEBHOOK_URL`, and keep the `relay forward` window open (it is the agent that delivers
to your machine; each delivery is logged as `webhook forwarded ... status: 200 OK`).

### 3. Start the stack

```sh
make up && make gateway          # gateway container on :4000 (picks up the new .env)
```

### 4. Pay on the test checkout page

```sh
curl -s -X POST http://localhost:4000/payments/checkout-session \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $(node -e "console.log(crypto.randomUUID())")" \
  -d '{"tier":"coffee"}'
```

Open the returned `url` (`http://localhost:4000/payments/simulated-checkout/cs_test_sim…`) and
click **Pay with 4242 4242 4242 4242**. The gateway signs a `checkout.session.completed`
event and sends it to your Relay URL. Relay forwards it to `/webhooks/stripe`, where it's verified and processed.

| Check                          | Where                                                             |
| ------------------------------ | ----------------------------------------------------------------- |
| Delivery shows up              | Webhook Relay dashboard → bucket `stripe-portfolio` → logs        |
| `signature verified` is logged | `docker logs jasdev-gateway-1 \| grep "signature verified"`       |
| Order is `paid`                | `curl -s http://localhost:4000/payments/orders/recent`            |
| Timeline has the event         | `curl -s http://localhost:4000/lab/payments/timeline/<sessionId>` |

**Idempotency:** on the result page, click **Resend the same event**. The same event id goes
through Relay again. The gateway answers `duplicate: true`, logs `duplicate stripe event
ignored`, and the page shows "(duplicate, ignored by the gateway)".

**Failure path:** start a new checkout and click **Decline with 4000 0000 0000 0002**. A
`payment_intent.payment_failed` event marks the order `failed`.

> Leaving `SIMULATED_WEBHOOK_URL` empty sends the signed events straight back to the gateway over
> loopback, which is handy offline. It just skips Relay.

---

## B. Real Stripe test mode (if you get a Stripe account later)

1. Stripe Dashboard → **Test mode** → **Developers → API keys** → copy `sk_test_…` into `.env`
   as `STRIPE_SECRET_KEY`. Set `PAYMENTS_MODE=stripe`.
2. Run `relay forward -b stripe-portfolio http://localhost:4000/webhooks/stripe` and copy the input URL.
3. Stripe → **Developers → Webhooks → Add endpoint**: use the Relay input URL. Events:
   `checkout.session.completed`, `payment_intent.payment_failed`.
4. Copy the endpoint's signing secret (`whsec_…`) into `.env` as `STRIPE_WEBHOOK_SECRET`.
5. Run `make gateway`, create a checkout (same curl as above), and pay on Stripe's page with
   **4242 4242 4242 4242** (any future expiry, any CVC).
6. Same checks as above. For idempotency, use **Resend** on the event in the Stripe Dashboard.

### Docker agent instead of the CLI (`stripe` compose profile)

1. Create an access token at <https://my.webhookrelay.com/tokens>. Set `RELAY_KEY`, `RELAY_SECRET` and
   `RELAY_BUCKET` in `.env`.
2. In the bucket, add an **internal output** to `http://gateway:4000/webhooks/stripe`.
3. `docker compose -f infra/docker-compose.yml --env-file .env --profile gateway --profile stripe up -d --build`

---

## Troubleshooting

- **400 `Invalid Stripe signature`:** `STRIPE_WEBHOOK_SECRET` doesn't match the signer (Stripe's endpoint secret, or your generated one), or the gateway wasn't restarted after you changed `.env`.
- **Result page says `unreachable`:** `SIMULATED_WEBHOOK_URL` is wrong, or the container can't reach the internet.
- **Relay shows the delivery but the gateway doesn't:** `relay forward` must be running and pointed at `http://localhost:4000/webhooks/stripe`.
- **503 on checkout in stripe mode:** `STRIPE_SECRET_KEY` is missing or invalid.
