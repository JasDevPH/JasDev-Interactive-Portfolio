import { z } from 'zod';

/**
 * Body of `POST /contact`. `website` is a honeypot: real visitors never see or fill it, so a
 * non-empty value marks a bot (accepted with 202 but silently dropped).
 */
export const ContactRequest = z.strictObject({
  name: z.string().trim().min(1, 'Please enter your name').max(100),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email('Please enter a valid email')),
  message: z
    .string()
    .trim()
    .min(10, 'Please write at least 10 characters')
    .max(2000, 'Please keep it under 2000 characters'),
  website: z.string().max(200).optional(),
});
export type ContactRequest = z.output<typeof ContactRequest>;
