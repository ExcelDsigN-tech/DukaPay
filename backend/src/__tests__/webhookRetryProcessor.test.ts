import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';

const mockProcessRetries = jest.fn<() => Promise<void>>();
const mockRefreshQueueDepth = jest.fn<() => Promise<void>>();
const mockRecordSuccess = jest.fn();
const mockRecordFailure = jest.fn();
const mockContextLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.unstable_mockModule('../services/webhookService.js', () => ({
  WebhookService: { processRetries: mockProcessRetries },
}));

jest.unstable_mockModule('../middleware/metrics.js', () => ({
  refreshWebhookRetryQueueDepth: mockRefreshQueueDepth,
}));

jest.unstable_mockModule('../services/jobMetricsService.js', () => ({
  jobMetricsService: { recordSuccess: mockRecordSuccess, recordFailure: mockRecordFailure },
}));

jest.unstable_mockModule('../utils/logger.js', () => ({
  default: { withContext: () => mockContextLogger, debug: jest.fn() },
}));

const { startWebhookRetryProcessor, stopWebhookRetryProcessor } =
  await import('../services/webhookRetryProcessor.js');

const TICK_MS = 10_000;

describe('webhookRetryProcessor', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockRefreshQueueDepth.mockResolvedValue(undefined);
    mockProcessRetries.mockResolvedValue(undefined);
  });

  afterEach(() => {
    stopWebhookRetryProcessor();
    jest.useRealTimers();
  });

  it('runs processRetries on each tick', async () => {
    startWebhookRetryProcessor();
    expect(mockProcessRetries).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(mockProcessRetries).toHaveBeenCalledTimes(1);
    expect(mockRecordSuccess).toHaveBeenCalledWith('webhookRetryProcessor', expect.any(Number));

    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(mockProcessRetries).toHaveBeenCalledTimes(2);
  });

  it('does not start a second run while one is pending', async () => {
    let finishRun!: () => void;
    mockProcessRetries.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishRun = resolve)),
    );

    startWebhookRetryProcessor();
    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(mockProcessRetries).toHaveBeenCalledTimes(1);

    // Two more ticks fire while the first run is still pending.
    await jest.advanceTimersByTimeAsync(TICK_MS * 2);
    expect(mockProcessRetries).toHaveBeenCalledTimes(1);

    finishRun();
    await jest.advanceTimersByTimeAsync(0);

    // Once the run settles the next tick runs again.
    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(mockProcessRetries).toHaveBeenCalledTimes(2);
  });

  it('frees the guard after a failed run', async () => {
    mockProcessRetries.mockRejectedValueOnce(new Error('boom'));

    startWebhookRetryProcessor();
    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(mockRecordFailure).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(mockProcessRetries).toHaveBeenCalledTimes(2);
  });

  it('start is idempotent: a second call does not add another interval', async () => {
    startWebhookRetryProcessor();
    startWebhookRetryProcessor();

    expect(mockContextLogger.warn).toHaveBeenCalledWith('Webhook retry processor already running');
    expect(jest.getTimerCount()).toBe(1);

    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(mockProcessRetries).toHaveBeenCalledTimes(1);
  });

  it('stop is idempotent and stops further runs', async () => {
    startWebhookRetryProcessor();
    stopWebhookRetryProcessor();
    stopWebhookRetryProcessor();

    expect(jest.getTimerCount()).toBe(0);
    await jest.advanceTimersByTimeAsync(TICK_MS * 3);
    expect(mockProcessRetries).not.toHaveBeenCalled();
  });

  it('can start again after stop', async () => {
    startWebhookRetryProcessor();
    stopWebhookRetryProcessor();
    startWebhookRetryProcessor();

    expect(jest.getTimerCount()).toBe(1);
    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(mockProcessRetries).toHaveBeenCalledTimes(1);
  });
});
