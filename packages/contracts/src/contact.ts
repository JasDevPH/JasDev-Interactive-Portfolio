import { z } from 'zod';

/** What a contact-form message is about (redesign brief Q19). */
export const CONTACT_TOPICS = ['project', 'job', 'other'] as const;
export const ContactTopic = z.enum(CONTACT_TOPICS, {
  error: 'Please choose what this is about',
});
export type ContactTopic = z.infer<typeof ContactTopic>;

export const CONTACT_TOPIC_LABELS: Record<ContactTopic, string> = {
  project: 'Project inquiry',
  job: 'Job opportunity',
  other: 'Something else',
};

/**
 * Body of `POST /contact`. `website` is a honeypot: real visitors never see or fill it, so a
 * non-empty value marks a bot (accepted with 202 but silently dropped).
 */
export const ContactRequest = z.strictObject({
  topic: ContactTopic,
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
