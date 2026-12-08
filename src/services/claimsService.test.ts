import { describe, it, expect, vi, beforeEach } from 'vitest';

const { rpcMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    rpc: rpcMock,
  },
}));

import { fetchDashboardSummary, isAbortLikeError } from './claimsService';

const SAMPLE_RAW_SUMMARY = {
  totalClaims: 90001,
  totalClaimed: '1147062370',
  totalDisbursed: '330612342',
  pending: 26999,
  inReview: 17999,
  needsInfo: 9002,
  approved: 27001,
  denied: 9000,
  highRisk: 26995,
  urgent: 18009,
  byCategory: {
    auto: { count: 30002, amount: '382328620' },
    property: { count: 30000, amount: '382466720' },
    health: { count: 29999, amount: '382267030' },
  },
  monthlySeries: [
    {
      sortKey: '2026-11',
      label: 'Nov 26',
      claims: 5021,
      claimedAmount: '64384468',
      disbursed: '18176547',
    },
  ],
};

function makeRpcResponse(result: { data: unknown; error: { message: string } | null }) {
  const promise = Promise.resolve(result);
  return Object.assign(promise, {
    abortSignal: vi.fn().mockReturnValue(promise),
  });
}

describe('fetchDashboardSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('retries once on a transient network error and normalizes numeric fields', async () => {
    rpcMock
      .mockReturnValueOnce(
        makeRpcResponse({
          data: null,
          error: { message: 'TypeError: Failed to fetch (example.supabase.co)' },
        })
      )
      .mockReturnValueOnce(
        makeRpcResponse({
          data: SAMPLE_RAW_SUMMARY,
          error: null,
        })
      );

    const summary = await fetchDashboardSummary({ retryDelayMs: 1 });

    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(rpcMock).toHaveBeenCalledWith('get_dashboard_summary');
    expect(summary.totalClaims).toBe(90001);
    expect(summary.totalClaimed).toBe(1147062370);
    expect(summary.totalDisbursed).toBe(330612342);
    expect(summary.byCategory.auto.amount).toBe(382328620);
    expect(summary.monthlySeries[0].claimedAmount).toBe(64384468);
  });

  it('does not retry on permission errors', async () => {
    rpcMock.mockReturnValueOnce(
      makeRpcResponse({
        data: null,
        error: { message: 'permission denied for function get_dashboard_summary' },
      })
    );

    await expect(fetchDashboardSummary({ retryDelayMs: 1 })).rejects.toThrow(
      'Failed to fetch dashboard summary from Supabase: permission denied for function get_dashboard_summary'
    );
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it('throws an AbortError without retrying when aborted via AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();

    let caught: unknown;
    try {
      await fetchDashboardSummary({ signal: controller.signal, retryDelayMs: 1 });
    } catch (err) {
      caught = err;
    }

    expect(isAbortLikeError(caught)).toBe(true);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('treats Supabase abort error responses as AbortError without retrying', async () => {
    const controller = new AbortController();
    rpcMock.mockReturnValueOnce(
      makeRpcResponse({
        data: null,
        error: { message: 'AbortError: signal is aborted without reason' },
      })
    );

    let caught: unknown;
    try {
      await fetchDashboardSummary({ signal: controller.signal, retryDelayMs: 1 });
    } catch (err) {
      caught = err;
    }

    expect(isAbortLikeError(caught)).toBe(true);
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });
});
