import { redirect } from 'next/navigation';

/** Checkout's cancel URL lands here; send people back to the payments panel. */
export default function PaymentsCancelled() {
  redirect('/lab#payments');
}
