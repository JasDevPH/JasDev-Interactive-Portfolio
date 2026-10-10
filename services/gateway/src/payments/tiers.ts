import type { TierId } from '@jasdev/contracts';

export type Tier = {
  id: TierId;
  name: string;
  description: string;
  amountCents: number;
  currency: string;
};

/**
 * The only source of prices. Clients send a tier id; the amount is always looked up here,
 * so a tampered request can never change what is charged.
 */
export const TIERS: Readonly<Record<TierId, Tier>> = {
  coffee: {
    id: 'coffee',
    name: 'Buy Jay a coffee',
    description: 'A small thank-you that keeps the demos running.',
    amountCents: 500,
    currency: 'usd',
  },
  lunch: {
    id: 'lunch',
    name: 'Buy Jay lunch',
    description: 'Fuel for the next side project.',
    amountCents: 1500,
    currency: 'usd',
  },
  sponsor: {
    id: 'sponsor',
    name: 'Sponsor a feature',
    description: 'Back a new Lab demo.',
    amountCents: 5000,
    currency: 'usd',
  },
};
