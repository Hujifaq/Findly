import type { ThrottlerModuleOptions } from '@nestjs/throttler';

const MINUTE = 60_000;

export const loginThrottle: ThrottlerModuleOptions = [
  { name: 'ip', ttl: MINUTE, limit: 20 },
  {
    name: 'email',
    ttl: 15 * MINUTE,
    limit: 5,
    getTracker: (req) => {
      const email: unknown = req.body?.email;
      return typeof email === 'string' ? email.trim().toLowerCase() : req.ip;
    },
  },
];  