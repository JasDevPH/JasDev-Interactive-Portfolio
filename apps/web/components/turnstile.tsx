'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Cloudflare Turnstile (privacy-friendly CAPTCHA). The widget runs in "interaction-only"
 * mode, so most visitors never see it; it shows a checkbox only when Cloudflare wants one.
 * Tokens are single-use: take one with getToken() for each request, and the widget resets
 * itself for the next. Without NEXT_PUBLIC_TURNSTILE_SITE_KEY it renders nothing and
 * getToken() resolves to undefined (local development; the gateway check is off too).
 */

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TOKEN_TIMEOUT_MS = 15_000;

type RenderOptions = {
  sitekey: string;
  action?: string;
  theme?: 'auto' | 'light' | 'dark';
  size?: 'normal' | 'flexible' | 'compact';
  appearance?: 'always' | 'execute' | 'interaction-only';
  'response-field'?: boolean;
  'response-field-name'?: string;
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => boolean | void;
};

type TurnstileApi = {
  render: (el: HTMLElement, options: RenderOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile'));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('turnstile script failed to load'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export const turnstileEnabled = SITE_KEY !== '';

/** The gateway reads the token from this header (HEADERS.turnstileToken). */
export function humanHeader(token: string | undefined): Record<string, string> {
  return token ? { 'X-Turnstile-Token': token } : {};
}

export function useTurnstile(action: string, { responseField = false } = {}) {
  // Callback ref: the slot may mount after the first render (e.g. once data has loaded).
  const [el, container] = useState<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiters = useRef<((t: string | undefined) => void)[]>([]);

  const settle = useCallback((value: string | undefined) => {
    for (const resolve of waiters.current.splice(0)) resolve(value);
  }, []);

  useEffect(() => {
    if (!turnstileEnabled || !el) return;
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled) return;
        widgetId.current = api.render(el, {
          sitekey: SITE_KEY,
          action,
          theme: 'dark',
          size: 'flexible',
          appearance: 'interaction-only',
          'response-field': responseField,
          callback: (t) => {
            token.current = t;
            settle(t);
          },
          'expired-callback': () => {
            token.current = null;
          },
          'error-callback': () => {
            token.current = null;
            settle(undefined);
          },
        });
      })
      .catch(() => settle(undefined));
    return () => {
      cancelled = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [el, action, responseField, settle]);

  /** Fresh widget for the next submission (tokens are single-use). */
  const reset = useCallback(() => {
    token.current = null;
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }, []);

  /** The current token (waiting for the challenge if needed); the widget then resets. */
  const getToken = useCallback(async (): Promise<string | undefined> => {
    if (!turnstileEnabled) return undefined;
    const ready =
      token.current ??
      (await new Promise<string | undefined>((resolve) => {
        waiters.current.push(resolve);
        setTimeout(() => resolve(undefined), TOKEN_TIMEOUT_MS);
      }));
    reset();
    return ready;
  }, [reset]);

  return { container, getToken, reset };
}

/** Where the widget renders (empty, zero-height unless Cloudflare asks for interaction). */
export function TurnstileSlot({
  slot,
  className,
}: {
  slot: (el: HTMLDivElement | null) => void;
  className?: string;
}) {
  if (!turnstileEnabled) return null;
  return <div ref={slot} className={className} data-testid="turnstile" />;
}
