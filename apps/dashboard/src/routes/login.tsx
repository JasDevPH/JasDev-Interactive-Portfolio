import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { Eye, LayoutDashboard } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { ApiRequestError } from '@/lib/auth';
import { LoginSearch } from '@/lib/search';

export const Route = createFileRoute('/login')({
  validateSearch: LoginSearch,
  beforeLoad: ({ context, search }) => {
    if (context.auth.getSession()?.mode === 'admin') throw redirect({ to: search.redirect ?? '/' });
  },
  component: LoginPage,
});

function message(err: unknown): string {
  if (err instanceof ApiRequestError) {
    if (err.code === 'NOT_ADMIN')
      return 'This account is not an admin. Try the read-only demo instead.';
    if (err.code === 'RATE_LIMITED') return 'Too many attempts. Wait a few minutes and try again.';
    if (err.status === 401) return 'Wrong email or password.';
    return err.message;
  }
  return 'Could not reach the gateway. Is it running?';
}

function LoginPage() {
  const { auth } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await auth.login(String(form.get('email') ?? ''), String(form.get('password') ?? ''));
      await navigate({ to: search.redirect ?? '/' });
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function demo() {
    auth.enterDemo();
    await navigate({ to: '/' });
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm p-6">
        <div className="flex items-center gap-2 text-primary">
          <LayoutDashboard className="size-5" aria-hidden />
          <span className="text-sm font-semibold">JasDev Dashboard</span>
        </div>
        <h1 className="mt-3 text-xl font-semibold tracking-tight">Admin sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Orders, projects, visits and service health. Admin accounts only.
        </p>
        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="username" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>
        <Button variant="outline" className="w-full" onClick={demo}>
          <Eye aria-hidden />
          Explore the read-only demo
        </Button>
      </Card>
    </main>
  );
}
