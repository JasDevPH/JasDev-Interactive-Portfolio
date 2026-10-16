import { z } from 'zod';

const csv = z
  .string()
  .transform((s) =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

const intFromString = (min: number, max: number) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    GATEWAY_PORT: intFromString(1, 65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.url().refine((u) => /^postgres(ql)?:\/\//.test(u), 'must be a postgres:// URL'),
    REDIS_URL: z
      .url()
      .refine((u) => /^rediss?:\/\//.test(u), 'must be a redis:// or rediss:// URL'),
    CORS_ORIGINS: csv,
    RATE_LIMIT_WINDOW_SECONDS: intFromString(1, 86_400).default(60),
    // Global per-IP ceiling. 120/min leaves room for a visitor exploring the Lab (each page load
    // makes several calls); strict per-feature limits (login, checkout, Lab demo) sit on top.
    RATE_LIMIT_MAX: intFromString(1, 100_000).default(120),
    JSON_BODY_LIMIT: z
      .string()
      .regex(/^\d+(b|kb|mb)$/, 'e.g. 100kb')
      .default('100kb'),
    /** Express "trust proxy" hops; 0 locally, 1 behind a single load balancer in prod. */
    TRUST_PROXY: intFromString(0, 10).default(0),

    // ---- Auth (Phase 4) ----
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_ACCESS_TTL_SECONDS: intFromString(60, 3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: intFromString(1, 30).default(7),
    /** Optional cookie Domain for cross-subdomain auth in prod; empty = host-only cookie. */
    COOKIE_DOMAIN: z.string().trim().default(''),
    /**
     * Strict when the frontends share the API's site (localhost, or one custom domain). `none`
     * when they are on other sites (e.g. *.vercel.app -> *.up.railway.app); CSRF is then blocked
     * by the CORS allowlist, which rejects requests from any other Origin before the route runs.
     */
    COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('strict'),
    /** Partitioned (CHIPS): the cross-site cookie is keyed to the frontend site that set it. */
    COOKIE_PARTITIONED: z.enum(['true', 'false']).default('false'),
    LOGIN_RATE_LIMIT_MAX: intFromString(1, 1000).default(5),
    LOGIN_RATE_LIMIT_WINDOW_SECONDS: intFromString(1, 86_400).default(900),
    REGISTER_RATE_LIMIT_MAX: intFromString(1, 1000).default(10),
    REGISTER_RATE_LIMIT_WINDOW_SECONDS: intFromString(1, 86_400).default(3600),
    DEMO_USER_TTL_HOURS: intFromString(1, 720).default(24),
    PURGE_INTERVAL_MINUTES: intFromString(1, 1440).default(15),
    /** Nightly cleanup of Lab payment data: the UTC hour it runs (18 = 02:00 Manila). */
    NIGHTLY_CLEANUP_HOUR_UTC: intFromString(0, 23).default(18),
    /** Days to keep test-mode orders and webhook event ids. */
    DEMO_PAYMENT_RETENTION_DAYS: intFromString(1, 3650).default(30),

    // ---- Payments (Phase 5): Stripe TEST MODE ONLY, or a built-in simulation ----
    /**
     * simulated: no Stripe account needed. The gateway serves its own test checkout page and
     *            sends Stripe-signed webhooks (optionally through Webhook Relay).
     * stripe:    real Stripe Checkout in test mode (needs an sk_test_ key).
     */
    PAYMENTS_MODE: z.enum(['simulated', 'stripe']).default('simulated'),
    STRIPE_SECRET_KEY: z.string().trim().default(''),
    STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_/, 'must start with whsec_'),
    STRIPE_SUCCESS_URL: z.url(),
    STRIPE_CANCEL_URL: z.url(),
    CHECKOUT_RATE_LIMIT_MAX: intFromString(1, 1000).default(10),
    CHECKOUT_RATE_LIMIT_WINDOW_SECONDS: intFromString(1, 86_400).default(600),
    /** Public base URL of this gateway (used for the simulated checkout page links). */
    GATEWAY_PUBLIC_URL: z.url().default('http://localhost:4000'),
    /**
     * Where the simulator delivers its signed webhooks, e.g. your Webhook Relay input URL.
     * Empty = straight back to this gateway over loopback.
     */
    SIMULATED_WEBHOOK_URL: z.union([z.literal(''), z.url()]).default(''),

    // ---- Contact form (Phase 8) ----
    CONTACT_RATE_LIMIT_MAX: intFromString(1, 1000).default(5),
    CONTACT_RATE_LIMIT_WINDOW_SECONDS: intFromString(1, 86_400).default(3600),
    /**
     * Shared with the web app's Server Action. Only requests carrying it may pass the
     * visitor's IP in X-Client-Ip (for per-visitor rate limits). Empty = feature off.
     */
    WEB_SERVICE_KEY: z
      .union([z.literal(''), z.string().min(32, 'must be at least 32 characters')])
      .default(''),

    // ---- Observability (Phase 13) ----
    /** Sentry project DSN. Empty = error tracking off. */
    SENTRY_DSN: z.string().trim().default(''),
    /** Release tag for Sentry; Railway provides the deployed commit. */
    RAILWAY_GIT_COMMIT_SHA: z.string().trim().default(''),

    // ---- Abuse protection (Phase 13) ----
    /** Cloudflare Turnstile secret for register, contact and checkout. Empty = check off. */
    TURNSTILE_SECRET_KEY: z.string().trim().default(''),

    // ---- Email: contact notifications + the dashboard inbox (Resend) ----
    /** Full-access key (inboxes reject sending-only keys). Empty = email features off. */
    RESEND_API_KEY: z.string().trim().default(''),
    RESEND_API_URL: z.url().default('https://api.resend.com'),
    /** The Resend Inbox behind CONTACT_INBOX_ADDRESS; replies to visitors are sent from it. */
    RESEND_INBOX_ID: z.string().trim().default(''),
    CONTACT_INBOX_ADDRESS: z.union([z.literal(''), z.email()]).default(''),
    /** Where new inquiries and visitor replies are announced (the site owner). */
    CONTACT_NOTIFY_EMAIL: z.union([z.literal(''), z.email()]).default(''),
    /** Signing secret of the Resend webhook that reports received emails. */
    RESEND_WEBHOOK_SECRET: z.union([z.literal(''), z.string().regex(/^whsec_/)]).default(''),
    /** Linked from notification emails ("Reply in the dashboard"). */
    DASHBOARD_URL: z.url().default('http://localhost:5173'),

    // ---- Lab (Phase 9) ----
    /** Internal catalog URL; the gateway forwards privileged Lab actions (cache invalidation). */
    CATALOG_URL: z.url().default('http://localhost:8000'),
    CATALOG_SERVICE_API_KEY: z.string().default(''),
    /** Next.js on-demand revalidation endpoint, called after admin catalog writes. */
    WEB_REVALIDATE_URL: z.union([z.literal(''), z.url()]).default(''),
  })
  .superRefine((e, ctx) => {
    const key = e.STRIPE_SECRET_KEY;
    if (/^(sk|rk)_live_/.test(key)) {
      // Refused in every mode: this project never touches real money.
      ctx.addIssue({
        code: 'custom',
        path: ['STRIPE_SECRET_KEY'],
        message: 'live Stripe keys are refused: this demo runs in test mode only',
      });
    } else if (key && !/^(sk|rk)_test_/.test(key)) {
      ctx.addIssue({
        code: 'custom',
        path: ['STRIPE_SECRET_KEY'],
        message: 'must be a Stripe test key (sk_test_... or rk_test_...)',
      });
    } else if (e.PAYMENTS_MODE === 'stripe' && !key) {
      ctx.addIssue({
        code: 'custom',
        path: ['STRIPE_SECRET_KEY'],
        message: 'required when PAYMENTS_MODE=stripe',
      });
    }
    if (e.NODE_ENV === 'production' && /^change-me/i.test(e.JWT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'placeholder secret is not allowed in production',
      });
    }
  });

export type Config = {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  logLevel: string;
  databaseUrl: string;
  redisUrl: string;
  corsOrigins: string[];
  rateLimit: { windowSeconds: number; max: number; keyPrefix: string };
  jsonBodyLimit: string;
  trustProxy: number;
  auth: {
    jwtSecret: string;
    accessTtlSeconds: number;
    refreshTtlDays: number;
    cookieDomain: string | undefined;
    cookieSameSite: 'strict' | 'lax' | 'none';
    cookiePartitioned: boolean;
    loginRateLimit: { windowSeconds: number; max: number };
    registerRateLimit: { windowSeconds: number; max: number };
  };
  purge: {
    demoUserTtlHours: number;
    intervalMinutes: number;
    nightlyHourUtc: number;
    paymentRetentionDays: number;
  };
  contact: { rateLimit: { windowSeconds: number; max: number }; webServiceKey: string | undefined };
  catalog: { url: string; serviceKey: string | undefined };
  webRevalidateUrl: string | undefined;
  sentry: { dsn: string | undefined; release: string | undefined };
  /** Turnstile secret; undefined = human verification off. */
  turnstileSecret: string | undefined;
  /** undefined when RESEND_API_KEY, RESEND_INBOX_ID or CONTACT_INBOX_ADDRESS is missing. */
  email: EmailConfig | undefined;
  stripe: {
    mode: 'simulated' | 'stripe';
    secretKey: string;
    gatewayPublicUrl: string;
    simulatedWebhookUrl: string | undefined;
    webhookSecret: string;
    successUrl: string;
    cancelUrl: string;
    checkoutRateLimit: { windowSeconds: number; max: number };
  };
};

export type EmailConfig = {
  apiKey: string;
  apiUrl: string;
  inboxId: string;
  inboxAddress: string;
  notifyTo: string | undefined;
  webhookSecret: string | undefined;
  dashboardUrl: string;
};

export class ConfigError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid environment configuration:\n  - ${issues.join('\n  - ')}`);
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

/**
 * Parse and validate the environment once at boot. Throws ConfigError listing every bad
 * key (never the values, which may be secrets).
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(
      parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  const e = parsed.data;
  return {
    nodeEnv: e.NODE_ENV,
    port: e.GATEWAY_PORT,
    logLevel: e.LOG_LEVEL,
    databaseUrl: e.DATABASE_URL,
    redisUrl: e.REDIS_URL,
    corsOrigins: e.CORS_ORIGINS,
    rateLimit: {
      windowSeconds: e.RATE_LIMIT_WINDOW_SECONDS,
      max: e.RATE_LIMIT_MAX,
      keyPrefix: 'rl:gateway',
    },
    jsonBodyLimit: e.JSON_BODY_LIMIT,
    trustProxy: e.TRUST_PROXY,
    auth: {
      jwtSecret: e.JWT_SECRET,
      accessTtlSeconds: e.JWT_ACCESS_TTL_SECONDS,
      refreshTtlDays: e.REFRESH_TOKEN_TTL_DAYS,
      cookieDomain: e.COOKIE_DOMAIN || undefined,
      cookieSameSite: e.COOKIE_SAMESITE,
      cookiePartitioned: e.COOKIE_PARTITIONED === 'true',
      loginRateLimit: {
        windowSeconds: e.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
        max: e.LOGIN_RATE_LIMIT_MAX,
      },
      registerRateLimit: {
        windowSeconds: e.REGISTER_RATE_LIMIT_WINDOW_SECONDS,
        max: e.REGISTER_RATE_LIMIT_MAX,
      },
    },
    purge: {
      demoUserTtlHours: e.DEMO_USER_TTL_HOURS,
      intervalMinutes: e.PURGE_INTERVAL_MINUTES,
      nightlyHourUtc: e.NIGHTLY_CLEANUP_HOUR_UTC,
      paymentRetentionDays: e.DEMO_PAYMENT_RETENTION_DAYS,
    },
    contact: {
      rateLimit: {
        windowSeconds: e.CONTACT_RATE_LIMIT_WINDOW_SECONDS,
        max: e.CONTACT_RATE_LIMIT_MAX,
      },
      webServiceKey: e.WEB_SERVICE_KEY || undefined,
    },
    webRevalidateUrl: e.WEB_REVALIDATE_URL || undefined,
    turnstileSecret: e.TURNSTILE_SECRET_KEY || undefined,
    sentry: {
      dsn: e.SENTRY_DSN || undefined,
      release: e.RAILWAY_GIT_COMMIT_SHA || undefined,
    },
    email:
      e.RESEND_API_KEY && e.RESEND_INBOX_ID && e.CONTACT_INBOX_ADDRESS
        ? {
            apiKey: e.RESEND_API_KEY,
            apiUrl: e.RESEND_API_URL.replace(/\/+$/, ''),
            inboxId: e.RESEND_INBOX_ID,
            inboxAddress: e.CONTACT_INBOX_ADDRESS.toLowerCase(),
            notifyTo: e.CONTACT_NOTIFY_EMAIL || undefined,
            webhookSecret: e.RESEND_WEBHOOK_SECRET || undefined,
            dashboardUrl: e.DASHBOARD_URL.replace(/\/+$/, ''),
          }
        : undefined,
    catalog: {
      url: e.CATALOG_URL.replace(/\/+$/, ''),
      serviceKey: e.CATALOG_SERVICE_API_KEY || undefined,
    },
    stripe: {
      mode: e.PAYMENTS_MODE,
      secretKey: e.STRIPE_SECRET_KEY,
      gatewayPublicUrl: e.GATEWAY_PUBLIC_URL,
      simulatedWebhookUrl: e.SIMULATED_WEBHOOK_URL || undefined,
      webhookSecret: e.STRIPE_WEBHOOK_SECRET,
      successUrl: e.STRIPE_SUCCESS_URL,
      cancelUrl: e.STRIPE_CANCEL_URL,
      checkoutRateLimit: {
        windowSeconds: e.CHECKOUT_RATE_LIMIT_WINDOW_SECONDS,
        max: e.CHECKOUT_RATE_LIMIT_MAX,
      },
    },
  };
}
