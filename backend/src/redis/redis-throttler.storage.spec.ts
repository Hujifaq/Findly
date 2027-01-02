import { RedisThrottlerStorage } from './redis-throttler.storage.js';
import type { RedisService } from './redis.service.js';

describe('RedisThrottlerStorage', () => {
  const runScript = vi.fn();
  const storage = new RedisThrottlerStorage({
    runScript,
  } as unknown as RedisService);

  it('sends both keys and the limits to Redis', async () => {
    runScript.mockResolvedValue([1, 60_000, 0]);

    await storage.increment('abc', 60_000, 5, 60_000);

    expect(runScript).toHaveBeenCalledWith(
      expect.any(String),
      ['throttle:abc', 'throttle:abc:block'],
      [60_000, 5, 60_000],
    );
  });

  it('is not blocked under the limit and answers in seconds', async () => {
    runScript.mockResolvedValue([2, 45_500, 0]);

    const result = await storage.increment('abc', 60_000, 5, 60_000);

    expect(result).toEqual({
      totalHits: 2,
      timeToExpire: 46,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
  });

  it('is blocked when Redis returns a block time', async () => {
    runScript.mockResolvedValue([6, 30_000, 30_000]);

    const result = await storage.increment('abc', 60_000, 5, 60_000);

    expect(result.isBlocked).toBe(true);
    expect(result.timeToBlockExpire).toBe(30);
  });
});