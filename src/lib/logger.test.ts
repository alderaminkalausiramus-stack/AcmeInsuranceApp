import { describe, it, expect, vi, beforeEach } from 'vitest';

const { addBreadcrumbMock, loggerWarnMock, loggerInfoMock, loggerErrorMock, flushMock } = vi.hoisted(
  () => ({
    addBreadcrumbMock: vi.fn(),
    loggerWarnMock: vi.fn(),
    loggerInfoMock: vi.fn(),
    loggerErrorMock: vi.fn(),
    flushMock: vi.fn().mockResolvedValue(true),
  })
);

vi.mock('@sentry/react', () => ({
  addBreadcrumb: addBreadcrumbMock,
  logger: {
    info: loggerInfoMock,
    warn: loggerWarnMock,
    error: loggerErrorMock,
  },
  flush: flushMock,
}));

import { formatLogEntry, logger, redactPII, REDACTED_VALUE } from './logger';

describe('logger PII/PHI redaction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redacts sensitive customer fields', () => {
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

  it('flushes Sentry immediately after emitting a log', () => {
    logger.warn('High-risk claim loaded for review', { claimId: 'clm-bulk-078956' });

    expect(loggerWarnMock).toHaveBeenCalledWith('High-risk claim loaded for review', {
      claimId: 'clm-bulk-078956',
    });
    expect(flushMock).toHaveBeenCalledTimes(1);
  });
});
