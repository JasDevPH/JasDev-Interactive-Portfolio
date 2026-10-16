'use client';

import { SecurityInspection, TheftSimulation, type TheftStep } from '@jasdev/contracts';
import { Check, KeyRound, Loader2, LogOut, RotateCw, ShieldAlert, UserPlus, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { LabPanel } from '@/components/lab/panel';
import { RequestConsole } from '@/components/lab/request-console';
import { useRequestLog } from '@/components/lab/use-request-log';
import { humanHeader, TurnstileSlot, useTurnstile } from '@/components/turnstile';
import { Button } from '@/components/ui/button';
import { endpoints } from '@/lib/lab/endpoints';
import { cn } from '@/lib/utils';

type Inspection = ReturnType<typeof SecurityInspection.parse>;
type Busy = 'register' | 'inspect' | 'rotate' | 'theft' | 'logout' | null;

// Refresh cookie travels only with credentials: 'include' (HttpOnly, SameSite=Strict, /auth).
const withCookie: RequestInit = { credentials: 'include' };

function randomId(len = 8): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, len * 2);
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export function AuthPanel() {
  const log = useRequestLog();
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [theft, setTheft] = useState<TheftStep[] | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState('');
  const now = useNow(Boolean(inspection));
  const human = useTurnstile('register');
  const { send } = log;

  const inspect = useCallback(
    async (accessToken: string) => {
      const res = await send('GET', `${endpoints.gateway}/lab/security/inspect`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const parsed = SecurityInspection.safeParse(res.body);
      setInspection(parsed.success ? parsed.data : null);
      return res.status;
    },
    [send],
  );

  async function register() {
    setBusy('register');
    setTheft(null);
    const demoEmail = `demo-${randomId(4)}@lab.jasdev.dev`;
    const res = await send<{ accessToken?: string }>('POST', `${endpoints.gateway}/auth/register`, {
      ...withCookie,
      headers: { 'Content-Type': 'application/json', ...humanHeader(await human.getToken()) },
      body: JSON.stringify({ email: demoEmail, password: `Lab-${randomId(10)}` }),
    });
    if (res.ok && res.body.accessToken) {
      setEmail(demoEmail);
      setToken(res.body.accessToken);
      setMessage('Registered a throwaway demo user (auto-deleted after 24h).');
      await inspect(res.body.accessToken);
    } else {
      setMessage(
        res.status === 429
          ? 'Registration rate limit reached; try again later.'
          : res.status === 403
            ? 'Human verification failed; please try again.'
            : 'Registration failed (see console).',
      );
    }
    setBusy(null);
  }

  async function rotate() {
    setBusy('rotate');
    const res = await send<{ accessToken?: string }>(
      'POST',
      `${endpoints.gateway}/auth/refresh`,
      withCookie,
    );
    if (res.ok && res.body.accessToken) {
      setToken(res.body.accessToken);
      setMessage('Refresh token rotated: old one revoked, new access token issued (same family).');
      await inspect(res.body.accessToken);
    } else {
      setMessage('Refresh failed: the session is gone. Register again.');
      setToken(null);
      setInspection(null);
    }
    setBusy(null);
  }

  async function simulateTheft() {
    setBusy('theft');
    const res = await send('POST', `${endpoints.gateway}/auth/lab/simulate-theft`, withCookie);
    const parsed = TheftSimulation.safeParse(res.body);
    if (parsed.success) {
      setTheft(parsed.data.steps);
      setMessage('Reuse detected: the whole token family was revoked.');
      // Prove the still-unexpired access token died with the family.
      if (token) await inspect(token);
      setToken(null);
    } else {
      setMessage('Log in first: there is no session to steal.');
    }
    setBusy(null);
  }

  async function logout() {
    setBusy('logout');
    await send('POST', `${endpoints.gateway}/auth/logout`, withCookie);
    setToken(null);
    setInspection(null);
    setMessage('Logged out: refresh family revoked and cookie cleared.');
    setBusy(null);
  }

  const secondsLeft = inspection
    ? Math.max(0, Math.round((Date.parse(inspection.expiresAt) - now) / 1000))
    : 0;
  const claims = inspection?.claims ?? {};
  const shownClaims = ['sub', 'role', 'fam', 'jti', 'iss', 'aud', 'iat', 'exp'].filter(
    (k) => k in claims,
  );

  return (
    <LabPanel
      id="auth"
      eyebrow="argon2id · JWT · rotating refresh tokens"
      title="Auth & security"
      description={
        <p>
          Register a throwaway user, inspect the 15-minute access token, rotate the HttpOnly refresh
          cookie, then simulate a stolen refresh token: the gateway detects the reuse and revokes
          the whole token family, so even the unexpired access token stops working.
        </p>
      }
      console={<RequestConsole entries={log.entries} onClear={log.clear} />}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={register} disabled={busy !== null} data-testid="register-demo">
            {busy === 'register' ? (
              <Loader2 aria-hidden className="animate-spin" />
            ) : (
              <UserPlus aria-hidden />
            )}
            Register demo user
          </Button>
          <Button
            variant="outline"
            onClick={rotate}
            disabled={busy !== null || !token}
            data-testid="rotate-token"
          >
            {busy === 'rotate' ? (
              <Loader2 aria-hidden className="animate-spin" />
            ) : (
              <RotateCw aria-hidden />
            )}
            Rotate refresh token
          </Button>
          <Button
            variant="outline"
            onClick={simulateTheft}
            disabled={busy !== null || !token}
            data-testid="simulate-theft"
          >
            {busy === 'theft' ? (
              <Loader2 aria-hidden className="animate-spin" />
            ) : (
              <ShieldAlert aria-hidden />
            )}
            Simulate token theft
          </Button>
          <Button variant="ghost" onClick={logout} disabled={busy !== null || !token}>
            <LogOut aria-hidden /> Log out
          </Button>
        </div>
        <TurnstileSlot slot={human.container} />

        {message && (
          <p role="status" className="text-sm text-muted-foreground" data-testid="auth-message">
            {message}
          </p>
        )}

        {inspection && (
          <div className="rounded-xl border bg-background p-4" data-testid="jwt-inspection">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <KeyRound aria-hidden className="size-4 text-brand" /> Access token{' '}
                {email && <span className="font-normal text-muted-foreground">· {email}</span>}
              </p>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 font-mono text-xs',
                  secondsLeft > 60
                    ? 'bg-success/15 text-success'
                    : 'bg-destructive/15 text-destructive',
                )}
                data-testid="jwt-countdown"
                aria-label={`Expires in ${Math.floor(secondsLeft / 60)} minutes ${secondsLeft % 60} seconds`}
              >
                expires in {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
              {shownClaims.map((k) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="break-all">{String(claims[k])}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Security headers on this response
            </p>
            <ul
              className="mt-2 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2"
              data-testid="security-headers"
            >
              {Object.entries(inspection.securityHeaders).map(([h, on]) => (
                <li key={h} className="flex items-center gap-1.5">
                  {on ? (
                    <Check aria-hidden className="size-3.5 text-success" />
                  ) : (
                    <X aria-hidden className="size-3.5 text-destructive" />
                  )}
                  <span className="font-mono">{h}</span>
                  <span className="sr-only">{on ? 'active' : 'missing'}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {theft && (
          <ol
            className="flex flex-col gap-2"
            aria-label="Token theft simulation"
            data-testid="theft-steps"
          >
            {theft.map((s, i) => (
              <li
                key={i}
                className={cn(
                  'rounded-lg border p-3 text-sm',
                  s.actor === 'attacker'
                    ? 'border-destructive/40 bg-destructive/5'
                    : 'bg-background',
                )}
              >
                <span className="font-semibold capitalize">{s.actor}</span>: {s.action}
                <span
                  className={cn(
                    'ml-2 rounded px-1.5 font-mono text-xs',
                    s.status === 200
                      ? 'bg-success/15 text-success'
                      : 'bg-destructive/15 text-destructive',
                  )}
                >
                  {s.status}
                </span>
                <span className="block text-xs text-muted-foreground">{s.result}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </LabPanel>
  );
}
