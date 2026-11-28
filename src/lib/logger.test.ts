import { describe, it, expect } from 'vitest';
import { formatLogEntry, redactPII, REDACTED_VALUE } from './logger';

describe('logger PII/PHI redaction', () => {
  it('redacts top-level sensitive customer fields', () => {
    const result = redactPII({
      claimId: 'clm-1009',
      claimNumber: 'CLM-2026-8902',
      name: 'Maya Okafor',
      email: 'maya.okafor@example.com',
      phone: '+1 (206) 555-1146',
      address: '194 Riverside Pkwy, Seattle, WA 98101',
    }) as Record<string, unknown>;

    expect(result.claimId).toBe('clm-1009');
    expect(result.claimNumber).toBe('CLM-2026-8902');
    expect(result.name).toBe(REDACTED_VALUE);
    expect(result.email).toBe(REDACTED_VALUE);
    expect(result.phone).toBe(REDACTED_VALUE);
    expect(result.address).toBe(REDACTED_VALUE);
  });

  it('redacts email and policy patterns inside log messages', () => {
    const entry = formatLogEntry(
      'error',
      'Failed to sync claim for maya.okafor@example.com (POL-HLT-20374)',
      { claimId: 'clm-1009' }
    );

    expect(entry.message).not.toContain('maya.okafor@example.com');
    expect(entry.message).not.toContain('POL-HLT-20374');
    expect(entry.context?.claimId).toBe('clm-1009');
  });
});
