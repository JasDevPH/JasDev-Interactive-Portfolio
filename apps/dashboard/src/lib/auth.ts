import { ApiError, AuthTokens, User } from '@jasdev/contracts';

export type Session = { mode: 'admin'; user: User } | { mode: 'demo' } | null;
export type Mode = 'admin' | 'demo';

/** A failed API call, carrying the standard `{ error: { code, message } }` fields when present. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }

  static async from(res: Response): Promise<ApiRequestError> {
    const body = ApiError.safeParse(await res.json().catch(() => null));
    return body.success
      ? new ApiRequestError(res.status, body.data.error.code, body.data.error.message)
      : new ApiRequestError(res.status, 'HTTP_ERROR', `Request failed (${res.status})`);
  }
}

const DEMO_FLAG = 'jasdev-dashboard-demo';

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Gateway auth for the dashboard.
 *
 * - The access token lives only in memory (never localStorage), so XSS cannot read a stored token.
 * - The refresh token is the gateway's httpOnly cookie; a reload restores the session through it.
 * - Refreshes are single-flight: the gateway rotates refresh tokens and treats reuse as theft,
 *   so two parallel 401s must share one refresh call, never race two.
 * - Only `admin` users get an admin session; anyone else is signed out again.
 */
export class AuthClient {
  private token: string | null = null;
  private session: Session = null;
  private refreshing: Promise<boolean> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly gatewayUrl: string) {}

  getSession = (): Session => this.session;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setSession(session: Session): void {
    this.session = session;
    for (const l of this.listeners) l();
  }

  private clear(): void {
    this.token = null;
    if (this.session?.mode === 'admin') this.setSession(null);
  }

  /** Called once on boot: resume demo mode or an admin session from the refresh cookie. */
  async restore(): Promise<Session> {
    if (storage()?.getItem(DEMO_FLAG) === '1') {
      this.setSession({ mode: 'demo' });
      return this.session;
    }
    if (await this.refresh()) await this.loadUser().catch(() => this.clear());
    return this.session;
  }

  async login(email: string, password: string): Promise<void> {
    const res = await fetch(`${this.gatewayUrl}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw await ApiRequestError.from(res);
    this.token = AuthTokens.parse(await res.json()).accessToken;
    storage()?.removeItem(DEMO_FLAG);
    await this.loadUser();
  }

  private async loadUser(): Promise<void> {
    const res = await this.fetch('/auth/me');
    if (!res.ok) throw await ApiRequestError.from(res);
    const user = User.parse(await res.json());
    if (user.role !== 'admin') {
      await this.logout();
      throw new ApiRequestError(403, 'NOT_ADMIN', 'This account is not an admin.');
    }
    this.setSession({ mode: 'admin', user });
  }

  /** Rotate the refresh cookie for a new access token. Concurrent callers share one request. */
  refresh(): Promise<boolean> {
    this.refreshing ??= (async () => {
      try {
        const res = await fetch(`${this.gatewayUrl}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) {
          this.clear();
          return false;
        }
        this.token = AuthTokens.parse(await res.json()).accessToken;
        return true;
      } catch {
        this.clear();
        return false;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  /** Authenticated gateway request. A 401 triggers one refresh and one retry. */
  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const send = () => {
      const headers = new Headers(init.headers);
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`);
      return fetch(`${this.gatewayUrl}${path}`, { ...init, headers, credentials: 'include' });
    };
    const res = await send();
    if (res.status !== 401) return res;
    return (await this.refresh()) ? send() : res;
  }

  enterDemo(): void {
    this.token = null;
    storage()?.setItem(DEMO_FLAG, '1');
    this.setSession({ mode: 'demo' });
  }

  async logout(): Promise<void> {
    storage()?.removeItem(DEMO_FLAG);
    if (this.session?.mode !== 'demo') {
      await fetch(`${this.gatewayUrl}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      }).catch(() => undefined);
    }
    this.token = null;
    this.setSession(null);
  }
}
