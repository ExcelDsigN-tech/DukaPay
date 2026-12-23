import { describe, expect, it, vi } from 'vitest';
import { DukaPayClient, ScoresResource, type ScoreHistory } from './index.js';
import type { HttpClient } from './http.js';

const ADDRESS = 'GDZST3XVCDTUJ76ZAV2HA72KYRF5KKDTDQH2CBLFGEXU5PZC3T7KRMHQ';

describe('public SDK exports', () => {
  it('exposes ScoreHistory and getScoreHistory through the package entry point', async () => {
    const history: ScoreHistory = { success: true, walletAddress: ADDRESS, history: [] };
    const get = vi.fn().mockResolvedValue(history);
    const resource = new ScoresResource({ get } as unknown as HttpClient);

    const result: ScoreHistory = await resource.getScoreHistory(ADDRESS);

    expect(get).toHaveBeenCalledWith(`/score/${ADDRESS}/history`);
    expect(result).toEqual(history);
  });

  it('keeps the older history() name working for existing consumers', async () => {
    const history: ScoreHistory = { success: true, walletAddress: ADDRESS, history: [] };
    const get = vi.fn().mockResolvedValue(history);
    const resource = new ScoresResource({ get } as unknown as HttpClient);

    const result: ScoreHistory = await resource.history(ADDRESS);

    expect(get).toHaveBeenCalledWith(`/score/${ADDRESS}/history`);
    expect(result).toEqual(history);
  });

  it('reaches score history through DukaPayClient.scores', () => {
    const client = new DukaPayClient({ baseUrl: 'https://api.example.test' });

    expect(client.scores).toBeInstanceOf(ScoresResource);
    expect(typeof client.scores.getScoreHistory).toBe('function');
  });
});
