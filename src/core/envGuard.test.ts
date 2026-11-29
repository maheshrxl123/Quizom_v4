import { describe, it, expect } from 'vitest';
import { validateViteEnv } from '../../vite.config';

// Build-time guard (PRD 2.4 / 22.1): a secret-looking name must never start with VITE_.
describe('validateViteEnv build guard', () => {
  it('allows the two browser-safe Supabase variables', () => {
    expect(() =>
      validateViteEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon' }),
    ).not.toThrow();
  });

  it('throws when a secret-looking name starts with VITE_', () => {
    expect(() => validateViteEnv({ VITE_SERVICE_ROLE_KEY: 'x' })).toThrow(/Forbidden secret-like/);
    expect(() => validateViteEnv({ VITE_APP_ENCRYPTION_KEY: 'x' })).toThrow(/Forbidden secret-like/);
    expect(() => validateViteEnv({ VITE_RAZORPAY_SECRET: 'x' })).toThrow(/Forbidden secret-like/);
  });

  it('throws for any other VITE_ variable outside the allowlist', () => {
    expect(() => validateViteEnv({ VITE_SOMETHING_ELSE: 'x' })).toThrow(/Disallowed browser env/);
  });

  it('ignores non-VITE_ variables', () => {
    expect(() => validateViteEnv({ SUPABASE_SERVICE_ROLE_KEY: 'x', APP_ENCRYPTION_KEY: 'y' })).not.toThrow();
  });
});