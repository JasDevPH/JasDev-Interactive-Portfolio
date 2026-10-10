import { createFileRoute, redirect } from '@tanstack/react-router';

/** Entry point linked from the website's Lab: start a read-only visitor session. */
export const Route = createFileRoute('/demo')({
  beforeLoad: ({ context }) => {
    if (context.auth.getSession()?.mode !== 'admin') context.auth.enterDemo();
    throw redirect({ to: '/' });
  },
});
