import { INestApplication } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { loginThrottle } from './login-throttle.js';
import { LocalStrategy } from './strategies/local.strategy.js';

describe('POST /auth/login rate limit', () => {
  let app: INestApplication<App>;
  const users = { findByEmailForAuth: vi.fn().mockResolvedValue(null) };
  const prisma = { loginAttempt: { create: vi.fn() } };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: 'test-secret-at-least-32-characters!' }),
        ThrottlerModule.forRoot(loginThrottle),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        LocalStrategy,
        { provide: UsersService, useValue: users },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    prisma.loginAttempt.create.mockClear();
  });

  afterEach(async () => {
    await app.close();
  });

  const login = (email: string) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'wrong-password-123' });

  it('records a failed attempt', async () => {
    await login('A@Example.com').expect(401);

    expect(prisma.loginAttempt.create).toHaveBeenCalledWith({
      data: { email: 'a@example.com', ip: expect.any(String) },
    });
  });

  it('returns 429 after 5 tries on one email', async () => {
    for (let i = 0; i < 5; i++) {
      await login('a@example.com').expect(401);
    }

    await login('A@EXAMPLE.COM').expect(429);
    await login('b@example.com').expect(401);
  });

  it('returns 429 after 20 tries from one IP', async () => {
    for (let i = 0; i < 20; i++) {
      await login(`user${i}@example.com`).expect(401);
    }

    await login('another@example.com').expect(429);
  });
});