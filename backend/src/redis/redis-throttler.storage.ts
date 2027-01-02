import { ThrottlerStorage } from '@nestjs/throttler';
import { RedisService } from './redis.service.js';

// KEYS[1] = ตัวนับ, KEYS[2] = ธงบล็อก
// ARGV[1] = ttl, ARGV[2] = limit, ARGV[3] = ระยะเวลาบล็อก (ms)

// lua script 
const SCRIPT = `
local blocked = redis.call('PTTL', KEYS[2])
if blocked > 0 then
  return { tonumber(ARGV[2]) + 1, blocked, blocked }
end

local hits = redis.call('INCR', KEYS[1])
if hits == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end

if hits > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], 1, 'PX', ARGV[3])
  redis.call('DEL', KEYS[1])
  return { hits, tonumber(ARGV[3]), tonumber(ARGV[3]) }
end

return { hits, redis.call('PTTL', KEYS[1]), 0 }

`

export class RedisThrottlerStorage implements ThrottlerStorage {
    constructor(private readonly redisService: RedisService) {}

    async increment(
        key: string,
        ttl: number,
        limit: number,
        blockDuration: number,
    ): ReturnType<ThrottlerStorage['increment']> {
        const [totalHits, expireMs, blockMs] = (await this.redisService.runScript(
            SCRIPT,
            [`throttle:${key}`, `throttle:${key}:block`],
            [ttl, limit, blockDuration]
        )) as [number, number, number];

        return {
            totalHits,
            timeToExpire: Math.ceil(expireMs / 1000),
            isBlocked: blockMs > 0,
            timeToBlockExpire: Math.ceil(blockMs / 1000),
        };

    }
}