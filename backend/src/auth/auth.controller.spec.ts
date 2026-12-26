import {
  ConflictException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { UsersService } from '../users/users.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { hash, verify } from 'argon2';
import { LocalStrategy } from './strategies/local.strategy.js';

const body = {
  email: 'test@example.com',
  password: 'correct-horse-battery',
  name: 'Test',
};

describe('POST /auth/register', () => {
  let app: INestApplication<App>;
  const users = { create: vi.fn(), findByEmailForAuth: vi.fn() };

  beforeAll(async () => {
       const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: 'test-secret-at-least-32-characters!' }),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        LocalStrategy,
        { provide: UsersService, useValue: users },
      ],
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

    // ตัวช่วย: ยิง login
  const login = (password: string) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: body.email, password });

  // ตัวช่วย: user ปลอมเหมือนที่อยู่ใน database
  const storedUser = async (isBlocked = false) => ({
    id: '1',
    role: 'customer',
    isBlocked,
    passwordHash: await hash(body.password),
  });

  it('returns an access token for the right password', async () => {
    users.findByEmailForAuth.mockResolvedValue(await storedUser());

    const res = await login(body.password).expect(200);

    const jwt = new JwtService({
      secret: 'test-secret-at-least-32-characters!',
    });
    expect(jwt.verify(res.body.accessToken)).toMatchObject({
      sub: '1',
      role: 'customer',
    });
  });

  it('returns 401 for a wrong password', async () => {
    users.findByEmailForAuth.mockResolvedValue(await storedUser());
    await login('wrong-password-123').expect(401);
  });

  it('returns 401 for an unknown email', async () => {
    users.findByEmailForAuth.mockResolvedValue(null);
    await login(body.password).expect(401);
  });

  it('returns 401 for a blocked user', async () => {
    users.findByEmailForAuth.mockResolvedValue(await storedUser(true));
    await login(body.password).expect(401);
  });
});