import { describe, expect, it } from 'vitest';

import { ContactRequest } from '../src/index.ts';

const valid = {
  topic: 'project',
  name: 'Ada',
  email: ' Ada@Example.com ',
  message: 'Hello there, nice portfolio!',
};

describe('ContactRequest', () => {
  it('trims and normalizes', () => {
    expect(ContactRequest.parse(valid)).toEqual({
      topic: 'project',
      name: 'Ada',
      email: 'ada@example.com',
      message: 'Hello there, nice portfolio!',
    });
  });

  it('accepts an empty honeypot', () => {
    expect(ContactRequest.safeParse({ ...valid, website: '' }).success).toBe(true);
  });

  it.each([
    ['empty name', { name: '  ' }],
    ['bad email', { email: 'nope' }],
    ['short message', { message: 'hi' }],
    ['huge message', { message: 'x'.repeat(2001) }],
    ['unknown field', { phone: '123' }],
    ['missing topic', { topic: undefined }],
    ['unknown topic', { topic: 'sales' }],
  ])('rejects %s', (_label, override) => {
    expect(ContactRequest.safeParse({ ...valid, ...override }).success).toBe(false);
  });

  it('explains a missing topic in plain words', () => {
    const res = ContactRequest.safeParse({ ...valid, topic: undefined });
    expect(res.success).toBe(false);
    expect(res.error?.issues[0]?.message).toBe('Please choose what this is about');
  });
});
