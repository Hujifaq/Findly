import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { hash } from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';

const email = 'a@example.com';
const password = 'correct-horse-battery';

describe('account lock', () => {
  let auth: AuthService;
  let user: {
    id: string;
    role: string;
    isBlocked: boolean;
    passwordHash: string;
    lockedUntil: Date | null;
    lockResetAt: Date | null;
  };
  let attempts: Date[];

  const users = {
    findByEmailForAuth: async () => user,
    update: async (_id: string, data: object) => Object.assign(user, data),
  };
  const prisma = {
    loginAttempt: {
      create: async () => {
        attempts.push(new Date());
      },
      count: async ({ where }: { where: { createdAt: { gte: Date } } }) =>
        attempts.filter((at) => at >= where.createdAt.gte).length,
    },
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    attempts = [];
    user = {
      id: '1',
      role: 'customer',
      isBlocked: false,
      passwordHash: await hash(password),
      lockedUntil: null,
      lockResetAt: null,
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: {} },
      ],
    }).compile();
    auth = moduleRef.get(AuthService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const fail = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await auth.recordFailedLogin(email, '127.0.0.1');
    }
  };
  const minutesLater = (minutes: number) =>
    vi.setSystemTime(Date.now() + minutes * 60_000);

  it('still allows login after 4 failures', async () => {
    await fail(4);
    expect(await auth.validateUser(email, password)).not.toBeNull();
  });

  it('rejects the right password after 5 failures', async () => {
    await fail(5);
    expect(await auth.validateUser(email, password)).toBeNull();
  });

  it('unlocks by itself after 30 minutes', async () => {
    await fail(5);
    minutesLater(31);
    expect(await auth.validateUser(email, password)).not.toBeNull();
  });

  it('does not lock again from old failures after an admin unlock', async () => {
    await fail(5);
    minutesLater(1);
    Object.assign(user, { lockedUntil: null, lockResetAt: new Date() });
    minutesLater(1);

    await fail(1);

    expect(await auth.validateUser(email, password)).not.toBeNull();
  });
});