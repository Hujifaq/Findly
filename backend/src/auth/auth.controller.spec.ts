import {
  ConflictException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { verify } from 'argon2';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { UsersService } from '../users/users.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

const body = {
  email: 'test@example.com',
  password: 'correct-horse-battery',
  name: 'Test',
};

describe('POST /auth/register', () => {
  let app: INestApplication<App>;
  const users = { create: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [AuthService, { provide: UsersService, useValue: users }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    users.create.mockReset();
  });

  afterAll(async () => {
    await app.close();
  });

  const register = (payload: object) =>
    request(app.getHttpServer()).post('/auth/register').send(payload);

  it('stores an argon2 hash, never the plain password', async () => {
    users.create.mockResolvedValue({ id: '1', email: body.email });

    await register(body).expect(201);

    const saved = users.create.mock.calls[0][0];
    expect(saved).not.toHaveProperty('password');
    expect(saved.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await verify(saved.passwordHash, body.password)).toBe(true);
  });

  it('returns a generic error for a duplicate email', async () => {
    users.create.mockRejectedValue(
      new ConflictException('Email already exists'),
    );

    const res = await register(body).expect(400);

    expect(res.body.message).toBe('Registration failed');
  });

  it('rejects a short password', async () => {
    await register({ ...body, password: 'short' }).expect(400);
    expect(users.create).not.toHaveBeenCalled();
  });

  it('does not let the client choose a role', async () => {
    await register({ ...body, role: 'admin' }).expect(400);
    expect(users.create).not.toHaveBeenCalled();
  });
});