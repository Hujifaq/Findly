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
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { ThrottlerGuard } from '@nestjs/throttler';

type Row = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
};

const rows: Row[] = [];

// แถวนี้ตรงกับเงื่อนไข where ไหม
const matches = (row: Row, where: Partial<Row>) =>
  Object.entries(where).every(([k, v]) => row[k as keyof Row] === v);

const prisma = {
  loginAttempt: {
    create: vi.fn(), count: vi.fn().mockResolvedValue(0),
  },
  refreshToken: {
    create: async ({ data }: { data: Omit<Row, 'id' | 'revokedAt'> }) => {
      rows.push({ ...data, id: String(rows.length + 1), revokedAt: null });
    },
    findUnique: async ({ where }: { where: Partial<Row> }) => {
      const row = rows.find((r) => matches(r, where));
      return row
        ? { ...row, user: { id: '1', role: 'customer', isBlocked: false } }
        : null;
    },
    updateMany: async ({
      where,
      data,
    }: {
      where: Partial<Row>;
      data: Partial<Row>;
    }) => {
      const found = rows.filter((r) => matches(r, where));
      found.forEach((r) => Object.assign(r, data));
      return { count: found.length };
    },
  },
};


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
                JwtStrategy,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: () => 'test-secret-at-least-32-characters!',
          },
        },
      ],
        })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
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
    // login แล้วคืน cookie กับ access token
  const signIn = async () => {
    users.findByEmailForAuth.mockResolvedValue(await storedUser());
    const res = await login(body.password).expect(200);
    return {
      cookie: res.headers['set-cookie'][0],
      accessToken: res.body.accessToken as string,
    };
  };

  const post = (path: string, cookie: string) =>
    request(app.getHttpServer()).post(path).set('Cookie', cookie);
    it('sets the refresh token as an httpOnly cookie only', async () => {
    users.findByEmailForAuth.mockResolvedValue(await storedUser());

    const res = await login(body.password).expect(200);

    expect(res.headers['set-cookie'][0]).toMatch(/refresh_token=.+HttpOnly/);
    expect(res.body).not.toHaveProperty('refreshToken');

  });
    it('rotates the refresh token and rejects the old one', async () => {
    const { cookie } = await signIn();

    const res = await post('/auth/refresh', cookie).expect(200);
    const next = res.headers['set-cookie'][0];
    expect(next).not.toBe(cookie);

    await post('/auth/refresh', cookie).expect(401);
    // ใช้ซ้ำ = อันใหม่ก็โดนยกเลิกด้วย
    await post('/auth/refresh', next).expect(401);
  });
    it('cannot refresh after logout', async () => {
    const { cookie } = await signIn();
    await post('/auth/logout', cookie).expect(204);
    await post('/auth/refresh', cookie).expect(401);
  });

  it('protects /auth/me with the access token', async () => {
    const { accessToken } = await signIn();

    await request(app.getHttpServer()).get('/auth/me').expect(401);
    const res = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(res.body).toEqual({ id: '1', role: 'customer' });
  });
});